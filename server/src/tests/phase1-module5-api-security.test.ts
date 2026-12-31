import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import fs from "fs";
import path from "path";
import pino from "pino";
import { Writable } from "stream";

const REPO_ROOT = path.resolve(__dirname, "../../..");

const {
  mockSessions,
  mockUploadSessions,
  mockAssetRequests,
  mockDocumentRequests,
  mockFileActivities,
  mockSalesReturns,
  mockStorageProvider,
  mockPrisma,
  mockVerifyPublicLink,
} = vi.hoisted(() => {
  const sessions = new Map<string, any>();
  const uploadSessions = new Map<string, any>();
  const assetRequests: any[] = [];
  const documentRequests: any[] = [];
  const fileActivities: any[] = [];
  const salesReturns: any[] = [];

  const storageProvider: any = {
    providerName: "local",
    initiateUpload: vi.fn(async ({ tenantId, fileId, versionNo }: any) => ({
      uploadUrl: `/api/v1/files/uploads/${fileId}/binary?token=tok&exp=9999999999999&key=tenant/${tenantId}/${fileId}/v${versionNo}`,
      storageKey: `tenant/${tenantId}/${fileId}/v${versionNo}`,
      headers: { "Content-Type": "application/pdf" },
      expiresAt: new Date(Date.now() + 3600_000),
      provider: "local",
      token: "tok",
    })),
    verifyUpload: vi.fn(async () => ({ exists: true, sizeBytes: 128, checksum: "abc" })),
    getObjectBuffer: vi.fn(async () => null),
    deleteObject: vi.fn(async () => true),
    getSignedDownloadUrl: vi.fn(async () => "https://cdn.example.com/signed-download"),
    getSignedPreviewUrl: vi.fn(async () => "https://cdn.example.com/signed-preview"),
  };

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $queryRaw: vi.fn(async () => []),
    $executeRaw: vi.fn(async () => 0),
    deviceSession: {
      findUnique: vi.fn(async ({ where }: any) => sessions.get(where?.id) || null),
    },
    fileUploadSession: {
      findUnique: vi.fn(async ({ where }: any) => uploadSessions.get(where?.id) || null),
      create: vi.fn(async ({ data }: any) => {
        uploadSessions.set(data.id, data);
        return data;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = uploadSessions.get(where.id) || {};
        const next = { ...cur, ...data };
        uploadSessions.set(where.id, next);
        return next;
      }),
    },
    mediaFile: {
      findUnique: vi.fn(async () => ({
        id: "file-1",
        tenantId: "t1",
        fileName: "handbook.pdf",
        filePath: "tenant/t1/file-1/v1",
        storageDisk: "LOCAL",
        versions: [{ storageKey: "tenant/t1/file-1/v1", versionNo: 1 }],
      })),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => data),
      update: vi.fn(async ({ data }: any) => data),
    },
    fileVersion: {
      create: vi.fn(async ({ data }: any) => ({ id: "ver-1", ...data })),
    },
    fileActivity: {
      findMany: vi.fn(async (args: any) => {
        fileActivities.push(args);
        return [];
      }),
      create: vi.fn(async ({ data }: any) => data),
    },
    assetRequest: {
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `ar-${assetRequests.length + 1}`, ...data };
        assetRequests.push(created);
        return created;
      }),
    },
    documentRequest: {
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `dr-${documentRequests.length + 1}`, ...data };
        documentRequests.push(created);
        return created;
      }),
    },
    salesReturn: {
      findMany: vi.fn(async (args: any) => {
        salesReturns.push(args);
        return [];
      }),
      count: vi.fn(async () => 0),
    },
    setting: {
      findFirst: vi.fn(async () => null),
      upsert: vi.fn(async () => ({})),
    },
  };

  return {
    mockSessions: sessions,
    mockUploadSessions: uploadSessions,
    mockAssetRequests: assetRequests,
    mockDocumentRequests: documentRequests,
    mockFileActivities: fileActivities,
    mockSalesReturns: salesReturns,
    mockStorageProvider: storageProvider,
    mockPrisma: dbOps,
    mockVerifyPublicLink: vi.fn(),
  };
});

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
  getTenantDb: () => mockPrisma,
}));

vi.mock("../services/storage/storage-provider.factory", () => ({
  StorageProviderFactory: {
    getProviderForTenant: vi.fn(async () => mockStorageProvider),
    getLocalProvider: vi.fn(() => mockStorageProvider),
  },
}));

vi.mock("../services/files/file-acl.service", () => ({
  FileAclService: {
    verifyPublicLink: (...args: any[]) => mockVerifyPublicLink(...args),
  },
}));

