import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const hoisted = vi.hoisted(() => {
  let activeUser: any = {
    userId: "user-mgr-1",
    email: "mgr@alpha.test",
    tenantId: "tenant-alpha",
    roles: ["manager"],
    workspaceRole: "manager",
    permissions: ["manager.team.view", "hrm.leave.approve", "hrm.attendance.approve"],
  };

  const makeModel = () => ({
    findMany: vi.fn(async () => []),
    findFirst: vi.fn(async () => null),
    findUnique: vi.fn(async () => null),
    create: vi.fn(async ({ data }: any) => ({ id: "created-1", ...data })),
    createMany: vi.fn(async () => ({ count: 1 })),
    update: vi.fn(async ({ where, data }: any) => ({ id: where?.id || "updated-1", ...data })),
    updateMany: vi.fn(async () => ({ count: 1 })),
    upsert: vi.fn(async ({ create, update }: any) => ({ id: "upserted-1", ...create, ...update })),
    delete: vi.fn(async ({ where }: any) => ({ id: where?.id || "deleted-1" })),
    deleteMany: vi.fn(async () => ({ count: 1 })),
    count: vi.fn(async () => 0),
    aggregate: vi.fn(async () => ({ _sum: { budget: 0 }, _avg: { progress: 0 }, _count: 0 })),
    groupBy: vi.fn(async () => []),
  });

  const db: any = {
    $transaction: vi.fn(async (cb: any) => (typeof cb === "function" ? cb(db) : Promise.all(cb))),
    employee: makeModel(),
    attendance: makeModel(),
    attendanceRegularization: makeModel(),
    leaveRequest: makeModel(),
    leaveType: makeModel(),
    leaveLedgerEntry: makeModel(),
    holiday: makeModel(),
    employeeChangeRequest: makeModel(),
    shiftDefinition: makeModel(),
    shiftRoster: makeModel(),
    shiftSwapRequest: makeModel(),
    wfhRequest: makeModel(),
    overtimeRequest: makeModel(),
    expenseClaim: makeModel(),
    expenseCategory: makeModel(),
    leaveEncashmentRequest: makeModel(),
    probationRecord: makeModel(),
    okrCycle: makeModel(),
    okrObjective: makeModel(),
    okrKeyResult: makeModel(),
    okrCheckin: makeModel(),
    okrReview: makeModel(),
    reviewIndicatorRating: makeModel(),
    performanceIndicator: makeModel(),
    performanceImprovementPlan: makeModel(),
    goalTypeMaster: makeModel(),
    indicatorCategory: makeModel(),
    department: makeModel(),
    project: makeModel(),
    projectTask: makeModel(),
    setting: makeModel(),
    workspaceTodo: makeModel(),
    auditLog: makeModel(),
    approvalDelegation: makeModel(),
  };

  const resetAllMocks = () => {
    for (const val of Object.values(db)) {
      if (val && typeof val === "object") {
        for (const fn of Object.values(val)) {
          if (typeof fn === "function" && "mockReset" in fn) {
            (fn as any).mockReset();
            (fn as any).mockImplementation(async () => {
              return [];
            });
          }
        }
      }
    }
    for (const key of Object.keys(db)) {
      if (key === "$transaction") continue;
      const m = db[key];
      m.findMany.mockImplementation(async () => []);
      m.findFirst.mockImplementation(async () => null);
      m.findUnique.mockImplementation(async () => null);
      m.create.mockImplementation(async ({ data }: any) => ({ id: `${key}-new`, ...data }));
      m.createMany.mockImplementation(async () => ({ count: 1 }));
      m.update.mockImplementation(async ({ where, data }: any) => ({ id: where?.id || `${key}-upd`, ...data }));
      m.updateMany.mockImplementation(async () => ({ count: 1 }));
      m.upsert.mockImplementation(async ({ create, update }: any) => ({ id: `${key}-ups`, ...create, ...update }));
      m.delete.mockImplementation(async ({ where }: any) => ({ id: where?.id || `${key}-del` }));
      m.deleteMany.mockImplementation(async () => ({ count: 1 }));
      m.count.mockImplementation(async () => 0);
      m.aggregate.mockImplementation(async () => ({ _sum: { budget: 0 }, _avg: { progress: 0 }, _count: 0 }));
      m.groupBy.mockImplementation(async () => []);
    }
    db.$transaction.mockReset();
    db.$transaction.mockImplementation(async (cb: any) => (typeof cb === "function" ? cb(db) : Promise.all(cb)));
  };

  return {
    db,
    resetAllMocks,
    getUser: () => activeUser,
    setUser: (u: any) => {
      activeUser = u;
    },
  };
});

