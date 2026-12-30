"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentPiiKeyVersion = getCurrentPiiKeyVersion;
exports.validatePiiEncryptionConfig = validatePiiEncryptionConfig;
exports.isEncryptedPii = isEncryptedPii;
exports.extractPiiKeyVersion = extractPiiKeyVersion;
exports.encryptPii = encryptPii;
exports.decryptPii = decryptPii;
exports.reencryptPii = reencryptPii;
exports.computePiiBlindIndex = computePiiBlindIndex;
exports.maskIdentifier = maskIdentifier;
exports.buildEmployeePiiDualWriteData = buildEmployeePiiDualWriteData;
exports.readEmployeePii = readEmployeePii;
const crypto_1 = __importDefault(require("crypto"));
/**
 * FIX-017 (GAP-002 / P3-02): Field-level AES-256-GCM envelope encryption, key versioning,
 * safe key rotation, dual-write helpers & HMAC-SHA256 blind indexing for sensitive Indian
 * statutory & banking identifiers: PAN, Aadhaar, UAN, ESI Number, PF Number, Bank Account, IFSC.
 *
 * Supported ciphertext formats:
 *   - Legacy (backfilled Phase 1–3): `enc:v1:<ivHex>:<authTagHex>:<ciphertextHex>`
 *   - Versioned (Phase 4+):          `enc:v1:k<version>:<ivHex>:<authTagHex>:<ciphertextHex>`
 *
 * Env vars:
 *   - PII_ENCRYPTION_KEY          (required in production; primary active key)
 *   - PII_KEY_VERSION             (optional, default "1"; numeric/alphanumeric tag e.g. "2")
 *   - PII_ENCRYPTION_KEY_PREVIOUS (optional; prior key retained for zero-downtime rotation)
 *   - PII_KEY_RING                (optional JSON object e.g. {"1":"old","2":"new"} for multi-version decryption)
 *   - PII_BLIND_INDEX_KEY         (optional dedicated HMAC key; defaults to PII_ENCRYPTION_KEY)
 */
const PREFIX_LEGACY = "enc:v1:";
const ALGO = "aes-256-gcm";
const IV_BYTES = 12;
function deriveKey(rawSecret, purpose) {
    return crypto_1.default.createHash("sha256").update(`masterhrms:pii:${purpose}:v1:${rawSecret}`, "utf8").digest();
}
function getCurrentPiiKeyVersion() {
    const raw = (process.env.PII_KEY_VERSION || "1").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    return raw || "1";
}
/**
 * Secret-free configuration validator for startup / pre-rotation checks.
 * Never returns or logs raw key values.
 */
function validatePiiEncryptionConfig() {
    const errors = [];
    const warnings = [];
    const primary = (process.env.PII_ENCRYPTION_KEY || "").trim();
    const prev = (process.env.PII_ENCRYPTION_KEY_PREVIOUS || "").trim();
    const bidx = (process.env.PII_BLIND_INDEX_KEY || "").trim();
    const keyVersion = getCurrentPiiKeyVersion();
    let keyRingVersions = [];
    try {
        keyRingVersions = Array.from(parseKeyRing().keys());
    }
    catch (err) {
        errors.push(err?.message || "Invalid PII_KEY_RING JSON.");
    }
    if (!primary) {
        if (process.env.NODE_ENV === "production") {
            errors.push("PII_ENCRYPTION_KEY is required in production.");
        }
        else {
            warnings.push("PII_ENCRYPTION_KEY is unset (non-production fallback active).");
        }
    }
    else if (primary.length < 32) {
        warnings.push("PII_ENCRYPTION_KEY is shorter than 32 characters; use 32+ random bytes (base64).");
    }
    if (!bidx) {
        warnings.push("PII_BLIND_INDEX_KEY is not separately configured; blind indexes will derive from PII_ENCRYPTION_KEY and will change upon encryption key rotation.");
    }
    else if (bidx === primary) {
        warnings.push("PII_BLIND_INDEX_KEY equals PII_ENCRYPTION_KEY; use a distinct random key.");
    }
    if (keyVersion !== "1" && !prev && !keyRingVersions.includes("1")) {
        warnings.push(`PII_KEY_VERSION=${keyVersion} is set without PII_ENCRYPTION_KEY_PREVIOUS or key version "1" in PII_KEY_RING.`);
    }
    return {
        ok: errors.length === 0,
        keyVersion,
        primaryKeyConfigured: Boolean(primary),
        primaryKeyLength: primary.length,
        previousKeyConfigured: Boolean(prev),
        keyRingVersions,
        dedicatedBlindIndexKeyConfigured: Boolean(bidx),
        warnings,
        errors,
    };
}
function getPrimaryRawSecret() {
    const secret = (process.env.PII_ENCRYPTION_KEY || "").trim();
    if (secret)
        return secret;
    if (process.env.NODE_ENV === "production") {
        throw new Error("[CRITICAL SECURITY] PII_ENCRYPTION_KEY must be configured in production for statutory/bank PII encryption.");
    }
    return (process.env.JWT_SECRET || "dev-only-non-production-pii-key-change-me").trim();
}
function parseKeyRing() {
    const map = new Map();
    const raw = (process.env.PII_KEY_RING || "").trim();
    if (!raw)
        return map;
    try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
            for (const [ver, secret] of Object.entries(parsed)) {
                if (typeof secret === "string" && secret.trim()) {
                    map.set(String(ver).trim(), secret.trim());
                }
            }
        }
    }
    catch {
        throw new Error("Invalid PII_KEY_RING JSON configuration.");
    }
    return map;
}
function getCandidateEncKeys(preferredVersion) {
    const orderedSecrets = [];
    const ring = parseKeyRing();
    if (preferredVersion && ring.has(preferredVersion)) {
        orderedSecrets.push(ring.get(preferredVersion));
    }
    orderedSecrets.push(getPrimaryRawSecret());
    const prev = (process.env.PII_ENCRYPTION_KEY_PREVIOUS || "").trim();
    if (prev)
        orderedSecrets.push(prev);
    for (const s of ring.values()) {
        orderedSecrets.push(s);
    }
    const unique = Array.from(new Set(orderedSecrets.filter(Boolean)));
    return unique.map((s) => deriveKey(s, "enc"));
}
function isEncryptedPii(value) {
    return typeof value === "string" && value.startsWith(PREFIX_LEGACY);
}
/**
 * Extracts key version tag (`"1"`, `"2"`, etc.) from a ciphertext envelope.
 * Returns `"1"` for legacy unversioned `enc:v1:<iv>:<tag>:<data>` envelopes.
 */
