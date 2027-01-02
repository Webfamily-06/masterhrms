import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import fs from "fs";
import path from "path";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-phase3-ca13-ca21";
process.env.SETTINGS_ENCRYPTION_KEY =
  process.env.SETTINGS_ENCRYPTION_KEY ||
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const {
  mockState,
  mockDb,
  mockAuditLogs,
  mockRevokeAllSessions,
  mockInvalidateAuthCache,
  mockAssertMonthUnlocked,
  mockCheckTenantEntitlement,
  mockEntitlementAllowMap,
} = vi.hoisted(() => {
  const auditLogs: any[] = [];
  const entitlementAllowMap = new Map<string, boolean>();

  const state = {
    authUser: null as any,
    employees: [] as any[],
    assets: [] as any[],
    assetAssignments: [] as any[],
    exits: [] as any[],
    documents: [] as any[],
    storedDocuments: [] as any[],
    cmsPages: new Map<string, any>(),
    settings: new Map<string, any>(),
    certTemplates: [] as any[],
    certAssignments: [] as any[],
    managerChanges: [] as any[],
    jobPostings: [] as any[],
    jobCandidates: [] as any[],
    interviews: [] as any[],
    referrals: [] as any[],
    expenseClaims: [] as any[],
    trainingEnrollments: [] as any[],
    lmsCourses: [] as any[],
    lmsEnrollments: [] as any[],
    trainingSessions: [] as any[],
    onboardingTasks: [] as any[],
    performanceReviews: [] as any[],
    performanceAppraisals: [] as any[],
    okrCycles: [] as any[],
    departments: [] as any[],
    branches: [] as any[],
    designations: [] as any[],
    leaveRequests: [] as any[],
    regularizations: [] as any[],
    timesheets: [] as any[],
    establishments: [] as any[],
    lastCalls: {} as Record<string, any>,
    monthLocked: false,
    verifyPasswordOk: true,
    aiHistoryDocs: [] as any[],
    aiTemplates: [] as any[],
  };

  const db: any = {
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") return arg(db);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    }),
    employee: {
      findFirst: vi.fn(async (args: any) => {
        state.lastCalls.employeeFindFirst = args;
        const w = args?.where || {};
        const match =
          state.employees.find((e) => {
            if (w.tenantId && e.tenantId !== w.tenantId) return false;
            if (w.id && e.id !== w.id) return false;
            if (w.userId && e.userId !== w.userId) return false;
            if (Array.isArray(w.OR) && w.OR.length > 0) {
              const orMatched = w.OR.some(
                (cond: any) =>
                  (cond.userId && e.userId === cond.userId) ||
                  (cond.email && e.email === cond.email) ||
                  (cond.id && e.id === cond.id)
              );
              if (!orMatched) return false;
            }
            return true;
          }) || null;
        if (!match) return null;
        if (args?.select?.user || args?.include?.user) {
          return {
            ...match,
            user: {
              id: match.userId,
              email: match.email || "emp@tenant.test",
              passwordHash: "hashed-current",
              roles: [],
            },
          };
        }
        return match;
      }),
      findUnique: vi.fn(async (args: any) => {
        const w = args?.where || {};
        return state.employees.find((e) => (!w.id || e.id === w.id) && (!w.userId || e.userId === w.userId)) || null;
      }),
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.employeeFindMany = args;
        const w = args?.where || {};
        return state.employees.filter((e) => {
          if (w.tenantId && e.tenantId !== w.tenantId) return false;
          if (w.managerId && e.managerId !== w.managerId) return false;
          if (w.id && typeof w.id === "string" && e.id !== w.id) return false;
          return true;
        });
      }),
      count: vi.fn(async (args: any) => {
        const w = args?.where || {};
        return state.employees.filter((e) => (!w.tenantId || e.tenantId === w.tenantId) && (!w.status || e.status === w.status)).length;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.employees.findIndex((e) => e.id === where.id);
        if (idx >= 0) {
          state.employees[idx] = { ...state.employees[idx], ...data };
          return state.employees[idx];
        }
        return { id: where.id, ...data };
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => ({
        id: where.id,
        email: "emp@tenant.test",
        passwordHash: "hashed-current",
      })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    profile: {
      findFirst: vi.fn(async () => null),
      upsert: vi.fn(async ({ create }: any) => ({ id: "prof-1", ...create })),
    },
    userRole: {
      findFirst: vi.fn(async () => ({ id: "ur-1", role: "employee" })),
      create: vi.fn(async ({ data }: any) => ({ id: "ur-new", ...data })),
      upsert: vi.fn(async ({ create }: any) => ({ id: "ur-1", ...create })),
    },
    department: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.departments.find((d) => d.id === where.id && (!where.tenantId || d.tenantId === where.tenantId)) || null
      ),
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.departmentFindMany = args;
        return state.departments;
      }),
      count: vi.fn(async () => state.departments.length),
    },
    branch: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.branches.find((b) => b.id === where.id && (!where.tenantId || b.tenantId === where.tenantId)) || null
      ),
    },
    designation: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.designations.find((d) => d.id === where.id && (!where.tenantId || d.tenantId === where.tenantId)) || null
      ),
    },
    establishment: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.establishments.find((e) => e.id === where.id && (!where.tenantId || e.tenantId === where.tenantId)) || null
      ),
      update: vi.fn(async ({ where, data }: any) => {
        state.lastCalls.establishmentUpdate = { where, data };
        return { id: where.id, ...data };
      }),
    },
    position: {
      create: vi.fn(async ({ data }: any) => ({ id: "pos-1", ...data })),
    },
    costCenter: {
      create: vi.fn(async ({ data }: any) => ({ id: "cc-1", ...data })),
    },
    award: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({
        id: "aw-1",
        ...data,
        employee: { id: data.employeeId || "emp-1", firstName: "Alice", lastName: "Dev" },
      })),
    },
    employeeTransfer: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.managerChangeFindMany = args;
        return state.managerChanges;
      }),
      findFirst: vi.fn(async ({ where }: any) =>
        state.managerChanges.find((m) => m.id === where.id && (!where.tenantId || m.tenantId === where.tenantId)) || null
      ),
      count: vi.fn(async () => state.managerChanges.length),
      groupBy: vi.fn(async () => []),
    },
    certificateTemplate: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.certTemplates.find((t) => t.id === where.id && (!where.tenantId || t.tenantId === where.tenantId)) || null
      ),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.certTemplates.findIndex((t) => t.id === where.id);
        if (idx >= 0) state.certTemplates[idx] = { ...state.certTemplates[idx], ...data };
        return { id: where.id, ...data };
      }),
    },
    certificateTemplateAssignment: {
      count: vi.fn(async ({ where }: any) =>
        state.certAssignments.filter((a) => a.templateId === where.templateId && (!where.tenantId || a.tenantId === where.tenantId)).length
      ),
    },
    managerChangeLog: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.managerChangeFindMany = args;
        return state.managerChanges;
      }),
      findFirst: vi.fn(async ({ where }: any) =>
        state.managerChanges.find((m) => m.id === where.id && (!where.tenantId || m.tenantId === where.tenantId)) || null
      ),
      count: vi.fn(async () => state.managerChanges.length),
      groupBy: vi.fn(async () => []),
    },
    employeeExit: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.exits.find((x) => x.id === where.id && (!where.tenantId || x.tenantId === where.tenantId)) || null
      ),
      findUnique: vi.fn(async ({ where }: any) => state.exits.find((x) => x.id === where.id) || null),
      count: vi.fn(async ({ where }: any) => state.exits.filter((x) => !where?.tenantId || x.tenantId === where.tenantId).length),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.exits.findIndex((x) => x.id === where.id);
        if (idx >= 0) state.exits[idx] = { ...state.exits[idx], ...data };
        return state.exits[idx] || { id: where.id, ...data };
      }),
    },
    asset: {
      count: vi.fn(async ({ where }: any) => {
        return state.assets.filter(
          (a) =>
            (!where.tenantId || a.tenantId === where.tenantId) &&
            (!where.assignedEmployeeId || a.assignedEmployeeId === where.assignedEmployeeId) &&
            (!where.status?.in || where.status.in.includes(a.status))
        ).length;
      }),
      findFirst: vi.fn(async ({ where }: any) =>
        state.assets.find((a) => a.id === where.id && (!where.tenantId || a.tenantId === where.tenantId)) || null
      ),
      update: vi.fn(async (args: any) => {
        state.lastCalls.assetUpdate = args;
        return { id: args.where.id, ...args.data };
      }),
    },
    assetAssignment: {
      count: vi.fn(async ({ where }: any) => {
        return state.assetAssignments.filter(
          (a) =>
            (!where.tenantId || a.tenantId === where.tenantId) &&
            (!where.employeeId || a.employeeId === where.employeeId) &&
            (where.returnedDate === null ? a.returnedDate === null : true) &&
            (!where.status?.in || where.status.in.includes(a.status))
        ).length;
      }),
    },
    assetRequest: {
      create: vi.fn(async (args: any) => {
        state.lastCalls.assetRequestCreate = args;
        return { id: "areq-1", ...args.data };
      }),
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.assetRequestFindMany = args;
        return [];
      }),
    },
    assetMaintenance: {
      findMany: vi.fn(async () => []),
    },
    assetActivityLog: {
      create: vi.fn(async ({ data }: any) => ({ id: "alog-1", ...data })),
    },
    fnfSettlement: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "fnf-1", ...data })),
    },
    attendanceRegularization: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.regularizationFindMany = args;
        return state.regularizations;
      }),
      findFirst: vi.fn(async ({ where }: any) =>
        state.regularizations.find((r) => r.id === where.id && (!where.tenantId || r.tenantId === where.tenantId)) || null
      ),
      findUnique: vi.fn(async ({ where }: any) => {
        const reg = state.regularizations.find((r) => r.id === where.id);
        if (!reg) return null;
        const emp = state.employees.find((e) => e.id === reg.employeeId);
        return { ...reg, employee: emp ? { id: emp.id, managerId: emp.managerId } : null };
      }),
      create: vi.fn(async ({ data }: any) => ({ id: "reg-new", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      delete: vi.fn(async ({ where }: any) => ({ id: where.id })),
    },
    timesheet: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.timesheetFindMany = args;
        return state.timesheets;
      }),
      findFirst: vi.fn(async ({ where }: any) =>
        state.timesheets.find((t) => t.id === where.id && (!where.tenantId || t.tenantId === where.tenantId)) || null
      ),
      create: vi.fn(async ({ data }: any) => ({ id: "ts-new", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      delete: vi.fn(async ({ where }: any) => ({ id: where.id })),
    },
    leaveRequest: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.leaveRequestFindMany = args;
        return state.leaveRequests;
      }),
      count: vi.fn(async () => state.leaveRequests.length),
    },
    expenseClaim: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.expenseClaimFindMany = args;
        return state.expenseClaims;
      }),
      findFirst: vi.fn(async (args: any) => {
        state.lastCalls.expenseClaimFindFirst = args;
        return state.expenseClaims.find((c) => c.id === args?.where?.id) || null;
      }),
      findUnique: vi.fn(async (args: any) => {
        return state.expenseClaims.find((c) => c.id === args?.where?.id) || null;
      }),
      update: vi.fn(async (args: any) => {
        state.lastCalls.expenseClaimUpdate = args;
        return { id: args.where.id, ...args.data };
      }),
      count: vi.fn(async () => state.expenseClaims.length),
      aggregate: vi.fn(async () => ({ _sum: { amount: 0 }, _count: 0 })),
      groupBy: vi.fn(async () => []),
    },
    jobPosting: {
      findMany: vi.fn(async () => state.jobPostings),
      findFirst: vi.fn(async (args: any) => {
        state.lastCalls.jobPostingFindUnique = args;
        const found =
          state.jobPostings.find(
            (j) => j.id === args?.where?.id && (!args?.where?.tenantId || j.tenantId === args.where.tenantId)
          ) || null;
        if (!found) return null;
        if (!args?.include?.candidates) {
          const { candidates: _omit, ...rest } = found;
          return rest;
        }
        return found;
      }),
      findUnique: vi.fn(async (args: any) => {
        state.lastCalls.jobPostingFindUnique = args;
        const found = state.jobPostings.find((j) => j.id === args?.where?.id);
        if (!found) return null;
        if (!args?.include?.candidates) {
          const { candidates: _omit, ...rest } = found;
          return rest;
        }
        return found;
      }),
    },
    jobCandidate: {
      findMany: vi.fn(async () => state.jobCandidates),
      findFirst: vi.fn(async ({ where }: any) => state.jobCandidates.find((c) => c.id === where.id) || null),
    },
    jobCandidateInterview: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.interviews.find((i) => i.id === where.id && (!where.tenantId || i.tenantId === where.tenantId)) || null
      ),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    interviewSchedule: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.interviews.find((i) => i.id === where.id && (!where.tenantId || i.tenantId === where.tenantId)) || null
      ),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    employeeReferral: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.referralFindMany = args;
        return state.referrals;
      }),
      count: vi.fn(async () => state.referrals.length),
      create: vi.fn(async (args: any) => {
        state.lastCalls.referralCreate = args;
        return { id: "ref-1", ...args.data };
      }),
    },
    courseEnrollment: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.trainingEnrollmentFindMany = args;
        return state.trainingEnrollments;
      }),
      count: vi.fn(async () => state.trainingEnrollments.length),
    },
    trainingEnrollment: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.trainingEnrollmentFindMany = args;
        return state.trainingEnrollments;
      }),
      count: vi.fn(async () => state.trainingEnrollments.length),
    },
    trainingTask: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.onboardingTasks.find((t) => t.id === where.id && (!where.tenantId || t.tenantId === where.tenantId)) || null
      ),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    lmsCourse: {
      create: vi.fn(async ({ data }: any) => ({ id: "course-1", ...data })),
      findFirst: vi.fn(async ({ where }: any) =>
        state.lmsCourses.find((c) => c.id === where.id && (!where.tenantId || c.tenantId === where.tenantId)) || null
      ),
    },
    lmsEnrollment: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.lmsEnrollments.find((e) => e.id === where.id && (!where.tenantId || e.tenantId === where.tenantId)) || null
      ),
      upsert: vi.fn(async ({ create }: any) => ({ id: "enr-1", ...create })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    trainingSession: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.trainingSessions.find((s) => s.id === where.id && (!where.tenantId || s.tenantId === where.tenantId)) || null
      ),
    },
    onboardingTask: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.onboardingTasks.find((t) => t.id === where.id && (!where.tenantId || t.tenantId === where.tenantId)) || null
      ),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    performanceReview: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.performanceReviewFindMany = args;
        return state.performanceReviews;
      }),
      create: vi.fn(async ({ data }: any) => ({ id: "rev-1", ...data })),
    },
    performanceAppraisal: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.performanceAppraisalFindMany = args;
        return state.performanceAppraisals;
      }),
    },
    okrCycle: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.okrCycles.find((c) => c.id === where.id && (!where.tenantId || c.tenantId === where.tenantId)) || null
      ),
    },
    okrObjective: {
      create: vi.fn(async ({ data }: any) => ({ id: "obj-1", ...data })),
    },
    cmsPage: {
      findUnique: vi.fn(async ({ where }: any) => state.cmsPages.get(where.slug) || null),
      upsert: vi.fn(async ({ where, update, create }: any) => {
        const next = state.cmsPages.has(where.slug)
          ? { ...state.cmsPages.get(where.slug), ...update }
          : { ...create };
        state.cmsPages.set(where.slug, next);
        return next;
      }),
    },
    companyDocument: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.companyDocumentFindMany = args;
        return state.documents;
      }),
      findUnique: vi.fn(async ({ where }: any) => state.documents.find((d) => d.id === where.id) || null),
      findFirst: vi.fn(async ({ where }: any) =>
        state.documents.find((d) => d.id === where.id && (!where.tenantId || d.tenantId === where.tenantId)) || null
      ),
      count: vi.fn(async () => state.documents.length),
      update: vi.fn(async (args: any) => {
        state.lastCalls.companyDocumentUpdate = args;
        return { id: args.where.id, documentCode: "DOC-1001", ...args.data };
      }),
    },
    storedDocument: {
      findFirst: vi.fn(async ({ where }: any) =>
        state.storedDocuments.find((d) => d.id === where.id && (!where.tenantId || d.tenantId === where.tenantId)) || null
      ),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => state.settings.get(`${where.scopeId}:${where.key}`) || null),
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => {
        const key = `${data.scopeId}:${data.key}`;
        state.settings.set(key, { id: `set-${key}`, ...data });
        return state.settings.get(key);
      }),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const key = where?.scope_scopeId_key
          ? `${where.scope_scopeId_key.scopeId}:${where.scope_scopeId_key.key}`
          : `${create.scopeId}:${create.key}`;
        const next = state.settings.has(key) ? { ...state.settings.get(key), ...update } : { ...create };
        state.settings.set(key, next);
        return next;
      }),
    },
    payrollApprovalGuardrail: {
      findUnique: vi.fn(async ({ where }: any) => state.settings.get(`guardrail:${where.tenantId}`) || null),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const key = `guardrail:${where.tenantId}`;
        const next = state.settings.has(key)
          ? { ...state.settings.get(key), ...update }
          : { id: `grd-${where.tenantId}`, ...create };
        state.settings.set(key, next);
        return next;
      }),
    },
    payrollRun: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
    },
    payslip: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
      aggregate: vi.fn(async () => ({ _sum: { grossSalary: 0, netSalary: 0 } })),
    },
    payrollVariableInput: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.variableInputFindMany = args;
        return [];
      }),
    },
    payrollCycle: {
      findMany: vi.fn(async () => []),
    },
    attendance: {
      count: vi.fn(async () => 0),
      findMany: vi.fn(async () => []),
      groupBy: vi.fn(async () => []),
      aggregate: vi.fn(async () => ({ _sum: { hours: 0, overtimeMinutes: 0 } })),
    },
    sale: { count: vi.fn(async () => 0) },
    purchase: { count: vi.fn(async () => 0) },
    crmDeal: { count: vi.fn(async () => 0) },
    product: { count: vi.fn(async () => 0) },
    project: {
      count: vi.fn(async () => 0),
      aggregate: vi.fn(async () => ({ _sum: { budget: 0 } })),
    },
  };

  const checkTenantEntitlement = vi.fn(async (_tenantId: string, key: string, isSuperAdmin = false) => {
    if (isSuperAdmin) return { entitled: true, type: "product", key, status: "active" };
    const allowed = entitlementAllowMap.has(key) ? Boolean(entitlementAllowMap.get(key)) : true;
    return { entitled: allowed, type: "product", key, status: allowed ? "active" : "inactive" };
  });

  return {
    mockState: state,
    mockDb: db,
    mockAuditLogs: auditLogs,
    mockRevokeAllSessions: vi.fn(async () => undefined),
    mockInvalidateAuthCache: vi.fn(() => undefined),
    mockAssertMonthUnlocked: vi.fn(async () => {
      if (state.monthLocked) {
        const err: any = new Error("Attendance period is locked for payroll");
        err.statusCode = 423;
        err.code = "PERIOD_LOCKED";
        throw err;
      }
    }),
    mockCheckTenantEntitlement: checkTenantEntitlement,
    mockEntitlementAllowMap: entitlementAllowMap,
  };
});

