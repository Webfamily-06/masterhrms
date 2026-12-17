"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDerivedEncryptionKey = getDerivedEncryptionKey;
exports.encryptEmailSecret = encryptEmailSecret;
exports.decryptEmailSecretDetailed = decryptEmailSecretDetailed;
exports.decryptEmailSecret = decryptEmailSecret;
exports.tryDecryptEmailSecret = tryDecryptEmailSecret;
exports.inspectAccountCredentialHealth = inspectAccountCredentialHealth;
exports.isPrivateIp = isPrivateIp;
exports.validateHostForSsrf = validateHostForSsrf;
const crypto_1 = __importDefault(require("crypto"));
const promises_1 = __importDefault(require("dns/promises"));
const crypto_config_1 = require("../../lib/crypto-config");
// ─── AES-256-GCM Secret Encryption Engine ────────────────────────
function getDerivedEncryptionKey() {
    return (0, crypto_config_1.getEmailCryptoKeysDetailed)().active;
}
function encryptEmailSecret(plaintext) {
    if (typeof plaintext !== "string") {
        throw new Error("Secret plaintext must be a string");
    }
    const key = getDerivedEncryptionKey();
    const iv = crypto_1.default.randomBytes(12); // Standard 96-bit IV for GCM
    const cipher = crypto_1.default.createCipheriv("aes-256-gcm", key, iv);
    let ciphertext = cipher.update(plaintext, "utf8", "hex");
    ciphertext += cipher.final("hex");
    const authTag = cipher.getAuthTag().toString("hex");
    return {
        ciphertext,
        iv: iv.toString("hex"),
        authTag,
    };
}
function decryptEmailSecretDetailed(encrypted, customKey) {
    if (!encrypted?.ciphertext || !encrypted?.iv || !encrypted?.authTag) {
        const err = new Error("Missing ciphertext, IV, or authentication tag for decryption");
        err.code = "MAIL_CRYPTO_INVALID_PAYLOAD";
        throw err;
    }
    if (!/^[0-9a-f]+$/i.test(encrypted.ciphertext) || encrypted.ciphertext.length % 2 !== 0) {
        const err = new Error("Invalid ciphertext encoding: expected even-length hex payload");
        err.code = "MAIL_CRYPTO_INVALID_PAYLOAD";
        throw err;
    }
    const iv = Buffer.from(encrypted.iv, "hex");
    const authTag = Buffer.from(encrypted.authTag, "hex");
    if (iv.length !== 12) {
        const err = new Error(`Invalid IV length: expected 12 bytes, got ${iv.length}`);
        err.code = "MAIL_CRYPTO_INVALID_PAYLOAD";
        throw err;
    }
    if (authTag.length !== 16) {
        const err = new Error(`Invalid auth tag length: expected 16 bytes, got ${authTag.length}`);
        err.code = "MAIL_CRYPTO_INVALID_PAYLOAD";
        throw err;
    }
    const { active, legacy } = (0, crypto_config_1.getEmailCryptoKeysDetailed)();
    const candidateKeys = customKey ? [customKey] : [active, ...legacy];
    for (let i = 0; i < candidateKeys.length; i++) {
        const key = candidateKeys[i];
        try {
            const decipher = crypto_1.default.createDecipheriv("aes-256-gcm", key, iv);
            decipher.setAuthTag(authTag);
            let plaintext = decipher.update(encrypted.ciphertext, "hex", "utf8");
            plaintext += decipher.final("utf8");
            return {
                plaintext,
                usedLegacyKey: customKey ? false : i > 0,
                keyIndex: i,
                keyFingerprint: (0, crypto_config_1.getKeyFingerprint)(key),
            };
        }
        catch {
            // Try next key in ring / legacy candidates
        }
    }
    const err = new Error("Failed to decrypt email credential: ciphertext authentication failed across all configured keys.");
    err.code = "MAIL_CRYPTO_KEY_MISMATCH";
    throw err;
}
function decryptEmailSecret(encrypted, customKey) {
    return decryptEmailSecretDetailed(encrypted, customKey).plaintext;
}
function tryDecryptEmailSecret(encrypted, customKey) {
    if (!encrypted?.ciphertext || !encrypted?.iv || !encrypted?.authTag) {
        return { ok: false, code: "MISSING", message: "No stored email credentials found." };
    }
    try {
        const res = decryptEmailSecretDetailed(encrypted, customKey);
        return { ok: true, code: "OK", ...res };
    }
    catch (err) {
        const code = err?.code === "MAIL_CRYPTO_INVALID_PAYLOAD"
            ? "MAIL_CRYPTO_INVALID_PAYLOAD"
            : "MAIL_CRYPTO_KEY_MISMATCH";
        return { ok: false, code, message: err?.message || "Failed to decrypt email credential." };
    }
}
/**
 * Inspect whether an email account's stored encrypted credentials can be decrypted
 * under the active server encryption key ring. Records without stored ciphers
 * return `{ decryptError: false }` so legacy/mock test fixtures stay compatible.
 */
