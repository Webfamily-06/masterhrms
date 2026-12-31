import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";
import crypto from "crypto";
import dns from "dns";

const {
  mockPrisma,
  mockSettingsStore,
  mockSettingsService,
  mockAuditLogMutation,
  mockInvalidateAuthCache,
  mockCoreModulesActive,
  mockOmnichannelService,
  mockTemplateSettings,
  mockVerifyDomainDns,
} = vi.hoisted(() => {
  const settingsMap = new Map<string, any>();
  const auditCalls: any[] = [];
  const invalidateCalls: any[] = [];
  const coreState = { active: true, parentCoreModule: "crm" as string | null, reason: "" };

  const dbOps: any = {
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") return arg(dbOps);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    }),
    $queryRaw: vi.fn(async () => [{ last_value: 42 }]),
    tenant: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    addon: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    tenantAddon: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      upsert: vi.fn(async ({ create, update }: any) => ({ id: "ta-1", ...create, ...update })),
      update: vi.fn(async ({ data }: any) => ({ id: "ta-1", ...data })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    tenantModule: {
      upsert: vi.fn(async () => ({ id: "tm-1" })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    tenantSubscription: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "sub-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    subscriptionPlan: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    billingInvoice: {
      findFirst: vi.fn(async () => null),
      count: vi.fn(async () => 0),
      create: vi.fn(async ({ data }: any) => ({ id: "inv-new-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    commerceOrder: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    paymentGatewayTransaction: {
      upsert: vi.fn(async () => ({ id: "pgtx-1" })),
    },
    cmsPage: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      upsert: vi.fn(async ({ create, update }: any) => ({ id: "cms-1", ...create, ...update })),
    },
    bannedIp: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
      findFirst: vi.fn(async () => null),
      upsert: vi.fn(async ({ create }: any) => ({ id: "bip-1", ...create })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      delete: vi.fn(async () => ({ id: "bip-1" })),
    },
    tenantDomain: {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "dom-1", createdAt: new Date(), ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      delete: vi.fn(async () => ({ id: "dom-1" })),
    },
    workspaceSlugHistory: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "hist-1", ...data })),
    },
    workspaceSlugRedirect: {
      findFirst: vi.fn(async () => null),
      upsert: vi.fn(async ({ create }: any) => ({ id: "red-1", ...create })),
    },
    tenantMailTemplate: {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "mt-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      upsert: vi.fn(async ({ create }: any) => ({ id: "mt-1", ...create })),
      delete: vi.fn(async () => ({ id: "mt-1" })),
      createMany: vi.fn(async () => ({ count: 0 })),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const key = `${where?.scope}:${where?.scopeId}:${where?.group}:${where?.key}`;
        return settingsMap.get(key) || null;
      }),
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => {
        const key = `${data.scope}:${data.scopeId}:${data.group}:${data.key}`;
        const row = { id: `set-${settingsMap.size + 1}`, ...data };
        settingsMap.set(key, row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, v] of settingsMap.entries()) {
          if (v.id === where.id) {
            const next = { ...v, ...data };
            settingsMap.set(k, next);
            return next;
          }
        }
        return { id: where.id, ...data };
      }),
      upsert: vi.fn(async ({ create }: any) => ({ id: "set-u1", ...create })),
    },
    settingAudit: {
      create: vi.fn(async () => ({ id: "sa-1" })),
    },
    auditLog: {
      create: vi.fn(async () => ({ id: "al-1" })),
    },
  };

  return {
    mockPrisma: dbOps,
    mockSettingsStore: settingsMap,
    mockSettingsService: {
      get: vi.fn(async (_scope: string, scopeId: string | null, key: string) => {
        return settingsMap.get(`SVC:${scopeId}:${key}`) || null;
      }),
      set: vi.fn(async (_scope: string, scopeId: string | null, key: string, val: any) => {
        settingsMap.set(`SVC:${scopeId}:${key}`, val);
        return val;
      }),
      getGroup: vi.fn(async () => ({ values: {}, sources: {}, mediaUrls: {} })),
      getGroupsBatch: vi.fn(async () => ({})),
      setMany: vi.fn(async () => ({})),
      invalidateCache: vi.fn(),
    },
    mockAuditLogMutation: vi.fn(async (entry: any) => {
      auditCalls.push(entry);
      return entry;
    }),
    mockInvalidateAuthCache: vi.fn((u?: string, t?: string) => {
      invalidateCalls.push({ u, t });
    }),
    mockCoreModulesActive: coreState,
    mockOmnichannelService: {
      listProviders: vi.fn(async () => []),
      listDeliveryLogs: vi.fn(async () => []),
      listConversations: vi.fn(async () => []),
      ingestInboundMessage: vi.fn(async () => ({ created: true })),
      replyToConversation: vi.fn(async (_t: string, _id: string, input: any) => ({
        reply: input,
      })),
      assignConversation: vi.fn(async (_t: string, _id: string, input: any) => ({
        assigned: input,
      })),
      updateConversationStatus: vi.fn(async (_t: string, _id: string, input: any) => ({
        status: input.status,
      })),
      escalateConversationToTicket: vi.fn(async (_t: string, _id: string, input: any) => ({
        escalation: input,
      })),
    },
    mockTemplateSettings: {
      getTenantTemplateSettings: vi.fn(async () => ({
        config: { invoiceTemplateId: "classic-clean", receiptTemplateId: "thermal-80mm" },
        organization: { name: "Acme", currency: "INR" },
      })),
      saveTenantTemplateSettings: vi.fn(async (_t: string, body: any) => ({
        config: { invoiceTemplateId: body.invoiceTemplateId || "gst-tax-pro" },
        organization: { name: "Acme", currency: "INR" },
      })),
    },
    mockVerifyDomainDns: vi.fn(async () => ({
      verified: true,
      status: "verified",
      checkedAt: new Date(),
      details: {},
    })),
  };
});