vi.mock("../prisma", () => ({
  prisma: mockDb,
  rawPrisma: mockDb,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockDb,
}));

vi.mock("../middleware/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../middleware/auth")>();
  return {
    ...actual,
    invalidateAuthCache: mockInvalidateAuthCache,
    requireAuth: (req: any, res: any, next: any) => {
      if (!mockState.authUser) return res.status(401).json({ error: "Unauthorized" });
      req.user = mockState.authUser;
      next();
    },
    requireRole: (...allowedRoles: string[]) => (req: any, res: any, next: any) => {
      const roles: string[] = Array.isArray(req.user?.roles) ? req.user.roles : [];
      const ok = roles.some((r) => allowedRoles.includes(r));
      if (!ok) return res.status(403).json({ error: "Forbidden" });
      next();
    },
    requirePermission: () => (_req: any, _res: any, next: any) => next(),
  };
});

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    next();
  },
}));

vi.mock("../middleware/store-scope.middleware", () => ({
  resolveStoreScope: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../middleware/entitlements", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../middleware/entitlements")>();
  const makeGate = (key: string, code: string) => async (req: any, res: any, next: any) => {
    const isSuper = Boolean(req.user?.roles?.includes("super_admin"));
    const check = await mockCheckTenantEntitlement(req.user?.tenantId || "t-1", key, isSuper);
    if (!check.entitled) return res.status(403).json({ error: `'${key}' not entitled`, code });
    next();
  };
  return {
    ...actual,
    checkTenantEntitlement: mockCheckTenantEntitlement,
    requireCoreModule: (mod: string) => makeGate(mod, "PRODUCT_NOT_SUBSCRIBED"),
    requireEntitlement: (addon: string) => makeGate(addon, "ADDON_NOT_SUBSCRIBED"),
    requireAddon: (addon: string) => makeGate(addon, "ADDON_NOT_SUBSCRIBED"),
    requireProduct: (prod: string) => makeGate(prod, "PRODUCT_NOT_SUBSCRIBED"),
  };
});

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn(async (entry: any) => {
      mockAuditLogs.push(entry);
    }),
  },
}));