vi.mock("../prisma", () => ({
  prisma: hoisted.db,
  rawPrisma: hoisted.db,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => hoisted.db,
  getTenantContext: () => ({ tenantId: hoisted.getUser().tenantId, tenantSlug: "alpha", db: hoisted.db }),
  runWithTenantContext: (_ctx: any, fn: any) => fn(),
  tenantStorage: { getStore: () => ({ tenantId: hoisted.getUser().tenantId, db: hoisted.db }) },
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = hoisted.getUser();
    req.tenantId = hoisted.getUser().tenantId;
    next();
  },
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = hoisted.getUser().tenantId;
    next();
  },
}));

vi.mock("../middleware/employee-context.middleware", () => ({
  requireEmployee: (req: any, _res: any, next: any) => {
    req.employee = { id: "emp-mgr-1", tenantId: hoisted.getUser().tenantId, managerId: null, branchId: "br-1", departmentId: "dept-1" };
    next();
  },
}));

vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
  requireProduct: () => (_req: any, _res: any, next: any) => next(),
  checkTenantEntitlement: async () => ({ entitled: true }),
}));

vi.mock("../middleware/store-scope.middleware", () => ({
  resolveStoreScope: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn(async () => undefined),
    logAudit: vi.fn(async () => undefined),
  },
}));

vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    createOutboxEvent: vi.fn(async () => undefined),
  },
}));

vi.mock("../services/notification.service", () => ({
  NotificationService: {
    createNotification: vi.fn(async () => undefined),
  },
}));

vi.mock("../services/team-workload.service", () => ({
  TeamWorkloadService: {
    getWorkloadSummary: vi.fn(async (tenantId: string) => ({
      tenantId,
      totalEmployees: 2,
      totalAssignedTasks: 10,
      totalLoggedHours: 60,
      overAllocatedCount: 0,
      averageUtilizationRate: 75,
      workloads: [
        { employeeId: "emp-report-1", employeeName: "Alice Report", assignedTasksCount: 4, loggedHours: 30, utilizationRate: 75, isOverAllocated: false },
        { employeeId: "emp-other-9", employeeName: "Bob Outsider", assignedTasksCount: 6, loggedHours: 30, utilizationRate: 75, isOverAllocated: false },
      ],
    })),
    getWeekdayCapacityMatrix: vi.fn(async (tenantId: string) => ({
      tenantId,
      totalEmployees: 2,
      overAllocatedCount: 0,
      totalAllocatedHours: 60,
      totalAvailableHours: 80,
      averageUtilizationRate: 75,
      employees: [
        { employeeId: "emp-report-1", totalAllocatedHours: 30, totalAvailableHours: 40, utilizationRate: 75, overAllocated: false },
        { employeeId: "emp-other-9", totalAllocatedHours: 30, totalAvailableHours: 40, utilizationRate: 75, overAllocated: false },
      ],
    })),
    getRebalancingSuggestions: vi.fn(async () => ({
      suggestions: [
        { fromEmployeeId: "emp-report-1", toEmployeeId: "emp-other-9", suggestedHoursToShift: 5 },
      ],
    })),
    getEmployeeWorkload: vi.fn(async (_t: string, empId: string) => ({ employeeId: empId, loggedHours: 32 })),
  },
}));

