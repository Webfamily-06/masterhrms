import crypto from "crypto";
import { getJwtSecret, timingSafeEqualString } from "./crypto-config";
import {
  createBoundedSecurityCache,
  getDefaultSecurityCacheStore,
} from "./security-cache";

// Dual CJS/ESM loader for ESM-packaged @noble/post-quantum subpaths.
// Tries synchronous require() first (local Node 20/22/24/26), and falls back to
// native ESM dynamic import() when runtimes like Vercel's bytecode loader reject require(esm).
type MlKem768Module = {
  ml_kem768: {
    keygen: (seed?: Uint8Array) => { publicKey: Uint8Array; secretKey: Uint8Array };
    encapsulate: (publicKey: Uint8Array, msg?: Uint8Array) => { cipherText: Uint8Array; sharedSecret: Uint8Array };
    decapsulate: (cipherText: Uint8Array, secretKey: Uint8Array) => Uint8Array;
  };
};

type MlDsa65Module = {
  ml_dsa65: {
    keygen: (seed?: Uint8Array) => { publicKey: Uint8Array; secretKey: Uint8Array };
    sign: (msg: Uint8Array, secretKey: Uint8Array) => Uint8Array;
    verify: (sig: Uint8Array, msg: Uint8Array, publicKey: Uint8Array) => boolean;
  };
};

// Native ESM dynamic import preserved across CommonJS tsc compilation.
const nativeDynamicImport = new Function("specifier", "return import(specifier);") as <T>(
  specifier: string
) => Promise<T>;

let mlKem768Impl: MlKem768Module["ml_kem768"] | null = null;
let mlDsa65Impl: MlDsa65Module["ml_dsa65"] | null = null;
let pqcLoadPromise: Promise<void> | null = null;

function tryLoadPqcSync(): boolean {
  if (mlKem768Impl && mlDsa65Impl) return true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const kemMod = require("@noble/post-quantum/ml-kem.js") as MlKem768Module;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const dsaMod = require("@noble/post-quantum/ml-dsa.js") as MlDsa65Module;
    mlKem768Impl = kemMod.ml_kem768;
    mlDsa65Impl = dsaMod.ml_dsa65;
    return true;
  } catch {
    return false;
  }
}

export function ensurePqcReady(): Promise<void> {
  if (mlKem768Impl && mlDsa65Impl) {
    return Promise.resolve();
  }
  if (tryLoadPqcSync()) {
    return Promise.resolve();
  }
  if (!pqcLoadPromise) {
    pqcLoadPromise = Promise.all([
      nativeDynamicImport<MlKem768Module>("@noble/post-quantum/ml-kem.js"),
      nativeDynamicImport<MlDsa65Module>("@noble/post-quantum/ml-dsa.js"),
    ]).then(([kemMod, dsaMod]) => {
      mlKem768Impl = kemMod.ml_kem768;
      mlDsa65Impl = dsaMod.ml_dsa65;
    });
  }
  return pqcLoadPromise;
}

// Eagerly initialize on module load (sync on local Node; async ESM import on Vercel)
void ensurePqcReady();

function getMlKem768(): MlKem768Module["ml_kem768"] {
  if (!mlKem768Impl) {
    tryLoadPqcSync();
  }
  if (!mlKem768Impl) {
    throw new Error("PQC ML-KEM-768 module is still initializing; await ensurePqcReady() first.");
  }
  return mlKem768Impl;
}

function getMlDsa65(): MlDsa65Module["ml_dsa65"] {
  if (!mlDsa65Impl) {
    tryLoadPqcSync();
  }
  if (!mlDsa65Impl) {
    throw new Error("PQC ML-DSA-65 module is still initializing; await ensurePqcReady() first.");
  }
  return mlDsa65Impl;
}

export const PQC_PROTOCOL_VERSION = "HYBRID-PQC-AUTH-V1" as const;
export const PQC_KEM_ALGORITHM = "ML-KEM-768" as const;
export const PQC_SIG_ALGORITHM = "ML-DSA-65" as const;
export const PQC_KDF_ALGORITHM = "Argon2id" as const;
export const PQC_ENVELOPE_CIPHER = "AES-256-GCM" as const;

const PQC_ENVELOPE_MAX_SKEW_MS = 10 * 60 * 1000;
const PQC_REPLAY_CACHE_MAX = 10_000;

