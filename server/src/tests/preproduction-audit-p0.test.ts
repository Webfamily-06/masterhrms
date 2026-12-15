import http from "http";
import fs from "fs";
import path from "path";
import vm from "vm";
import ts from "typescript";
import express from "express";
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { generateToken } from "../lib/jwt";

const mockState = vi.hoisted(() => ({
  mutationWrites: 0,
  auditEvents: [] as Array<{ action: string; entityType: string; entityId: string }>,
  sessions: new Map<string, any>(),
  users: new Map<string, any>(),
  employees: [
    {
      id: "emp-a1",
      tenantId: "tenant-a",
      userId: "user-emp-a1",
      firstName: "Alice",
      lastName: "One",
      email: "alice@tenanta.local",
      employeeCode: "E001",
      pan: "ABCDE1234F",
      aadhaar: "123412341234",
      bankAccount: "999988887777",
      salary: 80000,
      managerId: "emp-mgr-a",
      status: "active",
      department: { id: "dept-1", name: "Engineering" },
      salaryAssignments: [],
      taxDeclarations: [],
      user: { profile: { avatarUrl: null } },
    },
    {
      id: "emp-a2",
      tenantId: "tenant-a",
      userId: "user-emp-a2",
      firstName: "Bob",
      lastName: "Two",
      email: "bob@tenanta.local",
      employeeCode: "E002",
      pan: "XYZAB5678C",
      aadhaar: "555566667777",
      bankAccount: "111122223333",
      salary: 95000,
      managerId: "emp-mgr-a",
      status: "active",
      department: { id: "dept-1", name: "Engineering" },
      salaryAssignments: [],
      taxDeclarations: [],
      user: { profile: { avatarUrl: null } },
    },
  ],
  payslips: [
    {
      id: "slip-a2",
      tenantId: "tenant-a",
      employeeId: "emp-a2",
      payrollRunId: "run-calc-1",
      periodMonth: 12,
      periodYear: 2026,
      grossSalary: 95000,
      netSalary: 82000,
      employee: { id: "emp-a2", userId: "user-emp-a2", firstName: "Bob", lastName: "Two", email: "bob@tenanta.local" },
      payrollRun: { id: "run-calc-1", status: "completed", approvalStatus: "calculated" },
      tenant: { name: "Tenant A", slug: "tenant-a", logoUrl: null },
    },
  ],
  payrollRuns: [
    {
      id: "run-calc-1",
      tenantId: "tenant-a",
      periodMonth: 12,
      periodYear: 2026,
      status: "completed",
      approvalStatus: "calculated",
      payslips: [{ id: "slip-a2" }],
    },
    {
      id: "run-approved-1",
      tenantId: "tenant-a",
      periodMonth: 11,
      periodYear: 2026,
      status: "completed",
      approvalStatus: "approved",
      approvedBy: "checker-user",
      payslips: [{ id: "slip-a2" }],
    },
  ],
  taxDeclarations: [
    {
      id: "decl-a2",
      tenantId: "tenant-a",
      employeeId: "emp-a2",
      financialYear: "2026-27",
      status: "submitted",
      employee: { id: "emp-a2", userId: "user-emp-a2" },
      proofs: [],
    },
  ],
  taxProofs: [
    {
      id: "proof-a2",
      declarationId: "decl-a2",
      section: "80C",
      declaredAmount: 150000,
      approvedAmount: 0,
      status: "pending",
    },
  ],
  leaveRequests: [
    {
      id: "leave-a2",
      tenantId: "tenant-a",
      employeeId: "emp-a2",
      status: "pending",
      leaveTypeId: "lt-1",
      totalDays: 2,
      employee: { id: "emp-a2", userId: "user-emp-a2", managerId: "emp-mgr-a" },
      leaveType: { id: "lt-1", name: "Earned Leave" },
    },
  ],
  todos: [
    {
      id: "todo-a2",
      tenantId: "tenant-a",
      userId: "user-emp-a2",
      title: "Private Salary Audit Task",
      description: "[Assignee:emp-a2]",
      dueDate: new Date("2026-12-20"),
    },
  ],
  calendarEvents: [],
  projects: [
    {
      id: "proj-secret",
      tenantId: "tenant-a",
      name: "Confidential M&A Integration",
      status: "active",
      priority: "high",
      progress: 40,
      isDeleted: false,
      isTemplate: false,
      members: [{ id: "pm-1", userId: "user-emp-a2", email: "bob@tenanta.local", name: "Bob Two", accessLevel: "can_edit" }],
      tasks: [{ id: "pt-1", projectId: "proj-secret", title: "Draft Plan", status: "todo", priority: "high", assignedTo: "user-emp-a2", createdAt: new Date() }],
      projectFiles: [],
      createdAt: new Date(),
    },
  ],
  crmLeads: [
    { id: "lead-a2", tenantId: "tenant-a", title: "Enterprise Renewal", contactName: "VP Ops", assignedTo: "user-emp-a2", value: 50000, stage: "qualified", priority: "high", createdAt: new Date() },
  ],
  crmDeals: [
    { id: "deal-a2", tenantId: "tenant-a", name: "Global SLA Deal", customer: "Acme", owner: "user-emp-a2", stage: "negotiation", value: 120000, probability: 80, status: "open", createdAt: new Date() },
  ],
  roles: [
    { id: "role-super-a", tenantId: "tenant-a", name: "Super Admin", isSystem: false, isActive: true },
  ],
  mediaFiles: new Map<string, any>([
    ["media-private-1", { id: "media-private-1", tenantId: "tenant-a", filePath: "chat/secret.pdf", uploadedById: "user-emp-a2", deletedAt: null }],
  ]),
}));

