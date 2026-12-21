"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.VapidService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const crypto_config_1 = require("../lib/crypto-config");
const ssrf_guard_service_1 = require("./security/ssrf-guard.service");
// Convert base64 / base64url to Buffer
function fromBase64Url(b64url) {
    let b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4 !== 0) {
        b64 += "=";
    }
    return Buffer.from(b64, "base64");
}
// Convert Buffer to base64url string
function toBase64Url(buf) {
    return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/**
 * Native Node.js Web Push & VAPID Engine (RFC 8292 / RFC 8291)
 * Zero external npm dependencies. Fully self-contained.
 */
class VapidService {
    static cachedKeys = null;
    /**
     * Clears cached VAPID keys (useful after key rotation or in automated tests).
     */
    static resetCache() {
        this.cachedKeys = null;
    }
    /**
     * Generates a new P-256 VAPID keypair in Base64URL format.
     */
    static generateVapidKeys() {
        const ecdh = crypto_1.default.createECDH("prime256v1");
        ecdh.generateKeys();
        return {
            publicKey: toBase64Url(ecdh.getPublicKey()),
            privateKey: toBase64Url(ecdh.getPrivateKey()),
        };
    }
    /**
     * Normalizes a Base64URL key copied from dashboards/.env files (strips quotes, whitespace, padding).
     */
    static sanitizeKey(raw) {
        return (raw || "")
            .trim()
            .replace(/^['"]+|['"]+$/g, "")
            .replace(/\\n/g, "")
            .replace(/\s+/g, "")
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/, "");
    }
    /**
     * Resolves or initializes VAPID keys from environment or deterministic seed.
     * The public key is always derived from the private key so a mismatched / malformed
     * VAPID_PUBLIC_KEY can never produce "Invalid JWK EC key" signing failures.
     */
    static getVapidKeys() {
        if (this.cachedKeys) {
            return this.cachedKeys;
        }
        let pub = this.sanitizeKey(process.env.VAPID_PUBLIC_KEY);
        let priv = this.sanitizeKey(process.env.VAPID_PRIVATE_KEY);
        const subject = (process.env.VAPID_SUBJECT || "").trim().replace(/^['"]+|['"]+$/g, "") || "mailto:support@masterhrms.com";
        let privBytes = null;
        if (priv) {
            const decoded = fromBase64Url(priv);
            if (decoded.length === 32) {
                privBytes = decoded;
            }
            else if (decoded.length > 32) {
                // Some generators export the private scalar with a leading 0x00 byte or as DER; keep the last 32 bytes.
                privBytes = decoded.subarray(decoded.length - 32);
            }
            else {
                console.warn("[VapidService] VAPID_PRIVATE_KEY is not a 32-byte P-256 scalar; using deterministic fallback key.");
            }
        }
        if (!privBytes) {
            if (process.env.NODE_ENV === "production" && priv) {
                throw new crypto_config_1.CryptoConfigurationError("[CRITICAL SECURITY] Production VAPID_PRIVATE_KEY is malformed (expected 32-byte P-256 scalar). Refusing to fall back to a derived key.");
            }
            // Deterministic fallback keypair derived from validated seed (fails closed in production if unconfigured)
            const seedSource = (0, crypto_config_1.getVapidFallbackSeed)();
            privBytes = crypto_1.default.createHash("sha256").update(`VAPID_SEED_${seedSource}`).digest();
        }
        try {
            const ecdh = crypto_1.default.createECDH("prime256v1");
            ecdh.setPrivateKey(privBytes);
            const derivedPub = toBase64Url(ecdh.getPublicKey());
            if (pub && pub !== derivedPub) {
                console.warn("[VapidService] VAPID_PUBLIC_KEY does not match VAPID_PRIVATE_KEY; using the public key derived from the private key. Browsers will re-subscribe automatically.");
            }
            pub = derivedPub;
            priv = toBase64Url(privBytes);
        }
        catch (err) {
            console.warn("[VapidService] Failed to derive VAPID public key:", err?.message);
        }
        this.cachedKeys = {
            publicKey: pub,
            privateKey: priv,
            subject,
        };
        return this.cachedKeys;
    }
    /**
     * Creates a signed VAPID JWT (RFC 8292) using ES256 on the P-256 curve.
     */
    static createVapidJwt(audience, keys, expirationSeconds = 86400) {
        const header = {
            typ: "JWT",
            alg: "ES256",
        };
        const now = Math.floor(Date.now() / 1000);
        const payload = {
            aud: audience,
            exp: now + expirationSeconds,
            sub: keys.subject,
        };
        const encodedHeader = toBase64Url(Buffer.from(JSON.stringify(header)));
        const encodedPayload = toBase64Url(Buffer.from(JSON.stringify(payload)));
        const dataToSign = `${encodedHeader}.${encodedPayload}`;
        // Convert raw 32-byte private key into PKCS8 PEM for Node.js crypto
        const privBuffer = fromBase64Url(keys.privateKey);
        const pkcs8Key = crypto_1.default.createPrivateKey({
            key: {
                kty: "EC",
                crv: "P-256",
                d: toBase64Url(privBuffer),
                x: toBase64Url(fromBase64Url(keys.publicKey).subarray(1, 33)),
                y: toBase64Url(fromBase64Url(keys.publicKey).subarray(33, 65)),
            },
            format: "jwk",
        });
        const signer = crypto_1.default.createSign("SHA256");
        signer.update(dataToSign);
        const signature = signer.sign({
            key: pkcs8Key,
            dsaEncoding: "ieee-p1363",
        });
        return `${dataToSign}.${toBase64Url(signature)}`;
    }
    /**
     * Encrypts a message payload using RFC 8291 (aes128gcm content coding).
     */
    static encryptPayload(payloadString, subscriptionKeys) {
        const userPublicKey = fromBase64Url(subscriptionKeys.p256dh);
        const userAuthSecret = fromBase64Url(subscriptionKeys.auth);
        // 1. Generate local ephemeral P-256 keypair
        const localEcdh = crypto_1.default.createECDH("prime256v1");
        localEcdh.generateKeys();
        const localPublicKey = localEcdh.getPublicKey(); // 65 bytes uncompressed
        // 2. Compute shared ECDH secret (32 bytes)
        const sharedSecret = localEcdh.computeSecret(userPublicKey);
        // 3. Generate 16-byte random salt
        const salt = crypto_1.default.randomBytes(16);
        // 4. Derive pseudo-random key (PRK / IKM) using HKDF with user auth secret as salt
        // Per RFC 8291 Section 3.3: key_info = "WebPush: info" || 0x00 || ua_public || as_public
        const authInfo = Buffer.concat([
            Buffer.from("WebPush: info\0", "utf8"),
            userPublicKey,
            localPublicKey,
        ]);
        const prk = crypto_1.default.hkdfSync("sha256", sharedSecret, userAuthSecret, authInfo, 32);
        // 5. Derive CEK (16 bytes) and nonce (12 bytes)
        // cek_info = "Content-Encoding: aes128gcm" || 0x00
        // nonce_info = "Content-Encoding: nonce" || 0x00
        // IKM is prk; salt is the random 16-byte salt
        // Key derivation context incorporates both public keys per RFC 8291
        const keyInfo = Buffer.concat([
            Buffer.from("Content-Encoding: aes128gcm\0", "utf8"),
        ]);
        const nonceInfo = Buffer.concat([
            Buffer.from("Content-Encoding: nonce\0", "utf8"),
        ]);
        const prkBuffer = Buffer.from(prk);
        const contentEncryptionKey = Buffer.from(crypto_1.default.hkdfSync("sha256", prkBuffer, salt, keyInfo, 16));
        const nonce = Buffer.from(crypto_1.default.hkdfSync("sha256", prkBuffer, salt, nonceInfo, 12));
        // 6. Plaintext record padding: record contains plaintext + 0x02 delimiter
        const plaintext = Buffer.from(payloadString, "utf8");
        const paddedRecord = Buffer.concat([plaintext, Buffer.from([0x02])]);
        // 7. AES-128-GCM cipher
        const cipher = crypto_1.default.createCipheriv("aes-128-gcm", contentEncryptionKey, nonce);
        const ciphertext = Buffer.concat([cipher.update(paddedRecord), cipher.final()]);
        const tag = cipher.getAuthTag();
        // 8. Construct RFC 8291 header block:
        // Salt (16 bytes) || Record Size (4 bytes uint32 = 4096) || Key ID Length (1 byte = 65) || Key ID (65 bytes)
        const recordSize = Buffer.alloc(4);
        recordSize.writeUInt32BE(4096, 0);
        const keyIdLength = Buffer.from([localPublicKey.length]);
        const header = Buffer.concat([
            salt,
            recordSize,
            keyIdLength,
            localPublicKey,
        ]);
        return Buffer.concat([header, ciphertext, tag]);
    }
    /**
     * Sends a Web Push notification to an RFC 8030 compliant push endpoint.
     */
    static async sendNotification(subscription, payload, options) {
        try {
            const safeEndpoint = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(subscription.endpoint, {
                allowHttpInDev: false,
            });
            const endpointUrl = safeEndpoint.parsedUrl;
            const audience = endpointUrl.origin;
            const keys = this.getVapidKeys();
            // RFC 8292 & Apple Web Push (APNs) require exp <= 12-24h (86400s fails with clock skew on iOS APNs; 43200s = 12h is universal)
            const vapidJwt = this.createVapidJwt(audience, keys, 43200);
            const payloadString = typeof payload === "string" ? payload : JSON.stringify(payload);
            const encryptedBody = this.encryptPayload(payloadString, subscription.keys);
            const ttl = options?.ttl !== undefined ? Math.max(15, options.ttl) : 45;
            const urgency = options?.urgency || "high";
            const headers = {
                "Content-Type": "application/octet-stream",
                "Content-Encoding": "aes128gcm",
                "Content-Length": String(encryptedBody.length),
                "TTL": String(ttl),
                "Urgency": urgency,
                "Authorization": `vapid t=${vapidJwt}, k=${keys.publicKey}`,
            };
            if (options?.topic) {
                // RFC 8030 Section 5.4: Topic MUST be <= 32 chars from URL-safe base64 alphabet [A-Za-z0-9\-_]
                const cleanTopic = options.topic.replace(/[^A-Za-z0-9\-_]/g, "-");
                headers["Topic"] =
                    cleanTopic.length <= 32
                        ? cleanTopic
                        : `${cleanTopic.slice(0, 14)}_${crypto_1.default.createHash("sha256").update(options.topic).digest("base64url").slice(0, 16)}`;
            }
            const res = await fetch(safeEndpoint.url, {
                method: "POST",
                headers,
                body: encryptedBody,
                redirect: "error",
            });
            if (res.status === 200 || res.status === 201 || res.status === 202) {
                return { success: true, statusCode: res.status };
            }
            // Check if subscription has expired or been revoked
            if (res.status === 404 || res.status === 410) {
                return {
                    success: false,
                    statusCode: res.status,
                    error: `Subscription expired or unregistered (HTTP ${res.status})`,
                    isExpired: true,
                };
            }
            const errorText = await res.text().catch(() => "");
            return {
                success: false,
                statusCode: res.status,
                error: `Push service rejected with status ${res.status}: ${errorText}`,
            };
        }
        catch (err) {
            return {
                success: false,
                error: err.message || "Failed to deliver push notification",
            };
        }
    }
}
exports.VapidService = VapidService;