export interface PqcKeyRingEntry {
  keyId: string;
  kemPublicKey: Uint8Array;
  kemSecretKey: Uint8Array;
  dsaPublicKey: Uint8Array;
  dsaSecretKey: Uint8Array;
  kemPublicKeyB64: string;
  dsaPublicKeyB64: string;
}

export interface PqcHandshakeDescriptor {
  protocol: typeof PQC_PROTOCOL_VERSION;
  kem: typeof PQC_KEM_ALGORITHM;
  sig: typeof PQC_SIG_ALGORITHM;
  kdf: typeof PQC_KDF_ALGORITHM;
  cipher: typeof PQC_ENVELOPE_CIPHER;
  keyId: string;
  kemPublicKeyB64: string;
  dsaPublicKeyB64: string;
  maxSkewSeconds: number;
  issuedAt: string;
}

export interface PqcAuthEnvelope {
  v?: "1" | 1;
  alg?: "ML-KEM-768-AES-256-GCM";
  keyId: string;
  encapsulatedKeyB64: string;
  ivB64: string;
  ciphertextB64: string;
  authTagB64?: string;
  issuedAt?: number;
  nonce?: string;
}

export interface PqcJwtProof {
  alg: typeof PQC_SIG_ALGORITHM;
  keyId: string;
  signatureB64u: string;
  tokenDigest: string;
  sigHash: string;
}

export interface PqcDecryptedEnvelope {
  payload: Record<string, unknown>;
  keyId: string;
  alg: "ML-KEM-768-AES-256-GCM";
}

const PQC_KEY_RING_CACHE_MAX = 64;
const PQC_KEY_RING_TTL_MS = 24 * 60 * 60 * 1000;

const keyRingCache = createBoundedSecurityCache<PqcKeyRingEntry>({
  namespace: "pqc:keyring",
  maxKeys: PQC_KEY_RING_CACHE_MAX,
  defaultTtlMs: PQC_KEY_RING_TTL_MS,
});

const seenEnvelopeReplayCache = createBoundedSecurityCache<number>({
  namespace: "pqc:replay",
  maxKeys: PQC_REPLAY_CACHE_MAX,
  defaultTtlMs: PQC_ENVELOPE_MAX_SKEW_MS,
  serialize: (expiresAt) => String(expiresAt),
  deserialize: (raw) => {
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  },
});

export function resetPqcReplayCacheForTest(): void {
  seenEnvelopeReplayCache.clear();
}

export function getPqcSecurityCacheStats() {
  const replayStats = seenEnvelopeReplayCache.getStats();
  const keyRingStats = keyRingCache.getStats();
  const store = getDefaultSecurityCacheStore();
  return {
    replayCache: {
      size: replayStats.currentKeys,
      maxKeys: replayStats.maxKeys,
      backend: replayStats.backend,
      isDistributed: Boolean(store.isDistributed && replayStats.isDistributed),
      scope: replayStats.scope,
      evictions: replayStats.evictions,
    },
    keyRingCache: {
      size: keyRingStats.currentKeys,
      maxKeys: keyRingStats.maxKeys,
      backend: keyRingStats.backend,
      isDistributed: false,
      scope: "process_local_bounded" as const,
      evictions: keyRingStats.evictions,
    },
  };
}

function deriveKeyRingEntry(seedMaterial: string): PqcKeyRingEntry {
  const cached = keyRingCache.get(seedMaterial);
  if (cached) return cached;

  const masterSeed = Buffer.from(
    crypto.hkdfSync(
      "sha512",
      Buffer.from(seedMaterial, "utf8"),
      Buffer.from("masterhrms-pqc-root-salt-v1", "utf8"),
      Buffer.from("masterhrms-pqc-master-seed-v1", "utf8"),
      64
    )
  );

  const kemSeed = Buffer.from(
    crypto.hkdfSync(
      "sha512",
      masterSeed,
      Buffer.from("ml-kem-768-keygen-salt-v1", "utf8"),
      Buffer.from("masterhrms-ml-kem-768-v1", "utf8"),
      64
    )
  );

  const dsaSeed = Buffer.from(
    crypto.hkdfSync(
      "sha512",
      masterSeed,
      Buffer.from("ml-dsa-65-keygen-salt-v1", "utf8"),
      Buffer.from("masterhrms-ml-dsa-65-v1", "utf8"),
      32
    )
  );

  const kemPair = getMlKem768().keygen(new Uint8Array(kemSeed));
  const dsaPair = getMlDsa65().keygen(new Uint8Array(dsaSeed));

  const fingerprint = crypto
    .createHash("sha256")
    .update(kemPair.publicKey)
    .update(dsaPair.publicKey)
    .digest("hex")
    .slice(0, 12);

  const entry: PqcKeyRingEntry = {
    keyId: `pqc-v1-${fingerprint}`,
    kemPublicKey: kemPair.publicKey,
    kemSecretKey: kemPair.secretKey,
    dsaPublicKey: dsaPair.publicKey,
    dsaSecretKey: dsaPair.secretKey,
    kemPublicKeyB64: Buffer.from(kemPair.publicKey).toString("base64"),
    dsaPublicKeyB64: Buffer.from(dsaPair.publicKey).toString("base64"),
  };

  keyRingCache.set(seedMaterial, entry);
  return entry;
}