vi.mock("../services/device-session.service", () => ({
  revokeAllSessions: mockRevokeAllSessions,
}));

vi.mock("../services/session.service", () => ({
  revokeAllSessions: mockRevokeAllSessions,
}));

vi.mock("../lib/auth-cache", () => ({
  invalidateAuthCache: mockInvalidateAuthCache,
}));

vi.mock("../lib/password-worker-pool", () => ({
  hashPasswordQueued: vi.fn(async (pw: string) => `hashed:${pw}`),
  verifyPasswordQueued: vi.fn(async () => mockState.verifyPasswordOk),
}));

vi.mock("../services/attendance.service", () => ({
  AttendanceService: {
    assertMonthUnlocked: mockAssertMonthUnlocked,
    reconcileAttendance: vi.fn(async () => ({ reconciled: 0 })),
  },
}));

vi.mock("../services/ai-document.service", () => ({
  AiDocumentService: {
    getTemplates: vi.fn(async () => mockState.aiTemplates),
    createTemplate: vi.fn(async (_t: string, p: any) => ({ id: "tpl-new", ...p })),
    updateTemplate: vi.fn(async (_t: string, id: string, p: any) => ({ id, ...p })),
    deleteTemplate: vi.fn(async () => true),
    getHistory: vi.fn(async () => mockState.aiHistoryDocs),
    getDocument: vi.fn(async (_t: string, id: string) => mockState.aiHistoryDocs.find((d) => d.id === id) || null),
    saveHistoryItem: vi.fn(async (_t: string, item: any) => ({ id: "hist-new", ...item })),
    deleteHistoryItem: vi.fn(async () => true),
  },
}));

vi.mock("../services/ai-gateway.service", () => ({
  AiGatewayError: class AiGatewayError extends Error {
    statusCode = 400;
    code = "AI_GATEWAY_ERROR";
  },
  TenantAiGatewayService: {
    getConfig: vi.fn(async (tenantId: string) => ({ tenantId, provider: "gemini", apiKeyMasked: "AIz••••123" })),
    saveConfig: vi.fn(async (tenantId: string, input: any) => ({ tenantId, ...input })),
    getProviderCatalog: vi.fn(() => []),
    getUsage: vi.fn(async (tenantId: string) => ({ tenantId, totalTokensUsed: 100 })),
    testConnection: vi.fn(async () => ({ success: true, message: "OK" })),
  },
}));

vi.mock("../services/ai-business-advisor.service", () => ({
  AiBusinessAdvisorService: {
    getOrGenerateDailyAnalysis: vi.fn(async () => ({ summary: "Healthy", insights: [] })),
    getConfig: vi.fn(async () => ({ provider: "gemini", apiKeyMasked: "AIz••••123" })),
    saveConfig: vi.fn(async () => undefined),
    dismissInsight: vi.fn(async () => ({})),
    updateRecommendationStatus: vi.fn(async () => ({})),
    resolveAlert: vi.fn(async () => ({})),
  },
}));

