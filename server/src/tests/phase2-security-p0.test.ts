import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";
import crypto from "crypto";

const { mockPrisma, mockSettingsService, mockVerifyPassword, mockLockout } = vi.hoisted(() => {
  const lockedEmails = new Set<string>();
  const failedCounts = new Map<string, number>();

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $queryRawUnsafe: vi.fn(async () => []),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "t1" || where?.slug === "acme"
          ? { id: "t1", name: "Acme Corp", slug: "acme", isOnboarded: true }
          : null
      ),
      findFirst: vi.fn(async ({ where }: any) =>
        where?.id === "t1" || where?.slug === "acme"
          ? { id: "t1", name: "Acme Corp", slug: "acme", isOnboarded: true }
          : null
      ),
    },
    tenantDomain: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => null),
    },
    tenantModule: {
      findMany: vi.fn(async () => []),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async () => null),
    },
    user: {
      findUnique: vi.fn(async () => null),
      update: vi.fn(async () => ({})),
    },
    deviceSession: {
      create: vi.fn(async () => ({ id: "sess-1" })),
      findUnique: vi.fn(async () => null),
    },
    sale: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    salePayment: {
      findFirst: vi.fn(async () => null),
    },
    paymentGatewayTransaction: {
      findFirst: vi.fn(async () => null),
      upsert: vi.fn(async ({ create }: any) => ({ id: "pgtx-1", ...create })),
    },
    crmProposal: {
      findMany: vi.fn(async () => []),
    },
    setting: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: "set-1" })),
      update: vi.fn(async () => ({ id: "set-1" })),
    },
    whatsAppBotConfig: {
      findFirst: vi.fn(async () => null),
    },
    employee: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
    },
    crmContact: {
      create: vi.fn(async ({ data }: any) => ({ id: "contact-1", ...data })),
    },
    cmsPage: {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
    },
  };

  return {
    mockPrisma: dbOps,
    mockSettingsService: {
      getGroup: vi.fn(async () => ({ values: {}, sources: {}, mediaUrls: {} })),
    },
    mockVerifyPassword: vi.fn(async (pw: string) => pw === "CorrectPass123!"),
    mockLockout: {
      lockedEmails,
      failedCounts,
      checkAccountLockout: vi.fn((email: string) =>
        lockedEmails.has(email)
          ? { locked: true, retryAfterSeconds: 300, failedAttempts: 5 }
          : { locked: false, retryAfterSeconds: 0, failedAttempts: failedCounts.get(email) || 0 }
      ),
      recordFailedLogin: vi.fn((email: string) => {
        const next = (failedCounts.get(email) || 0) + 1;
        failedCounts.set(email, next);
        if (next >= 5) {
          lockedEmails.add(email);
          return { locked: true, retryAfterSeconds: 300, failedAttempts: next };
        }
        return { locked: false, retryAfterSeconds: 0, failedAttempts: next };
      }),
      clearFailedLogins: vi.fn((email: string) => {
        failedCounts.delete(email);
        lockedEmails.delete(email);
      }),
    },
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../services/settings/settings.service", () => ({
  SettingsService: mockSettingsService,
  encryptSecret: vi.fn((v: string) => ({ ciphertext: v, iv: "iv", authTag: "tag" })),
  decryptSecret: vi.fn((c: string) => c),
}));
vi.mock("../lib/password-worker-pool", () => ({
  verifyPasswordQueued: mockVerifyPassword,
  hashPasswordQueued: vi.fn(async () => "argon2id$hash"),
  isLegacyBcryptHash: vi.fn(() => false),
  PasswordQueueOverloadedError: class extends Error {},
}));
vi.mock("../lib/login-protection", () => ({
  checkAccountLockout: mockLockout.checkAccountLockout,
  recordFailedLogin: mockLockout.recordFailedLogin,
  clearFailedLogins: mockLockout.clearFailedLogins,
}));
vi.mock("../services/tenant-ip-restriction.service", () => ({
  checkTenantIpAccess: vi.fn(async () => ({ allowed: true, clientIp: "127.0.0.1" })),
}));
vi.mock("../services/partner-portal-auth.service", () => ({
  checkPartnerLoginApproval: vi.fn(async () => ({ allowed: true })),
  resolvePartnerScope: vi.fn(async () => null),
}));
vi.mock("../services/ledger-posting.service", () => ({
  autoPostSaleToLedger: vi.fn(async () => ({})),
  autoPostCustomerPaymentToLedger: vi.fn(async () => ({})),
  PeriodPostingError: class extends Error {},
}));
vi.mock("../lib/otp", () => ({
  createOrReplaceOtp: vi.fn(async () => ({ otp: "123456" })),
  verifyOtpCode: vi.fn(async () => ({ valid: true })),
  checkResendEligibility: vi.fn(async () => ({ allowed: true })),
  maskEmail: vi.fn((e: string) => e),
}));
vi.mock("../lib/email", () => ({
  sendTwoFactorOtpEmail: vi.fn(async () => ({ success: true })),
  sendPasswordResetEmail: vi.fn(async () => ({ success: true })),
  sendEmailVerificationEmail: vi.fn(async () => ({ success: true })),
  sendWelcomeEmail: vi.fn(async () => ({ success: true })),
  sendPasswordChangedEmail: vi.fn(async () => ({ success: true })),
  sendTwoFactorSecurityEmail: vi.fn(async () => ({ success: true })),
  sendTrialActivatedEmail: vi.fn(async () => ({ success: true })),
}));

