import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-phase4-cluster-c";

const { mockState, mockDb } = vi.hoisted(() => {
  const state = {
    authUser: null as any,
    monthLocked: false,
    queryRawCalls: [] as any[],
    employees: [] as any[],
    leaveTypes: [] as any[],
    leavePolicies: [] as any[],
    leaveRequests: [] as any[],
    leaveLedgerEntries: [] as any[],
    leaveEncashmentRequests: [] as any[],
    leaveEncashmentConfigs: [] as any[],
    compOffConfigs: [] as any[],
    compOffAllocations: [] as any[],
    holidays: [] as any[],
    holidayTypes: [] as any[],
    branches: [] as any[],
    attendancePolicies: [] as any[],
    shiftRosters: [] as any[],
    attendances: [] as any[],
    overtimeRequests: [] as any[],
    settings: [] as any[],
    payslips: [] as any[],
    payrollRuns: [] as any[],
    users: [] as any[],
    events: [] as any[],
    lastCalls: {} as Record<string, any>,
    forceUpdateManyZeroFor: new Set<string>(),
  };

  function matchWhere(row: any, where: any): boolean {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (k === "AND") {
        const list = Array.isArray(v) ? v : [v];
        if (!list.every((c) => matchWhere(row, c))) return false;
        continue;
      }
      if (k === "OR") {
        const list = Array.isArray(v) ? v : [v];
        if (!list.some((c) => matchWhere(row, c))) return false;
        continue;
      }
      if (k === "NOT") {
        const list = Array.isArray(v) ? v : [v];
        if (list.some((c) => matchWhere(row, c))) return false;
        continue;
      }
      const val = row[k];
      if (v === null) {
        if (val !== null && val !== undefined) return false;
        continue;
      }
      if (typeof v === "object" && !(v instanceof Date)) {
        const cond = v as any;
        if ("in" in cond) {
          if (!Array.isArray(cond.in) || !cond.in.includes(val)) return false;
        }
        if ("notIn" in cond) {
          if (Array.isArray(cond.notIn) && cond.notIn.includes(val)) return false;
        }
        if ("not" in cond) {
          if (val === cond.not) return false;
        }
        if ("equals" in cond) {
          if (cond.mode === "insensitive") {
            if (String(val || "").toLowerCase() !== String(cond.equals || "").toLowerCase()) return false;
          } else if (val !== cond.equals) {
            return false;
          }
        }
        if ("contains" in cond) {
          const hay = String(val || "");
          const needle = String(cond.contains || "");
          if (cond.mode === "insensitive") {
            if (!hay.toLowerCase().includes(needle.toLowerCase())) return false;
          } else if (!hay.includes(needle)) {
            return false;
          }
        }
        if ("has" in cond) {
          if (!Array.isArray(val) || !val.includes(cond.has)) return false;
        }
        if ("isEmpty" in cond) {
          const empty = !Array.isArray(val) || val.length === 0;
          if (cond.isEmpty !== empty) return false;
        }
        if ("gte" in cond) {
          const a = val instanceof Date ? val.getTime() : new Date(val).getTime();
          const b = cond.gte instanceof Date ? cond.gte.getTime() : new Date(cond.gte).getTime();
          if (Number.isNaN(a) || a < b) return false;
        }
        if ("lte" in cond) {
          const a = val instanceof Date ? val.getTime() : new Date(val).getTime();
          const b = cond.lte instanceof Date ? cond.lte.getTime() : new Date(cond.lte).getTime();
          if (Number.isNaN(a) || a > b) return false;
        }
        if ("gt" in cond) {
          const a = val instanceof Date ? val.getTime() : Number(val);
          const b = cond.gt instanceof Date ? cond.gt.getTime() : Number(cond.gt);
          if (!(a > b)) return false;
        }
        if ("lt" in cond) {
          const a = val instanceof Date ? val.getTime() : new Date(val).getTime();
          const b = cond.lt instanceof Date ? cond.lt.getTime() : new Date(cond.lt).getTime();
          if (Number.isNaN(a) || !(a < b)) return false;
        }
        continue;
      }
      if (v instanceof Date) {
        const a = val instanceof Date ? val.getTime() : new Date(val).getTime();
        if (a !== v.getTime()) return false;
        continue;
      }
      if (val !== v) return false;
    }
    return true;
  }

  function hydrateLeaveRequest(r: any, include?: any) {
    if (!r) return null;
    const out = { ...r };
    if (include?.leaveType) {
      out.leaveType = state.leaveTypes.find((lt) => lt.id === r.leaveTypeId) || r.leaveType || null;
    }
    if (include?.employee) {
      out.employee = state.employees.find((e) => e.id === r.employeeId) || r.employee || null;
    }
    return out;
  }

  function hydrateEncashment(r: any, include?: any) {
    if (!r) return null;
    const out = { ...r };
    if (include?.employee) {
      out.employee = state.employees.find((e) => e.id === r.employeeId) || r.employee || null;
    }
    if (include?.leaveType) {
      out.leaveType = state.leaveTypes.find((lt) => lt.id === r.leaveTypeId) || r.leaveType || null;
    }
    if (include?.encashmentConfig) {
      out.encashmentConfig =
        state.leaveEncashmentConfigs.find((c) => c.id === r.encashmentConfigId) || r.encashmentConfig || null;
    }
    if (include?.compOffConfig) {
      out.compOffConfig =
        state.compOffConfigs.find((c) => c.id === r.compOffConfigId) || r.compOffConfig || null;
    }
    if (include?.usageAllocations) {
      out.usageAllocations = state.compOffAllocations.filter((a) => a.compOffRequestId === r.id);
    }
    return out;
  }

  const db: any = {
    $queryRaw: vi.fn(async (strings: any, ...values: any[]) => {
      state.queryRawCalls.push({ sql: Array.isArray(strings) ? strings.join("?") : String(strings), values });
      return [{ id: values[0] || "locked" }];
    }),
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") return arg(db);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    }),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => ({ id: where.id, currency: "INR" })),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => state.users.find((u) => u.id === where.id) || null),
      findMany: vi.fn(async () => state.users),
    },
    userRoleAssignment: {
      findMany: vi.fn(async () => []),
    },
    employee: {
      findFirst: vi.fn(async (args: any) => {
        state.lastCalls.employeeFindFirst = args;
        const found = state.employees.find((e) => matchWhere(e, args?.where)) || null;
        if (!found) return null;
        return {
          ...found,
          manager: found.managerId
            ? state.employees.find((m) => m.id === found.managerId) || null
            : null,
          branch: found.branchId
            ? state.branches.find((b) => b.id === found.branchId) || null
            : null,
          salaryAssignments: found.salaryAssignments || [],
        };
      }),
      findUnique: vi.fn(async (args: any) => state.employees.find((e) => matchWhere(e, args?.where)) || null),
      findMany: vi.fn(async (args: any) => state.employees.filter((e) => matchWhere(e, args?.where))),
      count: vi.fn(async (args: any) => state.employees.filter((e) => matchWhere(e, args?.where)).length),
    },
    employeeContract: {
      findFirst: vi.fn(async () => null),
    },
    probationRecord: {
      findFirst: vi.fn(async () => null),
    },
    approvalDelegation: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    leaveType: {
      findFirst: vi.fn(async (args: any) => state.leaveTypes.find((lt) => matchWhere(lt, args?.where)) || null),
      findMany: vi.fn(async (args: any) => state.leaveTypes.filter((lt) => matchWhere(lt, args?.where))),
    },
    leavePolicy: {
      findFirst: vi.fn(async (args: any) => state.leavePolicies.find((p) => matchWhere(p, args?.where)) || null),
      findMany: vi.fn(async (args: any) => state.leavePolicies.filter((p) => matchWhere(p, args?.where))),
    },
    leaveRequest: {
      findFirst: vi.fn(async (args: any) => {
        const found = state.leaveRequests.find((r) => matchWhere(r, args?.where)) || null;
        return hydrateLeaveRequest(found, args?.include);
      }),
      findUnique: vi.fn(async (args: any) => {
        const found = state.leaveRequests.find((r) => matchWhere(r, args?.where)) || null;
        return hydrateLeaveRequest(found, args?.include);
      }),
      findMany: vi.fn(async (args: any) =>
        state.leaveRequests
          .filter((r) => matchWhere(r, args?.where))
          .map((r) => hydrateLeaveRequest(r, args?.include))
      ),
      count: vi.fn(async (args: any) => state.leaveRequests.filter((r) => matchWhere(r, args?.where)).length),
      create: vi.fn(async ({ data, include }: any) => {
        const rec = { id: `lr-${state.leaveRequests.length + 1}`, createdAt: new Date(), ...data };
        state.leaveRequests.push(rec);
        return hydrateLeaveRequest(rec, include);
      }),
      update: vi.fn(async ({ where, data, include }: any) => {
        const idx = state.leaveRequests.findIndex((r) => r.id === where.id);
        if (idx < 0) throw new Error("LeaveRequest not found");
        state.leaveRequests[idx] = { ...state.leaveRequests[idx], ...data };
        return hydrateLeaveRequest(state.leaveRequests[idx], include);
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        if (state.forceUpdateManyZeroFor.has("leaveRequest")) return { count: 0 };
        let count = 0;
        for (let i = 0; i < state.leaveRequests.length; i++) {
          if (matchWhere(state.leaveRequests[i], where)) {
            state.leaveRequests[i] = { ...state.leaveRequests[i], ...data };
            count++;
          }
        }
        return { count };
      }),
    },
    leaveLedgerEntry: {
      findFirst: vi.fn(async (args: any) => state.leaveLedgerEntries.find((e) => matchWhere(e, args?.where)) || null),
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.leaveLedgerFindMany = args;
        const rows = state.leaveLedgerEntries.filter((e) => matchWhere(e, args?.where));
        const skip = args?.skip || 0;
        const take = args?.take ?? rows.length;
        return rows.slice(skip, skip + take);
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `led-${state.leaveLedgerEntries.length + 1}`, createdAt: new Date(), ...data };
        state.leaveLedgerEntries.push(rec);
        return rec;
      }),
    },
    leaveEncashmentConfig: {
      findMany: vi.fn(async (args: any) => state.leaveEncashmentConfigs.filter((c) => matchWhere(c, args?.where))),
      findFirst: vi.fn(async (args: any) => state.leaveEncashmentConfigs.find((c) => matchWhere(c, args?.where)) || null),
    },
    compOffConfig: {
      findMany: vi.fn(async (args: any) => state.compOffConfigs.filter((c) => matchWhere(c, args?.where))),
      findFirst: vi.fn(async (args: any) => state.compOffConfigs.find((c) => matchWhere(c, args?.where)) || null),
    },
    leaveEncashmentRequest: {
      findFirst: vi.fn(async (args: any) => {
        const found = state.leaveEncashmentRequests.find((r) => matchWhere(r, args?.where)) || null;
        return hydrateEncashment(found, args?.include);
      }),
      findUnique: vi.fn(async (args: any) => {
        const found = state.leaveEncashmentRequests.find((r) => matchWhere(r, args?.where)) || null;
        return hydrateEncashment(found, args?.include);
      }),
      findMany: vi.fn(async (args: any) =>
        state.leaveEncashmentRequests
          .filter((r) => matchWhere(r, args?.where))
          .map((r) => hydrateEncashment(r, args?.include))
      ),
      create: vi.fn(async ({ data, include }: any) => {
        const rec = { id: `enc-${state.leaveEncashmentRequests.length + 1}`, createdAt: new Date(), ...data };
        state.leaveEncashmentRequests.push(rec);
        return hydrateEncashment(rec, include);
      }),
      update: vi.fn(async ({ where, data, include }: any) => {
        const idx = state.leaveEncashmentRequests.findIndex((r) => r.id === where.id);
        if (idx < 0) throw new Error("LeaveEncashmentRequest not found");
        state.leaveEncashmentRequests[idx] = { ...state.leaveEncashmentRequests[idx], ...data };
        return hydrateEncashment(state.leaveEncashmentRequests[idx], include);
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        if (state.forceUpdateManyZeroFor.has("leaveEncashmentRequest")) return { count: 0 };
        let count = 0;
        for (let i = 0; i < state.leaveEncashmentRequests.length; i++) {
          if (matchWhere(state.leaveEncashmentRequests[i], where)) {
            state.leaveEncashmentRequests[i] = { ...state.leaveEncashmentRequests[i], ...data };
            count++;
          }
        }
        return { count };
      }),
    },
    leaveEncashmentCompOffEvent: {
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `evt-${state.events.length + 1}`, ...data };
        state.events.push(rec);
        return rec;
      }),
    },
    compOffUsageAllocation: {
      findMany: vi.fn(async (args: any) =>
        state.compOffAllocations
          .filter((a) => matchWhere(a, args?.where))
          .map((a) => ({
            ...a,
            compOffRequest: state.leaveEncashmentRequests.find((r) => r.id === a.compOffRequestId) || null,
          }))
      ),
      deleteMany: vi.fn(async ({ where }: any) => {
        const before = state.compOffAllocations.length;
        state.compOffAllocations = state.compOffAllocations.filter((a) => !matchWhere(a, where));
        return { count: before - state.compOffAllocations.length };
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (let i = 0; i < state.compOffAllocations.length; i++) {
          if (matchWhere(state.compOffAllocations[i], where)) {
            state.compOffAllocations[i] = { ...state.compOffAllocations[i], ...data };
            count++;
          }
        }
        return { count };
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `alloc-${state.compOffAllocations.length + 1}`, ...data };
        state.compOffAllocations.push(rec);
        return rec;
      }),
    },
    holiday: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.holidayFindMany = args;
        let rows = state.holidays.filter((h) => matchWhere(h, args?.where));
        if (args?.orderBy?.date) {
          const dir = args.orderBy.date === "desc" ? -1 : 1;
          rows = [...rows].sort((a, b) => (new Date(a.date).getTime() - new Date(b.date).getTime()) * dir);
        }
        const skip = args?.skip || 0;
        const take = args?.take ?? rows.length;
        return rows.slice(skip, skip + take);
      }),
      findFirst: vi.fn(async (args: any) => state.holidays.find((h) => matchWhere(h, args?.where)) || null),
      count: vi.fn(async (args: any) => state.holidays.filter((h) => matchWhere(h, args?.where)).length),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `hol-${state.holidays.length + 1}`, status: "active", branchIds: [], stateCodes: [], ...data };
        state.holidays.push(rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.holidays.findIndex((h) => h.id === where.id);
        if (idx < 0) throw new Error("Holiday not found");
        state.holidays[idx] = { ...state.holidays[idx], ...data };
        return state.holidays[idx];
      }),
    },
    holidayType: {
      findFirst: vi.fn(async (args: any) => state.holidayTypes.find((t) => matchWhere(t, args?.where)) || null),
    },
    branch: {
      findMany: vi.fn(async (args: any) => {
        state.lastCalls.branchFindMany = args;
        const rows = state.branches.filter((b) => matchWhere(b, args?.where));
        const skip = args?.skip || 0;
        const take = args?.take ?? rows.length;
        return rows.slice(skip, skip + take);
      }),
      findFirst: vi.fn(async (args: any) => state.branches.find((b) => matchWhere(b, args?.where)) || null),
    },
    attendancePolicy: {
      findMany: vi.fn(async (args: any) => state.attendancePolicies.filter((p) => matchWhere(p, args?.where))),
      findFirst: vi.fn(async (args: any) => state.attendancePolicies.find((p) => matchWhere(p, args?.where)) || null),
    },
    shiftRoster: {
      findMany: vi.fn(async (args: any) => state.shiftRosters.filter((r) => matchWhere(r, args?.where))),
      findFirst: vi.fn(async (args: any) => state.shiftRosters.find((r) => matchWhere(r, args?.where)) || null),
    },
    attendance: {
      findFirst: vi.fn(async (args: any) => state.attendances.find((a) => matchWhere(a, args?.where)) || null),
      findMany: vi.fn(async (args: any) => state.attendances.filter((a) => matchWhere(a, args?.where))),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const key = where.tenantId_employeeId_date;
        const idx = state.attendances.findIndex(
          (a) =>
            a.tenantId === key.tenantId &&
            a.employeeId === key.employeeId &&
            new Date(a.date).toISOString().slice(0, 10) === new Date(key.date).toISOString().slice(0, 10)
        );
        if (idx >= 0) {
          state.attendances[idx] = { ...state.attendances[idx], ...update };
          return state.attendances[idx];
        }
        const rec = { id: `att-${state.attendances.length + 1}`, ...create };
        state.attendances.push(rec);
        return rec;
      }),
      delete: vi.fn(async ({ where }: any) => {
        const idx = state.attendances.findIndex((a) => a.id === where.id);
        const [removed] = idx >= 0 ? state.attendances.splice(idx, 1) : [null];
        return removed;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.attendances.findIndex((a) => a.id === where.id);
        if (idx >= 0) state.attendances[idx] = { ...state.attendances[idx], ...data };
        return state.attendances[idx];
      }),
    },
    overtimeRequest: {
      findFirst: vi.fn(async (args: any) => state.overtimeRequests.find((o) => matchWhere(o, args?.where)) || null),
      findMany: vi.fn(async (args: any) => state.overtimeRequests.filter((o) => matchWhere(o, args?.where))),
    },
    setting: {
      findFirst: vi.fn(async (args: any) => state.settings.find((s) => matchWhere(s, args?.where)) || null),
      findMany: vi.fn(async (args: any) => state.settings.filter((s) => matchWhere(s, args?.where))),
    },
    payslip: {
      findFirst: vi.fn(async (args: any) => state.payslips.find((p) => matchWhere(p, args?.where)) || null),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.payslips.findIndex((p) => p.id === where.id);
        if (idx >= 0) state.payslips[idx] = { ...state.payslips[idx], ...data };
        return state.payslips[idx];
      }),
    },
    payrollRun: {
      findFirst: vi.fn(async (args: any) => state.payrollRuns.find((r) => matchWhere(r, args?.where)) || null),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.payrollRuns.findIndex((r) => r.id === where.id);
        if (idx >= 0) state.payrollRuns[idx] = { ...state.payrollRuns[idx], ...data };
        return state.payrollRuns[idx];
      }),
    },
    employeeLoan: {
      findFirst: vi.fn(async () => null),
    },
  };

  return { mockState: state, mockDb: db };
});

vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockDb }));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = mockState.authUser;
    next();
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    next();
  },
}));
vi.mock("../services/attendance.service", () => ({
  AttendanceService: {
    assertMonthUnlocked: vi.fn(async () => {
      if (mockState.monthLocked) {
        const err: any = new Error("Attendance period is locked for payroll.");
        err.code = "PERIOD_LOCKED";
        throw err;
      }
    }),
  },
}));
vi.mock("../services/audit.service", () => ({
  AuditService: { logMutation: vi.fn(async () => undefined) },
}));
vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    createEvent: vi.fn(async () => undefined),
    createOutboxEvent: vi.fn(async () => undefined),
  },
}));
vi.mock("../services/notification.service", () => ({
  NotificationService: { createNotification: vi.fn(async () => undefined) },
}));
vi.mock("../services/ecosystem/calendar-sync.service", () => ({
  CalendarSyncService: {
    upsertLinkedCalendarEvent: vi.fn(async () => undefined),
    deleteLinkedCalendarEvent: vi.fn(async () => undefined),
  },
}));
vi.mock("../services/supergroups.service", () => ({
  SupergroupsService: { resolveEffectiveApprover: vi.fn(async () => null) },
}));
vi.mock("../socket", () => ({ broadcastToTenant: vi.fn() }));
vi.mock("../routes/alumni-lms.routes", () => ({
  requireNonAlumniActiveEmployee: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../lib/data-scope", () => ({
  resolveUserSecurityContext: vi.fn(async () => ({ roles: ["hr_admin"], permissions: ["*"] })),
  buildDataScopePrismaFilter: vi.fn(() => ({})),
}));
vi.mock("../lib/allowed-actions", () => ({
  attachAllowedActions: (_entity: any, items: any) => items,
}));

