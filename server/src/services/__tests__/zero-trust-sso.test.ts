import crypto from "crypto";
import http from "http";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CredentialVaultError, CredentialVaultService } from "../security/credential-vault.service";
import { SsrfGuardError, type DnsLookupFn } from "../security/ssrf-guard.service";

// ─── Hoisted Prisma & Auth Middleware Mocks (DB-Free Deterministic Suite) ────

const mockState = vi.hoisted(() => ({
  settings: new Map<string, any>(),
  seq: 1,
}));

function settingMapKey(scope: string, scopeId: string | null | undefined, key: string): string {
  return `${scope}::${scopeId ?? ""}::${key}`;
}

const mockPrisma = vi.hoisted(() => ({
  setting: {
    create: vi.fn(async (args: any) => {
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
    findFirst: vi.fn(async (args: any) => {
      const w = args?.where || {};
      if (w.key && typeof w.key === "string") {
        const found = mockState.settings.get(settingMapKey(w.scope || "TENANT", w.scopeId, w.key));
        if (!found) return null;
        if (w.group && found.group !== w.group) return null;
        return found;
      }
      return null;
    }),
    findMany: vi.fn(async (args: any) => {
      const w = args?.where || {};
      const prefix = typeof w?.key?.startsWith === "string" ? w.key.startsWith : "";
      const results: any[] = [];
      for (const entry of mockState.settings.values()) {
        if (w.scope && entry.scope !== w.scope) continue;
        if (w.scopeId !== undefined && entry.scopeId !== w.scopeId) continue;
        if (w.group && entry.group !== w.group) continue;
        if (prefix && !String(entry.key || "").startsWith(prefix)) continue;
        results.push(entry);
      }
      return results;
    }),
    update: vi.fn(async (args: any) => {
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
    delete: vi.fn(async (args: any) => {
      const id = args?.where?.id;
      for (const [k, entry] of mockState.settings.entries()) {
        if (entry.id === id) {
          mockState.settings.delete(k);
          return entry;
        }
      }
      throw new Error(`Setting ${id} not found`);
    }),
    upsert: vi.fn(async (args: any) => {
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

vi.mock("../../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../audit.service", () => ({
  AuditService: {
    logMutation: vi.fn(async () => undefined),
  },
}));

vi.mock("../outbox.service", () => ({
  OutboxService: {
    createOutboxEvent: vi.fn(async () => undefined),
  },
}));

vi.mock("../../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    const authHeader = req.headers?.authorization;
    if (!req.user && authHeader === "Bearer test-jwt-tenant-a") {
      req.tenantId = "tenant-alpha";
      req.user = {
        userId: "user-admin-a",
        email: "admin@alpha.example.com",
        tenantId: "tenant-alpha",
        roles: ["tenant_admin"],
      };
    } else if (!req.user && authHeader === "Bearer test-jwt-tenant-b") {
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

vi.mock("../../middleware/entitlements", () => ({
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

import {
  AUDIT_CHAIN_GENESIS_HASH,
  computeAuditEventHash,
  InMemoryZeroTrustStore,
  PrismaZeroTrustStore,
  WORKDO_SSO_PROVIDER_KEYS,
  WORKDO_SSO_PROVIDERS,
  ZERO_TRUST_SSO_SETTING_GROUP,
  ZeroTrustSsoError,
  ZeroTrustSsoService,
} from "../zero-trust-sso.service";
import { publicApiRouter } from "../../modules/public-api/public-api.routes";
import { PublicApiService } from "../../modules/public-api/public-api.service";

// ─── Deterministic DNS & In-Process HTTP Helpers ─────────────────────────────

const deterministicDnsLookup: DnsLookupFn = async (hostname) => {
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

async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: Record<string, unknown>,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: any; text: string; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close();
        reject(new Error("Failed to bind ephemeral port"));
        return;
      }
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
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
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => {
            const text = Buffer.concat(chunks).toString("utf8");
            let json: any = null;
            try {
              json = text ? JSON.parse(text) : null;
            } catch {
              json = null;
            }
            server.close(() =>
              resolve({
                status: res.statusCode || 0,
                json,
                text,
                headers: res.headers,
              })
            );
          });
        }
      );
      req.on("error", (err) => server.close(() => reject(err)));
      if (payload !== undefined) {
        req.write(payload);
      }
      req.end();
    });
  });
}

function createTestApp(): express.Express {
  const app = express();
  app.use(express.json());
  app.use("/api/public-api", publicApiRouter);
  return app;
}

// ─── Unit Tests: ZeroTrustSsoService ─────────────────────────────────────────

describe("ZeroTrustSsoService — SSO Hub, PKCE, Vault & SSRF Guard", () => {
  let store: InMemoryZeroTrustStore;

  beforeEach(() => {
    store = new InMemoryZeroTrustStore();
    ZeroTrustSsoService.setStore(store);
    ZeroTrustSsoService.setSsrfOptions({ dnsLookup: deterministicDnsLookup });
    ZeroTrustSsoService.resetRateLimiters();
  });

  afterEach(() => {
    ZeroTrustSsoService.resetStore();
    ZeroTrustSsoService.resetSsrfOptions();
    ZeroTrustSsoService.resetRateLimiters();
  });

  it("exposes all 9 exact WorkDo OAuth/OIDC providers plus custom_oidc with PKCE support metadata", async () => {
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

    expect(WORKDO_SSO_PROVIDER_KEYS).toEqual(expectedKeys);
    expect(WORKDO_SSO_PROVIDERS).toHaveLength(10);

    for (const def of WORKDO_SSO_PROVIDERS) {
      expect(["oidc", "oauth2"]).toContain(def.protocol);
      expect(def.supportsPkce).toBe(true);
      expect(def.defaultScopes.length).toBeGreaterThan(0);
      expect(def.requiredFields).toContain("clientId");
      expect(def.requiredFields).toContain("clientSecret");
      if (def.providerKey !== "custom_oidc") {
        expect(def.authorizeEndpoint).toMatch(/^https:\/\//);
        expect(def.tokenEndpoint).toMatch(/^https:\/\//);
      }
    }

    const providers = await ZeroTrustSsoService.listSsoProviders("tenant-1");
    expect(providers.map((p) => p.providerKey)).toEqual(expectedKeys);
    expect(providers.every((p) => p.configured === false && p.enabled === false)).toBe(true);
  });

  it("encrypts OAuth secrets with AES-256-GCM bound to tenant+provider AAD, returns strictly masked reads, and preserves existing secrets on masked updates", async () => {
    const rawSecret = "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76";

    const saved = await ZeroTrustSsoService.saveSsoProviderConfig(
      "tenant-alpha",
      "google",
      {
        clientId: "google-client-id-alpha.apps.googleusercontent.com",
        clientSecret: rawSecret,
        allowedDomains: ["Alpha.Example.com", "@corp.alpha.example.com"],
        autoProvisionRole: "employee",
        enabled: true,
      },
      { actorId: "admin-1", actorEmail: "admin@alpha.example.com" }
    );

    expect(saved.configured).toBe(true);
    expect(saved.enabled).toBe(true);
    expect(saved.hasClientSecret).toBe(true);
    expect(saved.maskedClientSecret).toBe("****...9876");
    expect(saved.allowedDomains).toEqual(["alpha.example.com", "corp.alpha.example.com"]);
    expect(JSON.stringify(saved)).not.toContain(rawSecret);

    // Inspect raw stored vault envelope
    const rawRecord = await store.getSsoProvider("tenant-alpha", "google");
    expect(rawRecord).not.toBeNull();
    expect(rawRecord!.encryptedSecret).toBeTruthy();
    expect(CredentialVaultService.isEncryptedEnvelope(rawRecord!.encryptedSecret)).toBe(true);
    expect(JSON.stringify(rawRecord)).not.toContain(rawSecret);

    // Verify exact `${tenantId}:sso_provider:${providerKey}` AAD binding
    const decryptedOk = CredentialVaultService.decryptJson<{ clientSecret: string }>(
      "tenant-alpha",
      "sso_provider:google",
      rawRecord!.encryptedSecret!
    );
    expect(decryptedOk.clientSecret).toBe(rawSecret);

    // Cross-tenant AAD replay MUST fail
    expect(() =>
      CredentialVaultService.decryptJson(
        "tenant-beta",
        "sso_provider:google",
        rawRecord!.encryptedSecret!
      )
    ).toThrow(CredentialVaultError);

    // Cross-provider AAD replay MUST fail
    expect(() =>
      CredentialVaultService.decryptJson(
        "tenant-alpha",
        "sso_provider:github",
        rawRecord!.encryptedSecret!
      )
    ).toThrow(CredentialVaultError);

    // Updating provider with masked placeholder preserves existing secret
    const updated = await ZeroTrustSsoService.saveSsoProviderConfig(
      "tenant-alpha",
      "google",
      {
        clientId: "google-client-id-alpha.apps.googleusercontent.com",
        clientSecret: "****...9876",
        allowedDomains: ["alpha.example.com"],
        enabled: true,
      },
      "admin-1"
    );
    expect(updated.maskedClientSecret).toBe("****...9876");
    expect(await ZeroTrustSsoService.decryptSsoProviderSecret("tenant-alpha", "google")).toBe(
      rawSecret
    );

    // Updating provider with blank secret also preserves existing secret
    await ZeroTrustSsoService.saveSsoProviderConfig(
      "tenant-alpha",
      "google",
      {
        clientId: "google-client-id-alpha.apps.googleusercontent.com",
        clientSecret: "",
        enabled: false,
      },
      "admin-1"
    );
    expect(await ZeroTrustSsoService.decryptSsoProviderSecret("tenant-alpha", "google")).toBe(
      rawSecret
    );

    // Verify listSsoProviders never leaks raw secret and records audit event
    const list = await ZeroTrustSsoService.listSsoProviders("tenant-alpha");
    expect(JSON.stringify(list)).not.toContain(rawSecret);
    const events = await ZeroTrustSsoService.listAuditEvents("tenant-alpha");
    expect(events.filter((e) => e.action === "SSO_PROVIDER_UPDATED").length).toBe(3);
  });

  it("blocks SSRF attacks on custom_oidc issuerUrl/authorizeUrl/tokenUrl and redirectUri (IMDS, loopback, RFC-1918, DNS rebinding)", async () => {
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
      await expect(
        ZeroTrustSsoService.saveSsoProviderConfig(
          "tenant-alpha",
          "custom_oidc",
          {
            clientId: "oidc-client",
            clientSecret: "oidc-secret-value-1234",
            issuerUrl: badUrl,
            enabled: true,
          },
          "admin-1"
        )
      ).rejects.toMatchObject({ name: "SsrfGuardError", statusCode: 400 });
    }

    // Valid public HTTPS custom OIDC configuration succeeds
    const validCustom = await ZeroTrustSsoService.saveSsoProviderConfig(
      "tenant-alpha",
      "custom_oidc",
      {
        clientId: "enterprise-oidc-client",
        clientSecret: "enterprise-oidc-secret-7777",
        issuerUrl: "https://idp.enterprise.example.com",
        authorizeUrl: "https://idp.enterprise.example.com/oauth2/v1/authorize",
        tokenUrl: "https://idp.enterprise.example.com/oauth2/v1/token",
        enabled: true,
      },
      "admin-1"
    );
    expect(validCustom.configured).toBe(true);
    expect(validCustom.authorizeEndpoint).toBe(
      "https://idp.enterprise.example.com/oauth2/v1/authorize"
    );

    // Malicious redirectUri on PKCE request is also blocked with HTTP 400
    await expect(
      ZeroTrustSsoService.createPkceAuthorizationRequest("tenant-alpha", "custom_oidc", {
        redirectUri: "https://rebind-imds.evil.test/callback",
      })
    ).rejects.toBeInstanceOf(SsrfGuardError);
  });

  it("generates RFC-7636 PKCE S256 challenges across all 10 providers and enforces timing-safe anti-CSRF state verification", async () => {
    for (const providerKey of WORKDO_SSO_PROVIDER_KEYS) {
      await ZeroTrustSsoService.saveSsoProviderConfig(
        "tenant-pkce",
        providerKey,
        {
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
        },
        "admin-pkce"
      );

      const pkce = await ZeroTrustSsoService.createPkceAuthorizationRequest(
        "tenant-pkce",
        providerKey,
        {
          redirectUri: "https://hrms.example.com/api/auth/sso/callback",
          returnPath: "/dashboard",
        }
      );

      // Verify S256 mathematically
      const expectedChallenge = crypto
        .createHash("sha256")
        .update(pkce.codeVerifier, "ascii")
        .digest("base64url");

      expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);
      expect(pkce.codeChallengeMethod).toBe("S256");
      expect(pkce.codeChallenge).toBe(expectedChallenge);

      const parsedUrl = new URL(pkce.authorizationUrl);
      expect(parsedUrl.searchParams.get("code_challenge")).toBe(expectedChallenge);
      expect(parsedUrl.searchParams.get("code_challenge_method")).toBe("S256");
      expect(parsedUrl.searchParams.get("state")).toBe(pkce.state);
      expect(parsedUrl.searchParams.get("client_id")).toBe(`cid-${providerKey}`);
      expect(parsedUrl.searchParams.get("redirect_uri")).toBe(
        "https://hrms.example.com/api/auth/sso/callback"
      );

      // Verify signed anti-CSRF state round-trip
      const verified = ZeroTrustSsoService.verifySignedState(pkce.state, {
        expectedTenantId: "tenant-pkce",
        expectedProviderKey: providerKey,
      });
      expect(verified.tenantId).toBe("tenant-pkce");
      expect(verified.providerKey).toBe(providerKey);
      expect(verified.returnPath).toBe("/dashboard");
      expect(verified.nonce).toBe(pkce.nonce);
    }

    // Tampered / forged / expired state verification rejects with HTTP 401
    const sample = await ZeroTrustSsoService.createPkceAuthorizationRequest(
      "tenant-pkce",
      "google",
      {
        redirectUri: "https://hrms.example.com/api/auth/sso/callback",
        stateTtlSeconds: 60,
      }
    );

    const [payloadB64, sigB64] = sample.state.split(".");
    const flippedSig = `${sigB64.slice(0, -1)}${sigB64.endsWith("A") ? "B" : "A"}`;
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        v: 1,
        tenantId: "tenant-evil",
        providerKey: "google",
        nonce: "forged",
        returnPath: "/",
        iat: Date.now(),
        exp: Date.now() + 60_000,
      }),
      "utf8"
    ).toString("base64url");

    expect(() => ZeroTrustSsoService.verifySignedState(`${payloadB64}.${flippedSig}`)).toThrow(
      ZeroTrustSsoError
    );
    try {
      ZeroTrustSsoService.verifySignedState(`${payloadB64}.${flippedSig}`);
    } catch (err: any) {
      expect(err.statusCode).toBe(401);
      expect(err.code).toBe("INVALID_STATE");
    }

    try {
      ZeroTrustSsoService.verifySignedState(`${tamperedPayload}.${sigB64}`);
      expect.unreachable("Should reject forged state payload");
    } catch (err: any) {
      expect(err.statusCode).toBe(401);
      expect(err.code).toBe("INVALID_STATE");
    }

    try {
      ZeroTrustSsoService.verifySignedState(sample.state, {
        nowMs: Date.now() + 120_000,
      });
      expect.unreachable("Should reject expired state token");
    } catch (err: any) {
      expect(err.statusCode).toBe(401);
      expect(err.code).toBe("EXPIRED_STATE");
    }

    // Open redirect returnPath blocked
    await expect(
      ZeroTrustSsoService.createPkceAuthorizationRequest("tenant-pkce", "google", {
        redirectUri: "https://hrms.example.com/api/auth/sso/callback",
        returnPath: "//evil.example.com/phish",
      })
    ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_INPUT" });
  });
});

// ─── Unit Tests: Zero-Trust Policy Engine ────────────────────────────────────

describe("ZeroTrustSsoService — Zero-Trust Policy Engine (CIDR, 2FA, Auth Methods)", () => {
  let store: InMemoryZeroTrustStore;

  beforeEach(() => {
    store = new InMemoryZeroTrustStore();
    ZeroTrustSsoService.setStore(store);
  });

  afterEach(() => {
    ZeroTrustSsoService.resetStore();
  });

  it("matches IPv4 CIDR bitmasks accurately and rejects malformed IPs", () => {
    expect(ZeroTrustSsoService.isIpAllowed("198.51.100.1", [])).toBe(true);
    expect(ZeroTrustSsoService.isIpAllowed("203.0.113.42", ["203.0.113.0/24"])).toBe(true);
    expect(ZeroTrustSsoService.isIpAllowed("203.0.113.255", ["203.0.113.0/24"])).toBe(true);
    expect(ZeroTrustSsoService.isIpAllowed("203.0.114.1", ["203.0.113.0/24"])).toBe(false);
    expect(ZeroTrustSsoService.isIpAllowed("198.51.100.42", ["198.51.100.42"])).toBe(true);
    expect(ZeroTrustSsoService.isIpAllowed("198.51.100.43", ["198.51.100.42"])).toBe(false);
    expect(ZeroTrustSsoService.isIpAllowed("::ffff:203.0.113.10", ["203.0.113.0/24"])).toBe(true);
    expect(ZeroTrustSsoService.isIpAllowed("10.20.30.40", ["0.0.0.0/0"])).toBe(true);
    expect(ZeroTrustSsoService.isIpAllowed("not-an-ip", ["203.0.113.0/24"])).toBe(false);
    expect(ZeroTrustSsoService.isIpAllowed("999.0.0.1", ["203.0.113.0/24"])).toBe(false);
  });

  it("clamps sessionTimeoutMinutes, validates CIDRs, and returns deterministic access decisions", async () => {
    // Reject invalid CIDR
    await expect(
      ZeroTrustSsoService.saveSecurityPolicy(
        "tenant-sec",
        { ipAllowlistCidr: ["203.0.113.0/33"] },
        "admin-1"
      )
    ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_CIDR" });

    // Clamps sessionTimeoutMinutes (5 -> 15, 9999 -> 1440)
    const lowClamp = await ZeroTrustSsoService.saveSecurityPolicy(
      "tenant-sec",
      { sessionTimeoutMinutes: 5 },
      "admin-1"
    );
    expect(lowClamp.sessionTimeoutMinutes).toBe(15);

    const policy = await ZeroTrustSsoService.saveSecurityPolicy(
      "tenant-sec",
      {
        enforce2faForAdmins: true,
        enforce2faForAllUsers: false,
        allowedAuthMethods: ["sso", "passkey"],
        sessionTimeoutMinutes: 9999,
        ipAllowlistCidr: ["203.0.113.0/24", "198.51.100.42"],
        requireTurnstileOnPublicForms: true,
      },
      "admin-1"
    );
    expect(policy.sessionTimeoutMinutes).toBe(1440);
    expect(policy.requireTurnstileOnPublicForms).toBe(true);

    // 1. Outside CIDR -> DENY_IP_RESTRICTED
    const deniedIp = await ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
      clientIp: "192.0.2.99",
      roles: ["employee"],
      hasTotpEnabled: true,
      authMethod: "sso",
    });
    expect(deniedIp.decision).toBe("DENY_IP_RESTRICTED");

    // 2. Disallowed auth method -> DENY_AUTH_METHOD
    const deniedMethod = await ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
      clientIp: "203.0.113.15",
      roles: ["employee"],
      hasTotpEnabled: true,
      authMethod: "password",
    });
    expect(deniedMethod.decision).toBe("DENY_AUTH_METHOD");

    // 3. Admin lacking TOTP -> CHALLENGE_2FA
    const challengeAdmin = await ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
      clientIp: "203.0.113.15",
      roles: ["tenant_admin"],
      hasTotpEnabled: false,
      authMethod: "sso",
    });
    expect(challengeAdmin.decision).toBe("CHALLENGE_2FA");

    // 4. Non-admin employee without TOTP when only enforce2faForAdmins=true -> ALLOW
    const allowEmployee = await ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
      clientIp: "198.51.100.42",
      roles: ["employee"],
      hasTotpEnabled: false,
      authMethod: "sso",
    });
    expect(allowEmployee.decision).toBe("ALLOW");

    // 5. Compliant admin with TOTP enabled -> ALLOW
    const allowAdmin = await ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
      clientIp: "203.0.113.200",
      roles: ["tenant_admin"],
      hasTotpEnabled: true,
      authMethod: "passkey",
    });
    expect(allowAdmin.decision).toBe("ALLOW");

    // 6. enforce2faForAllUsers=true -> regular employee without TOTP gets CHALLENGE_2FA
    await ZeroTrustSsoService.saveSecurityPolicy(
      "tenant-sec",
      { enforce2faForAllUsers: true },
      "admin-1"
    );
    const challengeAll = await ZeroTrustSsoService.evaluateAccessPolicy("tenant-sec", {
      clientIp: "198.51.100.42",
      roles: ["employee"],
      hasTotpEnabled: false,
      authMethod: "sso",
    });
    expect(challengeAll.decision).toBe("CHALLENGE_2FA");
  });
});

