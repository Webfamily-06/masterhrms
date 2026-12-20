import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { state, mockPrisma, mockRemindPayslip } = vi.hoisted(() => {
  let activeUser: any = null;

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.userId === "u-emp") return { id: "emp-1", userId: "u-emp" };
        if (where?.userId === "u-mgr") return { id: "emp-mgr", userId: "u-mgr" };
        return null;
      }),
      findMany: vi.fn(async () => []),
    },
    expenseClaim: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    expenseCategory: {
      create: vi.fn(async ({ data }: any) => ({ id: "cat-1", ...data })),
    },
    department: {
      findFirst: vi.fn(async ({ where }: any) =>
        where?.id === "dept-1" && where?.tenantId === "t1"
          ? { id: "dept-1", tenantId: "t1", name: "Engineering", status: "active" }
          : null
      ),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        tenantId: "t1",
        name: "Engineering",
        ...data,
      })),
    },
    payrollRun: {
      findFirst: vi.fn(async ({ where }: any) =>
        where?.id === "run-1" && where?.tenantId === "t1"
          ? { id: "run-1", tenantId: "t1", periodMonth: 12, periodYear: 2026 }
          : null
      ),
    },
    payslip: {
      findMany: vi.fn(async () => [
        { id: "slip-1", employeeId: "emp-1" },
        { id: "slip-2", employeeId: "emp-2" },
      ]),
    },
    helpdeskTicket: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "tick-1"
          ? {
              id: "tick-1",
              tenantId: "t1",
              employeeId: "emp-1",
              ticketCode: "HD-001",
              subject: "VPN Issue",
              priority: "high",
              status: "open",
              slaHours: 24,
              createdAt: new Date(),
            }
          : null
      ),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        tenantId: "t1",
        employeeId: "emp-1",
        ticketCode: "HD-001",
        subject: data.subject || "VPN Issue",
        priority: data.priority || "high",
        status: data.status || "open",
        slaHours: 24,
        createdAt: new Date(),
        employee: { userId: "u-emp" },
        comments: [],
      })),
    },
    auditLog: {
      create: vi.fn(async () => ({ id: "aud-1" })),
    },
    outboxEvent: {
      create: vi.fn(async () => ({ id: "out-1" })),
    },
  };

  return {
    state: {
      setUser(u: any) {
        activeUser = u;
      },
      getUser() {
        return activeUser;
      },
    },
    mockPrisma: dbOps,
    mockRemindPayslip: vi.fn(async (_t: string, slipId: string) => ({
      payslipId: slipId,
      sent: true,
    })),
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    const u = state.getUser();
    if (!u) return res.status(401).json({ error: "Unauthorized" });
    req.user = u;
    req.tenantId = u.tenantId;
    next();
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) => {
    const u = req.user;
    if (!u || !u.roles?.some((r: string) => roles.includes(r))) {
      return res.status(403).json({ error: "Forbidden" });
    }
    next();
  },
  requireSuperAdmin: (_req: any, res: any) => res.status(403).json({ error: "Forbidden" }),
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../services/audit.service", () => ({
  AuditService: { logMutation: vi.fn(async () => ({})) },
}));
vi.mock("../services/outbox.service", () => ({
  OutboxService: { createOutboxEvent: vi.fn(async () => ({})) },
}));
vi.mock("../services/calendar-sync.service", () => ({
  CalendarSyncService: { upsertLinkedCalendarEvent: vi.fn(async () => ({})) },
}));
vi.mock("../services/paydesk-payroll.service", () => ({
  PaydeskPayrollService: {
    remindPayslip: mockRemindPayslip,
  },
}));

import { expensesRouter } from "../routes/expenses.routes";
import { bankDisbursementRouter } from "../routes/bank-disbursement.routes";
import { complianceRouter } from "../routes/compliance.routes";
import { createMasterDataRouter } from "../blueprints/master-data.blueprint";
import { paydeskPayrollRouter } from "../routes/paydesk-payroll.routes";
import { helpdeskRouter } from "../routes/helpdesk.routes";