function extractPiiKeyVersion(stored) {
    if (!isEncryptedPii(stored))
        return null;
    const parts = String(stored).slice(PREFIX_LEGACY.length).split(":");
    if (parts.length === 4 && parts[0].startsWith("k")) {
        return parts[0].slice(1) || "1";
    }
    if (parts.length === 3) {
        return "1";
    }
    return null;
}
/**
 * Encrypt a plaintext sensitive identifier with AES-256-GCM, version tag & fresh random 96-bit IV.
 * Idempotent: returns already-encrypted values unchanged (use `reencryptPii` for key rotation).
 */
function encryptPii(plaintext) {
    if (plaintext === null || plaintext === undefined)
        return null;
    const trimmed = String(plaintext).trim();
    if (!trimmed)
        return null;
    if (isEncryptedPii(trimmed))
        return trimmed;
    const version = getCurrentPiiKeyVersion();
    const key = deriveKey(getPrimaryRawSecret(), "enc");
    const iv = crypto_1.default.randomBytes(IV_BYTES);
    const cipher = crypto_1.default.createCipheriv(ALGO, key, iv);
    const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${PREFIX_LEGACY}k${version}:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}
/**
 * Decrypt an AES-256-GCM ciphertext (supports both legacy `enc:v1:` and versioned `enc:v1:k<N>:`).
 * Tries version-matched key, active primary key, `PII_ENCRYPTION_KEY_PREVIOUS`, then `PII_KEY_RING`.
 * Plaintext legacy rows pass through untouched during dual-read transition.
 */
function decryptPii(stored) {
    if (stored === null || stored === undefined)
        return null;
    if (!isEncryptedPii(stored))
        return stored;
    const parts = stored.slice(PREFIX_LEGACY.length).split(":");
    let preferredVersion = null;
    let ivHex = "";
    let authTagHex = "";
    let dataHex = "";
    if (parts.length === 4 && parts[0].startsWith("k")) {
        preferredVersion = parts[0].slice(1) || null;
        [, ivHex, authTagHex, dataHex] = parts;
    }
    else if (parts.length === 3) {
        preferredVersion = "1";
        [ivHex, authTagHex, dataHex] = parts;
    }
    else {
        throw new Error("Malformed PII ciphertext envelope.");
    }
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const data = Buffer.from(dataHex, "hex");
    let lastErr;
    for (const key of getCandidateEncKeys(preferredVersion)) {
        try {
            const decipher = crypto_1.default.createDecipheriv(ALGO, key, iv);
            decipher.setAuthTag(authTag);
            const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
            return decrypted.toString("utf8");
        }
        catch (err) {
            lastErr = err;
        }
    }
    throw new Error(`Failed to decrypt PII value: ${lastErr instanceof Error ? lastErr.message : "authentication tag mismatch"}`);
}
/**
 * Decrypt under any trusted key in the ring and re-encrypt under the current active key & version.
 * Used during zero-downtime key rotation (`--rotate`).
 */