const mockPrismaClient = vi.hoisted(() => {
  const client: any = {
    $transaction: async (fn: any) => (typeof fn === "function" ? fn(client) : Promise.all(fn)),
    deviceSession: {
      findUnique: vi.fn(async ({ where }: any) => mockState.sessions.get(where?.id) || null),
      update: vi.fn(async () => ({})),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => mockState.users.get(where?.id) || null),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async ({ where }: any) => {
        const uid = where?.userId_tenantId?.userId;
        if (uid === "user-emp-a1") {
          return {
            tenantId: "tenant-a",
            role: {
              id: "role-emp-a",
              name: "Employee",
              isActive: true,
              tenantId: "tenant-a",
              permissions: [
                { permission: { code: "project.projects.view" } },
                { permission: { code: "crm.leads.view" } },
                { permission: { code: "crm.deals.view" } },
              ],
            },
          };
        }
        return null;
      }),
      upsert: vi.fn(async () => {
        mockState.mutationWrites++;
        return {};
      }),
    },
    userPermissionOverride: { findMany: vi.fn(async () => []) },
    tenantModule: { findMany: vi.fn(async () => []) },
    tenantAddon: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
    tenantSubscription: { findFirst: vi.fn(async () => ({ status: "active", plan: { name: "Enterprise" } })) },
    bannedIp: { findMany: vi.fn(async () => []) },
    employee: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.employees.find((e) => (!where.tenantId || e.tenantId === where.tenantId) && (!where.userId || e.userId === where.userId) && (!where.id || e.id === where.id)) || null
      ),
      findUnique: vi.fn(async ({ where }: any) => mockState.employees.find((e) => e.id === where?.id) || null),
      findMany: vi.fn(async ({ where }: any) => mockState.employees.filter((e) => !where?.tenantId || e.tenantId === where.tenantId)),
      update: vi.fn(async () => {
        mockState.mutationWrites++;
        return {};
      }),
    },
    employeeSalaryAssignment: {
      updateMany: vi.fn(async () => {
        mockState.mutationWrites++;
        return { count: 0 };
      }),
      create: vi.fn(async () => {
        mockState.mutationWrites++;
        return { id: "assign-new" };
      }),
    },
    payslip: {
      count: vi.fn(async ({ where }: any) => mockState.payslips.filter((p) => p.tenantId === where?.tenantId && (!where?.employeeId || p.employeeId === where.employeeId)).length),
      findMany: vi.fn(async ({ where }: any) => mockState.payslips.filter((p) => p.tenantId === where?.tenantId && (!where?.employeeId || p.employeeId === where.employeeId))),
      findUnique: vi.fn(async ({ where }: any) => mockState.payslips.find((p) => p.id === where?.id) || null),
    },
    payrollRun: {
      findFirst: vi.fn(async ({ where }: any) => mockState.payrollRuns.find((r) => r.id === where?.id && r.tenantId === where?.tenantId) || null),
      update: vi.fn(async ({ where, data }: any) => {
        mockState.mutationWrites++;
        const run = mockState.payrollRuns.find((r) => r.id === where?.id);
        if (run) Object.assign(run, data);
        return run;
      }),
    },
    employeeTaxDeclaration: {
      findFirst: vi.fn(async ({ where }: any) => mockState.taxDeclarations.find((d) => d.id === where?.id && d.tenantId === where?.tenantId) || null),
      update: vi.fn(async () => {
        mockState.mutationWrites++;
        return {};
      }),
    },
    taxDeclarationProof: {
      findUnique: vi.fn(async ({ where }: any) => mockState.taxProofs.find((p) => p.id === where?.id) || null),
      update: vi.fn(async () => {
        mockState.mutationWrites++;
        return {};
      }),
    },
    attendanceRegularization: {
      create: vi.fn(async () => {
        mockState.mutationWrites++;
        return {};
      }),
    },
    leaveRequest: {
      findUnique: vi.fn(async ({ where }: any) => mockState.leaveRequests.find((l) => l.id === where?.id) || null),
      findFirst: vi.fn(async ({ where }: any) => mockState.leaveRequests.find((l) => l.id === where?.id && l.tenantId === where?.tenantId) || null),
      updateMany: vi.fn(async () => {
        mockState.mutationWrites++;
        return { count: 1 };
      }),
    },
    workspaceTodo: {
      findFirst: vi.fn(async ({ where }: any) => mockState.todos.find((t) => t.id === where?.id && t.tenantId === where?.tenantId) || null),
      delete: vi.fn(async () => {
        mockState.mutationWrites++;
        return {};
      }),
    },
    calendarEvent: {
      findFirst: vi.fn(async () => null),
    },
    project: {
      findFirst: vi.fn(async ({ where }: any) => mockState.projects.find((p) => p.id === where?.id && p.tenantId === where?.tenantId) || null),
    },
    projectMember: { findFirst: vi.fn(async () => null) },
    projectTask: { findFirst: vi.fn(async () => null) },
    crmLead: {
      findFirst: vi.fn(async ({ where }: any) => mockState.crmLeads.find((l) => l.id === where?.id && l.tenantId === where?.tenantId) || null),
    },
    crmDeal: {
      findFirst: vi.fn(async ({ where }: any) => mockState.crmDeals.find((d) => d.id === where?.id && d.tenantId === where?.tenantId) || null),
    },
    profile: {
      findFirst: vi.fn(async ({ where }: any) => (where?.userId && where?.tenantId ? { id: "prof-1", userId: where.userId, tenantId: where.tenantId } : null)),
    },
    workspaceRole: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async ({ where }: any) => mockState.roles.find((r) => r.id === where?.id && r.tenantId === where?.tenantId) || null),
    },
    mediaFile: {
      findFirst: vi.fn(async ({ where }: any) => mockState.mediaFiles.get(where?.id) || null),
    },
    approvalDelegation: { findFirst: vi.fn(async () => null) },
  };
  return client;
});

