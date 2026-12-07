import crypto from "crypto";
import { describe, it, expect } from "vitest";
import {
  getPqcHandshakeDescriptor,
  decryptPqcLoginEnvelope,
  verifyJwtWithPqc,
  PQC_PROTOCOL_VERSION,
  PQC_KEM_ALGORITHM,
  PQC_SIG_ALGORITHM,
  PQC_KDF_ALGORITHM,
} from "../lib/pqc-crypto.js";
import {
  issueHybridSessionToken,
  generateMonolithicPqcToken,
  verifyToken,
} from "../lib/jwt.js";
import {
  hashPasswordQueued,
  verifyPasswordQueued,
  isArgon2idHash,
  isLegacyBcryptHash,
} from "../lib/password-worker-pool.js";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ml_kem768 } = require("@noble/post-quantum/ml-kem.js") as {
  ml_kem768: {
    encapsulate: (pub: Uint8Array) => { cipherText: Uint8Array; sharedSecret: Uint8Array };
  };
};

function sealEnvelopeForTest(
  handshake: ReturnType<typeof getPqcHandshakeDescriptor>,
  payload: Record<string, unknown>,
  options: { combineAuthTag?: boolean; issuedAt?: number } = {}
) {
  const kemPub = Buffer.from(handshake.kemPublicKeyB64, "base64");
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(new Uint8Array(kemPub));
  const encKeyBuf = Buffer.from(cipherText);

  const aesKey = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      Buffer.from(sharedSecret),
      encKeyBuf,
      Buffer.from(`masterhrms-pqc-aes256gcm:${handshake.keyId}`, "utf8"),
      32
    )
  );

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", aesKey, iv);
  cipher.setAAD(Buffer.from(`masterhrms-pqc-v1:${handshake.keyId}`, "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(payload), "utf8")),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    v: 1 as const,
    alg: "ML-KEM-768-AES-256-GCM" as const,
    keyId: handshake.keyId,
    encapsulatedKeyB64: encKeyBuf.toString("base64"),
    ivB64: iv.toString("base64"),
    ciphertextB64: options.combineAuthTag
      ? Buffer.concat([ciphertext, authTag]).toString("base64")
      : ciphertext.toString("base64"),
    ...(options.combineAuthTag ? {} : { authTagB64: authTag.toString("base64") }),
    issuedAt: options.issuedAt ?? Date.now(),
    nonce: crypto.randomBytes(12).toString("base64"),
  };
}

