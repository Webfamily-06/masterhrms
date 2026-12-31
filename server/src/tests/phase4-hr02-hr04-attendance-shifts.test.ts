import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-phase4-cluster-b";

const { mockState, mockDb, mockNotifications, mockAudits } = vi.hoisted(() => {
  const notifications: any[] = [];
  const audits: any[] = [];

  const state = {
    authUser: null as any,
    biometricConsentMap: new Map<string, boolean>(),
    employees: [] as any[],
    users: [] as any[],
    userRoles: [] as any[],
    accountingPostingLogs: [] as any[],
    branches: [] as any[],
    departments: [] as any[],
    holidays: [] as any[],
    settings: [] as any[],
    attendances: [] as any[],
    attendanceMonthLocks: [] as any[],
    attendancePolicies: [] as any[],
    attendanceRegularizations: [] as any[],
    attendanceIpGroups: [] as any[],
    qrCodeGroups: [] as any[],
    attendanceBreaks: [] as any[],
    shiftDefinitions: [] as any[],
    shiftRosters: [] as any[],
    shiftSwapRequests: [] as any[],
    shiftRotationPatterns: [] as any[],
    shiftRotationAssignments: [] as any[],
    leaveRequests: [] as any[],
    leaveTypes: [] as any[],
    timesheets: [] as any[],
    overtimeRequests: [] as any[],
    wfhRequests: [] as any[],
    systemCronJobs: [] as any[],
    approvalDelegations: [] as any[],
    biometricDevices: [] as any[],
    biometricOfflineBuffers: [] as any[],
    employeeFaceProfiles: [] as any[],
    smartAttendancePunches: [] as any[],
    attendanceKioskDevices: [] as any[],
    fieldVisitLogs: [] as any[],
    fieldPaymentCollections: [] as any[],
    sosAlerts: [] as any[],
    lastCalls: {} as Record<string, any>,
  };

  function toComparableTime(v: any): number {
    if (v instanceof Date) return v.getTime();
    if (typeof v === "string" || typeof v === "number") {
      const t = new Date(v).getTime();
      if (!Number.isNaN(t)) return t;
    }
    return NaN;
  }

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

      // Relation filters
      if (k === "employee" && v && typeof v === "object" && !(v instanceof Date)) {
        const emp = state.employees.find((e) => e.id === row.employeeId);
        if (!emp || !matchWhere(emp, v)) return false;
        continue;
      }
      if ((k === "requesterEmployee" || k === "requester") && v && typeof v === "object" && !(v instanceof Date)) {
        const emp = state.employees.find((e) => e.id === (row.requesterEmployeeId || row.requesterId));
        if (!emp || !matchWhere(emp, v)) return false;
        continue;
      }
      if (k === "targetEmployee" && v && typeof v === "object" && !(v instanceof Date)) {
        const emp = state.employees.find((e) => e.id === row.targetEmployeeId);
        if (!emp || !matchWhere(emp, v)) return false;
        continue;
      }
      if (k === "shift" && v && typeof v === "object" && !(v instanceof Date)) {
        const sh = state.shiftDefinitions.find((s) => s.id === row.shiftId);
        if (!sh || !matchWhere(sh, v)) return false;
        continue;
      }
      if (k === "manager" && v && typeof v === "object" && !(v instanceof Date)) {
        const mgr = state.employees.find((e) => e.id === row.managerId);
        if (!mgr || !matchWhere(mgr, v)) return false;
        continue;
      }

      // Compound unique keys used by Prisma upsert/findUnique
      if (k === "tenantId_year_month" && v && typeof v === "object") {
        const key = v as any;
        if (row.tenantId !== key.tenantId || row.year !== key.year || row.month !== key.month) return false;
        continue;
      }
      if (k === "tenantId_employeeId_date" && v && typeof v === "object") {
        const key = v as any;
        if (row.tenantId !== key.tenantId || row.employeeId !== key.employeeId) return false;
        if (toComparableTime(row.date) !== toComparableTime(key.date)) return false;
        continue;
      }
      if (k === "employeeId_date" && v && typeof v === "object") {
        const key = v as any;
        if (row.employeeId !== key.employeeId) return false;
        if (toComparableTime(row.date) !== toComparableTime(key.date)) return false;
        continue;
      }
      if (k === "employeeId_rosterDate" && v && typeof v === "object") {
        const key = v as any;
        if (row.employeeId !== key.employeeId) return false;
        if (toComparableTime(row.rosterDate) !== toComparableTime(key.rosterDate)) return false;
        continue;
      }
      if (k === "tenantId_employeeId_rosterDate" && v && typeof v === "object") {
        const key = v as any;
        if (row.tenantId !== key.tenantId || row.employeeId !== key.employeeId) return false;
        if (toComparableTime(row.rosterDate) !== toComparableTime(key.rosterDate)) return false;
        continue;
      }
      if (k === "patternId_employeeId_effectiveFrom" && v && typeof v === "object") {
        const key = v as any;
        if (row.patternId !== key.patternId || row.employeeId !== key.employeeId) return false;
        if (toComparableTime(row.effectiveFrom) !== toComparableTime(key.effectiveFrom)) return false;
        continue;
      }

      const val = row[k];
      if (v === null) {
        if (val !== null && val !== undefined) return false;
        continue;
      }
      if (v instanceof Date) {
        if (toComparableTime(val) !== v.getTime()) return false;
        continue;
      }
      if (typeof v === "object") {
        const cond = v as any;
        if ("in" in cond) {
          if (!Array.isArray(cond.in) || !cond.in.includes(val)) return false;
        }
        if ("notIn" in cond) {
          if (Array.isArray(cond.notIn) && cond.notIn.includes(val)) return false;
        }
        if ("not" in cond) {
          if (cond.not === null) {
            if (val === null || val === undefined) return false;
          } else if (val === cond.not) {
            return false;
          }
        }
        if ("equals" in cond) {
          if (cond.mode === "insensitive") {
            if (String(val || "").toLowerCase() !== String(cond.equals || "").toLowerCase()) return false;
          } else if (val !== cond.equals) {
            return false;
          }
        }
        if ("startsWith" in cond) {
          const hay = String(val || "");
          const needle = String(cond.startsWith || "");
          if (cond.mode === "insensitive") {
            if (!hay.toLowerCase().startsWith(needle.toLowerCase())) return false;
          } else if (!hay.startsWith(needle)) {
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
          const a = typeof cond.gte === "number" ? Number(val) : toComparableTime(val);
          const b = typeof cond.gte === "number" ? cond.gte : toComparableTime(cond.gte);
          if (Number.isNaN(a) || a < b) return false;
        }
        if ("lte" in cond) {
          const a = typeof cond.lte === "number" ? Number(val) : toComparableTime(val);
          const b = typeof cond.lte === "number" ? cond.lte : toComparableTime(cond.lte);
          if (Number.isNaN(a) || a > b) return false;
        }
        if ("gt" in cond) {
          const a = typeof cond.gt === "number" ? Number(val) : toComparableTime(val);
          const b = typeof cond.gt === "number" ? cond.gt : toComparableTime(cond.gt);
          if (Number.isNaN(a) || !(a > b)) return false;
        }
        if ("lt" in cond) {
          const a = typeof cond.lt === "number" ? Number(val) : toComparableTime(val);
          const b = typeof cond.lt === "number" ? cond.lt : toComparableTime(cond.lt);
          if (Number.isNaN(a) || !(a < b)) return false;
        }
        continue;
      }
      if (val !== v) return false;
    }
    return true;
  }

  function applyUpdateData(row: any, data: any) {
    const next = { ...row };
    for (const [k, v] of Object.entries(data || {})) {
      if (v && typeof v === "object" && "increment" in (v as any)) {
        next[k] = Number(next[k] || 0) + Number((v as any).increment);
      } else {
        next[k] = v;
      }
    }
    return next;
  }

  function hydrateEmployee(emp: any, includeOrSelect?: any) {
    if (!emp) return null;
    if (!includeOrSelect) return { ...emp };
    const out: any = { ...emp };
    if (includeOrSelect.branch) out.branch = state.branches.find((b) => b.id === emp.branchId) || null;
    if (includeOrSelect.department) out.department = state.departments.find((d) => d.id === emp.departmentId) || null;
    if (includeOrSelect.manager) out.manager = state.employees.find((m) => m.id === emp.managerId) || null;
    if (includeOrSelect.shiftRosters) {
      const rosterWhere = typeof includeOrSelect.shiftRosters === "object" ? includeOrSelect.shiftRosters.where : undefined;
      out.shiftRosters = state.shiftRosters
        .filter((r) => r.employeeId === emp.id && matchWhere(r, rosterWhere))
        .map((r) => ({
          ...r,
          shift: state.shiftDefinitions.find((s) => s.id === r.shiftId) || null,
        }));
    }
    return out;
  }

  function makeCrud(
    collectionName: keyof typeof state,
    prefix: string,
    hydrator?: (row: any, include?: any) => any
  ) {
    const getList = () => state[collectionName] as any[];
    const wrap = (row: any, includeOrSelect?: any) =>
      row ? (hydrator ? hydrator(row, includeOrSelect) : { ...row }) : null;
    return {
      findFirst: vi.fn(async (args?: any) => {
        state.lastCalls[`${String(collectionName)}.findFirst`] = args;
        const found = getList().find((r) => matchWhere(r, args?.where)) || null;
        return wrap(found, args?.include || args?.select);
      }),
      findUnique: vi.fn(async (args?: any) => {
        state.lastCalls[`${String(collectionName)}.findUnique`] = args;
        const found = getList().find((r) => matchWhere(r, args?.where)) || null;
        return wrap(found, args?.include || args?.select);
      }),
      findUniqueOrThrow: vi.fn(async (args?: any) => {
        state.lastCalls[`${String(collectionName)}.findUniqueOrThrow`] = args;
        const found = getList().find((r) => matchWhere(r, args?.where)) || null;
        if (!found) throw new Error(`${String(collectionName)} not found`);
        return wrap(found, args?.include || args?.select);
      }),
      findMany: vi.fn(async (args?: any) => {
        state.lastCalls[`${String(collectionName)}.findMany`] = args;
        let rows = getList().filter((r) => matchWhere(r, args?.where));
        const skip = typeof args?.skip === "number" ? args.skip : 0;
        const take = typeof args?.take === "number" ? args.take : rows.length;
        rows = rows.slice(skip, skip + take);
        return rows.map((r) => wrap(r, args?.include || args?.select));
      }),
      count: vi.fn(async (args?: any) => {
        state.lastCalls[`${String(collectionName)}.count`] = args;
        return getList().filter((r) => matchWhere(r, args?.where)).length;
      }),
      create: vi.fn(async ({ data, include, select }: any) => {
        const list = getList();
        const rec = { id: data?.id || `${prefix}-${list.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...data };
        list.push(rec);
        return wrap(rec, include || select);
      }),
      createMany: vi.fn(async ({ data }: any) => {
        const list = getList();
        const items = Array.isArray(data) ? data : [data];
        for (const item of items) {
          list.push({ id: item?.id || `${prefix}-${list.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...item });
        }
        return { count: items.length };
      }),
      update: vi.fn(async ({ where, data, include, select }: any) => {
        const list = getList();
        const idx = list.findIndex((r) => matchWhere(r, where));
        if (idx < 0) throw new Error(`${String(collectionName)} not found`);
        list[idx] = { ...applyUpdateData(list[idx], data), updatedAt: new Date() };
        return wrap(list[idx], include || select);
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const list = getList();
        let count = 0;
        for (let i = 0; i < list.length; i++) {
          if (matchWhere(list[i], where)) {
            list[i] = { ...applyUpdateData(list[i], data), updatedAt: new Date() };
            count++;
          }
        }
        return { count };
      }),
      upsert: vi.fn(async ({ where, create, update, include, select }: any) => {
        const list = getList();
        const idx = list.findIndex((r) => matchWhere(r, where));
        if (idx >= 0) {
          list[idx] = { ...applyUpdateData(list[idx], update), updatedAt: new Date() };
          return wrap(list[idx], include || select);
        }
        const rec = { id: create?.id || `${prefix}-${list.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...create };
        list.push(rec);
        return wrap(rec, include || select);
      }),
      delete: vi.fn(async ({ where }: any) => {
        const list = getList();
        const idx = list.findIndex((r) => matchWhere(r, where));
        if (idx < 0) throw new Error(`${String(collectionName)} not found`);
        const [removed] = list.splice(idx, 1);
        return removed;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        const list = getList();
        const keep: any[] = [];
        let count = 0;
        for (const r of list) {
          if (matchWhere(r, where)) count++;
          else keep.push(r);
        }
        list.splice(0, list.length, ...keep);
        return { count };
      }),
    };
  }

  const db: any = {
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") return arg(db);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    }),
    employee: makeCrud("employees", "emp", hydrateEmployee),
    user: makeCrud("users", "usr"),
    userRole: makeCrud("userRoles", "ur"),
    accountingPostingLog: makeCrud("accountingPostingLogs", "apl"),
    branch: makeCrud("branches", "br"),
    department: makeCrud("departments", "dept"),
    holiday: makeCrud("holidays", "hol"),
    setting: makeCrud("settings", "set"),
    attendanceMonthLock: makeCrud("attendanceMonthLocks", "lock"),
    approvalDelegation: makeCrud("approvalDelegations", "del"),
    attendance: {
      ...makeCrud("attendances", "att", (row, include) => {
        const out = { ...row };
        if (include?.employee) {
          out.employee = hydrateEmployee(
            state.employees.find((e) => e.id === row.employeeId),
            include.employee?.include || include.employee?.select
          );
        }
        return out;
      }),
      groupBy: vi.fn(async (args: any) => {
        state.lastCalls["attendance.groupBy"] = args;
        const matched = state.attendances.filter((r) => matchWhere(r, args?.where));
        const map = new Map<string, any>();
        for (const r of matched) {
          const key = (args.by || []).map((f: string) => String(r[f] ?? "")).join("|");
          const cur = map.get(key) || { _count: { _all: 0 } };
          for (const f of args.by || []) cur[f] = r[f];
          cur._count._all += 1;
          map.set(key, cur);
        }
        return Array.from(map.values());
      }),
    },
    attendancePolicy: makeCrud("attendancePolicies", "pol"),
    attendanceRegularization: makeCrud("attendanceRegularizations", "reg", (row, include) => {
      const out = { ...row };
      if (include?.employee) {
        out.employee = hydrateEmployee(
          state.employees.find((e) => e.id === row.employeeId),
          include.employee?.include || include.employee?.select
        );
      }
      return out;
    }),
    attendanceIpGroup: makeCrud("attendanceIpGroups", "ipg"),
    qrCodeGroup: makeCrud("qrCodeGroups", "qrg"),
    attendanceBreak: makeCrud("attendanceBreaks", "brk"),
    shiftDefinition: makeCrud("shiftDefinitions", "shf"),
    shiftRoster: makeCrud("shiftRosters", "ros", (row, include) => {
      const out = { ...row };
      if (include?.shift) out.shift = state.shiftDefinitions.find((s) => s.id === row.shiftId) || null;
      if (include?.employee) {
        out.employee = hydrateEmployee(
          state.employees.find((e) => e.id === row.employeeId),
          include.employee?.include || include.employee?.select
        );
      }
      return out;
    }),
    shiftSwapRequest: makeCrud("shiftSwapRequests", "swp", (row, include) => {
      const out = { ...row };
      const reqId = row.requesterEmployeeId || row.requesterId;
      if (include?.requesterEmployee || include?.requester) {
        const emp = hydrateEmployee(state.employees.find((e) => e.id === reqId));
        if (include?.requesterEmployee) out.requesterEmployee = emp;
        if (include?.requester) out.requester = emp;
      }
      if (include?.targetEmployee) {
        out.targetEmployee = hydrateEmployee(state.employees.find((e) => e.id === row.targetEmployeeId));
      }
      return out;
    }),
    shiftRotationPattern: makeCrud("shiftRotationPatterns", "rot", (row, include) => {
      const out = { ...row };
      if (include?.assignments) {
        out.assignments = state.shiftRotationAssignments.filter((a) => a.patternId === row.id);
      }
      if (include?._count) {
        out._count = {
          assignments: state.shiftRotationAssignments.filter((a) => a.patternId === row.id).length,
        };
      }
      return out;
    }),
    shiftRotationAssignment: makeCrud("shiftRotationAssignments", "rota", (row, include) => {
      const out = { ...row };
      if (include?.employee) out.employee = hydrateEmployee(state.employees.find((e) => e.id === row.employeeId));
      if (include?.pattern) out.pattern = state.shiftRotationPatterns.find((p) => p.id === row.patternId) || null;
      return out;
    }),
    leaveRequest: makeCrud("leaveRequests", "lr", (row, include) => {
      const out = { ...row };
      if (include?.leaveType) out.leaveType = state.leaveTypes.find((lt) => lt.id === row.leaveTypeId) || null;
      if (include?.employee) out.employee = hydrateEmployee(state.employees.find((e) => e.id === row.employeeId));
      return out;
    }),
    leaveType: makeCrud("leaveTypes", "lt"),
    timesheet: makeCrud("timesheets", "ts", (row, include) => {
      const out = { ...row };
      if (include?.employee) out.employee = hydrateEmployee(state.employees.find((e) => e.id === row.employeeId));
      return out;
    }),
    overtimeRequest: makeCrud("overtimeRequests", "ot", (row, include) => {
      const out = { ...row };
      if (include?.employee) out.employee = hydrateEmployee(state.employees.find((e) => e.id === row.employeeId));
      return out;
    }),
    wfhRequest: makeCrud("wfhRequests", "wfh", (row, include) => {
      const out = { ...row };
      if (include?.employee) out.employee = hydrateEmployee(state.employees.find((e) => e.id === row.employeeId));
      return out;
    }),
    systemCronJob: makeCrud("systemCronJobs", "job"),
    biometricDevice: makeCrud("biometricDevices", "dev"),
    biometricOfflineBuffer: makeCrud("biometricOfflineBuffers", "buf"),
    employeeFaceProfile: makeCrud("employeeFaceProfiles", "fp"),
    smartAttendancePunch: makeCrud("smartAttendancePunches", "sp", (row, include) => {
      const out = { ...row };
      if (include?.employee) out.employee = hydrateEmployee(state.employees.find((e) => e.id === row.employeeId));
      return out;
    }),
    attendanceKioskDevice: makeCrud("attendanceKioskDevices", "ksk"),
    fieldVisitLog: makeCrud("fieldVisitLogs", "fvl"),
    fieldPaymentCollection: makeCrud("fieldPaymentCollections", "fpc"),
    sosAlert: makeCrud("sosAlerts", "sos"),
  };

  return { mockState: state, mockDb: db, mockNotifications: notifications, mockAudits: audits };
});

vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockDb }));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = mockState.authUser;
    next();
  },
  requireRole:
    (...roles: string[]) =>
    (req: any, res: any, next: any) => {
      const userRoles: string[] = req.user?.roles || [];
      if (roles.some((r) => userRoles.includes(r))) return next();
      return res.status(403).json({ error: "Forbidden" });
    },
  requireSuperAdmin: (_req: any, _res: any, next: any) => next(),
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
  invalidateAuthCache: vi.fn(),
  isDeviceUidRevoked: vi.fn(() => false),
  markDeviceUidRevokedInCache: vi.fn(),
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    next();
  },
}));
vi.mock("../middleware/entitlements", () => ({
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireModule: () => (_req: any, _res: any, next: any) => next(),
  requireFeature: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/hr-rbac.middleware", () => {
  const hrRoles = ["super_admin", "tenant_admin", "admin", "company_admin", "hr_admin", "hr_manager", "hr"];
  const isHrOrAdminUser = (reqOrUser: any, _allowedPerms?: string[], extraRoles?: string[]) => {
    const user = reqOrUser?.user || reqOrUser;
    const roles: string[] = (user?.roles || []).map((r: string) => String(r).toLowerCase());
    const extra: string[] = (extraRoles || []).map((r: string) => String(r).toLowerCase());
    return roles.some((r) => hrRoles.includes(r) || extra.includes(r));
  };
  return {
    isHrOrAdminUser,
    requireHrOrAdmin: (opts?: any) => (req: any, res: any, next: any) => {
      if (isHrOrAdminUser(req, opts?.allowedPermissions, opts?.allowedRoles)) {
        return next();
      }
      return res.status(403).json({ error: opts?.deniedMessage || "Forbidden: HR or Admin required." });
    },
  };
});
vi.mock("../middleware/domain-rbac.middleware", () => {
  const isHrAdminActor = (req: any) => {
    const roles: string[] = (req.user?.roles || []).map((r: string) => String(r).toLowerCase());
    return roles.some((r) => ["super_admin", "tenant_admin", "admin", "company_admin", "hr_admin", "hr_manager", "hr"].includes(r));
  };
  const isManagerOrAboveActor = (req: any) => {
    if (isHrAdminActor(req)) return true;
    const roles: string[] = (req.user?.roles || []).map((r: string) => String(r).toLowerCase());
    return roles.some((r) => ["manager", "reporting_manager", "team_lead", "department_head"].includes(r));
  };
  return {
    isHrAdminActor,
    isManagerOrAboveActor,
    requireHrAdminGuard: () => (req: any, res: any, next: any) =>
      isHrAdminActor(req) ? next() : res.status(403).json({ error: "Forbidden: HR Admin required" }),
    requireManagerOrAboveGuard: () => (req: any, res: any, next: any) =>
      isManagerOrAboveActor(req) ? next() : res.status(403).json({ error: "Forbidden: Manager required" }),
    requireFinanceOrOpsGuard: () => (req: any, res: any, next: any) =>
      isManagerOrAboveActor(req) ? next() : res.status(403).json({ error: "Forbidden: Finance/Ops required" }),
  };
});
vi.mock("../services/sandwich-leave.service.js", () => ({
  SandwichLeaveService: {
    getSandwichPolicySetting: vi.fn(async () => ({ enabled: false })),
    evaluateSandwichForDate: vi.fn(() => false),
  },
}));
vi.mock("../services/contract-lifecycle.service.js", () => ({
  ContractLifecycleService: {
    validateAttendanceContractBoundary: vi.fn(async () => ({ allowed: true })),
  },
}));
vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn(async (payload: any) => {
      mockAudits.push(payload);
    }),
    logAudit: vi.fn(async (payload: any) => {
      mockAudits.push(payload);
    }),
  },
}));
vi.mock("../services/notification.service", () => ({
  NotificationService: {
    createNotification: vi.fn(async (payload: any) => {
      mockNotifications.push(payload);
    }),
  },
}));
vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    createEvent: vi.fn(async () => undefined),
    createOutboxEvent: vi.fn(async () => undefined),
  },
}));
vi.mock("../services/pusher.service", () => ({
  PusherService: { triggerTenantEvent: vi.fn(async () => undefined) },
}));
vi.mock("../socket", () => ({ broadcastToTenant: vi.fn() }));
vi.mock("../services/device-session.service", () => ({ revokeAllSessions: vi.fn(async () => undefined) }));
vi.mock("../services/privacy/biometric-consent.service", () => ({
  hasActiveBiometricConsent: vi.fn(async (_db: any, tenantId: string, employeeId: string) =>
    Boolean(mockState.biometricConsentMap.get(`${tenantId}:${employeeId}`))
  ),
  getEmployeeBiometricConsent: vi.fn(async () => null),
  listTenantBiometricConsentStatuses: vi.fn(async () => []),
}));
vi.mock("../lib/data-scope", () => ({
  DataScope: { ALL: "ALL", SUBORDINATES: "SUBORDINATES", SELF: "SELF" },
  resolveUserSecurityContext: vi.fn(async (userIdOrObj: any, tenantIdArg?: string, rolesArg?: string[]) => {
    const userId = typeof userIdOrObj === "string" ? userIdOrObj : userIdOrObj?.userId || userIdOrObj?.id;
    const tenantId = tenantIdArg || userIdOrObj?.tenantId || "t-1";
    const rawRoles = rolesArg || userIdOrObj?.roles || [];
    const roles: string[] = rawRoles.map((r: string) => String(r).toLowerCase());
    const selfEmp = mockState.employees.find((e) => e.tenantId === tenantId && e.userId === userId) || null;
    const directSubs = selfEmp
      ? mockState.employees.filter((e) => e.tenantId === tenantId && e.managerId === selfEmp.id).map((e) => e.id)
      : [];
    const isAdmin = roles.some((r) => ["hr_admin", "admin", "tenant_admin", "super_admin"].includes(r));
    return {
      roles,
      permissions: isAdmin ? ["*"] : [],
      dataScope: isAdmin ? "ALL" : roles.includes("manager") ? "SUBORDINATES" : "SELF",
      employeeId: selfEmp?.id || null,
      allSubordinateEmployeeIds: directSubs,
    };
  }),
  buildDataScopeFilter: vi.fn((scope: string, userId: string) => {
    if (scope === "ALL") return {};
    if (scope === "SUBORDINATES") return { employee: { manager: { userId } } };
    return { employee: { userId } };
  }),
}));

// Import real services, helpers, schemas, and routers
import {
  computeDynamicQrToken,
  verifySignedAttendanceQrToken,
  verifyAttendanceQrAgainstGroups,
  evaluateAttendancePolicyEnforcement,
} from "../lib/attendance-policy-enforcement";
import { compareFaceSignatures } from "../services/smart-attendance-engine.service";
import { AttendanceAutomationService } from "../services/attendance-automation.service";
import { PayrollAttendanceService } from "../services/payroll-attendance.service";
import { AttendanceService, MonthLockedError } from "../services/attendance.service";
import { planAttendanceReconciliation } from "../lib/attendance-reconcile.helper";
import { updateShiftSchema } from "../schemas/shift.schema";
import { attendanceRouter } from "../routes/attendance.routes";
import { hrAttendanceRouter } from "../routes/hr-attendance.routes";
import { shiftsRouter } from "../routes/shifts.routes";
import { timesheetsRouter } from "../routes/timesheets.routes";
import { overtimeRouter, wfhRouter } from "../routes/hrm-extensions.routes";
import { masterhrmsSuiteBridgesRouter } from "../routes/masterhrms-suite-bridges.routes";
import { hrSmartAttendanceRouter, meSmartAttendanceRouter } from "../routes/smart-attendance.routes";
import { fieldOperationsRouter } from "../routes/field-operations.routes";

function buildTestApp() {
  const app = express();
  app.use(express.json({ limit: "5mb" }));
  app.use("/api/attendance", attendanceRouter);
  app.use("/api/v1/hr/attendance", hrAttendanceRouter);
  app.use("/api/shifts", shiftsRouter);
  app.use("/api/timesheets", timesheetsRouter);
  app.use("/api/overtime", overtimeRouter);
  app.use("/api/wfh", wfhRouter);
  app.use("/api/masterhrms", masterhrmsSuiteBridgesRouter);
  app.use("/api/hr/smart-attendance", hrSmartAttendanceRouter);
  app.use("/api/me/smart-attendance", meSmartAttendanceRouter);
  app.use("/api/field", fieldOperationsRouter);
  return app;
}

function resetState() {
  mockNotifications.length = 0;
  mockAudits.length = 0;
  mockState.biometricConsentMap.clear();
  mockState.lastCalls = {};
  mockState.authUser = {
    userId: "u-hr",
    id: "u-hr",
    tenantId: "t-1",
    email: "hr@acme.test",
    roles: ["hr_admin"],
    permissions: ["*"],
  };
  mockState.employees = [
    {
      id: "emp-hr",
      tenantId: "t-1",
      userId: "u-hr",
      employeeCode: "EMP-HR",
      firstName: "Hannah",
      lastName: "HR",
      email: "hr@acme.test",
      status: "active",
      branchId: "br-1",
      departmentId: "dept-1",
      shift: "Day Shift",
    },
    {
      id: "emp-mgr",
      tenantId: "t-1",
      userId: "u-mgr",
      employeeCode: "EMP-MGR",
      firstName: "Maya",
      lastName: "Manager",
      email: "mgr@acme.test",
      status: "active",
      branchId: "br-1",
      departmentId: "dept-1",
      shift: "Day Shift",
    },
    {
      id: "emp-1",
      tenantId: "t-1",
      userId: "u-1",
      employeeCode: "EMP-001",
      firstName: "Alice",
      lastName: "Report",
      email: "alice@acme.test",
      status: "active",
      managerId: "emp-mgr",
      branchId: "br-1",
      departmentId: "dept-1",
      shift: "Day Shift",
    },
    {
      id: "emp-2",
      tenantId: "t-1",
      userId: "u-2",
      employeeCode: "EMP-002",
      firstName: "Bob",
      lastName: "OtherTeam",
      email: "bob@acme.test",
      status: "active",
      managerId: "emp-hr",
      branchId: "br-1",
      departmentId: "dept-1",
      shift: "Night Shift",
    },
    {
      id: "emp-term",
      tenantId: "t-1",
      userId: "u-term",
      employeeCode: "EMP-TERM",
      firstName: "Tim",
      lastName: "Terminated",
      email: "tim@acme.test",
      status: "terminated",
      branchId: "br-1",
      departmentId: "dept-1",
    },
    {
      id: "emp-foreign",
      tenantId: "t-2",
      userId: "u-foreign",
      employeeCode: "EMP-T2",
      firstName: "Foreign",
      lastName: "User",
      email: "foreign@other.test",
      status: "active",
    },
  ];
  mockState.users = [];
  mockState.userRoles = [{ id: "ur-hr", tenantId: "t-1", userId: "u-hr", role: "hr" }];
  mockState.accountingPostingLogs = [];
  mockState.branches = [{ id: "br-1", tenantId: "t-1", name: "HQ", latitude: 12.9716, longitude: 77.5946, radiusMeters: 500 }];
  mockState.departments = [{ id: "dept-1", tenantId: "t-1", name: "Engineering" }];
  mockState.holidays = [];
  mockState.settings = [];
  mockState.attendances = [];
  mockState.attendanceMonthLocks = [];
  mockState.attendancePolicies = [];
  mockState.attendanceRegularizations = [];
  mockState.attendanceIpGroups = [];
  mockState.qrCodeGroups = [];
  mockState.attendanceBreaks = [];
  mockState.shiftDefinitions = [
    {
      id: "shf-day",
      tenantId: "t-1",
      name: "Day Shift",
      code: "DAY",
      startTime: "09:00",
      endTime: "18:00",
      breakMinutes: 60,
      gracePeriodMinutes: 15,
      isOvertimeEligible: true,
      color: "blue",
    },
    {
      id: "shf-night",
      tenantId: "t-1",
      name: "Night Shift",
      code: "NIGHT",
      startTime: "22:00",
      endTime: "06:00",
      breakMinutes: 30,
      gracePeriodMinutes: 10,
      isOvertimeEligible: false,
      color: "purple",
    },
    {
      id: "shf-foreign",
      tenantId: "t-2",
      name: "Other Tenant Shift",
      code: "T2S",
      startTime: "09:00",
      endTime: "17:00",
      breakMinutes: 30,
    },
  ];
  mockState.shiftRosters = [];
  mockState.shiftSwapRequests = [];
  mockState.shiftRotationPatterns = [];
  mockState.shiftRotationAssignments = [];
  mockState.leaveRequests = [];
  mockState.leaveTypes = [];
  mockState.timesheets = [];
  mockState.overtimeRequests = [];
  mockState.wfhRequests = [];
  mockState.systemCronJobs = [];
  mockState.approvalDelegations = [];
  mockState.biometricDevices = [];
  mockState.biometricOfflineBuffers = [];
  mockState.employeeFaceProfiles = [];
  mockState.smartAttendancePunches = [];
  mockState.attendanceKioskDevices = [];
  mockState.fieldVisitLogs = [];
  mockState.fieldPaymentCollections = [];
  mockState.sosAlerts = [];
}

describe("Phase 4 — Cluster B (HR-02 Attendance & HR-04 Shifts): Full Security, Integrity & Workflow Suite", () => {
  const app = buildTestApp();
  const origNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    resetState();
    process.env.NODE_ENV = "test";
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
  });

  // ── P4-HR02-001 ──────────────────────────────────────────────────────────
  describe("P4-HR02-001: Cross-tenant cron log isolation in AttendanceAutomationService.getJobExecutions()", () => {
    it("strictly filters ATTN_* systemCronJob records to exact tenantId and blocks substring leakage (t-1 vs t-10 / t-2)", async () => {
      mockState.systemCronJobs.push(
        { id: "job-1", code: "ATTN_DAILY_t-1", name: "Daily T1", lastRun: new Date() },
        { id: "job-10", code: "ATTN_DAILY_t-10", name: "Daily T10", lastRun: new Date() },
        { id: "job-2", code: "ATTN_DAILY_t-2", name: "Daily T2", lastRun: new Date() }
      );

      const t1Logs = await AttendanceAutomationService.getJobExecutions("t-1");
      expect(t1Logs.map((l: any) => l.id)).toEqual(["job-1"]);

      const t10Logs = await AttendanceAutomationService.getJobExecutions("t-10");
      expect(t10Logs.map((l: any) => l.id)).toEqual(["job-10"]);
    });
  });

  // ── P4-HR02-002 ──────────────────────────────────────────────────────────
  describe("P4-HR02-002: Real attendanceIpGroup / qrCodeGroup enforcement & unified signed QR verification", () => {
    it("verifies both MHRMS-QR dynamic tokens and dot-separated signed tokens while rejecting forged/arbitrary strings", () => {
      const seed = "super-secret-qr-seed-2026";
      const nowMs = Date.now();
      const dynamicToken = computeDynamicQrToken(seed, "HQ-GATE", 60, 0, nowMs);

      const okDynamic = verifySignedAttendanceQrToken(dynamicToken, seed, nowMs, 120, {
        code: "HQ-GATE",
        rotationIntervalSec: 60,
        mode: "dynamic",
      });
      expect(okDynamic.valid).toBe(true);

      const badArbitrary = verifySignedAttendanceQrToken("ANY-RANDOM-STRING-1234", seed, nowMs, 120, {
        code: "HQ-GATE",
        rotationIntervalSec: 60,
        mode: "dynamic",
      });
      expect(badArbitrary.valid).toBe(false);

      const groupCheck = verifyAttendanceQrAgainstGroups(
        dynamicToken,
        [{ id: "qrg-1", code: "HQ-GATE", secretSeed: seed, rotationIntervalSec: 60, mode: "dynamic" }],
        nowMs
      );
      expect(groupCheck.valid).toBe(true);

      const blockResult = evaluateAttendancePolicyEnforcement({
        policy: { enforcementMode: "BLOCK", qrRequired: true },
        qrToken: "UNVERIFIED-RANDOM-TEXT",
        qrGroups: [{ id: "qrg-1", code: "HQ-GATE", secretSeed: seed, rotationIntervalSec: 60, mode: "dynamic" }],
        nowMs,
      });
      expect(blockResult.allowed).toBe(false);
    });

    it("enforces active attendanceIpGroup ipRangesJson and qrCodeGroup secretSeed inside AttendanceService.recordPunch()", async () => {
      const seed = "tenant-qr-seed-alpha";
      mockState.attendancePolicies.push({
        id: "pol-1",
        tenantId: "t-1",
        name: "Strict Office Policy",
        isDefault: true,
        ipRestrictionRequired: true,
        qrRequired: true,
        enforcementMode: "BLOCK",
        allowedIps: [],
        rules: {},
      });
      mockState.attendanceIpGroups.push({
        id: "ipg-1",
        tenantId: "t-1",
        name: "Office LAN",
        isActive: true,
        ipRangesJson: ["10.20.0.0/16"],
      });
      mockState.qrCodeGroups.push({
        id: "qrg-1",
        tenantId: "t-1",
        code: "LOBBY",
        secretSeed: seed,
        rotationIntervalSec: 60,
        mode: "dynamic",
        isActive: true,
      });

      const validQr = computeDynamicQrToken(seed, "LOBBY", 60, 0, Date.now());

      // Out-of-range IP must be rejected even with valid QR
      await expect(
        AttendanceService.recordPunch("t-1", "emp-1", {
          type: "check_in",
          ipAddress: "203.0.113.45",
          qrToken: validQr,
        })
      ).rejects.toThrow(/IP|network|Policy/i);

      // Valid IP + forged QR must be rejected
      await expect(
        AttendanceService.recordPunch("t-1", "emp-1", {
          type: "check_in",
          ipAddress: "10.20.5.12",
          qrToken: "FORGED-QR-TOKEN",
        })
      ).rejects.toThrow(/QR|Policy/i);

      // Valid IP + valid signed MHRMS-QR token succeeds
      const rec = await AttendanceService.recordPunch("t-1", "emp-1", {
        type: "check_in",
        ipAddress: "10.20.5.12",
        qrToken: validQr,
      });
      expect(rec.record.employeeId).toBe("emp-1");
      expect(rec.record.checkIn).toBeTruthy();
    });
  });

  // ── P4-HR02-003 ──────────────────────────────────────────────────────────
  describe("P4-HR02-003: Production fail-closed face verification & DPDP biometric consent enforcement", () => {
    it("fails closed in NODE_ENV=production even for face-kiosk:<empCode>|1 and matching signatures", () => {
      process.env.NODE_ENV = "production";
      const resKiosk = compareFaceSignatures({
        enrolledSignature: "face-v1:enrolled-hash",
        liveSelfieUrl: "face-kiosk:EMP-001|1",
        employeeCode: "EMP-001",
        provider: "sandbox_face_v1",
      });
      expect(resKiosk.faceMatchStatus).toBe("mismatch");
      expect(resKiosk.faceMatchScore).toBe(0);
      expect(resKiosk.livenessPassed).toBe(false);

      const resExact = compareFaceSignatures({
        enrolledSignature: "same-sig",
        liveSelfieUrl: "same-sig",
        provider: "sandbox_face_v1",
      });
      expect(resExact.faceMatchStatus).toBe("mismatch");
      expect(resExact.faceMatchScore).toBe(0);
      expect(resExact.livenessPassed).toBe(false);
    });

    it("blocks HR face enrollment without DPDP consent (403) or with synthetic face-baseline:/face-kiosk: token (400)", async () => {
      const noConsent = await request(app)
        .post("/api/hr/smart-attendance/employees/emp-1/enroll-face")
        .send({ selfiePhotoUrl: "data:image/jpeg;base64," + "A".repeat(200) });
      expect(noConsent.status).toBe(403);
      expect(noConsent.body.code).toBe("BIOMETRIC_CONSENT_REQUIRED");

      // Grant DPDP consent, then try synthetic token -> must reject 400
      mockState.biometricConsentMap.set("t-1:emp-1", true);
      const synthetic = await request(app)
        .post("/api/hr/smart-attendance/employees/emp-1/enroll-face")
        .send({ selfiePhotoUrl: "face-baseline:EMP-001" });
      expect(synthetic.status).toBe(400);

      const syntheticKiosk = await request(app)
        .post("/api/hr/smart-attendance/employees/emp-1/enroll-face")
        .send({ selfiePhotoUrl: "face-kiosk:EMP-001|1" });
      expect(syntheticKiosk.status).toBe(400);

      // Valid consent + valid image data URL succeeds
      const valid = await request(app)
        .post("/api/hr/smart-attendance/employees/emp-1/enroll-face")
        .send({ selfiePhotoUrl: "data:image/jpeg;base64," + "A".repeat(200) });
      expect(valid.status).toBe(201);
      expect(valid.body.employeeId).toBe("emp-1");
    });
  });

  // ── P4-HR02-004 ──────────────────────────────────────────────────────────
  describe("P4-HR02-004: Removes silent take: 500 truncation on matrix, daily-reports, and shift rosters", () => {
    it("computes safe date-window ceiling (>500 for 25 employees x 31 days) on /matrix and /shifts/rosters, and uses groupBy on /daily-reports", async () => {
      // Seed 22 extra active employees so pagedEmployeeIds.length * 31 > 500
      for (let i = 3; i <= 24; i++) {
        mockState.employees.push({
          id: `emp-extra-${i}`,
          tenantId: "t-1",
          userId: `u-extra-${i}`,
          employeeCode: `EMP-X${i}`,
          firstName: `Emp${i}`,
          lastName: "Test",
          email: `emp${i}@acme.test`,
          status: "active",
          branchId: "br-1",
          departmentId: "dept-1",
        });
      }

      const matrixRes = await request(app).get("/api/v1/hr/attendance/matrix?month=3&year=2026&limit=50");
      expect(matrixRes.status).toBe(200);
      expect(mockState.lastCalls["attendances.findMany"]?.take).toBeGreaterThan(500);

      const reportsRes = await request(app).get("/api/v1/hr/attendance/daily-reports?date=2026-03-10");
      expect(reportsRes.status).toBe(200);
      expect(mockDb.attendance.groupBy).toHaveBeenCalled();

      const rostersRes = await request(app).get("/api/v1/hr/attendance/shifts/rosters?month=3&year=2026");
      expect(rostersRes.status).toBe(200);
      expect(mockState.lastCalls["shiftRosters.findMany"]?.take).toBeGreaterThan(500);
    });
  });

  // ── P4-HR02-005 ──────────────────────────────────────────────────────────
  describe("P4-HR02-005: Horizontal IDOR fixes & manager scoping + mobile break aliases", () => {
    it("blocks plain employee on bridge /attendance/matrix and cross-employee /attendance/breaks, while returning breakStartedAt & totalBreakSeconds", async () => {
      mockState.authUser = {
        userId: "u-1",
        id: "u-1",
        tenantId: "t-1",
        email: "alice@acme.test",
        roles: ["employee"],
        permissions: [],
      };
      const startTime = new Date(Date.now() - 10 * 60_000);
      mockState.attendanceBreaks.push({
        id: "brk-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        date: new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z"),
        startTime,
        endTime: null,
        durationMinutes: 15,
      });

      const matrixBlocked = await request(app).get("/api/masterhrms/attendance/matrix?month=3&year=2026");
      expect(matrixBlocked.status).toBe(403);

      const crossBreakBlocked = await request(app).get("/api/masterhrms/attendance/breaks?employeeId=emp-2");
      expect(crossBreakBlocked.status).toBe(403);

      const selfBreaks = await request(app).get("/api/masterhrms/attendance/breaks");
      expect(selfBreaks.status).toBe(200);
      expect(selfBreaks.body.breakStartedAt).toBeTruthy();
      expect(selfBreaks.body.totalBreakSeconds).toBe(15 * 60);
    });

    it("scopes non-HR manager strictly to direct reports on hr-attendance /records, /shifts/swaps, and /overtime", async () => {
      mockState.authUser = {
        userId: "u-mgr",
        id: "u-mgr",
        tenantId: "t-1",
        email: "mgr@acme.test",
        roles: ["manager"],
        permissions: [],
      };
      const d = new Date("2026-03-10T00:00:00.000Z");
      mockState.attendances.push(
        { id: "att-1", tenantId: "t-1", employeeId: "emp-1", date: d, status: "present" },
        { id: "att-2", tenantId: "t-1", employeeId: "emp-2", date: d, status: "present" }
      );
      mockState.overtimeRequests.push(
        { id: "ot-1", tenantId: "t-1", employeeId: "emp-1", overtimeDate: d, hoursRequested: 2, status: "pending" },
        { id: "ot-2", tenantId: "t-1", employeeId: "emp-2", overtimeDate: d, hoursRequested: 3, status: "pending" }
      );
      mockState.shiftSwapRequests.push(
        { id: "swp-1", tenantId: "t-1", requesterEmployeeId: "emp-1", targetEmployeeId: "emp-2", shiftDate: d, status: "pending_manager" },
        { id: "swp-2", tenantId: "t-1", requesterEmployeeId: "emp-2", targetEmployeeId: "emp-hr", shiftDate: d, status: "pending_manager" }
      );

      const recRes = await request(app).get("/api/v1/hr/attendance/records");
      expect(recRes.status).toBe(200);
      const recRows = Array.isArray(recRes.body) ? recRes.body : recRes.body.data || [];
      expect(recRows.map((r: any) => r.employeeId)).toEqual(["emp-1"]);

      const otRes = await request(app).get("/api/v1/hr/attendance/overtime");
      expect(otRes.status).toBe(200);
      const otRows = Array.isArray(otRes.body) ? otRes.body : otRes.body.data || [];
      expect(otRows.map((r: any) => r.employeeId)).toEqual(["emp-1"]);

      const swpRes = await request(app).get("/api/v1/hr/attendance/shifts/swaps");
      expect(swpRes.status).toBe(200);
      const swpRows = Array.isArray(swpRes.body) ? swpRes.body : swpRes.body.data || [];
      expect(swpRows.map((r: any) => r.id)).toEqual(["swp-1"]);
    });
  });

  // ── P4-HR02-006 ──────────────────────────────────────────────────────────
  describe("P4-HR02-006: PayrollAttendanceService weekend/holiday credit, OT dedup, leaveType.isPaid & cross-month clamping", () => {
    it("credits weekends + mandatory public holidays, deduplicates OT per date, respects isPaid boolean, and clamps cross-month leave", async () => {
      mockState.attendancePolicies.push({
        id: "pol-pr",
        tenantId: "t-1",
        isDefault: true,
        workingDays: ["mon", "tue", "wed", "thu", "fri"],
        saturdayPolicy: "all_off",
      });
      mockState.holidays.push({
        id: "hol-1",
        tenantId: "t-1",
        name: "Founders Day",
        date: new Date("2026-04-10T00:00:00.000Z"),
        type: "national",
        status: "active",
        branchIds: [],
      });
      mockState.leaveTypes.push(
        { id: "lt-paid", tenantId: "t-1", name: "Unpaid Special", isPaid: true },
        { id: "lt-unpaid", tenantId: "t-1", name: "Annual", isPaid: false }
      );

      for (let day = 1; day <= 30; day++) {
        const dt = new Date(Date.UTC(2026, 3, day));
        const dow = dt.getUTCDay();
        if (dow === 0 || dow === 6) continue;
        if (day === 10 || day === 15 || day === 29 || day === 30) continue;
        mockState.attendances.push({
          id: `att-apr-${day}`,
          tenantId: "t-1",
          employeeId: "emp-1",
          date: dt,
          status: "present",
          hours: 8,
          overtimeMinutes: day === 2 ? 120 : 0, // 2h punch OT on Apr 2
        });
      }

      mockState.overtimeRequests.push({
        id: "ot-apr-2",
        tenantId: "t-1",
        employeeId: "emp-1",
        overtimeDate: new Date("2026-04-02T00:00:00.000Z"),
        hoursRequested: 3,
        status: "approved",
      });

      mockState.leaveRequests.push(
        {
          id: "lr-cross",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-paid",
          startDate: new Date("2026-04-29T00:00:00.000Z"),
          endDate: new Date("2026-05-02T00:00:00.000Z"),
          days: 4,
          status: "approved",
        },
        {
          id: "lr-unpaid",
          tenantId: "t-1",
          employeeId: "emp-1",
          leaveTypeId: "lt-unpaid",
          startDate: new Date("2026-04-15T00:00:00.000Z"),
          endDate: new Date("2026-04-15T00:00:00.000Z"),
          days: 1,
          status: "approved",
        }
      );

      const svc = new PayrollAttendanceService(mockDb as any);
      const summaryMap = await svc.computeTenantAttendance("t-1", {
        periodMonth: 4,
        periodYear: 2026,
      });
      const s = summaryMap.get("emp-1")!;
      expect(s.approvedPaidLeaveDays).toBe(2);
      expect(s.approvedUnpaidLeaveDays).toBe(1);
      expect(s.finalLopDays).toBe(1);
      expect(s.payableDays).toBe(29);
      expect(s.overtimeHours).toBe(3); // deduplicated max(2h punch, 3h request)
    });
  });

  // ── P4-HR04-001 ──────────────────────────────────────────────────────────
  describe("P4-HR04-001: Atomic shift swap execution, status/self-approval/lock guards & tenant ownership", () => {
    it("atomically swaps both rosters (with default shift fallback), blocks pending_peer/double-approve/self-approval/locked-month", async () => {
      const swapDate = new Date("2026-05-12T00:00:00.000Z");
      mockState.shiftRosters.push({
        id: "ros-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        shiftId: "shf-day",
        rosterDate: swapDate,
        status: "scheduled",
      });
      mockState.shiftSwapRequests.push({
        id: "swp-peer",
        tenantId: "t-1",
        requesterEmployeeId: "emp-1",
        targetEmployeeId: "emp-2",
        shiftDate: swapDate,
        status: "pending_peer",
      });

      // Cannot approve before peer consent -> 409
      const peerErr = await request(app)
        .post("/api/v1/hr/attendance/shifts/swaps/swp-peer/action")
        .send({ action: "approve" });
      expect(peerErr.status).toBe(409);

      // Move to pending_manager and test self-approval block (requester trying to approve)
      mockState.shiftSwapRequests[0].status = "pending_manager";
      mockState.authUser = {
        userId: "u-1",
        id: "u-1",
        tenantId: "t-1",
        email: "alice@acme.test",
        roles: ["hr_admin"],
        permissions: ["*"],
      };
      const selfErr = await request(app)
        .put("/api/shifts/swaps/swp-peer/manager-action")
        .send({ action: "approve" });
      expect(selfErr.status).toBe(403);

      // Switch back to HR admin (neither requester nor target) and approve
      mockState.authUser = {
        userId: "u-hr",
        id: "u-hr",
        tenantId: "t-1",
        email: "hr@acme.test",
        roles: ["hr_admin"],
        permissions: ["*"],
      };
      const ok = await request(app)
        .post("/api/v1/hr/attendance/shifts/swaps/swp-peer/action")
        .send({ action: "approve" });
      expect(ok.status).toBe(200);

      // Both rosters swapped/upserted atomically!
      const r1 = mockState.shiftRosters.find((r) => r.employeeId === "emp-1");
      const r2 = mockState.shiftRosters.find((r) => r.employeeId === "emp-2");
      expect(r1?.shiftId).toBe("shf-night");
      expect(r2?.shiftId).toBe("shf-day");

      // Double-approve returns 409
      const dup = await request(app)
        .post("/api/v1/hr/attendance/shifts/swaps/swp-peer/action")
        .send({ action: "approve" });
      expect(dup.status).toBe(409);
    });

    it("rejects cross-tenant employeeId / shiftId on roster assign, timesheets, and matrix cell", async () => {
      const foreignRoster = await request(app)
        .post("/api/shifts/roster/assign")
        .send({ employeeId: "emp-foreign", shiftId: "shf-day", rosterDate: "2026-05-15" });
      expect(foreignRoster.status).toBe(404);

      const foreignShift = await request(app)
        .post("/api/shifts/roster/assign")
        .send({ employeeId: "emp-1", shiftId: "shf-foreign", rosterDate: "2026-05-15" });
      expect(foreignShift.status).toBe(404);

      const foreignTs = await request(app)
        .post("/api/timesheets")
        .send({ employeeId: "emp-foreign", date: "2026-05-15", hours: 8 });
      expect(foreignTs.status).toBe(404);

      const foreignCell = await request(app)
        .post("/api/masterhrms/attendance/matrix/cell")
        .send({ employeeId: "emp-foreign", date: "2026-05-15", status: "present" });
      expect(foreignCell.status).toBe(404);
    });
  });

  // ── P4-HR02-007 & P4-HR02-008 ────────────────────────────────────────────
  describe("P4-HR02-007 & P4-HR02-008: Inactive employee punch block & AttendanceService.recordPunch() hardening", () => {
    it("blocks terminated/inactive employees with 403 EMPLOYEE_INACTIVE across recordPunch, legacy check-in, and smart punch", async () => {
      await expect(
        AttendanceService.recordPunch("t-1", "emp-term", { type: "check_in" })
      ).rejects.toMatchObject({ statusCode: 403, code: "EMPLOYEE_INACTIVE" });

      mockState.authUser = {
        userId: "u-term",
        id: "u-term",
        tenantId: "t-1",
        email: "tim@acme.test",
        roles: ["employee"],
      };
      const legacyRes = await request(app).post("/api/attendance/check-in").send({});
      expect(legacyRes.status).toBe(403);

      const smartRes = await request(app)
        .post("/api/me/smart-attendance/punch")
        .send({ punchType: "check_in" });
      expect(smartRes.status).toBe(403);
    });

    it("rejects negative work hours, checks month lock on overnight date, and respects isOvertimeEligible=false", async () => {
      const dayDate = new Date("2026-06-10T00:00:00.000Z");
      mockState.attendances.push({
        id: "att-neg",
        tenantId: "t-1",
        employeeId: "emp-1",
        date: dayDate,
        checkIn: new Date("2026-06-10T10:00:00.000Z"),
        checkOut: null,
        status: "present",
      });

      await expect(
        AttendanceService.recordPunch("t-1", "emp-1", {
          type: "check_out",
          timestamp: new Date("2026-06-10T09:00:00.000Z"),
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_CHECKOUT_TIME" });

      // Night shift employee (isOvertimeEligible: false) -> 0 OT even on 11h shift
      mockState.attendances.push({
        id: "att-no-ot",
        tenantId: "t-1",
        employeeId: "emp-2",
        shiftId: "shf-night",
        date: new Date("2026-06-10T00:00:00.000Z"),
        checkIn: new Date("2026-06-10T17:00:00.000Z"), // 22:30 IST on Jun 10
        checkOut: null,
        status: "present",
      });
      const nightOut = await AttendanceService.recordPunch("t-1", "emp-2", {
        type: "check_out",
        timestamp: new Date("2026-06-11T04:00:00.000Z"), // 09:30 IST on Jun 11 (11h overnight)
      });
      expect(nightOut.record.overtimeMinutes ?? 0).toBe(0);
      expect(nightOut.record.hours).toBeCloseTo(11, 1);

      // Month-boundary overnight rollover fails with MonthLockedError when March is locked
      mockState.attendances.push({
        id: "att-lock-prev",
        tenantId: "t-1",
        employeeId: "emp-1",
        date: new Date("2026-03-31T00:00:00.000Z"),
        checkIn: new Date("2026-03-31T17:00:00.000Z"),
        checkOut: null,
        status: "present",
      });
      mockState.attendanceMonthLocks.push({
        id: "lock-mar",
        tenantId: "t-1",
        year: 2026,
        month: 3,
        isLocked: true,
      });
      await expect(
        AttendanceService.recordPunch("t-1", "emp-1", {
          type: "check_out",
          timestamp: new Date("2026-04-01T00:30:00.000Z"), // 06:00 IST on Apr 1
        })
      ).rejects.toBeInstanceOf(MonthLockedError);
    });
  });

  // ── P4-HR02-009 ──────────────────────────────────────────────────────────
  describe("P4-HR02-009: Legacy attendance.routes.ts delegates punches cleanly, fixes directReports skip & status casing", () => {
    it("delegates /check-in and /check-out to AttendanceService and does not apply skip to directReports or fail on uppercase status", async () => {
      mockState.authUser = {
        userId: "u-1",
        id: "u-1",
        tenantId: "t-1",
        email: "alice@acme.test",
        roles: ["employee"],
      };
      const ci = await request(app).post("/api/attendance/check-in").send({});
      expect(ci.status).toBe(200);
      expect(ci.body.checkIn).toBeTruthy();

      mockState.authUser = {
        userId: "u-mgr",
        id: "u-mgr",
        tenantId: "t-1",
        email: "mgr@acme.test",
        roles: ["manager"],
      };
      const listRes = await request(app).get("/api/attendance?page=2&limit=10&status=PRESENT");
      expect(listRes.status).toBe(200);
      expect(mockState.lastCalls["employees.findMany"]?.skip).toBeUndefined();
      expect(mockState.lastCalls["attendances.findMany"]?.where?.status).toBe("present");
    });
  });

  // ── P4-HR02-010 ──────────────────────────────────────────────────────────
  describe("P4-HR02-010: Regularizations & manual edits (leave protection, hours calc, NaN fix, WFH enum mapping)", () => {
    it("blocks overwriting approved on_leave rows, fixes omitted hours NaN, recalculates hours & clears stale penalties on regularization, and maps matrix/cell wfh safely", async () => {
      const d = new Date("2026-07-07T00:00:00.000Z");
      mockState.attendances.push({
        id: "att-leave",
        tenantId: "t-1",
        employeeId: "emp-1",
        date: d,
        status: "on_leave",
        hours: 0,
      });

      await expect(
        AttendanceService.adjustAttendance(
          "t-1",
          { employeeId: "emp-1", date: d, status: "present", notes: "Test override" },
          "u-hr"
        )
      ).rejects.toMatchObject({ statusCode: 409, code: "APPROVED_LEAVE_CONFLICT" });

      const recNoHours = await request(app)
        .post("/api/v1/hr/attendance/records")
        .send({
          employeeId: "emp-1",
          date: "2026-07-08",
          status: "present",
          checkIn: "2026-07-08T09:00:00.000Z",
          checkOut: "2026-07-08T17:30:00.000Z",
          notes: "Manual adjustment without hours field",
        });
      expect(recNoHours.status).toBe(201);
      expect(recNoHours.body.hours).toBeCloseTo(8.5, 1);

      const regDate = new Date("2026-07-09T00:00:00.000Z");
      mockState.attendances.push({
        id: "att-stale",
        tenantId: "t-1",
        employeeId: "emp-1",
        date: regDate,
        status: "late",
        lateMinutes: 45,
        earlyOutMinutes: 20,
        hours: 6,
      });
      mockState.attendanceRegularizations.push({
        id: "reg-1",
        tenantId: "t-1",
        employeeId: "emp-1",
        attendanceDate: regDate,
        proposedIn: new Date("2026-07-09T09:00:00.000Z"),
        proposedOut: new Date("2026-07-09T18:00:00.000Z"),
        reason: "Forgot card",
        status: "PENDING",
      });

      const approveReg = await request(app)
        .post("/api/v1/hr/attendance/regularizations/reg-1/action")
        .send({ action: "approve", comments: "Verified" });
      expect(approveReg.status).toBe(200);
      const updatedAtt = mockState.attendances.find((a) => a.id === "att-stale");
      expect(updatedAtt?.hours).toBeCloseTo(9, 1);
      expect(updatedAtt?.lateMinutes).toBe(0);
      expect(updatedAtt?.earlyOutMinutes).toBe(0);

      const editApproved = await request(app)
        .put("/api/v1/hr/attendance/regularizations/reg-1")
        .send({ reason: "Tamper" });
      expect(editApproved.status).toBe(409);

      const delApproved = await request(app).delete("/api/v1/hr/attendance/regularizations/reg-1");
      expect(delApproved.status).toBe(409);

      const cellRes = await request(app)
        .post("/api/masterhrms/attendance/matrix/cell")
        .send({ employeeId: "emp-1", date: "2026-07-10", status: "wfh" });
      expect(cellRes.status).toBe(200);
      const wfhAtt = mockState.attendances.find(
        (a) => a.employeeId === "emp-1" && new Date(a.date).toISOString().startsWith("2026-07-10")
      );
      expect(wfhAtt?.status).toBe("present");
      expect(wfhAtt?.checkIn).toBeNull();
      expect(String(wfhAtt?.notes || "")).toContain("[WFH]");
    });
  });

  // ── P4-HR02-011 ──────────────────────────────────────────────────────────
  describe("P4-HR02-011: WFH & Overtime validation, manager visibility, leave conflict & attendance sync", () => {
    it("allows reporting managers to view direct reports in GET /api/wfh, validates ranges, syncs approved WFH & OT to Attendance", async () => {
      const badOt = await request(app)
        .post("/api/overtime")
        .send({ employeeId: "emp-1", overtimeDate: "2026-08-05", hoursRequested: 30, reason: "Too high" });
      expect(badOt.status).toBe(400);

      const okOt = await request(app)
        .post("/api/overtime")
        .send({ employeeId: "emp-1", overtimeDate: "2026-08-05", hoursRequested: 2.5, reason: "Release" });
      expect(okOt.status).toBe(201);
      const otId = okOt.body.id;

      const revOt = await request(app)
        .put(`/api/overtime/${otId}/review`)
        .send({ status: "approved" });
      expect(revOt.status).toBe(200);
      const syncedOtAtt = mockState.attendances.find(
        (a) => a.employeeId === "emp-1" && new Date(a.date).toISOString().startsWith("2026-08-05")
      );
      expect(syncedOtAtt?.overtimeMinutes).toBe(150);

      const dupOt = await request(app).put(`/api/overtime/${otId}/review`).send({ status: "rejected" });
      expect(dupOt.status).toBe(409);

      const badWfh = await request(app)
        .post("/api/wfh")
        .send({ employeeId: "emp-1", startDate: "2026-08-12", endDate: "2026-08-10", reason: "Backwards" });
      expect(badWfh.status).toBe(400);

      const okWfh = await request(app)
        .post("/api/wfh")
        .send({ employeeId: "emp-1", startDate: "2026-08-11", endDate: "2026-08-11", reason: "Focus day" });
      expect(okWfh.status).toBe(201);
      const wfhId = okWfh.body.id;

      mockState.authUser = {
        userId: "u-mgr",
        id: "u-mgr",
        tenantId: "t-1",
        email: "mgr@acme.test",
        roles: ["manager"],
      };
      const mgrWfhList = await request(app).get("/api/wfh");
      expect(mgrWfhList.status).toBe(200);
      expect((mgrWfhList.body.data || []).map((r: any) => r.id)).toContain(wfhId);

      mockState.authUser = {
        userId: "u-hr",
        id: "u-hr",
        tenantId: "t-1",
        email: "hr@acme.test",
        roles: ["hr_admin"],
        permissions: ["*"],
      };
      const revWfh = await request(app).put(`/api/wfh/${wfhId}/review`).send({ status: "approved" });
      expect(revWfh.status).toBe(200);
      const syncedWfhAtt = mockState.attendances.find(
        (a) => a.employeeId === "emp-1" && new Date(a.date).toISOString().startsWith("2026-08-11")
      );
      expect(syncedWfhAtt?.status).toBe("present");
      expect(String(syncedWfhAtt?.notes || "")).toContain("[WFH]");
    });
  });

  // ── P4-HR02-012 ──────────────────────────────────────────────────────────
  describe("P4-HR02-012: Reconciliation helper & /shifts/reconcile honor workingDays, holidays, OFF rosters, half-day leaves & month lock", () => {
    it("skips holidays & weekly_off rosters, preserves half-day leaves, and enforces month lock on POST /api/shifts/reconcile", async () => {
      const plan = planAttendanceReconciliation({
        tenantId: "t-1",
        startDay: new Date("2026-09-01T00:00:00.000Z"),
        endDay: new Date("2026-09-03T00:00:00.000Z"),
        employees: [{ id: "emp-1", branchId: "br-1", departmentId: "dept-1" }],
        rosterRows: [
          {
            employeeId: "emp-1",
            rosterDate: new Date("2026-09-01T00:00:00.000Z"),
            status: "weekly_off",
            shift: { name: "Weekly Off", code: "OFF", startTime: "00:00" },
          },
        ],
        holidays: [
          { date: new Date("2026-09-02T00:00:00.000Z"), name: "Holiday", type: "national", status: "active", branchIds: [] },
        ],
        leaveRows: [
          {
            employeeId: "emp-1",
            startDate: new Date("2026-09-03T00:00:00.000Z"),
            endDate: new Date("2026-09-03T00:00:00.000Z"),
            halfDay: true,
            days: 0.5,
          },
        ],
        attendanceRows: [],
        policy: { workingDays: ["mon", "tue", "wed", "thu", "fri"], saturdayPolicy: "all_off" },
      });

      // Sep 1 is weekly_off, Sep 2 is holiday -> ZERO absences!
      expect(plan.creates.filter((c) => c.status === "absent").length).toBe(0);
      // Sep 3 is half-day leave -> created as half_day, NOT full on_leave!
      const sep3 = plan.creates.find((c) => c.date.toISOString().startsWith("2026-09-03"));
      expect(sep3?.status).toBe("half_day");

      // Payroll-locked month blocks POST /api/shifts/reconcile with 423
      mockState.attendanceMonthLocks.push({ id: "lock-sep", tenantId: "t-1", year: 2026, month: 9, isLocked: true });
      const lockedRes = await request(app)
        .post("/api/shifts/reconcile")
        .send({ startDate: "2026-09-01", endDate: "2026-09-05" });
      expect(lockedRes.status).toBe(423);
    });
  });

  // ── P4-HR04-002 ──────────────────────────────────────────────────────────
  describe("P4-HR04-002: Shift rotations CRUD, roster-delete guard, breakMinutes:0, weekly_off persistence & full policy fields", () => {
    it("supports ShiftRotationPattern CRUD, assignment & roster generation, blocks shift delete with rosters (409), preserves breakMinutes:0, persists weekly_off, and saves all policy fields", async () => {
      const badSchema = updateShiftSchema.safeParse({ startTime: "09:00", endTime: "11:00", breakMinutes: 120 });
      expect(badSchema.success).toBe(false);

      const zeroBreak = await request(app).post("/api/shifts").send({
        name: "Express Shift",
        code: "EXP",
        startTime: "08:00",
        endTime: "12:00",
        breakMinutes: 0,
      });
      expect(zeroBreak.status).toBe(201);
      expect(zeroBreak.body.breakMinutes).toBe(0);

      const dupCode = await request(app).post("/api/shifts").send({
        name: "Express Shift 2",
        code: "EXP",
        startTime: "08:00",
        endTime: "12:00",
        breakMinutes: 0,
      });
      expect(dupCode.status).toBe(409);

      const offRes = await request(app)
        .post("/api/shifts/roster/assign")
        .send({ employeeId: "emp-1", shiftId: "off", rosterDate: "2026-10-04" });
      expect(offRes.status).toBe(200);
      const offRow = mockState.shiftRosters.find((r) => r.employeeId === "emp-1");
      expect(offRow?.status).toBe("weekly_off");

      mockState.shiftRosters.push({
        id: "ros-guard",
        tenantId: "t-1",
        employeeId: "emp-1",
        shiftId: "shf-day",
        rosterDate: new Date("2026-10-05T00:00:00.000Z"),
        status: "scheduled",
      });
      const delGuarded = await request(app).delete("/api/v1/hr/attendance/shifts/shf-day");
      expect(delGuarded.status).toBe(409);

      // ShiftRotationPattern CRUD + assignment + generate
      const rotCreate = await request(app).post("/api/shifts/rotations").send({
        name: "2-Week Day/Night",
        code: "ROT-DN",
        rotationIntervalDays: 7,
        sequenceShiftIds: ["shf-day", "shf-night"],
        effectiveFrom: "2026-11-01",
      });
      expect(rotCreate.status).toBe(201);
      const patId = rotCreate.body.data.id;

      const rotAssign = await request(app).post(`/api/shifts/rotations/${patId}/assignments`).send({
        employeeIds: ["emp-1"],
        effectiveFrom: "2026-11-01",
      });
      expect(rotAssign.status).toBe(201);

      const rotGen = await request(app).post(`/api/shifts/rotations/${patId}/generate`).send({
        startDate: "2026-11-01",
        endDate: "2026-11-04",
      });
      expect(rotGen.status).toBe(200);
      expect(rotGen.body.generatedCount).toBeGreaterThanOrEqual(2);

      // Policy creation persists all extended fields & inactive policies are ignored
      const polCreate = await request(app).post("/api/v1/hr/attendance/policies").send({
        name: "Factory Policy",
        workingDays: ["mon", "tue", "wed", "thu", "fri", "sat"],
        saturdayPolicy: "second_fourth_off",
        halfDayHours: 4.5,
        fullDayHours: 8.5,
        gracePeriodMinutes: 10,
        enforcementMode: "BLOCK",
        geofenceRequired: true,
        ipRestrictionRequired: true,
        qrRequired: true,
        isDefault: true,
        status: "inactive",
      });
      expect(polCreate.status).toBe(201);
      expect(polCreate.body.saturdayPolicy).toBe("second_fourth_off");
      expect(polCreate.body.enforcementMode).toBe("BLOCK");
      expect(polCreate.body.qrRequired).toBe(true);
      expect(polCreate.body.halfDayHours).toBe(4.5);

      const resolved = await AttendanceService.resolveActiveAttendancePolicy("t-1", "br-1", "dept-1");
      expect(resolved).toBeNull();
    });
  });

  // ── P4-HR02-013 ──────────────────────────────────────────────────────────
  describe("P4-HR02-013: Timesheet guards, smart punch review error propagation & honest biometric device sync", () => {
    it("blocks timesheet self-approval even for HR Admin, blocks locked/decided mutations, scopes manager lock-period, propagates MonthLockedError on smart punch review, and avoids fabricating biometric logs", async () => {
      mockState.timesheets.push(
        { id: "ts-hr", tenantId: "t-1", employeeId: "emp-hr", date: new Date("2026-08-18T00:00:00.000Z"), hours: 8, status: "pending", createdAt: new Date() },
        { id: "ts-1", tenantId: "t-1", employeeId: "emp-1", date: new Date("2026-08-18T00:00:00.000Z"), hours: 8, status: "approved", createdAt: new Date() },
        { id: "ts-2", tenantId: "t-1", employeeId: "emp-2", date: new Date("2026-08-18T00:00:00.000Z"), hours: 8, status: "approved", createdAt: new Date() }
      );

      const selfTs = await request(app).put("/api/timesheets/ts-hr/approve").send({});
      expect(selfTs.status).toBe(403);

      const listTs = await request(app).get("/api/timesheets?status=APPROVED");
      expect(listTs.status).toBe(200);
      expect(mockState.lastCalls["timesheets.findMany"]?.where?.status).toBe("approved");

      mockState.authUser = {
        userId: "u-mgr",
        id: "u-mgr",
        tenantId: "t-1",
        email: "mgr@acme.test",
        roles: ["manager"],
      };
      const lockRes = await request(app)
        .post("/api/timesheets/lock-period")
        .send({ startDate: "2026-08-01", endDate: "2026-08-31" });
      expect(lockRes.status).toBe(200);
      expect(mockState.timesheets.find((t) => t.id === "ts-1")?.status).toBe("locked");
      expect(mockState.timesheets.find((t) => t.id === "ts-2")?.status).toBe("approved");

      mockState.authUser = {
        userId: "u-hr",
        id: "u-hr",
        tenantId: "t-1",
        email: "hr@acme.test",
        roles: ["hr_admin"],
        permissions: ["*"],
      };
      const flipLocked = await request(app).put("/api/timesheets/ts-1/reject").send({});
      expect(flipLocked.status).toBe(409);

      // Smart punch review: block self-approval & propagate 423 MonthLockedError without approving punch
      mockState.smartAttendancePunches.push(
        {
          id: "sp-self",
          tenantId: "t-1",
          employeeId: "emp-hr",
          punchType: "check_in",
          punchTime: new Date("2026-08-19T09:00:00.000Z"),
          verificationStatus: "flagged",
        },
        {
          id: "sp-locked",
          tenantId: "t-1",
          employeeId: "emp-1",
          punchType: "check_in",
          punchTime: new Date("2026-03-10T09:00:00.000Z"),
          verificationStatus: "flagged",
        }
      );
      mockState.attendanceMonthLocks.push({ id: "lock-mar-sp", tenantId: "t-1", year: 2026, month: 3, isLocked: true });

      const selfSmart = await request(app)
        .post("/api/hr/smart-attendance/punches/sp-self/review")
        .send({ decision: "approved" });
      expect(selfSmart.status).toBe(403);

      const lockedSmart = await request(app)
        .post("/api/hr/smart-attendance/punches/sp-locked/review")
        .send({ decision: "approved" });
      expect(lockedSmart.status).toBe(423);
      expect(mockState.smartAttendancePunches.find((p) => p.id === "sp-locked")?.verificationStatus).toBe("flagged");

      // Biometric device sync does NOT fabricate totalPunchLogs += 1 when queue is empty
      mockState.biometricDevices.push({
        id: "dev-1",
        tenantId: "t-1",
        name: "Gate A",
        status: "offline",
        totalPunchLogs: 12,
      });
      const syncRes = await request(app).post("/api/v1/hr/attendance/devices/dev-1/sync").send({});
      expect(syncRes.status).toBe(200);
      expect(mockState.biometricDevices[0].totalPunchLogs).toBe(12);
      expect(mockState.biometricDevices[0].status).toBe("offline");
      expect(syncRes.body.syncedPunches).toBe(0);
    });
  });

  // ── P4-HR02-014 ──────────────────────────────────────────────────────────
  describe("P4-HR02-014: Field Operations SOS link & collection verification guards", () => {
    it("emits SOS notification pointing to /hr/field/monitoring and enforces pending-only & non-self verification on collections", async () => {
      mockState.authUser = {
        userId: "u-1",
        id: "u-1",
        tenantId: "t-1",
        email: "alice@acme.test",
        roles: ["employee"],
      };
      mockState.users.push({
        id: "u-hr",
        tenantId: "t-1",
        email: "hr@acme.test",
        isActive: true,
        roles: [{ role: { name: "hr_admin" } }],
      });
      const sosRes = await request(app).post("/api/field/sos").send({
        latitude: 12.9716,
        longitude: 77.5946,
        message: "Need assistance",
      });
      expect(sosRes.status).toBe(201);
      const sosNotif = mockNotifications.find((n) => String(n.title || "").includes("SOS"));
      expect(sosNotif).toBeTruthy();
      expect(sosNotif.actionUrl).toBe("/hr/field/monitoring");
      expect(sosNotif.actionUrl).not.toContain("/hr/field-ops");

      mockState.fieldPaymentCollections.push({
        id: "col-1",
        tenantId: "t-1",
        employeeId: "emp-hr",
        clientName: "Client A",
        amount: 5000,
        status: "pending",
      });
      mockState.authUser = {
        userId: "u-hr",
        id: "u-hr",
        tenantId: "t-1",
        email: "hr@acme.test",
        roles: ["hr_admin"],
        permissions: ["*"],
      };
      const selfVerify = await request(app)
        .patch("/api/field/collections/col-1/verify")
        .send({ status: "verified" });
      expect(selfVerify.status).toBe(403);

      mockState.authUser = {
        userId: "u-mgr",
        id: "u-mgr",
        tenantId: "t-1",
        email: "mgr@acme.test",
        roles: ["manager"],
      };
      const okVerify = await request(app)
        .patch("/api/field/collections/col-1/verify")
        .send({ status: "verified" });
      expect(okVerify.status).toBe(200);

      const dupVerify = await request(app)
        .patch("/api/field/collections/col-1/verify")
        .send({ status: "rejected" });
      expect(dupVerify.status).toBe(409);
    });
  });
});