vi.mock("../prisma", () => ({
  prisma: mockPrismaClient,
  rawPrisma: mockPrismaClient,
}));

vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getInstance: () => ({
      getClientForTenant: async () => ({
        client: mockPrismaClient,
        strategy: "shared_schema",
        status: "active",
      }),
    }),
  },
}));

vi.mock("../services/core-modules.service", () => ({
  resolveTenantCoreModules: async () => [
    { key: "hrms", effectiveEnabled: true },
    { key: "projects", effectiveEnabled: true },
    { key: "crm", effectiveEnabled: true },
  ],
  isCoreModuleEnabled: async () => true,
}));

vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn(async (payload: any) => {
      mockState.auditEvents.push({
        action: String(payload?.action || ""),
        entityType: String(payload?.entityType || ""),
        entityId: String(payload?.entityId || ""),
      });
    }),
  },
}));

import { requireAuth } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { payrollRouter } from "../routes/payroll.routes";
import { emailRouter } from "../routes/email.routes";
import { projectsRouter } from "../routes/projects.routes";
import { crmRouter } from "../routes/crm.routes";
import { workspaceRouter } from "../routes/workspace.routes";
import { superRouter } from "../routes/super.routes";
import { employeesRouter } from "../routes/employees.routes";
import { attendanceRouter } from "../routes/attendance.routes";
import { leaveRouter } from "../routes/leave.routes";
import { todosRouter } from "../routes/todos.routes";
import { calendarRouter } from "../routes/calendar.routes";
import { chatRouter } from "../routes/chat.routes";
import { ChatService } from "../services/chat.service";
import { AttendanceService } from "../services/attendance.service";

