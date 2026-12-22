import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const {
  state,
  mockDb,
  mockAuditLog,
  mockAuditLogMutation,
  mockAuditRecord,
  mockOutboxCreate,
  mockOutboxPublish,
  mockVerifyOtpCode,
  mockInvalidateAuthCache,
  mockHashPassword,
  mockProvisionEmployeeUser,
  mockServePayslipPdf,
  mockServePayslipExcel,
  mockLeaveDecide,
  mockLeaveSyncAccruals,
  mockAttendanceDecideReg,
} = vi.hoisted(() => {
  const s: {
    user: any;
    txDepth: number;
    events: string[];
    twoFactorUser: any;
    enrollment: any;
    onboarding: any;
    onboardingTask: any;
    exitRecord: any;
    unreturnedAssets: any[];
    todayAttendance: any;
    yesterdayAttendance: any;
    shiftSwap: any;
    warnings: any[];
  } = {
    user: null,
    txDepth: 0,
    events: [],
    twoFactorUser: { id: "u-hr", twoFactorEnabled: false, twoFactorSecret: null },
    enrollment: null,
    onboarding: null,
    onboardingTask: null,
    exitRecord: null,
    unreturnedAssets: [],
    todayAttendance: null,
    yesterdayAttendance: null,
    shiftSwap: null,
    warnings: [],
  };

  const mockAuditLog = vi.fn(async () => ({}));
  const mockAuditLogMutation = vi.fn(async () => ({}));
  const mockAuditRecord = vi.fn(async () => ({}));
  const mockOutboxCreate = vi.fn(async () => ({}));
  const mockOutboxPublish = vi.fn(async () => ({}));
  const mockVerifyOtpCode = vi.fn(async (): Promise<{ valid: boolean; error?: string }> => ({
    valid: false,
    error: "OTP not found or expired.",
  }));
  const mockInvalidateAuthCache = vi.fn();
  const mockHashPassword = vi.fn(async (pw: string) => {
    s.events.push(`hashPassword(txDepth=${s.txDepth})`);
    return `hashed:${pw}`;
  });
  const mockProvisionEmployeeUser = vi.fn(async (_tx: any, opts: any) => {
    s.events.push(`provisionUser(preHashed=${Boolean(opts?.preHashedPassword)})`);
    return "u-new-emp-001";
  });
  const mockServePayslipPdf = vi.fn(async (_req: any, res: any, opts?: any) => {
    return res.status(200).json({ served: "pdf", opts: opts || null });
  });
  const mockServePayslipExcel = vi.fn(async (_req: any, res: any, opts?: any) => {
    return res.status(200).json({ served: "excel", opts: opts || null });
  });
  const mockLeaveDecide = vi.fn(async () => ({ id: "lv-1", status: "approved" }));
  const mockLeaveSyncAccruals = vi.fn(async () => ({ synced: 1 }));
  const mockAttendanceDecideReg = vi.fn(async () => ({ id: "reg-1", status: "APPROVED" }));

  const dbOps: any = {
    $transaction: vi.fn(async (fnOrArr: any) => {
      if (Array.isArray(fnOrArr)) return Promise.all(fnOrArr);
      s.txDepth += 1;
      s.events.push("tx:start");
      try {
        return await fnOrArr(dbOps);
      } finally {
        s.events.push("tx:end");
        s.txDepth -= 1;
      }
    }),
    user: {
      findUnique: vi.fn(async () => s.twoFactorUser),
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({ id: "u-1" })),
    },
    userRole: {
      deleteMany: vi.fn(async () => ({ count: 1 })),
      findMany: vi.fn(async () => []),
    },
    userRoleAssignment: {
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    deviceSession: {
      updateMany: vi.fn(async () => ({ count: 2 })),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        const lookupUserId =
          where?.userId ||
          (Array.isArray(where?.OR) ? where.OR.find((c: any) => c?.userId)?.userId : undefined);
        const lookupEmail =
          where?.email ||
          (Array.isArray(where?.OR) ? where.OR.find((c: any) => c?.email)?.email : undefined);
        if (lookupEmail === "new.hire@acme.com") return null;
        if (where?.employeeCode === "EMP-NEW-1") return null;
        if (lookupUserId === "u-emp-a" || lookupEmail === "emp.a@acme.com") {
          return {
            id: "emp-a",
            tenantId: "t-1",
            userId: "u-emp-a",
            email: "emp.a@acme.com",
            firstName: "Sarah",
            lastName: "Connor",
            employeeCode: "TSV007",
            departmentId: "dept-1",
            branchId: "br-1",
            designationId: "des-1",
            position: "Engineer",
            status: "active",
          };
        }
        if (lookupUserId === "u-emp-b" || lookupEmail === "emp.b@acme.com") {
          return {
            id: "emp-b",
            tenantId: "t-1",
            userId: "u-emp-b",
            email: "emp.b@acme.com",
            firstName: "Kavya",
            lastName: "Nair",
            employeeCode: "SWARM-901",
            departmentId: "dept-1",
            branchId: "br-1",
            designationId: "des-1",
            position: "QA Lead",
            status: "active",
          };
        }
        if (lookupUserId === "u-hr" || lookupEmail === "hr@acme.com") {
          return {
            id: "emp-hr",
            tenantId: "t-1",
            userId: "u-hr",
            email: "hr@acme.com",
            firstName: "HR",
            lastName: "Admin",
            employeeCode: "HR001",
            status: "active",
          };
        }
        return null;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.id === "emp-a") {
          return {
            id: "emp-a",
            tenantId: "t-1",
            firstName: "Sarah",
            lastName: "Connor",
            employeeCode: "TSV007",
            branchId: "br-1",
            departmentId: "dept-1",
            branch: { id: "br-1", name: "Chennai HQ", latitude: null, longitude: null, geofenceRadius: 500 },
          };
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        if (where?.id?.in) {
          return where.id.in.map((id: string) => ({ id, firstName: "Emp", lastName: id }));
        }
        return [
          { id: "emp-a", firstName: "Sarah", lastName: "Connor", employeeCode: "TSV007" },
          { id: "emp-b", firstName: "Kavya", lastName: "Nair", employeeCode: "SWARM-901" },
        ];
      }),
      create: vi.fn(async ({ data }: any) => {
        s.events.push(`employee.create(txDepth=${s.txDepth})`);
        return {
          id: "emp-created-1",
          ...data,
          department: { id: "dept-1", name: "Engineering" },
          branch: { id: "br-1", name: "HQ", code: "HQ" },
          designation: { id: "des-1", name: "Engineer" },
        };
      }),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    customField: {
      findMany: vi.fn(async () => {
        s.events.push(`customField.findMany(txDepth=${s.txDepth})`);
        return [{ id: "cf-1", label: "systemId" }, { id: "cf-2", label: "country" }];
      }),
      createMany: vi.fn(async () => ({ count: 2 })),
    },
    customFieldValue: {
      findMany: vi.fn(async () => []),
      createMany: vi.fn(async () => {
        s.events.push(`customFieldValue.createMany(txDepth=${s.txDepth})`);
        return { count: 2 };
      }),
      update: vi.fn(async () => ({})),
    },
    jobCandidate: {
      findMany: vi.fn(async () => [{ id: "cand-1", fullName: "Secret Candidate", currentCtc: 2500000 }]),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    candidateOffer: {
      findMany: vi.fn(async () => [{ id: "off-1", annualCtc: 2500000 }]),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    candidateOnboarding: {
      findMany: vi.fn(async () => [{ id: "onb-1", offer: { annualCtc: 2500000 } }]),
      findFirst: vi.fn(async () => s.onboarding),
      create: vi.fn(async ({ data }: any) => ({ id: "onb-new", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    candidateOnboardingTask: {
      findFirst: vi.fn(async () => s.onboardingTask),
      findMany: vi.fn(async () => (s.onboardingTask ? [s.onboardingTask] : [])),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    onboardingChecklistTemplate: {
      findFirst: vi.fn(async () => null),
    },
    interviewRound: {
      findMany: vi.fn(async () => [{ id: "rnd-1", name: "Technical Round" }]),
    },
    interviewRoundMaster: {
      findMany: vi.fn(async () => [{ id: "rnd-1", name: "Technical Round", sequence: 1, createdAt: new Date() }]),
    },
    jobPosting: {
      findMany: vi.fn(async () => []),
    },
    okrCycle: {
      findMany: vi.fn(async () => [{ id: "cyc-1", name: "Q4 2026" }]),
      findFirst: vi.fn(async () => ({ id: "cyc-1" })),
    },
    performanceIndicator: {
      findMany: vi.fn(async () => [{ id: "ind-1", name: "Code Quality" }]),
    },
    okrReview: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "rev-1", ...data })),
    },
    performanceImprovementPlan: {
      findMany: vi.fn(async () => [{ id: "pip-1", reason: "Confidential PIP" }]),
      create: vi.fn(async ({ data }: any) => ({ id: "pip-new", ...data })),
    },
    courseEnrollment: {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async () => s.enrollment),
      update: vi.fn(async ({ where, data, include }: any) => {
        const hasFullEmployeeInclude = include?.employee === true;
        return {
          id: where.id,
          ...s.enrollment,
          ...data,
          employee: hasFullEmployeeInclude
            ? { id: "emp-a", firstName: "Sarah", pan: "SECRET_PAN", bankAccount: "12345", salary: 90000 }
            : { id: "emp-a", employeeCode: "TSV007", firstName: "Sarah", lastName: "Connor", email: "emp.a@acme.com" },
        };
      }),
    },
    trainingCourse: {
      findMany: vi.fn(async () => [
        { id: "crs-1", title: "Security Essentials", category: "Compliance" },
        { id: "crs-2", title: "Data Privacy 101", category: "Compliance" },
      ]),
    },
    companyDocument: {
      findMany: vi.fn(async (args: any) => {
        s.events.push(`companyDocument.findMany:${JSON.stringify(args?.where || {})}`);
        return [
          {
            id: "doc-pub",
            title: "Employee Handbook",
            status: "published",
            notes: "Public policy",
            requiresSignature: true,
            effectiveDate: new Date("2026-01-01"),
          },
        ];
      }),
      findFirst: vi.fn(async () => null),
      createMany: vi.fn(async () => ({ count: 0 })),
    },
    documentCategory: {
      findMany: vi.fn(async () => []),
    },
    documentRequest: {
      findMany: vi.fn(async () => [
        {
          id: "dreq-1",
          tenantId: "t-1",
          employeeId: "emp-a",
          letterType: "BONAFIDE",
          purpose: "Visa",
          status: "PENDING",
          employee: { id: "emp-a", firstName: "Sarah", lastName: "Connor", employeeCode: "TSV007" },
        },
      ]),
      findFirst: vi.fn(async ({ where }: any) =>
        where?.id === "dreq-1" && where?.tenantId === "t-1"
          ? { id: "dreq-1", tenantId: "t-1", employeeId: "emp-a", status: "PENDING" }
          : null
      ),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    generatedLetter: {
      findMany: vi.fn(async () => [
        {
          id: "ltr-1",
          tenantId: "t-1",
          employeeId: "emp-a",
          letterType: "BONAFIDE",
          title: "Bonafide Letter",
          contentHtml: "<p>Verified</p>",
          issuedAt: new Date("2026-12-20"),
        },
      ]),
      findFirst: vi.fn(async ({ where }: any) =>
        where?.id === "ltr-1" && where?.tenantId === "t-1"
          ? { id: "ltr-1", tenantId: "t-1", employeeId: "emp-a", title: "Bonafide Letter" }
          : null
      ),
      create: vi.fn(async ({ data }: any) => ({ id: "ltr-new", ...data })),
    },
    assetDisposal: {
      findMany: vi.fn(async () => []),
    },
    assetAssignment: {
      findMany: vi.fn(async () => s.unreturnedAssets),
    },
    meeting: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({
        id: "mtg-1",
        ...data,
        startTime: data.startTime,
        endTime: data.endTime,
        attendees: (data.attendees?.create || []).map((a: any, idx: number) => ({
          id: `att-${idx}`,
          meetingId: "mtg-1",
          employeeId: a.employeeId,
          rsvpStatus: a.rsvpStatus,
          attendanceStatus: a.attendanceStatus,
        })),
        minutes: [],
      })),
    },
    providentFundRecord: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
    },
    wfhRequest: {
      findMany: vi.fn(async (args: any) => {
        s.events.push(`wfh.findMany:${JSON.stringify(args?.where || {})}`);
        return [
          {
            id: "wfh-1",
            tenantId: "t-1",
            employeeId: "emp-a",
            status: "pending",
            employee: {
              id: "emp-a",
              employeeCode: "TSV007",
              firstName: "Sarah",
              lastName: "Connor",
              email: "emp.a@acme.com",
            },
          },
        ];
      }),
      count: vi.fn(async () => 1),
    },
    disciplinaryAppeal: {
      findMany: vi.fn(async (args: any) => {
        s.events.push(`appeals.findMany:${JSON.stringify(args?.where || {})}`);
        return [];
      }),
      create: vi.fn(async ({ data }: any) => ({ id: "app-1", ...data })),
    },
    disciplinaryWarning: {
      findMany: vi.fn(async (args: any) => {
        s.events.push(`warnings.findMany:${JSON.stringify(args?.where || {})}`);
        return s.warnings;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        return s.warnings.find((w) => w.id === where?.id && w.tenantId === where?.tenantId) || null;
      }),
    },
    employeeExit: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (!s.exitRecord) return null;
        if (where?.id && s.exitRecord.id !== where.id) return null;
        if (where?.tenantId && s.exitRecord.tenantId !== where.tenantId) return null;
        if (where?.status?.notIn && where.status.notIn.includes(s.exitRecord.status)) return null;
        return s.exitRecord;
      }),
      create: vi.fn(async ({ data }: any) => ({ id: "exit-new-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ ...(s.exitRecord || {}), id: where.id, ...data })),
    },
    exitChecklistItem: {
      count: vi.fn(async () => 0),
      createMany: vi.fn(async ({ data }: any) => {
        s.events.push(`exitChecklist.createMany:${data.length}`);
        return { count: data.length };
      }),
      findMany: vi.fn(async () =>
        Array.from({ length: 7 }, (_, i) => ({
          id: `chk-${i + 1}`,
          exitId: "exit-new-1",
          department: i < 2 ? "IT" : i < 4 ? "Finance" : i < 6 ? "HR" : "Admin",
          title: `Clearance item ${i + 1}`,
          isCompleted: false,
        }))
      ),
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.id === "chk-valid" && where?.exitId === "exit-1") {
          return { id: "chk-valid", exitId: "exit-1" };
        }
        return null;
      }),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    employeeTransfer: {
      create: vi.fn(async ({ data }: any) => ({ id: "trf-1", ...data })),
    },
    designation: {
      findFirst: vi.fn(async ({ where }: any) =>
        where?.id === "des-target" ? { id: "des-target", name: "Staff Engineer" } : null
      ),
    },
    workflowDefinition: {
      findFirst: vi.fn(async () => null),
    },
    approvalRequest: {
      create: vi.fn(async ({ data }: any) => ({ id: "apr-1", ...data })),
    },
    employeeEvent: {
      create: vi.fn(async ({ data }: any) => ({ id: "ev-1", ...data })),
    },
    employeeLifecycleEvent: {
      create: vi.fn(async ({ data }: any) => ({ id: "ev-1", ...data })),
    },
    payrollRun: {
      findFirst: vi.fn(async ({ where }: any) =>
        where?.id === "run-1" && where?.tenantId === "t-1"
          ? { id: "run-1", tenantId: "t-1", approvalStatus: "pending" }
          : null
      ),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    payslip: {
      findMany: vi.fn(async (args: any) => {
        s.events.push(`payslip.findMany:${JSON.stringify(args?.where || {})}`);
        return [];
      }),
      findUnique: vi.fn(async () => ({
        id: "ps-draft",
        employeeId: "emp-a",
        isPublished: false,
      })),
    },
    attendance: {
      findUnique: vi.fn(async ({ where }: any) => {
        const d = where?.tenantId_employeeId_date?.date;
        const todayUtc = new Date();
        const todayStr = `${todayUtc.getUTCFullYear()}-${String(todayUtc.getUTCMonth() + 1).padStart(2, "0")}-${String(todayUtc.getUTCDate()).padStart(2, "0")}`;
        const queriedStr = d ? new Date(d).toISOString().slice(0, 10) : todayStr;
        if (queriedStr === todayStr) return s.todayAttendance;
        return s.yesterdayAttendance;
      }),
      findFirst: vi.fn(async () => s.todayAttendance),
    },
    attendancePolicy: {
      findFirst: vi.fn(async () => ({ name: "Default", graceMinutes: 15, halfDayHours: 4, fullDayHours: 8 })),
    },
    attendanceMonthLock: {
      findUnique: vi.fn(async () => null),
    },
    shiftDefinition: {
      findFirst: vi.fn(async () => ({ id: "sh-1", name: "General Shift", startTime: "09:30", endTime: "18:30" })),
    },
    shiftRoster: {
      findUnique: vi.fn(async ({ where }: any) => {
        const empId = where?.tenantId_employeeId_rosterDate?.employeeId;
        if (empId === "emp-a") return { id: "ros-a", employeeId: "emp-a", shiftId: "shift-morning" };
        if (empId === "emp-b") return { id: "ros-b", employeeId: "emp-b", shiftId: "shift-evening" };
        return null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        s.events.push(`shiftRoster.update:${where.id}->${data.shiftId}`);
        return { id: where.id, ...data };
      }),
      upsert: vi.fn(async () => ({ id: "ros-1" })),
    },
    shiftSwapRequest: {
      findFirst: vi.fn(async () => s.shiftSwap),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    leaveRequest: {
      findFirst: vi.fn(async () => null),
    },
    setting: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      upsert: vi.fn(async () => ({})),
    },
    preboardingCase: {
      findFirst: vi.fn(async ({ where }: any) =>
        where?.id === "pb-1"
          ? {
              id: "pb-1",
              tenantId: "t-1",
              candidateName: "Anita Roy",
              candidateEmail: "new.hire@acme.com",
              candidatePhone: "+919999999999",
              designationTitle: "Software Engineer",
              departmentId: "dept-1",
              branchId: "br-1",
              employmentType: "full_time",
              joiningDate: new Date("2027-01-10"),
              annualCtc: 1200000,
              status: "verified",
              convertedEmployeeId: null,
              personalDetailsJson: {},
              kycProfileJson: {},
              documents: [],
              checks: [],
            }
          : null
      ),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    employeeSalaryAssignment: {
      create: vi.fn(async ({ data }: any) => ({ id: "sal-1", ...data })),
    },
  };

  return {
    state: s,
    mockDb: dbOps,
    mockAuditLog,
    mockAuditLogMutation,
    mockAuditRecord,
    mockOutboxCreate,
    mockOutboxPublish,
    mockVerifyOtpCode,
    mockInvalidateAuthCache,
    mockHashPassword,
    mockProvisionEmployeeUser,
    mockServePayslipPdf,
    mockServePayslipExcel,
    mockLeaveDecide,
    mockLeaveSyncAccruals,
    mockAttendanceDecideReg,
  };
});

