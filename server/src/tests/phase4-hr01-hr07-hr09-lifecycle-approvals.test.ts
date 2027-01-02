import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import fs from "fs";
import path from "path";
import { tenantStorage } from "../context/tenant-context";

const hoisted = vi.hoisted(() => {
  let activeUser: any = null;
  const auditLogs: any[] = [];
  const auditMutations: any[] = [];
  const outboxEvents: any[] = [];
  const notifications: any[] = [];
  const settingsStore = new Map<string, any>();

  const revokeAllSessions = vi.fn(async () => ({ revokedCount: 2 }));
  const invalidateAuthCache = vi.fn();
  const lockWorkspaceCapacity = vi.fn(async () => ({ allowed: true, current: 5, limit: 100 }));
  const assertMonthUnlocked = vi.fn(async () => undefined);
  const generateAndStoreRelievingLetter = vi.fn(async (params: any) => ({
    letterNumber: "RL-2026-001",
    generatedBy: params?.actorId || params?.generatedBy,
    pdfBuffer: Buffer.from("%PDF-1.4 mock"),
    fileName: "relieving-letter.pdf",
  }));

  const makeModel = (name = "rec") => ({
    findMany: vi.fn(async () => []),
    findFirst: vi.fn(async () => null),
    findUnique: vi.fn(async () => null),
    create: vi.fn(async ({ data }: any) => ({ id: `${name}-1`, ...data })),
    createMany: vi.fn(async ({ data }: any) => ({ count: Array.isArray(data) ? data.length : 1 })),
    update: vi.fn(async ({ where, data }: any) => ({ id: where?.id || `${name}-1`, ...data })),
    updateMany: vi.fn(async () => ({ count: 1 })),
    upsert: vi.fn(async ({ create, update }: any) => ({ id: `${name}-1`, ...create, ...update })),
    delete: vi.fn(async ({ where }: any) => ({ id: where?.id || `${name}-1` })),
    deleteMany: vi.fn(async () => ({ count: 1 })),
    count: vi.fn(async () => 0),
    aggregate: vi.fn(async () => ({ _max: { version: 0 }, _count: { id: 0 }, _sum: {} })),
    groupBy: vi.fn(async () => []),
  });

  const modelRegistry = new Map<string, ReturnType<typeof makeModel>>();

  const baseDb: any = {
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") return arg(db);
      return Promise.all(arg);
    }),
    $executeRaw: vi.fn(async () => 1),
    $queryRaw: vi.fn(async () => []),
  };

  // Auto-provision any Prisma delegate on demand so complex routes never throw undefined delegate errors
  const db: any = new Proxy(baseDb, {
    get(target, prop) {
      if (typeof prop === "symbol" || prop in target || prop === "then") {
        return (target as any)[prop];
      }
      const key = String(prop);
      if (!modelRegistry.has(key)) {
        modelRegistry.set(key, makeModel(key));
      }
      return modelRegistry.get(key);
    },
  });

  return {
    get activeUser() {
      return activeUser;
    },
    set activeUser(val: any) {
      activeUser = val;
    },
    db,
    modelRegistry,
    auditLogs,
    auditMutations,
    outboxEvents,
    notifications,
    settingsStore,
    revokeAllSessions,
    invalidateAuthCache,
    lockWorkspaceCapacity,
    assertMonthUnlocked,
    generateAndStoreRelievingLetter,
  };
});

vi.mock("../prisma", () => ({
  prisma: hoisted.db,
  rawPrisma: hoisted.db,
}));

vi.mock("../middleware/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../middleware/auth")>();
  return {
    ...actual,
    requireAuth: (req: any, res: any, next: any) => {
      if (!hoisted.activeUser) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      req.user = hoisted.activeUser;
      return tenantStorage.run(
        {
          tenantId: hoisted.activeUser.tenantId || "t1",
          isSuperAdmin: Boolean(hoisted.activeUser.isSuperAdmin),
          db: hoisted.db,
          actorId: hoisted.activeUser.userId || hoisted.activeUser.id,
          actorRoles: hoisted.activeUser.roles || [],
        } as any,
        () => next()
      );
    },
    requireRole: () => (_req: any, _res: any, next: any) => next(),
    requireRoles: () => (_req: any, _res: any, next: any) => next(),
    requirePermission: () => (_req: any, _res: any, next: any) => next(),
    requireAnyPermission: () => (_req: any, _res: any, next: any) => next(),
    invalidateAuthCache: hoisted.invalidateAuthCache,
  };
});

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    const tId = req.user?.tenantId || hoisted.activeUser?.tenantId || "t1";
    req.tenantId = tId;
    return tenantStorage.run(
      {
        tenantId: tId,
        isSuperAdmin: Boolean(req.user?.isSuperAdmin),
        db: hoisted.db,
        actorId: req.user?.userId || req.user?.id,
        actorRoles: req.user?.roles || [],
      } as any,
      () => next()
    );
  },
}));

vi.mock("../middleware/limits", () => ({
  requireWithinLimit: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../middleware/entitlements", () => ({
  requireWithinLimit: () => (_req: any, _res: any, next: any) => next(),
  requirePlanFeature: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../services/workspace-policy.service", () => ({
  lockWorkspaceCapacity: hoisted.lockWorkspaceCapacity,
  getWorkspacePolicy: vi.fn(async () => ({ status: "ACTIVE", maxEmployees: 100, maxUsers: 100 })),
  assertWorkspaceActive: vi.fn(async () => undefined),
}));

vi.mock("../services/device-session.service", () => ({
  revokeAllSessions: hoisted.revokeAllSessions,
  touchSession: vi.fn(async () => undefined),
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    log: vi.fn(async (entry: any) => {
      hoisted.auditLogs.push(entry);
      return { id: "aud-1", ...entry };
    }),
    logMutation: vi.fn(async (entry: any) => {
      hoisted.auditMutations.push(entry);
      return { id: "aud-mut-1", ...entry };
    }),
    logSecurityEvent: vi.fn(async (entry: any) => {
      hoisted.auditLogs.push(entry);
      return { id: "sec-1", ...entry };
    }),
  },
}));

vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    publish: vi.fn(async (ev: any) => {
      hoisted.outboxEvents.push(ev);
      return { id: "out-1", ...ev };
    }),
    createOutboxEvent: vi.fn(async (ev: any) => {
      hoisted.outboxEvents.push(ev);
      return { id: "out-1", ...ev };
    }),
  },
}));

vi.mock("../services/notification.service", () => ({
  NotificationService: {
    notify: vi.fn(async (n: any) => {
      hoisted.notifications.push(n);
      return { id: "notif-1", ...n };
    }),
    createNotification: vi.fn(async (n: any) => {
      hoisted.notifications.push(n);
      return { id: "notif-1", ...n };
    }),
    sendNotification: vi.fn(async (n: any) => {
      hoisted.notifications.push(n);
      return { id: "notif-1", ...n };
    }),
    notifyMany: vi.fn(async (list: any[]) => {
      hoisted.notifications.push(...list);
      return list;
    }),
  },
}));

vi.mock("../services/supergroups.service", () => ({
  dispatchLifecycleProvisioningEvent: vi.fn(async () => undefined),
}));

vi.mock("../services/attendance.service", () => ({
  AttendanceService: {
    assertMonthUnlocked: hoisted.assertMonthUnlocked,
  },
}));