describe("MasterHRMS Pre-Production Audit — 25 P0 Security & Integrity Verification", () => {
  let server: http.Server;
  let baseUrl = "";
  let activeCaller: any = null;

  beforeAll(async () => {
    vi.spyOn(ChatService, "authorizeThread").mockResolvedValue(false);
    vi.spyOn(ChatService, "authorizeChatMediaAccess").mockResolvedValue(false);
    vi.spyOn(AttendanceService, "assertMonthUnlocked").mockResolvedValue(undefined as any);

    const app = express();
    app.use(express.json());

    // Direct requireAuth + resolveTenantContext test route (AUTH-001, AUTH-003, AUTH-004, AUTH-005)
    app.get(
      "/test-auth-boundary",
      (req: any, _res, next) => {
        const hdrHost = req.headers["x-test-host-tenant"];
        if (hdrHost) {
          req.hostContext = { type: "tenant" };
          req.resolvedTenant = { id: String(hdrHost) };
        }
        next();
      },
      requireAuth,
      resolveTenantContext,
      (req: any, res) => {
        res.json({ ok: true, tenantId: req.user?.tenantId, userId: req.user?.userId });
      }
    );

    // Caller injection strictly AFTER /test-auth-boundary to test authentic router guards
    app.use((req: any, _res, next) => {
      if (activeCaller) {
        req.user = { ...activeCaller };
      }
      next();
    });

    app.use("/api/super", superRouter);
    app.use("/api/workspace", workspaceRouter);
    app.use("/api/employees", employeesRouter);
    app.use("/api/attendance", attendanceRouter);
    app.use("/api/leave", leaveRouter);
    app.use("/api/payroll", payrollRouter);
    app.use("/api/chat", chatRouter);
    app.use("/api/todos", todosRouter);
    app.use("/api/email", emailRouter);
    app.use("/api/calendar", calendarRouter);
    app.use("/api/projects", projectsRouter);
    app.use("/api/crm", crmRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    mockState.mutationWrites = 0;
    mockState.auditEvents.length = 0;
    activeCaller = null;
    mockState.payrollRuns[0].approvalStatus = "calculated";
    mockState.payrollRuns[1].approvalStatus = "approved";
    mockState.payrollRuns[1].status = "completed";
  });

  const asEmployeeA1 = () => {
    activeCaller = {
      userId: "user-emp-a1",
      id: "user-emp-a1",
      tenantId: "tenant-a",
      email: "alice@tenanta.local",
      roles: ["employee"],
      permissions: ["project.projects.view", "crm.leads.view", "crm.deals.view"],
    };
  };

  it("AUTH-001, AUTH-003, AUTH-004, AUTH-005: Enforces JWT session validity, revoked replay (401) & tenant host isolation (403)", async () => {
    // AUTH-003: No token -> 401
    const unauth = await fetch(`${baseUrl}/test-auth-boundary`);
    expect(unauth.status).toBe(401);

    // AUTH-001: Valid session & matching host -> 200
    mockState.sessions.set("sess-valid", {
      id: "sess-valid",
      userId: "user-emp-a1",
      tenantId: "tenant-a",
      revoked: false,
      expiresAt: new Date(Date.now() + 3600_000),
    });
    mockState.users.set("user-emp-a1", {
      id: "user-emp-a1",
      email: "alice@tenanta.local",
      roles: [{ role: "employee", tenantId: "tenant-a" }],
      profile: { tenantId: "tenant-a", fullName: "Alice" },
    });
    const validToken = generateToken({
      userId: "user-emp-a1",
      email: "alice@tenanta.local",
      tenantId: "tenant-a",
      roles: ["employee"],
      sessionId: "sess-valid",
    });

    const okRes = await fetch(`${baseUrl}/test-auth-boundary`, {
      headers: { Authorization: `Bearer ${validToken}`, "x-test-host-tenant": "tenant-a" },
    });
    expect(okRes.status).toBe(200);

    // AUTH-005: Tenant A token against Tenant B host -> 403
    const mismatchRes = await fetch(`${baseUrl}/test-auth-boundary`, {
      headers: { Authorization: `Bearer ${validToken}`, "x-test-host-tenant": "tenant-b" },
    });
    expect(mismatchRes.status).toBe(403);
    expect((await mismatchRes.json()).code).toBe("TENANT_HOST_MISMATCH");

    // AUTH-004: Revoked session replay -> 401 SESSION_REVOKED
    mockState.sessions.set("sess-valid", {
      id: "sess-valid",
      userId: "user-emp-a1",
      tenantId: "tenant-a",
      revoked: true,
      expiresAt: new Date(Date.now() + 3600_000),
    });
    const revokedRes = await fetch(`${baseUrl}/test-auth-boundary`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    expect(revokedRes.status).toBe(401);
    expect((await revokedRes.json()).code).toBe("SESSION_REVOKED");
  });

  it("SA-002 & TEN-005: Blocks Tenant Admin from /api/super/tenants (403) & Super Admin escalation (403 + audit)", async () => {
    activeCaller = {
      userId: "user-ta-1",
      id: "user-ta-1",
      tenantId: "tenant-a",
      email: "owner@tenanta.local",
      roles: ["tenant_admin"],
      workspaceRole: "Workspace Admin",
      permissions: ["tenant.roles.manage"],
    };

    const saRes = await fetch(`${baseUrl}/api/super/tenants`);
    expect(saRes.status).toBe(403);

    const createEscRes = await fetch(`${baseUrl}/api/workspace/roles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Super Admin", permissionCodes: ["*"] }),
    });
    expect(createEscRes.status).toBe(403);
    expect((await createEscRes.json()).code).toBe("ROLE_ESCALATION_FORBIDDEN");
    expect(mockState.auditEvents.some((e) => e.action === "rbac.escalation_blocked")).toBe(true);

    const assignEscRes = await fetch(`${baseUrl}/api/workspace/users/user-emp-a1/role`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roleId: "role-super-a" }),
    });
    expect(assignEscRes.status).toBe(403);
  });

  it("EMP-009, ATT-006 & LEAVE-004: Enforces colleague PII masking, blocks foreign regularization (403) & leave self/sibling approval (403)", async () => {
    asEmployeeA1();

    const empRead = await fetch(`${baseUrl}/api/employees/emp-a2`);
    expect(empRead.status).toBe(200);
    const empBody = await empRead.json();
    expect(empBody.pan).toBeUndefined();
    expect(empBody.aadhaar).toBeUndefined();
    expect(empBody.bankAccount).toBeUndefined();
    expect(empBody.salary).toBeUndefined();

    const regRes = await fetch(`${baseUrl}/api/attendance/regularize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeId: "emp-a2", date: "2026-12-14", reason: "Tamper" }),
    });
    expect(regRes.status).toBe(403);

    const leaveRes = await fetch(`${baseUrl}/api/leave/requests/leave-a2/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "approved" }),
    });
    expect(leaveRes.status).toBe(403);
    expect(mockState.mutationWrites).toBe(0);
  });

  it("PAY-001..PAY-005 & PAY-015..PAY-017: Enforces Payroll RBAC, custom-role isolation, atomic writes, approval gate & settlement state", async () => {
    // PAY-001, PAY-002, PAY-004, PAY-005, PAY-015 as standard Employee A1
    asEmployeeA1();

    expect((await fetch(`${baseUrl}/api/payroll/employees`)).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/payroll/payslips/slip-a2`)).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/payroll/statutory-forms/form16/emp-a2`)).status).toBe(403);

    const assignRes = await fetch(`${baseUrl}/api/payroll/salary-assignments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeId: "emp-a2", ctcMonthly: 200000 }),
    });
    expect(assignRes.status).toBe(403);

    const proofRes = await fetch(`${baseUrl}/api/payroll/tax-declarations/decl-a2/proofs/proof-a2/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "verified", approvedAmount: 150000 }),
    });
    expect(proofRes.status).toBe(403);

    const declRes = await fetch(`${baseUrl}/api/payroll/tax-declarations/decl-a2/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "verified" }),
    });
    expect(declRes.status).toBe(403);

    const empDisb = await fetch(`${baseUrl}/api/payroll/run-approved-1/disburse-bank`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(empDisb.status).toBe(403);
    expect(mockState.mutationWrites).toBe(0);

    // PAY-003: Custom role WITHOUT literal 'employee' string AND without payroll permission must also be restricted!
    activeCaller = {
      userId: "user-emp-a1",
      id: "user-emp-a1",
      tenantId: "tenant-a",
      email: "custom@tenanta.local",
      roles: ["custom_associate"],
      workspaceRole: "Field Executive",
      permissions: ["project.projects.view"],
    };
    expect((await fetch(`${baseUrl}/api/payroll/employees`)).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/payroll/payslips?employeeId=emp-a2`)).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/payroll/payslips/slip-a2`)).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/payroll/statutory-forms/form16/emp-a2`)).status).toBe(403);

    // PAY-016 & PAY-017 as Payroll Officer
    activeCaller = {
      userId: "user-payroll-1",
      id: "user-payroll-1",
      tenantId: "tenant-a",
      email: "payroll@tenanta.local",
      roles: ["payroll_admin"],
      permissions: ["hrm.payroll.manage", "hrm.payroll.disburse"],
    };

    const unapprovedDisb = await fetch(`${baseUrl}/api/payroll/run-calc-1/disburse-bank`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ providerSettled: true }),
    });
    expect(unapprovedDisb.status).toBe(403);
    expect((await unapprovedDisb.json()).code).toBe("PAYROLL_APPROVAL_REQUIRED");

    const timeoutDisb = await fetch(`${baseUrl}/api/payroll/run-approved-1/disburse-bank`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ providerStatus: "TIMEOUT" }),
    });
    expect(timeoutDisb.status).toBe(502);
    const timeoutJson = await timeoutDisb.json();
    expect(timeoutJson.paid).toBe(false);
    expect(mockState.payrollRuns[1].approvalStatus).toBe("payment_failed");
  });

  it("CHAT-002, CHAT-003, TODO-003, MAIL-002, CAL-002, PROJ-002, CRM-003: Blocks horizontal & action IDOR across shared apps and modules", async () => {
    asEmployeeA1();

    // CHAT-002: Non-participant thread access
    const chatRes = await fetch(`${baseUrl}/api/chat/conversations/thread-private/messages`);
    expect(chatRes.status).toBe(403);

    // CHAT-003: Private media attachment download by non-participant
    const attachRes = await fetch(`${baseUrl}/api/chat/attachments/media-private-1/download`);
    expect(attachRes.status).toBe(403);

    // TODO-003: Edit/delete unassigned todo
    expect(
      (
        await fetch(`${baseUrl}/api/todos/todo-a2`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Hijacked" }),
        })
      ).status
    ).toBe(403);
    expect((await fetch(`${baseUrl}/api/todos/todo-a2`, { method: "DELETE" })).status).toBe(403);

    // MAIL-002: Send email without permission
    const mailRes = await fetch(`${baseUrl}/api/email/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "victim@example.com", subject: "Test", body: "<script>alert(1)</script>" }),
    });
    expect(mailRes.status).toBe(403);
    expect((await mailRes.json()).code).toBe("MAIL_SEND_FORBIDDEN");

    // CAL-002: Private calendar export denied
    const calRes = await fetch(`${baseUrl}/api/calendar/events/ev-private-1/export/ics`);
    expect(calRes.status).toBe(404);

    // PROJ-002: Non-member project details blocked
    const projRes = await fetch(`${baseUrl}/api/projects/proj-secret`);
    expect(projRes.status).toBe(403);
    expect((await projRes.json()).code).toBe("PROJECT_MEMBERSHIP_REQUIRED");

    // CRM-003: Unassigned CRM lead & deal read blocked
    expect((await fetch(`${baseUrl}/api/crm/leads/lead-a2`)).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/crm/deals/deal-a2`)).status).toBe(403);
    expect(mockState.mutationWrites).toBe(0);
  });

  it("MOB-001: Mobile runCommonBootstrap fails closed when identity or entitlement manifest rejects", async () => {
    const mobileRoot = path.resolve(__dirname, "../../../mobile-app");
    const orchSrc = fs.readFileSync(path.join(mobileRoot, "common-flows/bootstrap/bootstrap-orchestrator.ts"), "utf8");
    const transpiled = ts.transpileModule(orchSrc, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText;

    const mod: { exports: any } = { exports: {} };
    vm.runInNewContext(
      transpiled,
      {
        module: mod,
        exports: mod.exports,
        console,
        Promise,
        require: (id: string) => {
          if (id === "@/services/api") {
            return {
              ApiError: class ApiError extends Error {
                status = 503;
                code = "UPSTREAM_UNAVAILABLE";
              },
              apiRequest: async () => {
                throw new Error("common/bootstrap unavailable");
              },
            };
          }
          if (id === "@/services/hrms-api") {
            return {
              hrmsApi: {
                getAuthMe: async () => ({ id: "user-emp-a1", roles: ["employee"] }),
                getMobileBootstrap: async () => {
                  throw new Error("mobile/bootstrap unavailable");
                },
              },
            };
          }
          if (id === "@/store/app-store") {
            return {
              useAppStore: {
                getState: () => ({
                  isOnline: true,
                  token: "tok",
                  signOut: async () => {},
                  mergeAuthMe: async () => {},
                  setMobileBootstrap: async () => {},
                }),
              },
            };
          }
          if (id === "@/utils/roles") return { isSuperAdminRoles: () => false };
          if (id === "@/common-flows/version/version-controller") {
            return {
              checkVersionPolicy: async () => ({ blocking: false, decision: "allow" }),
              getClientPlatform: () => "android",
              getInstalledAppVersion: () => "2.0.6",
            };
          }
          return {};
        },
      },
      { filename: "bootstrap-orchestrator.ts" }
    );

    const outcome = await mod.exports.runCommonBootstrap();
    expect(outcome.status).toBe("error");
    expect(outcome.mode).toBe("config_failure");
  });
});