// Mock core infra modules
vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vi.mock("../prisma.js", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockDb }));
vi.mock("../context/tenant-context.js", () => ({ getTenantDb: () => mockDb }));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware.js", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    next();
  },
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!state.user) return res.status(401).json({ error: "Unauthorized" });
    req.user = state.user;
    next();
  },
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) => {
    const userRoles = (req.user?.roles || []).map((r: string) => r.toLowerCase());
    if (roles.some((r) => userRoles.includes(r.toLowerCase()))) return next();
    return res.status(403).json({ error: "Forbidden" });
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
  requireSuperAdmin: (_req: any, _res: any, next: any) => next(),
  invalidateAuthCache: mockInvalidateAuthCache,
}));
vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!state.user) return res.status(401).json({ error: "Unauthorized" });
    req.user = state.user;
    next();
  },
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) => {
    const userRoles = (req.user?.roles || []).map((r: string) => r.toLowerCase());
    if (roles.some((r) => userRoles.includes(r.toLowerCase()))) return next();
    return res.status(403).json({ error: "Forbidden" });
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
  requireSuperAdmin: (_req: any, _res: any, next: any) => next(),
  invalidateAuthCache: mockInvalidateAuthCache,
}));
vi.mock("../middleware/addons", () => ({ requireAddon: () => (_req: any, _res: any, next: any) => next() }));
vi.mock("../middleware/entitlements", () => ({
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/limits", () => ({ requireWithinLimit: () => (_req: any, _res: any, next: any) => next() }));
vi.mock("../middleware/validate.middleware", () => ({ validateBody: () => (_req: any, _res: any, next: any) => next() }));
vi.mock("../middleware/idempotency.middleware", () => ({ enforceIdempotency: (_req: any, _res: any, next: any) => next() }));
vi.mock("../services/audit.service", () => ({
  AuditService: { log: mockAuditLog, logMutation: mockAuditLogMutation, record: mockAuditRecord },
}));
vi.mock("../services/audit.service.js", () => ({
  AuditService: { log: mockAuditLog, logMutation: mockAuditLogMutation, record: mockAuditRecord },
}));
vi.mock("../services/outbox.service", () => ({
  OutboxService: { createOutboxEvent: mockOutboxCreate, createEvent: mockOutboxCreate, publish: mockOutboxPublish },
}));
vi.mock("../services/outbox.service.js", () => ({
  OutboxService: { createOutboxEvent: mockOutboxCreate, createEvent: mockOutboxCreate, publish: mockOutboxPublish },
}));
vi.mock("../services/notification.service", () => ({
  NotificationService: { createNotification: vi.fn(async () => ({})), sendNotification: vi.fn(async () => ({})) },
}));
vi.mock("../services/notification.service.js", () => ({
  NotificationService: { createNotification: vi.fn(async () => ({})), sendNotification: vi.fn(async () => ({})) },
}));
vi.mock("../lib/otp", () => ({ verifyOtpCode: mockVerifyOtpCode }));
vi.mock("../lib/password-worker-pool", () => ({ hashPasswordQueued: mockHashPassword }));
vi.mock("../lib/auth-helpers", () => ({ provisionEmployeeUser: mockProvisionEmployeeUser }));
vi.mock("../services/employee-system-id.service", () => ({
  EmployeeSystemIdService: { generateSystemId: vi.fn(async () => "SYS-001") },
}));
vi.mock("../lib/calendar-auth.js", () => ({
  resolveCalendarActor: vi.fn(async (req: any) => {
    const roles = (req.user?.roles || []).map((r: string) => r.toLowerCase());
    return {
      userId: req.user?.userId,
      tenantId: req.user?.tenantId,
      roles,
      isAdminOrHrAdmin: roles.some((r: string) => ["hr_admin", "hr_manager", "admin", "tenant_admin", "super_admin"].includes(r)),
      isExplicitlyDenied: () => false,
    };
  }),
}));
vi.mock("../services/video-conferencing/conferencing-rbac.service.js", () => ({
  ConferencingRbacService: {
    extractActor: (req: any) => ({ userId: req.user?.userId, roles: req.user?.roles || [] }),
    hasPermission: () => true,
  },
}));
vi.mock("../socket", () => ({ getIO: () => null, broadcastToTenant: vi.fn() }));
vi.mock("../socket.js", () => ({ getIO: () => null, broadcastToTenant: vi.fn() }));
vi.mock("../routes/hr-payroll.routes", () => ({
  servePayslipPdf: mockServePayslipPdf,
  servePayslipExcel: mockServePayslipExcel,
}));

// Helper HTTP runner
async function requestApp(app: express.Express, method: string, path: string, body?: any) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, body: json };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const PLAIN_EMP_A = { userId: "u-emp-a", id: "u-emp-a", tenantId: "t-1", email: "emp.a@acme.com", roles: ["employee"], permissions: ["hrm.attendance.view"] };
const PLAIN_EMP_B = { userId: "u-emp-b", id: "u-emp-b", tenantId: "t-1", email: "emp.b@acme.com", roles: ["employee"], permissions: ["hrm.attendance.view"] };
const HR_ADMIN = { userId: "u-hr", id: "u-hr", tenantId: "t-1", email: "hr@acme.com", roles: ["hr_admin", "hr_manager"], permissions: ["*"] };

describe("Phase 0 HR Flows Remediation Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.user = HR_ADMIN;
    state.txDepth = 0;
    state.events = [];
    state.twoFactorUser = { id: "u-hr", twoFactorEnabled: false, twoFactorSecret: null };
    state.enrollment = null;
    state.onboarding = null;
    state.onboardingTask = null;
    state.exitRecord = null;
    state.unreturnedAssets = [];
    state.todayAttendance = null;
    state.yesterdayAttendance = null;
    state.shiftSwap = null;
    state.warnings = [];
    mockVerifyOtpCode.mockResolvedValue({ valid: false, error: "OTP not found or expired." });
  });

  // -------------------------------------------------------------------------
  // M-P0-02: Remove allowReads: true & Guard HR Read Endpoints + Meetings attendeeIds
  // -------------------------------------------------------------------------
  describe("M-P0-02: HR RBAC read lockdown & HR Meetings attendeeIds", () => {
    it("blocks plain employee (403) across HR recruitment, performance, training, documents, assets, meetings & provident funds while allowing non-PII ESS lookups", async () => {
      const { hrRecruitmentRouter } = await import("../routes/hr-recruitment.routes");
      const { hrPerformanceRouter } = await import("../routes/hr-performance.routes");
      const { hrTrainingRouter } = await import("../routes/hr-training.routes");
      const { hrDocumentsRouter } = await import("../routes/hr-documents.routes");
      const { assetsRouter } = await import("../routes/assets.routes");
      const { hrMeetingsRouter } = await import("../routes/hr-meetings.routes");
      const { providentFundRouter } = await import("../routes/hrm-extensions.routes");

      const app = express();
      app.use(express.json());
      app.use("/api/hr/recruitment", hrRecruitmentRouter);
      app.use("/api/hr/performance", hrPerformanceRouter);
      app.use("/api/hr/training", hrTrainingRouter);
      app.use("/api/hr/documents", hrDocumentsRouter);
      app.use("/api/assets", assetsRouter);
      app.use("/api/hr/meetings", hrMeetingsRouter);
      app.use("/api/provident-funds", providentFundRouter);

      state.user = PLAIN_EMP_A;

      for (const path of [
        "/api/hr/recruitment/candidates",
        "/api/hr/recruitment/offers",
        "/api/hr/recruitment/candidate-onboarding",
        "/api/hr/performance/reviews",
        "/api/hr/performance/pip",
        "/api/hr/training/employee-trainings",
        "/api/hr/documents",
        "/api/hr/documents/contracts",
        "/api/assets/disposals",
        "/api/hr/meetings",
        "/api/provident-funds",
      ]) {
        const res = await requestApp(app, "GET", path);
        expect(res.status, `Expected 403 for plain employee on ${path}`).toBe(403);
      }

      // Legitimate non-PII ESS lookups stay accessible
      expect((await requestApp(app, "GET", "/api/hr/performance/cycles")).status).toBe(200);
      expect((await requestApp(app, "GET", "/api/hr/performance/indicators")).status).toBe(200);
      expect((await requestApp(app, "GET", "/api/hr/recruitment/interview-rounds")).status).toBe(200);

      // HR Admin retains full access + in-person meeting creation persists attendeeIds
      state.user = HR_ADMIN;
      expect((await requestApp(app, "GET", "/api/hr/meetings")).status).toBe(200);
      expect((await requestApp(app, "GET", "/api/provident-funds")).status).toBe(200);

      const mtgRes = await requestApp(app, "POST", "/api/hr/meetings", {
        title: "Townhall",
        organizerId: "emp-hr",
        mode: "in_person",
        attendeeIds: ["emp-a", "emp-b"],
      });
      expect(mtgRes.status).toBe(201);
      expect(mtgRes.body.attendeesCount).toBe(2);
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-05, M-P0-10, M-P0-16: figma-suite & masterhrms-suite-bridges
  // -------------------------------------------------------------------------
  describe("M-P0-05, M-P0-10 & M-P0-16: Unified Inbox RBAC/delegation, 2FA hardening & Disciplinary Appeals", () => {
    it("blocks plain employee on unified inbox, sourcing, and agents, and rejects unknown source with 400", async () => {
      const { figmaSuiteRouter } = await import("../routes/figma-suite.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/v1/figma-suite", figmaSuiteRouter);

      state.user = PLAIN_EMP_A;
      expect((await requestApp(app, "GET", "/api/v1/figma-suite/inbox/unified")).status).toBe(403);
      expect((await requestApp(app, "POST", "/api/v1/figma-suite/sourcing/collections", { name: "x" })).status).toBe(403);
      expect((await requestApp(app, "GET", "/api/v1/figma-suite/agents/overview")).status).toBe(403);

      state.user = HR_ADMIN;
      const unknownRes = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/unknown_noop/123/decision", {
        action: "approve",
      });
      expect(unknownRes.status).toBe(400);
      expect(unknownRes.body.code).toBe("INVALID_APPROVAL_SOURCE");
    });

    it("delegates leave, regularization, and shift_swap decisions to domain logic instead of bare updateMany", async () => {
      const { LeaveService } = await import("../services/leave.service");
      const { AttendanceService } = await import("../services/attendance.service");
      const leaveSpy = vi.spyOn(LeaveService, "decideApplication").mockImplementation(mockLeaveDecide as any);
      const regSpy = vi.spyOn(AttendanceService, "decideRegularization").mockImplementation(mockAttendanceDecideReg as any);

      const { figmaSuiteRouter } = await import("../routes/figma-suite.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/v1/figma-suite", figmaSuiteRouter);

      state.user = HR_ADMIN;

      const leaveRes = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/leave/lv-1/decision", { action: "approve" });
      expect(leaveRes.status).toBe(200);
      expect(leaveSpy).toHaveBeenCalledTimes(1);

      const regRes = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/regularization/reg-1/decision", { action: "approve" });
      expect(regRes.status).toBe(200);
      expect(regSpy).toHaveBeenCalledTimes(1);

      // Pending peer shift swap must be blocked with 409
      state.shiftSwap = { id: "sw-1", tenantId: "t-1", status: "pending_peer", requesterEmployeeId: "emp-a", targetEmployeeId: "emp-b", shiftDate: new Date("2026-12-23") };
      const peerBlocked = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/shift_swap/sw-1/decision", { action: "approve" });
      expect(peerBlocked.status).toBe(409);

      // Accepted peer shift swap atomically swaps both rosters
      state.shiftSwap.status = "pending_manager";
      const swapRes = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/shift_swap/sw-1/decision", { action: "approve" });
      expect(swapRes.status).toBe(200);
      expect(state.events).toContain("shiftRoster.update:ros-a->shift-evening");
      expect(state.events).toContain("shiftRoster.update:ros-b->shift-morning");

      leaveSpy.mockRestore();
      regSpy.mockRestore();
    });

    it("M-P0-10: rejects hardcoded 000000 and unverified non-2FA users on payroll submit-2fa without fraudulent audit log", async () => {
      const { figmaSuiteRouter } = await import("../routes/figma-suite.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/v1/figma-suite", figmaSuiteRouter);
      state.user = HR_ADMIN;

      const zeroRes = await requestApp(app, "POST", "/api/v1/figma-suite/payroll/runs/run-1/submit-2fa", { code: "000000" });
      expect(zeroRes.status).toBe(400);
      expect(mockAuditLog).not.toHaveBeenCalled();

      // twoFactorEnabled = false, Email OTP invalid -> MUST reject 403 and NEVER log twoFactorVerified: true
      const unverifiedRes = await requestApp(app, "POST", "/api/v1/figma-suite/payroll/runs/run-1/submit-2fa", { code: "123456" });
      expect(unverifiedRes.status).toBe(403);
      expect(mockAuditLog).not.toHaveBeenCalled();

      // Valid verified Email OTP succeeds and logs verificationMethod: "email_otp"
      mockVerifyOtpCode.mockResolvedValueOnce({ valid: true });
      const okRes = await requestApp(app, "POST", "/api/v1/figma-suite/payroll/runs/run-1/submit-2fa", { code: "654321" });
      expect(okRes.status).toBe(200);
      expect(okRes.body.twoFactorVerified).toBe(true);
      expect(okRes.body.verificationMethod).toBe("email_otp");
      expect(mockAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "PAYROLL_2FA_SUBMITTED",
          details: expect.objectContaining({ twoFactorVerified: true, verificationMethod: "email_otp" }),
        })
      );
    });

    it("M-P0-05: scopes GET /disciplinary/appeals to caller employee and validates warningId ownership on POST", async () => {
      const { masterhrmsSuiteBridgesRouter } = await import("../routes/masterhrms-suite-bridges.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/v1/masterhrms-suite", masterhrmsSuiteBridgesRouter);

      state.warnings = [
        { id: "warn-a", tenantId: "t-1", employeeId: "emp-a", subject: "Attendance Notice" },
        { id: "warn-b", tenantId: "t-1", employeeId: "emp-b", subject: "Other Notice" },
      ];
      state.user = PLAIN_EMP_A;

      const getRes = await requestApp(app, "GET", "/api/v1/masterhrms-suite/disciplinary/appeals");
      expect(getRes.status).toBe(200);
      expect(state.events.some((e) => e.includes('appeals.findMany:{"tenantId":"t-1","employeeId":"emp-a"}'))).toBe(true);

      // Bogus warningId -> 404
      const bogusRes = await requestApp(app, "POST", "/api/v1/masterhrms-suite/disciplinary/appeals", {
        warningId: "nonexistent",
        reason: "Bogus",
      });
      expect(bogusRes.status).toBe(404);

      // Foreign warningId belonging to emp-b -> 403
      const foreignRes = await requestApp(app, "POST", "/api/v1/masterhrms-suite/disciplinary/appeals", {
        warningId: "warn-b",
        reason: "Foreign appeal attempt",
      });
      expect(foreignRes.status).toBe(403);

      // Own warningId -> 201
      const ownRes = await requestApp(app, "POST", "/api/v1/masterhrms-suite/disciplinary/appeals", {
        warningId: "warn-a",
        reason: "Clarification provided",
      });
      expect(ownRes.status).toBe(201);
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-06 & M-P0-26: Training IDOR/PII, Programs name, Onboarding task ownership
  // -------------------------------------------------------------------------
  describe("M-P0-06 & M-P0-26: Training IDOR/DTO, Programs name & Onboarding ownership", () => {
    it("blocks cross-employee progress IDOR, blocks self-scoring/PII leak, and includes name on /me/training/programs", async () => {
      const { meTrainingRouter } = await import("../routes/me-training.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/me/training", meTrainingRouter);

      state.enrollment = {
        id: "enr-a",
        tenantId: "t-1",
        employeeId: "emp-a",
        progressPercent: 10,
        score: null,
        status: "in_progress",
        certificateId: null,
        certifiedAt: null,
        course: { id: "crs-1", title: "Security", passingScore: 80 },
      };

      // Employee B cannot update Employee A's enrollment
      state.user = PLAIN_EMP_B;
      const idorRes = await requestApp(app, "PATCH", "/api/me/training/trainings/enr-a/progress", {
        progress: 100,
        score: 99,
      });
      expect(idorRes.status).toBe(403);

      // Employee A updates own progress: score ignored, no auto-cert, zero PAN/bank/salary leaked
      state.user = PLAIN_EMP_A;
      const ownRes = await requestApp(app, "PATCH", "/api/me/training/trainings/enr-a/progress", {
        progress: 100,
        score: 99,
      });
      expect(ownRes.status).toBe(200);
      expect(ownRes.body.score).toBeNull();
      expect(ownRes.body.certificateId).toBeNull();
      expect(ownRes.body.employee.pan).toBeUndefined();
      expect(ownRes.body.employee.bankAccount).toBeUndefined();
      expect(ownRes.body.employee.salary).toBeUndefined();

      // M-P0-26: /me/training/programs always returns `name` alongside `title`
      const progRes = await requestApp(app, "GET", "/api/me/training/programs");
      expect(progRes.status).toBe(200);
      expect(progRes.body.length).toBe(2);
      expect(progRes.body[0].name).toBe("Security Essentials");
      expect(() => progRes.body.sort((a: any, b: any) => a.name.localeCompare(b.name))).not.toThrow();
    });

    it("enforces onboarding task ownership and blocks non-HR users from marking tasks verified", async () => {
      const { hrRecruitmentRouter } = await import("../routes/hr-recruitment.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/hr/recruitment", hrRecruitmentRouter);

      state.onboarding = {
        id: "onb-1",
        tenantId: "t-1",
        buddyId: "emp-a",
        hrOwnerId: null,
        status: "pending",
        candidate: { id: "cand-1", email: "new.candidate@acme.com" },
      };
      state.onboardingTask = { id: "tsk-1", onboardingId: "onb-1", tenantId: "t-1", status: "pending", isMandatory: true };

      // Unassigned Employee B -> 403
      state.user = PLAIN_EMP_B;
      const foreignRes = await requestApp(app, "PUT", "/api/hr/recruitment/candidate-onboarding/onb-1/tasks/tsk-1", {
        status: "submitted",
      });
      expect(foreignRes.status).toBe(403);

      // Assigned buddy Employee A trying to set `verified` -> 403
      state.user = PLAIN_EMP_A;
      const verifyBlocked = await requestApp(app, "PUT", "/api/hr/recruitment/candidate-onboarding/onb-1/tasks/tsk-1", {
        status: "verified",
      });
      expect(verifyBlocked.status).toBe(403);
      expect(verifyBlocked.body.code).toBe("HR_VERIFICATION_REQUIRED");

      // Assigned buddy setting `submitted` -> 200
      const submitOk = await requestApp(app, "PUT", "/api/hr/recruitment/candidate-onboarding/onb-1/tasks/tsk-1", {
        status: "submitted",
      });
      expect(submitOk.status).toBe(200);
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-07, M-P0-28, M-P0-29, M-P0-30: Lifecycle, Resignation, Exit & Transfer
  // -------------------------------------------------------------------------
  describe("M-P0-07, M-P0-28, M-P0-29 & M-P0-30: Lifecycle & Exit hard gates", () => {
    it("prevents cross-tenant IDOR on review & checklist update, seeds checklist on HR exits, and gates finalizeExit", async () => {
      const { hrLifecycleRouter } = await import("../routes/hr-lifecycle.routes");
      const { LifecycleService } = await import("../services/lifecycle.service");
      const app = express();
      app.use(express.json());
      app.use("/api/v1/hr/lifecycle", hrLifecycleRouter);
      state.user = HR_ADMIN;

      // Missing/cross-tenant exit -> 404
      state.exitRecord = null;
      expect((await requestApp(app, "PUT", "/api/v1/hr/lifecycle/resignations/foreign-id/review", { status: "approved" })).status).toBe(404);
      expect((await requestApp(app, "PUT", "/api/v1/hr/lifecycle/exits/foreign-id/checklist/chk-1", { isCompleted: true })).status).toBe(404);

      // HR-created resignation auto-seeds 7 checklist items
      const hrResig = await requestApp(app, "POST", "/api/v1/hr/lifecycle/resignations", {
        employeeId: "emp-a",
        resignationDate: "2026-12-22",
        reason: "Personal reasons",
      });
      expect(hrResig.status).toBe(201);
      expect(hrResig.body.checklists.length).toBe(7);

      // finalizeExit fails 409 if clearances incomplete
      state.exitRecord = {
        id: "exit-1",
        tenantId: "t-1",
        employeeId: "emp-a",
        exitCode: "EXIT-1",
        status: "serving_notice",
        fnfSettlementStatus: "pending",
        fnfSettledAt: null,
        employee: { id: "emp-a", userId: "u-emp-a", status: "active" },
        checklists: [{ id: "chk-1", isCompleted: false }],
      };
      await expect(LifecycleService.finalizeExit("t-1", "u-hr", "exit-1")).rejects.toMatchObject({
        statusCode: 409,
        code: "CLEARANCE_INCOMPLETE",
      });

      // finalizeExit fails 409 if unreturned assets remain
      state.exitRecord.checklists = [{ id: "chk-1", isCompleted: true }];
      state.unreturnedAssets = [{ id: "asg-1", asset: { name: "MacBook", assetTag: "MBP-1" } }];
      await expect(LifecycleService.finalizeExit("t-1", "u-hr", "exit-1")).rejects.toMatchObject({
        statusCode: 409,
        code: "UNRETURNED_ASSETS",
      });

      // When cleared & 0 assets: succeeds, revokes DeviceSession & auth cache, and does NOT falsely stamp fnfSettledAt!
      state.unreturnedAssets = [];
      const finalized = await LifecycleService.finalizeExit("t-1", "u-hr", "exit-1");
      expect(finalized.status).toBe("completed");
      expect(finalized.fnfSettledAt).toBeNull();
      expect(mockDb.deviceSession.updateMany).toHaveBeenCalled();
      expect(mockInvalidateAuthCache).toHaveBeenCalledWith("u-emp-a");
    });

    it("M-P0-28/29/30: accepts lastWorkingDay, validates cleanly, maps isCompleted -> cleared, excludes withdrawn exits, and persists transfer fields", async () => {
      const { meLifecycleRouter } = await import("../routes/me-lifecycle.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/me/lifecycle", meLifecycleRouter);
      state.user = PLAIN_EMP_A;

      // Missing reason returns clean 400 (never 500 Prisma trace)
      const badResig = await requestApp(app, "POST", "/api/me/lifecycle/resignation", { lastWorkingDay: "2027-01-25" });
      expect(badResig.status).toBe(400);

      // Accepting lastWorkingDay alias works cleanly (201) and seeds 7 items
      const okResig = await requestApp(app, "POST", "/api/me/lifecycle/resignation", {
        resignationDate: "2026-12-22",
        lastWorkingDay: "2027-01-25",
        reason: "Relocation",
      });
      expect(okResig.status).toBe(201);
      expect(okResig.body.checklists.length).toBe(7);

      // GET /exit maps isCompleted -> cleared & computes isCleared accurately
      state.exitRecord = {
        id: "exit-1",
        tenantId: "t-1",
        employeeId: "emp-a",
        status: "serving_notice",
        resignationDate: new Date("2026-12-22"),
        lastWorkingDay: new Date("2027-01-25"),
        reason: "Relocation",
        checklists: [
          { id: "c1", department: "IT", title: "Return laptop", isCompleted: true, completedBy: "hr@acme.com" },
          { id: "c2", department: "HR", title: "Exit interview", isCompleted: true, completedBy: "hr@acme.com" },
        ],
      };
      const exitRes = await requestApp(app, "GET", "/api/me/lifecycle/exit");
      expect(exitRes.status).toBe(200);
      expect(exitRes.body.isCleared).toBe(true);
      expect(exitRes.body.clearanceTasks[0].status).toBe("cleared");
      expect(exitRes.body.clearanceTasks[0].title).toBe("Return laptop");

      // Withdrawn resignation excluded from active /exit
      state.exitRecord.status = "withdrawn";
      const withdrawnExitRes = await requestApp(app, "GET", "/api/me/lifecycle/exit");
      expect(withdrawnExitRes.status).toBe(200);
      expect(withdrawnExitRes.body).toBeNull();

      // M-P0-30: transfer request persists effectiveDate, toDeptId/toDepartmentId, toDesignationId, notes, documentUrl
      const trfRes = await requestApp(app, "POST", "/api/me/lifecycle/transfers/request", {
        toDepartmentId: "dept-2",
        toDesignationId: "des-target",
        effectiveDate: "2027-02-01",
        reason: "Growth",
        notes: "Agreed with VP",
        documentUrl: "https://cdn.acme.com/transfer.pdf",
      });
      expect(trfRes.status).toBe(201);
      expect(new Date(trfRes.body.effectiveDate).toISOString().slice(0, 10)).toBe("2027-02-01");
      expect(trfRes.body.toDeptId).toBe("dept-2");
      expect(trfRes.body.toDesignationId).toBe("des-target");
      expect(trfRes.body.notes).toBe("Agreed with VP");
      expect(trfRes.body.documentUrl).toBe("https://cdn.acme.com/transfer.pdf");
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-21 & M-P0-24: Employee tx order/error sanitization & Performance validation
  // -------------------------------------------------------------------------
  describe("M-P0-21 & M-P0-24: Employee tx optimization & Performance 400 validation", () => {
    it("hashes password before $transaction, batches metadata after commit, and sanitizes Prisma path errors", async () => {
      const { EmployeeService } = await import("../services/employee.service");
      await EmployeeService.createEmployeeAtomic("t-1", "u-hr", {
        firstName: "New",
        lastName: "Hire",
        email: "new.hire@acme.com",
        employeeCode: "EMP-NEW-1",
        password: "StrongPassword!1",
        country: "India",
      });

      const hashIdx = state.events.indexOf("hashPassword(txDepth=0)");
      const txStartIdx = state.events.indexOf("tx:start");
      const txEndIdx = state.events.indexOf("tx:end");
      const metaIdx = state.events.indexOf("customField.findMany(txDepth=0)");
      expect(hashIdx).toBeGreaterThanOrEqual(0);
      expect(hashIdx).toBeLessThan(txStartIdx);
      expect(metaIdx).toBeGreaterThan(txEndIdx);

      // Sanitize Prisma / Windows path errors on POST /api/hr/employees
      const spy = vi
        .spyOn(EmployeeService, "createEmployeeAtomic")
        .mockRejectedValueOnce(
          new Error("Invalid `tx.outbox.create()` invocation in C:\\Users\\TSV\\server\\src\\services\\outbox.service.ts:36:33 Transaction already closed")
        );
      const { hrEmployeesRouter } = await import("../routes/hr-employees.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/hr/employees", hrEmployeesRouter);
      state.user = HR_ADMIN;

      const errRes = await requestApp(app, "POST", "/api/hr/employees", { firstName: "A", lastName: "B", email: "a@b.com" });
      expect(errRes.status).toBe(500);
      expect(errRes.body.error).not.toContain("C:\\Users");
      expect(errRes.body.error).not.toContain("outbox.service.ts");
      spy.mockRestore();
    });

    it("M-P0-24: returns 400 cleanly on missing fields in PIP, self-review, and goal checkin", async () => {
      const { hrPerformanceRouter } = await import("../routes/hr-performance.routes");
      const { mePerformanceRouter } = await import("../routes/me-performance.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/v1/hr/performance", hrPerformanceRouter);
      app.use("/api/me/performance", mePerformanceRouter);

      state.user = HR_ADMIN;
      const pipRes = await requestApp(app, "POST", "/api/v1/hr/performance/pip", { employeeId: "emp-a" });
      expect(pipRes.status).toBe(400);
      expect(pipRes.body.code).toBe("VALIDATION_ERROR");

      state.user = PLAIN_EMP_A;
      const selfRevRes = await requestApp(app, "POST", "/api/me/performance/reviews/self", {});
      expect(selfRevRes.status).toBe(400);

      const checkinRes = await requestApp(app, "POST", "/api/me/performance/goals/checkin", {});
      expect(checkinRes.status).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-08, M-P0-11, M-P0-20, M-P0-31, M-P0-34, M-P0-35, M-P0-36
  // -------------------------------------------------------------------------
  describe("M-P0-08, M-P0-11, M-P0-20, M-P0-31, M-P0-34, M-P0-35 & M-P0-36", () => {
    it("M-P0-08: filters legacy /me/payslips to isPublished: true and passes publishedOnly: true on PDF download", async () => {
      const { employeeSelfServiceRouter } = await import("../routes/employee-self-service.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/v1/me", employeeSelfServiceRouter);
      state.user = PLAIN_EMP_A;

      const listRes = await requestApp(app, "GET", "/api/v1/me/payslips");
      expect(listRes.status).toBe(200);
      expect(state.events.some((e) => e.includes('payslip.findMany:{"employeeId":"emp-a","isPublished":true}'))).toBe(true);

      const pdfRes = await requestApp(app, "GET", "/api/v1/me/payslips/ps-draft/download/pdf");
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.body.opts).toEqual({ employeeId: "emp-a", publishedOnly: true });

      const detailRes = await requestApp(app, "GET", "/api/v1/me/payslips/ps-draft");
      expect(detailRes.status).toBe(404);
    });

    it("M-P0-11 & M-P0-20: rejects face-baseline:* tokens, rejects duplicate check-out, and unifies getTodayStatus", async () => {
      const { AttendanceService } = await import("../services/attendance.service");

      await expect(
        AttendanceService.recordPunch("t-1", "emp-a", {
          type: "check_in",
          verificationToken: "face-baseline:emp-a|live",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "SYNTHETIC_BIOMETRIC_TOKEN_REJECTED" });

      state.todayAttendance = {
        id: "att-1",
        date: new Date(),
        checkIn: new Date(Date.now() - 3600000),
        checkOut: new Date(Date.now() - 60000),
        status: "present",
      };
      await expect(
        AttendanceService.recordPunch("t-1", "emp-a", { type: "check_out" })
      ).rejects.toMatchObject({ statusCode: 400, code: "ALREADY_CHECKED_OUT" });

      // Stale 26h yesterday punch must NOT flip today's on_leave status to isCheckedIn: true
      state.todayAttendance = { id: "att-leave", date: new Date(), checkIn: null, checkOut: null, status: "on_leave" };
      state.yesterdayAttendance = {
        id: "att-stale",
        date: new Date(Date.now() - 86400000),
        checkIn: new Date(Date.now() - 26 * 3600000),
        checkOut: null,
        status: "late",
      };
      const status = await AttendanceService.getTodayStatus("t-1", "emp-a");
      expect(status.isCheckedIn).toBe(false);
      expect(status.status).toBe("on_leave");
    });

    it("M-P0-31: GET /api/wfh returns employee.email & employeeId and scopes non-HR callers strictly to self", async () => {
      const { wfhRouter } = await import("../routes/hrm-extensions.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/wfh", wfhRouter);
      state.user = PLAIN_EMP_A;

      const res = await requestApp(app, "GET", "/api/wfh");
      expect(res.status).toBe(200);
      expect(state.events.some((e) => e.includes('wfh.findMany:{"tenantId":"t-1","employeeId":"emp-a"}'))).toBe(true);
      expect(res.body.data[0].employee.email).toBe("emp.a@acme.com");
      expect(res.body.data[0].employee.employeeId).toBe("emp-a");
    });

    it("M-P0-34: wires HR document requests, filters /me/documents to published non-[Private], and serves /me/documents/letters", async () => {
      const { hrDocumentsRouter } = await import("../routes/hr-documents.routes");
      const { meDocumentsRouter } = await import("../routes/me-documents.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/hr/documents", hrDocumentsRouter);
      app.use("/api/me/documents", meDocumentsRouter);

      state.user = HR_ADMIN;
      const hrReqs = await requestApp(app, "GET", "/api/hr/documents/requests");
      expect(hrReqs.status).toBe(200);
      expect(hrReqs.body[0].letterType).toBe("BONAFIDE");

      const resolveRes = await requestApp(app, "PATCH", "/api/hr/documents/requests/dreq-1", { status: "ISSUED" });
      expect(resolveRes.status).toBe(200);
      expect(resolveRes.body.status).toBe("ISSUED");

      state.user = PLAIN_EMP_A;
      const meDocs = await requestApp(app, "GET", "/api/me/documents");
      expect(meDocs.status).toBe(200);
      expect(state.events.some((e) => e.includes('"status":"published"') && e.includes("[Private]"))).toBe(true);

      const meLetters = await requestApp(app, "GET", "/api/me/documents/letters");
      expect(meLetters.status).toBe(200);
      expect(meLetters.body[0].id).toBe("ltr-1");
    });

    it("M-P0-35: preboarding convert-to-employee provisions a real non-null userId", async () => {
      const { hrPreboardingRouter } = await import("../routes/preboarding-bgv.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/hr/preboarding", hrPreboardingRouter);
      state.user = HR_ADMIN;

      const res = await requestApp(app, "POST", "/api/hr/preboarding/cases/pb-1/convert-to-employee", {});
      expect(res.status).toBe(201);
      expect(mockProvisionEmployeeUser).toHaveBeenCalledTimes(1);
      expect(res.body.employee.userId).toBe("u-new-emp-001");
    });

    it("M-P0-36: LeaveService policy sanity validation normalizes contradictory Bereavement/Emergency noticeDays and Maternity maxConsecutiveDays", async () => {
      const { LeaveService } = await import("../services/leave.service");

      const ber = LeaveService.validateAndNormalizePolicyRules({
        code: "LPOL-BER-01",
        name: "Bereavement Leave Policy",
        leaveTypeName: "Bereavement Leave",
        noticeDays: 2,
        maxConsecutiveDays: 5,
      });
      expect(ber.noticeDays).toBe(0);
      expect(ber.warnings.length).toBeGreaterThan(0);

      const eme = LeaveService.validateAndNormalizePolicyRules({
        code: "LPOL-EME-01",
        name: "Emergency Leave Policy",
        leaveTypeName: "Emergency Leave",
        noticeDays: 2,
      });
      expect(eme.noticeDays).toBe(0);

      const mat = LeaveService.validateAndNormalizePolicyRules({
        code: "LPOL-MAT-01",
        name: "Maternity Leave Policy",
        leaveTypeName: "Maternity Leave",
        entitlementDays: 90,
        maxConsecutiveDays: 14,
      });
      expect(mat.maxConsecutiveDays).toBe(90);
      expect(mat.warnings.length).toBeGreaterThan(0);
    });
  });
});