vi.mock("../middleware/auth", async () => {
  const actual = await vi.importActual<any>("../middleware/auth");
  return {
    ...actual,
    requireAuth: (req: any, res: any, next: any) => {
      if (req.headers["x-test-user"]) {
        req.user = JSON.parse(String(req.headers["x-test-user"]));
        return next();
      }
      return res.status(401).json({ error: "Unauthorized" });
    },
    requireSuperAdmin: (req: any, res: any, next: any) => {
      if (req.user?.roles?.includes("super_admin")) return next();
      return res.status(403).json({ error: "Forbidden" });
    },
    requirePermission: () => (_req: any, _res: any, next: any) => next(),
  };
});

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../services/partner-portal-auth.service", () => ({
  resolvePartnerScope: vi.fn(async () => ({ isPartner: false })),
}));

import { generateToken } from "../lib/jwt";
import { clearRevokedTokensForTest, revokeTokenInSecurityCache } from "../lib/security-cache";
import { enforceIdempotency } from "../middleware/idempotency.middleware";
import { IdempotencyService } from "../services/idempotency.service";
import {
  isSameHostOrigin,
  isTrustedForwardedHost,
  resolveTrustedRequestHost,
} from "../lib/cors-origin";
import {
  AUTH_ACCESS_COOKIE,
  csrfCookieProtectionMiddleware,
  isCsrfExemptInboundPath,
} from "../lib/auth-cookies";
import { setCachedCustomDomain, invalidateCustomDomainCache } from "../lib/workspace-host";
import {
  securityHeadersMiddleware,
  prototypePollutionSanitizerMiddleware,
} from "../middleware/security-hardening.middleware";
import { REDACT_PATHS } from "../lib/logger";
import { sanitizeApiErrorPayload } from "../lib/sanitize-error";
import { MediaService } from "../services/media/media.service";
import { commonFlowsAuthRouter } from "../routes/common-flows.routes";
import { mediaRouter } from "../routes/media.routes";
import { filesRouter } from "../routes/files.routes";
import { publicFilesRouter } from "../routes/public-files.routes";
import { returnsRouter } from "../routes/returns.routes";
import {
  UploadSessionService,
  MAX_PRESIGNED_UPLOAD_BYTES,
} from "../services/files/upload-session.service";
import { StorageAdminService } from "../services/files/storage-admin.service";
import { AssetService } from "../services/asset.service";
import { documentService } from "../services/document.service";

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_PDF = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n");

