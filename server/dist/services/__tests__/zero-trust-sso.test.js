"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const crypto_1 = __importDefault(require("crypto"));
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const credential_vault_service_1 = require("../security/credential-vault.service");
const ssrf_guard_service_1 = require("../security/ssrf-guard.service");
// ─── Hoisted Prisma & Auth Middleware Mocks (DB-Free Deterministic Suite) ────
const mockState = vitest_1.vi.hoisted(() => ({
    settings: new Map(),
    seq: 1,
}));
function settingMapKey(scope, scopeId, key) {
    return `${scope}::${scopeId ?? ""}::${key}`;
}
const mockPrisma = vitest_1.vi.hoisted(() => ({
    setting: {
        create: vitest_1.vi.fn(async (args) => {
            const data = args?.data || {};
            const now = new Date();
            const record = {
                id: `setting_${mockState.seq++}`,
                ...data,
                createdAt: now,
                updatedAt: now,
            };
            mockState.settings.set(settingMapKey(data.scope || "TENANT", data.scopeId, data.key), record);
            return record;
        }),
        findFirst: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            if (w.key && typeof w.key === "string") {
                const found = mockState.settings.get(settingMapKey(w.scope || "TENANT", w.scopeId, w.key));
                if (!found)
                    return null;
                if (w.group && found.group !== w.group)
                    return null;
                return found;
            }
            return null;
        }),
        findMany: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            const prefix = typeof w?.key?.startsWith === "string" ? w.key.startsWith : "";
            const results = [];
            for (const entry of mockState.settings.values()) {
                if (w.scope && entry.scope !== w.scope)
                    continue;
                if (w.scopeId !== undefined && entry.scopeId !== w.scopeId)
                    continue;
                if (w.group && entry.group !== w.group)
                    continue;
                if (prefix && !String(entry.key || "").startsWith(prefix))
                    continue;
                results.push(entry);
            }
            return results;
        }),
        update: vitest_1.vi.fn(async (args) => {
            const id = args?.where?.id;
            for (const [k, entry] of mockState.settings.entries()) {
                if (entry.id === id) {
                    const updated = { ...entry, ...args.data, updatedAt: new Date() };
                    mockState.settings.set(k, updated);
                    return updated;
                }
            }
            throw new Error(`Setting ${id} not found`);
        }),
        delete: vitest_1.vi.fn(async (args) => {
            const id = args?.where?.id;
            for (const [k, entry] of mockState.settings.entries()) {
                if (entry.id === id) {
                    mockState.settings.delete(k);
                    return entry;
                }
            }
            throw new Error(`Setting ${id} not found`);
        }),
        upsert: vitest_1.vi.fn(async (args) => {
            const uniq = args?.where?.scope_scopeId_key;
            const k = settingMapKey(uniq.scope, uniq.scopeId, uniq.key);
            const existing = mockState.settings.get(k);
            const now = new Date();
            const record = existing
                ? { ...existing, ...args.update, updatedAt: now }
                : {
                    id: `setting_${mockState.seq++}`,
                    ...args.create,
                    createdAt: now,
                    updatedAt: now,
                };
            mockState.settings.set(k, record);
            return record;
        }),
    },
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../audit.service", () => ({
    AuditService: {
        logMutation: vitest_1.vi.fn(async () => undefined),
    },
}));
vitest_1.vi.mock("../outbox.service", () => ({
    OutboxService: {
        createOutboxEvent: vitest_1.vi.fn(async () => undefined),
    },
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        const authHeader = req.headers?.authorization;
        if (!req.user && authHeader === "Bearer test-jwt-tenant-a") {
            req.tenantId = "tenant-alpha";
            req.user = {
                userId: "user-admin-a",
                email: "admin@alpha.example.com",
                tenantId: "tenant-alpha",
                roles: ["tenant_admin"],
            };
        }
        else if (!req.user && authHeader === "Bearer test-jwt-tenant-b") {
            req.tenantId = "tenant-beta";
            req.user = {
                userId: "user-admin-b",
                email: "admin@beta.example.com",
                tenantId: "tenant-beta",
                roles: ["tenant_admin"],
            };
        }
        if (!req.user) {
            return res.status(401).json({ error: "Unauthorized: Missing or invalid token format" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../middleware/entitlements", () => ({
    requireEntitlement: () => (_req, _res, next) => next(),
    requireAddon: () => (_req, _res, next) => next(),
}));
const zero_trust_sso_service_1 = require("../zero-trust-sso.service");
const public_api_routes_1 = require("../../modules/public-api/public-api.routes");
const public_api_service_1 = require("../../modules/public-api/public-api.service");
// ─── Deterministic DNS & In-Process HTTP Helpers ─────────────────────────────
const deterministicDnsLookup = async (hostname) => {
    if (hostname === "rebind-imds.evil.test") {
        return [{ address: "169.254.169.254", family: 4 }];
    }
    if (hostname === "rebind-loopback.evil.test") {
        return [{ address: "127.0.0.1", family: 4 }];
    }
    if (hostname === "rebind-rfc1918.evil.test") {
        return [{ address: "10.0.0.42", family: 4 }];
    }
    return [{ address: "93.184.216.34", family: 4 }];
};
async function invokeApp(app, method, path, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: {
                    ...(payload !== undefined
                        ? {
                            "content-type": "application/json",
                            "content-length": Buffer.byteLength(payload),
                        }
                        : {}),
                    ...headers,
                },
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = text ? JSON.parse(text) : null;
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => resolve({
                        status: res.statusCode || 0,
                        json,
                        text,
                        headers: res.headers,
                    }));
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload !== undefined) {
                req.write(payload);
            }
            req.end();
        });
    });
}
function createTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/public-api", public_api_routes_1.publicApiRouter);
    return app;
}
// ─── Unit Tests: ZeroTrustSsoService ─────────────────────────────────────────
(0, vitest_1.describe)("ZeroTrustSsoService — SSO Hub, PKCE, Vault & SSRF Guard", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        store = new zero_trust_sso_service_1.InMemoryZeroTrustStore();
        zero_trust_sso_service_1.ZeroTrustSsoService.setStore(store);
        zero_trust_sso_service_1.ZeroTrustSsoService.setSsrfOptions({ dnsLookup: deterministicDnsLookup });
        zero_trust_sso_service_1.ZeroTrustSsoService.resetRateLimiters();
    });
    (0, vitest_1.afterEach)(() => {
        zero_trust_sso_service_1.ZeroTrustSsoService.resetStore();
        zero_trust_sso_service_1.ZeroTrustSsoService.resetSsrfOptions();
        zero_trust_sso_service_1.ZeroTrustSsoService.resetRateLimiters();
    });
    (0, vitest_1.it)("exposes all 9 exact WorkDo OAuth/OIDC providers plus custom_oidc with PKCE support metadata", async () => {
        const expectedKeys = [
            "google",
            "microsoft",
            "outlook",
            "linkedin",
            "facebook",
            "twitter",
            "github",
            "slack",
            "bitbucket",
            "custom_oidc",
        ];
        (0, vitest_1.expect)(zero_trust_sso_service_1.WORKDO_SSO_PROVIDER_KEYS).toEqual(expectedKeys);
        (0, vitest_1.expect)(zero_trust_sso_service_1.WORKDO_SSO_PROVIDERS).toHaveLength(10);
        for (const def of zero_trust_sso_service_1.WORKDO_SSO_PROVIDERS) {
            (0, vitest_1.expect)(["oidc", "oauth2"]).toContain(def.protocol);
            (0, vitest_1.expect)(def.supportsPkce).toBe(true);
            (0, vitest_1.expect)(def.defaultScopes.length).toBeGreaterThan(0);
            (0, vitest_1.expect)(def.requiredFields).toContain("clientId");
            (0, vitest_1.expect)(def.requiredFields).toContain("clientSecret");
            if (def.providerKey !== "custom_oidc") {
                (0, vitest_1.expect)(def.authorizeEndpoint).toMatch(/^https:\/\//);
                (0, vitest_1.expect)(def.tokenEndpoint).toMatch(/^https:\/\//);
            }
        }
        const providers = await zero_trust_sso_service_1.ZeroTrustSsoService.listSsoProviders("tenant-1");
        (0, vitest_1.expect)(providers.map((p) => p.providerKey)).toEqual(expectedKeys);
        (0, vitest_1.expect)(providers.every((p) => p.configured === false && p.enabled === false)).toBe(true);
    });
    (0, vitest_1.it)("encrypts OAuth secrets with AES-256-GCM bound to tenant+provider AAD, returns strictly masked reads, and preserves existing secrets on masked updates", async () => {
        const rawSecret = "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76";
        const saved = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig("tenant-alpha", "google", {
            clientId: "google-client-id-alpha.apps.googleusercontent.com",
            clientSecret: rawSecret,
            allowedDomains: ["Alpha.Example.com", "@corp.alpha.example.com"],
            autoProvisionRole: "employee",
            enabled: true,
        }, { actorId: "admin-1", actorEmail: "admin@alpha.example.com" });
        (0, vitest_1.expect)(saved.configured).toBe(true);
        (0, vitest_1.expect)(saved.enabled).toBe(true);
        (0, vitest_1.expect)(saved.hasClientSecret).toBe(true);
        (0, vitest_1.expect)(saved.maskedClientSecret).toBe("****...9876");
        (0, vitest_1.expect)(saved.allowedDomains).toEqual(["alpha.example.com", "corp.alpha.example.com"]);
        (0, vitest_1.expect)(JSON.stringify(saved)).not.toContain(rawSecret);
        // Inspect raw stored vault envelope
        const rawRecord = await store.getSsoProvider("tenant-alpha", "google");
        (0, vitest_1.expect)(rawRecord).not.toBeNull();
        (0, vitest_1.expect)(rawRecord.encryptedSecret).toBeTruthy();
        (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(rawRecord.encryptedSecret)).toBe(true);
        (0, vitest_1.expect)(JSON.stringify(rawRecord)).not.toContain(rawSecret);
        // Verify exact `${tenantId}:sso_provider:${providerKey}` AAD binding
        const decryptedOk = credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "sso_provider:google", rawRecord.encryptedSecret);
        (0, vitest_1.expect)(decryptedOk.clientSecret).toBe(rawSecret);
        // Cross-tenant AAD replay MUST fail
        (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-beta", "sso_provider:google", rawRecord.encryptedSecret)).toThrow(credential_vault_service_1.CredentialVaultError);
        // Cross-provider AAD replay MUST fail
        (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "sso_provider:github", rawRecord.encryptedSecret)).toThrow(credential_vault_service_1.CredentialVaultError);
        // Updating provider with masked placeholder preserves existing secret
        const updated = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig("tenant-alpha", "google", {
            clientId: "google-client-id-alpha.apps.googleusercontent.com",
            clientSecret: "****...9876",
            allowedDomains: ["alpha.example.com"],
            enabled: true,
        }, "admin-1");
        (0, vitest_1.expect)(updated.maskedClientSecret).toBe("****...9876");
        (0, vitest_1.expect)(await zero_trust_sso_service_1.ZeroTrustSsoService.decryptSsoProviderSecret("tenant-alpha", "google")).toBe(rawSecret);
        // Updating provider with blank secret also preserves existing secret
        await zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig("tenant-alpha", "google", {
            clientId: "google-client-id-alpha.apps.googleusercontent.com",
            clientSecret: "",
            enabled: false,
        }, "admin-1");
        (0, vitest_1.expect)(await zero_trust_sso_service_1.ZeroTrustSsoService.decryptSsoProviderSecret("tenant-alpha", "google")).toBe(rawSecret);
        // Verify listSsoProviders never leaks raw secret and records audit event
        const list = await zero_trust_sso_service_1.ZeroTrustSsoService.listSsoProviders("tenant-alpha");
        (0, vitest_1.expect)(JSON.stringify(list)).not.toContain(rawSecret);
        const events = await zero_trust_sso_service_1.ZeroTrustSsoService.listAuditEvents("tenant-alpha");
        (0, vitest_1.expect)(events.filter((e) => e.action === "SSO_PROVIDER_UPDATED").length).toBe(3);
    });
    (0, vitest_1.it)("blocks SSRF attacks on custom_oidc issuerUrl/authorizeUrl/tokenUrl and redirectUri (IMDS, loopback, RFC-1918, DNS rebinding)", async () => {
        const maliciousUrls = [
            "http://169.254.169.254/latest/meta-data/",
            "https://169.254.169.254/latest/meta-data/",
            "http://127.0.0.1/oauth/authorize",
            "https://127.0.0.1/oauth/authorize",
            "https://localhost/oauth/authorize",
            "https://10.0.0.5/oauth/authorize",
            "https://rebind-imds.evil.test/.well-known/openid-configuration",
            "https://rebind-loopback.evil.test/oidc",
            "https://rebind-rfc1918.evil.test/oidc",
        ];
        for (const badUrl of maliciousUrls) {
            await (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig("tenant-alpha", "custom_oidc", {
                clientId: "oidc-client",
                clientSecret: "oidc-secret-value-1234",
                issuerUrl: badUrl,
                enabled: true,
            }, "admin-1")).rejects.toMatchObject({ name: "SsrfGuardError", statusCode: 400 });
        }
        // Valid public HTTPS custom OIDC configuration succeeds
        const validCustom = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig("tenant-alpha", "custom_oidc", {
            clientId: "enterprise-oidc-client",
            clientSecret: "enterprise-oidc-secret-7777",
            issuerUrl: "https://idp.enterprise.example.com",
            authorizeUrl: "https://idp.enterprise.example.com/oauth2/v1/authorize",
            tokenUrl: "https://idp.enterprise.example.com/oauth2/v1/token",
            enabled: true,
        }, "admin-1");
        (0, vitest_1.expect)(validCustom.configured).toBe(true);
        (0, vitest_1.expect)(validCustom.authorizeEndpoint).toBe("https://idp.enterprise.example.com/oauth2/v1/authorize");
        // Malicious redirectUri on PKCE request is also blocked with HTTP 400
        await (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.createPkceAuthorizationRequest("tenant-alpha", "custom_oidc", {
            redirectUri: "https://rebind-imds.evil.test/callback",
        })).rejects.toBeInstanceOf(ssrf_guard_service_1.SsrfGuardError);
    });
    (0, vitest_1.it)("generates RFC-7636 PKCE S256 challenges across all 10 providers and enforces timing-safe anti-CSRF state verification", async () => {
        for (const providerKey of zero_trust_sso_service_1.WORKDO_SSO_PROVIDER_KEYS) {
            await zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig("tenant-pkce", providerKey, {
                clientId: `cid-${providerKey}`,
                clientSecret: `secret-${providerKey}-abcd1234`,
                ...(providerKey === "custom_oidc"
                    ? {
                        issuerUrl: "https://sso.partner.example.com",
                        authorizeUrl: "https://sso.partner.example.com/authorize",
                        tokenUrl: "https://sso.partner.example.com/token",
                    }
                    : {}),
                enabled: true,
            }, "admin-pkce");
            const pkce = await zero_trust_sso_service_1.ZeroTrustSsoService.createPkceAuthorizationRequest("tenant-pkce", providerKey, {
                redirectUri: "https://hrms.example.com/api/auth/sso/callback",
                returnPath: "/dashboard",
            });
            // Verify S256 mathematically
            const expectedChallenge = crypto_1.default
                .createHash("sha256")
                .update(pkce.codeVerifier, "ascii")
                .digest("base64url");
            (0, vitest_1.expect)(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);
            (0, vitest_1.expect)(pkce.codeChallengeMethod).toBe("S256");
            (0, vitest_1.expect)(pkce.codeChallenge).toBe(expectedChallenge);
            const parsedUrl = new URL(pkce.authorizationUrl);
            (0, vitest_1.expect)(parsedUrl.searchParams.get("code_challenge")).toBe(expectedChallenge);
            (0, vitest_1.expect)(parsedUrl.searchParams.get("code_challenge_method")).toBe("S256");
            (0, vitest_1.expect)(parsedUrl.searchParams.get("state")).toBe(pkce.state);
            (0, vitest_1.expect)(parsedUrl.searchParams.get("client_id")).toBe(`cid-${providerKey}`);
            (0, vitest_1.expect)(parsedUrl.searchParams.get("redirect_uri")).toBe("https://hrms.example.com/api/auth/sso/callback");
            // Verify signed anti-CSRF state round-trip
            const verified = zero_trust_sso_service_1.ZeroTrustSsoService.verifySignedState(pkce.state, {
                expectedTenantId: "tenant-pkce",
                expectedProviderKey: providerKey,
            });
            (0, vitest_1.expect)(verified.tenantId).toBe("tenant-pkce");
            (0, vitest_1.expect)(verified.providerKey).toBe(providerKey);
            (0, vitest_1.expect)(verified.returnPath).toBe("/dashboard");
            (0, vitest_1.expect)(verified.nonce).toBe(pkce.nonce);
        }
        // Tampered / forged / expired state verification rejects with HTTP 401
        const sample = await zero_trust_sso_service_1.ZeroTrustSsoService.createPkceAuthorizationRequest("tenant-pkce", "google", {
            redirectUri: "https://hrms.example.com/api/auth/sso/callback",
            stateTtlSeconds: 60,
        });
        const [payloadB64, sigB64] = sample.state.split(".");
        const flippedSig = `${sigB64.slice(0, -1)}${sigB64.endsWith("A") ? "B" : "A"}`;
        const tamperedPayload = Buffer.from(JSON.stringify({
            v: 1,
            tenantId: "tenant-evil",
            providerKey: "google",
            nonce: "forged",
            returnPath: "/",
            iat: Date.now(),
            exp: Date.now() + 60_000,
        }), "utf8").toString("base64url");
        (0, vitest_1.expect)(() => zero_trust_sso_service_1.ZeroTrustSsoService.verifySignedState(`${payloadB64}.${flippedSig}`)).toThrow(zero_trust_sso_service_1.ZeroTrustSsoError);
        try {
            zero_trust_sso_service_1.ZeroTrustSsoService.verifySignedState(`${payloadB64}.${flippedSig}`);
        }
        catch (err) {
            (0, vitest_1.expect)(err.statusCode).toBe(401);
            (0, vitest_1.expect)(err.code).toBe("INVALID_STATE");
        }
        try {
            zero_trust_sso_service_1.ZeroTrustSsoService.verifySignedState(`${tamperedPayload}.${sigB64}`);
            vitest_1.expect.unreachable("Should reject forged state payload");
        }
        catch (err) {
            (0, vitest_1.expect)(err.statusCode).toBe(401);
            (0, vitest_1.expect)(err.code).toBe("INVALID_STATE");
        }
        try {
            zero_trust_sso_service_1.ZeroTrustSsoService.verifySignedState(sample.state, {
                nowMs: Date.now() + 120_000,
            });
            vitest_1.expect.unreachable("Should reject expired state token");
        }
        catch (err) {
            (0, vitest_1.expect)(err.statusCode).toBe(401);
            (0, vitest_1.expect)(err.code).toBe("EXPIRED_STATE");
        }
        // Open redirect returnPath blocked
        await (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.createPkceAuthorizationRequest("tenant-pkce", "google", {
            redirectUri: "https://hrms.example.com/api/auth/sso/callback",
            returnPath: "//evil.example.com/phish",
        })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_INPUT" });
    });
});
// ─── Unit Tests: Zero-Trust Policy Engine ────────────────────────────────────
(0, vitest_1.describe)("ZeroTrustSsoService — Zero-Trust Policy Engine (CIDR, 2FA, Auth Methods)", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        store = new zero_trust_sso_service_1.InMemoryZeroTrustStore();
        zero_trust_sso_service_1.ZeroTrustSsoService.setStore(store);
    });
    (0, vitest_1.afterEach)(() => {
        zero_trust_sso_service_1.ZeroTrustSsoService.resetStore();
    });
    (0, vitest_1.it)("matches IPv4 CIDR bitmasks accurately and rejects malformed IPs", () => {
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("198.51.100.1", [])).toBe(true);
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("203.0.113.42", ["203.0.113.0/24"])).toBe(true);
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("203.0.113.255", ["203.0.113.0/24"])).toBe(true);
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("203.0.114.1", ["203.0.113.0/24"])).toBe(false);
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("198.51.100.42", ["198.51.100.42"])).toBe(true);
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("198.51.100.43", ["198.51.100.42"])).toBe(false);
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("::ffff:203.0.113.10", ["203.0.113.0/24"])).toBe(true);
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("10.20.30.40", ["0.0.0.0/0"])).toBe(true);
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("not-an-ip", ["203.0.113.0/24"])).toBe(false);
        (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.isIpAllowed("999.0.0.1", ["203.0.113.0/24"])).toBe(false);
    });
    (0, vitest_1.it)("clamps sessionTimeoutMinutes, validates CIDRs, and returns deterministic access decisions", async () => {
        // Reject invalid CIDR
        await (0, vitest_1.expect)(zero_trust_sso_service_1.ZeroTrustSsoService.saveSecurityPolicy("tenant-sec", { ipAllowlistCidr: ["203.0.113.0/33"] }, "admin-1")).rejects.toMatchObject({ statusCode: 400, code: "INVALID_CIDR" });
        // Clamps sessionTimeoutMinutes (5 -> 15, 9999 -> 1440)
        const lowClamp = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSecurityPolicy("tenant-sec", { sessionTimeoutMinutes: 5 }, "admin-1");
        (0, vitest_1.expect)(lowClamp.sessionTimeoutMinutes).toBe(15);
        const policy = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSecurityPolicy("tenant-sec", {
            enforce2faForAdmins: true,
            enforce2faForAllUsers: false,
            allowedAuthMethods: ["sso", "passkey"],
            sessionTimeoutMinutes: 9999,
            ipAllowlistCidr: ["203.0.113.0/24", "198.51.100.42"],
            requireTurnstileOnPublicForms: true,
        }, "admin-1");
        (0, vitest_1.expect)(policy.sessionTimeoutMinutes).toBe(1440);
        (0, vitest_1.expect)(policy.requireTurnstileOnPublicForms).toBe(true);
        // 1. Outside CIDR -> DENY_IP_RESTRICTED
        const deniedIp = await zero_trust_sso_service_1.ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
            clientIp: "192.0.2.99",
            roles: ["employee"],
            hasTotpEnabled: true,
            authMethod: "sso",
        });
        (0, vitest_1.expect)(deniedIp.decision).toBe("DENY_IP_RESTRICTED");
        // 2. Disallowed auth method -> DENY_AUTH_METHOD
        const deniedMethod = await zero_trust_sso_service_1.ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
            clientIp: "203.0.113.15",
            roles: ["employee"],
            hasTotpEnabled: true,
            authMethod: "password",
        });
        (0, vitest_1.expect)(deniedMethod.decision).toBe("DENY_AUTH_METHOD");
        // 3. Admin lacking TOTP -> CHALLENGE_2FA
        const challengeAdmin = await zero_trust_sso_service_1.ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
            clientIp: "203.0.113.15",
            roles: ["tenant_admin"],
            hasTotpEnabled: false,
            authMethod: "sso",
        });
        (0, vitest_1.expect)(challengeAdmin.decision).toBe("CHALLENGE_2FA");
        // 4. Non-admin employee without TOTP when only enforce2faForAdmins=true -> ALLOW
        const allowEmployee = await zero_trust_sso_service_1.ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
            clientIp: "198.51.100.42",
            roles: ["employee"],
            hasTotpEnabled: false,
            authMethod: "sso",
        });
        (0, vitest_1.expect)(allowEmployee.decision).toBe("ALLOW");
        // 5. Compliant admin with TOTP enabled -> ALLOW
        const allowAdmin = await zero_trust_sso_service_1.ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
            clientIp: "203.0.113.200",
            roles: ["tenant_admin"],
            hasTotpEnabled: true,
            authMethod: "passkey",
        });
        (0, vitest_1.expect)(allowAdmin.decision).toBe("ALLOW");
        // 6. enforce2faForAllUsers=true -> regular employee without TOTP gets CHALLENGE_2FA
        await zero_trust_sso_service_1.ZeroTrustSsoService.saveSecurityPolicy("tenant-sec", { enforce2faForAllUsers: true }, "admin-1");
        const challengeAll = await zero_trust_sso_service_1.ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
            clientIp: "198.51.100.42",
            roles: ["employee"],
            hasTotpEnabled: false,
            authMethod: "sso",
        });
        (0, vitest_1.expect)(challengeAll.decision).toBe("CHALLENGE_2FA");
    });
});
// ─── Unit Tests: Tamper-Evident Audit Chain, Rate Limiter & Isolation ────────
(0, vitest_1.describe)("ZeroTrustSsoService — Hash-Chained Audit Stream, Rate Limiter & Cross-Tenant Isolation", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        store = new zero_trust_sso_service_1.InMemoryZeroTrustStore();
        zero_trust_sso_service_1.ZeroTrustSsoService.setStore(store);
        zero_trust_sso_service_1.ZeroTrustSsoService.resetRateLimiters();
    });
    (0, vitest_1.afterEach)(() => {
        zero_trust_sso_service_1.ZeroTrustSsoService.resetStore();
        zero_trust_sso_service_1.ZeroTrustSsoService.resetRateLimiters();
    });
    (0, vitest_1.it)("links every audit record via SHA-256 chain and detects 1-character metadata tampering or middle record deletion", async () => {
        const e1 = await zero_trust_sso_service_1.ZeroTrustSsoService.appendAuditEvent("tenant-audit", {
            action: "SSO_PROVIDER_UPDATED",
            actorId: "u1",
            resourceType: "SsoProvider",
            resourceId: "google",
            metadata: { enabled: true, provider: "google" },
        });
        const e2 = await zero_trust_sso_service_1.ZeroTrustSsoService.appendAuditEvent("tenant-audit", {
            action: "SECURITY_POLICY_UPDATED",
            actorId: "u1",
            resourceType: "SecurityPolicy",
            resourceId: "tenant-audit",
            metadata: { enforce2faForAdmins: true, note: "strict-mode" },
        });
        const e3 = await zero_trust_sso_service_1.ZeroTrustSsoService.appendAuditEvent("tenant-audit", {
            action: "API_KEY_ROTATED",
            actorId: "u2",
            resourceType: "ApiKey",
            resourceId: "key-2",
            metadata: { previousKeyId: "key-1", newKeyId: "key-2" },
        });
        (0, vitest_1.expect)(e1.seq).toBe(1);
        (0, vitest_1.expect)(e1.prevHash).toBe(zero_trust_sso_service_1.AUDIT_CHAIN_GENESIS_HASH);
        (0, vitest_1.expect)(e2.seq).toBe(2);
        (0, vitest_1.expect)(e2.prevHash).toBe(e1.eventHash);
        (0, vitest_1.expect)(e3.seq).toBe(3);
        (0, vitest_1.expect)(e3.prevHash).toBe(e2.eventHash);
        (0, vitest_1.expect)(e2.eventHash).toBe((0, zero_trust_sso_service_1.computeAuditEventHash)({
            prevHash: e2.prevHash,
            seq: e2.seq,
            tenantId: e2.tenantId,
            action: e2.action,
            timestamp: e2.timestamp,
            metadata: e2.metadata,
        }));
        const intact = await zero_trust_sso_service_1.ZeroTrustSsoService.verifyAuditChain("tenant-audit");
        (0, vitest_1.expect)(intact.valid).toBe(true);
        (0, vitest_1.expect)(intact.totalEvents).toBe(3);
        (0, vitest_1.expect)(intact.brokenAtSeq).toBeNull();
        (0, vitest_1.expect)(intact.headHash).toBe(e3.eventHash);
        // Tamper 1 character in metadata of seq 2
        store.tamperAuditEvents("tenant-audit", (events) => {
            events[1].metadata.note = "strict-modX";
            return events;
        });
        const tamperedMeta = await zero_trust_sso_service_1.ZeroTrustSsoService.verifyAuditChain("tenant-audit");
        (0, vitest_1.expect)(tamperedMeta.valid).toBe(false);
        (0, vitest_1.expect)(tamperedMeta.brokenAtSeq).toBe(2);
        (0, vitest_1.expect)(tamperedMeta.brokenReason).toContain("EVENT_HASH_MISMATCH");
        // Restore original chain, then delete middle record (seq 2)
        store.tamperAuditEvents("tenant-audit", () => [e1, e3]);
        const deletedMiddle = await zero_trust_sso_service_1.ZeroTrustSsoService.verifyAuditChain("tenant-audit");
        (0, vitest_1.expect)(deletedMiddle.valid).toBe(false);
        (0, vitest_1.expect)(deletedMiddle.brokenAtSeq).toBe(2);
        (0, vitest_1.expect)(deletedMiddle.brokenReason).toContain("SEQUENCE_GAP");
        // Even if attacker renumbers seq 3 -> seq 2, prevHash chain check still catches it
        store.tamperAuditEvents("tenant-audit", () => [e1, { ...e3, seq: 2 }]);
        const renumberedDelete = await zero_trust_sso_service_1.ZeroTrustSsoService.verifyAuditChain("tenant-audit");
        (0, vitest_1.expect)(renumberedDelete.valid).toBe(false);
        (0, vitest_1.expect)(renumberedDelete.brokenAtSeq).toBe(2);
        (0, vitest_1.expect)(renumberedDelete.brokenReason).toContain("PREV_HASH_MISMATCH");
    });
    (0, vitest_1.it)("enforces sliding-window API key rate limit throwing HTTP 429 when over quota and resets after window slides", () => {
        const baseTime = 1_700_000_000_000;
        const r1 = zero_trust_sso_service_1.ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, { nowMs: baseTime });
        (0, vitest_1.expect)(r1).toMatchObject({ allowed: true, remaining: 2, retryAfterSeconds: 0 });
        const r2 = zero_trust_sso_service_1.ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, { nowMs: baseTime + 5_000 });
        (0, vitest_1.expect)(r2).toMatchObject({ allowed: true, remaining: 1 });
        const r3 = zero_trust_sso_service_1.ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, {
            nowMs: baseTime + 10_000,
        });
        (0, vitest_1.expect)(r3).toMatchObject({ allowed: true, remaining: 0 });
        // 4th request inside 60s window throws HTTP 429
        try {
            zero_trust_sso_service_1.ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, { nowMs: baseTime + 15_000 });
            vitest_1.expect.unreachable("Should throw HTTP 429 when over rate limit");
        }
        catch (err) {
            (0, vitest_1.expect)(err).toBeInstanceOf(zero_trust_sso_service_1.ZeroTrustSsoError);
            (0, vitest_1.expect)(err.statusCode).toBe(429);
            (0, vitest_1.expect)(err.code).toBe("RATE_LIMIT_EXCEEDED");
            (0, vitest_1.expect)(err.retryAfterSeconds).toBe(45);
        }
        // Independent key is unaffected
        const otherKey = zero_trust_sso_service_1.ZeroTrustSsoService.checkApiKeyRateLimit("key-beta", 3, {
            nowMs: baseTime + 15_000,
        });
        (0, vitest_1.expect)(otherKey.allowed).toBe(true);
        // After sliding window passes oldest timestamp (baseTime + 60_000), request succeeds
        const afterWindow = zero_trust_sso_service_1.ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, {
            nowMs: baseTime + 60_001,
        });
        (0, vitest_1.expect)(afterWindow.allowed).toBe(true);
        (0, vitest_1.expect)(afterWindow.remaining).toBe(0);
    });
    (0, vitest_1.it)("maintains strict cross-tenant isolation across SSO providers, policies, and audit chains", async () => {
        await zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig("tenant-a", "github", {
            clientId: "gh-client-a",
            clientSecret: "gh-secret-tenant-a-1111",
            enabled: true,
        }, "admin-a");
        await zero_trust_sso_service_1.ZeroTrustSsoService.saveSecurityPolicy("tenant-a", { enforce2faForAllUsers: true, ipAllowlistCidr: ["203.0.113.0/24"] }, "admin-a");
        const tenantBProviders = await zero_trust_sso_service_1.ZeroTrustSsoService.listSsoProviders("tenant-b");
        const tenantBGithub = tenantBProviders.find((p) => p.providerKey === "github");
        (0, vitest_1.expect)(tenantBGithub.configured).toBe(false);
        (0, vitest_1.expect)(tenantBGithub.clientId).toBeNull();
        const tenantBPolicy = await zero_trust_sso_service_1.ZeroTrustSsoService.getSecurityPolicy("tenant-b");
        (0, vitest_1.expect)(tenantBPolicy.enforce2faForAllUsers).toBe(false);
        (0, vitest_1.expect)(tenantBPolicy.ipAllowlistCidr).toEqual([]);
        const tenantBAudit = await zero_trust_sso_service_1.ZeroTrustSsoService.listAuditEvents("tenant-b");
        (0, vitest_1.expect)(tenantBAudit).toHaveLength(0);
    });
    (0, vitest_1.it)("persists tenant records cleanly through PrismaZeroTrustStore (scope TENANT, group zero_trust_sso)", async () => {
        mockState.settings.clear();
        zero_trust_sso_service_1.ZeroTrustSsoService.setStore(new zero_trust_sso_service_1.PrismaZeroTrustStore());
        zero_trust_sso_service_1.ZeroTrustSsoService.setSsrfOptions({ dnsLookup: deterministicDnsLookup });
        const rawSecret = "slack-secret-prisma-persistence-4321";
        const saved = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig("tenant-prisma", "slack", {
            clientId: "slack-cid-1",
            clientSecret: rawSecret,
            enabled: true,
        }, "admin-prisma");
        (0, vitest_1.expect)(saved.maskedClientSecret).toBe("****...4321");
        // Verify Prisma Setting row metadata & zero plaintext leakage
        const settingRow = mockState.settings.get(settingMapKey("TENANT", "tenant-prisma", "sso:slack"));
        (0, vitest_1.expect)(settingRow).toBeDefined();
        (0, vitest_1.expect)(settingRow.group).toBe(zero_trust_sso_service_1.ZERO_TRUST_SSO_SETTING_GROUP);
        (0, vitest_1.expect)(settingRow.isSecret).toBe(true);
        (0, vitest_1.expect)(JSON.stringify(settingRow.valueJson)).not.toContain(rawSecret);
        const chain = await zero_trust_sso_service_1.ZeroTrustSsoService.verifyAuditChain("tenant-prisma");
        (0, vitest_1.expect)(chain.valid).toBe(true);
        (0, vitest_1.expect)(chain.totalEvents).toBe(1);
    });
});
// ─── Express HTTP Integration Tests: publicApiRouter ─────────────────────────
(0, vitest_1.describe)("publicApiRouter — Express HTTP Integration Tests", () => {
    (0, vitest_1.beforeEach)(() => {
        mockState.settings.clear();
        mockState.seq = 1;
        public_api_service_1.PublicApiService.resetRateLimiter();
        zero_trust_sso_service_1.ZeroTrustSsoService.setStore(new zero_trust_sso_service_1.PrismaZeroTrustStore());
        zero_trust_sso_service_1.ZeroTrustSsoService.setSsrfOptions({ dnsLookup: deterministicDnsLookup });
        zero_trust_sso_service_1.ZeroTrustSsoService.resetRateLimiters();
    });
    (0, vitest_1.afterEach)(() => {
        zero_trust_sso_service_1.ZeroTrustSsoService.resetStore();
        zero_trust_sso_service_1.ZeroTrustSsoService.resetSsrfOptions();
        zero_trust_sso_service_1.ZeroTrustSsoService.resetRateLimiters();
    });
    (0, vitest_1.it)("serves public OpenAPI routes including /specs/openapi.json (200) and blocks unauthenticated access to all management routes (401)", async () => {
        const app = createTestApp();
        // Public specs work without authentication (fixes CMS 404 on /specs/openapi.json)
        const specsRes = await invokeApp(app, "GET", "/api/public-api/specs/openapi.json");
        (0, vitest_1.expect)(specsRes.status).toBe(200);
        (0, vitest_1.expect)(specsRes.json.openapi).toBe("3.0.3");
        (0, vitest_1.expect)(specsRes.json.paths["/employees"]).toBeDefined();
        const openApiRes = await invokeApp(app, "GET", "/api/public-api/openapi.json");
        (0, vitest_1.expect)(openApiRes.status).toBe(200);
        (0, vitest_1.expect)(openApiRes.json.openapi).toBe("3.0.3");
        const docsRes = await invokeApp(app, "GET", "/api/public-api/docs");
        (0, vitest_1.expect)(docsRes.status).toBe(200);
        (0, vitest_1.expect)(docsRes.json.openapi).toBe("3.0.3");
        // Unauthenticated calls to management endpoints return 401
        const protectedEndpoints = [
            ["GET", "/api/public-api/keys"],
            ["POST", "/api/public-api/keys"],
            ["POST", "/api/public-api/keys/fake-id/rotate"],
            ["GET", "/api/public-api/sso/providers"],
            ["PUT", "/api/public-api/sso/providers/google"],
            ["POST", "/api/public-api/sso/providers/google/pkce-preview"],
            ["GET", "/api/public-api/security-policy"],
            ["PUT", "/api/public-api/security-policy"],
            ["POST", "/api/public-api/security-policy/evaluate"],
            ["GET", "/api/public-api/audit-stream"],
            ["POST", "/api/public-api/audit-stream/verify"],
        ];
        for (const [method, path] of protectedEndpoints) {
            const res = await invokeApp(app, method, path, method === "GET" ? undefined : {});
            (0, vitest_1.expect)(res.status, `${method} ${path} should require auth`).toBe(401);
        }
    });
    (0, vitest_1.it)("handles SSO Hub CRUD (masked reads + SSRF 400), PKCE preview, Zero-Trust policy evaluation, and audit-stream verification over HTTP", async () => {
        const app = createTestApp();
        const authHeaders = { authorization: "Bearer test-jwt-tenant-a" };
        // 1. GET /sso/providers returns all 10 WorkDo + custom_oidc providers
        const listRes = await invokeApp(app, "GET", "/api/public-api/sso/providers", undefined, authHeaders);
        (0, vitest_1.expect)(listRes.status).toBe(200);
        (0, vitest_1.expect)(listRes.json.total).toBe(10);
        (0, vitest_1.expect)(listRes.json.providers.map((p) => p.providerKey)).toEqual([
            ...zero_trust_sso_service_1.WORKDO_SSO_PROVIDER_KEYS,
        ]);
        // 2. PUT /sso/providers/custom_oidc with SSRF URL returns 400
        const ssrfRes = await invokeApp(app, "PUT", "/api/public-api/sso/providers/custom_oidc", {
            clientId: "evil-oidc",
            clientSecret: "evil-secret-1234",
            issuerUrl: "http://169.254.169.254/latest/meta-data",
            enabled: true,
        }, authHeaders);
        (0, vitest_1.expect)(ssrfRes.status).toBe(400);
        (0, vitest_1.expect)(ssrfRes.json.code).toBeTruthy();
        // 3. PUT /sso/providers/google saves encrypted secret and masks read response
        const rawSecret = "google-http-client-secret-9988";
        const saveRes = await invokeApp(app, "PUT", "/api/public-api/sso/providers/google", {
            clientId: "google-http-cid",
            clientSecret: rawSecret,
            allowedDomains: ["alpha.example.com"],
            autoProvisionRole: "hr_admin",
            enabled: true,
        }, authHeaders);
        (0, vitest_1.expect)(saveRes.status).toBe(200);
        (0, vitest_1.expect)(saveRes.json.provider.configured).toBe(true);
        (0, vitest_1.expect)(saveRes.json.provider.maskedClientSecret).toBe("****...9988");
        (0, vitest_1.expect)(saveRes.text).not.toContain(rawSecret);
        // 4. POST /sso/providers/google/pkce-preview returns verifiable PKCE S256 & signed state
        const pkceRes = await invokeApp(app, "POST", "/api/public-api/sso/providers/google/pkce-preview", {
            redirectUri: "https://hrms.example.com/auth/callback/google",
            returnPath: "/settings/security",
        }, authHeaders);
        (0, vitest_1.expect)(pkceRes.status).toBe(200);
        (0, vitest_1.expect)(pkceRes.json.codeChallengeMethod).toBe("S256");
        (0, vitest_1.expect)(pkceRes.json.authorizationUrl).toContain("code_challenge_method=S256");
        const verifiedState = zero_trust_sso_service_1.ZeroTrustSsoService.verifySignedState(pkceRes.json.state, {
            expectedTenantId: "tenant-alpha",
            expectedProviderKey: "google",
        });
        (0, vitest_1.expect)(verifiedState.returnPath).toBe("/settings/security");
        // 5. PUT & GET /security-policy + POST /security-policy/evaluate
        const savePolicyRes = await invokeApp(app, "PUT", "/api/public-api/security-policy", {
            enforce2faForAdmins: true,
            allowedAuthMethods: ["sso", "passkey"],
            sessionTimeoutMinutes: 120,
            ipAllowlistCidr: ["203.0.113.0/24"],
            requireTurnstileOnPublicForms: true,
        }, authHeaders);
        (0, vitest_1.expect)(savePolicyRes.status).toBe(200);
        (0, vitest_1.expect)(savePolicyRes.json.policy.ipAllowlistCidr).toEqual(["203.0.113.0/24"]);
        const getPolicyRes = await invokeApp(app, "GET", "/api/public-api/security-policy", undefined, authHeaders);
        (0, vitest_1.expect)(getPolicyRes.status).toBe(200);
        (0, vitest_1.expect)(getPolicyRes.json.policy.enforce2faForAdmins).toBe(true);
        const evalDenyIp = await invokeApp(app, "POST", "/api/public-api/security-policy/evaluate", {
            clientIp: "198.51.100.5",
            roles: ["tenant_admin"],
            hasTotpEnabled: true,
            authMethod: "sso",
        }, authHeaders);
        (0, vitest_1.expect)(evalDenyIp.status).toBe(200);
        (0, vitest_1.expect)(evalDenyIp.json.decision).toBe("DENY_IP_RESTRICTED");
        const evalChallenge2fa = await invokeApp(app, "POST", "/api/public-api/security-policy/evaluate", {
            clientIp: "203.0.113.55",
            roles: ["tenant_admin"],
            hasTotpEnabled: false,
            authMethod: "sso",
        }, authHeaders);
        (0, vitest_1.expect)(evalChallenge2fa.status).toBe(200);
        (0, vitest_1.expect)(evalChallenge2fa.json.decision).toBe("CHALLENGE_2FA");
        const evalAllow = await invokeApp(app, "POST", "/api/public-api/security-policy/evaluate", {
            clientIp: "203.0.113.55",
            roles: ["tenant_admin"],
            hasTotpEnabled: true,
            authMethod: "sso",
        }, authHeaders);
        (0, vitest_1.expect)(evalAllow.status).toBe(200);
        (0, vitest_1.expect)(evalAllow.json.decision).toBe("ALLOW");
        // 6. GET /audit-stream & POST /audit-stream/verify
        const auditRes = await invokeApp(app, "GET", "/api/public-api/audit-stream", undefined, authHeaders);
        (0, vitest_1.expect)(auditRes.status).toBe(200);
        (0, vitest_1.expect)(auditRes.json.total).toBe(2);
        (0, vitest_1.expect)(auditRes.json.integrity.valid).toBe(true);
        const verifyRes = await invokeApp(app, "POST", "/api/public-api/audit-stream/verify", {}, authHeaders);
        (0, vitest_1.expect)(verifyRes.status).toBe(200);
        (0, vitest_1.expect)(verifyRes.json.valid).toBe(true);
        (0, vitest_1.expect)(verifyRes.json.totalEvents).toBe(2);
        // Tamper persisted audit stream row in Prisma Setting mock and verify detection via HTTP
        const auditSetting = mockState.settings.get(settingMapKey("TENANT", "tenant-alpha", "audit:stream"));
        auditSetting.valueJson.events[0].metadata.providerKey = "tampered";
        const tamperedVerifyRes = await invokeApp(app, "POST", "/api/public-api/audit-stream/verify", {}, authHeaders);
        (0, vitest_1.expect)(tamperedVerifyRes.status).toBe(200);
        (0, vitest_1.expect)(tamperedVerifyRes.json.valid).toBe(false);
        (0, vitest_1.expect)(tamperedVerifyRes.json.brokenAtSeq).toBe(1);
    });
    (0, vitest_1.it)("preserves legacy /keys* and /verify routes and supports /keys/:id/rotate with hash-chained audit logging", async () => {
        const app = createTestApp();
        const authHeaders = { authorization: "Bearer test-jwt-tenant-a" };
        // 1. Legacy POST /keys
        const createRes = await invokeApp(app, "POST", "/api/public-api/keys", {
            name: "ERP Sync Key",
            scopes: ["employees:read", "invoices:read"],
            rateLimit: 120,
        }, authHeaders);
        (0, vitest_1.expect)(createRes.status).toBe(201);
        (0, vitest_1.expect)(createRes.json.rawKey).toMatch(/^mhr_live_/);
        (0, vitest_1.expect)(createRes.json.key.name).toBe("ERP Sync Key");
        (0, vitest_1.expect)(createRes.json.key.rateLimit).toBe(120);
        const originalId = createRes.json.key.id;
        const originalRawKey = createRes.json.rawKey;
        // 2. Legacy POST /verify
        const verifyOriginal = await invokeApp(app, "POST", "/api/public-api/verify", {
            rawKey: originalRawKey,
            requiredScope: "employees:read",
        });
        (0, vitest_1.expect)(verifyOriginal.status).toBe(200);
        (0, vitest_1.expect)(verifyOriginal.json.valid).toBe(true);
        (0, vitest_1.expect)(verifyOriginal.json.tenantId).toBe("tenant-alpha");
        // 3. Legacy GET /keys
        const listBefore = await invokeApp(app, "GET", "/api/public-api/keys", undefined, authHeaders);
        (0, vitest_1.expect)(listBefore.status).toBe(200);
        (0, vitest_1.expect)(listBefore.json.keys).toHaveLength(1);
        (0, vitest_1.expect)(listBefore.json.keys[0].id).toBe(originalId);
        // 4. New POST /keys/:id/rotate
        const rotateRes = await invokeApp(app, "POST", `/api/public-api/keys/${originalId}/rotate`, {}, authHeaders);
        (0, vitest_1.expect)(rotateRes.status).toBe(201);
        (0, vitest_1.expect)(rotateRes.json.rawKey).toMatch(/^mhr_live_/);
        (0, vitest_1.expect)(rotateRes.json.rawKey).not.toBe(originalRawKey);
        (0, vitest_1.expect)(rotateRes.json.rotatedFromKeyId).toBe(originalId);
        (0, vitest_1.expect)(rotateRes.json.revokedKey.status).toBe("revoked");
        (0, vitest_1.expect)(rotateRes.json.key.name).toBe("ERP Sync Key");
        (0, vitest_1.expect)(rotateRes.json.key.scopes).toEqual(["employees:read", "invoices:read"]);
        (0, vitest_1.expect)(rotateRes.json.key.rateLimit).toBe(120);
        const rotatedId = rotateRes.json.key.id;
        const rotatedRawKey = rotateRes.json.rawKey;
        // Old key is now rejected as REVOKED_KEY; new key verifies valid
        const verifyOld = await invokeApp(app, "POST", "/api/public-api/verify", {
            rawKey: originalRawKey,
        });
        (0, vitest_1.expect)(verifyOld.status).toBe(200);
        (0, vitest_1.expect)(verifyOld.json.valid).toBe(false);
        (0, vitest_1.expect)(verifyOld.json.error).toBe("REVOKED_KEY");
        const verifyNew = await invokeApp(app, "POST", "/api/public-api/verify", {
            rawKey: rotatedRawKey,
            requiredScope: "invoices:read",
        });
        (0, vitest_1.expect)(verifyNew.status).toBe(200);
        (0, vitest_1.expect)(verifyNew.json.valid).toBe(true);
        // Audit stream recorded API_KEY_ROTATED without exposing rawKey
        const auditRes = await invokeApp(app, "GET", "/api/public-api/audit-stream", undefined, authHeaders);
        (0, vitest_1.expect)(auditRes.status).toBe(200);
        (0, vitest_1.expect)(auditRes.json.events).toHaveLength(1);
        (0, vitest_1.expect)(auditRes.json.events[0].action).toBe("API_KEY_ROTATED");
        (0, vitest_1.expect)(auditRes.json.events[0].metadata.previousKeyId).toBe(originalId);
        (0, vitest_1.expect)(auditRes.json.events[0].metadata.newKeyId).toBe(rotatedId);
        (0, vitest_1.expect)(auditRes.text).not.toContain(rotatedRawKey);
        (0, vitest_1.expect)(auditRes.json.integrity.valid).toBe(true);
        // 5. Legacy POST /keys/:id/revoke & DELETE /keys/:id still work identically
        const revokeRes = await invokeApp(app, "POST", `/api/public-api/keys/${rotatedId}/revoke`, {}, authHeaders);
        (0, vitest_1.expect)(revokeRes.status).toBe(200);
        (0, vitest_1.expect)(revokeRes.json.key.status).toBe("revoked");
        const deleteRes = await invokeApp(app, "DELETE", `/api/public-api/keys/${rotatedId}`, undefined, authHeaders);
        (0, vitest_1.expect)(deleteRes.status).toBe(200);
        (0, vitest_1.expect)(deleteRes.json.success).toBe(true);
    });
});