vi.mock("../services/document-compliance.service.js", () => ({
  DocumentComplianceService: {
    getTenantComplianceSummary: vi.fn(async () => ({ total: 5, compliant: 4 })),
    getExpiringDocumentsList: vi.fn(async () => ({ items: [] })),
    getEmployeeDocumentCompliance: vi.fn(async (_t: string, empId: string) => ({ employeeId: empId, status: "ok" })),
  },
}));

vi.mock("../services/retail-reports.service", () => ({
  RetailReportsService: {
    isRetailReport: (id: string) => id === "best-sellers",
    getRetailReportRolesMap: () => ({ "best-sellers": ["super_admin", "store_manager"] }),
    getRetailCatalogueCards: vi.fn(async () => [{ id: "best-sellers", title: "Best Sellers", category: "Sales & POS" }]),
    generateReport: vi.fn(async () => ({ rows: [] })),
  },
}));

vi.mock("../services/paydesk-payroll.service", async () => {
  const actual = await vi.importActual<typeof import("../services/paydesk-payroll.service")>(
    "../services/paydesk-payroll.service"
  );
  return actual;
});

import { awardsRouter } from "../routes/awards.routes";
import { certificateStudioRouter } from "../routes/certificate-studio.routes";
import { organizationRouter } from "../routes/organization.routes";
import { hrOrgEntitiesRouter } from "../routes/hr-org-entities.routes";
import { createMasterDataRouter } from "../blueprints/master-data.blueprint";
import { offboardingRouter } from "../routes/offboarding.routes";
import { EmployeeService } from "../services/employee.service";
import { employeesRouter } from "../routes/employees.routes";
import { hrAttendanceRouter } from "../routes/hr-attendance.routes";
import { attendanceRouter } from "../routes/attendance.routes";
import { leaveRouter } from "../routes/leave.routes";
import { expensesRouter } from "../routes/expenses.routes";
import { payrollCyclesRouter } from "../routes/payroll-cycles.routes";
import { paydeskPayrollRouter } from "../routes/paydesk-payroll.routes";
import { PaydeskPayrollService } from "../services/paydesk-payroll.service";
import { recruitmentRouter } from "../routes/recruitment.routes";
import { hrRecruitmentRouter } from "../routes/hr-recruitment.routes";
import { trainingRouter } from "../routes/training.routes";
import { lmsRouter } from "../routes/lms.routes";
import { hrTrainingRouter } from "../routes/hr-training.routes";
import { okrRouter } from "../routes/okr.routes";
import { assetsRouter } from "../routes/assets.routes";
import { hrAssetsRouter } from "../routes/hr-assets.routes";
import { aiRouter } from "../routes/ai.routes";
import { aiBusinessAdvisorRouter } from "../routes/ai-business-advisor.routes";
import { documentsRouter } from "../routes/documents.routes";
import { SmartDashboardService } from "../services/smart-dashboard.service";
import { smartDashboardRouter } from "../routes/smart-dashboard.routes";
import { smartReportsRouter, REPORT_ROLES } from "../routes/smart-reports.routes";

function makeApp(mountPath: string, router: any) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  return app;
}