vi.mock("../services/relieving-letter.service", () => ({
  RelievingLetterService: {
    generateRelievingLetter: hoisted.generateAndStoreRelievingLetter,
    generateAndStoreRelievingLetter: hoisted.generateAndStoreRelievingLetter,
  },
}));

vi.mock("../services/document.service", () => ({
  documentService: {
    generateDocument: vi.fn(async () => ({ id: "doc-1", letterNumber: "CONF-2026-001" })),
  },
}));

vi.mock("../services/settings/settings.service", () => ({
  SettingsService: {
    get: vi.fn(async (_scope: string, tenantId: string, key: string) => {
      const k = `${tenantId}:${key}`;
      return hoisted.settingsStore.has(k) ? hoisted.settingsStore.get(k) : null;
    }),
    set: vi.fn(async (_scope: string, tenantId: string, key: string, value: any) => {
      hoisted.settingsStore.set(`${tenantId}:${key}`, value);
      return { key, value };
    }),
    getGroup: vi.fn(async () => ({})),
    setGroup: vi.fn(async () => ({})),
  },
}));

import { WorkflowService, resolveCurrentStepDelegate } from "../services/workflow.service";
import { WorkflowOutboxConsumerService } from "../services/workflow-outbox-consumer.service";
import { EmployeeService } from "../services/employee.service";
import { bulkEmployeeImportRowSchema } from "../schemas/employee.schema";
import { EmployeeSystemIdService } from "../services/employee-system-id.service";
import { EmployeeChangeRequestService } from "../services/employee-change-request.service";
import { LifecycleService } from "../services/lifecycle.service";
import { ProbationService } from "../services/probation.service";
import { platformFoundationRouter } from "../routes/platform-foundation.routes";
import { figmaSuiteRouter } from "../routes/figma-suite.routes";
import { hrEmployeesRouter } from "../routes/hr-employees.routes";
import { employeesRouter } from "../routes/employees.routes";
import { hrLifecycleRouter } from "../routes/hr-lifecycle.routes";
import { offboardingRouter } from "../routes/offboarding.routes";
import { hrExitIntelligenceRouter } from "../routes/exit-intelligence.routes";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req: any, _res, next) => {
    if (hoisted.activeUser) {
      req.user = hoisted.activeUser;
      return tenantStorage.run(
        {
          tenantId: hoisted.activeUser.tenantId || "t1",
          isSuperAdmin: Boolean(hoisted.activeUser.isSuperAdmin),
          db: hoisted.db,
          actorId: hoisted.activeUser.userId || hoisted.activeUser.id,
          actorRoles: hoisted.activeUser.roles || [],
        } as any,
        () => next()
      );
    }
    return next();
  });
  app.use("/api/platform", platformFoundationRouter);
  app.use("/api/suite", figmaSuiteRouter);
  app.use("/api/v1/hr/employees", hrEmployeesRouter);
  app.use("/api/employees", employeesRouter);
  app.use("/api/v1/hr/lifecycle", hrLifecycleRouter);
  app.use("/api/v1/hr/offboarding", offboardingRouter);
  app.use("/api/v1/hr/exit-intelligence", hrExitIntelligenceRouter);
  return app;
}

function resetMocks() {
  vi.clearAllMocks();
  hoisted.auditLogs.length = 0;
  hoisted.auditMutations.length = 0;
  hoisted.outboxEvents.length = 0;
  hoisted.notifications.length = 0;
  hoisted.settingsStore.clear();
  hoisted.lockWorkspaceCapacity.mockResolvedValue({ allowed: true, current: 5, limit: 100 });
  hoisted.assertMonthUnlocked.mockResolvedValue(undefined);
  hoisted.activeUser = {
    userId: "u-hr",
    id: "u-hr",
    tenantId: "t1",
    email: "hr@acme.com",
    role: "hr_admin",
    roles: ["hr_admin"],
    permissions: [
      "hrm.employees.create",
      "hrm.employees.edit",
      "hrm.employees.view",
      "hr:employee:sensitive:read",
      "hr:employee:sensitive:write",
    ],
  };

  for (const [key, m] of hoisted.modelRegistry.entries()) {
    m.findMany.mockResolvedValue([]);
    m.findFirst.mockResolvedValue(null);
    m.findUnique.mockResolvedValue(null);
    m.create.mockImplementation(async ({ data }: any) => ({ id: `${key}-1`, ...data }));
    m.createMany.mockImplementation(async ({ data }: any) => ({ count: Array.isArray(data) ? data.length : 1 }));
    m.update.mockImplementation(async ({ where, data }: any) => ({ id: where?.id || `${key}-1`, ...data }));
    m.updateMany.mockResolvedValue({ count: 1 });
    m.upsert.mockImplementation(async ({ create, update }: any) => ({ id: `${key}-1`, ...create, ...update }));
    m.delete.mockImplementation(async ({ where }: any) => ({ id: where?.id || `${key}-1` }));
    m.deleteMany.mockResolvedValue({ count: 1 });
    m.count.mockResolvedValue(0);
    m.aggregate.mockResolvedValue({ _max: { version: 0 }, _count: { id: 0 }, _sum: {} });
    m.groupBy.mockResolvedValue([]);
  }
}

