"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PQC_ENVELOPE_CIPHER = exports.PQC_KDF_ALGORITHM = exports.PQC_SIG_ALGORITHM = exports.PQC_KEM_ALGORITHM = exports.PQC_PROTOCOL_VERSION = void 0;
exports.ensurePqcReady = ensurePqcReady;
exports.resetPqcReplayCacheForTest = resetPqcReplayCacheForTest;
exports.getPqcSecurityCacheStats = getPqcSecurityCacheStats;
exports.getActivePqcKeyRing = getActivePqcKeyRing;
exports.getPqcHandshakeDescriptor = getPqcHandshakeDescriptor;
exports.recordAndCheckReplay = recordAndCheckReplay;
exports.recordAndCheckReplayAsync = recordAndCheckReplayAsync;
exports.isPqcEnvelopeShape = isPqcEnvelopeShape;
exports.decryptPqcLoginEnvelope = decryptPqcLoginEnvelope;
exports.computePqcSignatureHash = computePqcSignatureHash;
exports.signJwtWithPqc = signJwtWithPqc;
exports.verifyJwtWithPqc = verifyJwtWithPqc;
exports.signMonolithicHybridJwt = signMonolithicHybridJwt;
exports.verifyMonolithicHybridJwt = verifyMonolithicHybridJwt;
const crypto_1 = __importDefault(require("crypto"));
const crypto_config_1 = require("./crypto-config");
const security_cache_1 = require("./security-cache");
// Native ESM dynamic import preserved across CommonJS tsc compilation.
const nativeDynamicImport = new Function("specifier", "return import(specifier);");
let mlKem768Impl = null;
let mlDsa65Impl = null;
let pqcLoadPromise = null;
function tryLoadPqcSync() {
    if (mlKem768Impl && mlDsa65Impl)
        return true;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const kemMod = require("@noble/post-quantum/ml-kem.js");
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const dsaMod = require("@noble/post-quantum/ml-dsa.js");
        mlKem768Impl = kemMod.ml_kem768;
        mlDsa65Impl = dsaMod.ml_dsa65;
        return true;
    }
    catch {
        return false;
    }
}
function ensurePqcReady() {
    if (mlKem768Impl && mlDsa65Impl) {
        return Promise.resolve();
    }
    if (tryLoadPqcSync()) {
        return Promise.resolve();
    }
    if (!pqcLoadPromise) {
        pqcLoadPromise = Promise.all([
            nativeDynamicImport("@noble/post-quantum/ml-kem.js"),
            nativeDynamicImport("@noble/post-quantum/ml-dsa.js"),
        ]).then(([kemMod, dsaMod]) => {
            mlKem768Impl = kemMod.ml_kem768;
            mlDsa65Impl = dsaMod.ml_dsa65;
        });
    }
    return pqcLoadPromise;
}
// Eagerly initialize on module load (sync on local Node; async ESM import on Vercel)
void ensurePqcReady();
function getMlKem768() {
    if (!mlKem768Impl) {
        tryLoadPqcSync();
    }
    if (!mlKem768Impl) {
        throw new Error("PQC ML-KEM-768 module is still initializing; await ensurePqcReady() first.");
    }
    return mlKem768Impl;
}
function getMlDsa65() {
    if (!mlDsa65Impl) {
        tryLoadPqcSync();
    }
    if (!mlDsa65Impl) {
        throw new Error("PQC ML-DSA-65 module is still initializing; await ensurePqcReady() first.");
    }
    return mlDsa65Impl;
}
exports.PQC_PROTOCOL_VERSION = "HYBRID-PQC-AUTH-V1";
exports.PQC_KEM_ALGORITHM = "ML-KEM-768";
exports.PQC_SIG_ALGORITHM = "ML-DSA-65";
exports.PQC_KDF_ALGORITHM = "Argon2id";
exports.PQC_ENVELOPE_CIPHER = "AES-256-GCM";
const PQC_ENVELOPE_MAX_SKEW_MS = 10 * 60 * 1000;
const PQC_REPLAY_CACHE_MAX = 10_000;
const PQC_KEY_RING_CACHE_MAX = 64;
const PQC_KEY_RING_TTL_MS = 24 * 60 * 60 * 1000;
const keyRingCache = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: "pqc:keyring",
    maxKeys: PQC_KEY_RING_CACHE_MAX,
    defaultTtlMs: PQC_KEY_RING_TTL_MS,
});
const seenEnvelopeReplayCache = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: "pqc:replay",
    maxKeys: PQC_REPLAY_CACHE_MAX,
    defaultTtlMs: PQC_ENVELOPE_MAX_SKEW_MS,
    serialize: (expiresAt) => String(expiresAt),
    deserialize: (raw) => {
        const num = Number(raw);
        return Number.isFinite(num) ? num : null;
    },
});
function resetPqcReplayCacheForTest() {
    seenEnvelopeReplayCache.clear();
}
function getPqcSecurityCacheStats() {
    const replayStats = seenEnvelopeReplayCache.getStats();
    const keyRingStats = keyRingCache.getStats();
    const store = (0, security_cache_1.getDefaultSecurityCacheStore)();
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
            scope: "process_local_bounded",
            evictions: keyRingStats.evictions,
        },
    };
}
function deriveKeyRingEntry(seedMaterial) {
    const cached = keyRingCache.get(seedMaterial);
    if (cached)
        return cached;
    const masterSeed = Buffer.from(crypto_1.default.hkdfSync("sha512", Buffer.from(seedMaterial, "utf8"), Buffer.from("masterhrms-pqc-root-salt-v1", "utf8"), Buffer.from("masterhrms-pqc-master-seed-v1", "utf8"), 64));
    const kemSeed = Buffer.from(crypto_1.default.hkdfSync("sha512", masterSeed, Buffer.from("ml-kem-768-keygen-salt-v1", "utf8"), Buffer.from("masterhrms-ml-kem-768-v1", "utf8"), 64));
    const dsaSeed = Buffer.from(crypto_1.default.hkdfSync("sha512", masterSeed, Buffer.from("ml-dsa-65-keygen-salt-v1", "utf8"), Buffer.from("masterhrms-ml-dsa-65-v1", "utf8"), 32));
    const kemPair = getMlKem768().keygen(new Uint8Array(kemSeed));
    const dsaPair = getMlDsa65().keygen(new Uint8Array(dsaSeed));
    const fingerprint = crypto_1.default
        .createHash("sha256")
        .update(kemPair.publicKey)
        .update(dsaPair.publicKey)
        .digest("hex")
        .slice(0, 12);
    const entry = {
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
function getAllKeyRingEntries() {
    const primarySeed = process.env.PQC_MASTER_SEED?.trim() || (0, crypto_config_1.getJwtSecret)();
    const legacySeeds = (process.env.PQC_LEGACY_MASTER_SEEDS || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    const uniqueSeeds = Array.from(new Set([primarySeed, ...legacySeeds]));
    return uniqueSeeds.map((seed) => deriveKeyRingEntry(seed));
}
function getActivePqcKeyRing() {
    const primarySeed = process.env.PQC_MASTER_SEED?.trim() || (0, crypto_config_1.getJwtSecret)();
    return deriveKeyRingEntry(primarySeed);
}
function getPqcHandshakeDescriptor() {
    const active = getActivePqcKeyRing();
    return {
        protocol: exports.PQC_PROTOCOL_VERSION,
        kem: exports.PQC_KEM_ALGORITHM,
        sig: exports.PQC_SIG_ALGORITHM,
        kdf: exports.PQC_KDF_ALGORITHM,
        cipher: exports.PQC_ENVELOPE_CIPHER,
        keyId: active.keyId,
        kemPublicKeyB64: active.kemPublicKeyB64,
        dsaPublicKeyB64: active.dsaPublicKeyB64,
        maxSkewSeconds: Math.floor(PQC_ENVELOPE_MAX_SKEW_MS / 1000),
        issuedAt: new Date().toISOString(),
    };
}
function recordAndCheckReplay(replayDigest, nowMs = Date.now()) {
    const existingExp = seenEnvelopeReplayCache.get(replayDigest, nowMs);
    if (existingExp !== undefined && existingExp > nowMs) {
        return false;
    }
    seenEnvelopeReplayCache.set(replayDigest, nowMs + PQC_ENVELOPE_MAX_SKEW_MS, PQC_ENVELOPE_MAX_SKEW_MS, nowMs);
    return true;
}
async function recordAndCheckReplayAsync(replayDigest, nowMs = Date.now()) {
    const existingExp = await seenEnvelopeReplayCache.getAsync(replayDigest, nowMs);
    if (existingExp !== undefined && existingExp > nowMs) {
        return false;
    }
    await seenEnvelopeReplayCache.setAsync(replayDigest, nowMs + PQC_ENVELOPE_MAX_SKEW_MS, PQC_ENVELOPE_MAX_SKEW_MS, nowMs);
    return true;
}
function isPqcEnvelopeShape(value) {
    if (!value || typeof value !== "object")
        return false;
    const candidate = value;
    return (typeof candidate.keyId === "string" &&
        typeof candidate.encapsulatedKeyB64 === "string" &&
        typeof candidate.ivB64 === "string" &&
        typeof candidate.ciphertextB64 === "string");
}
function decryptPqcLoginEnvelope(envelope) {
    if (!isPqcEnvelopeShape(envelope)) {
        throw new Error("Invalid PQC auth envelope structure");
    }
    const nowMs = Date.now();
    if (envelope.issuedAt === undefined) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("PQC auth envelope missing required issuedAt timestamp");
        }
    }
    else {
        const issuedMs = envelope.issuedAt < 10_000_000_000 ? envelope.issuedAt * 1000 : envelope.issuedAt;
        if (!Number.isFinite(issuedMs) || Math.abs(nowMs - issuedMs) > PQC_ENVELOPE_MAX_SKEW_MS) {
            throw new Error("PQC auth envelope timestamp expired or invalid");
        }
    }
    const replayDigest = crypto_1.default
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
    const sharedSecret = getMlKem768().decapsulate(new Uint8Array(encapsulatedKey), keyEntry.kemSecretKey);
    const aesKey = Buffer.from(crypto_1.default.hkdfSync("sha256", Buffer.from(sharedSecret), encapsulatedKey, Buffer.from(`masterhrms-pqc-aes256gcm:${keyEntry.keyId}`, "utf8"), 32));
    const rawCiphertext = Buffer.from(envelope.ciphertextB64, "base64");
    let ciphertext;
    let authTag;
    if (typeof envelope.authTagB64 === "string" && envelope.authTagB64.length > 0) {
        ciphertext = rawCiphertext;
        authTag = Buffer.from(envelope.authTagB64, "base64");
    }
    else {
        if (rawCiphertext.length <= 16) {
            throw new Error("Invalid encrypted PQC payload length");
        }
        ciphertext = rawCiphertext.subarray(0, rawCiphertext.length - 16);
        authTag = rawCiphertext.subarray(rawCiphertext.length - 16);
    }
    if (authTag.length !== 16) {
        throw new Error("Invalid AES-256-GCM auth tag length");
    }
    const decipher = crypto_1.default.createDecipheriv("aes-256-gcm", aesKey, iv);
    decipher.setAAD(Buffer.from(`masterhrms-pqc-v1:${keyEntry.keyId}`, "utf8"));
    decipher.setAuthTag(authTag);
    const plaintextBuf = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const parsed = JSON.parse(plaintextBuf.toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Decrypted PQC envelope payload must be an object");
    }
    return {
        payload: parsed,
        keyId: keyEntry.keyId,
        alg: "ML-KEM-768-AES-256-GCM",
    };
}
function computeTokenDigest(token) {
    return crypto_1.default.createHash("sha256").update(token, "utf8").digest("base64url");
}
function buildDsaTokenMessage(tokenDigest) {
    return new Uint8Array(Buffer.from(`masterhrms-pqc-jwt-v1:${tokenDigest}`, "utf8"));
}
function computePqcSignatureHash(signatureB64u) {
    const sigBuf = Buffer.from(signatureB64u, "base64url");
    return crypto_1.default.createHash("sha256").update(sigBuf).digest("base64url");
}
function signJwtWithPqc(token) {
    const active = getActivePqcKeyRing();
    const tokenDigest = computeTokenDigest(token);
    const msg = buildDsaTokenMessage(tokenDigest);
    const sig = getMlDsa65().sign(msg, active.dsaSecretKey);
    const signatureB64u = Buffer.from(sig).toString("base64url");
    const sigHash = crypto_1.default.createHash("sha256").update(sig).digest("base64url");
    return {
        alg: exports.PQC_SIG_ALGORITHM,
        keyId: active.keyId,
        signatureB64u,
        tokenDigest,
        sigHash,
    };
}
function verifyJwtWithPqc(token, signatureB64u, expectedSigHash, preferredKeyId) {
    if (!token || !signatureB64u) {
        return { valid: false };
    }
    let sigBuf;
    try {
        sigBuf = Buffer.from(signatureB64u, "base64url");
    }
    catch {
        return { valid: false };
    }
    if (sigBuf.length !== 3309) {
        return { valid: false };
    }
    if (expectedSigHash) {
        const actualSigHash = crypto_1.default.createHash("sha256").update(sigBuf).digest("base64url");
        if (!(0, crypto_config_1.timingSafeEqualString)(actualSigHash, expectedSigHash)) {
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
        }
        catch {
            // Try next key in ring
        }
    }
    return { valid: false };
}
function signMonolithicHybridJwt(payload, expiresInSeconds = 7 * 24 * 60 * 60) {
    const active = getActivePqcKeyRing();
    const nowSec = Math.floor(Date.now() / 1000);
    const fullPayload = {
        ...payload,
        iat: typeof payload.iat === "number" ? payload.iat : nowSec,
        exp: typeof payload.exp === "number" ? payload.exp : nowSec + expiresInSeconds,
        pqcAlg: exports.PQC_SIG_ALGORITHM,
        pqcKid: active.keyId,
    };
    const headerB64u = Buffer.from(JSON.stringify({
        alg: "PQC-HYBRID-MLDSA65-HS256",
        typ: "JWT",
        kid: active.keyId,
    }), "utf8").toString("base64url");
    const payloadB64u = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
    const signingInput = `${headerB64u}.${payloadB64u}`;
    const hsSig = crypto_1.default
        .createHmac("sha256", (0, crypto_config_1.getJwtSecret)())
        .update(signingInput, "utf8")
        .digest("base64url");
    const dsaSig = Buffer.from(getMlDsa65().sign(new Uint8Array(Buffer.from(signingInput, "utf8")), active.dsaSecretKey)).toString("base64url");
    return `${signingInput}.${hsSig}~${dsaSig}`;
}
function verifyMonolithicHybridJwt(token) {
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
    const header = JSON.parse(Buffer.from(headerB64u, "base64url").toString("utf8"));
    if (header?.alg !== "PQC-HYBRID-MLDSA65-HS256") {
        throw new Error("Unsupported hybrid JWT algorithm");
    }
    const signingInput = `${headerB64u}.${payloadB64u}`;
    const expectedHsSig = crypto_1.default
        .createHmac("sha256", (0, crypto_config_1.getJwtSecret)())
        .update(signingInput, "utf8")
        .digest("base64url");
    if (!(0, crypto_config_1.timingSafeEqualString)(hsSigB64u, expectedHsSig)) {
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
        }
        catch {
            return false;
        }
    });
    if (!pqcOk) {
        throw new Error("Invalid hybrid JWT ML-DSA-65 signature");
    }
    const decoded = JSON.parse(Buffer.from(payloadB64u, "base64url").toString("utf8"));
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof decoded.nbf === "number" && nowSec < decoded.nbf) {
        throw new Error("Token not active yet");
    }
    if (typeof decoded.exp === "number" && nowSec >= decoded.exp) {
        throw new Error("Token expired");
    }
    return decoded;
}
