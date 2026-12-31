import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";
import crypto from "crypto";
import jwt from "jsonwebtoken";

const {
  mockPrisma,
  mockSettingsService,
  mockCalendarSync,
  mockBroadcast,
} = vi.hoisted(() => {
  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "t1"
          ? { id: "t1", name: "Acme Corp", slug: "acme", currency: "INR", timezone: "Asia/Kolkata", logoUrl: null }
          : null
      ),
    },
    employee: {
      findFirst: vi.fn(async () => null),
    },
    expenseCategory: {
      count: vi.fn(async () => 1),
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
    },
    expenseClaim: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        tenantId: "t1",
        claimCode: "EXP-1001",
        title: "Flight Ticket",
        amount: 4500,
        ...data,
      })),
    },
    sale: {
      findFirst: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    salePayment: {
      findFirst: vi.fn(async () => null),
    },
    paymentGatewayTransaction: {
      findFirst: vi.fn(async () => null),
      upsert: vi.fn(async ({ create }: any) => ({ id: "pgtx-1", ...create })),
    },
    cmsPage: {
      findUnique: vi.fn(async () => null),
    },
    crmProposal: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        tenantId: "t1",
        proposalNo: "SP-2026-12-005",
        clientName: "Wayne Enterprises",
        ...data,
      })),
    },
    deviceSession: {
      findUnique: vi.fn(async () => null),
    },
    helpdeskTicket: {
      findUnique: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        tenantId: "t1",
        ticketCode: "TICK-4242",
        subject: "Original Subject",
        priority: "medium",
        status: "open",
        slaHours: 24,
        createdAt: new Date("2026-12-19T10:00:00Z"),
        employee: { id: "emp-owner", userId: "u-owner", department: { name: "IT" } },
        comments: [],
        ...data,
      })),
    },
    billingInvoice: {
      findFirst: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    subscriptionPlan: {
      findUnique: vi.fn(async () => ({
        id: "plan-pro",
        name: "Pro Plan",
        maxEmployees: 200,
        maxUsers: 200,
        storageLimitGb: 50,
      })),
    },
    tenantSubscription: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => ({ id: "sub-1", billingStartedAt: new Date("2026-01-01T00:00:00Z") })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
  };

  return {
    mockPrisma: dbOps,
    mockSettingsService: {
      getGroup: vi.fn(async () => ({ values: {}, sources: {}, mediaUrls: {} })),
    },
    mockCalendarSync: {
      upsertLinkedCalendarEvent: vi.fn(async () => undefined),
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
vi.mock("../services/audit.service", () => ({
  AuditService: {
    log: vi.fn(async () => undefined),
    logMutation: vi.fn(async () => undefined),
  },
}));
vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    publish: vi.fn(async () => undefined),
    createOutboxEvent: vi.fn(async () => undefined),
  },
}));
vi.mock("../services/ledger-posting.service", () => ({
  autoPostExpenseToLedger: vi.fn(async () => undefined),
  autoPostSaleToLedger: vi.fn(async () => undefined),
  autoPostCustomerPaymentToLedger: vi.fn(async () => undefined),
  PeriodPostingError: class extends Error {},
}));
vi.mock("../services/proposal-pdf.service", () => ({
  generateSalesProposalPdf: vi.fn(async () => Buffer.from("%PDF-1.4\n%ProposalMock\n")),
}));
vi.mock("../services/ecosystem/calendar-sync.service", () => ({
  CalendarSyncService: mockCalendarSync,
}));
vi.mock("../services/tenant-lifecycle-sync.service", () => ({
  syncTenantEntitlementsAndRoles: vi.fn(async () => undefined),
  invalidateTenantCaches: vi.fn(() => undefined),
}));
vi.mock("../services/invoice-engine.service", () => ({
  getAuthoritativeCanonicalInvoice: vi.fn(async () => null),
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

import { expensesRouter } from "../routes/expenses.routes";
import { invoicesRouter } from "../routes/invoices.routes";
import { crmRouter } from "../routes/crm.routes";
import { helpdeskRouter } from "../routes/helpdesk.routes";
import { handleRazorpayWebhook } from "../routes/billing.routes";
import { signInvoiceOrderBinding } from "../lib/invoice-payment-binding";
import { generateProposalShareToken } from "../services/sales-proposal.service";

const TEST_JWT_SECRET = "core-finance-crm-helpdesk-vitest-secret-32-chars!";

async function sendRequest(
  app: express.Express,
  method: string,
  path: string,
  options?: { body?: any; rawBody?: string; headers?: Record<string, string> }
): Promise<{ status: number; body: any; text: string; headers: http.IncomingHttpHeaders }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload =
    options?.rawBody !== undefined
      ? options.rawBody
      : options?.body !== undefined
        ? JSON.stringify(options.body)
        : undefined;

  try {
    const res = await new Promise<{ status: number; text: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: {
            ...(payload !== undefined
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
      if (payload !== undefined) req.write(payload);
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

function buildInjectedApp(mountPath: string, router: express.Router, getUser?: () => any, getResolvedTenant?: () => any) {
  const app = express();
  app.use(express.json());
  app.use((req: any, _res, next) => {
    const u = getUser?.();
    if (u) {
      req.user = u;
      req.tenantId = u.tenantId;
    }
    const rt = getResolvedTenant?.();
    if (rt) req.resolvedTenant = rt;
    next();
  });
  app.use(mountPath, router);
  return app;
}

describe("Core Domain — Finance Expenses, Public Invoices, CRM Proposals, Helpdesk & Billing Webhook", () => {
  const origEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...origEnv };
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
  });

  afterEach(() => {
    process.env = { ...origEnv };
    globalThis.fetch = origFetch;
  });

  // =========================================================================
  // 1. Expense Self-Approval Block & /claims/authorized-for-payroll Route Ordering
  // =========================================================================
  describe("Expense Anti-Self-Approval & /claims/authorized-for-payroll Route Ordering", () => {
    it("routes GET /claims/authorized-for-payroll BEFORE /claims/:id and enforces Payroll/Finance RBAC", async () => {
      let currentUser: any = null;
      const app = buildInjectedApp("/api/expenses", expensesRouter, () => currentUser);

      // Regular employee & manager denied with 403 (proving it does NOT fall through to /claims/:id -> 404)
      for (const deniedRole of ["employee", "manager"]) {
        currentUser = { userId: `u-${deniedRole}`, tenantId: "t1", roles: [deniedRole], permissions: [] };
        const res = await sendRequest(
          app,
          "GET",
          "/api/expenses/claims/authorized-for-payroll?periodMonth=12&periodYear=2026"
        );
        expect(res.status, `Role ${deniedRole} must receive 403, not 404`).toBe(403);
      }

      // Finance / Payroll admin gets authorized payroll claims aggregation
      currentUser = { userId: "u-fin", email: "fin@acme.com", tenantId: "t1", roles: ["finance_admin"], permissions: [] };
      mockPrisma.expenseClaim.findMany.mockResolvedValueOnce([
        { id: "c-1", claimCode: "EXP-1", amount: 3500, status: "finance_approved" },
        { id: "c-2", claimCode: "EXP-2", amount: 6500, status: "finance_approved" },
      ]);

      const okRes = await sendRequest(
        app,
        "GET",
        "/api/expenses/claims/authorized-for-payroll?periodMonth=12&periodYear=2026&employeeIds=emp-1,emp-2"
      );
      expect(okRes.status).toBe(200);
      expect(okRes.body.success).toBe(true);
      expect(okRes.body.count).toBe(2);
      expect(okRes.body.totalAmount).toBe(10000);
      expect(mockPrisma.expenseClaim.findFirst).not.toHaveBeenCalled();
    });

    it("blocks self-approval, self-rejection, and self-reimbursement even for finance_admin / manager actors", async () => {
      let currentUser: any = {
        userId: "u-fin-self",
        email: "finself@acme.com",
        tenantId: "t1",
        roles: ["finance_admin"],
        permissions: [],
      };
      const app = buildInjectedApp("/api/expenses", expensesRouter, () => currentUser);

      mockPrisma.expenseClaim.findFirst.mockResolvedValue({
        id: "claim-self-1",
        tenantId: "t1",
        employeeId: "emp-fin-self",
        status: "pending",
        amount: 5000,
        employee: { id: "emp-fin-self", userId: "u-fin-self" },
      });
      mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-fin-self", userId: "u-fin-self" });

      const endpoints: Array<[string, string, any]> = [
        ["PUT", "/api/expenses/claims/claim-self-1/status", { action: "finance_approve" }],
        ["POST", "/api/expenses/claims/claim-self-1/approve", { action: "finance_approve" }],
        ["PUT", "/api/expenses/claim-self-1/approve", { action: "manager_approve" }],
        ["POST", "/api/expenses/claims/claim-self-1/reject", { reason: "Self reject" }],
        ["POST", "/api/expenses/claims/claim-self-1/reimburse", { reimbursementMethod: "bank_transfer" }],
      ];

      for (const [method, path, body] of endpoints) {
        const res = await sendRequest(app, method, path, { body });
        expect(res.status, `${method} ${path} must block self-action`).toBe(403);
        expect(res.body.code).toBe("SELF_APPROVAL_FORBIDDEN");
      }
      expect(mockPrisma.expenseClaim.update).not.toHaveBeenCalled();
    });

    it("enforces two-tier approval threshold (> ₹10,000) and blocks managers from executing finance_approve", async () => {
      let currentUser: any = {
        userId: "u-mgr",
        email: "mgr@acme.com",
        tenantId: "t1",
        roles: ["manager"],
        permissions: [],
      };
      const app = buildInjectedApp("/api/expenses", expensesRouter, () => currentUser);

      mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-mgr", userId: "u-mgr" });
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({
        id: "claim-high-1",
        tenantId: "t1",
        claimCode: "EXP-9001",
        employeeId: "emp-other",
        status: "pending",
        amount: 25000, // > ₹10,000 requires secondary finance approval
        employee: { id: "emp-other", userId: "u-other", managerId: "emp-mgr" },
      });

      // 1. Manager attempting finance_approve directly -> 403 FINANCE_ROLE_REQUIRED
      const escalatedRes = await sendRequest(app, "POST", "/api/expenses/claims/claim-high-1/approve", {
        body: { action: "finance_approve" },
      });
      expect(escalatedRes.status).toBe(403);
      expect(escalatedRes.body.code).toBe("FINANCE_ROLE_REQUIRED");

      // 2. Manager approving > ₹10,000 sets status to manager_approved with requiresSecondaryApproval: true
      const mgrApprove = await sendRequest(app, "POST", "/api/expenses/claims/claim-high-1/approve", {
        body: { action: "manager_approve" },
      });
      expect(mgrApprove.status).toBe(200);
      expect(mgrApprove.body.requiresSecondaryApproval).toBe(true);
      expect(mgrApprove.body.claim.status).toBe("manager_approved");

      // 3. Finance admin completes secondary finance_approve -> finance_approved
      currentUser = { userId: "u-fin", email: "fin@acme.com", tenantId: "t1", roles: ["finance_admin"], permissions: [] };
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({
        id: "claim-high-1",
        tenantId: "t1",
        claimCode: "EXP-9001",
        employeeId: "emp-other",
        status: "manager_approved",
        amount: 25000,
        employee: { id: "emp-other", userId: "u-other" },
      });
      const finApprove = await sendRequest(app, "POST", "/api/expenses/claims/claim-high-1/approve", {
        body: { action: "finance_approve" },
      });
      expect(finApprove.status).toBe(200);
      expect(finApprove.body.requiresSecondaryApproval).toBe(false);
      expect(finApprove.body.claim.status).toBe("finance_approved");
    });
  });

  // =========================================================================
  // 2. Public Invoice create-order + Bound Payment Verification & Replay Guard
  // =========================================================================
  describe("Public Invoice create-order, Bound Payment Verification & Replay Guard", () => {
    it("blocks rzp_live_* keys in non-prod create-order, creates bound order for exact remaining balance, and guards replay/expiry", async () => {
      const app = buildInjectedApp("/api/invoices", invoicesRouter);

      const partialSale = {
        id: "sale-inv-50",
        tenantId: "t1",
        invoiceNo: "INV-2026-0050",
        total: 12000,
        paidAmount: 4000, // Remaining due = ₹8,000 (800,000 paise)
        subtotal: 12000,
        totalTax: 0,
        paymentStatus: "partial",
        tenant: { currency: "INR" },
      };
      mockPrisma.sale.findFirst.mockResolvedValue(partialSale);

      // 1. Live keys in non-production must fail closed -> 400 LIVE_KEYS_PROHIBITED_IN_SANDBOX
      process.env.RAZORPAY_KEY_ID = "rzp_live_forbidden";
      process.env.RAZORPAY_KEY_SECRET = "rzp_live_secret";
      const liveBlocked = await sendRequest(app, "POST", "/api/invoices/public/INV-2026-0050/create-order");
      expect(liveBlocked.status).toBe(400);
      expect(liveBlocked.body.code).toBe("LIVE_KEYS_PROHIBITED_IN_SANDBOX");

      // 2. Test keys create bound order for exact remaining balance 800,000 paise
      process.env.RAZORPAY_KEY_ID = "rzp_test_core_key";
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_core_secret";
      globalThis.fetch = vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id: "order_core_8000",
          amount: 800000,
          currency: "INR",
          notes: { tenantId: "t1", saleId: "sale-inv-50" },
        }),
      })) as any;

      const createRes = await sendRequest(app, "POST", "/api/invoices/public/INV-2026-0050/create-order");
      expect(createRes.status).toBe(201);
      expect(createRes.body.amount).toBe(8000);
      expect(createRes.body.amountPaise).toBe(800000);
      expect(createRes.body.orderBindingToken).toBeTruthy();

      // 3. Missing payment proof -> 400 PAYMENT_PROOF_REQUIRED
      const noProof = await sendRequest(app, "POST", "/api/invoices/public/INV-2026-0050/pay", { body: {} });
      expect(noProof.status).toBe(400);
      expect(noProof.body.code).toBe("PAYMENT_PROOF_REQUIRED");

      // 4. Expired orderBindingToken -> 403 ORDER_BINDING_EXPIRED
      const expiredToken = signInvoiceOrderBinding({
        tenantId: "t1",
        saleId: "sale-inv-50",
        orderId: "order_core_8000",
        amountPaise: 800000,
        ttlMs: -5000,
      });
      const validSig = crypto
        .createHmac("sha256", "rzp_test_core_secret")
        .update("order_core_8000|pay_core_1")
        .digest("hex");

      const expiredRes = await sendRequest(app, "POST", "/api/invoices/public/INV-2026-0050/pay", {
        body: {
          razorpay_order_id: "order_core_8000",
          razorpay_payment_id: "pay_core_1",
          razorpay_signature: validSig,
          orderBindingToken: expiredToken,
        },
      });
      expect(expiredRes.status).toBe(403);
      expect(expiredRes.body.code).toBe("ORDER_BINDING_EXPIRED");

      // 5. Duplicate paymentId replay -> 409 DUPLICATE_PAYMENT_REFERENCE
      mockPrisma.salePayment.findFirst.mockResolvedValueOnce({ id: "sp-dup" });
      const dupPay = await sendRequest(app, "POST", "/api/invoices/public/INV-2026-0050/pay", {
        body: {
          razorpay_order_id: "order_core_8000",
          razorpay_payment_id: "pay_core_1",
          razorpay_signature: validSig,
          orderBindingToken: createRes.body.orderBindingToken,
        },
      });
      expect(dupPay.status).toBe(409);
      expect(dupPay.body.code).toBe("DUPLICATE_PAYMENT_REFERENCE");

      // 6. Legitimate settlement succeeds and records exact remainingAmount (8000)
      mockPrisma.salePayment.findFirst.mockResolvedValueOnce(null);
      const okPay = await sendRequest(app, "POST", "/api/invoices/public/INV-2026-0050/pay", {
        body: {
          razorpay_order_id: "order_core_8000",
          razorpay_payment_id: "pay_core_1",
          razorpay_signature: validSig,
          orderBindingToken: createRes.body.orderBindingToken,
        },
      });
      expect(okPay.status).toBe(200);
      expect(okPay.body.success).toBe(true);
      expect(mockPrisma.sale.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "sale-inv-50" },
          data: expect.objectContaining({
            paymentStatus: "paid",
            payments: { create: expect.objectContaining({ amount: 8000, referenceNo: "pay_core_1" }) },
          }),
        })
      );
    });
  });

  // =========================================================================
  // 3. CRM Public Proposal Draft Block + HMAC Share Token
  // =========================================================================
  describe("CRM Public Proposal Draft Block, Host Isolation & HMAC Share Token", () => {
    const baseProposal = {
      id: "prop-crm-9",
      tenantId: "t1",
      proposalNo: "SP-2026-12-009",
      title: "Enterprise HRMS Suite",
      clientName: "Wayne Enterprises",
      clientEmail: "procurement@wayne.com",
      status: "draft",
      amount: 250000,
      items: [],
      terms: "Net 15",
      notes: "",
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-01T00:00:00Z"),
      tenant: { id: "t1", name: "Acme Corp", logoUrl: null, address: "HQ", phone: "999", currency: "INR", timezone: "Asia/Kolkata" },
    };

    it("blocks draft proposals publicly (even with valid token), blocks revoked same-tenant sessions, and allows active same-tenant preview", async () => {
      let resolvedTenant: any = null;
      const app = buildInjectedApp("/api/crm", crmRouter, undefined, () => resolvedTenant);
      mockPrisma.crmProposal.findUnique.mockResolvedValue(baseProposal);
      const token = generateProposalShareToken("t1", baseProposal.id);

      // 1. Draft blocked with valid share token when unauthenticated
      const draftRes = await sendRequest(app, "GET", `/api/crm/proposals/public/${baseProposal.id}?token=${token}`);
      expect(draftRes.status).toBe(403);
      expect(draftRes.body.code).toBe("PROPOSAL_DRAFT_RESTRICTED");

      // 2. Revoked same-tenant session CANNOT preview draft
      const staffJwt = jwt.sign(
        { userId: "u-staff", tenantId: "t1", sessionId: "sess-revoked-crm", roles: ["tenant_admin"] },
        TEST_JWT_SECRET,
        { expiresIn: "1h" }
      );
      mockPrisma.deviceSession.findUnique.mockResolvedValueOnce({
        id: "sess-revoked-crm",
        userId: "u-staff",
        revoked: true,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      const revokedPreview = await sendRequest(app, "GET", `/api/crm/proposals/public/${baseProposal.id}`, {
        headers: { authorization: `Bearer ${staffJwt}` },
      });
      expect(revokedPreview.status).toBe(403);
      expect(revokedPreview.body.code).toBe("PROPOSAL_DRAFT_RESTRICTED");

      // 3. Active same-tenant session CAN preview draft
      mockPrisma.deviceSession.findUnique.mockResolvedValueOnce({
        id: "sess-revoked-crm",
        userId: "u-staff",
        revoked: false,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      const activePreview = await sendRequest(app, "GET", `/api/crm/proposals/public/${baseProposal.id}`, {
        headers: { authorization: `Bearer ${staffJwt}` },
      });
      expect(activePreview.status).toBe(200);
      expect(activePreview.body.proposal.id).toBe(baseProposal.id);

      // 4. Cross-tenant host isolation returns 404 even on sent proposal with valid token
      resolvedTenant = { id: "t-other", slug: "other" };
      mockPrisma.crmProposal.findUnique.mockResolvedValue({ ...baseProposal, status: "sent" });
      const wrongHostRes = await sendRequest(app, "GET", `/api/crm/proposals/public/${baseProposal.id}?token=${token}`);
      expect(wrongHostRes.status).toBe(404);
      expect(wrongHostRes.body.code).toBe("PROPOSAL_NOT_FOUND");

      // 5. Sent proposal accepts valid body shareToken on POST /respond and blocks duplicate response after accepted
      resolvedTenant = null;
      const acceptRes = await sendRequest(app, "POST", `/api/crm/proposals/public/${baseProposal.id}/respond`, {
        body: { action: "accept", signatureName: "Lucius Fox", shareToken: token },
      });
      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.status).toBe("accepted");

      mockPrisma.crmProposal.findUnique.mockResolvedValue({ ...baseProposal, status: "accepted" });
      const repeatRespond = await sendRequest(app, "POST", `/api/crm/proposals/public/${baseProposal.id}/respond`, {
        headers: { "x-proposal-token": token },
        body: { action: "decline" },
      });
      expect(repeatRespond.status).toBe(400);
    });
  });

  // =========================================================================
  // 4. Helpdesk PUT / PATCH Ticket Updates
  // =========================================================================
  describe("Helpdesk PUT & PATCH Ticket Updates", () => {
    const existingTicket = {
      id: "tick-1",
      tenantId: "t1",
      employeeId: "emp-owner",
      ticketCode: "TICK-4242",
      subject: "Laptop VPN Issue",
      category: "IT & Hardware",
      priority: "medium",
      status: "open",
      description: "Cannot connect to VPN",
      assignedAgent: "IT Support Desk",
      slaHours: 24,
      createdAt: new Date("2026-12-19T10:00:00Z"),
    };

    it("supports both PUT and PATCH for ticket owners while blocking status escalation and foreign ticket edits", async () => {
      let currentUser: any = { userId: "u-owner", email: "owner@acme.com", tenantId: "t1", roles: ["employee"], permissions: [] };
      const app = buildInjectedApp("/api/helpdesk", helpdeskRouter, () => currentUser);

      mockPrisma.helpdeskTicket.findUnique.mockResolvedValue(existingTicket);
      mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-owner" });

      // 1. Owner updates subject via PATCH -> 200
      const patchRes = await sendRequest(app, "PATCH", "/api/helpdesk/tickets/tick-1", {
        body: { subject: "Laptop WireGuard VPN Issue", priority: "high" },
      });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.subject).toBe("Laptop WireGuard VPN Issue");
      expect(patchRes.body.priority).toBe("high");

      // 2. Owner updates description via PUT -> 200
      const putRes = await sendRequest(app, "PUT", "/api/helpdesk/tickets/tick-1", {
        body: { description: "Updated error log details" },
      });
      expect(putRes.status).toBe(200);
      expect(putRes.body.description).toBe("Updated error log details");

      // 3. Owner attempting to change ticket status to 'resolved' -> 403
      const statusEscalation = await sendRequest(app, "PATCH", "/api/helpdesk/tickets/tick-1", {
        body: { status: "resolved" },
      });
      expect(statusEscalation.status).toBe(403);

      // 4. Different non-admin employee attempting to edit owner's ticket -> 403
      currentUser = { userId: "u-stranger", email: "stranger@acme.com", tenantId: "t1", roles: ["employee"], permissions: [] };
      mockPrisma.employee.findFirst.mockResolvedValueOnce({ id: "emp-stranger" });
      const foreignEdit = await sendRequest(app, "PUT", "/api/helpdesk/tickets/tick-1", {
        body: { subject: "Hijacked" },
      });
      expect(foreignEdit.status).toBe(403);

      // 5. Helpdesk / HR admin resolves ticket via PATCH -> sets status & resolvedAt
      currentUser = { userId: "u-hr", email: "hr@acme.com", tenantId: "t1", roles: ["hr_admin"], permissions: [] };
      const adminResolve = await sendRequest(app, "PATCH", "/api/helpdesk/tickets/tick-1", {
        body: { status: "resolved", assignedAgent: "L2 Network Ops", resolutionNotes: "Reset WireGuard peer key" },
      });
      expect(adminResolve.status).toBe(200);
      expect(mockPrisma.helpdeskTicket.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { id: "tick-1" },
          data: expect.objectContaining({
            status: "resolved",
            assignedAgent: "L2 Network Ops",
            resolutionNotes: "Reset WireGuard peer key",
            resolvedAt: expect.any(Date),
          }),
        })
      );

      // 6. Cross-tenant ticket returns 404
      mockPrisma.helpdeskTicket.findUnique.mockResolvedValueOnce({ ...existingTicket, tenantId: "t-other" });
      const crossTenant = await sendRequest(app, "PATCH", "/api/helpdesk/tickets/tick-1", {
        body: { status: "closed" },
      });
      expect(crossTenant.status).toBe(404);
    });
  });

  // =========================================================================
  // 5. Billing Razorpay rawBody HMAC Verification
  // =========================================================================
  describe("Billing Razorpay Webhook rawBody HMAC Verification", () => {
    function buildWebhookApp() {
      const app = express();
      app.use(
        express.json({
          verify: (req: any, _res, buf) => {
            req.rawBody = buf;
          },
        })
      );
      app.post("/api/billing/webhook", handleRazorpayWebhook);
      return app;
    }

    it("fails closed when webhook secret or signature is missing, and verifies HMAC strictly over rawBody bytes", async () => {
      const app = buildWebhookApp();
      // Pretty-printed JSON with extra whitespace/indentation so rawBody !== JSON.stringify(req.body)
      const exactRawPayload = `{  "id" : "evt_rzp_1001" , "event" : "payment.captured" , "payload" : { "payment" : { "entity" : { "id" : "pay_sub_1" , "order_id" : "order_sub_1" , "amount" : 499900 , "currency" : "INR" } } } }`;

      // 1. Unconfigured RAZORPAY_WEBHOOK_SECRET -> 503 WEBHOOK_VERIFICATION_UNAVAILABLE
      const noSecret = await sendRequest(app, "POST", "/api/billing/webhook", {
        rawBody: exactRawPayload,
        headers: { "x-razorpay-signature": "anything" },
      });
      expect(noSecret.status).toBe(503);
      expect(noSecret.body.code).toBe("WEBHOOK_VERIFICATION_UNAVAILABLE");

      // 2. Missing signature header -> 400 SIGNATURE_REQUIRED
      process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_core_billing_test_secret";
      const noSig = await sendRequest(app, "POST", "/api/billing/webhook", {
        rawBody: exactRawPayload,
      });
      expect(noSig.status).toBe(400);
      expect(noSig.body.code).toBe("SIGNATURE_REQUIRED");

      // 3. Signature computed over re-serialized JSON.stringify(parsed) instead of exact rawBody MUST FAIL -> 400 INVALID_SIGNATURE
      const reserializedSig = crypto
        .createHmac("sha256", "whsec_core_billing_test_secret")
        .update(JSON.stringify(JSON.parse(exactRawPayload)))
        .digest("hex");
      const wrongSigRes = await sendRequest(app, "POST", "/api/billing/webhook", {
        rawBody: exactRawPayload,
        headers: { "x-razorpay-signature": reserializedSig },
      });
      expect(wrongSigRes.status).toBe(400);
      expect(wrongSigRes.body.code).toBe("INVALID_SIGNATURE");

      // 4. Signature computed over EXACT rawBody bytes passes HMAC verification!
      const validRawSig = crypto
        .createHmac("sha256", "whsec_core_billing_test_secret")
        .update(exactRawPayload)
        .digest("hex");

      // 4a. Amount mismatch against internal billingInvoice -> 422 VERIFICATION_MISMATCH
      mockPrisma.billingInvoice.findFirst
        .mockResolvedValueOnce(null) // idempotency check
        .mockResolvedValueOnce({
          id: "binv-1",
          tenantId: "t1",
          gatewayOrderId: "order_sub_1",
          amount: 9999, // 999,900 paise != 499,900 paise
          currency: "INR",
          status: "pending",
        });

      const mismatchAmt = await sendRequest(app, "POST", "/api/billing/webhook", {
        rawBody: exactRawPayload,
        headers: { "x-razorpay-signature": validRawSig },
      });
      expect(mismatchAmt.status).toBe(422);
      expect(mismatchAmt.body.code).toBe("VERIFICATION_MISMATCH");
      expect(mockPrisma.billingInvoice.update).not.toHaveBeenCalled();

      // 4b. Duplicate eventId -> 200 already_processed (idempotent)
      mockPrisma.billingInvoice.findFirst.mockResolvedValueOnce({
        id: "binv-already",
        gatewayEventId: "evt_rzp_1001",
      });
      const dupEvt = await sendRequest(app, "POST", "/api/billing/webhook", {
        rawBody: exactRawPayload,
        headers: { "x-razorpay-signature": validRawSig },
      });
      expect(dupEvt.status).toBe(200);
      expect(dupEvt.body.status).toBe("already_processed");

      // 4c. Matching amount & currency settles invoice cleanly -> 200
      mockPrisma.billingInvoice.findFirst
        .mockResolvedValueOnce(null) // idempotency check
        .mockResolvedValueOnce({
          id: "binv-1",
          tenantId: "t1",
          subscriptionId: "sub-1",
          gatewayOrderId: "order_sub_1",
          amount: 4999, // exact 499,900 paise
          currency: "INR",
          status: "pending",
          planId: "plan-pro",
          billingCycle: "1_month",
          periodStart: new Date("2026-12-01T00:00:00Z"),
          periodEnd: new Date("2027-01-01T00:00:00Z"),
        });

      const okWebhook = await sendRequest(app, "POST", "/api/billing/webhook", {
        rawBody: exactRawPayload,
        headers: { "x-razorpay-signature": validRawSig },
      });
      expect(okWebhook.status).toBe(200);
      expect(mockPrisma.billingInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "binv-1" },
          data: expect.objectContaining({
            status: "paid",
            gatewayPaymentId: "pay_sub_1",
            gatewayEventId: "evt_rzp_1001",
          }),
        })
      );
    });
  });
});