// ─── Unit Tests: Tamper-Evident Audit Chain, Rate Limiter & Isolation ────────

describe("ZeroTrustSsoService — Hash-Chained Audit Stream, Rate Limiter & Cross-Tenant Isolation", () => {
  let store: InMemoryZeroTrustStore;

  beforeEach(() => {
    store = new InMemoryZeroTrustStore();
    ZeroTrustSsoService.setStore(store);
    ZeroTrustSsoService.resetRateLimiters();
  });

  afterEach(() => {
    ZeroTrustSsoService.resetStore();
    ZeroTrustSsoService.resetRateLimiters();
  });

  it("links every audit record via SHA-256 chain and detects 1-character metadata tampering or middle record deletion", async () => {
    const e1 = await ZeroTrustSsoService.appendAuditEvent("tenant-audit", {
      action: "SSO_PROVIDER_UPDATED",
      actorId: "u1",
      resourceType: "SsoProvider",
      resourceId: "google",
      metadata: { enabled: true, provider: "google" },
    });
    const e2 = await ZeroTrustSsoService.appendAuditEvent("tenant-audit", {
      action: "SECURITY_POLICY_UPDATED",
      actorId: "u1",
      resourceType: "SecurityPolicy",
      resourceId: "tenant-audit",
      metadata: { enforce2faForAdmins: true, note: "strict-mode" },
    });
    const e3 = await ZeroTrustSsoService.appendAuditEvent("tenant-audit", {
      action: "API_KEY_ROTATED",
      actorId: "u2",
      resourceType: "ApiKey",
      resourceId: "key-2",
      metadata: { previousKeyId: "key-1", newKeyId: "key-2" },
    });

    expect(e1.seq).toBe(1);
    expect(e1.prevHash).toBe(AUDIT_CHAIN_GENESIS_HASH);
    expect(e2.seq).toBe(2);
    expect(e2.prevHash).toBe(e1.eventHash);
    expect(e3.seq).toBe(3);
    expect(e3.prevHash).toBe(e2.eventHash);
    expect(e2.eventHash).toBe(
      computeAuditEventHash({
        prevHash: e2.prevHash,
        seq: e2.seq,
        tenantId: e2.tenantId,
        action: e2.action,
        timestamp: e2.timestamp,
        metadata: e2.metadata,
      })
    );

    const intact = await ZeroTrustSsoService.verifyAuditChain("tenant-audit");
    expect(intact.valid).toBe(true);
    expect(intact.totalEvents).toBe(3);
    expect(intact.brokenAtSeq).toBeNull();
    expect(intact.headHash).toBe(e3.eventHash);

    // Tamper 1 character in metadata of seq 2
    store.tamperAuditEvents("tenant-audit", (events) => {
      events[1].metadata.note = "strict-modX";
      return events;
    });

    const tamperedMeta = await ZeroTrustSsoService.verifyAuditChain("tenant-audit");
    expect(tamperedMeta.valid).toBe(false);
    expect(tamperedMeta.brokenAtSeq).toBe(2);
    expect(tamperedMeta.brokenReason).toContain("EVENT_HASH_MISMATCH");

    // Restore original chain, then delete middle record (seq 2)
    store.tamperAuditEvents("tenant-audit", () => [e1, e3]);
    const deletedMiddle = await ZeroTrustSsoService.verifyAuditChain("tenant-audit");
    expect(deletedMiddle.valid).toBe(false);
    expect(deletedMiddle.brokenAtSeq).toBe(2);
    expect(deletedMiddle.brokenReason).toContain("SEQUENCE_GAP");

    // Even if attacker renumbers seq 3 -> seq 2, prevHash chain check still catches it
    store.tamperAuditEvents("tenant-audit", () => [e1, { ...e3, seq: 2 }]);
    const renumberedDelete = await ZeroTrustSsoService.verifyAuditChain("tenant-audit");
    expect(renumberedDelete.valid).toBe(false);
    expect(renumberedDelete.brokenAtSeq).toBe(2);
    expect(renumberedDelete.brokenReason).toContain("PREV_HASH_MISMATCH");
  });

  it("enforces sliding-window API key rate limit throwing HTTP 429 when over quota and resets after window slides", () => {
    const baseTime = 1_700_000_000_000;

    const r1 = ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, { nowMs: baseTime });
    expect(r1).toMatchObject({ allowed: true, remaining: 2, retryAfterSeconds: 0 });

    const r2 = ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, { nowMs: baseTime + 5_000 });
    expect(r2).toMatchObject({ allowed: true, remaining: 1 });

    const r3 = ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, {
      nowMs: baseTime + 10_000,
    });
    expect(r3).toMatchObject({ allowed: true, remaining: 0 });

    // 4th request inside 60s window throws HTTP 429
    try {
      ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, { nowMs: baseTime + 15_000 });
      expect.unreachable("Should throw HTTP 429 when over rate limit");
    } catch (err: any) {
      expect(err).toBeInstanceOf(ZeroTrustSsoError);
      expect(err.statusCode).toBe(429);
      expect(err.code).toBe("RATE_LIMIT_EXCEEDED");
      expect(err.retryAfterSeconds).toBe(45);
    }

    // Independent key is unaffected
    const otherKey = ZeroTrustSsoService.checkApiKeyRateLimit("key-beta", 3, {
      nowMs: baseTime + 15_000,
    });
    expect(otherKey.allowed).toBe(true);

    // After sliding window passes oldest timestamp (baseTime + 60_000), request succeeds
    const afterWindow = ZeroTrustSsoService.checkApiKeyRateLimit("key-alpha", 3, {
      nowMs: baseTime + 60_001,
    });
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.remaining).toBe(0);
  });

  it("maintains strict cross-tenant isolation across SSO providers, policies, and audit chains", async () => {
    await ZeroTrustSsoService.saveSsoProviderConfig(
      "tenant-a",
      "github",
      {
        clientId: "gh-client-a",
        clientSecret: "gh-secret-tenant-a-1111",
        enabled: true,
      },
      "admin-a"
    );
    await ZeroTrustSsoService.saveSecurityPolicy(
      "tenant-a",
      { enforce2faForAllUsers: true, ipAllowlistCidr: ["203.0.113.0/24"] },
      "admin-a"
    );

    const tenantBProviders = await ZeroTrustSsoService.listSsoProviders("tenant-b");
    const tenantBGithub = tenantBProviders.find((p) => p.providerKey === "github")!;
    expect(tenantBGithub.configured).toBe(false);
    expect(tenantBGithub.clientId).toBeNull();

    const tenantBPolicy = await ZeroTrustSsoService.getSecurityPolicy("tenant-b");
    expect(tenantBPolicy.enforce2faForAllUsers).toBe(false);
    expect(tenantBPolicy.ipAllowlistCidr).toEqual([]);

    const tenantBAudit = await ZeroTrustSsoService.listAuditEvents("tenant-b");
    expect(tenantBAudit).toHaveLength(0);
  });

  it("persists tenant records cleanly through PrismaZeroTrustStore (scope TENANT, group zero_trust_sso)", async () => {
    mockState.settings.clear();
    ZeroTrustSsoService.setStore(new PrismaZeroTrustStore());
    ZeroTrustSsoService.setSsrfOptions({ dnsLookup: deterministicDnsLookup });

    const rawSecret = "slack-secret-prisma-persistence-4321";
    const saved = await ZeroTrustSsoService.saveSsoProviderConfig(
      "tenant-prisma",
      "slack",
      {
        clientId: "slack-cid-1",
        clientSecret: rawSecret,
        enabled: true,
      },
      "admin-prisma"
    );
    expect(saved.maskedClientSecret).toBe("****...4321");

    // Verify Prisma Setting row metadata & zero plaintext leakage
    const settingRow = mockState.settings.get(
      settingMapKey("TENANT", "tenant-prisma", "sso:slack")
    );
    expect(settingRow).toBeDefined();
    expect(settingRow.group).toBe(ZERO_TRUST_SSO_SETTING_GROUP);
    expect(settingRow.isSecret).toBe(true);
    expect(JSON.stringify(settingRow.valueJson)).not.toContain(rawSecret);

    const chain = await ZeroTrustSsoService.verifyAuditChain("tenant-prisma");
    expect(chain.valid).toBe(true);
    expect(chain.totalEvents).toBe(1);
  });
});