describe("Phase 1 — Module 5: API Security & Common Backend Foundation", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockSessions.clear();
    mockUploadSessions.clear();
    mockAssetRequests.length = 0;
    mockDocumentRequests.length = 0;
    mockFileActivities.length = 0;
    mockSalesReturns.length = 0;
    clearRevokedTokensForTest();
    invalidateCustomDomainCache();
    process.env.JWT_SECRET = "module5-test-jwt-secret-key-at-least-32-chars!!";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  describe("1. P1-API-001 — Pre-Auth enforceIdempotency Isolation & Fail-Closed Identity", () => {
    function buildIdempotentApp() {
      const store = new Map<string, { status: string; payloadHash: string; statusCode?: number; body?: any }>();
      const checkSpy = vi
        .spyOn(IdempotencyService, "checkAndLock")
        .mockImplementation(async (scopeOrTenant: any, payloadOrKey: any) => {
          const scope = scopeOrTenant as { tenantId: string; userId: string; route: string; key: string };
          if (
            !scope.tenantId ||
            scope.tenantId === "default" ||
            !scope.userId ||
            scope.userId === "anonymous"
          ) {
            throw new Error("Unsafe fallback scope");
          }
          const k = `${scope.tenantId}:${scope.userId}:${scope.route}:${scope.key}`;
          const hash = IdempotencyService.computePayloadHash(payloadOrKey);
          const existing = store.get(k);
          if (!existing) {
            store.set(k, { status: "PROCESSING", payloadHash: hash });
            return { action: "EXECUTE" };
          }
          if (existing.payloadHash !== hash) {
            return { action: "CONFLICT_PAYLOAD_MISMATCH", errorCode: "IDEMPOTENCY_KEY_PAYLOAD_MISMATCH", errorMessage: "Mismatch" };
          }
          if (existing.status === "COMPLETED") {
            return {
              action: "REPLAY",
              cachedResponse: {
                statusCode: existing.statusCode || 201,
                responseBody: existing.body,
                headers: { "X-Idempotent-Replay": "true" },
              },
            };
          }
          return { action: "CONFLICT_IN_PROGRESS", retryAfterSeconds: 2, errorCode: "CONCURRENT_REQUEST_IN_PROGRESS", errorMessage: "Busy" };
        });

      vi.spyOn(IdempotencyService, "commit").mockImplementation(async (scopeOrTenant: any, _payload: any, statusCode: any, body: any) => {
        const scope = scopeOrTenant as { tenantId: string; userId: string; route: string; key: string };
        const k = `${scope.tenantId}:${scope.userId}:${scope.route}:${scope.key}`;
        const existing = store.get(k);
        if (existing) {
          existing.status = "COMPLETED";
          existing.statusCode = statusCode;
          existing.body = body;
        }
      });

      let handlerRuns = 0;
      const app = express();
      app.use(cookieParser());
      app.use(express.json());
      // Mounted PRE-AUTH just like server/src/index.ts
      app.use("/api/payroll", enforceIdempotency as any);
      // Downstream route-level auth guard
      app.post("/api/payroll/run", (req: any, res) => {
        if (!req.headers.authorization?.startsWith("Bearer ")) {
          return res.status(401).json({ error: "Unauthorized" });
        }
        const rawTok = req.headers.authorization.slice(7);
        if (rawTok === "invalid.jwt.token" || rawTok === "revoked-token") {
          return res.status(401).json({ error: "Unauthorized" });
        }
        handlerRuns += 1;
        return res.status(201).json({
          runId: `run-${handlerRuns}`,
          tenantHeader: req.headers["x-expected-tenant"],
        });
      });
      app.get("/api/payroll/run", (_req, res) => {
        handlerRuns += 1;
        return res.status(200).json({ reads: handlerRuns });
      });

      return { app, checkSpy, getRuns: () => handlerRuns };
    }

    it("rejects unauthenticated & revoked-session POSTs without reading/replaying cached responses or creating locks", async () => {
      const { app, checkSpy, getRuns } = buildIdempotentApp();

      mockSessions.set("sess-t1", {
        id: "sess-t1",
        userId: "u-t1",
        tenantId: "tenant-a",
        revoked: false,
        expiresAt: new Date(Date.now() + 60_000),
      });
      const tokenA = generateToken({
        userId: "u-t1",
        email: "a@acme.test",
        roles: ["hr_admin"],
        tenantId: "tenant-a",
        sessionId: "sess-t1",
      });

      // 1. Authenticated Tenant A executes and caches response
      const resA = await request(app)
        .post("/api/payroll/run")
        .set("Authorization", `Bearer ${tokenA}`)
        .set("Idempotency-Key", "shared-key-001")
        .set("x-expected-tenant", "tenant-a")
        .send({ month: 12 });
      expect(resA.status).toBe(201);
      expect(resA.body.tenantHeader).toBe("tenant-a");
      expect(getRuns()).toBe(1);
      expect(checkSpy).toHaveBeenCalledTimes(1);

      // 2. Unauthenticated attacker sending same Idempotency-Key MUST get 401 and NEVER touch IdempotencyService
      const unauthRes = await request(app)
        .post("/api/payroll/run")
        .set("Idempotency-Key", "shared-key-001")
        .send({ month: 12 });
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.headers["x-idempotent-replay"]).toBeUndefined();
      expect(checkSpy).toHaveBeenCalledTimes(1);

      // 3. Invalid JWT MUST get 401 and NEVER touch IdempotencyService
      const forgedRes = await request(app)
        .post("/api/payroll/run")
        .set("Authorization", "Bearer invalid.jwt.token")
        .set("Idempotency-Key", "shared-key-001")
        .send({ month: 12 });
      expect(forgedRes.status).toBe(401);
      expect(checkSpy).toHaveBeenCalledTimes(1);

      // 4. Revoked session MUST NOT replay cached response
      await revokeTokenInSecurityCache("sess-t1", 3600, "tenant-a");
      const revokedAttempt = await request(app)
        .post("/api/payroll/run")
        .set("Authorization", `Bearer ${tokenA}`)
        .set("Idempotency-Key", "shared-key-001")
        .send({ month: 12 });
      // enforceIdempotency skipped checkAndLock cleanly (did not replay!)
      expect(revokedAttempt.headers["x-idempotent-replay"]).toBeUndefined();
      expect(checkSpy).toHaveBeenCalledTimes(1);
    });

    it("isolates Tenant A and Tenant B using identical Idempotency-Keys and skips GET requests", async () => {
      const { app, checkSpy, getRuns } = buildIdempotentApp();

      mockSessions.set("sess-a", {
        id: "sess-a",
        userId: "user-a",
        tenantId: "tenant-a",
        revoked: false,
        expiresAt: new Date(Date.now() + 60_000),
      });
      mockSessions.set("sess-b", {
        id: "sess-b",
        userId: "user-b",
        tenantId: "tenant-b",
        revoked: false,
        expiresAt: new Date(Date.now() + 60_000),
      });

      const tokA = generateToken({ userId: "user-a", email: "a@a.test", roles: ["hr_admin"], tenantId: "tenant-a", sessionId: "sess-a" });
      const tokB = generateToken({ userId: "user-b", email: "b@b.test", roles: ["hr_admin"], tenantId: "tenant-b", sessionId: "sess-b" });

      const firstA = await request(app)
        .post("/api/payroll/run")
        .set("Authorization", `Bearer ${tokA}`)
        .set("Idempotency-Key", "same-key-999")
        .set("x-expected-tenant", "tenant-a")
        .send({ cycle: "2026-12" });
      expect(firstA.status).toBe(201);
      expect(firstA.body.tenantHeader).toBe("tenant-a");

      // Tenant B with same key executes independently — zero cross-tenant replay!
      const firstB = await request(app)
        .post("/api/payroll/run")
        .set("Authorization", `Bearer ${tokB}`)
        .set("Idempotency-Key", "same-key-999")
        .set("x-expected-tenant", "tenant-b")
        .send({ cycle: "2026-12" });
      expect(firstB.status).toBe(201);
      expect(firstB.headers["x-idempotent-replay"]).toBeUndefined();
      expect(firstB.body.tenantHeader).toBe("tenant-b");
      expect(getRuns()).toBe(2);

      // Tenant A retrying replays Tenant A's own response
      const replayA = await request(app)
        .post("/api/payroll/run")
        .set("Authorization", `Bearer ${tokA}`)
        .set("Idempotency-Key", "same-key-999")
        .set("x-expected-tenant", "tenant-a")
        .send({ cycle: "2026-12" });
      expect(replayA.status).toBe(201);
      expect(replayA.headers["x-idempotent-replay"]).toBe("true");
      expect(replayA.body.tenantHeader).toBe("tenant-a");
      expect(getRuns()).toBe(2);

      // GET with Idempotency-Key MUST be ignored completely
      const callsBeforeGet = checkSpy.mock.calls.length;
      const getRes = await request(app)
        .get("/api/payroll/run")
        .set("Authorization", `Bearer ${tokA}`)
        .set("Idempotency-Key", "same-key-999");
      expect(getRes.status).toBe(200);
      expect(checkSpy.mock.calls.length).toBe(callsBeforeGet);
    });

    it("IdempotencyService.checkAndLock defensively rejects 'default' and 'anonymous' fallback scopes", async () => {
      await expect(
        IdempotencyService.checkAndLock(
          { tenantId: "default", userId: "u1", route: "POST:/api/payroll", key: "k1" },
          { a: 1 }
        )
      ).rejects.toThrow(/default.*anonymous/i);

      await expect(
        IdempotencyService.checkAndLock(
          { tenantId: "t1", userId: "anonymous", route: "POST:/api/payroll", key: "k1" },
          { a: 1 }
        )
      ).rejects.toThrow(/default.*anonymous/i);
    });
  });

  describe("2. P1-API-002 — Trusted X-Forwarded-Host & Anchored CSRF Webhook Allowlist", () => {
    it("rejects untrusted X-Forwarded-Host spoofing in CORS/CSRF while permitting verified domains", async () => {
      process.env.NODE_ENV = "production";
      process.env.BASE_DOMAIN = "masterhrms.com";

      expect(isTrustedForwardedHost("evil.attacker.com")).toBe(false);
      expect(isTrustedForwardedHost("acme.masterhrms.com")).toBe(true);
      expect(
        resolveTrustedRequestHost({
          host: "api.masterhrms.com",
          "x-forwarded-host": "evil.attacker.com",
        })
      ).toBe("api.masterhrms.com");
      expect(
        isSameHostOrigin("https://evil.attacker.com", {
          host: "api.masterhrms.com",
          "x-forwarded-host": "evil.attacker.com",
        })
      ).toBe(false);

      // Verified custom domain is trusted
      setCachedCustomDomain("hr.clientcorp.com", {
        id: "cd-1",
        domain: "hr.clientcorp.com",
        tenantId: "t-custom",
        tenantSlug: "clientcorp",
        tenantName: "Client Corp",
        status: "approved",
        dnsStatus: "verified",
        sslStatus: "active",
        isPrimary: true,
      });
      expect(isTrustedForwardedHost("hr.clientcorp.com")).toBe(true);
      expect(
        isSameHostOrigin("https://hr.clientcorp.com", {
          host: "api.masterhrms.com",
          "x-forwarded-host": "hr.clientcorp.com",
        })
      ).toBe(true);

      // CSRF middleware blocks forged X-Forwarded-Host + Origin attack
      const app = express();
      app.use(cookieParser());
      app.use(express.json());
      app.use(csrfCookieProtectionMiddleware);
      app.post("/api/v1/employees", (_req, res) => res.json({ ok: true }));

      const spoofedCsrf = await request(app)
        .post("/api/v1/employees")
        .set("Host", "api.masterhrms.com")
        .set("X-Forwarded-Host", "evil.attacker.com")
        .set("Origin", "https://evil.attacker.com")
        .set("Cookie", `${AUTH_ACCESS_COOKIE}=jwt.token`)
        .send({ name: "Hacker" });
      expect(spoofedCsrf.status).toBe(403);
      expect(spoofedCsrf.body.code).toBe("CSRF_ORIGIN_FORBIDDEN");
    });

    it("protects /api/v1/outbound-webhooks & /api/v1/webhook CRUD from CSRF while allowing signed inbound Razorpay webhook", async () => {
      process.env.NODE_ENV = "production";
      process.env.BASE_DOMAIN = "masterhrms.com";

      expect(isCsrfExemptInboundPath("/api/v1/outbound-webhooks")).toBe(false);
      expect(isCsrfExemptInboundPath("/api/v1/webhook")).toBe(false);
      expect(isCsrfExemptInboundPath("/api/v1/addons/webhook")).toBe(false);
      expect(isCsrfExemptInboundPath("/api/v1/employees/webhook-bypass")).toBe(false);

      expect(isCsrfExemptInboundPath("/api/payments/razorpay/webhook")).toBe(true);
      expect(isCsrfExemptInboundPath("/api/webhooks/razorpay")).toBe(true);
      expect(isCsrfExemptInboundPath("/api/webhooks/zoom")).toBe(true);
      expect(isCsrfExemptInboundPath("/api/payroll/disbursement/webhooks/razorpayx")).toBe(true);
      expect(isCsrfExemptInboundPath("/api/public/whatsapp-ess/webhook")).toBe(true);
      expect(isCsrfExemptInboundPath("/iclock/cdata")).toBe(true);

      const app = express();
      app.use(cookieParser());
      app.use(express.json());
      app.use(csrfCookieProtectionMiddleware);
      app.post("/api/v1/outbound-webhooks", (_req, res) => res.json({ created: true }));
      app.post("/api/v1/addons/webhook", (_req, res) => res.json({ created: true }));
      app.post("/api/payments/razorpay/webhook", (_req, res) => res.json({ received: true }));

      const blockedOutbound = await request(app)
        .post("/api/v1/outbound-webhooks")
        .set("Cookie", `${AUTH_ACCESS_COOKIE}=jwt.token`)
        .set("Origin", "https://evil.example.com")
        .send({ url: "https://attacker.com/exfil" });
      expect(blockedOutbound.status).toBe(403);

      const blockedAddonWebhook = await request(app)
        .post("/api/v1/addons/webhook")
        .set("Cookie", `${AUTH_ACCESS_COOKIE}=jwt.token`)
        .set("Origin", "https://evil.example.com")
        .send({ url: "https://attacker.com/exfil" });
      expect(blockedAddonWebhook.status).toBe(403);

      const allowedInboundRazorpay = await request(app)
        .post("/api/payments/razorpay/webhook")
        .set("Cookie", `${AUTH_ACCESS_COOKIE}=jwt.token`)
        .set("Origin", "https://api.razorpay.com")
        .send({ event: "payment.captured" });
      expect(allowedInboundRazorpay.status).toBe(200);
      expect(allowedInboundRazorpay.body.received).toBe(true);
    });
  });

  describe("3. GAP-M017 & P1-API-003 — Bug-Report Screenshot & Upload Security Hardening", () => {
    it("bug-report screenshot rejects PDF & SVG and generates single .png extension (never ..png)", async () => {
      vi.spyOn(MediaService, "persistRelativeMediaBlob").mockResolvedValue(undefined);

      const app = express();
      app.use("/api/v1/common", commonFlowsAuthRouter);
      const userHeader = JSON.stringify({ userId: "u1", tenantId: "t1", roles: ["employee"] });

      const pdfRes = await request(app)
        .post("/api/v1/common/bug-reports/upload-screenshot")
        .set("x-test-user", userHeader)
        .attach("screenshot", VALID_PDF, { filename: "doc.pdf", contentType: "application/pdf" });
      expect(pdfRes.status).toBe(400);
      expect(pdfRes.body.code).toBe("INVALID_SCREENSHOT_TYPE");

      const svgRes = await request(app)
        .post("/api/v1/common/bug-reports/upload-screenshot")
        .set("x-test-user", userHeader)
        .attach("screenshot", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), {
          filename: "xss.svg",
          contentType: "image/svg+xml",
        });
      expect(svgRes.status).toBe(400);

      const pngRes = await request(app)
        .post("/api/v1/common/bug-reports/upload-screenshot")
        .set("x-test-user", userHeader)
        .attach("screenshot", VALID_PNG, { filename: "screen.png", contentType: "image/png" });
      expect(pngRes.status).toBe(201);
      expect(pngRes.body.data.screenshotUrl).toMatch(/\.png$/);
      expect(pngRes.body.data.screenshotUrl).not.toContain("..png");
    });

    it("media upload blocks all public platform prefixes & path traversal for non-super users and blocks SVG", async () => {
      const app = express();
      app.use("/api/v1/media", mediaRouter);
      const tenantUser = JSON.stringify({ userId: "u1", tenantId: "t1", roles: ["hr_admin"] });

      for (const folder of [
        "system/branding",
        "/branding/logos",
        "platform/broadcasts",
        "addons/icons",
        "award-types",
        "media/icons",
        "media/screens",
      ]) {
        const res = await request(app)
          .post("/api/v1/media/upload")
          .set("x-test-user", tenantUser)
          .field("folder", folder)
          .attach("file", VALID_PNG, { filename: "img.png", contentType: "image/png" });
        expect(res.status, `Folder ${folder} should be 403`).toBe(403);
        expect(res.body.code).toBe("PUBLIC_FOLDER_UPLOAD_RESTRICTED");
      }

      const traversalRes = await request(app)
        .post("/api/v1/media/upload")
        .set("x-test-user", tenantUser)
        .field("folder", "../branding")
        .attach("file", VALID_PNG, { filename: "img.png", contentType: "image/png" });
      expect(traversalRes.status).toBe(400);
      expect(traversalRes.body.code).toBe("INVALID_UPLOAD_FOLDER");

      // SVG rejected by validateImageBuffer for untrusted / non-super uploads
      const svgCheck = MediaService.validateImageBuffer(
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>'),
        "image/svg+xml",
        "vector.svg"
      );
      expect(svgCheck.isValid).toBe(false);
    });

    it("files upload enforces MAX_PRESIGNED_UPLOAD_BYTES, rejects non-Buffer binary PUT, and runs magic-byte check on completeSession", async () => {
      const app = express();
      app.use(express.json());
      app.use("/api/v1/files", filesRouter);
      const tenantUser = JSON.stringify({ userId: "u1", tenantId: "t1", roles: ["employee"] });

      // Oversized presigned upload rejected with 413
      const oversizeRes = await request(app)
        .post("/api/v1/files/uploads")
        .set("x-test-user", tenantUser)
        .send({
          fileName: "huge.pdf",
          mimeType: "application/pdf",
          sizeBytes: MAX_PRESIGNED_UPLOAD_BYTES + 1,
        });
      expect(oversizeRes.status).toBe(413);
      expect(oversizeRes.body.code).toBe("FILE_TOO_LARGE");

      // Non-Buffer / empty binary body rejected with 400
      const emptyPut = await request(app)
        .put("/api/v1/files/uploads/f1/binary?key=tenant/t1/f1/v1&exp=9999999999&token=abc")
        .set("Content-Type", "application/json")
        .send({ notBinary: true });
      expect(emptyPut.status).toBe(400);
      expect(emptyPut.body.code).toBe("INVALID_BINARY_BODY");

      // completeSession rejects disguised PE executable under .pdf filename via magic-byte check
      mockUploadSessions.set("sess-evil", {
        id: "sess-evil",
        fileId: "sess-evil",
        tenantId: "t1",
        userId: "u1",
        parentId: null,
        name: "invoice.pdf",
        sizeBytes: BigInt(64),
        mimeType: "application/pdf",
        storageKey: "tenant/t1/sess-evil/v1",
        status: "INITIATED",
        expiresAt: new Date(Date.now() + 60_000),
      });
      mockStorageProvider.getObjectBuffer.mockResolvedValueOnce(Buffer.from("MZ\x90\x00disguised-exe"));

      await expect(
        UploadSessionService.completeSession("sess-evil", "u1", "t1", false)
      ).rejects.toThrow(/executable/i);
      expect(mockStorageProvider.deleteObject).toHaveBeenCalledWith("tenant/t1/sess-evil/v1");
    });
  });

  describe("4. P1-API-004 — Pino REDACT_PATHS Sensitive-Data Masking", () => {
    it("redacts OTP, MFA, reset, backup codes, 2FA secrets, and password rotation fields in Pino output", () => {
      for (const field of [
        "otp",
        "*.otp",
        "otpCode",
        "*.otpCode",
        "mfaToken",
        "*.mfaToken",
        "resetToken",
        "*.resetToken",
        "backupCodes",
        "*.backupCodes",
        "twoFactorSecret",
        "*.twoFactorSecret",
        "newPassword",
        "*.newPassword",
        "currentPassword",
        "*.currentPassword",
        "temporaryPassword",
        "*.temporaryPassword",
      ]) {
        expect(REDACT_PATHS).toContain(field);
      }

      const chunks: string[] = [];
      const stream = new Writable({
        write(chunk, _enc, cb) {
          chunks.push(chunk.toString());
          cb();
        },
      });
      const testLogger = pino({ redact: { paths: REDACT_PATHS, censor: "[REDACTED]" } }, stream);
      testLogger.info({
        otp: "654321",
        payload: {
          otpCode: "112233",
          mfaToken: "mfa-secret-tok",
          backupCodes: ["CODE-1", "CODE-2"],
          twoFactorSecret: "JBSWY3DPEHPK3PXP",
          temporaryPassword: "Temp#Password123",
        },
      });

      const serialized = chunks.join("");
      expect(serialized).not.toContain("654321");
      expect(serialized).not.toContain("112233");
      expect(serialized).not.toContain("mfa-secret-tok");
      expect(serialized).not.toContain("CODE-1");
      expect(serialized).not.toContain("JBSWY3DPEHPK3PXP");
      expect(serialized).not.toContain("Temp#Password123");
      expect(serialized).toContain("[REDACTED]");
    });
  });

  describe("5. P1-API-005 & P1-API-006 — Rate Limiters, Public-Files ?password= Removal & Verification", () => {
    it("public-files rejects ?password= query string and accepts X-Share-Password / POST verify with rate limits", async () => {
      mockVerifyPublicLink.mockResolvedValue({
        file: { id: "file-1", fileName: "handbook.pdf" },
        allowDownload: true,
        requiresPassword: true,
        isPasswordValid: true,
      });

      const app = express();
      app.use(express.json());
      app.use("/api/public/files", publicFilesRouter);

      const queryPwdRes = await request(app).get("/api/public/files/link/tok-123?password=leaked");
      expect(queryPwdRes.status).toBe(400);
      expect(queryPwdRes.body.code).toBe("QUERY_PASSWORD_FORBIDDEN");
      expect(queryPwdRes.headers["ratelimit-limit"]).toBeDefined();

      const headerPwdRes = await request(app)
        .get("/api/public/files/link/tok-123")
        .set("X-Share-Password", "safe-header-pwd");
      expect(headerPwdRes.status).toBe(200);
      expect(mockVerifyPublicLink).toHaveBeenCalledWith({
        token: "tok-123",
        password: "safe-header-pwd",
      });

      const verifyRes = await request(app)
        .post("/api/public/files/link/tok-123/verify")
        .send({ password: "body-password" });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.headers["ratelimit-limit"]).toBeDefined();

      const dlQueryPwdRes = await request(app).get("/api/public/files/link/tok-123/download?password=leaked");
      expect(dlQueryPwdRes.status).toBe(400);
      expect(dlQueryPwdRes.body.code).toBe("QUERY_PASSWORD_FORBIDDEN");
    });

    it("auth.routes.ts & two-factor.routes.ts wire credential/public rate limiters and workspace/email preserve P1-API-006", () => {
      const authSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/routes/auth.routes.ts"), "utf8");
      expect(authSrc).toContain('authRouter.post("/exchange-handoff", ...authCredentialRateLimiter');
      expect(authSrc).toContain('authRouter.post("/refresh", ...authCredentialRateLimiter');
      expect(authSrc).toContain('authRouter.get("/public/tenant/resolve", publicApiRateLimiter');
      expect(authSrc).toContain('authRouter.get("/public/tenant-branding", publicApiRateLimiter');

      const twoFactorSrc = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/modules/two-factor-auth/two-factor.routes.ts"),
        "utf8"
      );
      expect(twoFactorSrc).toContain('twoFactorRouter.post("/setup", ...authCredentialRateLimiter');
      expect(twoFactorSrc).toContain('twoFactorRouter.post("/confirm", ...authCredentialRateLimiter');
      expect(twoFactorSrc).toContain('twoFactorRouter.post("/verify", ...authCredentialRateLimiter');
      expect(twoFactorSrc).toContain('twoFactorRouter.post("/backup-codes/regenerate", ...authCredentialRateLimiter');
      expect(twoFactorSrc).toContain('twoFactorRouter.post("/disable", ...authCredentialRateLimiter');

      // Verify P1-API-006: strong temp passwords & session revocation + dev-only OTP logging
      const workspaceSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/routes/workspace.routes.ts"), "utf8");
      expect(workspaceSrc).toContain("generateStrongTemporaryPassword");
      expect(workspaceSrc).toContain("revokeAllSessions");

      const emailSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/lib/email.ts"), "utf8");
      expect(emailSrc).toContain('process.env.NODE_ENV === "development" && process.env.DEBUG_OTP_LOGS === "true"');
    });
  });

  describe("6. P1-API-007/008/009/011 — Prototype Pollution, Headers, DIAG_TOKEN, Error Scrubbing, ?limit= Caps & SQL Quoting", () => {
    it("strips __proto__, constructor, and prototype keys globally while setting X-Frame-Options: DENY", async () => {
      const app = express();
      app.disable("x-powered-by");
      app.use(securityHeadersMiddleware);
      app.use(express.json());
      app.use(prototypePollutionSanitizerMiddleware);

      app.post("/echo", (req, res) => {
        res.json({
          body: req.body,
          query: req.query,
          polluted: ({} as any).isAdmin === true,
        });
      });

      const res = await request(app)
        .post("/echo?constructor=bad&safe=ok")
        .set("Content-Type", "application/json")
        .send('{"name":"Alice","__proto__":{"isAdmin":true},"nested":{"prototype":{"x":1},"ok":true}}');

      expect(res.status).toBe(200);
      expect(res.headers["x-frame-options"]).toBe("DENY");
      expect(res.headers["x-powered-by"]).toBeUndefined();
      expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(res.body.polluted).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(res.body.body, "__proto__")).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(res.body.body.nested, "prototype")).toBe(false);
      expect(res.body.body.name).toBe("Alice");
      expect(res.body.body.nested.ok).toBe(true);
      expect(Object.prototype.hasOwnProperty.call(res.body.query, "constructor")).toBe(false);
      expect(res.body.query.safe).toBe("ok");
    });

    it("recursively scrubs reason, cause, debug, and prismaError fields on 5xx responses", () => {
      const scrubbed: any = sanitizeApiErrorPayload(
        {
          error: "Internal error",
          reason: "SELECT * FROM users WHERE tenant_id = 't1'",
          cause: "Cannot read properties of undefined (reading 'tenantId')",
          debug: "Error at /Users/apple/Documents/hrms/server/src/index.ts:10:5",
          prismaError: "Invalid `prisma.employee.findMany()` invocation",
          nested: {
            cause: "PrismaClientKnownRequestError: Foreign key constraint failed",
          },
          stack: "Error: boom\n    at index.ts:1:1",
        },
        500
      );
      expect(scrubbed.stack).toBeUndefined();
      expect(scrubbed.reason).not.toContain("SELECT");
      expect(scrubbed.cause).not.toContain("Cannot read properties");
      expect(scrubbed.debug).not.toContain("/Users/apple");
      expect(scrubbed.prismaError).not.toContain("prisma.employee");
      expect(scrubbed.nested.cause).not.toContain("PrismaClientKnownRequestError");
    });

    it("caps ?limit=999999 in returns.routes.ts and StorageAdminService.getStorageActivity", async () => {
      const app = express();
      app.use("/api/returns", returnsRouter);
      const userHeader = JSON.stringify({ userId: "u1", tenantId: "t1", roles: ["hr_admin"] });

      const retRes = await request(app)
        .get("/api/returns/sales?limit=999999&page=1")
        .set("x-test-user", userHeader);
      expect(retRes.status).toBe(200);
      expect(retRes.body.limit).toBe(100);
      expect(mockSalesReturns[0]?.take).toBe(100);

      await StorageAdminService.getStorageActivity("t1", 999999);
      expect(mockFileActivities[0]?.take).toBe(200);
    });

    it("verifies index.ts uses app.disable('x-powered-by') & constant-time DIAG_TOKEN and backup.service.ts escapes column quotes", () => {
      const indexSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/index.ts"), "utf8");
      expect(indexSrc).toContain('app.disable("x-powered-by")');
      expect(indexSrc).toContain("app.use(prototypePollutionSanitizerMiddleware)");
      expect(indexSrc).toContain("resolveTrustedRequestHost(req.headers)");
      const diagIdx = indexSrc.indexOf('"/api/health/diag"');
      const diagSlice = indexSrc.slice(diagIdx, diagIdx + 400);
      expect(diagSlice).toContain("timingSafeEqualString");

      const backupSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/services/backup.service.ts"), "utf8");
      expect(backupSrc).toContain(`.replace(/"/g, '""')`);
    });
  });

  describe("7. GAP-M011 & GAP-M012 — Asset & Document Request Service Normalization & Validation", () => {
    it("AssetService.requestAsset normalizes canonical & legacy mobile payloads and throws 400 on missing required fields", async () => {
      const legacy = await AssetService.requestAsset("t1", "emp-1", {
        assetType: "Laptop",
        title: "MacBook Pro",
        reason: "New engineer onboarding",
        urgency: "normal",
      });
      expect(legacy.categoryName).toBe("Laptop");
      expect(legacy.itemName).toBe("MacBook Pro");
      expect(legacy.purpose).toBe("New engineer onboarding");
      expect(legacy.priority).toBe("medium");

      await expect(
        AssetService.requestAsset("t1", "emp-1", { categoryName: "Laptop", itemName: "Dell" } as any)
      ).rejects.toMatchObject({ status: 400 });
    });

    it("documentService.createRequest normalizes canonical & legacy mobile payloads and throws 400 on missing fields", async () => {
      const legacy = await documentService.createRequest("t1", "emp-1", {
        title: "Bonafide Letter",
        notes: "Visa application proof",
      });
      expect(legacy.letterType).toBe("Bonafide Letter");
      expect(legacy.purpose).toBe("Visa application proof");

      await expect(
        documentService.createRequest("t1", "emp-1", {} as any)
      ).rejects.toMatchObject({ status: 400 });
    });
  });
});
