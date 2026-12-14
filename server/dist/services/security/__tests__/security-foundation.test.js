"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const crypto_1 = __importDefault(require("crypto"));
const crypto_config_1 = require("../../../lib/crypto-config");
const credential_vault_service_1 = require("../credential-vault.service");
const ssrf_guard_service_1 = require("../ssrf-guard.service");
const html_sanitizer_service_1 = require("../html-sanitizer.service");
// ─── Helper: Deterministic Mock DNS Resolver for SSRF Tests ─────────
function mockDns(map) {
    return async (hostname) => {
        const key = hostname.toLowerCase().replace(/\.+$/, "");
        const records = map[key];
        if (!records) {
            const err = new Error(`getaddrinfo ENOTFOUND ${hostname}`);
            err.code = "ENOTFOUND";
            throw err;
        }
        return records;
    };
}
(0, vitest_1.describe)("Phase 1.1 — Security Foundation", () => {
    // ═══════════════════════════════════════════════════════════════════
    // 1. CREDENTIAL VAULT SERVICE (AES-256-GCM + Tenant AAD + Masking)
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("CredentialVaultService", () => {
        const originalEnv = { ...process.env };
        (0, vitest_1.beforeEach)(() => {
            process.env = { ...originalEnv };
            process.env.NODE_ENV = "test";
            process.env.SETTINGS_ENCRYPTION_KEY = "unit-test-settings-encryption-key-with-high-entropy-64chars!!";
        });
        (0, vitest_1.afterEach)(() => {
            process.env = { ...originalEnv };
        });
        (0, vitest_1.it)("encrypts and decrypts JSON payloads round-trip with versioned v1 envelope format", () => {
            const payload = {
                provider: "openai",
                apiKey: "sk-proj-SuperSecretValue98765432101234",
                orgId: "org-acme-001",
                budget: 500000,
                flags: ["advisor", "assistant"],
            };
            const envelope = credential_vault_service_1.CredentialVaultService.encryptJson("tenant-alpha", "ai_gateway", payload);
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(envelope)).toBe(true);
            // Verify exact v1:<ivB64>:<tagB64>:<cipherB64> structure
            const parts = envelope.split(":");
            (0, vitest_1.expect)(parts).toHaveLength(4);
            (0, vitest_1.expect)(parts[0]).toBe("v1");
            (0, vitest_1.expect)(Buffer.from(parts[1], "base64").length).toBe(12); // 96-bit GCM IV
            (0, vitest_1.expect)(Buffer.from(parts[2], "base64").length).toBe(16); // 128-bit GCM auth tag
            (0, vitest_1.expect)(Buffer.from(parts[3], "base64").length).toBeGreaterThan(0);
            // Ciphertext must not contain plaintext secret fragments
            (0, vitest_1.expect)(envelope).not.toContain("SuperSecretValue");
            (0, vitest_1.expect)(envelope).not.toContain("openai");
            const decrypted = credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "ai_gateway", envelope);
            (0, vitest_1.expect)(decrypted).toEqual(payload);
        });
        (0, vitest_1.it)("uses a fresh random 12-byte IV for every encryption of identical plaintext", () => {
            const payload = { apiKey: "sk-proj-SameKeyEveryTime00001234" };
            const env1 = credential_vault_service_1.CredentialVaultService.encryptJson("tenant-alpha", "ai_gateway", payload);
            const env2 = credential_vault_service_1.CredentialVaultService.encryptJson("tenant-alpha", "ai_gateway", payload);
            (0, vitest_1.expect)(env1).not.toBe(env2);
            (0, vitest_1.expect)(env1.split(":")[1]).not.toBe(env2.split(":")[1]);
            (0, vitest_1.expect)(env1.split(":")[3]).not.toBe(env2.split(":")[3]);
        });
        (0, vitest_1.it)("detects tampered ciphertext and throws CredentialVaultError", () => {
            const envelope = credential_vault_service_1.CredentialVaultService.encryptJson("tenant-alpha", "payment_stripe", {
                secretKey: "sk_live_verysecretkey1234",
            });
            const [v, iv, tag, cipherB64] = envelope.split(":");
            const cipherBuf = Buffer.from(cipherB64, "base64");
            cipherBuf[0] ^= 0xff; // Flip bits in ciphertext
            const tampered = `${v}:${iv}:${tag}:${cipherBuf.toString("base64")}`;
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "payment_stripe", tampered)).toThrow(credential_vault_service_1.CredentialVaultError);
        });
        (0, vitest_1.it)("detects tampered GCM authentication tag and throws CredentialVaultError", () => {
            const envelope = credential_vault_service_1.CredentialVaultService.encryptJson("tenant-alpha", "payment_stripe", {
                secretKey: "sk_live_verysecretkey1234",
            });
            const [v, iv, tagB64, cipher] = envelope.split(":");
            const tagBuf = Buffer.from(tagB64, "base64");
            tagBuf[tagBuf.length - 1] ^= 0x01;
            const tampered = `${v}:${iv}:${tagBuf.toString("base64")}:${cipher}`;
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "payment_stripe", tampered)).toThrow(credential_vault_service_1.CredentialVaultError);
        });
        (0, vitest_1.it)("detects tampered IV and malformed envelopes", () => {
            const envelope = credential_vault_service_1.CredentialVaultService.encryptJson("tenant-alpha", "smtp", { pass: "s3cr3t" });
            const [v, ivB64, tag, cipher] = envelope.split(":");
            const ivBuf = Buffer.from(ivB64, "base64");
            ivBuf[0] ^= 0x80;
            const tamperedIv = `${v}:${ivBuf.toString("base64")}:${tag}:${cipher}`;
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "smtp", tamperedIv)).toThrow(credential_vault_service_1.CredentialVaultError);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "smtp", "v2:a:b:c")).toThrow(credential_vault_service_1.CredentialVaultError);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "smtp", "plaintext-not-encrypted")).toThrow(credential_vault_service_1.CredentialVaultError);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "smtp", "v1:short:short:abc")).toThrow(credential_vault_service_1.CredentialVaultError);
        });
        (0, vitest_1.it)("enforces tenant AAD binding — decrypting tenant A ciphertext with tenant B MUST fail", () => {
            const envelope = credential_vault_service_1.CredentialVaultService.encryptJson("tenant-A", "ai_gateway", {
                apiKey: "sk-proj-TenantASecretKey9999",
            });
            // Cross-tenant replay must fail GCM authentication
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-B", "ai_gateway", envelope)).toThrow(credential_vault_service_1.CredentialVaultError);
            // Cross-namespace replay within same tenant must also fail GCM authentication
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-A", "payment_stripe", envelope)).toThrow(credential_vault_service_1.CredentialVaultError);
        });
        (0, vitest_1.it)("rejects empty tenantId, empty namespace, or colon-injected tenantId", () => {
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.encryptJson("", "ai_gateway", { k: 1 })).toThrow(credential_vault_service_1.CredentialVaultError);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.encryptJson("tenant-a", "   ", { k: 1 })).toThrow(credential_vault_service_1.CredentialVaultError);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.encryptJson("tenant:a", "ai_gateway", { k: 1 })).toThrow(credential_vault_service_1.CredentialVaultError);
        });
        (0, vitest_1.it)("rotates an encrypted envelope to a fresh IV and new active key", () => {
            const oldKey = crypto_1.default.randomBytes(32);
            const newKey = crypto_1.default.randomBytes(32);
            const secretPayload = { apiKey: "sk-proj-RotateMeSafely4321" };
            const oldEnvelope = credential_vault_service_1.CredentialVaultService.encryptJson("tenant-rot", "ai_gateway", secretPayload, {
                key: oldKey,
            });
            const rotatedEnvelope = credential_vault_service_1.CredentialVaultService.rotateSecretEnvelope("tenant-rot", "ai_gateway", oldEnvelope, {
                previousKeys: [oldKey],
                newKey,
            });
            (0, vitest_1.expect)(rotatedEnvelope).not.toBe(oldEnvelope);
            (0, vitest_1.expect)(rotatedEnvelope.split(":")[1]).not.toBe(oldEnvelope.split(":")[1]);
            // Must decrypt with newKey
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.decryptJson("tenant-rot", "ai_gateway", rotatedEnvelope, { key: newKey })).toEqual(secretPayload);
            // Must fail with oldKey alone
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-rot", "ai_gateway", rotatedEnvelope, { key: oldKey })).toThrow(credential_vault_service_1.CredentialVaultError);
        });
        (0, vitest_1.it)("masks secrets safely revealing zero raw characters beyond the last 4", () => {
            const rawOpenAiKey = "sk-proj-VerySensitiveMiddleSegmentXYZ1234";
            const maskedDefault = credential_vault_service_1.CredentialVaultService.maskSecret(rawOpenAiKey);
            (0, vitest_1.expect)(maskedDefault).toBe("****...1234");
            (0, vitest_1.expect)(maskedDefault).not.toContain("VerySensitive");
            (0, vitest_1.expect)(maskedDefault).not.toContain("sk-proj-");
            // Optional known non-secret prefix mode still hides 100% of random key material beyond last 4
            const maskedWithPrefix = credential_vault_service_1.CredentialVaultService.maskSecret(rawOpenAiKey, {
                preserveKnownPrefix: true,
            });
            (0, vitest_1.expect)(maskedWithPrefix).toBe("sk-proj-****...1234");
            (0, vitest_1.expect)(maskedWithPrefix).not.toContain("VerySensitive");
            // Unknown arbitrary prefixes are NEVER exposed even with preserveKnownPrefix: true
            const maskedArbitrary = credential_vault_service_1.CredentialVaultService.maskSecret("mysecret-body-value-9876", {
                preserveKnownPrefix: true,
            });
            (0, vitest_1.expect)(maskedArbitrary).toBe("****...9876");
            (0, vitest_1.expect)(maskedArbitrary).not.toContain("mysecret");
            // Short secrets (<= 8 chars) must expose ZERO raw characters
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.maskSecret("1234")).toBe("****");
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.maskSecret("abcd5678")).toBe("****");
            // Null/undefined/empty returns empty string
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.maskSecret("")).toBe("");
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.maskSecret(null)).toBe("");
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.maskSecret(undefined)).toBe("");
        });
        (0, vitest_1.it)("fails closed in production when encryption key env vars are missing or too short", () => {
            process.env.NODE_ENV = "production";
            delete process.env.SETTINGS_ENCRYPTION_KEY;
            delete process.env.ENCRYPTION_KEY;
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.encryptJson("tenant-prod", "ai_gateway", { apiKey: "secret" })).toThrow(crypto_config_1.CryptoConfigurationError);
            process.env.SETTINGS_ENCRYPTION_KEY = "too-short-key";
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.encryptJson("tenant-prod", "ai_gateway", { apiKey: "secret" })).toThrow(crypto_config_1.CryptoConfigurationError);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 2. SSRF EGRESS GUARD & CONSTANT-TIME HMAC VERIFICATION
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("SsrfGuardService — assertSafeOutboundUrl & verifyHmacSignature", () => {
        const publicDns = mockDns({
            "api.stripe.com": [{ address: "93.184.216.34", family: 4 }],
            "hooks.example.com": [
                { address: "93.184.216.34", family: 4 },
                { address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 },
            ],
            "rebind-private.example.com": [
                { address: "93.184.216.34", family: 4 },
                { address: "10.0.0.5", family: 4 },
            ],
            "rebind-v6-mapped.example.com": [
                { address: "::ffff:169.254.169.254", family: 6 },
            ],
            "rebind-cgnat.example.com": [{ address: "100.64.0.10", family: 4 }],
            "rebind-ula.example.com": [{ address: "fd00:ec2::254", family: 6 }],
            "empty-dns.example.com": [],
        });
        (0, vitest_1.it)("allows valid public HTTPS URLs resolving to public IPv4 and IPv6 addresses", async () => {
            const res = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)("https://api.stripe.com/v1/charges", {
                dnsLookup: publicDns,
            });
            (0, vitest_1.expect)(res.hostname).toBe("api.stripe.com");
            (0, vitest_1.expect)(res.resolvedAddresses).toEqual(["93.184.216.34"]);
            (0, vitest_1.expect)(res.url).toBe("https://api.stripe.com/v1/charges");
            const dualStack = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)("https://hooks.example.com:8443/events", {
                dnsLookup: publicDns,
            });
            (0, vitest_1.expect)(dualStack.resolvedAddresses).toContain("93.184.216.34");
            (0, vitest_1.expect)(dualStack.resolvedAddresses).toContain("2606:2800:220:1:248:1893:25c8:1946");
        });
        (0, vitest_1.it)("enforces https: in production even when allowHttpInDev is true, and allows http: only in dev when opted in", async () => {
            await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)("http://api.stripe.com/v1/charges", {
                dnsLookup: publicDns,
                allowHttpInDev: true,
                nodeEnv: "production",
            })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)("http://api.stripe.com/v1/charges", {
                dnsLookup: publicDns,
                nodeEnv: "development",
            })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            const devAllowed = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)("http://api.stripe.com/v1/charges", {
                dnsLookup: publicDns,
                allowHttpInDev: true,
                nodeEnv: "development",
            });
            (0, vitest_1.expect)(devAllowed.hostname).toBe("api.stripe.com");
        });
        (0, vitest_1.it)("rejects loopback, localhost, RFC-1918, CGNAT, link-local, cloud metadata, and IPv6 private URLs", async () => {
            const blockedUrls = [
                "http://127.0.0.1",
                "https://127.0.0.1/admin",
                "https://127.255.255.254",
                "https://0.0.0.0:8080",
                "http://localhost",
                "https://localhost/internal",
                "https://localhost./internal",
                "https://app.localhost/api",
                "http://169.254.169.254/latest/meta-data",
                "https://169.254.169.254/latest/meta-data/iam/security-credentials/",
                "https://metadata.google.internal/computeMetadata/v1/",
                "http://10.0.0.5",
                "https://10.255.255.1/secret",
                "https://172.16.0.1",
                "https://172.31.255.254",
                "http://192.168.1.1",
                "https://192.168.0.100/router",
                "https://100.64.0.1",
                "https://100.100.100.200/latest/meta-data/",
                "http://[::1]",
                "https://[::1]:3000/api",
                "https://[::]/",
                "https://[fe80::1]/",
                "https://[fc00::1]/",
                "https://[fd00:ec2::254]/latest/meta-data",
                "https://[ff02::1]/",
                "https://redis:6379",
                "https://postgres:5432",
                "https://host.docker.internal:8000",
            ];
            for (const url of blockedUrls) {
                await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)(url, {
                    dnsLookup: publicDns,
                    allowHttpInDev: true,
                    nodeEnv: "development",
                })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            }
        });
        (0, vitest_1.it)("rejects decimal, hex, octal, short IPv4, IPv4-mapped IPv6, NAT64, and 6to4 SSRF bypass vectors", async () => {
            const bypassUrls = [
                "https://2130706433/", // decimal 127.0.0.1
                "https://2852039166/latest/meta-data", // decimal 169.254.169.254
                "https://0x7f000001/", // hex 127.0.0.1
                "https://0177.0.0.1/", // octal 127.0.0.1
                "https://127.1/", // short IPv4 127.0.0.1
                "https://[::ffff:127.0.0.1]/", // IPv4-mapped IPv6 loopback
                "https://[::ffff:169.254.169.254]/latest/meta-data", // IPv4-mapped IMDS
                "https://[::ffff:10.0.0.5]/", // IPv4-mapped RFC-1918
                "https://[0:0:0:0:0:ffff:192.168.1.1]/", // expanded IPv4-mapped
                "https://[::127.0.0.1]/", // deprecated IPv4-compatible IPv6
                "https://[64:ff9b::169.254.169.254]/", // NAT64 embedding IMDS
                "https://[2002:7f00:0001::1]/", // 6to4 embedding 127.0.0.1
            ];
            for (const url of bypassUrls) {
                await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)(url, { dnsLookup: publicDns })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            }
        });
        (0, vitest_1.it)("rejects non-http(s) schemes and embedded URL credentials", async () => {
            const badSchemes = [
                "file:///etc/passwd",
                "ftp://api.stripe.com/file.txt",
                "gopher://127.0.0.1:6379/_INFO",
                "javascript:alert(1)",
                "data:text/html,<script>alert(1)</script>",
                "https://user:pass@api.stripe.com/v1/charges",
                "https://safe.com@127.0.0.1/",
                "not-a-valid-url",
                "",
            ];
            for (const url of badSchemes) {
                await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)(url, {
                    dnsLookup: publicDns,
                    allowHttpInDev: true,
                    nodeEnv: "development",
                })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            }
        });
        (0, vitest_1.it)("rejects hostnames if ANY resolved DNS record points to a private/blocked IP or DNS fails", async () => {
            await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)("https://rebind-private.example.com/hook", { dnsLookup: publicDns })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)("https://rebind-v6-mapped.example.com/hook", { dnsLookup: publicDns })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)("https://rebind-cgnat.example.com/hook", { dnsLookup: publicDns })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)("https://rebind-ula.example.com/hook", { dnsLookup: publicDns })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)("https://empty-dns.example.com/hook", { dnsLookup: publicDns })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            await (0, vitest_1.expect)((0, ssrf_guard_service_1.assertSafeOutboundUrl)("https://unresolvable.invalid/hook", { dnsLookup: publicDns })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
        });
        (0, vitest_1.it)("allows public IPs directly adjacent to private CIDR boundaries", () => {
            (0, vitest_1.expect)((0, ssrf_guard_service_1.isBlockedIpAddress)("172.15.255.254").blocked).toBe(false);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.isBlockedIpAddress)("172.16.0.0").blocked).toBe(true);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.isBlockedIpAddress)("172.31.255.255").blocked).toBe(true);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.isBlockedIpAddress)("172.32.0.1").blocked).toBe(false);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.isBlockedIpAddress)("100.63.255.255").blocked).toBe(false);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.isBlockedIpAddress)("100.64.0.0").blocked).toBe(true);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.isBlockedIpAddress)("100.127.255.255").blocked).toBe(true);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.isBlockedIpAddress)("100.128.0.1").blocked).toBe(false);
        });
        (0, vitest_1.it)("verifies valid SHA-256 and SHA-512 HMAC signatures and rejects tampered/wrong-length/malformed inputs", () => {
            const payload = JSON.stringify({ event: "invoice.paid", amount: 14900, tenantId: "t-1" });
            const secret = "whsec_live_super_secret_signing_key_2026";
            const validSha256 = (0, ssrf_guard_service_1.computeHmacSignature)(payload, secret, "sha256");
            const validSha512 = (0, ssrf_guard_service_1.computeHmacSignature)(payload, secret, "sha512");
            // Valid cases
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, validSha256, secret, "sha256")).toBe(true);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(Buffer.from(payload, "utf8"), validSha256.toUpperCase(), secret, "sha256")).toBe(true);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, `sha256=${validSha256}`, secret, "sha256")).toBe(true);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, validSha512, secret, "sha512")).toBe(true);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, `sha512=${validSha512}`, secret, "sha512")).toBe(true);
            // Tampered single character
            const flipped = (validSha256[0] === "a" ? "b" : "a") + validSha256.slice(1);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, flipped, secret, "sha256")).toBe(false);
            // Tampered payload
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload + " ", validSha256, secret, "sha256")).toBe(false);
            // Wrong secret / empty secret
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, validSha256, "wrong-secret", "sha256")).toBe(false);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, validSha256, "", "sha256")).toBe(false);
            // Wrong length / trailing non-hex garbage (Guards against Node Buffer.from hex silent truncation)
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, validSha256.slice(0, 62), secret, "sha256")).toBe(false);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, validSha256 + "00", secret, "sha256")).toBe(false);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, validSha256 + "ZZZZ", secret, "sha256")).toBe(false);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, "not-even-hex", secret, "sha256")).toBe(false);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, "", secret, "sha256")).toBe(false);
            // Mismatched algorithm prefix
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, `sha512=${validSha256}`, secret, "sha256")).toBe(false);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(payload, validSha256, secret, "sha512")).toBe(false);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 3. WIDGET EMBED & TEMPLATE HTML SANITIZER (XSS ELIMINATION)
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("HtmlSanitizerService — sanitizeWidgetEmbed, validateChatProviderConfig & sanitizeTemplateHtml", () => {
        (0, vitest_1.it)("validates structured Tawk.to and Crisp provider configs into safe parameterized descriptors", () => {
            const tawk = (0, html_sanitizer_service_1.validateChatProviderConfig)({
                provider: "tawkto",
                propertyId: "5f1234567890abcdef123456",
                widgetId: "default",
            });
            (0, vitest_1.expect)(tawk.provider).toBe("tawkto");
            (0, vitest_1.expect)(tawk.safeEmbedUrl).toBe("https://tawk.to/chat/5f1234567890abcdef123456/default");
            (0, vitest_1.expect)(tawk.cspFrameSrc).toContain("https://tawk.to");
            const crisp = (0, html_sanitizer_service_1.sanitizeWidgetEmbed)({
                provider: "crisp",
                websiteId: "550e8400-e29b-41d4-a716-446655440000",
            });
            (0, vitest_1.expect)(crisp.provider).toBe("crisp");
            (0, vitest_1.expect)(crisp.safeEmbedUrl).toBe("https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000");
            (0, vitest_1.expect)(crisp.cspFrameSrc).toContain("https://go.crisp.chat");
            const intercom = (0, html_sanitizer_service_1.validateChatProviderConfig)({
                provider: "intercom",
                appId: "abc12345",
            });
            (0, vitest_1.expect)(intercom.provider).toBe("intercom");
            (0, vitest_1.expect)(intercom.safeEmbedUrl).toBe("https://widget.intercom.io/widget/abc12345");
        });
        (0, vitest_1.it)("rejects injection attempts inside structured provider configuration fields", () => {
            (0, vitest_1.expect)(() => (0, html_sanitizer_service_1.validateChatProviderConfig)({
                provider: "tawkto",
                propertyId: '5f1234567890abcdef123456"><script>alert(1)</script>',
                widgetId: "default",
            })).toThrow(html_sanitizer_service_1.HtmlSanitizerError);
            (0, vitest_1.expect)(() => (0, html_sanitizer_service_1.validateChatProviderConfig)({
                provider: "crisp",
                websiteId: "javascript:alert(1)",
            })).toThrow(html_sanitizer_service_1.HtmlSanitizerError);
            (0, vitest_1.expect)(() => (0, html_sanitizer_service_1.validateChatProviderConfig)({
                provider: "unknown-chat",
                websiteId: "12345",
            })).toThrow(html_sanitizer_service_1.HtmlSanitizerError);
        });
        (0, vitest_1.it)("rejects raw script tags, inline event handlers, javascript:/data: URIs, and untrusted iframes in sanitizeWidgetEmbed", () => {
            const xssPayloads = [
                "<script>alert(1)</script>",
                '<ScRiPt src="https://evil.example/xss.js"></ScRiPt>',
                '<img src="x" onerror="alert(document.cookie)">',
                '<div onmouseover="fetch(\'https://evil.example\')">chat</div>',
                '<a href="javascript:alert(1)">Support</a>',
                '<a href="java\tscript:alert(1)">Support</a>',
                '<a href="&#106;avascript:alert(1)">Support</a>',
                '<iframe src="data:text/html,<script>alert(1)</script>"></iframe>',
                '<iframe src="https://evil.attacker.com/widget"></iframe>',
                '<iframe src="http://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000"></iframe>',
                '<iframe src="https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000" onload="alert(1)"></iframe>',
                '<iframe src="https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000" srcdoc="<script>alert(1)</script>"></iframe>',
            ];
            for (const payload of xssPayloads) {
                (0, vitest_1.expect)(() => (0, html_sanitizer_service_1.sanitizeWidgetEmbed)(payload)).toThrow(html_sanitizer_service_1.HtmlSanitizerError);
            }
        });
        (0, vitest_1.it)("allows safe allowlisted HTTPS iframe embeds in sanitizeWidgetEmbed and outputs structured descriptor", () => {
            const iframeHtml = '<iframe src="https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000" title="Support Chat"></iframe>';
            const result = (0, html_sanitizer_service_1.sanitizeWidgetEmbed)(iframeHtml);
            (0, vitest_1.expect)(result.provider).toBe("crisp");
            (0, vitest_1.expect)(result.safeEmbedUrl).toBe("https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000");
            (0, vitest_1.expect)(result.cspFrameSrc).toContain("https://go.crisp.chat");
        });
        (0, vitest_1.it)("strips scripts, event handlers, javascript:/data: URIs, and untrusted iframes in sanitizeTemplateHtml while preserving safe markup & allowlisted iframes", () => {
            const dirtyHtml = [
                "<h2>Welcome</h2>",
                "<p>Hello <strong>Team</strong></p>",
                "<script>alert(1)</script>",
                "<scr<script>ipt>alert(2)</script>",
                '<img src="https://cdn.example.com/logo.png" onerror="alert(3)" alt="Logo">',
                '<a href="javascript:alert(4)" onclick="steal()">Bad Link</a>',
                '<a href="&#106;avascript:alert(5)">Encoded Bad Link</a>',
                '<a href="https://masterhrms.com/docs" target="_blank">Safe Link</a>',
                '<iframe src="https://evil.example.com/phish"></iframe>',
                '<iframe src="https://tawk.to/chat/5f1234567890abcdef123456/default" onload="alert(6)" srcdoc="<script>x</script>"></iframe>',
            ].join("\n");
            const clean = (0, html_sanitizer_service_1.sanitizeTemplateHtml)(dirtyHtml);
            // Must NOT contain any XSS vectors
            (0, vitest_1.expect)(clean.toLowerCase()).not.toContain("<script");
            (0, vitest_1.expect)(clean.toLowerCase()).not.toContain("alert(");
            (0, vitest_1.expect)(clean.toLowerCase()).not.toContain("onerror");
            (0, vitest_1.expect)(clean.toLowerCase()).not.toContain("onclick");
            (0, vitest_1.expect)(clean.toLowerCase()).not.toContain("onload");
            (0, vitest_1.expect)(clean.toLowerCase()).not.toContain("javascript:");
            (0, vitest_1.expect)(clean.toLowerCase()).not.toContain("srcdoc");
            (0, vitest_1.expect)(clean.toLowerCase()).not.toContain("evil.example.com");
            // Must preserve safe structural HTML and allowlisted iframe
            (0, vitest_1.expect)(clean).toContain("<h2>Welcome</h2>");
            (0, vitest_1.expect)(clean).toContain("<strong>Team</strong>");
            (0, vitest_1.expect)(clean).toContain('href="https://masterhrms.com/docs"');
            (0, vitest_1.expect)(clean).toContain('rel="noopener noreferrer"');
            (0, vitest_1.expect)(clean).toContain('src="https://cdn.example.com/logo.png"');
            (0, vitest_1.expect)(clean).toContain('src="https://tawk.to/chat/5f1234567890abcdef123456/default"');
            (0, vitest_1.expect)(clean).toContain("sandbox=");
        });
    });
});