// Mutable auth user injected into requireAuth mock for clean per-test RBAC verification
const authHolder: { user: any } = { user: null };

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!authHolder.user) return res.status(401).json({ error: "Unauthorized" });
    req.user = authHolder.user;
    req.tenantId = authHolder.user.tenantId;
    return next();
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
  requireRole: () => (_req: any, _res: any, next: any) => next(),
  requireSuperAdmin: (_req: any, _res: any, next: any) => next(),
  invalidateAuthCache: mockInvalidateAuthCache,
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, res: any, next: any) => {
    const tid = req.tenantId || req.user?.tenantId;
    if (!tid) return res.status(403).json({ error: "Missing tenant context" });
    req.tenantId = tid;
    return next();
  },
}));
vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../services/settings/settings.service", () => ({
  SettingsService: mockSettingsService,
  normalizeScopeId: (_scope: string, scopeId: string | null) => scopeId || "global",
  encryptSecret: (plaintext: string) => ({
    ciphertext: Buffer.from(plaintext, "utf8").toString("hex"),
    iv: "00112233445566778899aabb",
    authTag: "00112233445566778899aabbccddeeff",
    keyVersion: 1,
  }),
  decryptSecret: (ciphertext: string) => Buffer.from(ciphertext, "hex").toString("utf8"),
}));
vi.mock("../services/settings/runtime-lifecycle.service", () => ({
  RuntimeLifecycleService: {
    updateSettingsGroup: vi.fn(async (_s: string, _id: string, group: string, body: any) => ({
      success: true,
      group,
      values: body,
    })),
  },
}));
vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: mockAuditLogMutation,
    log: vi.fn(async () => undefined),
  },
}));
vi.mock("../services/outbox.service", () => ({
  OutboxService: { createOutboxEvent: vi.fn(async () => undefined) },
}));
vi.mock("../socket", () => ({
  broadcastToTenant: vi.fn(),
  broadcastToPlatform: vi.fn(),
  broadcastToAll: vi.fn(),
  getIO: vi.fn(() => null),
}));
vi.mock("../services/core-modules.service", () => ({
  resolveTenantCoreModules: vi.fn(async () => []),
  isAddonParentCoreModuleActive: vi.fn(async () => ({ ...mockCoreModulesActive })),
}));
vi.mock("../services/branding/branding-resolver.service", () => ({
  resolveBranding: vi.fn(async () => ({
    appName: "Master HRMS",
    locale: { defaultCurrency: "INR", currencySymbol: "₹" },
  })),
}));
vi.mock("../services/gateway-verification.service", () => ({
  verifyRazorpayPayment: vi.fn(async () => ({ verified: true, status: "captured" })),
  captureAndVerifyPayPalOrder: vi.fn(async () => ({ verified: true, status: "captured" })),
  verifyStripePayment: vi.fn(async () => ({ verified: true, status: "captured" })),
}));
vi.mock("../services/omnichannel-broker.service", () => ({
  OmnichannelBrokerService: mockOmnichannelService,
  OmnichannelBrokerError: class extends Error {
    statusCode = 400;
    code = "BROKER_ERR";
  },
  SsrfGuardError: class extends Error {
    code = "SSRF";
  },
}));
vi.mock("../services/invoice-template.service", () => ({
  getTenantTemplateSettings: mockTemplateSettings.getTenantTemplateSettings,
  saveTenantTemplateSettings: mockTemplateSettings.saveTenantTemplateSettings,
  generateThemedInvoicePdf: vi.fn(async () => Buffer.from("%PDF-1.4")),
  VALID_INVOICE_TEMPLATE_IDS: ["classic-clean", "gst-tax-pro"],
  VALID_RECEIPT_TEMPLATE_IDS: ["thermal-80mm"],
}));
vi.mock("../services/domain-dns.service", () => ({
  getRequiredDnsRecords: vi.fn(() => ({})),
  verifyDomainDns: mockVerifyDomainDns,
  getPlatformCnameTarget: vi.fn(() => "cname.masterhrms.com"),
}));
vi.mock("../services/tenant-lifecycle-sync.service", () => ({
  syncTenantEntitlementsAndRoles: vi.fn(async () => undefined),
  invalidateTenantCaches: vi.fn(async () => undefined),
}));

import { addonsRouter, doesPaidOrderMatchAddonSlug, isValidOfflineReceiptUrl } from "../routes/addons.routes";
import { billingRouter } from "../routes/billing.routes";
import { settingsRouter } from "../routes/settings.routes";
import { invoicesRouter } from "../routes/invoices.routes";
import { workspaceRoutingRouter } from "../routes/workspace-routing.routes";
import { bannedIpRouter } from "../routes/hrm-extensions.routes";
import { samlSsoRouter } from "../routes/saml-sso.routes";
import { tenantDomainRouter } from "../routes/tenant-domain.routes";
import { cmsRouter } from "../routes/cms.routes";
import { redactPlatformSettingsContent } from "../lib/platform-settings-sanitizer";
import { hrMailTemplatesRouter } from "../routes/hr-mail-templates.routes";
import { smsGatewayRouter } from "../modules/sms-gateway/sms-gateway.routes";
import { SmsGatewayService } from "../modules/sms-gateway/sms-gateway.service";
import { alertsRouter } from "../routes/alerts.routes";
import {
  clearAlertConfigCacheForTest,
  loadAlertConfig,
  updateAlertConfig,
} from "../services/alert-notification.service";