function getAllKeyRingEntries(): PqcKeyRingEntry[] {
  const primarySeed = process.env.PQC_MASTER_SEED?.trim() || getJwtSecret();
  const legacySeeds = (process.env.PQC_LEGACY_MASTER_SEEDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const uniqueSeeds = Array.from(new Set([primarySeed, ...legacySeeds]));
  return uniqueSeeds.map((seed) => deriveKeyRingEntry(seed));
}

export function getActivePqcKeyRing(): PqcKeyRingEntry {
  const primarySeed = process.env.PQC_MASTER_SEED?.trim() || getJwtSecret();
  return deriveKeyRingEntry(primarySeed);
}

export function getPqcHandshakeDescriptor(): PqcHandshakeDescriptor {
  const active = getActivePqcKeyRing();
  return {
    protocol: PQC_PROTOCOL_VERSION,
    kem: PQC_KEM_ALGORITHM,
    sig: PQC_SIG_ALGORITHM,
    kdf: PQC_KDF_ALGORITHM,
    cipher: PQC_ENVELOPE_CIPHER,
    keyId: active.keyId,
    kemPublicKeyB64: active.kemPublicKeyB64,
    dsaPublicKeyB64: active.dsaPublicKeyB64,
    maxSkewSeconds: Math.floor(PQC_ENVELOPE_MAX_SKEW_MS / 1000),
    issuedAt: new Date().toISOString(),
  };
}

export function recordAndCheckReplay(replayDigest: string, nowMs = Date.now()): boolean {
  const existingExp = seenEnvelopeReplayCache.get(replayDigest, nowMs);
  if (existingExp !== undefined && existingExp > nowMs) {
    return false;
  }
  seenEnvelopeReplayCache.set(replayDigest, nowMs + PQC_ENVELOPE_MAX_SKEW_MS, PQC_ENVELOPE_MAX_SKEW_MS, nowMs);
  return true;
}

export async function recordAndCheckReplayAsync(replayDigest: string, nowMs = Date.now()): Promise<boolean> {
  const existingExp = await seenEnvelopeReplayCache.getAsync(replayDigest, nowMs);
  if (existingExp !== undefined && existingExp > nowMs) {
    return false;
  }
  await seenEnvelopeReplayCache.setAsync(
    replayDigest,
    nowMs + PQC_ENVELOPE_MAX_SKEW_MS,
    PQC_ENVELOPE_MAX_SKEW_MS,
    nowMs
  );
  return true;
}

export function isPqcEnvelopeShape(value: unknown): value is PqcAuthEnvelope {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.keyId === "string" &&
    typeof candidate.encapsulatedKeyB64 === "string" &&
    typeof candidate.ivB64 === "string" &&
    typeof candidate.ciphertextB64 === "string"
  );
}