import { LeaveService } from "../services/leave.service";
import { LeaveEncashmentCompOffService } from "../services/leave-encashment-compoff.service";
import {
  validateOptionalHolidayQuota,
  isOptionalOrRestrictedHolidayType,
  isHolidayApplicableToEmployee,
} from "../lib/leave-policy-guards";
import { hrLeaveRouter } from "../routes/hr-leave.routes";
import { leaveRouter } from "../routes/leave.routes";
import { meLeaveRouter } from "../routes/me-leave.routes";
import { organizationRouter } from "../routes/organization.routes";

function resetState() {
  mockState.monthLocked = false;
  mockState.queryRawCalls = [];
  mockState.lastCalls = {};
  mockState.forceUpdateManyZeroFor.clear();
  mockState.employees = [
    {
      id: "emp-1",
      tenantId: "t-1",
      userId: "u-emp-1",
      managerId: "emp-mgr",
      branchId: "br-a",
      departmentId: "dept-1",
      employeeCode: "E001",
      firstName: "Asha",
      lastName: "Rao",
      email: "asha@acme.test",
      status: "active",
      state: "Maharashtra",
      workStateCode: "MH",
      joinedAt: new Date("2024-01-01T00:00:00Z"),
      salaryAssignments: [
        {
          isCurrent: true,
          effectiveFrom: new Date("2025-01-01T00:00:00Z"),
          items: [{ componentId: "c-basic", monthlyAmount: 30000, component: { code: "BASIC", name: "Basic", type: "earning" } }],
        },
      ],
    },
    {
      id: "emp-mgr",
      tenantId: "t-1",
      userId: "u-mgr-1",
      managerId: null,
      branchId: "br-a",
      departmentId: "dept-1",
      employeeCode: "M001",
      firstName: "Vikram",
      lastName: "Lead",
      email: "vikram@acme.test",
      status: "active",
      state: "Maharashtra",
      workStateCode: "MH",
    },
    {
      id: "emp-term",
      tenantId: "t-1",
      userId: "u-term-1",
      managerId: "emp-mgr",
      branchId: "br-a",
      departmentId: "dept-1",
      employeeCode: "E099",
      firstName: "Former",
      lastName: "Staff",
      email: "former@acme.test",
      status: "terminated",
      state: "Maharashtra",
      workStateCode: "MH",
    },
  ];
  mockState.branches = [
    { id: "br-a", tenantId: "t-1", name: "Mumbai HQ", code: "MUM" },
    { id: "br-b", tenantId: "t-1", name: "London Office", code: "LON" },
    { id: "br-other-tenant", tenantId: "t-2", name: "Other Corp Branch", code: "OTH" },
  ];
  mockState.leaveTypes = [
    {
      id: "lt-cl",
      tenantId: "t-1",
      name: "Casual Leave",
      code: "CL",
      daysPerYear: 10,
      isPaid: true,
      halfDayAllowed: true,
      sandwichRule: false,
      status: "active",
    },
    {
      id: "lt-rh",
      tenantId: "t-1",
      name: "Restricted Holiday",
      code: "RH",
      daysPerYear: 2,
      isPaid: true,
      halfDayAllowed: false,
      sandwichRule: false,
      status: "active",
    },
    {
      id: "lt-co",
      tenantId: "t-1",
      name: "Compensatory Off",
      code: "COMP_OFF",
      daysPerYear: 0,
      isPaid: true,
      halfDayAllowed: true,
      sandwichRule: false,
      status: "active",
    },
  ];
  mockState.leavePolicies = [
    {
      id: "lp-def",
      tenantId: "t-1",
      name: "Default Policy",
      code: "LP-DEF",
      leaveTypeId: null,
      branchId: null,
      departmentId: null,
      noticeDays: 0,
      sandwichRule: false,
      maxConsecutiveDays: 30,
      probationAllowed: true,
      requiresApproval: true,
      isDefault: true,
      status: "active",
      effectiveFrom: new Date("2020-01-01T00:00:00Z"),
      effectiveTo: null,
    },
  ];
  mockState.leaveRequests = [];
  mockState.leaveLedgerEntries = [];
  mockState.leaveEncashmentRequests = [];
  mockState.leaveEncashmentConfigs = [];
  mockState.compOffConfigs = [];
  mockState.compOffAllocations = [];
  mockState.holidays = [];
  mockState.holidayTypes = [];
  mockState.attendancePolicies = [];
  mockState.shiftRosters = [];
  mockState.attendances = [];
  mockState.overtimeRequests = [];
  mockState.settings = [];
  mockState.payslips = [];
  mockState.payrollRuns = [];
  mockState.users = [
    { id: "u-hr-1", email: "hr@acme.test", roles: [{ role: "hr_admin" }] },
    { id: "u-mgr-1", email: "vikram@acme.test", roles: [{ role: "manager" }] },
    { id: "u-emp-1", email: "asha@acme.test", roles: [{ role: "employee" }] },
  ];
  mockState.events = [];
  mockState.authUser = { userId: "u-hr-1", tenantId: "t-1", roles: ["hr_admin"], permissions: ["*"] };
}