function reencryptPii(stored) {
    if (!stored)
        return null;
    const plain = decryptPii(stored);
    if (!plain)
        return null;
    return encryptPii(plain);
}
/**
 * Compute deterministic, tenant-scoped HMAC-SHA256 blind index for exact-match lookups
 * and uniqueness constraints without exposing plaintext values in PostgreSQL indexes.
 */
function computePiiBlindIndex(tenantId, field, plaintext) {
    if (!plaintext)
        return null;
    const normalized = String(plaintext).trim().toUpperCase().replace(/\s+/g, "");
    if (!normalized)
        return null;
    const indexKey = deriveKey((process.env.PII_BLIND_INDEX_KEY || getPrimaryRawSecret()).trim(), "bidx");
    return crypto_1.default
        .createHmac("sha256", indexKey)
        .update(`${tenantId}:${field}:${normalized}`, "utf8")
        .digest("hex");
}
/**
 * Mask an identifier safely for UI/log display after decryption in memory.
 */
function maskIdentifier(value, visibleSuffix = 4) {
    if (!value)
        return null;
    const clean = String(value).trim();
    if (clean.length <= visibleSuffix)
        return "•".repeat(clean.length);
    return "•".repeat(Math.max(4, clean.length - visibleSuffix)) + clean.slice(-visibleSuffix);
}
/**
 * Build dual-write encrypted + blind-index Prisma fields for Employee create/update payloads.
 * Only sets fields whose plaintext keys are explicitly present in `input`.
 * Fails safely (no crash in dev/test when key unset) while strictly encrypting in production.
 */
function buildEmployeePiiDualWriteData(tenantId, input) {
    const out = {};
    const has = (k) => Object.prototype.hasOwnProperty.call(input, k) && input[k] !== undefined;
    if (has("pan")) {
        const val = input.pan ? String(input.pan).trim().toUpperCase() : null;
        out.panEnc = val ? encryptPii(val) : null;
        out.panBidx = val ? computePiiBlindIndex(tenantId, "pan", val) : null;
    }
    if (has("aadhaar")) {
        const val = input.aadhaar ? String(input.aadhaar).trim() : null;
        out.aadhaarEnc = val ? encryptPii(val) : null;
        out.aadhaarBidx = val ? computePiiBlindIndex(tenantId, "aadhaar", val) : null;
    }
    if (has("uan")) {
        const val = input.uan ? String(input.uan).trim() : null;
        out.uanEnc = val ? encryptPii(val) : null;
        out.uanBidx = val ? computePiiBlindIndex(tenantId, "uan", val) : null;
    }
    if (has("esiNumber")) {
        const val = input.esiNumber ? String(input.esiNumber).trim() : null;
        out.esiNumberEnc = val ? encryptPii(val) : null;
        out.esiNumberBidx = val ? computePiiBlindIndex(tenantId, "esi_number", val) : null;
    }
    if (has("pfNumber")) {
        const val = input.pfNumber ? String(input.pfNumber).trim() : null;
        out.pfNumberEnc = val ? encryptPii(val) : null;
        out.pfNumberBidx = val ? computePiiBlindIndex(tenantId, "pf_number", val) : null;
    }
    if (has("bankAccount")) {
        const val = input.bankAccount ? String(input.bankAccount).trim() : null;
        out.bankAccountEnc = val ? encryptPii(val) : null;
        out.bankAccountBidx = val ? computePiiBlindIndex(tenantId, "bank_account", val) : null;
    }
    if (has("bankIfsc")) {
        const val = input.bankIfsc ? String(input.bankIfsc).trim().toUpperCase() : null;
        out.bankIfscEnc = val ? encryptPii(val) : null;
    }
    return out;
}
/**
 * Dual-read helper: prefers decrypting `*_enc` columns, falling back to legacy plaintext columns
 * during the Phase 4 migration window.
 */
function readEmployeePii(row) {
    const safeDec = (enc, plain) => {
        if (enc && isEncryptedPii(enc))
            return decryptPii(enc);
        return plain ?? null;
    };
    return {
        pan: safeDec(row.panEnc ?? row.pan_enc, row.pan),
        aadhaar: safeDec(row.aadhaarEnc ?? row.aadhaar_enc, row.aadhaar),
        uan: safeDec(row.uanEnc ?? row.uan_enc, row.uan),
        esiNumber: safeDec(row.esiNumberEnc ?? row.esi_number_enc, row.esiNumber ?? row.esi_number),
        pfNumber: safeDec(row.pfNumberEnc ?? row.pf_number_enc, row.pfNumber ?? row.pf_number),
        bankAccount: safeDec(row.bankAccountEnc ?? row.bank_account_enc, row.bankAccount ?? row.bank_account),
        bankIfsc: safeDec(row.bankIfscEnc ?? row.bank_ifsc_enc, row.bankIfsc ?? row.bank_ifsc),
    };
}