export function decryptPqcLoginEnvelope(envelope: PqcAuthEnvelope): PqcDecryptedEnvelope {
  if (!isPqcEnvelopeShape(envelope)) {
    throw new Error("Invalid PQC auth envelope structure");
  }

  const nowMs = Date.now();
  if (envelope.issuedAt === undefined) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("PQC auth envelope missing required issuedAt timestamp");
    }
  } else {
    const issuedMs =
      envelope.issuedAt < 10_000_000_000 ? envelope.issuedAt * 1000 : envelope.issuedAt;
    if (!Number.isFinite(issuedMs) || Math.abs(nowMs - issuedMs) > PQC_ENVELOPE_MAX_SKEW_MS) {
      throw new Error("PQC auth envelope timestamp expired or invalid");
    }
  }

  const replayDigest = crypto
    .createHash("sha256")
    .update(envelope.keyId)
    .update(":")
    .update(envelope.encapsulatedKeyB64)
    .update(":")
    .update(envelope.ivB64)
    .update(":")
    .update(envelope.ciphertextB64)
    .update(":")
    .update(String(envelope.nonce || ""))
    .digest("hex");

  if (!recordAndCheckReplay(replayDigest, nowMs)) {
    throw new Error("PQC auth envelope replay detected");
  }

  const entries = getAllKeyRingEntries();
  const keyEntry = entries.find((e) => e.keyId === envelope.keyId);
  if (!keyEntry) {
    throw new Error("Unknown or rotated PQC handshake keyId");
  }

  const encapsulatedKey = Buffer.from(envelope.encapsulatedKeyB64, "base64");
  if (encapsulatedKey.length !== 1088) {
    throw new Error("Invalid ML-KEM-768 encapsulated key length");
  }

  const iv = Buffer.from(envelope.ivB64, "base64");
  if (iv.length !== 12) {
    throw new Error("Invalid AES-256-GCM IV length");
  }

  const sharedSecret = getMlKem768().decapsulate(
    new Uint8Array(encapsulatedKey),
    keyEntry.kemSecretKey
  );

  const aesKey = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      Buffer.from(sharedSecret),
      encapsulatedKey,
      Buffer.from(`masterhrms-pqc-aes256gcm:${keyEntry.keyId}`, "utf8"),
      32
    )
  );

  const rawCiphertext = Buffer.from(envelope.ciphertextB64, "base64");
  let ciphertext: Buffer;
  let authTag: Buffer;

  if (typeof envelope.authTagB64 === "string" && envelope.authTagB64.length > 0) {
    ciphertext = rawCiphertext;
    authTag = Buffer.from(envelope.authTagB64, "base64");
  } else {
    if (rawCiphertext.length <= 16) {
      throw new Error("Invalid encrypted PQC payload length");
    }
    ciphertext = rawCiphertext.subarray(0, rawCiphertext.length - 16);
    authTag = rawCiphertext.subarray(rawCiphertext.length - 16);
  }

  if (authTag.length !== 16) {
    throw new Error("Invalid AES-256-GCM auth tag length");
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", aesKey, iv);
  decipher.setAAD(Buffer.from(`masterhrms-pqc-v1:${keyEntry.keyId}`, "utf8"));
  decipher.setAuthTag(authTag);

  const plaintextBuf = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const parsed = JSON.parse(plaintextBuf.toString("utf8"));

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Decrypted PQC envelope payload must be an object");
  }

  return {
    payload: parsed as Record<string, unknown>,
    keyId: keyEntry.keyId,
    alg: "ML-KEM-768-AES-256-GCM",
  };
}

function computeTokenDigest(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("base64url");
}

function buildDsaTokenMessage(tokenDigest: string): Uint8Array {
  return new Uint8Array(Buffer.from(`masterhrms-pqc-jwt-v1:${tokenDigest}`, "utf8"));
}

export function computePqcSignatureHash(signatureB64u: string): string {
  const sigBuf = Buffer.from(signatureB64u, "base64url");
  return crypto.createHash("sha256").update(sigBuf).digest("base64url");
}

export function signJwtWithPqc(token: string): PqcJwtProof {
  const active = getActivePqcKeyRing();
  const tokenDigest = computeTokenDigest(token);
  const msg = buildDsaTokenMessage(tokenDigest);
  const sig = getMlDsa65().sign(msg, active.dsaSecretKey);
  const signatureB64u = Buffer.from(sig).toString("base64url");
  const sigHash = crypto.createHash("sha256").update(sig).digest("base64url");

  return {
    alg: PQC_SIG_ALGORITHM,
    keyId: active.keyId,
    signatureB64u,
    tokenDigest,
    sigHash,
  };
}