import { requirePermission, invalidateAuthCache } from "../middleware/auth";
import { authRouter } from "../routes/auth.routes";
import { invoicesRouter } from "../routes/invoices.routes";
import { cmsRouter } from "../routes/cms.routes";
import { qzRouter } from "../routes/qz.routes";
import { googleLeadsRouter } from "../routes/google-leads.routes";
import { publicWhatsappWebhookRouter } from "../routes/whatsapp-ess.routes";
import { ConferencingWebhookService } from "../services/video-conferencing/conferencing-webhook.service";
import { verifyMetaWebhookSignature } from "../services/whatsapp-platform.service";
import {
  getAlertConfig,
  updateAlertConfig,
  getAlertHistory,
} from "../services/alert-notification.service";
import { addWooLog, getWooLogs, clearWooLogs } from "../services/woocommerce-sync.service";

async function sendRequest(
  app: express.Express,
  method: string,
  path: string,
  options?: { body?: any; headers?: Record<string, string> }
): Promise<{ status: number; body: any; text: string }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload = options?.body !== undefined ? JSON.stringify(options.body) : undefined;

  try {
    const res = await new Promise<{ status: number; text: string }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: {
            ...(payload ? { "content-type": "application/json", "content-length": String(Buffer.byteLength(payload)) } : {}),
            ...(options?.headers || {}),
          },
        },
        (response) => {
          let data = "";
          response.on("data", (chunk) => (data += chunk));
          response.on("end", () => resolve({ status: response.statusCode || 0, text: data }));
        }
      );
      req.on("error", reject);
      if (payload) req.write(payload);
      req.end();
    });

    let parsed: any = res.text;
    try {
      parsed = JSON.parse(res.text);
    } catch {}
    return { status: res.status, body: parsed, text: res.text };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function buildApp(mountPath: string, router: express.Router) {
  const app = express();
  app.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(mountPath, router);
  return app;
}