async function sendReq(
  app: express.Express,
  method: string,
  reqPath: string,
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
          path: reqPath,
          method,
          headers: {
            ...(payload
              ? {
                  "content-type": "application/json",
                  "content-length": String(Buffer.byteLength(payload)),
                }
              : {}),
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

function makeApp(mountPath: string, router: express.Router) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  return app;
}

describe("Phase 3 Cluster B (CA-05, CA-06, CA-07, CA-21) Backend Security & Reliability", () => {
  const origEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingsStore.clear();
    clearAlertConfigCacheForTest();
    mockCoreModulesActive.active = true;
    mockCoreModulesActive.parentCoreModule = "crm";
    mockCoreModulesActive.reason = "";
    authHolder.user = {
      userId: "u-admin",
      id: "u-admin",
      email: "admin@acme.com",
      tenantId: "t1",
      roles: ["tenant_admin"],
      workspaceRole: "Workspace Admin",
      permissions: ["*"],
      deniedPermissions: [],
      profile: { fullName: "Alice Admin" },
    };
    process.env = { ...origEnv, NODE_ENV: "test" };
    globalThis.fetch = origFetch;
  });

  afterEach(() => {
    process.env = { ...origEnv };
    globalThis.fetch = origFetch;
  });

  // =========================================================================
  // P3-CA05-001: Add-on Monetization & Trial Bypasses
  // =========================================================================
  describe("P3-CA05-001: Add-on Monetization & Trial Hardening", () => {
    it("blocks activating Addon B with a PAID order belonging to Addon A on POST /:addonSlug/subscribe", async () => {
      mockPrisma.addon.findUnique.mockResolvedValue({
        id: "ad-b",
        slug: "addon-b",
        name: "Addon B",
        status: "active",
        priceMonthly: 1999,
      });
      mockPrisma.commerceOrder.findFirst.mockResolvedValue({
        id: "ord-addon-a",
        tenantId: "t1",
        status: "PAID",
        priceSnapshot: { items: [{ slug: "addon-a", name: "Addon A" }] },
      });
      mockPrisma.billingInvoice.findFirst.mockResolvedValue(null);

      const app = makeApp("/api/addons", addonsRouter);
      const res = await sendReq(app, "POST", "/api/addons/addon-b/subscribe", {
        body: { orderId: "ord-addon-a" },
      });
      expect(res.status).toBe(402);
      expect(res.body.code).toBe("PAYMENT_REQUIRED_FOR_ADDON");
      expect(mockPrisma.tenantAddon.upsert).not.toHaveBeenCalled();
    });

    it("rejects mismatched invoice planId and gatewayOrderId on POST /:addonSlug/verify-payment", async () => {
      const app = makeApp("/api/addons", addonsRouter);

      // 1. Mismatched planId
      mockPrisma.billingInvoice.findFirst.mockResolvedValueOnce({
        id: "inv-other",
        tenantId: "t1",
        status: "open",
        planId: "addon_other-addon",
        gatewayOrderId: "order_123",
        amount: 999,
        currency: "INR",
      });
      const planMismatch = await sendReq(app, "POST", "/api/addons/target-addon/verify-payment", {
        body: {
          invoiceId: "inv-other",
          razorpay_order_id: "order_123",
          razorpay_payment_id: "pay_123",
          razorpay_signature: "sig",
        },
      });
      expect(planMismatch.status).toBe(400);
      expect(planMismatch.body.code).toBe("INVOICE_ADDON_MISMATCH");

      // 2. Mismatched gatewayOrderId
      mockPrisma.billingInvoice.findFirst.mockResolvedValueOnce({
        id: "inv-target",
        tenantId: "t1",
        status: "open",
        planId: "addon_target-addon",
        gatewayOrderId: "order_expected",
        amount: 999,
        currency: "INR",
      });
      const orderMismatch = await sendReq(app, "POST", "/api/addons/target-addon/verify-payment", {
        body: {
          invoiceId: "inv-target",
          razorpay_order_id: "order_forged",
          razorpay_payment_id: "pay_123",
          razorpay_signature: "sig",
        },
      });
      expect(orderMismatch.status).toBe(400);
      expect(orderMismatch.body.code).toBe("ORDER_ID_MISMATCH");
    });

    it("rejects unknown/unlisted add-on slugs with 404 on POST /:addonSlug/install and prevents substring order bypasses", async () => {
      mockPrisma.addon.findUnique.mockResolvedValue(null);
      const app = makeApp("/api/addons", addonsRouter);

      const unknownRes = await sendReq(app, "POST", "/api/addons/totally-invented-slug-xyz/install");
      expect(unknownRes.status).toBe(404);
      expect(unknownRes.body.code).toBe("ADDON_NOT_FOUND");

      // Substring check: an order mentioning "ai-reports" in notes/slug MUST NOT match "ai" or "reports"
      const trickyOrder = {
        priceSnapshot: {
          notes: "Includes discount for sms-gateway and ai-studio",
          items: [{ slug: "ai-reports-bundle" }],
        },
      };
      expect(doesPaidOrderMatchAddonSlug(trickyOrder, "ai")).toBe(false);
      expect(doesPaidOrderMatchAddonSlug(trickyOrder, "sms-gateway")).toBe(false);
      expect(doesPaidOrderMatchAddonSlug(trickyOrder, "ai-reports-bundle")).toBe(true);
    });

    it("normalizes trial slug, blocks re-trial (409 TRIAL_ALREADY_USED), enforces parent core module & forceDisabled, audits and invalidates cache", async () => {
      const app = makeApp("/api/addons", addonsRouter);

      // 1. Parent Core Module disabled -> 403
      mockCoreModulesActive.active = false;
      mockCoreModulesActive.reason = "Enable CRM Core Module first";
      const parentBlocked = await sendReq(app, "POST", "/api/addons/WhatsApp-Alerts/trial");
      expect(parentBlocked.status).toBe(403);
      expect(parentBlocked.body.code).toBe("PARENT_CORE_MODULE_DISABLED");

      mockCoreModulesActive.active = true;

      // 2. Platform force_disabled -> 403
      mockPrisma.addon.findUnique.mockResolvedValue({
        id: "ad-wa",
        slug: "whatsapp-alerts",
        status: "active",
      });
      mockPrisma.tenantAddon.findUnique.mockResolvedValueOnce({
        id: "ta-wa",
        addonSlug: "whatsapp-alerts",
        status: "disabled",
        superAdminOverride: "force_disabled",
      });
      const forceDisabledRes = await sendReq(app, "POST", "/api/addons/WhatsApp-Alerts/trial");
      expect(forceDisabledRes.status).toBe(403);
      expect(forceDisabledRes.body.code).toBe("SUPER_ADMIN_DISABLED");

      // 3. Already used trial -> 409 TRIAL_ALREADY_USED
      mockPrisma.tenantAddon.findUnique.mockResolvedValueOnce({
        id: "ta-wa",
        addonSlug: "whatsapp-alerts",
        status: "expired",
        trialEndsAt: new Date(Date.now() - 86400_000),
      });
      const repeatTrial = await sendReq(app, "POST", "/api/addons/WhatsApp-Alerts/trial");
      expect(repeatTrial.status).toBe(409);
      expect(repeatTrial.body.code).toBe("TRIAL_ALREADY_USED");

      // 4. Fresh trial -> 200, normalized lowercase slug, audited & auth cache invalidated
      mockPrisma.tenantAddon.findUnique.mockResolvedValueOnce(null);
      const freshTrial = await sendReq(app, "POST", "/api/addons/WhatsApp-Alerts/trial");
      expect(freshTrial.status).toBe(200);
      expect(mockPrisma.tenantAddon.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId_addonSlug: { tenantId: "t1", addonSlug: "whatsapp-alerts" } },
        })
      );
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({ action: "addon.trial_activated" })
      );
      expect(mockInvalidateAuthCache).toHaveBeenCalledWith(undefined, "t1");
    });

    it("validates offline receiptUrl strictly, returns 404 on missing /cancel, invalidates cache on /cancel & /disable, and honors deniedPermissions", async () => {
      expect(isValidOfflineReceiptUrl("javascript:alert(1)").valid).toBe(false);
      expect(isValidOfflineReceiptUrl("data:text/html,<script>1</script>").valid).toBe(false);
      expect(isValidOfflineReceiptUrl("https://cdn.company.com/receipts/utr-123.pdf").valid).toBe(true);
      expect(isValidOfflineReceiptUrl("/uploads/receipts/utr-123.png").valid).toBe(true);

      const app = makeApp("/api/addons", addonsRouter);

      // Missing TenantAddon on /cancel -> 404 (not P2025 500)
      mockPrisma.tenantAddon.findUnique.mockResolvedValueOnce(null);
      const missingCancel = await sendReq(app, "POST", "/api/addons/nonexistent-addon/cancel");
      expect(missingCancel.status).toBe(404);
      expect(missingCancel.body.code).toBe("ADDON_NOT_FOUND");

      // Existing TenantAddon on /cancel -> 200 + invalidateAuthCache
      mockPrisma.tenantAddon.findUnique.mockResolvedValueOnce({
        id: "ta-ok",
        addonSlug: "whatsapp-alerts",
        status: "active",
      });
      const okCancel = await sendReq(app, "POST", "/api/addons/whatsapp-alerts/cancel");
      expect(okCancel.status).toBe(200);
      expect(mockInvalidateAuthCache).toHaveBeenCalledWith(undefined, "t1");

      // /disable -> invalidates auth cache
      const disableRes = await sendReq(app, "POST", "/api/addons/whatsapp-alerts/disable");
      expect(disableRes.status).toBe(200);
      expect(mockInvalidateAuthCache).toHaveBeenCalledTimes(2);

      // deniedPermissions blocks admin guard
      authHolder.user = {
        ...authHolder.user,
        deniedPermissions: ["tenant.addons.manage"],
      };
      const deniedRes = await sendReq(app, "POST", "/api/addons/whatsapp-alerts/disable");
      expect(deniedRes.status).toBe(403);
      expect(deniedRes.body.code).toBe("RBAC_EXPLICIT_DENY");
    });
  });

  // =========================================================================
  // P3-CA05-002 & P3-CA05-003: Razorpay Order Creation & Annual Offline Billing
  // =========================================================================
  describe("P3-CA05-002 & P3-CA05-003: Real Razorpay /v1/orders, Fail-Closed 503 & Annual Offline UTR", () => {
    it("calls Razorpay /v1/orders with Basic Auth when credentials exist and fails closed with 503 in production when unconfigured", async () => {
      mockPrisma.billingInvoice.findFirst.mockResolvedValue({
        id: "inv-sub-1",
        tenantId: "t1",
        invoiceNo: "SUB-INV-2026-0001",
        amount: 4999,
        currency: "INR",
        status: "open",
        planId: "plan-growth",
      });

      const billingApp = makeApp("/api/billing", billingRouter);

      // 1. Live credentials configured -> calls real https://api.razorpay.com/v1/orders
      process.env.RAZORPAY_KEY_ID = "rzp_test_realkey123";
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_realsecret456";
      const fetchSpy = vi.fn(async () =>
        new Response(JSON.stringify({ id: "order_rzp_live_98765" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
      globalThis.fetch = fetchSpy as any;

      const okOrder = await sendReq(billingApp, "POST", "/api/billing/checkout", {
        body: { invoiceId: "inv-sub-1" },
      });
      expect(okOrder.status).toBe(200);
      expect(okOrder.body.orderId).toBe("order_rzp_live_98765");
      expect(fetchSpy).toHaveBeenCalledWith(
        "https://api.razorpay.com/v1/orders",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: expect.stringMatching(/^Basic /),
          }),
        })
      );

      // 2. Unconfigured in production -> fails closed 503 PAYMENT_GATEWAY_NOT_CONFIGURED (both billing & addons)
      delete process.env.RAZORPAY_KEY_ID;
      delete process.env.RAZORPAY_KEY_SECRET;
      process.env.NODE_ENV = "production";

      const billingUnconf = await sendReq(billingApp, "POST", "/api/billing/checkout", {
        body: { invoiceId: "inv-sub-1" },
      });
      expect(billingUnconf.status).toBe(503);
      expect(billingUnconf.body.code).toBe("PAYMENT_GATEWAY_NOT_CONFIGURED");

      mockPrisma.addon.findUnique.mockResolvedValue({
        id: "ad-1",
        slug: "biometric-sync",
        name: "Biometric Sync",
        status: "active",
        priceMonthly: 999,
      });
      const addonsApp = makeApp("/api/addons", addonsRouter);
      const addonUnconf = await sendReq(addonsApp, "POST", "/api/addons/biometric-sync/checkout", {
        body: { duration: "1_month", paymentMethod: "razorpay" },
      });
      expect(addonUnconf.status).toBe(503);
      expect(addonUnconf.body.code).toBe("PAYMENT_GATEWAY_NOT_CONFIGURED");
    });

    it("accepts annual billingCycle amount on POST /api/billing/submit-offline-payment and emits AuditService.logMutation", async () => {
      mockPrisma.tenantSubscription.findFirst.mockResolvedValue({
        id: "sub-1",
        tenantId: "t1",
        planId: "plan-pro",
        billingCycle: "annual",
      });
      mockPrisma.subscriptionPlan.findUnique.mockResolvedValue({
        id: "plan-pro",
        name: "Pro Plan",
        priceMonthly: 1000,
        priceAnnual: 10000,
        currency: "INR",
      });

      const app = makeApp("/api/billing", billingRouter);
      const res = await sendReq(app, "POST", "/api/billing/submit-offline-payment", {
        body: {
          planId: "plan-pro",
          billingCycle: "annual",
          amount: 10000,
          referenceNo: "UTR202612319999",
          receiptUrl: "https://storage.company.com/proof.pdf",
        },
      });
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.invoice.billingCycle).toBe("annual");
      expect(Number(res.body.invoice.amount)).toBe(10000);
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({ action: "SUBSCRIPTION_OFFLINE_PAYMENT_SUBMITTED" })
      );
    });
  });

  // =========================================================================
  // P3-CA06: Settings SSRF/RBAC, Invoices, Workspace Rename, Banned IPs, SAML, Domains
  // =========================================================================
  describe("P3-CA06: Settings, Invoice Templates, Workspace Rename, Firewall, SAML & Custom Domains", () => {
    it("blocks S3 SSRF endpoints, restricts sensitive tenant settings GET/PUT, and prevents hr_admin from mutating security/payments/storage/email/ai", async () => {
      const app = makeApp("/api/v1/settings", settingsRouter);

      // 1. S3 SSRF blocked on POST /tenant/storage/test
      const ssrfRes = await sendReq(app, "POST", "/api/v1/settings/tenant/storage/test", {
        body: {
          provider: "s3",
          bucket: "corp-bucket",
          accessKey: "AKIA123",
          secretKey: "SECRET123",
          endpoint: "http://169.254.169.254/latest/meta-data",
        },
      });
      expect(ssrfRes.status).toBe(400);
      expect(ssrfRes.body.code).toBe("SSRF_HOST_BLOCKED");

      // 2. Regular employee blocked on GET /tenant/security and GET /tenant/batch?groups=branding,payments, allowed on GET /tenant/branding
      authHolder.user = {
        userId: "u-emp",
        tenantId: "t1",
        roles: ["employee"],
        workspaceRole: "Employee",
        permissions: [],
        deniedPermissions: [],
      };
      const empSec = await sendReq(app, "GET", "/api/v1/settings/tenant/security");
      expect(empSec.status).toBe(403);

      const empBatch = await sendReq(app, "GET", "/api/v1/settings/tenant/batch?groups=branding,payments");
      expect(empBatch.status).toBe(403);

      const empBranding = await sendReq(app, "GET", "/api/v1/settings/tenant/branding");
      expect(empBranding.status).toBe(200);

      // 3. hr_admin blocked from mutating security / payments / storage / email / ai
      authHolder.user = {
        userId: "u-hr",
        tenantId: "t1",
        roles: ["hr_admin"],
        workspaceRole: "HR Admin",
        permissions: [],
        deniedPermissions: [],
      };
      for (const grp of ["security", "payments", "storage", "email", "ai"]) {
        const hrMut = await sendReq(app, "PUT", `/api/v1/settings/tenant/${grp}`, {
          body: { test: true },
        });
        expect(hrMut.status).toBe(403);
      }

      // 4. deniedPermissions blocks Workspace Admin mutation
      authHolder.user = {
        userId: "u-denied",
        tenantId: "t1",
        roles: ["tenant_admin"],
        workspaceRole: "Workspace Admin",
        permissions: ["*"],
        deniedPermissions: ["tenant.settings.manage"],
      };
      const deniedMut = await sendReq(app, "PUT", "/api/v1/settings/tenant/security", {
        body: { mfa: true },
      });
      expect(deniedMut.status).toBe(403);
      expect(deniedMut.body.code).toBe("RBAC_EXPLICIT_DENY");
    });

    it("removes roles.length === 0 bypass on PUT /api/invoices/template-settings, restricts to Workspace/Finance Admin, and audits", async () => {
      const app = makeApp("/api/invoices", invoicesRouter);

      // Empty roles MUST be blocked (no roles.length === 0 bypass!)
      authHolder.user = {
        userId: "u-empty",
        tenantId: "t1",
        roles: [],
        workspaceRole: "",
        permissions: [],
        deniedPermissions: [],
      };
      const emptyRolesRes = await sendReq(app, "PUT", "/api/invoices/template-settings", {
        body: { invoiceTemplateId: "gst-tax-pro" },
      });
      expect(emptyRolesRes.status).toBe(403);

      // hr_admin blocked
      authHolder.user = {
        userId: "u-hr",
        tenantId: "t1",
        roles: ["hr_admin"],
        workspaceRole: "HR Admin",
        permissions: [],
        deniedPermissions: [],
      };
      const hrRes = await sendReq(app, "PUT", "/api/invoices/template-settings", {
        body: { invoiceTemplateId: "gst-tax-pro" },
      });
      expect(hrRes.status).toBe(403);

      // Finance Admin allowed + audited
      authHolder.user = {
        userId: "u-fin",
        email: "fin@acme.com",
        tenantId: "t1",
        roles: ["finance_admin"],
        workspaceRole: "Finance Admin",
        permissions: [],
        deniedPermissions: [],
      };
      const finRes = await sendReq(app, "PUT", "/api/invoices/template-settings", {
        body: { invoiceTemplateId: "gst-tax-pro" },
      });
      expect(finRes.status).toBe(200);
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({ action: "invoice.template_settings_updated" })
      );
    });

    it("restricts POST /api/workspace/rename away from hr_admin, honors deniedPermissions, and audits rename", async () => {
      const app = makeApp("/api/workspace", workspaceRoutingRouter);

      // hr_admin blocked
      authHolder.user = {
        userId: "u-hr",
        tenantId: "t1",
        roles: ["hr_admin"],
        workspaceRole: "HR Admin",
        permissions: [],
        deniedPermissions: [],
      };
      const hrRename = await sendReq(app, "POST", "/api/workspace/rename", {
        body: { newSlug: "acme-new-hq" },
      });
      expect(hrRename.status).toBe(403);
      expect(hrRename.body.code).toBe("FORBIDDEN_WORKSPACE_RENAME");

      // Workspace Admin allowed + audited
      authHolder.user = {
        userId: "u-owner",
        email: "owner@acme.com",
        tenantId: "t1",
        roles: ["owner"],
        workspaceRole: "Owner",
        permissions: ["*"],
        deniedPermissions: [],
      };
      mockPrisma.tenant.findUnique
        .mockResolvedValueOnce({ id: "t1", slug: "acme-old" })
        .mockResolvedValueOnce(null);
      const okRename = await sendReq(app, "POST", "/api/workspace/rename", {
        body: { newSlug: "acme-new-hq" },
      });
      expect(okRename.status).toBe(200);
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({ action: "workspace.renamed" })
      );
    });

    it("hardens /api/banned-ips: Workspace Admin only (no hr_admin), blocks 0.0.0.0/0, ::/0 & caller IP (SELF_LOCKOUT_PREVENTED), maps P2002 to 409", async () => {
      const app = makeApp("/api/banned-ips", bannedIpRouter);

      // hr_admin blocked even on GET
      authHolder.user = {
        userId: "u-hr",
        tenantId: "t1",
        roles: ["hr_admin"],
        workspaceRole: "HR Admin",
        permissions: [],
        deniedPermissions: [],
      };
      const hrGet = await sendReq(app, "GET", "/api/banned-ips");
      expect(hrGet.status).toBe(403);

      // workspace_admin allowed
      authHolder.user = {
        userId: "u-wa",
        tenantId: "t1",
        roles: ["workspace_admin"],
        workspaceRole: "Workspace Admin",
        permissions: ["*"],
        deniedPermissions: [],
      };
      const wildcard4 = await sendReq(app, "POST", "/api/banned-ips", {
        body: { ipAddress: "0.0.0.0/0", reason: "all" },
      });
      expect(wildcard4.status).toBe(400);
      expect(wildcard4.body.code).toBe("SELF_LOCKOUT_PREVENTED");

      const wildcard6 = await sendReq(app, "POST", "/api/banned-ips", {
        body: { ipAddress: "::/0", reason: "all v6" },
      });
      expect(wildcard6.status).toBe(400);
      expect(wildcard6.body.code).toBe("SELF_LOCKOUT_PREVENTED");

      // Self IP lockout prevented
      const selfBan = await sendReq(app, "POST", "/api/banned-ips", {
        headers: { "x-forwarded-for": "203.0.113.55" },
        body: { ipAddress: "203.0.113.55", reason: "oops" },
      });
      expect(selfBan.status).toBe(400);
      expect(selfBan.body.code).toBe("SELF_LOCKOUT_PREVENTED");

      // P2002 mapped cleanly to 409
      mockPrisma.bannedIp.upsert.mockRejectedValueOnce({ code: "P2002" });
      const dupBan = await sendReq(app, "POST", "/api/banned-ips", {
        headers: { "x-forwarded-for": "203.0.113.55" },
        body: { ipAddress: "198.51.100.77", reason: "scanner" },
      });
      expect(dupBan.status).toBe(409);
      expect(dupBan.body.code).toBe("DUPLICATE_BANNED_IP");
    });

    it("eliminates SAML ACS cert oracle, validates tenant on /metadata/:slug, and ignores untrusted Host/X-Forwarded-Host headers", async () => {
      const app = makeApp("/api/v1/saml", samlSsoRouter);
      process.env.APP_URL = "https://app.masterhrms.com";

      // Nonexistent tenant -> 404
      mockPrisma.tenant.findFirst.mockResolvedValueOnce(null);
      const missingMeta = await sendReq(app, "GET", "/api/v1/saml/metadata/nonexistent-corp");
      expect(missingMeta.status).toBe(404);
      expect(missingMeta.body.code).toBe("TENANT_NOT_FOUND");

      // Existing tenant -> uses canonical APP_URL, NEVER reflects evil X-Forwarded-Host
      mockPrisma.tenant.findFirst.mockResolvedValueOnce({
        id: "t1",
        slug: "acme",
        status: "active",
      });
      const validMeta = await sendReq(app, "GET", "/api/v1/saml/metadata/acme", {
        headers: { "x-forwarded-host": "evil.attacker.com" },
      });
      expect(validMeta.status).toBe(200);
      expect(validMeta.text).toContain("https://app.masterhrms.com/api/v1/saml/acs");
      expect(validMeta.text).not.toContain("evil.attacker.com");

      // ACS returns uniform 401 for unsigned & 501 for signed with ZERO DB setting lookup (no cert oracle!)
      const unsignedA = await sendReq(app, "POST", "/api/v1/saml/acs", {
        body: {
          tenantId: "tenant-without-cert",
          SAMLResponse: Buffer.from("<samlp:Response><Assertion/></samlp:Response>").toString("base64"),
        },
      });
      const unsignedB = await sendReq(app, "POST", "/api/v1/saml/acs", {
        body: {
          tenantId: "tenant-with-cert",
          SAMLResponse: Buffer.from("<samlp:Response><Assertion/></samlp:Response>").toString("base64"),
        },
      });
      expect(unsignedA.status).toBe(401);
      expect(unsignedB.status).toBe(401);
      expect(unsignedA.body.code).toBe(unsignedB.body.code);
      expect(mockPrisma.setting.findFirst).not.toHaveBeenCalled();

      const signed = await sendReq(app, "POST", "/api/v1/saml/acs", {
        body: {
          tenantId: "tenant-without-cert",
          SAMLResponse: Buffer.from("<samlp:Response><ds:Signature/></samlp:Response>").toString("base64"),
        },
      });
      expect(signed.status).toBe(501);
      expect(signed.body.code).toBe("XMLDSIG_VERIFIER_REQUIRED");
    });

    it("blocks verifying rejected custom domains (409), allows delegated tenant.settings.manage, and audits domain mutations", async () => {
      const app = makeApp("/api/workspace/custom-domain", tenantDomainRouter);

      // Delegated user with tenant.settings.manage permission allowed
      authHolder.user = {
        userId: "u-delegated",
        email: "ops@acme.com",
        tenantId: "t1",
        roles: ["operations"],
        workspaceRole: "Operations",
        permissions: ["tenant.settings.manage"],
        deniedPermissions: [],
      };
      const listRes = await sendReq(app, "GET", "/api/workspace/custom-domain");
      expect(listRes.status).toBe(200);

      // Rejected domain cannot be verified -> 409 DOMAIN_REJECTED
      mockPrisma.tenantDomain.findUnique.mockResolvedValueOnce({
        id: "dom-rej",
        tenantId: "t1",
        domain: "bad.acme.com",
        status: "rejected",
        dnsStatus: "failed",
      });
      const verifyRej = await sendReq(app, "POST", "/api/workspace/custom-domain/dom-rej/verify");
      expect(verifyRej.status).toBe(409);
      expect(verifyRej.body.code).toBe("DOMAIN_REJECTED");
      expect(mockVerifyDomainDns).not.toHaveBeenCalled();

      // Create custom domain -> emits audit log
      mockPrisma.tenantDomain.findUnique.mockResolvedValueOnce(null);
      mockPrisma.tenant.findUnique.mockResolvedValueOnce({ id: "t1", slug: "acme", name: "Acme" });
      const createRes = await sendReq(app, "POST", "/api/workspace/custom-domain", {
        body: { domain: "hr.acme.example" },
      });
      expect(createRes.status).toBe(201);
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({ action: "custom_domain.created" })
      );
    });
  });

  // =========================================================================
  // P3-CA07 & P3-CA21: CMS Secrets, Mail Templates SSRF, SMS Gateway, Alerts
  // =========================================================================
  describe("P3-CA07 & P3-CA21: Communications, CMS Secrets, Mail SSRF, SMS RBAC/DLT & Alerts", () => {
    it("restricts AI/WhatsApp CMS slugs to Workspace Admin on READ & WRITE and redacts all AI/WhatsApp secrets", async () => {
      const sanitized = redactPlatformSettingsContent({
        apiKey: "EAAG-secret",
        openaiKey: "sk-openai-123",
        geminiKey: "AIza-gemini-456",
        claudeKey: "sk-ant-789",
        groqKey: "gsk_123",
        accessToken: "tok_abc",
        authToken: "auth_xyz",
        secret: "top_secret",
        apiPhone: "+919876543210",
      });
      expect(sanitized.apiKey).toBe("[REDACTED]");
      expect(sanitized.openaiKey).toBe("[REDACTED]");
      expect(sanitized.geminiKey).toBe("[REDACTED]");
      expect(sanitized.claudeKey).toBe("[REDACTED]");
      expect(sanitized.groqKey).toBe("[REDACTED]");
      expect(sanitized.accessToken).toBe("[REDACTED]");
      expect(sanitized.authToken).toBe("[REDACTED]");
      expect(sanitized.secret).toBe("[REDACTED]");
      expect(sanitized.apiPhone).toBe("+919876543210");

      const app = makeApp("/api/cms", cmsRouter);

      // Regular employee blocked on READ & WRITE of AI keys & WhatsApp alerts
      authHolder.user = {
        userId: "u-emp",
        tenantId: "t1",
        roles: ["employee"],
        workspaceRole: "Employee",
        permissions: [],
        deniedPermissions: [],
      };
      for (const slug of [
        "system-whatsapp-alerts-t1",
        "whatsapp-alerts-config-t1",
        "tenant-t1-ai-keys",
        "tenant-t1-ai-settings",
      ]) {
        const getRes = await sendReq(app, "GET", `/api/cms/pages/${slug}`, {
          headers: { authorization: "Bearer test" },
        });
        expect(getRes.status).toBe(403);
        const putRes = await sendReq(app, "PUT", `/api/cms/pages/${slug}`, {
          headers: { authorization: "Bearer test" },
          body: { title: "Hack", content: { openaiKey: "evil" } },
        });
        expect(putRes.status).toBe(403);
      }

      // Workspace Admin gets redacted secrets on GET
      authHolder.user = {
        userId: "u-wa",
        tenantId: "t1",
        roles: ["workspace_admin"],
        workspaceRole: "Workspace Admin",
        permissions: ["*"],
        deniedPermissions: [],
      };
      mockPrisma.cmsPage.findUnique.mockResolvedValueOnce({
        id: "cms-ai-1",
        slug: "tenant-t1-ai-keys",
        title: "AI Keys",
        published: true,
        content: { openaiKey: "sk-live-secret-999", defaultProvider: "openai" },
      });
      const adminGet = await sendReq(app, "GET", "/api/cms/pages/tenant-t1-ai-keys", {
        headers: { authorization: "Bearer test" },
      });
      expect(adminGet.status).toBe(200);
      expect(adminGet.body.content.openaiKey).toBe("[REDACTED]");
      expect(adminGet.body.content.defaultProvider).toBe("openai");
    });

    it("blocks SSRF SMTP hosts on POST /api/hr/mail-templates/:eventKey/test and audits template writes", async () => {
      const app = makeApp("/api/hr/mail-templates", hrMailTemplatesRouter);

      // 1. SSRF SMTP host blocked
      mockPrisma.tenantMailTemplate.findUnique.mockResolvedValueOnce({
        id: "tpl-1",
        eventKey: "employeeCreate",
        subject: "Welcome",
        body: "Hello",
      });
      mockPrisma.tenant.findUnique.mockResolvedValueOnce({ name: "Acme" });
      mockPrisma.setting.findFirst.mockResolvedValueOnce({
        valueJson: { host: "169.254.169.254", port: 587 },
      });
      const ssrfMail = await sendReq(app, "POST", "/api/hr/mail-templates/employeeCreate/test", {
        body: { toEmail: "test@acme.com" },
      });
      expect(ssrfMail.status).toBe(400);
      expect(ssrfMail.body.code).toBe("SSRF_HOST_BLOCKED");

      // 2. Template creation emits audit mutation
      const createTpl = await sendReq(app, "POST", "/api/hr/mail-templates", {
        body: {
          name: "Custom Offer",
          subject: "Offer {{employee_name}}",
          body: "Welcome aboard!",
        },
      });
      expect(createTpl.status).toBe(201);
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({ action: "hr_mail_template.created" })
      );
    });

    it("enforces RBAC on SMS omnichannel/inbox routes, prevents req.body agent/actor spoofing, and persists Indian DLT fields", async () => {
      const app = makeApp("/api/sms-gateway", smsGatewayRouter);

      // 1. Regular employee blocked on omnichannel & inbox endpoints
      authHolder.user = {
        userId: "u-emp",
        email: "emp@acme.com",
        tenantId: "t1",
        roles: ["employee"],
        workspaceRole: "Employee",
        permissions: [],
        deniedPermissions: [],
      };
      expect((await sendReq(app, "GET", "/api/sms-gateway/omnichannel/providers")).status).toBe(403);
      expect((await sendReq(app, "GET", "/api/sms-gateway/omnichannel/logs")).status).toBe(403);
      expect((await sendReq(app, "GET", "/api/sms-gateway/inbox/conversations")).status).toBe(403);
      expect(
        (await sendReq(app, "POST", "/api/sms-gateway/inbox/conversations/c1/reply", { body: { body: "Hi" } })).status
      ).toBe(403);
      expect(
        (await sendReq(app, "POST", "/api/sms-gateway/inbox/conversations/c1/escalate", { body: {} })).status
      ).toBe(403);

      // 2. Authorized admin: spoofed agentId/agentName/actor in req.body are IGNORED in favor of req.user
      authHolder.user = {
        userId: "real-agent-42",
        email: "real.agent@acme.com",
        tenantId: "t1",
        roles: ["workspace_admin"],
        workspaceRole: "Workspace Admin",
        permissions: ["*"],
        deniedPermissions: [],
        profile: { fullName: "Real Agent" },
      };
      await sendReq(app, "POST", "/api/sms-gateway/inbox/conversations/conv-1/reply", {
        body: { body: "Hello!", agentId: "spoofed-ceo", agentName: "Fake CEO" },
      });
      expect(mockOmnichannelService.replyToConversation).toHaveBeenCalledWith(
        "t1",
        "conv-1",
        expect.objectContaining({
          agentId: "real-agent-42",
          agentName: "Real Agent",
        })
      );

      await sendReq(app, "POST", "/api/sms-gateway/inbox/conversations/conv-1/escalate", {
        body: { priority: "high", actor: "spoofed-actor" },
      });
      expect(mockOmnichannelService.escalateConversationToTicket).toHaveBeenCalledWith(
        "t1",
        "conv-1",
        expect.objectContaining({
          actor: "real-agent-42",
        })
      );

      // 3. Indian DLT fields (templateId, route, dltEntityId) persisted and returned
      const savedSms = await SmsGatewayService.updateConfig("t1", "real-agent-42", {
        provider: "msg91",
        enabled: true,
        sandboxMode: true,
        senderId: "MHRMS1",
        apiKey: "msg91_secret_9876",
        templateId: "1207161234567890123",
        route: "dlt",
        dltEntityId: "1101456789012345678",
      });
      expect(savedSms.templateId).toBe("1207161234567890123");
      expect(savedSms.route).toBe("dlt");
      expect(savedSms.dltEntityId).toBe("1101456789012345678");
      expect(savedSms.apiKeyMasked).toBe("••••••••9876");

      const loadedSms = await SmsGatewayService.getConfig("t1");
      expect(loadedSms.templateId).toBe("1207161234567890123");
      expect(loadedSms.route).toBe("dlt");
      expect(loadedSms.dltEntityId).toBe("1101456789012345678");
    });

    it("persists encrypted alert config to Setting, masks secrets on GET/POST /api/alerts/config, audits, and enforces tenant-specific WhatsApp webhook verify token", async () => {
      const dnsSpy = vi.spyOn(dns.promises, "lookup").mockResolvedValue([{ address: "54.230.10.20", family: 4 }] as any);
      try {
        const app = makeApp("/api/alerts", alertsRouter);

        // Save config via POST /config -> persists encrypted to Setting, emits audit, returns masked secrets
        const saveRes = await sendReq(app, "POST", "/api/alerts/config", {
          body: {
            slack: {
              enabled: true,
              webhookUrl: "https://hooks.slack.com/services/T1/B1/SUPERSECRETWEBHOOK",
              channelName: "#ops",
              highValueThreshold: 25000,
              alertOnLowStock: true,
              alertOnRegisterClose: true,
            },
            telegram: {
              enabled: true,
              botToken: "123456789:SUPERSECRETTELEGRAMTOKEN",
              chatId: "-100123456",
              highValueThreshold: 25000,
              alertOnLowStock: true,
            },
          },
        });
        expect(saveRes.status).toBe(200);
        expect(saveRes.body.config.slack.webhookUrl).not.toContain("SUPERSECRETWEBHOOK");
        expect(saveRes.body.config.telegram.botToken).not.toContain("SUPERSECRETTELEGRAMTOKEN");
        expect(saveRes.body.config.slack.hasWebhookUrl).toBe(true);
        expect(saveRes.body.config.telegram.hasBotToken).toBe(true);
        expect(mockAuditLogMutation).toHaveBeenCalledWith(
          expect.objectContaining({ action: "alerts.config_updated" })
        );

        // Simulate server restart by clearing RAM cache -> loadAlertConfig hydrates decrypted secrets from Setting!
        clearAlertConfigCacheForTest("t1");
        const hydrated = await loadAlertConfig("t1");
        expect(hydrated.slack.webhookUrl).toBe("https://hooks.slack.com/services/T1/B1/SUPERSECRETWEBHOOK");
        expect(hydrated.telegram.botToken).toBe("123456789:SUPERSECRETTELEGRAMTOKEN");

        // GET /config returns masked secrets
        const getRes = await sendReq(app, "GET", "/api/alerts/config");
        expect(getRes.status).toBe(200);
        expect(getRes.body.config.slack.webhookUrl).toBe("••••••••••••••••");
        expect(getRes.body.config.telegram.botToken).toBe("••••••••••••••••");

        // Re-submitting masked placeholders preserves stored secrets
        await updateAlertConfig("t1", {
          slack: { ...hydrated.slack, webhookUrl: "••••••••••••••••", channelName: "#ops-v2" },
          telegram: { ...hydrated.telegram, botToken: "••••••••••••••••" },
        });
        const afterMaskedSave = await loadAlertConfig("t1");
        expect(afterMaskedSave.slack.webhookUrl).toBe("https://hooks.slack.com/services/T1/B1/SUPERSECRETWEBHOOK");
        expect(afterMaskedSave.telegram.botToken).toBe("123456789:SUPERSECRETTELEGRAMTOKEN");
        expect(afterMaskedSave.slack.channelName).toBe("#ops-v2");

        // WhatsApp webhook verify token MUST be tenant-specific (global env token must NOT verify another tenant!)
        process.env.WHATSAPP_VERIFY_TOKEN = "global-env-token-should-not-bypass";
        mockSettingsService.getGroup.mockResolvedValueOnce({
          values: { "messaging.whatsapp_verify_token": "tenant-t1-exact-token" },
        });
        const wrongGlobal = await sendReq(
          app,
          "GET",
          "/api/alerts/whatsapp/webhook/t1?hub.mode=subscribe&hub.verify_token=global-env-token-should-not-bypass&hub.challenge=ch-1"
        );
        expect(wrongGlobal.status).toBe(403);

        mockSettingsService.getGroup.mockResolvedValueOnce({
          values: { "messaging.whatsapp_verify_token": "tenant-t1-exact-token" },
        });
        const rightTenant = await sendReq(
          app,
          "GET",
          "/api/alerts/whatsapp/webhook/t1?hub.mode=subscribe&hub.verify_token=tenant-t1-exact-token&hub.challenge=ch-ok"
        );
        expect(rightTenant.status).toBe(200);
        expect(rightTenant.text).toBe("ch-ok");
      } finally {
        dnsSpy.mockRestore();
      }
    });
  });
});