describe("Phase 4 Cluster C — HR-03 Leave Management & HR-05 Holidays", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetState();
  });

  // =========================================================================
  // P4-HR03-001 (P0): Atomic Submission, Pending Edit & Approval Overlap Locks
  // =========================================================================
  describe("P4-HR03-001: Atomic row lock, overlap & paid balance re-checks", () => {
    it("locks employee row and rejects paid leave submission when balance depletes before tx", async () => {
      mockState.leaveTypes[0].daysPerYear = 2;
      vi.spyOn(LeaveService, "validateDryRun").mockResolvedValueOnce({
        isValid: true,
        valid: true,
        totalDays: 2,
        isPaid: true,
        isCompOff: false,
        leaveTypeName: "Casual Leave",
        requiresApproval: true,
        warnings: [],
        breakdown: [],
      } as any);
      // Already 1 pending day exists in DB, leaving only 1 day available inside tx
      mockState.leaveRequests.push({
        id: "lr-existing",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        status: "pending",
        startDate: new Date("2026-07-01T00:00:00Z"),
        endDate: new Date("2026-07-01T00:00:00Z"),
        days: 1,
      });

      await expect(
        LeaveService.submitApplication(
          "t-1",
          "emp-1",
          {
            leaveTypeId: "lt-cl",
            startDate: "2026-07-10",
            endDate: "2026-07-11",
            reason: "Trip",
          },
          "u-emp-1"
        )
      ).rejects.toMatchObject({ status: 400, code: "INSUFFICIENT_LEAVE_BALANCE" });

      expect(mockState.queryRawCalls.some((q) => q.sql.includes("FOR UPDATE"))).toBe(true);
    });

    it("locks employee row in updatePendingApplication and rejects concurrent overlap inside tx", async () => {
      mockState.leaveRequests.push(
        {
          id: "lr-edit",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-cl",
          status: "pending",
          startDate: new Date("2026-08-03T00:00:00Z"),
          endDate: new Date("2026-08-03T00:00:00Z"),
          days: 1,
          halfDay: false,
          reason: "Initial",
        },
        {
          id: "lr-concurrent",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-cl",
          status: "pending",
          startDate: new Date("2026-08-05T00:00:00Z"),
          endDate: new Date("2026-08-05T00:00:00Z"),
          days: 1,
        }
      );

      vi.spyOn(LeaveService, "validateDryRun").mockResolvedValueOnce({
        isValid: true,
        valid: true,
        totalDays: 1,
        isPaid: true,
        isCompOff: false,
        leaveTypeName: "Casual Leave",
        warnings: [],
        breakdown: [],
      } as any);

      await expect(
        LeaveService.updatePendingApplication(
          "t-1",
          "lr-edit",
          { startDate: "2026-08-05", endDate: "2026-08-05", reason: "Moved date" },
          "u-emp-1",
          { callerEmployeeId: "emp-1", isElevatedHR: false }
        )
      ).rejects.toMatchObject({ status: 409, code: "DUPLICATE_LEAVE_SUBMISSION" });

      expect(mockState.queryRawCalls.some((q) => q.sql.includes("FOR UPDATE"))).toBe(true);
    });

    it("blocks approving a pending leave that overlaps an already-approved leave inside tx", async () => {
      mockState.leaveRequests.push(
        {
          id: "lr-app-1",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-cl",
          status: "approved",
          startDate: new Date("2026-09-07T00:00:00Z"),
          endDate: new Date("2026-09-08T00:00:00Z"),
          days: 2,
          halfDay: false,
        },
        {
          id: "lr-pend-overlap",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-cl",
          status: "pending",
          startDate: new Date("2026-09-08T00:00:00Z"),
          endDate: new Date("2026-09-09T00:00:00Z"),
          days: 2,
          halfDay: false,
        }
      );

      await expect(
        LeaveService.decideApplication("t-1", "lr-pend-overlap", "approve", "u-hr-1", "ok", ["hr_admin"])
      ).rejects.toMatchObject({ status: 409, code: "OVERLAPPING_APPROVED_LEAVE" });
    });
  });

  // =========================================================================
  // P4-HR03-002 (P0): Past Approved Leave Self-Cancellation Guard Everywhere
  // =========================================================================
  describe("P4-HR03-002: PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL enforced across service and routes", () => {
    beforeEach(() => {
      mockState.leaveRequests.push({
        id: "lr-past-app",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        status: "approved",
        startDate: new Date("2025-01-10T00:00:00Z"),
        endDate: new Date("2025-01-11T00:00:00Z"),
        days: 2,
        halfDay: false,
      });
    });

    it("blocks employee self-cancellation directly in LeaveService.cancelApplication", async () => {
      await expect(
        LeaveService.cancelApplication("t-1", "lr-past-app", "u-emp-1", "Changed mind")
      ).rejects.toMatchObject({ status: 400, code: "PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL" });
    });

    it("blocks employee self-cancellation via /api/v1/hr/leave/applications/:id/cancel", async () => {
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"], permissions: [] };
      const app = express();
      app.use(express.json());
      app.use("/api/v1/hr/leave", hrLeaveRouter);

      const res = await request(app)
        .post("/api/v1/hr/leave/applications/lr-past-app/cancel")
        .send({ reason: "Self bypass attempt" });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL");
    });

    it("blocks employee self-cancellation via legacy /api/leave routes (/status and /cancel)", async () => {
      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"], permissions: [] };
      const app = express();
      app.use(express.json());
      app.use("/api/leave", leaveRouter);

      const resStatus = await request(app)
        .patch("/api/leave/requests/lr-past-app/status")
        .send({ status: "cancelled", reason: "Try status bypass" });
      expect(resStatus.status).toBe(400);
      expect(resStatus.body.code).toBe("PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL");

      const resCancel = await request(app)
        .post("/api/leave/requests/lr-past-app/cancel")
        .send({ reason: "Try cancel bypass" });
      expect(resCancel.status).toBe(400);
      expect(resCancel.body.code).toBe("PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL");
    });

    it("allows HR admin to reverse/cancel another employee's past approved leave", async () => {
      mockState.authUser = { userId: "u-hr-1", tenantId: "t-1", roles: ["hr_admin"], permissions: ["*"] };
      const app = express();
      app.use(express.json());
      app.use("/api/v1/hr/leave", hrLeaveRouter);

      const res = await request(app)
        .post("/api/v1/hr/leave/applications/lr-past-app/cancel")
        .send({ reason: "HR correction" });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("cancelled");
    });
  });

  // =========================================================================
  // P4-HR03-003 (P0): Client-Spoofable actualHoursWorked Blocked on Comp-Off
  // =========================================================================
  describe("P4-HR03-003: Comp-Off derives hours strictly from verified server evidence", () => {
    beforeEach(() => {
      mockState.compOffConfigs.push({
        id: "ccfg-1",
        tenantId: "t-1",
        name: "Standard Comp-Off",
        version: 1,
        status: "active",
        enabled: true,
        effectiveFrom: new Date("2020-01-01T00:00:00Z"),
        effectiveTo: null,
        allowEssSubmission: true,
        allowWeeklyOff: true,
        allowPublicHoliday: true,
        allowApprovedOvertime: true,
        allowWorkdayExtraHours: false,
        requireAttendanceRecord: true,
        minQualifyingHours: 4,
        halfDayHoursThreshold: 4,
        fullDayHoursThreshold: 8,
        halfDayAllowed: true,
        maxCreditPerDay: 1,
        maxMonthlyCredits: 4,
        maxYearlyCredits: 24,
        submissionDeadlineDays: 365,
        expiryDays: 90,
        compOffLeaveTypeId: "lt-co",
        compOffLeaveType: mockState.leaveTypes[2],
      });
      // Employee punched in for only 1 hour on a Sunday
      mockState.attendances.push({
        id: "att-sun-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        date: new Date("2026-04-05T00:00:00Z"), // Sunday
        status: "present",
        hours: 1,
      });
    });

    it("rejects spoofed actualHoursWorked=10 in verifyAndPreviewCompOff and on /me/leave/encashment-compoff/comp-offs", async () => {
      await expect(
        LeaveEncashmentCompOffService.verifyAndPreviewCompOff("t-1", {
          employeeId: "emp-1",
          workedOnDate: "2026-04-05",
          workType: "WEEKLY_OFF",
          actualHoursWorked: 10,
          isSelfService: true,
        })
      ).rejects.toMatchObject({ status: 400, code: "MIN_WORK_HOURS_NOT_MET" });

      mockState.authUser = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"], permissions: [] };
      const app = express();
      app.use(express.json());
      app.use("/api/v1/me/leave", meLeaveRouter);

      const res = await request(app)
        .post("/api/v1/me/leave/encashment-compoff/comp-offs")
        .send({
          workedOnDate: "2026-04-05",
          workType: "WEEKLY_OFF",
          actualHoursWorked: 10,
          reason: "Worked Sunday",
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("MIN_WORK_HOURS_NOT_MET");

      const previewRes = await request(app)
        .post("/api/v1/me/leave/encashment-compoff/comp-offs/preview")
        .send({
          workedOnDate: "2026-04-05",
          workType: "WEEKLY_OFF",
          actualHoursWorked: 10,
        });
      expect(previewRes.status).toBe(400);
      expect(previewRes.body.code).toBe("MIN_WORK_HOURS_NOT_MET");

      // HR Admin non-self-service manual override remains supported when explicitly permitted
      const hrOverride = await LeaveEncashmentCompOffService.verifyAndPreviewCompOff("t-1", {
        employeeId: "emp-1",
        workedOnDate: "2026-04-05",
        workType: "WEEKLY_OFF",
        actualHoursWorked: 8,
        isSelfService: false,
        allowManualHoursOverride: true,
      });
      expect(hrOverride.actualHoursWorked).toBe(8);
      expect(hrOverride.convertedDays).toBe(1);
    });
  });

  // =========================================================================
  // P4-HR03-004 (P1): 5-Way Leave <-> Holiday <-> Weekly-Off Sync
  // =========================================================================
  describe("P4-HR03-004: Holiday type/branch/state filtering, dynamic working days & bridged sandwich sync", () => {
    it("excludes optional/restricted holidays from mandatory skips so RH leave on an optional holiday computes 1 deductible day", async () => {
      mockState.holidays.push({
        id: "hol-opt-1",
        tenantId: "t-1",
        name: "Diwali Optional",
        date: new Date("2026-10-19T00:00:00Z"), // Monday
        type: "Optional Holiday",
        year: 2026,
        branchIds: [],
        stateCodes: [],
        status: "active",
      });

      expect(isOptionalOrRestrictedHolidayType("Optional Holiday")).toBe(true);
      expect(isOptionalOrRestrictedHolidayType("restricted")).toBe(true);
      expect(isOptionalOrRestrictedHolidayType("National")).toBe(false);

      const rhPreview = await LeaveService.validateDryRun({
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-rh",
        startDate: "2026-10-19",
        endDate: "2026-10-19",
      });

      expect(rhPreview.isValid).toBe(true);
      expect(rhPreview.totalDays).toBe(1);
    });

    it("filters holidays by branchIds and stateCodes in validateDryRun, Comp-Off verification, and resolveDivisorDays", async () => {
      mockState.holidays.push(
        {
          id: "hol-br-b",
          tenantId: "t-1",
          name: "UK Bank Holiday",
          date: new Date("2026-05-04T00:00:00Z"), // Monday
          type: "National",
          year: 2026,
          branchIds: ["br-b"],
          stateCodes: [],
          status: "active",
        },
        {
          id: "hol-state-tn",
          tenantId: "t-1",
          name: "Pongal",
          date: new Date("2026-05-05T00:00:00Z"), // Tuesday
          type: "Regional",
          year: 2026,
          branchIds: [],
          stateCodes: ["TN"],
          status: "active",
        },
        {
          id: "hol-state-mh",
          tenantId: "t-1",
          name: "Maharashtra Day",
          date: new Date("2026-05-06T00:00:00Z"), // Wednesday
          type: "Regional",
          year: 2026,
          branchIds: [],
          stateCodes: ["MH"],
          status: "active",
        }
      );

      // emp-1 is in br-a + state MH -> Mon & Tue count as working days, Wed (MH) is holiday -> 2 deductible days
      const dryRun = await LeaveService.validateDryRun({
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        startDate: "2026-05-04",
        endDate: "2026-05-06",
      });
      expect(dryRun.totalDays).toBe(2);
      expect(dryRun.holidayCount).toBe(1);

      // Branch A employee cannot claim PUBLIC_HOLIDAY Comp-Off on Branch B's holiday
      mockState.compOffConfigs.push({
        id: "ccfg-ph",
        tenantId: "t-1",
        name: "PH Comp-Off",
        version: 1,
        status: "active",
        enabled: true,
        effectiveFrom: new Date("2020-01-01T00:00:00Z"),
        effectiveTo: null,
        allowEssSubmission: true,
        allowWeeklyOff: true,
        allowPublicHoliday: true,
        requireAttendanceRecord: true,
        minQualifyingHours: 4,
        fullDayHoursThreshold: 8,
        halfDayAllowed: true,
        maxCreditPerDay: 1,
        submissionDeadlineDays: 365,
        expiryDays: 90,
        compOffLeaveType: mockState.leaveTypes[2],
      });
      mockState.attendances.push({
        id: "att-uk-hol",
        tenantId: "t-1",
        employeeId: "emp-1",
        date: new Date("2026-05-04T00:00:00Z"),
        status: "present",
        hours: 8,
      });

      expect(
        isHolidayApplicableToEmployee(mockState.holidays[0], mockState.employees[0])
      ).toBe(false);

      await expect(
        LeaveEncashmentCompOffService.verifyAndPreviewCompOff("t-1", {
          employeeId: "emp-1",
          workedOnDate: "2026-05-04",
          workType: "PUBLIC_HOLIDAY",
        })
      ).rejects.toMatchObject({ status: 400, code: "DATE_NOT_PUBLIC_HOLIDAY" });

      // resolveDivisorDays only subtracts applicable holidays (not Branch B or TN holidays)
      const divRes = await LeaveEncashmentCompOffService.resolveDivisorDays(
        "t-1",
        mockState.employees[0],
        { dailyRateDivisorMode: "WORKING_DAYS", dailyRateDivisor: null },
        new Date("2026-05-15T00:00:00Z"),
        mockDb
      );
      // May 2026 has 21 Mon-Fri weekdays minus 1 MH holiday = 20 working days
      expect(divRes.divisor.toNumber()).toBe(20);
    });

    it("honors 6-day Mon-Sat + 2nd/4th Saturday off policy & ShiftRoster overrides instead of hardcoded Sat/Sun", async () => {
      mockState.attendancePolicies.push({
        id: "ap-6d",
        tenantId: "t-1",
        branchId: "br-a",
        departmentId: null,
        isDefault: true,
        workingDays: "Mon,Tue,Wed,Thu,Fri,Sat",
        saturdayPolicy: "second_fourth_off",
      });

      // May 2026: May 2 is 1st Saturday (WORKING), May 9 is 2nd Saturday (OFF)
      const sat1 = await LeaveService.validateDryRun({
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        startDate: "2026-05-02",
        endDate: "2026-05-02",
      });
      expect(sat1.isValid).toBe(true);
      expect(sat1.totalDays).toBe(1);

      const sat2 = await LeaveService.validateDryRun({
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        startDate: "2026-05-09",
        endDate: "2026-05-09",
      });
      expect(sat2.totalDays).toBe(0);
      expect(sat2.isValid).toBe(false);

      // ShiftRoster explicitly marking a Sunday as assigned working day overrides weekly off
      mockState.shiftRosters.push({
        tenantId: "t-1",
        employeeId: "emp-1",
        rosterDate: new Date("2026-05-03T00:00:00Z"), // Sunday
        status: "assigned",
      });
      const sunRoster = await LeaveService.validateDryRun({
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        startDate: "2026-05-03",
        endDate: "2026-05-03",
      });
      expect(sunRoster.totalDays).toBe(1);
    });

    it("syncs bridged cross-request sandwich days to Attendance on approval and removes them on cancellation", async () => {
      mockState.leaveTypes[0].sandwichRule = true;
      mockState.leavePolicies[0].sandwichRule = true;
      // Existing approved Friday leave: 2026-06-05 (Fri)
      mockState.leaveRequests.push(
        {
          id: "lr-fri",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-cl",
          status: "approved",
          startDate: new Date("2026-06-05T00:00:00Z"),
          endDate: new Date("2026-06-05T00:00:00Z"),
          days: 1,
          halfDay: false,
        },
        {
          id: "lr-mon",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-cl",
          status: "pending",
          startDate: new Date("2026-06-08T00:00:00Z"), // Mon (bridges Sat 6 & Sun 7)
          endDate: new Date("2026-06-08T00:00:00Z"),
          days: 3,
          halfDay: false,
        }
      );

      await LeaveService.decideApplication("t-1", "lr-mon", "approve", "u-hr-1", "Approved", ["hr_admin"]);
      const attDates = mockState.attendances.map((a) => new Date(a.date).toISOString().slice(0, 10)).sort();
      expect(attDates).toEqual(["2026-06-06", "2026-06-07", "2026-06-08"]);

      // Cancelling Monday leave cleans up Monday AND bridged Sat/Sun Attendance rows
      await LeaveService.cancelApplication("t-1", "lr-mon", "u-hr-1", "Cancelled", {
        allowPastApprovedCancellation: true,
        actorRoles: ["hr_admin"],
      });
      expect(mockState.attendances).toHaveLength(0);
    });
  });

  // =========================================================================
  // P4-HR03-005 (P1): Optional/Restricted Holiday Quota Sums Days
  // =========================================================================
  describe("P4-HR03-005: RH quota sums days + requested days instead of counting rows", () => {
    it("rejects a single 5-day RH request when annual quota is 2 days", async () => {
      expect(validateOptionalHolidayQuota(0, 2, 5).ok).toBe(false);
      expect(validateOptionalHolidayQuota(1, 2, 1).ok).toBe(true);
      expect(validateOptionalHolidayQuota(1.5, 2, 1).ok).toBe(false);

      const preview = await LeaveService.validateDryRun({
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-rh",
        startDate: "2026-06-15", // Mon
        endDate: "2026-06-19",   // Fri -> 5 working days
      });
      expect(preview.isValid).toBe(false);
      expect(preview.warnings.some((w) => /optional\/restricted holiday quota/i.test(w))).toBe(true);
    });
  });

  // =========================================================================
  // P4-HR03-006 (P1): Encashment & Comp-Off Races, PayrollRun Totals & Policy Gaps
  // =========================================================================
  describe("P4-HR03-006: Encashment/Comp-Off concurrency guards, PayrollRun reversal & HR_ONLY", () => {
    const hrProfile = {
      userId: "u-hr-1",
      email: "hr@acme.test",
      roles: ["hr_admin"],
      permissions: ["*"],
      employeeId: null,
      employee: null,
      isHrAdmin: true,
      isHrManager: true,
      isPayrollRole: true,
      isReportingManager: false,
      directReportIds: [],
    };
    const mgrProfile = {
      userId: "u-mgr-1",
      email: "vikram@acme.test",
      roles: ["manager"],
      permissions: [],
      employeeId: "emp-mgr",
      employee: mockState.employees[1],
      isHrAdmin: false,
      isHrManager: false,
      isPayrollRole: false,
      isReportingManager: true,
      directReportIds: ["emp-1"],
    };

    it("blocks reporting managers under HR_ONLY approvalMode and rejects approvedDays > request.days", async () => {
      mockState.leaveEncashmentConfigs.push({
        id: "ecfg-hr-only",
        tenantId: "t-1",
        approvalMode: "HR_ONLY",
        enabled: true,
        status: "active",
      });
      mockState.leaveEncashmentRequests.push({
        id: "enc-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        type: "ENCASHMENT",
        status: "PENDING",
        days: 3,
        encashmentConfigId: "ecfg-hr-only",
      });

      await expect(
        LeaveEncashmentCompOffService.decideEncashmentRequest("t-1", "enc-1", mgrProfile as any, {
          action: "approve",
          comments: "Mgr approve",
        })
      ).rejects.toMatchObject({ status: 403, code: "HR_ONLY_APPROVAL_REQUIRED" });

      await expect(
        LeaveEncashmentCompOffService.decideEncashmentRequest("t-1", "enc-1", mgrProfile as any, {
          action: "reject",
          comments: "Mgr reject",
        })
      ).rejects.toMatchObject({ status: 403, code: "HR_ONLY_APPROVAL_REQUIRED" });

      await expect(
        LeaveEncashmentCompOffService.decideEncashmentRequest("t-1", "enc-1", hrProfile as any, {
          action: "approve",
          approvedDays: 5,
          comments: "Inflated",
        })
      ).rejects.toMatchObject({ status: 400, code: "APPROVED_DAYS_EXCEEDS_REQUESTED" });
    });

    it("returns 409 on concurrent state transitions for cancelEncashment, cancelCompOff, request_clarification & reverseTransaction", async () => {
      mockState.leaveEncashmentRequests.push(
        {
          id: "enc-race",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-cl",
          type: "ENCASHMENT",
          status: "PENDING",
          days: 2,
          createdAt: new Date("2026-04-01T00:00:00Z"),
        },
        {
          id: "cof-race",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-co",
          type: "COMP_OFF",
          status: "PENDING",
          days: 1,
          createdAt: new Date("2026-04-01T00:00:00Z"),
        },
        {
          id: "cof-rev-race",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-co",
          type: "COMP_OFF",
          status: "CREDITED",
          days: 1,
          remainingDays: 1,
          createdAt: new Date("2026-04-01T00:00:00Z"),
        }
      );

      mockState.forceUpdateManyZeroFor.add("leaveEncashmentRequest");

      await expect(
        LeaveEncashmentCompOffService.cancelEncashmentRequest("t-1", "enc-race", hrProfile as any, "Cancel")
      ).rejects.toMatchObject({ status: 409, code: "CONCURRENT_STATE_TRANSITION" });

      await expect(
        LeaveEncashmentCompOffService.cancelCompOffRequest("t-1", "cof-race", hrProfile as any, "Cancel")
      ).rejects.toMatchObject({ status: 409, code: "CONCURRENT_STATE_TRANSITION" });

      await expect(
        LeaveEncashmentCompOffService.decideEncashmentRequest("t-1", "enc-race", hrProfile as any, {
          action: "request_clarification",
          comments: "Need proof",
        })
      ).rejects.toMatchObject({ status: 409, code: "CONCURRENT_STATE_TRANSITION" });

      await expect(
        LeaveEncashmentCompOffService.reverseTransaction("t-1", "cof-rev-race", hrProfile as any, {
          reason: "Duplicate credit",
        })
      ).rejects.toMatchObject({ status: 409, code: "ALREADY_REVERSED" });

      // Ensure zero duplicate DEBIT ledger entries were created on failed concurrent Comp-Off reversal
      expect(mockState.leaveLedgerEntries).toHaveLength(0);
    });

    it("decrements PayrollRun totalAmount/totalNet when reversing a PAYROLL_PROCESSING encashment on a draft payslip", async () => {
      mockState.payrollRuns.push({
        id: "run-draft-1",
        tenantId: "t-1",
        isPublished: false,
        totalAmount: 55000,
        totalNet: 50000,
      });
      mockState.payslips.push({
        id: "slip-draft-1",
        tenantId: "t-1",
        payrollRunId: "run-draft-1",
        employeeId: "emp-1",
        isPublished: false,
        grossSalary: 35000,
        netSalary: 32000,
        breakdown: { leaveEncashmentAmount: 5000, encashmentRequestIds: ["enc-pp-1"] },
      });
      mockState.leaveEncashmentRequests.push({
        id: "enc-pp-1",
        tenantId: "t-1",
        requestCode: "ENC-202604-PP01",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        type: "ENCASHMENT",
        status: "PAYROLL_PROCESSING",
        payrollStatus: "PAYROLL_PROCESSING",
        payrollRunId: "run-draft-1",
        payslipId: "slip-draft-1",
        days: 2,
        approvedDays: 2,
        netPayableAmount: 5000,
        effectiveDate: new Date("2026-04-15T00:00:00Z"),
        createdAt: new Date("2026-04-15T00:00:00Z"),
      });
      mockState.leaveLedgerEntries.push({
        id: "led-enc-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        entryType: "ENCASHMENT",
        days: 2,
        referenceId: "enc-pp-1",
        effectiveAt: new Date("2026-04-15T00:00:00Z"),
      });

      await LeaveEncashmentCompOffService.reverseTransaction("t-1", "enc-pp-1", hrProfile as any, {
        reason: "Employee cancelled encashment before payroll close",
      });

      expect(mockState.payslips[0].grossSalary).toBe(30000);
      expect(mockState.payslips[0].netSalary).toBe(27000);
      expect(mockState.payrollRuns[0].totalAmount).toBe(50000);
      expect(mockState.payrollRuns[0].totalNet).toBe(45000);
    });

    it("reserves CLARIFICATION_REQUESTED encashments in LeaveService.getEmployeeBalance & annual cap", async () => {
      mockState.leaveEncashmentRequests.push({
        id: "enc-clar-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        type: "ENCASHMENT",
        status: "CLARIFICATION_REQUESTED",
        days: 4,
        effectiveDate: new Date("2026-04-10T00:00:00Z"),
        createdAt: new Date("2026-04-10T00:00:00Z"),
      });

      const avail = await LeaveService.getEmployeeBalance("t-1", "emp-1", "lt-cl", 2026);
      expect(avail).toBe(6); // 10 daysPerYear - 4 CLARIFICATION_REQUESTED
    });
  });

  // =========================================================================
  // P4-HR03-007 (P1): reverseApplication Reopen Guards & Ledger Pagination
  // =========================================================================
  describe("P4-HR03-007: Reopening rejected leave enforces lock/overlap/balance & GET detail omits ledger skip", () => {
    it("blocks reopening a rejected leave when month is locked, overlapping leave exists, or balance is insufficient", async () => {
      mockState.leaveRequests.push({
        id: "lr-rej-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        status: "rejected",
        startDate: new Date("2026-08-10T00:00:00Z"),
        endDate: new Date("2026-08-12T00:00:00Z"),
        days: 3,
      });

      mockState.monthLocked = true;
      await expect(
        LeaveService.reverseApplication("t-1", "lr-rej-1", "u-hr-1", "Reopen", ["hr_admin"])
      ).rejects.toMatchObject({ code: "PERIOD_LOCKED" });
      mockState.monthLocked = false;

      // Add overlapping approved leave in the interim
      mockState.leaveRequests.push({
        id: "lr-interim",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        status: "approved",
        startDate: new Date("2026-08-11T00:00:00Z"),
        endDate: new Date("2026-08-11T00:00:00Z"),
        days: 1,
      });

      await expect(
        LeaveService.reverseApplication("t-1", "lr-rej-1", "u-hr-1", "Reopen", ["hr_admin"])
      ).rejects.toMatchObject({ status: 409, code: "OVERLAPPING_LEAVE_EXISTS" });
    });

    it("GET /api/v1/hr/leave/applications/:id?page=3&limit=10 does not apply skip to ledgerTransactions", async () => {
      mockState.leaveRequests.push({
        id: "lr-det-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        status: "approved",
        startDate: new Date("2026-04-10T00:00:00Z"),
        endDate: new Date("2026-04-10T00:00:00Z"),
        days: 1,
      });
      mockState.leaveLedgerEntries.push({
        id: "led-det-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        referenceId: "lr-det-1",
        entryType: "DEBIT",
        days: 1,
        balance: 9,
      });

      const app = express();
      app.use(express.json());
      app.use("/api/v1/hr/leave", hrLeaveRouter);

      const res = await request(app).get("/api/v1/hr/leave/applications/lr-det-1?page=3&limit=10");
      expect(res.status).toBe(200);
      expect(res.body.ledgerTransactions).toHaveLength(1);
      expect(mockState.lastCalls.leaveLedgerFindMany?.skip).toBeUndefined();
    });
  });

  // =========================================================================
  // P4-HR03-008 (P2): Terminated Employee Block & Legacy Remarks Forwarding
  // =========================================================================
  describe("P4-HR03-008: Terminated/inactive block & legacy leave.routes remarks forwarding", () => {
    it("blocks terminated employee in validateDryRun and POST /api/leave/requests", async () => {
      const preview = await LeaveService.validateDryRun({
        tenantId: "t-1",
        employeeId: "emp-term",
        leaveTypeId: "lt-cl",
        startDate: "2026-05-11",
        endDate: "2026-05-11",
      });
      expect(preview.isValid).toBe(false);
      expect(preview.warnings.some((w) => /terminated or inactive/i.test(w))).toBe(true);

      mockState.authUser = { userId: "u-term-1", tenantId: "t-1", roles: ["employee"], permissions: [] };
      const app = express();
      app.use(express.json());
      app.use("/api/leave", leaveRouter);

      const res = await request(app)
        .post("/api/leave/requests")
        .send({ leaveTypeId: "lt-cl", startDate: "2026-05-11", endDate: "2026-05-11", reason: "Leave" });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("INACTIVE_EMPLOYEE_FORBIDDEN");
    });

    it("forwards remarks and comment fields in legacy leave.routes reject/approve", async () => {
      mockState.leaveRequests.push({
        id: "lr-rem-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-cl",
        status: "pending",
        startDate: new Date("2026-06-10T00:00:00Z"),
        endDate: new Date("2026-06-10T00:00:00Z"),
        days: 1,
      });

      const app = express();
      app.use(express.json());
      app.use("/api/leave", leaveRouter);

      const res = await request(app)
        .post("/api/leave/requests/lr-rem-1/reject")
        .send({ remarks: "Project release freeze" });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("rejected");
      expect(res.body.rejectionReason).toBe("Project release freeze");
    });
  });

  // =========================================================================
  // P4-HR05-001, P4-HR05-002, P4-HR05-003: Holiday Pagination, CRUD & Date Range
  // =========================================================================
  describe("HR-05: Holiday pagination branch hydration, branch-scoped UTC duplicate checks & server date filters", () => {
    it("P4-HR05-001 & P4-HR05-003: GET /holidays Page 2+ retains branch names and filters by fromDate/toDate", async () => {
      mockState.holidays.push(
        {
          id: "hol-1",
          tenantId: "t-1",
          name: "New Year",
          date: new Date("2026-01-01T00:00:00Z"),
          type: "National",
          year: 2026,
          branchIds: ["br-a"],
          status: "active",
        },
        {
          id: "hol-2",
          tenantId: "t-1",
          name: "Spring Holiday",
          date: new Date("2026-04-10T00:00:00Z"),
          type: "Regional",
          year: 2026,
          branchIds: ["br-a"],
          status: "active",
        },
        {
          id: "hol-3",
          tenantId: "t-1",
          name: "London Summer Bank Holiday",
          date: new Date("2026-08-31T00:00:00Z"),
          type: "Regional",
          year: 2026,
          branchIds: ["br-b"],
          status: "active",
        }
      );

      const app = express();
      app.use(express.json());
      app.use("/api/hr/organization", organizationRouter);

      const page2 = await request(app).get("/api/hr/organization/holidays?year=2026&page=2&limit=2");
      expect(page2.status).toBe(200);
      expect(page2.body.data).toHaveLength(1);
      expect(page2.body.data[0].branchNames).toEqual(["London Office"]);
      expect(page2.body.data[0].branchName).toBe("London Office");
      expect(mockState.lastCalls.branchFindMany?.skip).toBeUndefined();

      // Server-side fromDate/toDate filter finds Page 2 holiday directly on Page 1 with accurate total
      const ranged = await request(app).get(
        "/api/hr/organization/holidays?year=2026&fromDate=2026-08-01&toDate=2026-09-01&page=1&limit=2"
      );
      expect(ranged.status).toBe(200);
      expect(ranged.body.total).toBe(1);
      expect(ranged.body.data[0].name).toBe("London Summer Bank Holiday");
    });

    it("P4-HR05-002: allows separate branches on same date, blocks overlapping branch/company conflicts on POST & PUT, validates branchIds/type & UTC year", async () => {
      const app = express();
      app.use(express.json());
      app.use("/api/hr/organization", organizationRouter);

      // 1. Create Branch A holiday on 2026-01-01 (UTC year must be 2026 even on negative-UTC server)
      const resA = await request(app)
        .post("/api/hr/organization/holidays")
        .send({ name: "Mumbai New Year", date: "2026-01-01", type: "Regional", branchIds: ["br-a"] });
      expect(resA.status).toBe(201);
      expect(resA.body.year).toBe(2026);

      // 2. Separate Branch B holiday on SAME date 2026-01-01 is ALLOWED
      const resB = await request(app)
        .post("/api/hr/organization/holidays")
        .send({ name: "London New Year", date: "2026-01-01", type: "Regional", branchIds: ["br-b"] });
      expect(resB.status).toBe(201);

      // 3. Company-wide holiday on SAME date conflicts with existing branch holiday -> 409
      const resConflictAll = await request(app)
        .post("/api/hr/organization/holidays")
        .send({ name: "Global New Year", date: "2026-01-01", type: "National", branchIds: [] });
      expect(resConflictAll.status).toBe(409);
      expect(resConflictAll.body.code).toBe("DUPLICATE_HOLIDAY_DATE");

      // 4. Cross-tenant branchId rejected -> 400 INVALID_BRANCH_IDS
      const resCrossTenant = await request(app)
        .post("/api/hr/organization/holidays")
        .send({ name: "Bad Branch", date: "2026-02-01", type: "National", branchIds: ["br-other-tenant"] });
      expect(resCrossTenant.status).toBe(400);
      expect(resCrossTenant.body.code).toBe("INVALID_BRANCH_IDS");

      // 5. Invalid holiday type rejected -> 400 INVALID_HOLIDAY_TYPE
      const resBadType = await request(app)
        .post("/api/hr/organization/holidays")
        .send({ name: "Weird Day", date: "2026-02-02", type: "MadeUpBogusType", branchIds: [] });
      expect(resBadType.status).toBe(400);
      expect(resBadType.body.code).toBe("INVALID_HOLIDAY_TYPE");

      // 6. PUT /holidays/:id moving Branch B holiday onto Branch A's date & branch -> 409
      const holBId = resB.body.id;
      const resPutConflict = await request(app)
        .put(`/api/hr/organization/holidays/${holBId}`)
        .send({ date: "2026-01-01", branchIds: ["br-a"] });
      expect(resPutConflict.status).toBe(409);
      expect(resPutConflict.body.code).toBe("DUPLICATE_HOLIDAY_DATE");

      // 7. PUT /holidays/:id updating self date to 2027-01-01 with stale year=2026 recomputes year=2027!
      const resPutOk = await request(app)
        .put(`/api/hr/organization/holidays/${holBId}`)
        .send({ name: "London New Year 2027", date: "2027-01-01", year: 2026, branchIds: ["br-b"] });
      expect(resPutOk.status).toBe(200);
      expect(resPutOk.body.year).toBe(2027);
    });
  });
});
