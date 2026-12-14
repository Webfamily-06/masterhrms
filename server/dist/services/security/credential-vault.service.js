"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CredentialVaultService = exports.CredentialVaultError = void 0;
const crypto_1 = __importDefault(require("crypto"));
const crypto_config_1 = require("../../lib/crypto-config");
class CredentialVaultError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.name = "CredentialVaultError";
        this.code = code;
    }
}
exports.CredentialVaultError = CredentialVaultError;
const ENVELOPE_VERSION = "v1";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const KEY_BYTES = 32;
const VAULT_HKDF_SALT = Buffer.from("master-hrms-credential-vault-salt-v1", "utf8");
const VAULT_HKDF_INFO = Buffer.from("master-hrms-credential-vault-aes-256-gcm-v1", "utf8");
/**
 * Known non-secret vendor key format prefixes (sorted longest-first).
 * Arbitrary prefixes are NEVER preserved by `maskSecret`.
 */
const KNOWN_NON_SECRET_PREFIXES = [
    "sk-ant-api03-",
    "sk-proj-",
    "sk-ant-",
    "sk_live_",
    "sk_test_",
    "pk_live_",
    "pk_test_",
    "rk_live_",
    "rk_test_",
    "whsec_",
    "xoxb-",
    "xoxp-",
    "ghp_",
    "gho_",
    "AIza",
];
function deriveVaultKey(baseKey) {
    const derived = crypto_1.default.hkdfSync("sha256", baseKey, VAULT_HKDF_SALT, VAULT_HKDF_INFO, KEY_BYTES);
    return Buffer.from(derived);
}
function validateExplicitKey(key) {
    if (!Buffer.isBuffer(key) || key.length !== KEY_BYTES) {
        throw new CredentialVaultError("INVALID_KEY", `Vault key must be a ${KEY_BYTES}-byte Buffer (received ${Buffer.isBuffer(key) ? key.length : typeof key}).`);
    }
    return key;
}
function deduplicateKeys(keys) {
    const unique = [];
    for (const candidate of keys) {
        if (!unique.some((existing) => existing.equals(candidate))) {
            unique.push(candidate);
        }
    }
    return unique;
}
function resolveVaultKeys() {
    // Propagates CryptoConfigurationError unchanged when production keys are unset/weak
    const { active, legacy } = (0, crypto_config_1.getSettingsEncryptionKeys)();
    return {
        active: deriveVaultKey(active),
        legacy: legacy.map(deriveVaultKey),
    };
}
function buildTenantAad(tenantId, namespace) {
    if (typeof tenantId !== "string" || typeof namespace !== "string") {
        throw new CredentialVaultError("INVALID_TENANT_OR_NAMESPACE", "Both tenantId and namespace must be non-empty strings.");
    }
    const cleanTenantId = tenantId.trim();
    const cleanNamespace = namespace.trim();
    if (!cleanTenantId || !cleanNamespace) {
        throw new CredentialVaultError("INVALID_TENANT_OR_NAMESPACE", "Both tenantId and namespace must be non-empty strings.");
    }
    if (cleanTenantId.includes(":") || cleanTenantId.includes("\0") || cleanNamespace.includes("\0")) {
        throw new CredentialVaultError("INVALID_TENANT_OR_NAMESPACE", "tenantId must not contain ':' or null bytes, and namespace must not contain null bytes.");
    }
    return Buffer.from(`${cleanTenantId}:${cleanNamespace}`, "utf8");
}
function decodeBase64Strict(encoded, allowEmpty = false) {
    if (typeof encoded !== "string") {
        throw new CredentialVaultError("MALFORMED_ENVELOPE", "Envelope segment is not a string.");
    }
    if (encoded.length === 0) {
        if (allowEmpty) {
            return Buffer.alloc(0);
        }
        throw new CredentialVaultError("MALFORMED_ENVELOPE", "Envelope segment cannot be empty.");
    }
    if (encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
        throw new CredentialVaultError("MALFORMED_ENVELOPE", "Envelope segment contains invalid base64 characters.");
    }
    const decoded = Buffer.from(encoded, "base64");
    if (decoded.toString("base64") !== encoded) {
        throw new CredentialVaultError("MALFORMED_ENVELOPE", "Envelope segment is not canonical base64.");
    }
    return decoded;
}
function parseEnvelope(envelope) {
    if (typeof envelope !== "string" || envelope.length === 0) {
        throw new CredentialVaultError("MALFORMED_ENVELOPE", "Encrypted envelope must be a non-empty string.");
    }
    const parts = envelope.split(":");
    if (parts.length !== 4) {
        throw new CredentialVaultError("MALFORMED_ENVELOPE", `Invalid credential envelope format: expected 4 colon-separated segments, got ${parts.length}.`);
    }
    const [version, ivB64, tagB64, cipherB64] = parts;
    if (version !== ENVELOPE_VERSION) {
        throw new CredentialVaultError("MALFORMED_ENVELOPE", `Unsupported credential envelope version '${version}'.`);
    }
    const iv = decodeBase64Strict(ivB64, false);
    const authTag = decodeBase64Strict(tagB64, false);
    const ciphertext = decodeBase64Strict(cipherB64, true);
    if (iv.length !== IV_BYTES) {
        throw new CredentialVaultError("MALFORMED_ENVELOPE", `Invalid GCM IV length: expected ${IV_BYTES} bytes, got ${iv.length}.`);
    }
    if (authTag.length !== AUTH_TAG_BYTES) {
        throw new CredentialVaultError("MALFORMED_ENVELOPE", `Invalid GCM authentication tag length: expected ${AUTH_TAG_BYTES} bytes, got ${authTag.length}.`);
    }
    return { iv, authTag, ciphertext };
}
class CredentialVaultService {
    /**
     * Checks whether a value conforms to the versioned `v1:<iv>:<tag>:<cipher>` envelope structure.
     */
    static isEncryptedEnvelope(value) {
        if (typeof value !== "string" || !value.startsWith(`${ENVELOPE_VERSION}:`)) {
            return false;
        }
        try {
            parseEnvelope(value);
            return true;
        }
        catch {
            return false;
        }
    }
    /**
     * Encrypts a UTF-8 plaintext string using AES-256-GCM bound to `${tenantId}:${namespace}` AAD.
     */
    static encryptString(tenantId, namespace, plaintext, options) {
        if (typeof plaintext !== "string") {
            throw new CredentialVaultError("INVALID_PLAINTEXT", "Plaintext secret must be a string.");
        }
        const aad = buildTenantAad(tenantId, namespace);
        const activeKey = options?.key ? validateExplicitKey(options.key) : resolveVaultKeys().active;
        const iv = crypto_1.default.randomBytes(IV_BYTES);
        const cipher = crypto_1.default.createCipheriv("aes-256-gcm", activeKey, iv, {
            authTagLength: AUTH_TAG_BYTES,
        });
        cipher.setAAD(aad);
        const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
        const authTag = cipher.getAuthTag();
        return `${ENVELOPE_VERSION}:${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
    }
    /**
     * Decrypts a versioned AES-256-GCM credential envelope, verifying GCM auth tag and tenant+namespace AAD.
     */
    static decryptString(tenantId, namespace, envelope, options) {
        const aad = buildTenantAad(tenantId, namespace);
        const { iv, authTag, ciphertext } = parseEnvelope(envelope);
        const candidateKeys = [];
        if (options?.key) {
            candidateKeys.push(validateExplicitKey(options.key));
            if (options.previousKeys) {
                for (const k of options.previousKeys) {
                    candidateKeys.push(validateExplicitKey(k));
                }
            }
        }
        else {
            const { active, legacy } = resolveVaultKeys();
            candidateKeys.push(active, ...legacy);
            if (options?.previousKeys) {
                for (const k of options.previousKeys) {
                    candidateKeys.push(validateExplicitKey(k));
                }
            }
        }
        for (const key of deduplicateKeys(candidateKeys)) {
            try {
                const decipher = crypto_1.default.createDecipheriv("aes-256-gcm", key, iv, {
                    authTagLength: AUTH_TAG_BYTES,
                });
                decipher.setAAD(aad);
                decipher.setAuthTag(authTag);
                const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
                return decrypted.toString("utf8");
            }
            catch {
                // Continue trying remaining rotation keys
            }
        }
        throw new CredentialVaultError("DECRYPTION_FAILED", "Failed to decrypt credential envelope: authentication tag or tenant AAD verification failed.");
    }
    /**
     * Serializes a JSON-compatible credential object and encrypts it into a versioned GCM envelope.
     */
    static encryptJson(tenantId, namespace, payload, options) {
        if (payload === undefined || typeof payload === "function" || typeof payload === "symbol") {
            throw new CredentialVaultError("SERIALIZATION_FAILED", "Credential payload must be JSON-serializable.");
        }
        let serialized;
        try {
            serialized = JSON.stringify(payload);
        }
        catch (err) {
            throw new CredentialVaultError("SERIALIZATION_FAILED", `Failed to serialize credential payload: ${err?.message || "unknown error"}`);
        }
        if (typeof serialized !== "string") {
            throw new CredentialVaultError("SERIALIZATION_FAILED", "Credential payload did not produce a valid JSON string.");
        }
        return CredentialVaultService.encryptString(tenantId, namespace, serialized, options);
    }
    /**
     * Decrypts and parses a JSON credential object from a versioned GCM envelope.
     */
    static decryptJson(tenantId, namespace, envelope, options) {
        const plaintext = CredentialVaultService.decryptString(tenantId, namespace, envelope, options);
        try {
            return JSON.parse(plaintext);
        }
        catch (err) {
            throw new CredentialVaultError("DESERIALIZATION_FAILED", `Decrypted credential payload is not valid JSON: ${err?.message || "invalid JSON"}`);
        }
    }
    /**
     * Re-encrypts an existing credential envelope under the active key (or `options.newKey`)
     * with a brand-new random 12-byte IV while enforcing identical tenant + namespace AAD.
     */
    static rotateSecretEnvelope(tenantId, namespace, envelope, options) {
        const decryptOptions = options?.newKey || options?.previousKeys
            ? {
                key: options.newKey,
                previousKeys: options.previousKeys,
            }
            : undefined;
        const plaintext = CredentialVaultService.decryptString(tenantId, namespace, envelope, decryptOptions);
        return CredentialVaultService.encryptString(tenantId, namespace, plaintext, options?.newKey ? { key: options.newKey } : undefined);
    }
    /**
     * Safely masks a secret string for read APIs and logs.
     *
     * Guarantees:
     *  - Empty / null / undefined values return `""`.
     *  - Short secrets (<= 8 chars) return `"****"` (zero raw characters exposed).
     *  - Standard secrets return `"****...<last4>"` exposing ZERO raw characters beyond the last 4.
     *  - When `options.preserveKnownPrefix` is true, statically allowlisted non-secret format prefixes
     *    (e.g., `sk-proj-`) may precede `****...<last4>` only when at least 8 random chars remain masked.
     */
    static maskSecret(secret, options) {
        if (typeof secret !== "string") {
            return "";
        }
        const trimmed = secret.trim();
        if (trimmed.length === 0) {
            return "";
        }
        if (trimmed.length <= 8) {
            return "****";
        }
        const trailingCount = Math.max(0, Math.min(4, options?.visibleTrailing ?? 4));
        const suffix = trailingCount > 0 ? trimmed.slice(-trailingCount) : "";
        if (options?.preserveKnownPrefix) {
            for (const prefix of KNOWN_NON_SECRET_PREFIXES) {
                if (trimmed.startsWith(prefix) &&
                    trimmed.length >= prefix.length + trailingCount + 8) {
                    return trailingCount > 0 ? `${prefix}****...${suffix}` : `${prefix}****`;
                }
            }
        }
        return trailingCount > 0 ? `****...${suffix}` : "****";
    }
}
exports.CredentialVaultService = CredentialVaultService;