describe("Phase 2 P0 Security Regressions", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockLockout.lockedEmails.clear();
    mockLockout.failedCounts.clear();
    invalidateAuthCache();
    process.env.JWT_SECRET = "test-jwt-secret-for-vitest-at-least-32-chars!!";
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  describe("P0 #1: POST /api/auth/unlock enforces lockout, 2FA & terminated checks", () => {
    it("blocks locked accounts with 423 ACCOUNT_LOCKED before password check", async () => {
      mockLockout.lockedEmails.add("locked@acme.com");
      const app = buildApp("/api/auth", authRouter);
      const res = await sendRequest(app, "POST", "/api/auth/unlock", {
        body: { email: "locked@acme.com", password: "CorrectPass123!" },
      });
      expect(res.status).toBe(423);
      expect(res.body.code).toBe("ACCOUNT_LOCKED");
      expect(res.body.token).toBeUndefined();
    });

    it("requires 2FA challenge and NEVER mints a session token when user.twoFactorEnabled is true", async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({
          id: "u-2fa",
          email: "admin@acme.com",
          passwordHash: "argon2id$valid",
        })
        .mockResolvedValueOnce({
          id: "u-2fa",
          email: "admin@acme.com",
          twoFactorEnabled: true,
          twoFactorSecret: "JBSWY3DPEHPK3PXP",
          profile: { tenantId: "t1", fullName: "Admin User" },
          roles: [{ role: "tenant_admin", tenantId: "t1" }],
          employees: [{ id: "emp-1", tenantId: "t1", status: "active" }],
          workspaceRoleAssignments: [],
        });

      const app = buildApp("/api/auth", authRouter);
      const res = await sendRequest(app, "POST", "/api/auth/unlock", {
        body: { email: "admin@acme.com", password: "CorrectPass123!" },
      });
      expect(res.status).toBe(200);
      expect(res.body.requires2FA).toBe(true);
      expect(res.body.twoFactorMethod).toBe("TOTP");
      expect(res.body.mfaToken).toBeTruthy();
      expect(res.body.token).toBeUndefined();
    });

    it("blocks terminated employees from unlocking a session", async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({
          id: "u-term",
          email: "ex@acme.com",
          passwordHash: "argon2id$valid",
        })
        .mockResolvedValueOnce({
          id: "u-term",
          email: "ex@acme.com",
          twoFactorEnabled: false,
          twoFactorSecret: null,
          profile: { tenantId: "t1", fullName: "Former Staff" },
          roles: [{ role: "employee", tenantId: "t1" }],
          employees: [{ id: "emp-term", tenantId: "t1", status: "terminated" }],
          workspaceRoleAssignments: [],
        });

      const app = buildApp("/api/auth", authRouter);
      const res = await sendRequest(app, "POST", "/api/auth/unlock", {
        body: { email: "ex@acme.com", password: "CorrectPass123!" },
      });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("EMPLOYMENT_TERMINATED");
      expect(res.body.token).toBeUndefined();
    });
  });

  describe("P0 #2: Super Admin impersonation in requirePermission", () => {
    function makeRes() {
      const res: any = {
        statusCode: 200,
        body: null,
        status(code: number) {
          this.statusCode = code;
          return this;
        },
        json(payload: any) {
          this.body = payload;
          return this;
        },
      };
      return res;
    }

    it("allows verified Super Admin impersonation even after super_admin role is stripped from req.user.roles", async () => {
      const mw = requirePermission("hrm.employees.create");
      const req: any = {
        user: {
          userId: "sa-1",
          tenantId: "t1",
          roles: ["tenant_admin", "admin", "workspace_admin", "hr_admin"],
          isImpersonating: true,
          isSuperAdminImpersonating: true,
          deniedPermissions: [],
        },
      };
      const res = makeRes();
      let nextCalled = false;
      await mw(req, res, () => {
        nextCalled = true;
      });
      expect(nextCalled).toBe(true);
      expect(res.statusCode).toBe(200);
    });

    it("still enforces explicit DENY overrides during Super Admin impersonation", async () => {
      const mw = requirePermission("hrm.employees.delete");
      const req: any = {
        user: {
          userId: "sa-1",
          tenantId: "t1",
          roles: ["tenant_admin", "admin", "workspace_admin", "hr_admin"],
          isImpersonating: true,
          isSuperAdminImpersonating: true,
          deniedPermissions: ["hrm.employees.delete"],
        },
      };
      const res = makeRes();
      let nextCalled = false;
      await mw(req, res, () => {
        nextCalled = true;
      });
      expect(nextCalled).toBe(false);
      expect(res.statusCode).toBe(403);
      expect(res.body.code).toBe("RBAC_EXPLICIT_DENY");
    });

    it("blocks impersonation without a valid tenantId (tenant isolation intact)", async () => {
      const mw = requirePermission("hrm.employees.view");
      const req: any = {
        user: {
          userId: "sa-1",
          tenantId: null,
          roles: ["tenant_admin"],
          isImpersonating: true,
          isSuperAdminImpersonating: true,
        },
      };
      const res = makeRes();
      let nextCalled = false;
      await mw(req, res, () => {
        nextCalled = true;
      });
      expect(nextCalled).toBe(false);
      expect(res.statusCode).toBe(403);
    });
  });

  describe("P0 #3: Public invoice statement & pay lock-down", () => {
    it("blocks unauthenticated cross-tenant 2-char wildcard query on /public/client/statement", async () => {
      const app = buildApp("/api/invoices", invoicesRouter);
      const noTenantRes = await sendRequest(app, "GET", "/api/invoices/public/client/statement?query=@");
      expect(noTenantRes.status).toBe(400);
      expect(noTenantRes.body.code).toBe("TENANT_SCOPE_REQUIRED");

      const unverifiedRes = await sendRequest(
        app,
        "GET",
        "/api/invoices/public/client/statement?tenantSlug=acme&query=INV-2026-0001"
      );
      expect(unverifiedRes.status).toBe(403);
      expect(unverifiedRes.body.code).toBe("STATEMENT_VERIFICATION_REQUIRED");
    });

    it("fails closed on POST /public/:id/pay without valid Razorpay cryptographic signature", async () => {
      mockPrisma.sale.findFirst.mockResolvedValue({
        id: "sale-1",
        tenantId: "t1",
        invoiceNo: "INV-1001",
        total: 5000,
        subtotal: 4237,
        totalTax: 763,
        paymentStatus: "unpaid",
      });
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_123456";

      const app = buildApp("/api/invoices", invoicesRouter);

      // 1. Missing payment proof -> 400
      const noProof = await sendRequest(app, "POST", "/api/invoices/public/INV-1001/pay", {
        body: { paymentMethod: "online" },
      });
      expect(noProof.status).toBe(400);
      expect(noProof.body.code).toBe("PAYMENT_PROOF_REQUIRED");
      expect(mockPrisma.sale.update).not.toHaveBeenCalled();

      // 2. Forged signature -> 403
      const forged = await sendRequest(app, "POST", "/api/invoices/public/INV-1001/pay", {
        body: {
          razorpay_order_id: "order_abc",
          razorpay_payment_id: "pay_xyz",
          razorpay_signature: "forged_sig",
        },
      });
      expect(forged.status).toBe(403);
      expect(forged.body.code).toBe("INVALID_PAYMENT_SIGNATURE");
      expect(mockPrisma.sale.update).not.toHaveBeenCalled();

      // 3. Valid cryptographic Razorpay signature + bound order -> 200
      mockPrisma.paymentGatewayTransaction.findFirst.mockResolvedValueOnce({
        id: "pgtx-1",
        tenantId: "t1",
        saleId: "sale-1",
        provider: "razorpay",
        providerOrderId: "order_abc",
        providerPaymentId: null,
        amount: 5000,
        currency: "INR",
        status: "created",
      });
      const validSig = crypto
        .createHmac("sha256", "rzp_test_secret_123456")
        .update("order_abc|pay_xyz")
        .digest("hex");
      const verified = await sendRequest(app, "POST", "/api/invoices/public/INV-1001/pay", {
        body: {
          razorpay_order_id: "order_abc",
          razorpay_payment_id: "pay_xyz",
          razorpay_signature: validSig,
        },
      });
      expect(verified.status).toBe(200);
      expect(verified.body.success).toBe(true);
      expect(mockPrisma.sale.update).toHaveBeenCalledTimes(1);
    });
  });

  describe("P0 #5: Webhook signature fail-closed enforcement", () => {
    it("fails closed for google-meet / microsoft-teams / zoho-meeting webhooks when secret missing or signature invalid", async () => {
      delete process.env.GOOGLE_MEET_WEBHOOK_SECRET;
      delete process.env.VIDEO_CONFERENCING_WEBHOOK_SECRET;

      const unconfigured = await ConferencingWebhookService.verifyNormalizedWebhookRequest({
        providerId: "google-meet",
        tenantId: "t1",
        rawBody: JSON.stringify({ eventId: "e1" }),
        headers: {},
      });
      expect(unconfigured.ok).toBe(false);
      if (!unconfigured.ok) expect(unconfigured.status).toBe(503);

      process.env.GOOGLE_MEET_WEBHOOK_SECRET = "gmeet-super-secret";
      const rawBody = JSON.stringify({ tenantId: "t1", externalMeetingId: "m1" });
      const bad = await ConferencingWebhookService.verifyNormalizedWebhookRequest({
        providerId: "google-meet",
        tenantId: "t1",
        rawBody,
        headers: { "x-webhook-signature": "sha256=deadbeef" },
      });
      expect(bad.ok).toBe(false);
      if (!bad.ok) expect(bad.status).toBe(401);

      const goodSig =
        "sha256=" + crypto.createHmac("sha256", "gmeet-super-secret").update(rawBody).digest("hex");
      const good = await ConferencingWebhookService.verifyNormalizedWebhookRequest({
        providerId: "google-meet",
        tenantId: "t1",
        rawBody,
        headers: { "x-webhook-signature": goodSig },
      });
      expect(good.ok).toBe(true);
    });

    it("rejects hardcoded WhatsApp verify_token fallback and unsigned POST webhooks", async () => {
      delete process.env.WHATSAPP_VERIFY_TOKEN;
      delete process.env.WHATSAPP_APP_SECRET;
      expect(verifyMetaWebhookSignature("{}", undefined, "")).toBe(false);

      const app = buildApp("/api/public/whatsapp-ess", publicWhatsappWebhookRouter);
      const verifyRes = await sendRequest(
        app,
        "GET",
        "/api/public/whatsapp-ess/webhook?hub.mode=subscribe&hub.verify_token=masterhrms-wa-verify&hub.challenge=hello"
      );
      expect(verifyRes.status).toBe(403);

      const postNoSecret = await sendRequest(app, "POST", "/api/public/whatsapp-ess/webhook", {
        body: { from: "9876543210", text: "payslip" },
      });
      expect(postNoSecret.status).toBe(503);
      expect(postNoSecret.body.replyText).toBeUndefined();
    });

    it("fails closed on Google Leads webhook without configured/matching google_key", async () => {
      delete process.env.GOOGLE_LEADS_WEBHOOK_KEY;
      const app = buildApp("/api/google-leads", googleLeadsRouter);

      const noKeyCfg = await sendRequest(app, "POST", "/api/google-leads/webhook/t1", {
        body: { leadId: "lead-1", formId: "f1", userColumnData: { fullName: "Test" } },
      });
      expect(noKeyCfg.status).toBe(503);

      process.env.GOOGLE_LEADS_WEBHOOK_KEY = "real-google-key";
      const wrongKey = await sendRequest(app, "POST", "/api/google-leads/webhook/t1", {
        body: { leadId: "lead-1", formId: "f1", google_key: "wrong", userColumnData: { fullName: "Test" } },
      });
      expect(wrongKey.status).toBe(401);
    });
  });

  describe("P0 #7 & #10: Tenant-isolated in-memory state & QZ-Tray fail-closed", () => {
    it("isolates alert configs/history and WooCommerce logs strictly per tenant without fake POS mocks", async () => {
      expect(getAlertHistory("tenant-A")).toEqual([]);
      await updateAlertConfig("tenant-A", { slack: { ...getAlertConfig("tenant-A").slack, enabled: true, webhookUrl: "https://hooks.slack.com/a" } });
      expect(getAlertConfig("tenant-A").slack.enabled).toBe(true);
      expect(getAlertConfig("tenant-B").slack.enabled).toBe(false);
      expect(getAlertConfig("tenant-B").slack.webhookUrl).toBe("");

      clearWooLogs("tenant-A");
      clearWooLogs("tenant-B");
      addWooLog("tenant-A", "sync", "info", "Tenant A sync");
      expect(getWooLogs("tenant-A")).toHaveLength(1);
      expect(getWooLogs("tenant-B")).toHaveLength(0);
    });

    it("returns 503 on QZ-Tray certificate and requires auth on /sign", async () => {
      delete process.env.QZ_TRAY_CERTIFICATE;
      delete process.env.QZ_TRAY_PRIVATE_KEY;
      const app = buildApp("/api/qz", qzRouter);

      const certRes = await sendRequest(app, "GET", "/api/qz/certificate");
      expect(certRes.status).toBe(503);
      expect(certRes.body.code).toBe("QZ_NOT_CONFIGURED");

      const signUnauth = await sendRequest(app, "POST", "/api/qz/sign", {
        body: { request: "hello" },
      });
      expect(signUnauth.status).toBe(401);
    });
  });

  describe("P0 #4: CmsPage internal-slug & safeKeys protection on by-id/:id and /:slug", () => {
    it("blocks unauthenticated by-id/:id lookup of whatsapp-alerts-config-* and redacts system-platform-settings", async () => {
      const app = buildApp("/api/cms", cmsRouter);

      // 1. whatsapp-alerts-config-* via by-id/:id must require auth (401)
      mockPrisma.cmsPage.findUnique.mockResolvedValue({
        id: "uuid-wa-secret",
        slug: "whatsapp-alerts-config-t1",
        title: "WA Config",
        published: true,
        content: { config: { apiToken: "TOP-SECRET" } },
      });
      const waRes = await sendRequest(app, "GET", "/api/cms/pages/by-id/uuid-wa-secret");
      expect(waRes.status).toBe(401);
      expect(JSON.stringify(waRes.body)).not.toContain("TOP-SECRET");

      // 2. system-platform-settings via by-id/:id must apply safeKeys redaction
      mockPrisma.cmsPage.findUnique.mockResolvedValue({
        id: "uuid-platform-settings",
        slug: "system-platform-settings",
        title: "Platform Settings",
        published: true,
        content: {
          appName: "MasterHRMS",
          razorpayKeySecret: "rzp_live_secret_SHOULD_NOT_LEAK",
          smtpPass: "smtp_secret_SHOULD_NOT_LEAK",
        },
      });
      const psRes = await sendRequest(app, "GET", "/api/cms/pages/by-id/uuid-platform-settings");
      expect(psRes.status).toBe(200);
      expect(psRes.body.content.appName).toBe("MasterHRMS");
      expect(psRes.body.content.razorpayKeySecret).toBeUndefined();
      expect(psRes.body.content.smtpPass).toBeUndefined();

      // 3. Passing UUID to /:slug must NOT match by id (strictly queries where: { slug })
      mockPrisma.cmsPage.findUnique.mockResolvedValueOnce(null);
      const uuidSlugRes = await sendRequest(app, "GET", "/api/cms/pages/uuid-wa-secret");
      expect(uuidSlugRes.status).toBe(404);
    });
  });
});