function inspectAccountCredentialHealth(acc) {
    if (acc?.incomingPassCipher && acc?.incomingPassIv && acc?.incomingPassAuthTag) {
        const dec = tryDecryptEmailSecret({
            ciphertext: acc.incomingPassCipher,
            iv: acc.incomingPassIv,
            authTag: acc.incomingPassAuthTag,
        });
        if (!dec.ok) {
            return {
                decryptError: true,
                decryptCode: dec.code === "MAIL_CRYPTO_INVALID_PAYLOAD"
                    ? "MAIL_CRYPTO_INVALID_PAYLOAD"
                    : "MAIL_CRYPTO_KEY_MISMATCH",
                decryptTarget: "incoming",
                message: "Stored email credentials could not be decrypted with the active server key. Please reconnect this mailbox account.",
            };
        }
    }
    if (acc?.smtpPassCipher && acc?.smtpPassIv && acc?.smtpPassAuthTag) {
        const decSmtp = tryDecryptEmailSecret({
            ciphertext: acc.smtpPassCipher,
            iv: acc.smtpPassIv,
            authTag: acc.smtpPassAuthTag,
        });
        if (!decSmtp.ok) {
            return {
                decryptError: true,
                decryptCode: decSmtp.code === "MAIL_CRYPTO_INVALID_PAYLOAD"
                    ? "MAIL_CRYPTO_INVALID_PAYLOAD"
                    : "MAIL_CRYPTO_KEY_MISMATCH",
                decryptTarget: "smtp",
                message: "Stored SMTP credentials could not be decrypted with the active server key. Please reconnect this mailbox account.",
            };
        }
    }
    return { decryptError: false };
}
// ─── SSRF Protection & Host Validation ─────────────────────────────
const BLOCKED_HOST_PATTERNS = [
    /^localhost$/i,
    /^127\./,
    /^0\.0\.0\.0$/,
    /^::1$/,
    /^169\.254\./, // AWS/Cloud metadata & link-local
    /^10\./, // Private RFC1918 Class A
    /^192\.168\./, // Private RFC1918 Class C
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./, // Private RFC1918 Class B
    /^fc00:/i, // IPv6 Unique Local Address
    /^fe80:/i, // IPv6 Link-Local
];
function isPrivateIp(ip) {
    return BLOCKED_HOST_PATTERNS.some((pattern) => pattern.test(ip));
}
async function validateHostForSsrf(hostname) {
    const trimmed = hostname.trim();
    if (!trimmed) {
        return { valid: false, reason: "Hostname cannot be empty" };
    }
    // Check static disallowed names
    if (BLOCKED_HOST_PATTERNS.some((pattern) => pattern.test(trimmed))) {
        return { valid: false, reason: `Host ${trimmed} is a private, loopback, or metadata address (SSRF prohibited)` };
    }
    // Resolve hostname to IP to catch DNS rebinding or internal aliases
    try {
        const addresses = await promises_1.default.lookup(trimmed, { all: true });
        for (const record of addresses) {
            if (isPrivateIp(record.address)) {
                return {
                    valid: false,
                    reason: `Host ${trimmed} resolves to restricted IP ${record.address} (SSRF prohibited)`,
                };
            }
        }
    }
    catch (err) {
        // DNS resolution failure
        return { valid: false, reason: `Cannot resolve hostname ${trimmed}: ${err.message}` };
    }
    return { valid: true };
}
