import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";
import crypto from "crypto";
import jwt from "jsonwebtoken";

const { mockPrisma, mockSettingsService, mockBroadcast } = vi.hoisted(() => {
  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "t1"
          ? { id: "t1", name: "Acme Corp", slug: "acme", currency: "INR", address: "123 HQ", phone: "9999999999", logoUrl: null, timezone: "Asia/Kolkata" }
          : null
      ),
      findFirst: vi.fn(async () => null),
    },
    tenantModule: {
      findMany: vi.fn(async () => []),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async () => null),
    },
    userPermissionOverride: {
      findMany: vi.fn(async () => []),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "u-valid"
          ? {
              id: "u-valid",
              email: "alice@acme.com",
              profile: { tenantId: "t1", fullName: "Alice" },
              roles: [{ role: "hr_admin", tenantId: "t1" }],
            }
          : null
      ),
    },
    deviceSession: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "sess-valid"
          ? {
              id: "sess-valid",
              userId: "u-valid",
              tenantId: "t1",
              revoked: false,
              expiresAt: new Date(Date.now() + 3600_000),
            }
          : null
      ),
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
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        tenantId: "t1",
        proposalNo: "SP-2026-12-001",
        clientName: "Globex",
        ...data,
      })),
    },
    cmsPage: {
      findUnique: vi.fn(async () => null),
    },
    hrMailTemplate: {
      findMany: vi.fn(async () => []),
    },
    employeeExit: {
      count: vi.fn(async () => 0),
      findMany: vi.fn(async () => []),
    },
    jobCategory: {
      create: vi.fn(async ({ data }: any) => ({ id: "jc-1", ...data })),
    },
    statutoryRule: {
      findMany: vi.fn(async () => []),
    },
    shiftDefinition: {
      create: vi.fn(async ({ data }: any) => ({ id: "sh-1", ...data })),
    },
    okrCycle: {
      create: vi.fn(async ({ data }: any) => ({ id: "cyc-1", ...data })),
    },
    payrollRun: {
      findFirst: vi.fn(async () => null),
    },
    payslip: {
      findMany: vi.fn(async () => []),
    },
    employee: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
  };

  return {
    mockPrisma: dbOps,
    mockSettingsService: {
      getGroup: vi.fn(async () => ({ values: {}, sources: {}, mediaUrls: {} })),
    },
    mockBroadcast: vi.fn(),
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../services/settings/settings.service", () => ({
  SettingsService: mockSettingsService,
  encryptSecret: vi.fn((v: string) => ({ ciphertext: v, iv: "iv", authTag: "tag" })),
  decryptSecret: vi.fn((c: string) => c),
}));
vi.mock("../services/workspace-policy.service", () => ({
  getWorkspacePolicy: vi.fn(async () => ({ active: true })),
  assertWorkspaceActive: vi.fn(() => undefined),
}));
vi.mock("../services/device-session.service", () => ({
  touchSession: vi.fn(async () => undefined),
}));
vi.mock("../services/tenant-ip-restriction.service", () => ({
  checkTenantIpAccess: vi.fn(async () => ({ allowed: true, clientIp: "127.0.0.1" })),
}));
vi.mock("../services/ledger-posting.service", () => ({
  autoPostSaleToLedger: vi.fn(async () => ({})),
  autoPostCustomerPaymentToLedger: vi.fn(async () => ({})),
  PeriodPostingError: class extends Error {},
}));
vi.mock("../services/proposal-pdf.service", () => ({
  generateSalesProposalPdf: vi.fn(async () => Buffer.from("%PDF-1.4\n%MockProposalPDF\n")),
}));
vi.mock("../socket", () => ({
  broadcastToTenant: mockBroadcast,
  getIO: vi.fn(() => null),
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    if (!req.tenantId && req.user?.tenantId) req.tenantId = req.user.tenantId;
    next();
  },
}));
vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

import {
  requireAuth,
  invalidateAuthCache,
  isQueryTokenAllowedRequest,
} from "../middleware/auth";
import {
  HR_ADMIN_ROLE_TOKENS,
  isHrOrAdminUser,
  requireHrOrAdmin,
} from "../middleware/hr-rbac.middleware";
import { invoicesRouter } from "../routes/invoices.routes";
import { crmRouter } from "../routes/crm.routes";
import { hrMailTemplatesRouter } from "../routes/hr-mail-templates.routes";
import { offboardingRouter } from "../routes/offboarding.routes";
import { hrRecruitmentRouter } from "../routes/hr-recruitment.routes";
import { payrollPhase1Router } from "../routes/payroll-phase1.routes";
import { paydeskPayrollRouter } from "../routes/paydesk-payroll.routes";
import { shiftsRouter } from "../routes/shifts.routes";
import { signInvoiceOrderBinding } from "../lib/invoice-payment-binding";
import { generateProposalShareToken } from "../services/sales-proposal.service";
import { ChatService } from "../services/chat.service";
import {
  buildVerificationPayload,
  verifyDigitalIdToken,
} from "../services/digital-id-wallet.service";
import { VapidService } from "../services/vapid.service";
import {
  CryptoConfigurationError,
  timingSafeEqualHex,
  getLegacyFileSigningSecrets,
  getChatAttachmentSigningSecret,
  getDigitalIdSigningSecret,
  getVapidFallbackSeed,
} from "../lib/crypto-config";