describe("Post-Quantum Cryptography Authentication Suite", () => {
  it("exposes valid NIST FIPS 203 ML-KEM-768 and FIPS 204 ML-DSA-65 handshake parameters", () => {
    const descriptor = getPqcHandshakeDescriptor();
    expect(descriptor.protocol).toBe(PQC_PROTOCOL_VERSION);
    expect(descriptor.kem).toBe(PQC_KEM_ALGORITHM);
    expect(descriptor.sig).toBe(PQC_SIG_ALGORITHM);
    expect(descriptor.kdf).toBe(PQC_KDF_ALGORITHM);
    expect(descriptor.keyId.startsWith("pqc-v1-")).toBe(true);
    expect(Buffer.from(descriptor.kemPublicKeyB64, "base64").length).toBe(1184);
    expect(Buffer.from(descriptor.dsaPublicKeyB64, "base64").length).toBe(1952);
  });

  it("encapsulates and decrypts ML-KEM-768 + AES-256-GCM login envelopes (split and WebCrypto combined tags)", () => {
    const handshake = getPqcHandshakeDescriptor();
    const secretCredentials = { email: "pqc.user@company.com", password: "QuantumSafePassword!2026" };

    const splitEnvelope = sealEnvelopeForTest(handshake, secretCredentials, { combineAuthTag: false });
    const decryptedSplit = decryptPqcLoginEnvelope(splitEnvelope);
    expect(decryptedSplit.payload.email).toBe(secretCredentials.email);
    expect(decryptedSplit.payload.password).toBe(secretCredentials.password);
    expect(decryptedSplit.keyId).toBe(handshake.keyId);

    const combinedEnvelope = sealEnvelopeForTest(handshake, secretCredentials, { combineAuthTag: true });
    const decryptedCombined = decryptPqcLoginEnvelope(combinedEnvelope);
    expect(decryptedCombined.payload.email).toBe(secretCredentials.email);
    expect(decryptedCombined.payload.password).toBe(secretCredentials.password);
  });

  it("rejects tampered envelopes, stale timestamps, and replayed ciphertexts", () => {
    const handshake = getPqcHandshakeDescriptor();
    const fresh = sealEnvelopeForTest(handshake, { email: "victim@company.com", password: "Secret" });

    // 1. Replay detection
    const first = decryptPqcLoginEnvelope(fresh);
    expect(first.payload.email).toBe("victim@company.com");
    expect(() => decryptPqcLoginEnvelope(fresh)).toThrow(/replay/i);

    // 2. Tampered ciphertext fails AES-GCM authentication
    const tampered = sealEnvelopeForTest(handshake, { email: "a@b.com", password: "123" });
    const ctBuf = Buffer.from(tampered.ciphertextB64, "base64");
    ctBuf[0] ^= 0xff;
    tampered.ciphertextB64 = ctBuf.toString("base64");
    expect(() => decryptPqcLoginEnvelope(tampered)).toThrow();

    // 3. Stale timestamp rejected
    const expired = sealEnvelopeForTest(
      handshake,
      { email: "a@b.com", password: "123" },
      { issuedAt: Date.now() - 20 * 60 * 1000 }
    );
    expect(() => decryptPqcLoginEnvelope(expired)).toThrow(/timestamp expired/i);
  });

  it("issues compact hybrid session tokens signed by ML-DSA-65 and detects tampering", () => {
    const { token, pqcProof } = issueHybridSessionToken({
      userId: "user-123",
      email: "admin@company.com",
      tenantId: "tenant-1",
      roles: ["tenant_admin"],
      sessionId: "sess-1",
    });

    // Cookie-safe size check (< 4096 bytes)
    expect(token.length).toBeLessThan(1200);
    expect(Buffer.from(pqcProof.signatureB64u, "base64url").length).toBe(3309);

    const decoded = verifyToken(token);
    expect(decoded.userId).toBe("user-123");
    expect(decoded.pqcAlg).toBe("ML-DSA-65");
    expect(decoded.pqcKid).toBe(pqcProof.keyId);

    const verified = verifyJwtWithPqc(token, pqcProof.signatureB64u, pqcProof.sigHash, decoded.pqcKid);
    expect(verified.valid).toBe(true);

    // Tampered proof signature fails
    const sigBytes = Buffer.from(pqcProof.signatureB64u, "base64url");
    sigBytes[10] ^= 0x01;
    const tamperedSig = verifyJwtWithPqc(token, sigBytes.toString("base64url"));
    expect(tamperedSig.valid).toBe(false);

    // Monolithic PQC-HYBRID-MLDSA65-HS256 token roundtrip
    const monolithic = generateMonolithicPqcToken({
      userId: "user-456",
      email: "mobile@company.com",
      roles: ["employee"],
      sessionId: "sess-2",
    });
    expect(monolithic.includes("~")).toBe(true);
    const decodedMonolithic = verifyToken(monolithic);
    expect(decodedMonolithic.userId).toBe("user-456");
    expect(decodedMonolithic.pqcAlg).toBe("ML-DSA-65");
  });

  it("hashes new passwords with Argon2id and remains compatible with legacy bcrypt hashes", async () => {
    const argonHash = await hashPasswordQueued("PostQuantum!2026");
    expect(isArgon2idHash(argonHash)).toBe(true);
    expect(isLegacyBcryptHash(argonHash)).toBe(false);
    expect(await verifyPasswordQueued("PostQuantum!2026", argonHash)).toBe(true);
    expect(await verifyPasswordQueued("WrongPassword", argonHash)).toBe(false);

    const legacyHash = await hashPasswordQueued("LegacyPassword!2026", { algorithm: "bcrypt", rounds: 8 });
    expect(isLegacyBcryptHash(legacyHash)).toBe(true);
    expect(isArgon2idHash(legacyHash)).toBe(false);
    expect(await verifyPasswordQueued("LegacyPassword!2026", legacyHash)).toBe(true);
    expect(await verifyPasswordQueued("WrongPassword", legacyHash)).toBe(false);
  });
});