import { employeeSelfServiceRouter } from "../routes/employee-self-service.routes";
import { hrAttendanceRouter } from "../routes/hr-attendance.routes";
import { meLeaveRouter } from "../routes/me-leave.routes";
import { shiftsRouter } from "../routes/shifts.routes";
import { expensesRouter } from "../routes/expenses.routes";
import { okrRouter } from "../routes/okr.routes";
import { hrPerformanceRouter } from "../routes/hr-performance.routes";
import { mePerformanceRouter } from "../routes/me-performance.routes";
import { teamWorkloadRouter } from "../routes/team-workload.routes";
import { smartReportsRouter } from "../routes/smart-reports.routes";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/me", employeeSelfServiceRouter);
  app.use("/api/v1/me/leave", meLeaveRouter);
  app.use("/api/v1/me/performance", mePerformanceRouter);
  app.use("/api/v1/hr/attendance", hrAttendanceRouter);
  app.use("/api/shifts", shiftsRouter);
  app.use("/api/expenses", expensesRouter);
  app.use("/api/okr", okrRouter);
  app.use("/api/v1/hr/performance", hrPerformanceRouter);
  app.use("/api/team-workload", teamWorkloadRouter);
  app.use("/api/smart-reports", smartReportsRouter);
  return app;
}

describe("Phase 5 — Manager Portal Security & API Contract Tests", () => {
  const app = buildApp();

  beforeEach(() => {
    hoisted.resetAllMocks();
    hoisted.setUser({
      userId: "user-mgr-1",
      email: "mgr@alpha.test",
      tenantId: "tenant-alpha",
      roles: ["manager"],
      workspaceRole: "manager",
      permissions: ["manager.team.view", "hrm.leave.approve", "hrm.attendance.approve"],
    });
  });

  it("P5-MGR02-001: blocks manager-change-request IDOR for non-direct-report with 403", async () => {
    hoisted.db.employee.findFirst.mockResolvedValueOnce({
      id: "emp-other-9",
      managerId: "emp-other-mgr",
    });

    const res = await request(app)
      .post("/api/v1/me/organization/manager-change-request")
      .send({ employeeId: "emp-other-9", newManagerId: "emp-mgr-1", reason: "Hijack attempt" });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("MANAGER_CHANGE_SCOPE_FORBIDDEN");
  });

  it("P5-MGR06-002: masks sensitive PII in GET /me/team/approvals and includes unified queues", async () => {
    hoisted.db.employee.findMany.mockResolvedValueOnce([{ id: "emp-report-1" }]);
    hoisted.db.employeeChangeRequest.findMany.mockResolvedValueOnce([
      {
        id: "cr-1",
        tenantId: "tenant-alpha",
        employeeId: "emp-report-1",
        fieldCategory: "statutory",
        fieldKey: "pan_number",
        oldValueJson: JSON.stringify({ pan: "ABCDE1234F" }),
        newValueJson: JSON.stringify({ pan: "ZYXWV9876K", bankAccount: "123456789012" }),
        status: "PENDING",
        createdAt: new Date("2026-12-01T00:00:00Z"),
        employee: { id: "emp-report-1", firstName: "Alice", lastName: "Report", employeeCode: "E001" },
      },
    ]);

    const res = await request(app).get("/api/v1/me/team/approvals");
    expect(res.status).toBe(200);
    expect(res.body.data.changeRequests).toHaveLength(1);
    const cr = res.body.data.changeRequests[0];
    expect(cr.sensitiveMasked).toBe(true);
    expect(JSON.stringify(cr)).not.toContain("ABCDE1234F");
    expect(JSON.stringify(cr)).not.toContain("ZYXWV9876K");
    expect(JSON.stringify(cr)).not.toContain("123456789012");
    expect(Array.isArray(res.body.data.shiftSwaps)).toBe(true);
    expect(Array.isArray(res.body.data.wfhRequests)).toBe(true);
    expect(Array.isArray(res.body.data.overtimeRequests)).toBe(true);
    expect(Array.isArray(res.body.data.expenseClaims)).toBe(true);
    expect(Array.isArray(res.body.data.encashmentCompOff)).toBe(true);
  });

  it("P5-MGR02-002: GET /me/team/dashboard uses probationRecord.count and returns KPI summary", async () => {
    hoisted.db.employee.findMany.mockResolvedValueOnce([{ id: "emp-report-1", status: "active" }]);
    hoisted.db.attendance.findMany.mockResolvedValueOnce([{ employeeId: "emp-report-1" }]);
    hoisted.db.probationRecord.count.mockResolvedValueOnce(1);
    hoisted.db.leaveRequest.count.mockResolvedValueOnce(2);

    const res = await request(app).get("/api/v1/me/team/dashboard");
    expect(res.status).toBe(200);
    expect(res.body.data.headcount).toBe(1);
    expect(res.body.data.presentToday).toBe(1);
    expect(res.body.data.activeProbation).toBe(1);
    expect(res.body.data.pendingByType.leaves).toBe(2);
    expect(hoisted.db.probationRecord.count).toHaveBeenCalledTimes(1);
  });

  it("P5-MGR02-003: GET /me/team/:employeeId blocks non-direct-report with 403", async () => {
    hoisted.db.employee.findFirst.mockResolvedValueOnce({
      id: "emp-other-9",
      managerId: "emp-other-mgr",
      firstName: "Bob",
      lastName: "Outsider",
    });

    const res = await request(app).get("/api/v1/me/team/emp-other-9");
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("TEAM_SCOPE_FORBIDDEN");
  });

  it("P5-MGR08-003: GET /me/team/reports/summary?format=csv neutralizes CSV formula injection", async () => {
    hoisted.db.employee.findMany.mockResolvedValueOnce([
      {
        id: "emp-r1",
        employeeCode: "E001",
        firstName: "=CMD|' /C calc'!A0",
        lastName: "Test",
        position: "+SUM(1,2)",
        status: "active",
        department: { name: "Eng" },
        branch: { name: "HQ" },
      },
    ]);

    const res = await request(app).get("/api/v1/me/team/reports/summary?format=csv");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.text).toContain("'=CMD|' /C calc'!A0 Test");
    expect(res.text).toContain("'+SUM(1,2)");
  });

  it("P5-MGR03-001: scopes GET /hr/attendance/live to callerManagerEmployeeId for non-HR managers", async () => {
    hoisted.db.employee.findFirst.mockResolvedValueOnce({ id: "emp-mgr-1" });
    hoisted.db.employee.count.mockResolvedValueOnce(2);

    const res = await request(app).get("/api/v1/hr/attendance/live");
    expect(res.status).toBe(200);
    expect(hoisted.db.employee.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ managerId: "emp-mgr-1" }),
      })
    );
  });

  it("P5-MGR04-001: GET /me/leave/team-calendar supports scope=direct_reports, branch holiday filter & isManager", async () => {
    hoisted.db.employee.findFirst.mockResolvedValueOnce({
      id: "emp-mgr-1",
      tenantId: "tenant-alpha",
      departmentId: "dept-1",
      branchId: "br-1",
      managerId: null,
    });
    hoisted.db.employee.count.mockResolvedValueOnce(3);

    const res = await request(app).get(
      "/api/v1/me/leave/team-calendar?month=12&year=2026&includeMeta=true&scope=direct_reports"
    );
    expect(res.status).toBe(200);
    expect(res.body.isManager).toBe(true);
    expect(res.body.scope).toBe("direct_reports");
    expect(hoisted.db.holiday.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [{ branchId: null }, { branchId: "br-1" }],
        }),
      })
    );
  });

  it("P5-MGR05-001: locks shift definition creation to strict HR/Admin and scopes manager roster assign", async () => {
    const createDef = await request(app)
      .post("/api/shifts")
      .send({ name: "Rogue", code: "ROG", startTime: "09:00", endTime: "18:00" });
    expect(createDef.status).toBe(403);

    hoisted.db.employee.findFirst
      .mockResolvedValueOnce({ id: "emp-other-9", status: "active", managerId: "emp-other-mgr" })
      .mockResolvedValueOnce({ id: "emp-mgr-1" });

    const assignOut = await request(app)
      .post("/api/shifts/roster/assign")
      .send({ employeeId: "emp-other-9", shiftId: "sh-1", rosterDate: "2026-12-31" });
    expect(assignOut.status).toBe(403);
    expect(assignOut.body.code).toBe("SHIFT_MANAGER_SCOPE_FORBIDDEN");
  });

  it("P5-MGR06-001: blocks manager from approving non-direct-report expense claim", async () => {
    hoisted.db.expenseClaim.findFirst.mockResolvedValueOnce({
      id: "exp-1",
      tenantId: "tenant-alpha",
      employeeId: "emp-other-9",
      employee: { id: "emp-other-9", userId: "user-other-9", managerId: "emp-other-mgr" },
    });
    hoisted.db.employee.findFirst.mockResolvedValueOnce({ id: "emp-mgr-1" });

    const res = await request(app)
      .put("/api/expenses/claims/exp-1/status")
      .send({ action: "manager_approve" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("EXPENSE_MANAGER_SCOPE_FORBIDDEN");
  });

  it("P5-MGR07-001/002/003: locks performance config mutations and blocks self-review & non-report OKR", async () => {
    const cfgRes = await request(app)
      .post("/api/v1/hr/performance/cycles")
      .send({ name: "Q1" });
    expect(cfgRes.status).toBe(403);
    expect(cfgRes.body.code).toBe("PERFORMANCE_HR_ADMIN_REQUIRED");

    hoisted.db.employee.findFirst.mockResolvedValueOnce({ id: "emp-mgr-1" });
    hoisted.db.okrCycle.findFirst.mockResolvedValueOnce({ id: "cyc-1" });
    hoisted.db.employee.findFirst.mockResolvedValueOnce({ id: "emp-other-9", managerId: "emp-other-mgr" });

    const okrRes = await request(app)
      .post("/api/okr/objectives")
      .send({ cycleId: "cyc-1", title: "Test", ownerId: "emp-other-9" });
    expect(okrRes.status).toBe(403);
    expect(okrRes.body.code).toBe("OKR_MANAGER_SCOPE_FORBIDDEN");

    hoisted.db.employee.findFirst.mockResolvedValueOnce({ id: "emp-mgr-1" });
    const selfRev = await request(app)
      .post("/api/v1/me/performance/team/reviews")
      .send({ cycleId: "cyc-1", employeeId: "emp-mgr-1", ratingScore: 5 });
    expect(selfRev.status).toBe(403);
    expect(selfRev.body.code).toBe("SELF_REVIEW_FORBIDDEN");
  });

  it("P5-MGR08-001: guards GET /team-workload/employee/:id and filters /summary for managers", async () => {
    hoisted.db.employee.findFirst.mockResolvedValueOnce({ id: "emp-mgr-1" });
    hoisted.db.employee.findMany.mockResolvedValueOnce([{ id: "emp-report-1" }]);
    const blocked = await request(app).get("/api/team-workload/employee/emp-other-9");
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("WORKLOAD_SCOPE_FORBIDDEN");

    hoisted.db.employee.findFirst.mockResolvedValueOnce({ id: "emp-mgr-1" });
    hoisted.db.employee.findMany.mockResolvedValueOnce([{ id: "emp-report-1" }]);
    const sumRes = await request(app).get("/api/team-workload/summary");
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.summary.workloads.map((w: any) => w.employeeId)).toEqual(["emp-report-1"]);
  });

  it("P5-MGR08-002: denies payroll-sheet smart report to plain managers", async () => {
    const res = await request(app).get("/api/smart-reports/payroll-sheet");
    expect(res.status).toBe(403);
  });
});