async function sendRequest(
  app: express.Express,
  method: string,
  path: string,
  options?: { body?: any; headers?: Record<string, string> }
): Promise<{ status: number; body: any; text: string; headers: http.IncomingHttpHeaders }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload = options?.body !== undefined ? JSON.stringify(options.body) : undefined;

  try {
    const res = await new Promise<{ status: number; text: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: {
            ...(payload
              ? { "content-type": "application/json", "content-length": String(Buffer.byteLength(payload)) }
              : {}),
            ...(options?.headers || {}),
          },
        },
        (response) => {
          let data = "";
          response.on("data", (chunk) => (data += chunk));
          response.on("end", () =>
            resolve({ status: response.statusCode || 0, text: data, headers: response.headers })
          );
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
    return { status: res.status, body: parsed, text: res.text, headers: res.headers };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function buildApp(mountPath: string, router: express.Router, preMiddleware?: express.RequestHandler) {
  const app = express();
  app.use(express.json());
  if (preMiddleware) app.use(preMiddleware);
  app.use(mountPath, router);
  return app;
}

const TEST_JWT_SECRET = "phase3-vitest-jwt-secret-minimum-32-chars-ok!!";

function makeValidJwt(overrides: Record<string, any> = {}): string {
  return jwt.sign(
    {
      userId: "u-valid",
      email: "alice@acme.com",
      tenantId: "t1",
      sessionId: "sess-valid",
      roles: ["hr_admin"],
      ...overrides,
    },
    TEST_JWT_SECRET,
    { expiresIn: "1h" }
  );
}

describe("Wave 2 — Backend P2 Security Hardening Regressions", () => {
  const origEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    invalidateAuthCache();
    VapidService.resetCache();
    process.env = { ...origEnv };
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
  });

  afterEach(() => {
    process.env = { ...origEnv };
    globalThis.fetch = origFetch;
    VapidService.resetCache();
  });

  // =========================================================================
  // WAVE 2.1: Razorpay orderId binding to exact sale.id + remaining amount
  // =========================================================================
  describe("Wave 2.1: Public invoice Razorpay orderId -> sale.id + amount binding", () => {
    it("rejects cross-invoice orderId replay (₹1 order for Invoice A cannot pay ₹100,000 Invoice B)", async () => {
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_wave21";

      mockPrisma.sale.findFirst.mockResolvedValue({
        id: "sale-B",
        tenantId: "t1",
        invoiceNo: "INV-B-100K",
        total: 100000,
        paidAmount: 0,
        subtotal: 84745.76,
        totalTax: 15254.24,
        paymentStatus: "unpaid",
      });

      // DB shows order_cheap_A was created for sale-A for ₹1
      mockPrisma.paymentGatewayTransaction.findFirst.mockResolvedValue({
        id: "pgtx-A",
        tenantId: "t1",
        saleId: "sale-A",
        provider: "razorpay",
        providerOrderId: "order_cheap_A",
        providerPaymentId: null,
        amount: 1,
        currency: "INR",
        status: "created",
      });

      const validSigForOrderA = crypto
        .createHmac("sha256", "rzp_test_secret_wave21")
        .update("order_cheap_A|pay_cheap_A")
        .digest("hex");

      const app = buildApp("/api/invoices", invoicesRouter);
      const res = await sendRequest(app, "POST", "/api/invoices/public/INV-B-100K/pay", {
        body: {
          razorpay_order_id: "order_cheap_A",
          razorpay_payment_id: "pay_cheap_A",
          razorpay_signature: validSigForOrderA,
        },
      });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe("ORDER_INVOICE_MISMATCH");
      expect(mockPrisma.sale.update).not.toHaveBeenCalled();
    });

    it("rejects amount mismatch (₹1 order bound to Invoice B cannot settle ₹100,000 due)", async () => {
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_wave21";
      mockPrisma.sale.findFirst.mockResolvedValue({
        id: "sale-B",
        tenantId: "t1",
        invoiceNo: "INV-B-100K",
        total: 100000,
        paidAmount: 0,
        subtotal: 100000,
        totalTax: 0,
        paymentStatus: "unpaid",
      });
      mockPrisma.paymentGatewayTransaction.findFirst.mockResolvedValue({
        id: "pgtx-underpaid",
        tenantId: "t1",
        saleId: "sale-B",
        provider: "razorpay",
        providerOrderId: "order_underpaid",
        providerPaymentId: null,
        amount: 1,
        currency: "INR",
        status: "created",
      });

      const sig = crypto
        .createHmac("sha256", "rzp_test_secret_wave21")
        .update("order_underpaid|pay_underpaid")
        .digest("hex");

      const app = buildApp("/api/invoices", invoicesRouter);
      const res = await sendRequest(app, "POST", "/api/invoices/public/INV-B-100K/pay", {
        body: {
          razorpay_order_id: "order_underpaid",
          razorpay_payment_id: "pay_underpaid",
          razorpay_signature: sig,
        },
      });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe("ORDER_AMOUNT_MISMATCH");
      expect(mockPrisma.sale.update).not.toHaveBeenCalled();
    });

    it("fails closed when orderId has valid Razorpay signature but NO DB record, NO binding token, and NO Razorpay API lookup", async () => {
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_wave21";
      mockPrisma.sale.findFirst.mockResolvedValue({
        id: "sale-B",
        tenantId: "t1",
        invoiceNo: "INV-B-100K",
        total: 100000,
        paidAmount: 0,
        paymentStatus: "unpaid",
      });
      mockPrisma.paymentGatewayTransaction.findFirst.mockResolvedValue(null);

      const sig = crypto
        .createHmac("sha256", "rzp_test_secret_wave21")
        .update("order_unbound|pay_unbound")
        .digest("hex");

      const app = buildApp("/api/invoices", invoicesRouter);
      const res = await sendRequest(app, "POST", "/api/invoices/public/INV-B-100K/pay", {
        body: {
          razorpay_order_id: "order_unbound",
          razorpay_payment_id: "pay_unbound",
          razorpay_signature: sig,
        },
      });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe("ORDER_BINDING_REQUIRED");
      expect(mockPrisma.sale.update).not.toHaveBeenCalled();
    });

    it("rejects tampered/foreign orderBindingToken, blocks replay, and succeeds for legitimate create-order -> pay flow", async () => {
      process.env.RAZORPAY_KEY_ID = "rzp_test_key_id";
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_wave21";

      // Partially paid invoice: total 10,000, paid 2,500 => remaining due 7,500 (750,000 paise)
      const sale = {
        id: "sale-partial",
        tenantId: "t1",
        invoiceNo: "INV-PART-7500",
        total: 10000,
        paidAmount: 2500,
        subtotal: 10000,
        totalTax: 0,
        paymentStatus: "partial",
        tenant: { currency: "INR" },
      };
      mockPrisma.sale.findFirst.mockResolvedValue(sale);

      globalThis.fetch = vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id: "order_legit_7500",
          amount: 750000,
          currency: "INR",
          notes: { tenantId: "t1", saleId: "sale-partial", invoiceNo: "INV-PART-7500" },
        }),
      })) as any;

      const app = buildApp("/api/invoices", invoicesRouter);

      // 1. Create bound checkout order
      const createRes = await sendRequest(app, "POST", "/api/invoices/public/INV-PART-7500/create-order");
      expect(createRes.status).toBe(201);
      expect(createRes.body.orderId).toBe("order_legit_7500");
      expect(createRes.body.amount).toBe(7500);
      expect(createRes.body.amountPaise).toBe(750000);
      expect(createRes.body.orderBindingToken).toBeTruthy();
      expect(mockPrisma.paymentGatewayTransaction.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            tenantId: "t1",
            saleId: "sale-partial",
            providerOrderId: "order_legit_7500",
            amount: 7500,
          }),
        })
      );

      // 2. Foreign binding token (signed for sale-OTHER) must be rejected
      const foreignToken = signInvoiceOrderBinding({
        tenantId: "t1",
        saleId: "sale-OTHER",
        orderId: "order_legit_7500",
        amountPaise: 750000,
        currency: "INR",
      });
      const validSig = crypto
        .createHmac("sha256", "rzp_test_secret_wave21")
        .update("order_legit_7500|pay_legit_1")
        .digest("hex");

      const foreignRes = await sendRequest(app, "POST", "/api/invoices/public/INV-PART-7500/pay", {
        body: {
          razorpay_order_id: "order_legit_7500",
          razorpay_payment_id: "pay_legit_1",
          razorpay_signature: validSig,
          orderBindingToken: foreignToken,
        },
      });
      expect(foreignRes.status).toBe(403);
      expect(foreignRes.body.code).toBe("ORDER_INVOICE_MISMATCH");

      // 3. Tampered binding token (even with trailing non-hex chars) must be rejected
      const tamperedRes = await sendRequest(app, "POST", "/api/invoices/public/INV-PART-7500/pay", {
        body: {
          razorpay_order_id: "order_legit_7500",
          razorpay_payment_id: "pay_legit_1",
          razorpay_signature: validSig,
          orderBindingToken: `${createRes.body.orderBindingToken}tampered`,
        },
      });
      expect(tamperedRes.status).toBe(403);
      expect(tamperedRes.body.code).toBe("INVALID_ORDER_BINDING");

      // 4. Legitimate payment with valid signature + valid orderBindingToken -> 200
      const okRes = await sendRequest(app, "POST", "/api/invoices/public/INV-PART-7500/pay", {
        body: {
          razorpay_order_id: "order_legit_7500",
          razorpay_payment_id: "pay_legit_1",
          razorpay_signature: validSig,
          orderBindingToken: createRes.body.orderBindingToken,
        },
      });
      expect(okRes.status).toBe(200);
      expect(okRes.body.success).toBe(true);
      expect(mockPrisma.sale.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "sale-partial" },
          data: expect.objectContaining({
            paymentStatus: "paid",
            payments: {
              create: expect.objectContaining({
                amount: 7500,
                referenceNo: "pay_legit_1",
              }),
            },
          }),
        })
      );

      // 5. Already-settled orderId cannot be replayed -> 409 ORDER_ALREADY_SETTLED
      mockPrisma.paymentGatewayTransaction.findFirst.mockResolvedValueOnce({
        id: "pgtx-settled",
        tenantId: "t1",
        saleId: "sale-partial",
        provider: "razorpay",
        providerOrderId: "order_legit_7500",
        providerPaymentId: "pay_legit_1",
        amount: 7500,
        currency: "INR",
        status: "captured",
      });
      const replaySig = crypto
        .createHmac("sha256", "rzp_test_secret_wave21")
        .update("order_legit_7500|pay_legit_2")
        .digest("hex");
      const replayRes = await sendRequest(app, "POST", "/api/invoices/public/INV-PART-7500/pay", {
        body: {
          razorpay_order_id: "order_legit_7500",
          razorpay_payment_id: "pay_legit_2",
          razorpay_signature: replaySig,
          orderBindingToken: createRes.body.orderBindingToken,
        },
      });
      expect(replayRes.status).toBe(409);
      expect(replayRes.body.code).toBe("ORDER_ALREADY_SETTLED");
    });

    it("verifies Razorpay Orders API lookup fallback and rejects foreign/underpaid orders returned by Razorpay", async () => {
      process.env.RAZORPAY_KEY_ID = "rzp_test_key_id";
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_wave21";
      mockPrisma.sale.findFirst.mockResolvedValue({
        id: "sale-B",
        tenantId: "t1",
        invoiceNo: "INV-B-5000",
        total: 5000,
        paidAmount: 0,
        subtotal: 5000,
        totalTax: 0,
        paymentStatus: "unpaid",
      });
      mockPrisma.paymentGatewayTransaction.findFirst.mockResolvedValue(null);

      const sig = crypto
        .createHmac("sha256", "rzp_test_secret_wave21")
        .update("order_api_check|pay_api_1")
        .digest("hex");

      const app = buildApp("/api/invoices", invoicesRouter);

      // Razorpay reports order was for sale-A (₹1) -> 403 ORDER_INVOICE_MISMATCH
      globalThis.fetch = vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id: "order_api_check",
          amount: 100,
          notes: { tenantId: "t1", saleId: "sale-A" },
        }),
      })) as any;

      const mismatchRes = await sendRequest(app, "POST", "/api/invoices/public/INV-B-5000/pay", {
        body: {
          razorpay_order_id: "order_api_check",
          razorpay_payment_id: "pay_api_1",
          razorpay_signature: sig,
        },
      });
      expect(mismatchRes.status).toBe(403);
      expect(mismatchRes.body.code).toBe("ORDER_INVOICE_MISMATCH");

      // Razorpay reports order matches sale-B AND exact 500,000 paise -> 200
      globalThis.fetch = vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id: "order_api_check",
          amount: 500000,
          notes: { tenantId: "t1", saleId: "sale-B" },
        }),
      })) as any;

      const okRes = await sendRequest(app, "POST", "/api/invoices/public/INV-B-5000/pay", {
        body: {
          razorpay_order_id: "order_api_check",
          razorpay_payment_id: "pay_api_1",
          razorpay_signature: sig,
        },
      });
      expect(okRes.status).toBe(200);
      expect(okRes.body.success).toBe(true);
    });
  });

  // =========================================================================
  // WAVE 2.2: Restrict ?token= query-param JWT acceptance
  // =========================================================================
  describe("Wave 2.2: Restrict ?token= query-string JWT to allowlisted download/media/PDF/SSE paths", () => {
    it("rejects ?token= on standard JSON API endpoints, mutations, and path traversal attempts", async () => {
      const app = express();
      app.use(express.json());
      app.all("*", requireAuth, (_req, res) => res.json({ ok: true }));

      const token = makeValidJwt();

      for (const path of [
        `/api/employees?token=${token}`,
        `/api/hr/employees?token=${token}`,
        `/api/crm/leads?token=${token}`,
        `/api/payroll/runs?token=${token}`,
        `/api/auth/me?token=${token}`,
        `/api/billing/preview?token=${token}`,
        `/api/employees/%2e%2e/v1/files/f1/stream?token=${token}`,
      ]) {
        const res = await sendRequest(app, "GET", path);
        expect(res.status, `Expected 401 for ${path}`).toBe(401);
        expect(res.body.code).toBe("QUERY_TOKEN_NOT_ALLOWED");
      }

      const postRes = await sendRequest(app, "POST", `/api/v1/files/f1/download?token=${token}`);
      expect(postRes.status).toBe(401);
      expect(postRes.body.code).toBe("QUERY_TOKEN_NOT_ALLOWED");

      expect(
        isQueryTokenAllowedRequest({
          method: "GET",
          originalUrl: "/api/employees/../v1/files/f1/stream?token=x",
          baseUrl: "",
          path: "",
          url: "",
        })
      ).toBe(false);

      const bearerRes = await sendRequest(app, "GET", "/api/employees", {
        headers: { authorization: `Bearer ${token}` },
      });
      expect(bearerRes.status).toBe(200);
      expect(bearerRes.body.ok).toBe(true);
    });

    it("accepts ?token= on explicit allowlisted download, media stream, PDF, certificate preview, and SSE paths", async () => {
      const app = express();
      app.use(express.json());
      app.get("*", requireAuth, (_req, res) => res.json({ ok: true }));

      const token = makeValidJwt();

      const allowedPaths = [
        `/api/v1/files/file-123/stream?inline=true&token=${token}`,
        `/api/files/file-123/download?token=${token}`,
        `/api/documents/doc-9/stream?token=${token}`,
        `/api/payroll/statutory/filings/fil-1/download?token=${token}`,
        `/api/payroll/disbursement/batches/bat-1/download?token=${token}`,
        `/api/certificate-studio/branding/asset-1/preview?token=${token}`,
        `/api/certificate-studio/signatories/sig-1/signature-preview?token=${token}`,
        `/api/invoices/inv-1/pdf?token=${token}`,
        `/api/crm/proposals/prop-1/pdf?token=${token}`,
        `/api/chat/attachments/media-1/download?token=${token}`,
        `/api/notifications/stream?token=${token}`,
      ];

      for (const path of allowedPaths) {
        const res = await sendRequest(app, "GET", path);
        expect(res.status, `Expected 200 for allowlisted path ${path}`).toBe(200);
        expect(res.body.ok).toBe(true);
      }
    });
  });

  // =========================================================================
  // WAVE 2.3: Harden Public CRM Proposal endpoints
  // =========================================================================
  describe("Wave 2.3: Harden Public CRM Proposal & Quotation endpoints", () => {
    const draftProposal = {
      id: "prop-draft-1",
      tenantId: "t1",
      proposalNo: "SP-2026-12-001",
      title: "Confidential Draft Quote",
      clientName: "Globex",
      clientEmail: "buyer@globex.com",
      status: "draft",
      amount: 50000,
      items: [],
      terms: "Net 30",
      notes: "",
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-01T00:00:00Z"),
      tenant: { id: "t1", name: "Acme Corp", logoUrl: null, address: "HQ", phone: "123", currency: "INR", timezone: "Asia/Kolkata" },
    };

    const sentProposal = {
      ...draftProposal,
      id: "prop-sent-1",
      proposalNo: "SP-2026-12-002",
      title: "Official Sent Proposal",
      status: "sent",
    };

    it("blocks unauthenticated access to draft proposals on GET, /pdf, and POST /respond even with a share token", async () => {
      mockPrisma.crmProposal.findUnique.mockResolvedValue(draftProposal);
      const draftToken = generateProposalShareToken("t1", draftProposal.id);
      const app = buildApp("/api/crm", crmRouter);

      const getNoTok = await sendRequest(app, "GET", `/api/crm/proposals/public/${draftProposal.id}`);
      expect(getNoTok.status).toBe(403);
      expect(getNoTok.body.code).toBe("PROPOSAL_DRAFT_RESTRICTED");

      const getWithTok = await sendRequest(app, "GET", `/api/crm/proposals/public/${draftProposal.id}?token=${draftToken}`);
      expect(getWithTok.status).toBe(403);
      expect(getWithTok.body.code).toBe("PROPOSAL_DRAFT_RESTRICTED");

      const pdfWithTok = await sendRequest(app, "GET", `/api/crm/quotations/public/${draftProposal.id}/pdf?token=${draftToken}`);
      expect(pdfWithTok.status).toBe(403);
      expect(pdfWithTok.body.code).toBe("PROPOSAL_DRAFT_RESTRICTED");

      const respWithTok = await sendRequest(app, "POST", `/api/crm/proposals/public/${draftProposal.id}/respond?token=${draftToken}`, {
        body: { action: "accept", signatureName: "Attacker" },
      });
      expect(respWithTok.status).toBe(403);
      expect(respWithTok.body.code).toBe("PROPOSAL_DRAFT_RESTRICTED");
      expect(mockPrisma.crmProposal.update).not.toHaveBeenCalled();
    });

    it("requires valid HMAC share token or same-tenant session on sent proposals and allows valid callers", async () => {
      mockPrisma.crmProposal.findUnique.mockResolvedValue(sentProposal);
      const validToken = generateProposalShareToken("t1", sentProposal.id);
      const app = buildApp("/api/crm", crmRouter);

      // 1. Missing token -> 403
      const noToken = await sendRequest(app, "GET", `/api/crm/proposals/public/${sentProposal.id}`);
      expect(noToken.status).toBe(403);
      expect(noToken.body.code).toBe("PROPOSAL_TOKEN_REQUIRED");

      // 2. Forged token (and trailing-garbage hex token) -> 403
      const forged = await sendRequest(app, "GET", `/api/crm/proposals/public/${sentProposal.id}?token=${validToken}zzz`);
      expect(forged.status).toBe(403);
      expect(forged.body.code).toBe("PROPOSAL_TOKEN_REQUIRED");

      // 3. Cross-tenant authenticated user (t2) without share token -> 403
      const foreignJwt = jwt.sign(
        { userId: "u-other", tenantId: "t2", roles: ["tenant_admin"] },
        TEST_JWT_SECRET,
        { expiresIn: "1h" }
      );
      const crossTenant = await sendRequest(app, "GET", `/api/crm/proposals/public/${sentProposal.id}`, {
        headers: { authorization: `Bearer ${foreignJwt}` },
      });
      expect(crossTenant.status).toBe(403);
      expect(crossTenant.body.code).toBe("PROPOSAL_TOKEN_REQUIRED");

      // 4. Valid ?token= on GET -> 200
      const okQuery = await sendRequest(app, "GET", `/api/crm/proposals/public/${sentProposal.id}?token=${validToken}`);
      expect(okQuery.status).toBe(200);
      expect(okQuery.body.success).toBe(true);
      expect(okQuery.body.proposal.id).toBe(sentProposal.id);

      // 5. Valid x-proposal-token header on /pdf -> 200 PDF
      const okPdf = await sendRequest(app, "GET", `/api/crm/quotations/public/${sentProposal.id}/pdf`, {
        headers: { "x-proposal-token": validToken },
      });
      expect(okPdf.status).toBe(200);
      expect(okPdf.headers["content-type"]).toContain("application/pdf");

      // 6. Valid x-proposal-token header on POST /respond -> 200
      const okRespond = await sendRequest(app, "POST", `/api/crm/proposals/public/${sentProposal.id}/respond`, {
        headers: { "x-proposal-token": validToken },
        body: { action: "accept", signatureName: "Jane Buyer" },
      });
      expect(okRespond.status).toBe(200);
      expect(okRespond.body.success).toBe(true);
      expect(okRespond.body.status).toBe("accepted");

      // 7. Authenticated same-tenant session can preview even draft proposals,
      //    while 2fa-login MFA tokens and sessionless JWTs are rejected (1:1 parity with requireAuth)
      mockPrisma.crmProposal.findUnique.mockResolvedValue(draftProposal);

      const mfaLoginJwt = makeValidJwt({ tenantId: "t1", purpose: "2fa-login" });
      const mfaDraftRes = await sendRequest(app, "GET", `/api/crm/proposals/public/${draftProposal.id}`, {
        headers: { authorization: `Bearer ${mfaLoginJwt}` },
      });
      expect(mfaDraftRes.status).toBe(403);
      expect(mfaDraftRes.body.code).toBe("PROPOSAL_DRAFT_RESTRICTED");

      const sessionlessJwt = jwt.sign(
        { userId: "u-valid", email: "alice@acme.com", tenantId: "t1", roles: ["hr_admin"] },
        TEST_JWT_SECRET,
        { expiresIn: "1h" }
      );
      const sessionlessDraftRes = await sendRequest(app, "GET", `/api/crm/proposals/public/${draftProposal.id}`, {
        headers: { authorization: `Bearer ${sessionlessJwt}` },
      });
      expect(sessionlessDraftRes.status).toBe(403);
      expect(sessionlessDraftRes.body.code).toBe("PROPOSAL_DRAFT_RESTRICTED");

      const sameTenantJwt = makeValidJwt({ tenantId: "t1" });
      const sameTenantDraft = await sendRequest(app, "GET", `/api/crm/proposals/public/${draftProposal.id}`, {
        headers: { authorization: `Bearer ${sameTenantJwt}` },
      });
      expect(sameTenantDraft.status).toBe(200);
      expect(sameTenantDraft.body.proposal.id).toBe(draftProposal.id);
    });

    it("returns shareToken and publicUrl from authenticated GET /proposals/:id", async () => {
      mockPrisma.crmProposal.findFirst.mockResolvedValue(sentProposal);
      const app = buildApp("/api/crm", crmRouter);
      const jwtToken = makeValidJwt({ tenantId: "t1" });

      const res = await sendRequest(app, "GET", `/api/crm/proposals/${sentProposal.id}`, {
        headers: { authorization: `Bearer ${jwtToken}`, origin: "https://acme.masterhrms.com" },
      });
      expect(res.status).toBe(200);
      const expectedToken = generateProposalShareToken("t1", sentProposal.id);
      expect(res.body.shareToken).toBe(expectedToken);
      expect(res.body.publicUrl).toBe(
        `https://acme.masterhrms.com/portal/proposals/${sentProposal.id}?token=${expectedToken}`
      );
      expect(res.body.proposal.shareToken).toBe(expectedToken);
      expect(res.body.proposal.publicUrl).toBe(res.body.publicUrl);
    });
  });

  // =========================================================================
  // WAVE 2.4: Narrow global HR_ADMIN_ROLE_TOKENS & router-scoped allowedRoles
  // =========================================================================
  describe("Wave 2.4: Narrowed HR_ADMIN_ROLE_TOKENS prevents cross-domain RBAC bypass", () => {
    it("excludes manager, recruiter, and payroll_admin from global HR_ADMIN_ROLE_TOKENS", () => {
      expect(HR_ADMIN_ROLE_TOKENS).not.toContain("manager");
      expect(HR_ADMIN_ROLE_TOKENS).not.toContain("recruiter");
      expect(HR_ADMIN_ROLE_TOKENS).not.toContain("payroll_admin");
      expect(HR_ADMIN_ROLE_TOKENS).toContain("hr_admin");
      expect(HR_ADMIN_ROLE_TOKENS).toContain("tenant_admin");

      for (const scopedRole of ["manager", "recruiter", "payroll_admin"]) {
        const fakeReq = { user: { userId: "u1", tenantId: "t1", roles: [scopedRole], permissions: [] } } as any;
        expect(isHrOrAdminUser(fakeReq)).toBe(false);
        expect(isHrOrAdminUser(fakeReq, [], [scopedRole])).toBe(true);
      }
    });

    it("blocks recruiter, payroll_admin, and manager on strict HR-admin routers while preserving legitimate domain access", async () => {
      let currentUser: any = null;
      const injectUser: express.RequestHandler = (req: any, _res, next) => {
        req.user = currentUser;
        req.tenantId = currentUser?.tenantId;
        next();
      };

      const mailTemplatesApp = buildApp("/api/hr/mail-templates", hrMailTemplatesRouter, injectUser);
      const offboardingApp = buildApp("/api/offboarding", offboardingRouter, injectUser);
      const recruitmentApp = buildApp("/api/hr/recruitment", hrRecruitmentRouter, injectUser);
      const payrollPhase1App = buildApp("/api/payroll", payrollPhase1Router, injectUser);
      const paydeskApp = buildApp("/api/v1/payroll/suite", paydeskPayrollRouter, injectUser);
      const shiftsApp = buildApp("/api/shifts", shiftsRouter, injectUser);

      // 1. Recruiter: DENIED on mail-templates, offboarding, payroll; ALLOWED on recruitment
      currentUser = { userId: "u-rec", tenantId: "t1", roles: ["recruiter"], permissions: [] };
      expect((await sendRequest(mailTemplatesApp, "GET", "/api/hr/mail-templates")).status).toBe(403);
      expect((await sendRequest(offboardingApp, "GET", "/api/offboarding/exits")).status).toBe(403);
      expect((await sendRequest(payrollPhase1App, "GET", "/api/payroll/rules")).status).toBe(403);
      expect((await sendRequest(paydeskApp, "POST", "/api/v1/payroll/suite/runs/r1/remind-unopened", { body: {} })).status).toBe(403);
      expect((await sendRequest(recruitmentApp, "POST", "/api/hr/recruitment/job-categories", { body: { name: "Engineering" } })).status).toBe(201);

      // 2. Payroll Admin: DENIED on mail-templates, offboarding, recruitment mutations; ALLOWED on payroll
      currentUser = { userId: "u-pay", tenantId: "t1", roles: ["payroll_admin"], permissions: [] };
      expect((await sendRequest(mailTemplatesApp, "GET", "/api/hr/mail-templates")).status).toBe(403);
      expect((await sendRequest(offboardingApp, "GET", "/api/offboarding/exits")).status).toBe(403);
      expect((await sendRequest(recruitmentApp, "POST", "/api/hr/recruitment/job-categories", { body: { name: "Sales" } })).status).toBe(403);
      expect((await sendRequest(payrollPhase1App, "GET", "/api/payroll/rules")).status).toBe(200);

      // 3. Manager: DENIED on mail-templates, offboarding, payroll; ALLOWED on shifts
      currentUser = { userId: "u-mgr", tenantId: "t1", roles: ["manager"], permissions: [] };
      expect((await sendRequest(mailTemplatesApp, "GET", "/api/hr/mail-templates")).status).toBe(403);
      expect((await sendRequest(offboardingApp, "GET", "/api/offboarding/exits")).status).toBe(403);
      expect((await sendRequest(payrollPhase1App, "GET", "/api/payroll/rules")).status).toBe(403);
      const shiftRes = await sendRequest(shiftsApp, "POST", "/api/shifts", {
        body: { name: "Evening", code: "EVE", startTime: "14:00", endTime: "22:00" },
      });
      expect(shiftRes.status).not.toBe(403);

      // 4. HR Admin: ALLOWED on strict HR-admin routers
      currentUser = { userId: "u-hr", tenantId: "t1", roles: ["hr_admin"], permissions: [] };
      expect((await sendRequest(offboardingApp, "GET", "/api/offboarding/exits")).status).toBe(200);

      // 5. requireHrOrAdmin respects allowedRoles explicitly
      const mw = requireHrOrAdmin({ allowedRoles: ["recruiter"] });
      let passed = false;
      mw({ method: "POST", path: "/x", user: { roles: ["recruiter"] } } as any, { status: () => ({ json: () => {} }) } as any, () => {
        passed = true;
      });
      expect(passed).toBe(true);
    });
  });

  // =========================================================================
  // WAVE 2.5: Eliminate hardcoded fallback crypto seeds in production
  // =========================================================================
  describe("Wave 2.5: Fail-closed production crypto secrets (zero hardcoded fallbacks)", () => {
    const sampleDigitalId = {
      tenantId: "t1",
      tenantName: "Acme Corp",
      employeeId: "emp-1",
      employeeCode: "EMP001",
      fullName: "Alice Doe",
      designation: "Engineer",
      department: "R&D",
      email: "alice@acme.com",
      status: "active",
      publicBaseUrl: "https://acme.masterhrms.com",
    };

    it("fails closed in NODE_ENV=production when chat, digital-id, and VAPID secrets are missing, short, or malformed", () => {
      process.env.NODE_ENV = "production";
      delete process.env.JWT_SECRET;
      delete process.env.SESSION_SECRET;
      delete process.env.CHAT_SIGNING_SECRET;
      delete process.env.DIGITAL_ID_SIGNING_SECRET;
      delete process.env.VAPID_PRIVATE_KEY;
      delete process.env.VAPID_PUBLIC_KEY;
      delete process.env.VAPID_SEED;
      VapidService.resetCache();

      // 1. ChatService attachment signing fails closed
      expect(() => getChatAttachmentSigningSecret()).toThrow(CryptoConfigurationError);
      expect(() =>
        ChatService.signAttachmentDownloadUrl({ mediaId: "m1", tenantId: "t1", userId: "u1" })
      ).toThrow(CryptoConfigurationError);

      // 2. Digital ID wallet token signing & verification fail closed
      expect(() => getDigitalIdSigningSecret()).toThrow(CryptoConfigurationError);
      expect(() => buildVerificationPayload(sampleDigitalId)).toThrow(CryptoConfigurationError);
      expect(() => verifyDigitalIdToken("abc.def")).toThrow(CryptoConfigurationError);

      // 3. VapidService fails closed when VAPID_PRIVATE_KEY and JWT_SECRET are unset
      expect(() => getVapidFallbackSeed()).toThrow(CryptoConfigurationError);
      expect(() => VapidService.getVapidKeys()).toThrow(CryptoConfigurationError);

      // 4. Short (< 32 char) secret ALSO fails closed in production
      process.env.JWT_SECRET = "too-short-prod-secret";
      VapidService.resetCache();
      expect(() => getChatAttachmentSigningSecret()).toThrow(CryptoConfigurationError);
      expect(() => getDigitalIdSigningSecret()).toThrow(CryptoConfigurationError);
      expect(() => VapidService.getVapidKeys()).toThrow(CryptoConfigurationError);

      // 5. Malformed VAPID_PRIVATE_KEY in production MUST fail closed
      process.env.JWT_SECRET = "prod-super-strong-jwt-secret-with-plenty-of-entropy-2026!";
      process.env.VAPID_PRIVATE_KEY = "short_invalid_key";
      VapidService.resetCache();
      expect(() => VapidService.getVapidKeys()).toThrow(CryptoConfigurationError);
      delete process.env.VAPID_PRIVATE_KEY;

      // 6. Legacy file signing secrets MUST NOT include hardcoded static dev strings in production
      const prodLegacySecrets = getLegacyFileSigningSecrets();
      expect(prodLegacySecrets).not.toContain("local-storage-secret-signing-key");
      expect(prodLegacySecrets).not.toContain("masterhrms-file-download-secret-signing-key");

      // 7. timingSafeEqualHex rejects trailing non-hex garbage
      const hex = crypto.createHash("sha256").update("test").digest("hex");
      expect(timingSafeEqualHex(hex, hex)).toBe(true);
      expect(timingSafeEqualHex(`${hex}tampered`, hex)).toBe(false);
    });

    it("succeeds in NODE_ENV=production when strong (>=32-char) secrets are configured", () => {
      process.env.NODE_ENV = "production";
      process.env.JWT_SECRET = "prod-super-strong-jwt-secret-with-plenty-of-entropy-2026!";
      delete process.env.VAPID_PRIVATE_KEY;
      delete process.env.VAPID_PUBLIC_KEY;
      VapidService.resetCache();

      const signedUrl = ChatService.signAttachmentDownloadUrl({
        mediaId: "m1",
        tenantId: "t1",
        userId: "u1",
      });
      expect(signedUrl).toContain("sig=");

      const { verificationToken } = buildVerificationPayload(sampleDigitalId);
      const decoded = verifyDigitalIdToken(verificationToken);
      expect(decoded?.e).toBe("emp-1");

      const vapidKeys = VapidService.getVapidKeys();
      expect(vapidKeys.publicKey.length).toBeGreaterThan(60);
      expect(vapidKeys.privateKey.length).toBeGreaterThan(30);
    });

    it("preserves dev/test ergonomics when secrets are unset outside production", () => {
      process.env.NODE_ENV = "development";
      delete process.env.JWT_SECRET;
      delete process.env.SESSION_SECRET;
      delete process.env.CHAT_SIGNING_SECRET;
      delete process.env.DIGITAL_ID_SIGNING_SECRET;
      delete process.env.VAPID_PRIVATE_KEY;
      delete process.env.VAPID_PUBLIC_KEY;
      delete process.env.VAPID_SEED;
      VapidService.resetCache();

      expect(ChatService.signAttachmentDownloadUrl({ mediaId: "m1", tenantId: "t1", userId: "u1" })).toContain(
        "sig="
      );
      const { verificationToken } = buildVerificationPayload(sampleDigitalId);
      expect(verifyDigitalIdToken(verificationToken)?.c).toBe("EMP001");
      expect(VapidService.getVapidKeys().publicKey).toBeTruthy();
      expect(getLegacyFileSigningSecrets()).toContain("local-storage-secret-signing-key");
    });
  });
});