export function verifyJwtWithPqc(
  token: string,
  signatureB64u: string,
  expectedSigHash?: string,
  preferredKeyId?: string
): { valid: boolean; keyId?: string } {
  if (!token || !signatureB64u) {
    return { valid: false };
  }

  let sigBuf: Buffer;
  try {
    sigBuf = Buffer.from(signatureB64u, "base64url");
  } catch {
    return { valid: false };
  }

  if (sigBuf.length !== 3309) {
    return { valid: false };
  }

  if (expectedSigHash) {
    const actualSigHash = crypto.createHash("sha256").update(sigBuf).digest("base64url");
    if (!timingSafeEqualString(actualSigHash, expectedSigHash)) {
      return { valid: false };
    }
  }

  const tokenDigest = computeTokenDigest(token);
  const msg = buildDsaTokenMessage(tokenDigest);
  const entries = getAllKeyRingEntries();
  const ordered = preferredKeyId
    ? [...entries.filter((e) => e.keyId === preferredKeyId), ...entries.filter((e) => e.keyId !== preferredKeyId)]
    : entries;

  for (const entry of ordered) {
    try {
      if (getMlDsa65().verify(new Uint8Array(sigBuf), msg, entry.dsaPublicKey)) {
        return { valid: true, keyId: entry.keyId };
      }
    } catch {
      // Try next key in ring
    }
  }

  return { valid: false };
}

export function signMonolithicHybridJwt(
  payload: Record<string, unknown>,
  expiresInSeconds = 7 * 24 * 60 * 60
): string {
  const active = getActivePqcKeyRing();
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: typeof payload.iat === "number" ? payload.iat : nowSec,
    exp: typeof payload.exp === "number" ? payload.exp : nowSec + expiresInSeconds,
    pqcAlg: PQC_SIG_ALGORITHM,
    pqcKid: active.keyId,
  };

  const headerB64u = Buffer.from(
    JSON.stringify({
      alg: "PQC-HYBRID-MLDSA65-HS256",
      typ: "JWT",
      kid: active.keyId,
    }),
    "utf8"
  ).toString("base64url");
  const payloadB64u = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const signingInput = `${headerB64u}.${payloadB64u}`;

  const hsSig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(signingInput, "utf8")
    .digest("base64url");

  const dsaSig = Buffer.from(
    getMlDsa65().sign(new Uint8Array(Buffer.from(signingInput, "utf8")), active.dsaSecretKey)
  ).toString("base64url");

  return `${signingInput}.${hsSig}~${dsaSig}`;
}

export function verifyMonolithicHybridJwt<T extends Record<string, unknown>>(token: string): T {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid hybrid JWT format");
  }
  const [headerB64u, payloadB64u, combinedSig] = parts;
  const sigParts = combinedSig.split("~");
  if (sigParts.length !== 2) {
    throw new Error("Invalid hybrid JWT signature framing");
  }
  const [hsSigB64u, dsaSigB64u] = sigParts;

  const header = JSON.parse(Buffer.from(headerB64u, "base64url").toString("utf8")) as {
    alg?: string;
    kid?: string;
  };
  if (header?.alg !== "PQC-HYBRID-MLDSA65-HS256") {
    throw new Error("Unsupported hybrid JWT algorithm");
  }

  const signingInput = `${headerB64u}.${payloadB64u}`;
  const expectedHsSig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(signingInput, "utf8")
    .digest("base64url");

  if (!timingSafeEqualString(hsSigB64u, expectedHsSig)) {
    throw new Error("Invalid hybrid JWT classical signature");
  }

  const dsaSigBuf = Buffer.from(dsaSigB64u, "base64url");
  if (dsaSigBuf.length !== 3309) {
    throw new Error("Invalid hybrid JWT ML-DSA-65 signature length");
  }

  const msg = new Uint8Array(Buffer.from(signingInput, "utf8"));
  const entries = getAllKeyRingEntries();
  const ordered = header.kid
    ? [...entries.filter((e) => e.keyId === header.kid), ...entries.filter((e) => e.keyId !== header.kid)]
    : entries;

  const pqcOk = ordered.some((entry) => {
    try {
      return getMlDsa65().verify(new Uint8Array(dsaSigBuf), msg, entry.dsaPublicKey);
    } catch {
      return false;
    }
  });

  if (!pqcOk) {
    throw new Error("Invalid hybrid JWT ML-DSA-65 signature");
  }

  const decoded = JSON.parse(Buffer.from(payloadB64u, "base64url").toString("utf8")) as T & {
    exp?: number;
    nbf?: number;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof decoded.nbf === "number" && nowSec < decoded.nbf) {
    throw new Error("Token not active yet");
  }
  if (typeof decoded.exp === "number" && nowSec >= decoded.exp) {
    throw new Error("Token expired");
  }

  return decoded;
}