describe("Phase 3 — Cluster D (CA-13 to CA-21 + CA-04 Guardrails + CA-22 Parity)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuditLogs.length = 0;
    mockEntitlementAllowMap.clear();
    mockState.authUser = null;
    mockState.employees = [
      { id: "emp-1", tenantId: "t-1", userId: "u-emp-1", managerId: "emp-mgr", firstName: "Alice", lastName: "Dev", status: "active" },
      { id: "emp-2", tenantId: "t-1", userId: "u-emp-2", managerId: "emp-other-mgr", firstName: "Bob", lastName: "Peer", status: "active" },
      { id: "emp-mgr", tenantId: "t-1", userId: "u-mgr", managerId: null, firstName: "Maya", lastName: "Manager", status: "active" },
    ];
    mockState.assets = [];
    mockState.assetAssignments = [];
    mockState.exits = [];
    mockState.documents = [];
    mockState.storedDocuments = [];
    mockState.cmsPages.clear();
    mockState.settings.clear();
    mockState.certTemplates = [];
    mockState.certAssignments = [];
    mockState.managerChanges = [];
    mockState.jobPostings = [];
    mockState.jobCandidates = [];
    mockState.interviews = [];
    mockState.referrals = [];
    mockState.expenseClaims = [];
    mockState.trainingEnrollments = [];
    mockState.lmsCourses = [];
    mockState.lmsEnrollments = [];
    mockState.trainingSessions = [];
    mockState.onboardingTasks = [];
    mockState.performanceReviews = [];
    mockState.performanceAppraisals = [];
    mockState.okrCycles = [];
    mockState.departments = [{ id: "dept-1", tenantId: "t-1", name: "Engineering" }];
    mockState.branches = [{ id: "br-1", tenantId: "t-1", name: "HQ" }];
    mockState.designations = [{ id: "des-1", tenantId: "t-1", name: "Engineer" }];
    mockState.leaveRequests = [];
    mockState.regularizations = [];
    mockState.timesheets = [];
    mockState.establishments = [{ id: "est-1", tenantId: "t-1", name: "Main Office" }];
    mockState.lastCalls = {};
    mockState.monthLocked = false;
    mockState.verifyPasswordOk = true;
    mockState.aiHistoryDocs = [];
    mockState.aiTemplates = [];
  });

  // =========================================================================
  // CA-13: Awards, Certificate Studio, Organization, Org Entities & Blueprint
  // =========================================================================
  describe("CA-13: Awards, Certificate Studio, Organization, Org Entities & Master Data Blueprint", () => {
    it("blocks read-only hrm.awards.view / hrm.employees.view from creating awards while allowing hrm.awards.manage", async () => {
      const app = makeApp("/api/awards", awardsRouter);

      mockState.authUser = {
        userId: "u-viewer",
        tenantId: "t-1",
        roles: ["employee"],
        permissions: ["hrm.awards.view", "hrm.employees.view"],
      };
      const deniedRes = await request(app).post("/api/awards").send({
        employeeId: "emp-1",
        awardType: "Star Performer",
        title: "Q1 Award",
      });
      expect(deniedRes.status).toBe(403);

      mockState.authUser = {
        userId: "u-mgr",
        tenantId: "t-1",
        roles: ["employee"],
        permissions: ["hrm.awards.manage"],
      };
      const allowedRes = await request(app).post("/api/awards").send({
        employeeId: "emp-1",
        awardType: "Star Performer",
        title: "Q1 Award",
      });
      expect([200, 201]).toContain(allowedRes.status);
    });

    it("enforces assertHR on POST /templates/preview-pdf and implements DELETE /templates/:id safely", async () => {
      const app = makeApp("/api/certificate-studio", certificateStudioRouter);
      mockState.certTemplates = [
        { id: "tpl-sys", tenantId: "t-1", name: "System", isSystem: true, status: "ACTIVE" },
        { id: "tpl-inuse", tenantId: "t-1", name: "In Use", isSystem: false, status: "ACTIVE" },
        { id: "tpl-del", tenantId: "t-1", name: "Custom", isSystem: false, status: "ACTIVE" },
      ];
      mockState.certAssignments = [{ id: "asg-1", tenantId: "t-1", templateId: "tpl-inuse" }];

      // Non-HR blocked on preview-pdf and delete
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"], permissions: ["hrm.awards.view"] };
      expect((await request(app).post("/api/certificate-studio/templates/preview-pdf").send({})).status).toBe(403);
      expect((await request(app).delete("/api/certificate-studio/templates/tpl-del")).status).toBe(403);

      // HR Admin checks system template (403), in-use template (409), and custom template archive (200 + audit)
      mockState.authUser = { userId: "u-hr", tenantId: "t-1", roles: ["hr_admin"] };
      expect((await request(app).delete("/api/certificate-studio/templates/tpl-sys")).status).toBe(403);
      expect((await request(app).delete("/api/certificate-studio/templates/tpl-inuse")).status).toBe(409);

      const delOk = await request(app).delete("/api/certificate-studio/templates/tpl-del");
      expect(delOk.status).toBe(200);
      expect(mockAuditLogs.some((l) => l.entityId === "tpl-del")).toBe(true);
    });

    it("guards organization manager-change routes strictly to HR/Admin or self/involved manager", async () => {
      const app = makeApp("/api/organization", organizationRouter);
      mockState.managerChanges = [
        { id: "mc-1", tenantId: "t-1", employeeId: "emp-2", previousManagerId: "emp-other-mgr", newManagerId: "emp-other-mgr" },
      ];

      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
      expect((await request(app).get("/api/organization/manager-changes/overview")).status).toBe(403);
      expect((await request(app).get("/api/organization/manager-changes/mc-1")).status).toBe(403);
      expect((await request(app).get("/api/organization/tree/employee/emp-2/manager-history")).status).toBe(403);

      // Self can inspect own manager history
      const selfHist = await request(app).get("/api/organization/tree/employee/emp-1/manager-history");
      expect(selfHist.status).toBe(200);
    });

    it("persists lwfRegistrationNo on PUT /establishments/:id and validates tenant ownership on POST /positions & /cost-centers", async () => {
      const app = makeApp("/api/hr/org-entities", hrOrgEntitiesRouter);
      mockState.authUser = { userId: "u-admin", tenantId: "t-1", roles: ["company_admin"] };

      const putEst = await request(app).put("/api/hr/org-entities/establishments/est-1").send({
        name: "HQ Establishment",
        lwfRegistrationNo: "LWF-MH-998877",
      });
      expect(putEst.status).toBe(200);
      expect(mockState.lastCalls.establishmentUpdate?.data?.lwfRegistrationNo).toBe("LWF-MH-998877");

      // Cross-tenant departmentId rejected on POST /positions and POST /cost-centers
      const badPos = await request(app).post("/api/hr/org-entities/positions").send({
        title: "Lead",
        departmentId: "dept-foreign",
      });
      expect([400, 404]).toContain(badPos.status);

      const badCc = await request(app).post("/api/hr/org-entities/cost-centers").send({
        code: "CC-99",
        name: "Shadow Ops",
        departmentId: "dept-foreign",
      });
      expect([400, 404]).toContain(badCc.status);
    });

    it("combines branchId and search with where.AND and falls back to createdAt on invalid sortBy in master-data blueprint", async () => {
      const router = createMasterDataRouter({
        modelName: "department",
        entityName: "Department",
        searchFields: ["name"],
        filterFields: ["branchId"],
        allowedFields: ["name", "code", "branchId"],
      });
      const app = makeApp("/api/departments", router);
      mockState.authUser = { userId: "u-admin", tenantId: "t-1", roles: ["admin"] };

      const res = await request(app).get("/api/departments?branchId=br-1&search=Eng&sortBy=__proto__dropTable");
      expect(res.status).toBe(200);
      const args = mockState.lastCalls.departmentFindMany;
      expect(Array.isArray(args?.where?.AND)).toBe(true);
      expect(args.where.AND.length).toBeGreaterThanOrEqual(2);
      expect(args?.orderBy).toEqual({ createdAt: "desc" });
    });
  });

  // =========================================================================
  // CA-14: Offboarding Asset Check + Session Revocation, Password Policy & Bounded List
  // =========================================================================
  describe("CA-14: Offboarding clearance/revocation, password complexity/currentPassword & bounded GET /employees", () => {
    it("blocks FnF settlement when assetAssignment is unreturned and revokes sessions upon termination", async () => {
      const app = makeApp("/api/offboarding", offboardingRouter);
      mockState.authUser = { userId: "u-admin", tenantId: "t-1", roles: ["company_admin"] };
      mockState.exits = [
        {
          id: "exit-1",
          tenantId: "t-1",
          employeeId: "emp-1",
          status: "clearance_in_progress",
          itClearance: true,
          financeClearance: true,
          hrClearance: true,
          adminClearance: true,
          employee: { id: "emp-1", userId: "u-emp-1", firstName: "Alice", lastName: "Dev" },
        },
      ];
      // Unreturned AssetAssignment blocks FnF even if prisma.asset count is 0
      mockState.assetAssignments = [
        { id: "aa-1", tenantId: "t-1", employeeId: "emp-1", returnedDate: null, status: "active" },
      ];

      const blocked = await request(app).post("/api/offboarding/exits/exit-1/settle-fnf").send({
        finalSettlementAmount: 50000,
      });
      expect(blocked.status).toBe(409);

      // Once returned, settlement succeeds and revokes sessions + invalidates auth cache
      mockState.assetAssignments = [];
      const settled = await request(app).post("/api/offboarding/exits/exit-1/settle-fnf").send({
        finalSettlementAmount: 50000,
      });
      expect(settled.status).toBe(200);
      expect(mockRevokeAllSessions).toHaveBeenCalledWith("u-emp-1");
      expect(mockInvalidateAuthCache).toHaveBeenCalledWith("u-emp-1", "t-1");
    });

    it("enforces STRONG_PASSWORD_REGEX, verifies currentPassword on self-change, and revokes sessions", async () => {
      await expect(
        EmployeeService.changeEmployeePassword(
          "t-1",
          "u-admin",
          "emp-1",
          "weak",
          { userId: "u-admin", tenantId: "t-1", roles: ["company_admin"] } as any
        )
      ).rejects.toMatchObject({ statusCode: 400 });

      // Self password change without currentPassword rejected
      await expect(
        EmployeeService.changeEmployeePassword(
          "t-1",
          "u-emp-1",
          "emp-1",
          "Str0ng!Pass123",
          { userId: "u-emp-1", tenantId: "t-1", employeeId: "emp-1", roles: ["employee"] } as any
        )
      ).rejects.toMatchObject({ statusCode: 400 });

      // Wrong currentPassword rejected
      mockState.verifyPasswordOk = false;
      await expect(
        EmployeeService.changeEmployeePassword(
          "t-1",
          "u-emp-1",
          "emp-1",
          "Str0ng!Pass123",
          { userId: "u-emp-1", tenantId: "t-1", employeeId: "emp-1", roles: ["employee"] } as any,
          "WrongPass!1"
        )
      ).rejects.toMatchObject({ statusCode: 400, message: "Current password is incorrect." });

      // Valid currentPassword succeeds and revokes sessions
      mockState.verifyPasswordOk = true;
      const selfOk = await EmployeeService.changeEmployeePassword(
        "t-1",
        "u-emp-1",
        "emp-1",
        "Str0ng!Pass123",
        { userId: "u-emp-1", tenantId: "t-1", employeeId: "emp-1", roles: ["employee"] } as any,
        "OldPass!123"
      );
      expect(selfOk.success).toBe(true);
      expect(mockRevokeAllSessions).toHaveBeenCalledWith("u-emp-1");
      expect(mockInvalidateAuthCache).toHaveBeenCalledWith("u-emp-1", "t-1");
    });

    it("bounds unpaginated GET /api/employees with safe take limit", async () => {
      const app = makeApp("/api/employees", employeesRouter);
      mockState.authUser = { userId: "u-hr", tenantId: "t-1", roles: ["hr_admin"] };

      const res = await request(app).get("/api/employees");
      expect(res.status).toBe(200);
      expect(typeof mockState.lastCalls.employeeFindMany?.take).toBe("number");
      expect(mockState.lastCalls.employeeFindMany.take).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // CA-15: Attendance Regularizations/Timesheets Scoping & Month Lock on Reconcile
  // =========================================================================
  describe("CA-15: Attendance scoping, cross-tenant employee check, no duplicate shift routes & reconcile month lock", () => {
    it("blocks non-HR colleague from approving another employee's regularization or creating cross-tenant timesheet", async () => {
      const app = makeApp("/api/hr/attendance", hrAttendanceRouter);
      mockState.regularizations = [{ id: "reg-1", tenantId: "t-1", employeeId: "emp-2", status: "pending" }];

      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
      const putReg = await request(app).put("/api/hr/attendance/regularizations/reg-1").send({ status: "approved" });
      expect(putReg.status).toBe(403);

      // Cross-tenant employeeId rejected on POST /timesheets
      mockState.authUser = { userId: "u-hr", tenantId: "t-1", roles: ["hr_admin"] };
      const crossTs = await request(app).post("/api/hr/attendance/timesheets").send({
        employeeId: "emp-foreign",
        date: "2026-04-01",
        hoursWorked: 8,
      });
      expect([400, 404]).toContain(crossTs.status);

      // Verify no shadowed duplicate PUT/DELETE /shifts/:id exist in hr-attendance.routes.ts
      const src = fs.readFileSync(path.resolve(__dirname, "../routes/hr-attendance.routes.ts"), "utf8");
      const putShiftMatches = src.match(/\.put\(\s*["']\/shifts\/:id["']/g) || [];
      const delShiftMatches = src.match(/\.delete\(\s*["']\/shifts\/:id["']/g) || [];
      expect(putShiftMatches.length).toBe(1);
      expect(delShiftMatches.length).toBe(1);
    });

    it("enforces AttendanceService.assertMonthUnlocked on POST /api/attendance/reconcile", async () => {
      const app = makeApp("/api/attendance", attendanceRouter);
      mockState.authUser = { userId: "u-admin", tenantId: "t-1", roles: ["company_admin"] };
      mockState.monthLocked = true;

      const res = await request(app).post("/api/attendance/reconcile").send({
        startDate: "2026-03-01",
        endDate: "2026-03-31",
      });
      expect(mockAssertMonthUnlocked).toHaveBeenCalled();
      expect(res.status).toBe(423);
    });
  });

  // =========================================================================
  // CA-16: Leave hierarchy scoping & bounded GET /requests
  // =========================================================================
  describe("CA-16: Leave manager hierarchy enforcement & bounded GET /requests", () => {
    it("blocks manager from querying non-direct-report leave requests and bounds unpaginated list", async () => {
      const app = makeApp("/api/leave", leaveRouter);
      mockState.authUser = { userId: "u-mgr", tenantId: "t-1", roles: ["manager"] };

      // emp-2 reports to emp-other-mgr, NOT emp-mgr -> 403
      const probeRes = await request(app).get("/api/leave/requests?employeeId=emp-2");
      expect(probeRes.status).toBe(403);

      // Querying own direct report emp-1 succeeds and passes bounded take
      const okRes = await request(app).get("/api/leave/requests?employeeId=emp-1");
      expect(okRes.status).toBe(200);
      expect(typeof mockState.lastCalls.leaveRequestFindMany?.take).toBe("number");
    });
  });

  // =========================================================================
  // CA-17 + CA-04 Guardrails + CA-22 Query-Param Parity
  // =========================================================================
  describe("CA-17, CA-04 Guardrails & CA-22 Query-Param Parity", () => {
    it("projects safe non-PII employee fields in expenses, blocks colleague OCR, and scopes /summary", async () => {
      const app = makeApp("/api/expenses", expensesRouter);
      mockState.expenseClaims = [
        { id: "claim-2", tenantId: "t-1", employeeId: "emp-2", amount: 2500, status: "pending" },
      ];

      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
      const ocrRes = await request(app).post("/api/expenses/claims/claim-2/ocr-process").send({});
      expect(ocrRes.status).toBe(403);

      const summaryRes = await request(app).get("/api/expenses/summary");
      expect(summaryRes.status).toBe(200);
      expect(mockState.lastCalls.expenseClaimFindMany?.where?.employeeId).toBe("emp-1");

      // Ensure ZERO unprojected `employee: { include: { department: true } }` remain in expenses.routes.ts
      const expSrc = fs.readFileSync(path.resolve(__dirname, "../routes/expenses.routes.ts"), "utf8");
      expect(expSrc).not.toMatch(/employee:\s*\{\s*include:\s*\{\s*department:\s*true/);
    });

    it("unifies Payroll RBAC across payroll routers and strictly honors deniedPermissions", async () => {
      const app = makeApp("/api/payroll-cycles", payrollCyclesRouter);

      // payroll_officer allowed on GET
      mockState.authUser = { userId: "u-po", tenantId: "t-1", roles: ["payroll_officer"] };
      expect((await request(app).get("/api/payroll-cycles")).status).toBe(200);

      // Explicit deniedPermissions blocks even company_admin
      mockState.authUser = {
        userId: "u-ca",
        tenantId: "t-1",
        roles: ["company_admin"],
        deniedPermissions: ["hrm.payroll.view"],
      };
      expect((await request(app).get("/api/payroll-cycles")).status).toBe(403);
    });

    it("CA-04: restricts PUT /guardrails security flags to Workspace Admin/Owner, validates numeric ranges, and audits mutations", async () => {
      const app = makeApp("/api/paydesk/payroll", paydeskPayrollRouter);

      // HR Admin cannot modify tenant-wide security flags
      mockState.authUser = { userId: "u-hr", tenantId: "t-1", roles: ["hr_admin"] };
      const hrSecAttempt = await request(app).put("/api/paydesk/payroll/guardrails").send({
        require2faSignIn: false,
      });
      expect(hrSecAttempt.status).toBe(403);

      // Workspace Admin gets 400 on out-of-range idleLogoutMinutes
      mockState.authUser = { userId: "u-owner", tenantId: "t-1", roles: ["owner"] };
      const invalidRange = await request(app).put("/api/paydesk/payroll/guardrails").send({
        idleLogoutMinutes: 2,
      });
      expect(invalidRange.status).toBe(400);

      // Workspace Admin valid update succeeds and writes AuditService.logMutation
      const validSave = await request(app).put("/api/paydesk/payroll/guardrails").send({
        require2faSignIn: true,
        idleLogoutMinutes: 30,
      });
      expect(validSave.status).toBe(200);
      expect(mockAuditLogs.some((l) => l.action === "PAYROLL_GUARDRAILS_UPDATE")).toBe(true);
    });

    it("CA-22: supports query-param parity on /variable-inputs (runId/type), /tax-true-up (fy), and /reports/labor-cost (months)", async () => {
      const spyVar = vi.spyOn(PaydeskPayrollService, "listVariableInputs").mockResolvedValue([] as any);
      const spyTax = vi.spyOn(PaydeskPayrollService, "getYearEndTaxTrueUp").mockResolvedValue({ financialYear: "2025-26", employees: [] } as any);
      const spyLabor = vi.spyOn(PaydeskPayrollService, "getLaborCostReport").mockResolvedValue({ year: 2026, months: [] } as any);

      const app = makeApp("/api/paydesk/payroll", paydeskPayrollRouter);
      mockState.authUser = { userId: "u-pay", tenantId: "t-1", roles: ["payroll_manager"] };

      expect((await request(app).get("/api/paydesk/payroll/variable-inputs?runId=run-9&type=bonus")).status).toBe(200);
      expect(spyVar).toHaveBeenCalledWith("t-1", expect.objectContaining({ payrollRunId: "run-9", inputType: "bonus" }));

      expect((await request(app).get("/api/paydesk/payroll/tax-true-up?fy=2025-26")).status).toBe(200);
      expect(spyTax).toHaveBeenCalledWith("t-1", "2025-26");

      expect((await request(app).get("/api/paydesk/payroll/reports/labor-cost?months=6")).status).toBe(200);
      expect(spyLabor).toHaveBeenCalledWith("t-1", undefined, 6);

      spyVar.mockRestore();
      spyTax.mockRestore();
      spyLabor.mockRestore();
    });
  });

  // =========================================================================
  // CA-18: Recruitment PII Isolation, Referral Forgery & Interviewer Ownership
  // =========================================================================
  describe("CA-18: Recruitment candidate isolation, referral forgery prevention & interviewer scorecard check", () => {
    it("blocks regular employee from /candidates, strips candidates from GET /jobs/:id, and derives referrerId ignoring bonusAmount", async () => {
      const app = makeApp("/api/recruitment", recruitmentRouter);
      mockState.jobPostings = [
        { id: "job-1", tenantId: "t-1", title: "SWE", status: "published", candidates: [{ id: "cand-1", email: "secret@x.com" }] },
      ];
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };

      expect((await request(app).get("/api/recruitment/candidates")).status).toBe(403);
      expect((await request(app).get("/api/recruitment/campus-candidates")).status).toBe(403);

      const jobRes = await request(app).get("/api/recruitment/jobs/job-1");
      expect(jobRes.status).toBe(200);
      expect(jobRes.body.candidates).toBeUndefined();
      expect(mockState.lastCalls.jobPostingFindUnique?.include?.candidates).toBeUndefined();

      const refRes = await request(app).post("/api/recruitment/referrals").send({
        jobTitle: "Senior Software Engineer",
        referrerId: "emp-2", // forged!
        refereeName: "Sam",
        refereeEmail: "sam@example.com",
        bonusAmount: 999999, // forged!
      });
      expect(refRes.status).toBe(201);
      expect(mockState.lastCalls.referralCreate?.data?.referrerId).toBe("emp-1");
      expect(mockState.lastCalls.referralCreate?.data?.bonusAmount).toBe(100);
    });

    it("rejects unassigned colleague submitting interview feedback/scorecard while allowing assigned interviewer", async () => {
      const app = makeApp("/api/hr/recruitment", hrRecruitmentRouter);
      mockState.interviews = [
        { id: "int-1", tenantId: "t-1", interviewerId: "emp-mgr", candidateId: "cand-1", metadata: {} },
      ];

      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
      const deniedFb = await request(app).post("/api/hr/recruitment/interviews/int-1/feedback").send({ rating: 5 });
      expect(deniedFb.status).toBe(403);

      mockState.authUser = { userId: "u-mgr", tenantId: "t-1", roles: ["employee"] };
      const allowedFb = await request(app).post("/api/hr/recruitment/interviews/int-1/feedback").send({ rating: 4, notes: "Good" });
      expect([200, 201]).toContain(allowedFb.status);
    });
  });

  // =========================================================================
  // CA-19: Training, LMS, HR Training & OKR Integrity
  // =========================================================================
  describe("CA-19: Training PII/scoping, LMS admin/ownership/score lock, HR training & OKR guards", () => {
    it("scopes training enrollments to self for regular employee and uses safe projection", async () => {
      const app = makeApp("/api/training", trainingRouter);
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };

      const res = await request(app).get("/api/training/enrollments");
      expect(res.status).toBe(200);
      expect(mockState.lastCalls.trainingEnrollmentFindMany?.where?.employeeId).toBe("emp-1");
      expect(mockState.lastCalls.trainingEnrollmentFindMany?.include?.employee?.select).toBeDefined();
    });

    it("blocks non-instructor LMS course creation, cross-employee enroll, and direct client score override", async () => {
      const app = makeApp("/api/lms", lmsRouter);
      mockState.lmsCourses = [{ id: "c-1", tenantId: "t-1", title: "Security 101" }];
      mockState.lmsEnrollments = [{ id: "enr-1", tenantId: "t-1", employeeId: "emp-1", courseId: "c-1" }];
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };

      expect((await request(app).post("/api/lms/courses").send({ title: "Fake" })).status).toBe(403);
      expect((await request(app).post("/api/lms/courses/c-1/enroll").send({ employeeId: "emp-2" })).status).toBe(403);
      expect((await request(app).post("/api/lms/enrollments/enr-1/progress").send({ progress: 100, score: 100 })).status).toBe(403);
    });

    it("enforces self-or-admin on HR training session register and onboarding task completion", async () => {
      const app = makeApp("/api/hr/training", hrTrainingRouter);
      mockState.trainingSessions = [{ id: "ses-1", tenantId: "t-1", capacity: 20 }];
      mockState.onboardingTasks = [{ id: "task-2", tenantId: "t-1", assignedToId: "emp-2", status: "pending" }];
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };

      expect((await request(app).post("/api/hr/training/sessions/ses-1/register").send({ employeeId: "emp-2" })).status).toBe(403);
      expect((await request(app).patch("/api/hr/training/tasks/task-2/complete").send({})).status).toBe(403);
    });

    it("guards OKR reviews/appraisals scoping, company/department OKR creation, HR review spoofing & rating bounds", async () => {
      const app = makeApp("/api/okr", okrRouter);
      mockState.okrCycles = [{ id: "cyc-1", tenantId: "t-1" }];
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };

      // Regular employee cannot create company-level OKR
      const coOkr = await request(app).post("/api/okr/objectives").send({
        cycleId: "cyc-1",
        title: "Take over company",
        alignmentType: "company",
      });
      expect(coOkr.status).toBe(403);

      // Non-HR cannot submit reviewType: 'hr'
      const fakeHrRev = await request(app).post("/api/okr/reviews").send({
        employeeId: "emp-2",
        reviewType: "hr",
        ratingScore: 5,
      });
      expect(fakeHrRev.status).toBe(403);

      // Out-of-bounds rating rejected
      const badRating = await request(app).post("/api/okr/reviews").send({
        employeeId: "emp-1",
        reviewType: "self",
        ratingScore: 500,
      });
      expect(badRating.status).toBe(400);
    });
  });

  // =========================================================================
  // CA-20: Assets Request Forgery, Safe Employee Projection & HR Asset Roles
  // =========================================================================
  describe("CA-20: Assets caller-derived requests, safe projection & unlocked HR Asset roles", () => {
    it("derives employeeId from caller on POST /api/assets/requests and unlocks asset_manager/company_admin on hr-assets", async () => {
      const assetsApp = makeApp("/api/assets", assetsRouter);
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };

      const reqRes = await request(assetsApp).post("/api/assets/requests").send({
        employeeId: "emp-2", // forged!
        categoryName: "Laptop",
        itemName: "MacBook Pro 16",
        purpose: "Dev machine",
      });
      expect(reqRes.status).toBe(201);
      expect(mockState.lastCalls.assetRequestCreate?.data?.employeeId).toBe("emp-1");

      // HR Assets unlocked for asset_manager / company_admin and honors deniedPermissions
      const hrAssetsApp = makeApp("/api/hr/assets", hrAssetsRouter);
      mockState.authUser = { userId: "u-am", tenantId: "t-1", roles: ["asset_manager"] };
      expect((await request(hrAssetsApp).get("/api/hr/assets/requests-maintenance")).status).toBe(200);
      expect(mockState.lastCalls.assetRequestFindMany?.include?.employee?.select).toBeDefined();

      mockState.authUser = {
        userId: "u-ca",
        tenantId: "t-1",
        roles: ["company_admin"],
        deniedPermissions: ["hrm.assets.manage"],
      };
      expect((await request(hrAssetsApp).get("/api/hr/assets/requests-maintenance")).status).toBe(403);
    });
  });

  // =========================================================================
  // CA-21: AI Settings/Gateway/History/Forecast, Advisor, Documents, Dashboard & Smart Reports
  // =========================================================================
  describe("CA-21: AI Routes, Business Advisor, Documents, Smart Dashboard & Smart Reports", () => {
    it("preserves existing secrets when masked placeholders are posted to /api/ai/settings, guards gateway/templates/history, and serves live hiring-forecast", async () => {
      const app = makeApp("/api/ai", aiRouter);

      // 1. POST /settings never overwrites real key with masked bullet placeholder
      mockState.cmsPages.set("tenant-t-1-ai-settings", {
        slug: "tenant-t-1-ai-settings",
        content: { openaiKey: "sk-live-secret-9999", geminiKey: "AIza-live-7777" },
      });
      mockState.authUser = { userId: "u-admin", tenantId: "t-1", roles: ["company_admin"] };
      const saveRes = await request(app).post("/api/ai/settings").send({
        openaiKey: "sk-••••999",
        geminiKey: "***",
        openaiModel: "gpt-4o-mini",
      });
      expect(saveRes.status).toBe(200);
      expect(mockState.cmsPages.get("tenant-t-1-ai-settings").content.openaiKey).toBe("sk-live-secret-9999");
      expect(mockState.cmsPages.get("tenant-t-1-ai-settings").content.geminiKey).toBe("AIza-live-7777");
      // Response must return masked keys, never raw plaintext
      expect(saveRes.body.data.openaiKey).not.toBe("sk-live-secret-9999");

      // 2. Non-admin blocked on gateway/config, gateway/usage, templates mutations, and other users' history
      mockState.aiHistoryDocs = [
        { id: "h-1", title: "Mine", createdBy: "u-emp-1", content: "A" },
        { id: "h-2", title: "Peer Secret", createdBy: "u-emp-2", content: "B" },
      ];
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
      expect((await request(app).get("/api/ai/gateway/config")).status).toBe(403);
      expect((await request(app).get("/api/ai/gateway/usage")).status).toBe(403);
      expect((await request(app).post("/api/ai/templates").send({ title: "X", promptTemplate: "Y" })).status).toBe(403);

      const histRes = await request(app).get("/api/ai/history");
      expect(histRes.status).toBe(200);
      expect(histRes.body.data).toHaveLength(1);
      expect(histRes.body.data[0].id).toBe("h-1");

      expect((await request(app).delete("/api/ai/history/h-2")).status).toBe(403);

      // 3. GET /hiring-forecast returns live Prisma data (0 / [] when empty — zero fake Office Management App / 169 / 215)
      mockState.authUser = { userId: "u-hr", tenantId: "t-1", roles: ["hr_admin"] };
      const forecastRes = await request(app).get("/api/ai/hiring-forecast");
      expect(forecastRes.status).toBe(200);
      expect(forecastRes.body.stats.avgActualHire).toBe(0);
      expect(forecastRes.body.stats.avgPredictedHire).toBe(0);
      expect(forecastRes.body.stats.openRoles).toBe(0);
      expect(forecastRes.body.rolePipelines).toEqual([]);
      expect(JSON.stringify(forecastRes.body)).not.toContain("Office Management App");
    });

    it("guards ai-business-advisor across router and restricts POST /config strictly to Workspace Admin/Owner", async () => {
      const app = makeApp("/api/ai-business-advisor", aiBusinessAdvisorRouter);

      // Regular employee blocked across router
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
      expect((await request(app).get("/api/ai-business-advisor/dashboard")).status).toBe(403);

      // Finance Director can view dashboard, but CANNOT modify /config
      mockState.authUser = { userId: "u-fin", tenantId: "t-1", roles: ["finance_director"] };
      expect((await request(app).get("/api/ai-business-advisor/dashboard")).status).toBe(200);
      expect((await request(app).post("/api/ai-business-advisor/config").send({ provider: "openai" })).status).toBe(403);

      // Workspace Owner CAN modify /config
      mockState.authUser = { userId: "u-owner", tenantId: "t-1", roles: ["owner"] };
      expect((await request(app).post("/api/ai-business-advisor/config").send({ provider: "openai" })).status).toBe(200);
    });

    it("enforces document sign ownership, fails closed on null uploadedById stream, restricts compliance/stats & avoids PII leak", async () => {
      const app = makeApp("/api/documents", documentsRouter);
      mockState.documents = [
        { id: "doc-emp2", tenantId: "t-1", employeeId: "emp-2", title: "Bob Offer", category: "Employment Contract", notes: "" },
      ];
      mockState.storedDocuments = [
        { id: "sdoc-null", tenantId: "t-1", uploadedById: null },
      ];

      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
      // Cannot sign peer's document
      expect(
        (await request(app).post("/api/documents/doc-emp2/sign").send({ signatureDataUrl: "data:image/png;base64,AA", signerName: "Alice" }))
          .status
      ).toBe(403);

      // Fail closed on stream when uploadedById is null
      expect((await request(app).get("/api/documents/sdoc-null/stream")).status).toBe(403);

      // Restrict compliance summary, expiring, summary/stats & peer employee compliance
      expect((await request(app).get("/api/documents/compliance/summary")).status).toBe(403);
      expect((await request(app).get("/api/documents/compliance/expiring")).status).toBe(403);
      expect((await request(app).get("/api/documents/summary/stats")).status).toBe(403);
      expect((await request(app).get("/api/documents/compliance/employee/emp-2")).status).toBe(403);

      // Self employee compliance allowed
      expect((await request(app).get("/api/documents/compliance/employee/emp-1")).status).toBe(200);
    });

    it("tightens Smart Dashboard permission matching and denies GET /overview when caller has zero authorized sections", async () => {
      // Employee with leaf self-service permissions gets ZERO executive sections
      const capsLeaf = await SmartDashboardService.resolveWorkspaceCapabilities("t-1", {
        userId: "u-emp-1",
        roles: ["employee"],
        permissions: ["hrm.leave.view", "finance.expenses.create"],
      });
      expect(capsLeaf.hrm).toBe(false);
      expect(capsLeaf.financial).toBe(false);

      // Explicit dashboard permission unlocks ONLY that module
      const capsHrDash = await SmartDashboardService.resolveWorkspaceCapabilities("t-1", {
        userId: "u-hr-analyst",
        roles: ["employee"],
        permissions: ["hrm.dashboard.view"],
      });
      expect(capsHrDash.hrm).toBe(true);
      expect(capsHrDash.financial).toBe(false);

      // GET /overview returns 403 when zero authorized sections
      const app = makeApp("/api/smart-dashboard", smartDashboardRouter);
      mockState.authUser = {
        userId: "u-emp-1",
        tenantId: "t-1",
        roles: ["employee"],
        permissions: ["hrm.leave.view", "finance.expenses.create"],
      };
      expect((await request(app).get("/api/smart-dashboard/overview")).status).toBe(403);
    });

    it("enforces entitlement on all 8 Smart Reports endpoints, allows pure-HRMS catalogue without commerce, and hardens payroll-sheet roles", async () => {
      const app = makeApp("/api/smart-reports", smartReportsRouter);

      // Verify payroll-sheet roles exclude store_manager and include payroll_manager/payroll_officer/finance_admin/workspace_admin/owner
      expect(REPORT_ROLES["payroll-sheet"]).not.toContain("store_manager");
      for (const role of ["payroll_manager", "payroll_officer", "finance_admin", "workspace_admin", "owner"]) {
        expect(REPORT_ROLES["payroll-sheet"]).toContain(role);
      }

      // Pure-HRMS tenant (hrms=true, commerce=false, smart-reports=false)
      mockEntitlementAllowMap.set("hrms", true);
      mockEntitlementAllowMap.set("commerce", false);
      mockEntitlementAllowMap.set("finance", false);
      mockEntitlementAllowMap.set("crm", false);
      mockEntitlementAllowMap.set("inventory", false);
      mockEntitlementAllowMap.set("projects", false);
      mockEntitlementAllowMap.set("smart-reports", false);

      mockState.authUser = { userId: "u-hr", tenantId: "t-1", roles: ["hr_admin"] };

      // GET /catalogue works for pure-HRMS tenant and filters to HRMS cards only
      const catRes = await request(app).get("/api/smart-reports/catalogue");
      expect(catRes.status).toBe(200);
      const ids = (catRes.body.data || []).map((c: any) => c.id);
      expect(ids).toContain("attendance-summary");
      expect(ids).toContain("payroll-sheet");
      expect(ids).toContain("leave-report");
      expect(ids).not.toContain("best-sellers");
      expect(ids).not.toContain("sales-invoice");

      // Dedicated GET endpoints enforce smart-reports entitlement -> 403 when smart-reports=false
      expect((await request(app).get("/api/smart-reports/attendance-summary")).status).toBe(403);
      expect((await request(app).get("/api/smart-reports/payroll-sheet")).status).toBe(403);
      expect((await request(app).get("/api/smart-reports/leave-report")).status).toBe(403);

      // Store manager blocked on payroll-sheet even when smart-reports=true
      mockEntitlementAllowMap.set("smart-reports", true);
      mockState.authUser = { userId: "u-sm", tenantId: "t-1", roles: ["store_manager"] };
      expect((await request(app).get("/api/smart-reports/payroll-sheet")).status).toBe(403);

      // Payroll Officer allowed on payroll-sheet when smart-reports=true
      mockState.authUser = { userId: "u-po", tenantId: "t-1", roles: ["payroll_officer"] };
      expect((await request(app).get("/api/smart-reports/payroll-sheet")).status).toBe(200);
    });
  });
});