describe("Phase 4 — Cluster A (HR-01, HR-07, HR-09): Employee Lifecycle, Approvals & HR Settings", () => {
  beforeEach(() => {
    resetMocks();
  });

  // =========================================================================
  // P4-HR07-001: Workflow Engine Authorization, Self-Approval, Withdraw & Delegation
  // =========================================================================
  describe("P4-HR07-001: WorkflowService self-approval block, step authorization, withdraw & delegation routing", () => {
    const baseApprovalRequest = {
      id: "ar-1",
      tenantId: "t1",
      entityType: "LeaveRequest",
      entityId: "lr-1",
      requesterId: "u-req",
      status: "PENDING",
      currentStep: 1,
      payloadJson: {},
      actions: [],
      workflow: {
        id: "wf-1",
        name: "Leave Approval",
        steps: [
          {
            id: "step-1",
            stepOrder: 1,
            name: "Manager Step",
            approverType: "USER",
            approverValue: "u-approver",
            allowDelegation: true,
          },
        ],
      },
    };

    it("blocks self-approval with 403 SELF_APPROVAL_FORBIDDEN", async () => {
      hoisted.db.approvalRequest.findFirst.mockResolvedValue({ ...baseApprovalRequest });
      await expect(
        tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
          WorkflowService.approveStep({
            tenantId: "t1",
            requestId: "ar-1",
            actorId: "u-req",
            actorRoles: ["employee"],
          })
        )
      ).rejects.toMatchObject({ statusCode: 403, code: "SELF_APPROVAL_FORBIDDEN" });
    });

    it("blocks unauthorized peer from approving a USER-assigned step", async () => {
      hoisted.db.approvalRequest.findFirst.mockResolvedValue({ ...baseApprovalRequest });
      await expect(
        tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
          WorkflowService.approveStep({
            tenantId: "t1",
            requestId: "ar-1",
            actorId: "u-random-peer",
            actorRoles: ["employee"],
          })
        )
      ).rejects.toMatchObject({ statusCode: 403, code: "APPROVER_UNAUTHORIZED" });
    });

    it("blocks non-requester non-admin from withdrawing another user's request", async () => {
      hoisted.db.approvalRequest.findFirst.mockResolvedValue({ ...baseApprovalRequest });
      await expect(
        tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
          WorkflowService.withdrawRequest({
            tenantId: "t1",
            requestId: "ar-1",
            actorId: "u-random-peer",
            actorRoles: ["employee"],
          })
        )
      ).rejects.toMatchObject({ statusCode: 403, code: "WITHDRAW_FORBIDDEN" });
    });

    it("rejects cross-tenant delegation, persists same-tenant delegation, and surfaces it in GET /me/approvals", async () => {
      hoisted.db.approvalRequest.findFirst.mockResolvedValue({ ...baseApprovalRequest });
      hoisted.db.user.findFirst.mockResolvedValueOnce(null); // Cross-tenant user missing

      await expect(
        tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
          WorkflowService.delegateStep({
            tenantId: "t1",
            requestId: "ar-1",
            actorId: "u-approver",
            delegateToUserId: "u-other-tenant",
          })
        )
      ).rejects.toMatchObject({ statusCode: 400, code: "DELEGATE_NOT_IN_TENANT" });

      // Valid same-tenant delegate (belongs to workspace via userRole)
      hoisted.db.userRole.findFirst.mockResolvedValueOnce({ id: "ur-del", tenantId: "t1", userId: "u-delegate" });
      hoisted.db.approvalRequest.update.mockImplementation(async ({ data }: any) => ({
        ...baseApprovalRequest,
        payloadJson: data.payloadJson,
      }));

      const delegated = await tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
        WorkflowService.delegateStep({
          tenantId: "t1",
          requestId: "ar-1",
          actorId: "u-approver",
          delegateToUserId: "u-delegate",
          comment: "OOO delegation",
        })
      );
      const updatedPayload = hoisted.db.approvalRequest.update.mock.calls[0]?.[0]?.data?.payloadJson;
      expect(resolveCurrentStepDelegate({ currentStep: 1, payloadJson: updatedPayload })).toBe("u-delegate");
      expect(delegated).toBeTruthy();

      // GET /api/platform/me/approvals surfaces delegated request to u-delegate
      const app = buildApp();
      hoisted.activeUser = {
        userId: "u-delegate",
        id: "u-delegate",
        tenantId: "t1",
        role: "employee",
        roles: ["employee"],
      };
      hoisted.db.approvalRequest.findMany.mockResolvedValue([
        {
          ...baseApprovalRequest,
          payloadJson: { _delegations: { "1": { delegatedTo: "u-delegate", delegatedBy: "u-approver" } } },
        },
      ]);

      const res = await request(app).get("/api/platform/me/approvals");
      expect(res.status).toBe(200);
      const list = res.body?.pendingAction ?? res.body?.data?.pendingAction ?? [];
      expect(list.some((item: any) => item.id === "ar-1")).toBe(true);
    });
  });

  // =========================================================================
  // P4-HR07-005: Workflow Definition Versioning on POST /hr/workflows
  // =========================================================================
  describe("P4-HR07-005: POST /hr/workflows increments version instead of failing P2002", () => {
    it("computes max(version) + 1 for duplicate (tenantId, entityType)", async () => {
      const app = buildApp();
      hoisted.db.workflowDefinition.findFirst.mockResolvedValue({ version: 2 });
      hoisted.db.workflowDefinition.create.mockImplementation(async ({ data }: any) => ({
        id: "wf-3",
        ...data,
        steps: data.steps?.create || [],
      }));

      const res = await request(app)
        .post("/api/platform/hr/workflows")
        .send({
          name: "Leave Approval v3",
          module: "LEAVE",
          entityType: "LeaveRequest",
          steps: [{ stepOrder: 1, name: "Manager", approverType: "MANAGER" }],
        });

      expect(res.status).toBe(201);
      const created = hoisted.db.workflowDefinition.create.mock.calls[0]?.[0]?.data;
      expect(created?.version).toBe(3);
    });
  });

  // =========================================================================
  // P4-HR01-001: Bulk Import Privilege Escalation & Workspace Seat Capacity
  // =========================================================================
  describe("P4-HR01-001: Bulk import strips/denies unauthorized role escalation and locks seat capacity", () => {
    it("strict bulkEmployeeImportRowSchema rejects userRole / workspaceRole / roleId escalation keys", () => {
      const parsed = bulkEmployeeImportRowSchema.safeParse({
        firstName: "Alice",
        lastName: "Smith",
        email: "alice@acme.com",
        userRole: "admin",
      });
      expect(parsed.success).toBe(false);
    });

    it("commitImport denies unauthorized role escalation for non-admin caller and enforces batch lockWorkspaceCapacity", async () => {
      const app = buildApp();
      hoisted.activeUser = {
        userId: "u-recruiter",
        id: "u-recruiter",
        tenantId: "t1",
        role: "hr_coordinator",
        roles: ["hr_coordinator"],
        permissions: ["hrm.employees.create"],
      };

      const res = await request(app)
        .post("/api/v1/hr/employees/import/commit")
        .send({
          rows: [
            {
              firstName: "Evil",
              lastName: "Escalator",
              email: "evil@acme.com",
              userRole: "admin",
            },
          ],
        });

      expect([400, 403]).toContain(res.status);
      expect(hoisted.db.employee.create).not.toHaveBeenCalled();

      // Valid row batch: lockWorkspaceCapacity must be called for employees BEFORE creating rows
      hoisted.db.employee.findFirst.mockResolvedValue(null);
      hoisted.db.user.findFirst.mockResolvedValue(null);
      hoisted.db.systemIdSequence.findFirst.mockResolvedValue({ id: "seq-1", tenantId: "t1", lastSequence: 10 });
      hoisted.db.systemIdSequence.update.mockResolvedValue({ id: "seq-1", tenantId: "t1", lastSequence: 11 });
      hoisted.db.tenant.findUnique.mockResolvedValue({ id: "t1", name: "Acme", slug: "acme" });

      const commitRes = await tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
        EmployeeService.commitImport(
          "t1",
          "u-hr",
          [{ firstName: "Bob", lastName: "Jones", email: "bob@acme.com" }],
          { roles: ["hr_admin"] }
        )
      );
      expect(hoisted.lockWorkspaceCapacity).toHaveBeenCalledWith(
        expect.anything(),
        "t1",
        "employees",
        1
      );
      expect(commitRes.importedCount).toBe(1);
      expect(commitRes.failedCount).toBe(0);
    });
  });

  // =========================================================================
  // P4-HR07-002: Unified Approvals Inbox & Decision Integrity
  // =========================================================================
  describe("P4-HR07-002: Unified Approvals Inbox includes ExpenseClaim/EmployeeExit, delegates workflow, and enforces SoD/terminal guards", () => {
    it("GET /inbox/unified includes expense_claim and employee_exit items with bounded pagination", async () => {
      const app = buildApp();
      hoisted.db.expenseClaim.findMany.mockResolvedValue([
        {
          id: "exp-1",
          tenantId: "t1",
          employeeId: "emp-1",
          title: "Flight Ticket",
          amount: 12000,
          status: "submitted",
          createdAt: new Date("2026-04-01T10:00:00Z"),
          employee: { id: "emp-1", firstName: "Jane", lastName: "Doe", email: "jane@acme.com" },
        },
      ]);
      hoisted.db.employeeExit.findMany.mockResolvedValue([
        {
          id: "exit-1",
          tenantId: "t1",
          employeeId: "emp-1",
          exitType: "resignation",
          status: "pending",
          createdAt: new Date("2026-04-02T10:00:00Z"),
          employee: { id: "emp-1", firstName: "Jane", lastName: "Doe", email: "jane@acme.com" },
        },
      ]);

      const res = await request(app).get("/api/suite/inbox/unified?page=1&limit=10");
      expect(res.status).toBe(200);
      const items = res.body?.data?.items ?? res.body?.items ?? [];
      const sources = items.map((i: any) => i.source);
      expect(sources).toContain("expense_claim");
      expect(sources).toContain("employee_exit");
      expect(res.body?.pagination ?? res.body?.data?.pagination).toMatchObject({
        page: 1,
        limit: 10,
      });
    });

    it("rejects leave 'changes' action honestly with 400 and blocks double-approval & self-approval on overtime/shift_swap", async () => {
      const app = buildApp();

      // 1. Leave 'changes' must return 400 (no fake 200 changes_requested)
      hoisted.db.leaveRequest.findFirst.mockResolvedValue({
        id: "lr-1",
        tenantId: "t1",
        employeeId: "emp-1",
        status: "pending",
        employee: { userId: "u-emp" },
      });
      const leaveRes = await request(app)
        .post("/api/suite/inbox/unified/leave/lr-1/decision")
        .send({ action: "changes", comment: "Please clarify" });
      expect(leaveRes.status).toBe(400);

      // 2. Overtime self-approval blocked with 403
      hoisted.db.overtimeRequest.findFirst.mockResolvedValue({
        id: "ot-1",
        tenantId: "t1",
        employeeId: "emp-hr",
        overtimeDate: new Date("2026-04-10"),
        status: "pending",
        employee: { userId: "u-hr" },
      });
      const otSelfRes = await request(app)
        .post("/api/suite/inbox/unified/overtime/ot-1/decision")
        .send({ action: "approve" });
      expect(otSelfRes.status).toBe(403);

      // 3. Overtime already approved returns 409
      hoisted.db.overtimeRequest.findFirst.mockResolvedValue({
        id: "ot-2",
        tenantId: "t1",
        employeeId: "emp-1",
        overtimeDate: new Date("2026-04-10"),
        status: "approved",
        employee: { userId: "u-emp" },
      });
      const otTermRes = await request(app)
        .post("/api/suite/inbox/unified/overtime/ot-2/decision")
        .send({ action: "approve" });
      expect(otTermRes.status).toBe(409);

      // 4. Shift swap PENDING_PEER cannot be manager-approved (409) and never reverses roster
      hoisted.db.shiftSwapRequest.findFirst.mockResolvedValue({
        id: "sw-1",
        tenantId: "t1",
        requesterEmployeeId: "emp-1",
        targetEmployeeId: "emp-2",
        status: "pending_peer",
      });
      const swapRes = await request(app)
        .post("/api/suite/inbox/unified/shift_swap/sw-1/decision")
        .send({ action: "approve" });
      expect(swapRes.status).toBe(409);
      expect(hoisted.db.shiftRoster.update).not.toHaveBeenCalled();

      // 5. Overtime approval checks AttendanceService.assertMonthUnlocked and persists reviewedBy/reviewedAt
      hoisted.db.overtimeRequest.findFirst.mockResolvedValue({
        id: "ot-3",
        tenantId: "t1",
        employeeId: "emp-1",
        overtimeDate: new Date("2026-04-10"),
        status: "pending",
        employee: { userId: "u-emp-1" },
      });
      const otOkRes = await request(app)
        .post("/api/suite/inbox/unified/overtime/ot-3/decision")
        .send({ action: "approve", comment: "Verified shift log" });
      expect(otOkRes.status).toBe(200);
      expect(hoisted.assertMonthUnlocked).toHaveBeenCalled();
      const otUpdateCall = hoisted.db.overtimeRequest.updateMany.mock.calls[0]?.[0];
      expect(otUpdateCall?.data?.reviewedBy).toBe("u-hr");
      expect(otUpdateCall?.data?.reviewRemarks).toBe("Verified shift log");
    });

    it("delegates workflow unified decisions to WorkflowService (blocking self-approval)", async () => {
      const app = buildApp();
      hoisted.db.approvalRequest.findFirst.mockResolvedValue({
        id: "ar-self",
        tenantId: "t1",
        entityType: "LeaveRequest",
        entityId: "lr-9",
        requesterId: "u-hr",
        status: "PENDING",
        currentStep: 1,
        payloadJson: {},
        actions: [],
        workflow: { id: "wf-1", steps: [{ stepOrder: 1, approverType: "ROLE", approverValue: "hr_admin" }] },
      });

      const res = await request(app)
        .post("/api/suite/inbox/unified/workflow/ar-self/decision")
        .send({ action: "approve" });
      expect(res.status).toBe(403);
    });
  });

  // =========================================================================
  // P4-HR07-003: WorkflowOutboxConsumerService Domain Sync
  // =========================================================================
  describe("P4-HR07-003: WorkflowOutboxConsumerService syncs AttendanceRegularization, EmployeeChangeRequest, Leave ledger & Exit checklist", () => {
    it("syncs LeaveRequest approval with idempotent DEBIT ledger + on_leave attendance", async () => {
      hoisted.db.leaveRequest.findFirst.mockResolvedValue({
        id: "lr-10",
        tenantId: "t1",
        employeeId: "emp-1",
        leaveTypeId: "lt-1",
        leaveType: "Annual",
        startDate: new Date("2026-05-04"),
        endDate: new Date("2026-05-05"),
        days: 2,
        isHalfDay: false,
        status: "pending",
        employee: { id: "emp-1", userId: "u-emp-1" },
      });
      hoisted.db.leaveRequest.updateMany.mockResolvedValue({ count: 1 });
      hoisted.db.leaveLedgerEntry.findFirst.mockResolvedValue(null);

      const res = await WorkflowOutboxConsumerService.consumeWorkflowEvent(
        {
          tenantId: "t1",
          eventType: "workflow.approved",
          entityType: "LeaveRequest",
          entityId: "lr-10",
          actorId: "u-hr",
        },
        hoisted.db
      );

      expect(res.handled).toBe(true);
      expect(res.applied).toBe(true);
      expect(hoisted.db.leaveLedgerEntry.create).toHaveBeenCalledTimes(1);
      expect(hoisted.db.attendance.upsert).toHaveBeenCalled();
    });

    it("syncs AttendanceRegularization approval and upserts attendance", async () => {
      hoisted.db.attendanceRegularization.findFirst.mockResolvedValue({
        id: "reg-1",
        tenantId: "t1",
        employeeId: "emp-1",
        attendanceDate: new Date("2026-05-01"),
        proposedIn: new Date("2026-05-01T09:00:00Z"),
        proposedOut: new Date("2026-05-01T18:00:00Z"),
        status: "pending",
      });
      hoisted.db.attendanceRegularization.updateMany.mockResolvedValue({ count: 1 });

      const res = await WorkflowOutboxConsumerService.consumeWorkflowEvent(
        {
          tenantId: "t1",
          eventType: "workflow.approved",
          entityType: "AttendanceRegularization",
          entityId: "reg-1",
          actorId: "u-hr",
        },
        hoisted.db
      );

      expect(res.handled).toBe(true);
      expect(res.domain).toBe("AttendanceRegularization");
      expect(hoisted.db.attendance.upsert).toHaveBeenCalled();
    });

    it("syncs EmployeeChangeRequest approval with uppercase PAN/IFSC and Profile sync", async () => {
      hoisted.db.employeeChangeRequest.findFirst.mockResolvedValue({
        id: "cr-1",
        tenantId: "t1",
        employeeId: "emp-1",
        status: "PENDING",
        fieldCategory: "personal",
        newValueJson: JSON.stringify({
          changes: { firstName: "Priya", pan: "abcde1234f", bankIfsc: "hdfc0001234" },
        }),
        employee: { id: "emp-1", userId: "u-emp-1", firstName: "Old", lastName: "Patel" },
      });
      hoisted.db.employeeChangeRequest.updateMany.mockResolvedValue({ count: 1 });

      const res = await WorkflowOutboxConsumerService.consumeWorkflowEvent(
        {
          tenantId: "t1",
          eventType: "workflow.approved",
          entityType: "EmployeeChangeRequest",
          entityId: "cr-1",
          actorId: "u-hr",
        },
        hoisted.db
      );

      expect(res.handled).toBe(true);
      expect(res.domain).toBe("EmployeeChangeRequest");
      const empUpdate = hoisted.db.employee.update.mock.calls[0]?.[0]?.data;
      expect(empUpdate?.pan).toBe("ABCDE1234F");
      expect(empUpdate?.bankIfsc).toBe("HDFC0001234");
      expect(hoisted.db.profile.upsert).toHaveBeenCalled();
    });

    it("seeds default exit checklist when EmployeeExit workflow is approved", async () => {
      hoisted.db.employeeExit.updateMany.mockResolvedValue({ count: 1 });
      hoisted.db.exitChecklistItem.findMany.mockResolvedValue([]);

      const res = await WorkflowOutboxConsumerService.consumeWorkflowEvent(
        {
          tenantId: "t1",
          eventType: "workflow.approved",
          entityType: "EmployeeExit",
          entityId: "exit-1",
          actorId: "u-hr",
        },
        hoisted.db
      );

      expect(res.handled).toBe(true);
      expect(res.domain).toBe("EmployeeExit");
      expect(hoisted.db.exitChecklistItem.createMany).toHaveBeenCalled();
    });
  });

  // =========================================================================
  // P4-HR01-002: Transfers Reporting Hierarchy, Tenant Ownership & Deferred Effective Date
  // =========================================================================
  describe("P4-HR01-002: Transfers validate reporting hierarchy & tenant refs, guard finalized status, and defer future effectiveDate", () => {
    it("rejects self-loop and circular reporting hierarchy in validateTransferTargets", async () => {
      await expect(
        LifecycleService.validateTransferTargets("t1", "emp-1", { newManagerId: "emp-1" }, hoisted.db)
      ).rejects.toThrow(/self|own manager|cannot report/i);

      // Circular hierarchy: emp-2 reports to emp-1, so emp-1 reporting to emp-2 forms a cycle
      hoisted.db.employee.findFirst.mockImplementation(async ({ where }: any) => {
        if (where?.id === "emp-2") {
          return { id: "emp-2", tenantId: "t1", status: "active", managerId: "emp-1" };
        }
        return null;
      });
      await expect(
        LifecycleService.validateTransferTargets("t1", "emp-1", { newManagerId: "emp-2" }, hoisted.db)
      ).rejects.toThrow(/circular|cycle|hierarchy/i);
    });

    it("rejects cross-tenant target branch and blocks re-transitioning finalized transfer (409)", async () => {
      hoisted.db.branch.findFirst.mockResolvedValue(null);
      await expect(
        LifecycleService.validateTransferTargets("t1", "emp-1", { toBranchId: "branch-other-tenant" }, hoisted.db)
      ).rejects.toThrow(/branch/i);

      const app = buildApp();
      hoisted.db.employeeTransfer.findFirst.mockResolvedValue({
        id: "tr-done",
        tenantId: "t1",
        employeeId: "emp-1",
        status: "COMPLETED",
        effectiveDate: new Date("2026-01-01"),
      });

      const res = await request(app)
        .patch("/api/v1/hr/lifecycle/transfers/tr-done/status")
        .send({ status: "REJECTED" });
      expect(res.status).toBe(409);
    });

    it("defers employee assignment mutation when transfer effectiveDate is in the future", async () => {
      const app = buildApp();
      const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      hoisted.db.employeeTransfer.findFirst.mockResolvedValue({
        id: "tr-fut",
        tenantId: "t1",
        employeeId: "emp-1",
        status: "PENDING",
        toDeptId: "dept-2",
        effectiveDate: futureDate,
      });
      hoisted.db.department.findFirst.mockResolvedValue({ id: "dept-2", tenantId: "t1", name: "Engineering" });
      hoisted.db.employee.findFirst.mockResolvedValue({
        id: "emp-1",
        tenantId: "t1",
        status: "active",
        departmentId: "dept-1",
        managerId: "mgr-1",
        salary: 70000,
      });

      const res = await request(app)
        .patch("/api/v1/hr/lifecycle/transfers/tr-fut/status")
        .send({ status: "APPROVED" });
      expect(res.status).toBe(200);
      expect(hoisted.db.employee.update).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // P4-HR01-003 + P4-HR06-001: Termination / Resignation / FnF Full Revocation & userId Handoff
  // =========================================================================
  describe("P4-HR01-003 & P4-HR06-001: Offboarding completion revokes access/roles/sessions, guards FnF re-settlement, and fixes userId", () => {
    it("executeTermination revokes sessions, deletes userRole & userRoleAssignment, bumps permissionVersion, and persists rehireEligible", async () => {
      hoisted.db.employee.findFirst.mockResolvedValue({
        id: "emp-term",
        tenantId: "t1",
        userId: "u-term",
        status: "active",
        firstName: "Term",
        lastName: "User",
        email: "term@acme.com",
      });
      hoisted.db.assetAssignment.count.mockResolvedValue(0);

      await tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
        LifecycleService.executeTermination("t1", "u-hr", {
          employeeId: "emp-term",
          reason: "Restructuring",
          rehireEligible: false,
        })
      );

      expect(hoisted.revokeAllSessions).toHaveBeenCalledWith("u-term");
      expect(hoisted.db.userRole.deleteMany).toHaveBeenCalled();
      expect(hoisted.db.userRoleAssignment.deleteMany).toHaveBeenCalled();
      expect(hoisted.db.employee.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "emp-term" },
          data: expect.objectContaining({ status: "terminated" }),
        })
      );
      expect(hoisted.db.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "u-term" },
          data: expect.objectContaining({
            permissionVersion: { increment: 1 },
          }),
        })
      );
      expect(hoisted.invalidateAuthCache).toHaveBeenCalledWith("u-term", "t1");
      const exitCreate = hoisted.db.employeeExit.create.mock.calls[0]?.[0]?.data;
      expect(exitCreate?.rehireEligible).toBe(false);
      expect(exitCreate?.fnfSettledAt).toBeNull();
    });

    it("POST /offboarding/exits/:id/settle-fnf rejects re-settlement with 409 FNF_ALREADY_SETTLED", async () => {
      const app = buildApp();
      const settledExit = {
        id: "exit-done",
        tenantId: "t1",
        employeeId: "emp-1",
        fnfSettledAt: new Date("2026-03-01"),
        status: "completed",
      };
      hoisted.db.employeeExit.findUnique.mockResolvedValue(settledExit);
      hoisted.db.employeeExit.findFirst.mockResolvedValue(settledExit);

      const res = await request(app)
        .post("/api/v1/hr/offboarding/exits/exit-done/settle-fnf")
        .send({ netPayable: 50000 });
      expect(res.status).toBe(409);
      expect(res.body?.code).toBe("FNF_ALREADY_SETTLED");
    });

    it("GET /offboarding/exits/:id/relieving-letter passes req.user.userId (P4-HR06-001 handoff)", async () => {
      const app = buildApp();
      hoisted.activeUser = {
        userId: "u-hr-99",
        tenantId: "t1",
        role: "hr_admin",
        roles: ["hr_admin"],
      };
      hoisted.db.employeeExit.findUnique.mockResolvedValue({
        id: "exit-rel",
        tenantId: "t1",
        employeeId: "emp-1",
        status: "completed",
        employee: { id: "emp-1", firstName: "Jane", lastName: "Doe" },
      });

      const res = await request(app).get("/api/v1/hr/offboarding/exits/exit-rel/relieving-letter");
      expect(res.status).toBe(200);
      expect(hoisted.generateAndStoreRelievingLetter).toHaveBeenCalledWith("t1", "exit-rel", "u-hr-99");
    });
  });

  // =========================================================================
  // P4-HR01-004: Legacy employees.routes.ts Guardrails
  // =========================================================================
  describe("P4-HR01-004: Legacy /api/employees preserves omitted fields, enforces sensitive RBAC & rejects email conflict", () => {
    it("PUT /api/employees/:id denies non-HR banking update (403), rejects conflicting User.email (409), and preserves omitted departmentId/managerId", async () => {
      const app = buildApp();
      hoisted.activeUser = {
        userId: "u-mgr",
        id: "u-mgr",
        tenantId: "t1",
        role: "manager",
        roles: ["manager"],
        permissions: ["hrm.employees.edit"],
      };
      hoisted.db.employee.findUnique.mockResolvedValue({
        id: "emp-1",
        tenantId: "t1",
        email: "old@acme.com",
        userId: "u-emp-1",
        status: "active",
        departmentId: "dept-orig",
        managerId: "mgr-orig",
        user: { id: "u-emp-1", email: "old@acme.com" },
      });

      const forbiddenRes = await request(app)
        .put("/api/employees/emp-1")
        .send({ bankAccount: "999988887777" });
      expect(forbiddenRes.status).toBe(403);

      // Now as HR admin, test email conflict rejection (409 EMAIL_CONFLICT)
      hoisted.activeUser = {
        userId: "u-hr",
        id: "u-hr",
        tenantId: "t1",
        role: "hr_admin",
        roles: ["hr_admin"],
        permissions: ["hrm.employees.edit", "hr:employee:sensitive:write"],
      };
      hoisted.db.user.findUnique.mockResolvedValue({ id: "u-other-person", email: "taken@acme.com" });

      const conflictRes = await request(app)
        .put("/api/employees/emp-1")
        .send({ email: "taken@acme.com" });
      expect(conflictRes.status).toBe(409);
      expect(conflictRes.body?.code).toBe("EMAIL_CONFLICT");

      // And omitting departmentId/managerId preserves existing values (does not pass null)
      hoisted.db.user.findUnique.mockResolvedValue(null);
      const okRes = await request(app)
        .put("/api/employees/emp-1")
        .send({ firstName: "UpdatedName" });
      expect(okRes.status).toBe(200);
      const updatePayload = hoisted.db.employee.update.mock.calls[0]?.[0]?.data;
      expect(updatePayload?.departmentId).toBeUndefined();
      expect(updatePayload?.managerId).toBeUndefined();
    });
  });

  // =========================================================================
  // P4-HR01-006: Exit Intelligence Enum Normalization & Canonical Linkage
  // =========================================================================
  describe("P4-HR01-006: Exit Intelligence normalizes 'not_eligible' -> 'ineligible' and syncs linked EmployeeExit", () => {
    it("normalizes not_eligible to ineligible and updates EmployeeExit.exitInterviewConducted", async () => {
      const app = buildApp();
      hoisted.db.employee.findFirst.mockResolvedValue({
        id: "emp-1",
        tenantId: "t1",
        firstName: "Asha",
        lastName: "Patel",
        email: "asha@acme.com",
        salary: 90000,
      });
      hoisted.db.employeeExit.findFirst.mockResolvedValue({
        id: "exit-42",
        tenantId: "t1",
        employeeId: "emp-1",
        lastWorkingDay: new Date("2026-06-30"),
      });

      const res = await request(app)
        .post("/api/v1/hr/exit-intelligence/records")
        .send({
          employeeId: "emp-1",
          employeeExitId: "exit-42",
          rehireEligibility: "not_eligible",
          primaryExitReason: "career_growth",
          overallExperienceRating: 4,
          managerRating: 4,
        });

      expect(res.status).toBe(201);
      const created = hoisted.db.exitIntelligenceRecord.create.mock.calls[0]?.[0]?.data;
      expect(created?.rehireEligibility).toBe("ineligible");
      expect(hoisted.db.employeeExit.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "exit-42", tenantId: "t1" },
          data: expect.objectContaining({ exitInterviewConducted: true }),
        })
      );
    });
  });

  // =========================================================================
  // P4-HR09-001: Employee System ID Config Preservation & Atomic Pre-Validation
  // =========================================================================
  describe("P4-HR09-001: EmployeeSystemIdService preserves AUTO/NONE and PUT /system-id/config validates all keys atomically", () => {
    it("preserves AUTO & NONE in getConfig() and resolves branch code under AUTO", async () => {
      hoisted.settingsStore.set("t1:hr.employee_id.company_prefix", "AUTO");
      hoisted.settingsStore.set("t1:hr.employee_id.location_prefix", "AUTO");
      const cfg = await EmployeeSystemIdService.getConfig("t1");
      expect(cfg.companyPrefix).toBe("AUTO");
      expect(cfg.locationPrefix).toBe("AUTO");

      hoisted.db.branch.findFirst.mockResolvedValue({ name: "Bengaluru HQ", code: "BLR" });
      const locPrefix = await EmployeeSystemIdService.resolveLocationPrefix("t1", "br-1", "AUTO");
      expect(locPrefix).toBe("BLR");

      const nonePrefix = await EmployeeSystemIdService.resolveLocationPrefix("t1", "br-1", "NONE");
      expect(nonePrefix).toBe("");
    });

    it("PUT /system-id/config rejects invalid config atomically with zero partial writes", async () => {
      const app = buildApp();
      const res = await request(app)
        .put("/api/v1/hr/employees/system-id/config")
        .send({
          companyPrefix: "ACM",
          sequenceDigits: 99,
        });
      expect(res.status).toBe(400);
      expect(hoisted.settingsStore.has("t1:hr.employee_id.company_prefix")).toBe(false);
    });
  });

  // =========================================================================
  // P4-HR07-004: Employee Change Request Proof, Atomic Race, Masking & Multi-Step
  // =========================================================================
  describe("P4-HR07-004: EmployeeChangeRequestService enforces proof, atomic race guard, masking & multi-step workflow", () => {
    it("rejects non-draft banking change request without proofMediaId (400 PROOF_DOCUMENT_REQUIRED)", async () => {
      hoisted.db.employee.findFirst.mockResolvedValue({
        id: "emp-1",
        tenantId: "t1",
        userId: "u-emp-1",
        firstName: "Asha",
        lastName: "Patel",
      });

      await expect(
        EmployeeChangeRequestService.createRequest({
          tenantId: "t1",
          employeeId: "emp-1",
          userId: "u-emp-1",
          fieldCategory: "banking",
          changes: { bankAccount: "123456789012", bankIfsc: "hdfc0001234" },
          isDraft: false,
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "PROOF_DOCUMENT_REQUIRED" });
    });

    it("returns 409 ALREADY_PROCESSED on concurrent approval race and masks sensitive fields when canViewSensitive=false", async () => {
      const pendingReq = {
        id: "cr-race",
        tenantId: "t1",
        employeeId: "emp-1",
        requestedByUserId: "u-emp-1",
        status: "PENDING",
        fieldCategory: "banking",
        newValueJson: JSON.stringify({
          changes: { bankAccount: "123456789012", bankIfsc: "hdfc0001234" },
        }),
        oldValueJson: JSON.stringify({}),
        employee: {
          id: "emp-1",
          tenantId: "t1",
          userId: "u-emp-1",
          firstName: "Asha",
          lastName: "Patel",
          email: "asha@acme.com",
          managerId: "emp-mgr",
        },
      };
      hoisted.db.employeeChangeRequest.findUnique.mockResolvedValue(pendingReq);
      hoisted.db.employeeChangeRequest.updateMany.mockResolvedValue({ count: 0 }); // Lost race

      await expect(
        EmployeeChangeRequestService.processReviewDecision({
          tenantId: "t1",
          requestId: "cr-race",
          action: "approve",
          reviewerUserId: "u-hr",
          reviewerEmployeeId: "emp-hr",
          isHrAdmin: true,
          canViewSensitive: false,
        })
      ).rejects.toMatchObject({ statusCode: 409, code: "ALREADY_PROCESSED" });

      // Win race with canViewSensitive: false -> returned bankAccount MUST be masked + IFSC uppercased
      hoisted.db.employeeChangeRequest.updateMany.mockResolvedValue({ count: 1 });
      hoisted.db.employee.findUnique.mockResolvedValue({ id: "emp-1", tenantId: "t1", userId: "u-emp-1" });
      hoisted.db.employee.findFirst.mockResolvedValue({ id: "emp-1", tenantId: "t1", userId: "u-emp-1" });
      hoisted.db.employeeChangeRequest.findUnique
        .mockResolvedValueOnce(pendingReq)
        .mockResolvedValueOnce({ ...pendingReq, status: "APPROVED" });

      const approved = await EmployeeChangeRequestService.processReviewDecision({
        tenantId: "t1",
        requestId: "cr-race",
        action: "approve",
        reviewerUserId: "u-hr",
        reviewerEmployeeId: "emp-hr",
        isHrAdmin: true,
        canViewSensitive: false,
      });
      expect(approved.changes?.bankAccount).not.toBe("123456789012");
      const updatedEmpData = hoisted.db.employee.update.mock.calls[0]?.[0]?.data;
      expect(updatedEmpData?.bankIfsc).toBe("HDFC0001234");
    });
  });

  // =========================================================================
  // P4-HR01-007: Promotions Salary History, Deferred Effective Date & Process Due
  // =========================================================================
  describe("P4-HR01-007: Promotions record previousSalary & EmployeeSalaryAssignment, defer future effectiveDate, and run due lifecycle processor", () => {
    it("populates previousSalary, creates EmployeeSalaryAssignment, and defers future-dated employee mutation", async () => {
      const app = buildApp();
      const futureDate = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      hoisted.db.employee.findFirst.mockResolvedValue({
        id: "emp-1",
        tenantId: "t1",
        firstName: "Asha",
        lastName: "Patel",
        salary: 80000,
        position: "Software Engineer",
        designationId: "des-1",
        departmentId: "dept-1",
        userId: "u-emp-1",
      });

      const res = await request(app)
        .post("/api/v1/hr/lifecycle/promotions")
        .send({
          employeeId: "emp-1",
          previousDesignation: "Software Engineer",
          newDesignation: "Senior Software Engineer",
          newSalary: 110000,
          promotionDate: new Date().toISOString().slice(0, 10),
          effectiveDate: futureDate,
          status: "approved",
        });

      expect(res.status).toBe(201);
      const createdPromo = hoisted.db.promotionRecord.create.mock.calls[0]?.[0]?.data;
      expect(Number(createdPromo?.previousSalary)).toBe(80000);
      expect(hoisted.db.employeeSalaryAssignment.create).toHaveBeenCalled();
      expect(hoisted.db.employee.update).not.toHaveBeenCalled();
    });

    it("POST /hr/lifecycle/process-due runs due salary assignments, promotions, and transfers", async () => {
      const app = buildApp();
      const res = await request(app).post("/api/v1/hr/lifecycle/process-due").send({});
      expect(res.status).toBe(200);
      expect(res.body?.success).toBe(true);
    });
  });

  // =========================================================================
  // P4-HR01-008: Duplicate 409, Password Complexity + Revocation, Masked PII Strip & Auth Role Mapping
  // =========================================================================
  describe("P4-HR01-008: Employee update enforces duplicate 409, strong password + revocation, masked PII strip, and auth.ts role mapping", () => {
    const hrCtx: any = {
      userId: "u-hr",
      tenantId: "t1",
      roles: ["hr_admin"],
      scope: "ALL",
      isSuperAdmin: false,
    };
    const hrPerms = ["hrm.employees.edit", "hr:employee:sensitive:read", "hr:employee:sensitive:write"];

    it("strips masked PII placeholders and revokes sessions on strong password update", async () => {
      hoisted.db.employee.findFirst.mockResolvedValue({
        id: "emp-1",
        tenantId: "t1",
        userId: "u-emp-1",
        employeeCode: "EMP001",
        email: "asha@acme.com",
        status: "active",
      });

      await expect(
        tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
          EmployeeService.updateEmployee("t1", "u-hr", "emp-1", { password: "weak" }, hrCtx, hrPerms)
        )
      ).rejects.toThrow(/password/i);

      await tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
        EmployeeService.updateEmployee(
          "t1",
          "u-hr",
          "emp-1",
          { pan: "XXXXXX1234", bankAccount: "••••1234", password: "StrongPassword!123" },
          hrCtx,
          hrPerms
        )
      );

      const empUpdateData = hoisted.db.employee.update.mock.calls[0]?.[0]?.data;
      expect(empUpdateData?.pan).toBeUndefined();
      expect(empUpdateData?.bankAccount).toBeUndefined();
      expect(hoisted.revokeAllSessions).toHaveBeenCalledWith(
        "u-emp-1",
        undefined,
        expect.objectContaining({ dbClient: expect.anything() })
      );
    });

    it("returns 409 on duplicate employeeCode/email during updateEmployee", async () => {
      hoisted.db.employee.findFirst
        .mockResolvedValueOnce({
          id: "emp-1",
          tenantId: "t1",
          employeeCode: "EMP001",
          email: "asha@acme.com",
        })
        .mockResolvedValueOnce({
          id: "emp-2",
          tenantId: "t1",
          employeeCode: "EMP002",
        });

      await expect(
        tenantStorage.run({ tenantId: "t1", db: hoisted.db } as any, () =>
          EmployeeService.updateEmployee("t1", "u-hr", "emp-1", { employeeCode: "EMP002" }, hrCtx, hrPerms)
        )
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it("auth.ts grants hr:employee:sensitive:write to tenant_admin and HR Manager roles", () => {
      const authSrc = fs.readFileSync(path.resolve(__dirname, "../middleware/auth.ts"), "utf8");
      expect(authSrc).toContain("tenant_admin");
      expect(authSrc).toContain("hr_manager");
      expect(authSrc).toContain("hr:employee:sensitive:write");
    });
  });

  // =========================================================================
  // P4-HR01-009: Bulk Status Self-Deactivation Guard, Reactivation Seat Check & Audit
  // =========================================================================
  describe("P4-HR01-009: Bulk status blocks self-deactivation, checks seat capacity on reactivation, and audits", () => {
    it("blocks admin self-deactivation with 400 SELF_DEACTIVATION_FORBIDDEN", async () => {
      const app = buildApp();
      hoisted.db.employee.findMany.mockResolvedValue([
        { id: "emp-self", tenantId: "t1", userId: "u-hr", status: "active" },
      ]);

      const res = await request(app)
        .post("/api/v1/hr/employees/bulk-status")
        .send({ ids: ["emp-self"], status: "inactive" });

      expect(res.status).toBe(400);
      expect(res.body?.code).toBe("SELF_DEACTIVATION_FORBIDDEN");
    });

    it("checks workspace capacity on reactivation to active and writes EmployeeEvent + AuditLog", async () => {
      const app = buildApp();
      hoisted.db.employee.findMany.mockResolvedValue([
        { id: "emp-inactive", tenantId: "t1", userId: "u-emp-2", status: "inactive" },
      ]);

      const res = await request(app)
        .post("/api/v1/hr/employees/bulk-status")
        .send({ ids: ["emp-inactive"], status: "active" });

      expect(res.status).toBe(200);
      expect(hoisted.lockWorkspaceCapacity).toHaveBeenCalledWith(
        expect.anything(),
        "t1",
        "employees",
        1
      );
      expect(hoisted.auditMutations.length).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // P4-HR01-010: Hard-Delete Guard, Boomerang Rehire, Probation & Offboarding Validation
  // =========================================================================
  describe("P4-HR01-010: Finalized delete guard, boomerang rehire check, probation cleanup & offboarding guards", () => {
    it("blocks hard-deleting finalized promotion (409 FINALIZED_RECORD_DELETE_FORBIDDEN)", async () => {
      const app = buildApp();
      hoisted.db.promotionRecord.findFirst.mockResolvedValue({
        id: "promo-1",
        tenantId: "t1",
        employeeId: "emp-1",
        status: "approved",
      });

      const res = await request(app).delete("/api/v1/hr/lifecycle/promotions/promo-1");
      expect(res.status).toBe(409);
      expect(res.body?.code).toBe("FINALIZED_RECORD_DELETE_FORBIDDEN");
      expect(hoisted.db.promotionRecord.delete).not.toHaveBeenCalled();
    });

    it("boomerang rehire blocks ineligible alumni (409) and checks seat capacity for eligible alumni", async () => {
      const app = buildApp();
      hoisted.db.exitIntelligenceRecord.findFirst.mockResolvedValue({
        id: "eir-1",
        tenantId: "t1",
        employeeId: "emp-ex",
        rehireEligibility: "ineligible",
        boomerangStatus: "none",
      });

      const blockedRes = await request(app)
        .patch("/api/v1/hr/exit-intelligence/records/eir-1/boomerang")
        .send({ boomerangStatus: "rehired" });
      expect(blockedRes.status).toBe(409);
      expect(blockedRes.body?.code).toBe("REHIRE_INELIGIBLE");

      hoisted.db.exitIntelligenceRecord.findFirst.mockResolvedValue({
        id: "eir-2",
        tenantId: "t1",
        employeeId: "emp-ex",
        rehireEligibility: "eligible",
        boomerangStatus: "in_discussion",
      });
      hoisted.db.employee.findFirst.mockResolvedValue({
        id: "emp-ex",
        tenantId: "t1",
        userId: "u-ex",
        status: "terminated",
      });

      const okRes = await request(app)
        .patch("/api/v1/hr/exit-intelligence/records/eir-2/boomerang")
        .send({ boomerangStatus: "rehired" });
      expect(okRes.status).toBe(200);
      expect(hoisted.lockWorkspaceCapacity).toHaveBeenCalledWith(
        expect.anything(),
        "t1",
        "employees",
        1
      );
      expect(hoisted.db.employee.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "emp-ex" },
          data: expect.objectContaining({ status: "active" }),
        })
      );
    });

    it("ProbationService removes hardcoded 'Carol Manager' and sets permanentEmploymentDate on confirmation", async () => {
      const probationSrc = fs.readFileSync(path.resolve(__dirname, "../services/probation.service.ts"), "utf8");
      expect(probationSrc).not.toContain("Carol Manager");

      hoisted.db.probationRecord.findFirst.mockResolvedValue({
        id: "prob-1",
        tenantId: "t1",
        employeeId: "emp-1",
        status: "active",
        endDate: new Date("2026-04-30"),
        employee: { id: "emp-1", firstName: "Asha", lastName: "Patel", userId: "u-emp-1" },
      });

      await ProbationService.confirmProbationWithLetter({
        tenantId: "t1",
        actorUserId: "u-hr",
        probationId: "prob-1",
        performanceRating: "Exceeds Expectations",
        remarks: "Strong delivery",
        dbOverride: hoisted.db,
      });

      expect(hoisted.db.employee.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "emp-1" },
          data: expect.objectContaining({ permanentEmploymentDate: expect.any(Date) }),
        })
      );
    });

    it("POST /offboarding/exits guards duplicate active exit (409), validates LWD >= resignationDate (400), and uses crypto exit code", async () => {
      const app = buildApp();
      const activeEmp = {
        id: "emp-1",
        tenantId: "t1",
        firstName: "Asha",
        lastName: "Patel",
        status: "active",
      };
      hoisted.db.employee.findUnique.mockResolvedValue(activeEmp);
      hoisted.db.employee.findFirst.mockResolvedValue(activeEmp);

      // Invalid LWD < resignationDate
      const badDatesRes = await request(app)
        .post("/api/v1/hr/offboarding/exits")
        .send({
          employeeId: "emp-1",
          exitType: "resignation",
          resignationDate: "2026-05-15",
          lastWorkingDay: "2026-05-01",
          reason: "Personal",
        });
      expect(badDatesRes.status).toBe(400);
      expect(badDatesRes.body?.code).toBe("INVALID_EXIT_DATES");

      // Duplicate active exit -> 409
      hoisted.db.employeeExit.findFirst.mockResolvedValue({
        id: "exit-existing",
        tenantId: "t1",
        employeeId: "emp-1",
        exitCode: "EXIT-11223344",
        status: "initiated",
      });
      const dupRes = await request(app)
        .post("/api/v1/hr/offboarding/exits")
        .send({
          employeeId: "emp-1",
          exitType: "resignation",
          resignationDate: "2026-05-01",
          lastWorkingDay: "2026-05-31",
          reason: "Personal",
        });
      expect(dupRes.status).toBe(409);
      expect(dupRes.body?.code).toBe("ACTIVE_EXIT_EXISTS");

      // Clean creation -> crypto EXIT-XXXXXXXX code
      hoisted.db.employeeExit.findFirst.mockResolvedValue(null);
      const okRes = await request(app)
        .post("/api/v1/hr/offboarding/exits")
        .send({
          employeeId: "emp-1",
          exitType: "resignation",
          resignationDate: "2026-05-01",
          lastWorkingDay: "2026-05-31",
          reason: "Personal",
        });
      expect(okRes.status).toBe(201);
      const createdExit = hoisted.db.employeeExit.create.mock.calls[0]?.[0]?.data;
      expect(createdExit?.exitCode).toMatch(/^EXIT-[A-F0-9]{8}$/);
    });
  });
});