// ─── Express HTTP Integration Tests: publicApiRouter ─────────────────────────

describe("publicApiRouter — Express HTTP Integration Tests", () => {
  beforeEach(() => {
    mockState.settings.clear();
    mockState.seq = 1;
    PublicApiService.resetRateLimiter();
    ZeroTrustSsoService.setStore(new PrismaZeroTrustStore());
    ZeroTrustSsoService.setSsrfOptions({ dnsLookup: deterministicDnsLookup });
    ZeroTrustSsoService.resetRateLimiters();
  });

  afterEach(() => {
    ZeroTrustSsoService.resetStore();
    ZeroTrustSsoService.resetSsrfOptions();
    ZeroTrustSsoService.resetRateLimiters();
  });

  it("serves public OpenAPI routes including /specs/openapi.json (200) and blocks unauthenticated access to all management routes (401)", async () => {
    const app = createTestApp();

    // Public specs work without authentication (fixes CMS 404 on /specs/openapi.json)
    const specsRes = await invokeApp(app, "GET", "/api/public-api/specs/openapi.json");
    expect(specsRes.status).toBe(200);
    expect(specsRes.json.openapi).toBe("3.0.3");
    expect(specsRes.json.paths["/employees"]).toBeDefined();

    const openApiRes = await invokeApp(app, "GET", "/api/public-api/openapi.json");
    expect(openApiRes.status).toBe(200);
    expect(openApiRes.json.openapi).toBe("3.0.3");

    const docsRes = await invokeApp(app, "GET", "/api/public-api/docs");
    expect(docsRes.status).toBe(200);
    expect(docsRes.json.openapi).toBe("3.0.3");

    // Unauthenticated calls to management endpoints return 401
    const protectedEndpoints: Array<[string, string]> = [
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
      expect(res.status, `${method} ${path} should require auth`).toBe(401);
    }
  });

  it("handles SSO Hub CRUD (masked reads + SSRF 400), PKCE preview, Zero-Trust policy evaluation, and audit-stream verification over HTTP", async () => {
    const app = createTestApp();
    const authHeaders = { authorization: "Bearer test-jwt-tenant-a" };

    // 1. GET /sso/providers returns all 10 WorkDo + custom_oidc providers
    const listRes = await invokeApp(app, "GET", "/api/public-api/sso/providers", undefined, authHeaders);
    expect(listRes.status).toBe(200);
    expect(listRes.json.total).toBe(10);
    expect(listRes.json.providers.map((p: any) => p.providerKey)).toEqual([
      ...WORKDO_SSO_PROVIDER_KEYS,
    ]);

    // 2. PUT /sso/providers/custom_oidc with SSRF URL returns 400
    const ssrfRes = await invokeApp(
      app,
      "PUT",
      "/api/public-api/sso/providers/custom_oidc",
      {
        clientId: "evil-oidc",
        clientSecret: "evil-secret-1234",
        issuerUrl: "http://169.254.169.254/latest/meta-data",
        enabled: true,
      },
      authHeaders
    );
    expect(ssrfRes.status).toBe(400);
    expect(ssrfRes.json.code).toBeTruthy();

    // 3. PUT /sso/providers/google saves encrypted secret and masks read response
    const rawSecret = "google-http-client-secret-9988";
    const saveRes = await invokeApp(
      app,
      "PUT",
      "/api/public-api/sso/providers/google",
      {
        clientId: "google-http-cid",
        clientSecret: rawSecret,
        allowedDomains: ["alpha.example.com"],
        autoProvisionRole: "hr_admin",
        enabled: true,
      },
      authHeaders
    );
    expect(saveRes.status).toBe(200);
    expect(saveRes.json.provider.configured).toBe(true);
    expect(saveRes.json.provider.maskedClientSecret).toBe("****...9988");
    expect(saveRes.text).not.toContain(rawSecret);

    // 4. POST /sso/providers/google/pkce-preview returns verifiable PKCE S256 & signed state
    const pkceRes = await invokeApp(
      app,
      "POST",
      "/api/public-api/sso/providers/google/pkce-preview",
      {
        redirectUri: "https://hrms.example.com/auth/callback/google",
        returnPath: "/settings/security",
      },
      authHeaders
    );
    expect(pkceRes.status).toBe(200);
    expect(pkceRes.json.codeChallengeMethod).toBe("S256");
    expect(pkceRes.json.authorizationUrl).toContain("code_challenge_method=S256");
    const verifiedState = ZeroTrustSsoService.verifySignedState(pkceRes.json.state, {
      expectedTenantId: "tenant-alpha",
      expectedProviderKey: "google",
    });
    expect(verifiedState.returnPath).toBe("/settings/security");

    // 5. PUT & GET /security-policy + POST /security-policy/evaluate
    const savePolicyRes = await invokeApp(
      app,
      "PUT",
      "/api/public-api/security-policy",
      {
        enforce2faForAdmins: true,
        allowedAuthMethods: ["sso", "passkey"],
        sessionTimeoutMinutes: 120,
        ipAllowlistCidr: ["203.0.113.0/24"],
        requireTurnstileOnPublicForms: true,
      },
      authHeaders
    );
    expect(savePolicyRes.status).toBe(200);
    expect(savePolicyRes.json.policy.ipAllowlistCidr).toEqual(["203.0.113.0/24"]);

    const getPolicyRes = await invokeApp(
      app,
      "GET",
      "/api/public-api/security-policy",
      undefined,
      authHeaders
    );
    expect(getPolicyRes.status).toBe(200);
    expect(getPolicyRes.json.policy.enforce2faForAdmins).toBe(true);

    const evalDenyIp = await invokeApp(
      app,
      "POST",
      "/api/public-api/security-policy/evaluate",
      {
        clientIp: "198.51.100.5",
        roles: ["tenant_admin"],
        hasTotpEnabled: true,
        authMethod: "sso",
      },
      authHeaders
    );
    expect(evalDenyIp.status).toBe(200);
    expect(evalDenyIp.json.decision).toBe("DENY_IP_RESTRICTED");

    const evalChallenge2fa = await invokeApp(
      app,
      "POST",
      "/api/public-api/security-policy/evaluate",
      {
        clientIp: "203.0.113.55",
        roles: ["tenant_admin"],
        hasTotpEnabled: false,
        authMethod: "sso",
      },
      authHeaders
    );
    expect(evalChallenge2fa.status).toBe(200);
    expect(evalChallenge2fa.json.decision).toBe("CHALLENGE_2FA");

    const evalAllow = await invokeApp(
      app,
      "POST",
      "/api/public-api/security-policy/evaluate",
      {
        clientIp: "203.0.113.55",
        roles: ["tenant_admin"],
        hasTotpEnabled: true,
        authMethod: "sso",
      },
      authHeaders
    );
    expect(evalAllow.status).toBe(200);
    expect(evalAllow.json.decision).toBe("ALLOW");

    // 6. GET /audit-stream & POST /audit-stream/verify
    const auditRes = await invokeApp(app, "GET", "/api/public-api/audit-stream", undefined, authHeaders);
    expect(auditRes.status).toBe(200);
    expect(auditRes.json.total).toBe(2);
    expect(auditRes.json.integrity.valid).toBe(true);

    const verifyRes = await invokeApp(
      app,
      "POST",
      "/api/public-api/audit-stream/verify",
      {},
      authHeaders
    );
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.json.valid).toBe(true);
    expect(verifyRes.json.totalEvents).toBe(2);

    // Tamper persisted audit stream row in Prisma Setting mock and verify detection via HTTP
    const auditSetting = mockState.settings.get(
      settingMapKey("TENANT", "tenant-alpha", "audit:stream")
    );
    auditSetting.valueJson.events[0].metadata.providerKey = "tampered";

    const tamperedVerifyRes = await invokeApp(
      app,
      "POST",
      "/api/public-api/audit-stream/verify",
      {},
      authHeaders
    );
    expect(tamperedVerifyRes.status).toBe(200);
    expect(tamperedVerifyRes.json.valid).toBe(false);
    expect(tamperedVerifyRes.json.brokenAtSeq).toBe(1);
  });

  it("preserves legacy /keys* and /verify routes and supports /keys/:id/rotate with hash-chained audit logging", async () => {
    const app = createTestApp();
    const authHeaders = { authorization: "Bearer test-jwt-tenant-a" };

    // 1. Legacy POST /keys
    const createRes = await invokeApp(
      app,
      "POST",
      "/api/public-api/keys",
      {
        name: "ERP Sync Key",
        scopes: ["employees:read", "invoices:read"],
        rateLimit: 120,
      },
      authHeaders
    );
    expect(createRes.status).toBe(201);
    expect(createRes.json.rawKey).toMatch(/^mhr_live_/);
    expect(createRes.json.key.name).toBe("ERP Sync Key");
    expect(createRes.json.key.rateLimit).toBe(120);
    const originalId = createRes.json.key.id;
    const originalRawKey = createRes.json.rawKey;

    // 2. Legacy POST /verify
    const verifyOriginal = await invokeApp(app, "POST", "/api/public-api/verify", {
      rawKey: originalRawKey,
      requiredScope: "employees:read",
    });
    expect(verifyOriginal.status).toBe(200);
    expect(verifyOriginal.json.valid).toBe(true);
    expect(verifyOriginal.json.tenantId).toBe("tenant-alpha");

    // 3. Legacy GET /keys
    const listBefore = await invokeApp(app, "GET", "/api/public-api/keys", undefined, authHeaders);
    expect(listBefore.status).toBe(200);
    expect(listBefore.json.keys).toHaveLength(1);
    expect(listBefore.json.keys[0].id).toBe(originalId);

    // 4. New POST /keys/:id/rotate
    const rotateRes = await invokeApp(
      app,
      "POST",
      `/api/public-api/keys/${originalId}/rotate`,
      {},
      authHeaders
    );
    expect(rotateRes.status).toBe(201);
    expect(rotateRes.json.rawKey).toMatch(/^mhr_live_/);
    expect(rotateRes.json.rawKey).not.toBe(originalRawKey);
    expect(rotateRes.json.rotatedFromKeyId).toBe(originalId);
    expect(rotateRes.json.revokedKey.status).toBe("revoked");
    expect(rotateRes.json.key.name).toBe("ERP Sync Key");
    expect(rotateRes.json.key.scopes).toEqual(["employees:read", "invoices:read"]);
    expect(rotateRes.json.key.rateLimit).toBe(120);
    const rotatedId = rotateRes.json.key.id;
    const rotatedRawKey = rotateRes.json.rawKey;

    // Old key is now rejected as REVOKED_KEY; new key verifies valid
    const verifyOld = await invokeApp(app, "POST", "/api/public-api/verify", {
      rawKey: originalRawKey,
    });
    expect(verifyOld.status).toBe(200);
    expect(verifyOld.json.valid).toBe(false);
    expect(verifyOld.json.error).toBe("REVOKED_KEY");

    const verifyNew = await invokeApp(app, "POST", "/api/public-api/verify", {
      rawKey: rotatedRawKey,
      requiredScope: "invoices:read",
    });
    expect(verifyNew.status).toBe(200);
    expect(verifyNew.json.valid).toBe(true);

    // Audit stream recorded API_KEY_ROTATED without exposing rawKey
    const auditRes = await invokeApp(app, "GET", "/api/public-api/audit-stream", undefined, authHeaders);
    expect(auditRes.status).toBe(200);
    expect(auditRes.json.events).toHaveLength(1);
    expect(auditRes.json.events[0].action).toBe("API_KEY_ROTATED");
    expect(auditRes.json.events[0].metadata.previousKeyId).toBe(originalId);
    expect(auditRes.json.events[0].metadata.newKeyId).toBe(rotatedId);
    expect(auditRes.text).not.toContain(rotatedRawKey);
    expect(auditRes.json.integrity.valid).toBe(true);

    // 5. Legacy POST /keys/:id/revoke & DELETE /keys/:id still work identically
    const revokeRes = await invokeApp(
      app,
      "POST",
      `/api/public-api/keys/${rotatedId}/revoke`,
      {},
      authHeaders
    );
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.json.key.status).toBe("revoked");

    const deleteRes = await invokeApp(
      app,
      "DELETE",
      `/api/public-api/keys/${rotatedId}`,
      undefined,
      authHeaders
    );
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.json.success).toBe(true);
  });
});