async function reqJson(
  app: express.Express,
  method: string,
  path: string,
  body?: any
): Promise<{ status: number; body: any }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload = body !== undefined ? JSON.stringify(body) : undefined;
  try {
    const res = await new Promise<{ status: number; text: string }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: payload
            ? { "content-type": "application/json", "content-length": String(Buffer.byteLength(payload)) }
            : {},
        },
        (r) => {
          let data = "";
          r.on("data", (c) => (data += c));
          r.on("end", () => resolve({ status: r.statusCode || 0, text: data }));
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
    return { status: res.status, body: parsed };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function makeApp(mount: string, router: express.Router) {
  const app = express();
  app.use(express.json());
  app.use(mount, router);
  return app;
}

describe("Phase 2 RBAC Guards & Web/Mobile API Contracts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.setUser(null);
  });

  describe("Expenses RBAC, Self-Approval Block & Unshadowed Payroll Route", () => {
    it("blocks regular employee from approving claims or creating expense categories", async () => {
      state.setUser({ userId: "u-emp", tenantId: "t1", email: "emp@acme.com", roles: ["employee"] });
      const app = makeApp("/api/expenses", expensesRouter);

      const catRes = await reqJson(app, "POST", "/api/expenses/categories", { name: "Fake", code: "FK" });
      expect(catRes.status).toBe(403);

      const appRes = await reqJson(app, "PUT", "/api/expenses/claims/clm-1/status", {
        action: "finance_approve",
      });
      expect(appRes.status).toBe(403);
    });

    it("blocks managers/admins from self-approving their own expense claim", async () => {
      state.setUser({ userId: "u-mgr", tenantId: "t1", email: "mgr@acme.com", roles: ["manager"] });
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({
        id: "clm-self",
        tenantId: "t1",
        employeeId: "emp-mgr",
        employee: { id: "emp-mgr", userId: "u-mgr" },
      });

      const app = makeApp("/api/expenses", expensesRouter);
      const res = await reqJson(app, "POST", "/api/expenses/claims/clm-self/approve", {
        action: "manager_approve",
      });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("SELF_APPROVAL_FORBIDDEN");
    });

    it("routes GET /claims/authorized-for-payroll BEFORE GET /claims/:id (no shadowing)", async () => {
      state.setUser({
        userId: "u-fin",
        tenantId: "t1",
        email: "finance@acme.com",
        roles: ["finance_admin"],
      });
      mockPrisma.expenseClaim.findMany.mockResolvedValue([]);

      const app = makeApp("/api/expenses", expensesRouter);
      const res = await reqJson(app, "GET", "/api/expenses/claims/authorized-for-payroll");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.claims)).toBe(true);
    });
  });

  describe("Bank Disbursement & Compliance RBAC", () => {
    it("blocks regular employee from bank disbursement batch creation", async () => {
      state.setUser({ userId: "u-emp", tenantId: "t1", email: "emp@acme.com", roles: ["employee"] });
      const app = makeApp("/api/payroll/disbursement", bankDisbursementRouter);
      const res = await reqJson(app, "POST", "/api/payroll/disbursement/batches", {
        payrollRunId: "run-1",
        bankCode: "HDFC",
        debitAccountNumber: "1234567890",
      });
      expect(res.status).toBe(403);
    });

    it("blocks regular employee from Form 24Q, wage audit, and another employee's Form 16", async () => {
      state.setUser({ userId: "u-emp", tenantId: "t1", email: "emp@acme.com", roles: ["employee"] });
      const app = makeApp("/api/compliance", complianceRouter);

      const f24 = await reqJson(app, "GET", "/api/compliance/forms/form-24q");
      expect(f24.status).toBe(403);

      const audit = await reqJson(app, "GET", "/api/compliance/labour-codes/wage-audit");
      expect(audit.status).toBe(403);

      const otherF16 = await reqJson(app, "GET", "/api/compliance/forms/form-16?employeeId=emp-other");
      expect(otherF16.status).toBe(403);
      expect(otherF16.body.code).toBe("FORBIDDEN_OTHER_EMPLOYEE_TAX_DATA");
    });
  });

  describe("Web/Mobile Contracts: Master-Data PATCH /:id/status, Payroll remind-unopened, Helpdesk PATCH", () => {
    it("supports PATCH /:id/status on master-data blueprint with HR/Admin RBAC", async () => {
      const deptRouter = createMasterDataRouter({
        modelName: "department",
        entityName: "Department",
      });
      const app = makeApp("/api/hr/organization/departments", deptRouter);

      // Regular employee denied
      state.setUser({ userId: "u-emp", tenantId: "t1", roles: ["employee"] });
      const denied = await reqJson(app, "PATCH", "/api/hr/organization/departments/dept-1/status", {
        status: "inactive",
      });
      expect(denied.status).toBe(403);

      // HR Admin allowed
      state.setUser({ userId: "u-hr", tenantId: "t1", roles: ["hr_admin"] });
      const ok = await reqJson(app, "PATCH", "/api/hr/organization/departments/dept-1/status", {
        status: "inactive",
      });
      expect(ok.status).toBe(200);
      expect(ok.body.success).toBe(true);
      expect(ok.body.data.status).toBe("inactive");
    });

    it("mounts POST /runs/:runId/remind-unopened with HR/Payroll RBAC", async () => {
      const app = makeApp("/api/v1/payroll/suite", paydeskPayrollRouter);

      // Regular employee denied
      state.setUser({ userId: "u-emp", tenantId: "t1", roles: ["employee"] });
      const denied = await reqJson(app, "POST", "/api/v1/payroll/suite/runs/run-1/remind-unopened", {});
      expect(denied.status).toBe(403);

      // HR Admin succeeds and reminds unopened slips
      state.setUser({ userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] });
      const ok = await reqJson(app, "POST", "/api/v1/payroll/suite/runs/run-1/remind-unopened", {});
      expect(ok.status).toBe(200);
      expect(ok.body.success).toBe(true);
      expect(ok.body.data.totalUnopened).toBe(2);
      expect(ok.body.data.remindedCount).toBe(2);
      expect(mockRemindPayslip).toHaveBeenCalledTimes(2);
    });

    it("mounts PATCH /tickets/:id on helpdeskRouter sharing PUT handler", async () => {
      const app = makeApp("/api/helpdesk", helpdeskRouter);
      state.setUser({ userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] });

      const res = await reqJson(app, "PATCH", "/api/helpdesk/tickets/tick-1", {
        status: "in_progress",
      });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("in_progress");
    });
  });
});
