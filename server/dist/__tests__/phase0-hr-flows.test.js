"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockDb, mockAuditLog, mockAuditLogMutation, mockAuditRecord, mockOutboxCreate, mockOutboxPublish, mockVerifyOtpCode, mockInvalidateAuthCache, mockHashPassword, mockProvisionEmployeeUser, mockServePayslipPdf, mockServePayslipExcel, mockLeaveDecide, mockLeaveSyncAccruals, mockAttendanceDecideReg, } = vitest_1.vi.hoisted(() => {
    const s = {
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
    const mockAuditLog = vitest_1.vi.fn(async () => ({}));
    const mockAuditLogMutation = vitest_1.vi.fn(async () => ({}));
    const mockAuditRecord = vitest_1.vi.fn(async () => ({}));
    const mockOutboxCreate = vitest_1.vi.fn(async () => ({}));
    const mockOutboxPublish = vitest_1.vi.fn(async () => ({}));
    const mockVerifyOtpCode = vitest_1.vi.fn(async () => ({
        valid: false,
        error: "OTP not found or expired.",
    }));
    const mockInvalidateAuthCache = vitest_1.vi.fn();
    const mockHashPassword = vitest_1.vi.fn(async (pw) => {
        s.events.push(`hashPassword(txDepth=${s.txDepth})`);
        return `hashed:${pw}`;
    });
    const mockProvisionEmployeeUser = vitest_1.vi.fn(async (_tx, opts) => {
        s.events.push(`provisionUser(preHashed=${Boolean(opts?.preHashedPassword)})`);
        return "u-new-emp-001";
    });
    const mockServePayslipPdf = vitest_1.vi.fn(async (_req, res, opts) => {
        return res.status(200).json({ served: "pdf", opts: opts || null });
    });
    const mockServePayslipExcel = vitest_1.vi.fn(async (_req, res, opts) => {
        return res.status(200).json({ served: "excel", opts: opts || null });
    });
    const mockLeaveDecide = vitest_1.vi.fn(async () => ({ id: "lv-1", status: "approved" }));
    const mockLeaveSyncAccruals = vitest_1.vi.fn(async () => ({ synced: 1 }));
    const mockAttendanceDecideReg = vitest_1.vi.fn(async () => ({ id: "reg-1", status: "APPROVED" }));
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (fnOrArr) => {
            if (Array.isArray(fnOrArr))
                return Promise.all(fnOrArr);
            s.txDepth += 1;
            s.events.push("tx:start");
            try {
                return await fnOrArr(dbOps);
            }
            finally {
                s.events.push("tx:end");
                s.txDepth -= 1;
            }
        }),
        user: {
            findUnique: vitest_1.vi.fn(async () => s.twoFactorUser),
            findMany: vitest_1.vi.fn(async () => []),
            update: vitest_1.vi.fn(async () => ({ id: "u-1" })),
        },
        userRole: {
            deleteMany: vitest_1.vi.fn(async () => ({ count: 1 })),
            findMany: vitest_1.vi.fn(async () => []),
        },
        userRoleAssignment: {
            deleteMany: vitest_1.vi.fn(async () => ({ count: 1 })),
        },
        deviceSession: {
            updateMany: vitest_1.vi.fn(async () => ({ count: 2 })),
        },
        employee: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const lookupUserId = where?.userId ||
                    (Array.isArray(where?.OR) ? where.OR.find((c) => c?.userId)?.userId : undefined);
                const lookupEmail = where?.email ||
                    (Array.isArray(where?.OR) ? where.OR.find((c) => c?.email)?.email : undefined);
                if (lookupEmail === "new.hire@acme.com")
                    return null;
                if (where?.employeeCode === "EMP-NEW-1")
                    return null;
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
            findUnique: vitest_1.vi.fn(async ({ where }) => {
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
            findMany: vitest_1.vi.fn(async ({ where }) => {
                if (where?.id?.in) {
                    return where.id.in.map((id) => ({ id, firstName: "Emp", lastName: id }));
                }
                return [
                    { id: "emp-a", firstName: "Sarah", lastName: "Connor", employeeCode: "TSV007" },
                    { id: "emp-b", firstName: "Kavya", lastName: "Nair", employeeCode: "SWARM-901" },
                ];
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                s.events.push(`employee.create(txDepth=${s.txDepth})`);
                return {
                    id: "emp-created-1",
                    ...data,
                    department: { id: "dept-1", name: "Engineering" },
                    branch: { id: "br-1", name: "HQ", code: "HQ" },
                    designation: { id: "des-1", name: "Engineer" },
                };
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        customField: {
            findMany: vitest_1.vi.fn(async () => {
                s.events.push(`customField.findMany(txDepth=${s.txDepth})`);
                return [{ id: "cf-1", label: "systemId" }, { id: "cf-2", label: "country" }];
            }),
            createMany: vitest_1.vi.fn(async () => ({ count: 2 })),
        },
        customFieldValue: {
            findMany: vitest_1.vi.fn(async () => []),
            createMany: vitest_1.vi.fn(async () => {
                s.events.push(`customFieldValue.createMany(txDepth=${s.txDepth})`);
                return { count: 2 };
            }),
            update: vitest_1.vi.fn(async () => ({})),
        },
        jobCandidate: {
            findMany: vitest_1.vi.fn(async () => [{ id: "cand-1", fullName: "Secret Candidate", currentCtc: 2500000 }]),
            updateMany: vitest_1.vi.fn(async () => ({ count: 1 })),
        },
        candidateOffer: {
            findMany: vitest_1.vi.fn(async () => [{ id: "off-1", annualCtc: 2500000 }]),
            updateMany: vitest_1.vi.fn(async () => ({ count: 1 })),
        },
        candidateOnboarding: {
            findMany: vitest_1.vi.fn(async () => [{ id: "onb-1", offer: { annualCtc: 2500000 } }]),
            findFirst: vitest_1.vi.fn(async () => s.onboarding),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "onb-new", ...data })),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        candidateOnboardingTask: {
            findFirst: vitest_1.vi.fn(async () => s.onboardingTask),
            findMany: vitest_1.vi.fn(async () => (s.onboardingTask ? [s.onboardingTask] : [])),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        onboardingChecklistTemplate: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        interviewRound: {
            findMany: vitest_1.vi.fn(async () => [{ id: "rnd-1", name: "Technical Round" }]),
        },
        interviewRoundMaster: {
            findMany: vitest_1.vi.fn(async () => [{ id: "rnd-1", name: "Technical Round", sequence: 1, createdAt: new Date() }]),
        },
        jobPosting: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        okrCycle: {
            findMany: vitest_1.vi.fn(async () => [{ id: "cyc-1", name: "Q4 2026" }]),
            findFirst: vitest_1.vi.fn(async () => ({ id: "cyc-1" })),
        },
        performanceIndicator: {
            findMany: vitest_1.vi.fn(async () => [{ id: "ind-1", name: "Code Quality" }]),
        },
        okrReview: {
            findMany: vitest_1.vi.fn(async () => []),
            findFirst: vitest_1.vi.fn(async () => null),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "rev-1", ...data })),
        },
        performanceImprovementPlan: {
            findMany: vitest_1.vi.fn(async () => [{ id: "pip-1", reason: "Confidential PIP" }]),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "pip-new", ...data })),
        },
        courseEnrollment: {
            findMany: vitest_1.vi.fn(async () => []),
            findUnique: vitest_1.vi.fn(async () => s.enrollment),
            update: vitest_1.vi.fn(async ({ where, data, include }) => {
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
            findMany: vitest_1.vi.fn(async () => [
                { id: "crs-1", title: "Security Essentials", category: "Compliance" },
                { id: "crs-2", title: "Data Privacy 101", category: "Compliance" },
            ]),
        },
        companyDocument: {
            findMany: vitest_1.vi.fn(async (args) => {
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
            findFirst: vitest_1.vi.fn(async () => null),
            createMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        documentCategory: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        documentRequest: {
            findMany: vitest_1.vi.fn(async () => [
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
            findFirst: vitest_1.vi.fn(async ({ where }) => where?.id === "dreq-1" && where?.tenantId === "t-1"
                ? { id: "dreq-1", tenantId: "t-1", employeeId: "emp-a", status: "PENDING" }
                : null),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        generatedLetter: {
            findMany: vitest_1.vi.fn(async () => [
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
            findFirst: vitest_1.vi.fn(async ({ where }) => where?.id === "ltr-1" && where?.tenantId === "t-1"
                ? { id: "ltr-1", tenantId: "t-1", employeeId: "emp-a", title: "Bonafide Letter" }
                : null),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "ltr-new", ...data })),
        },
        assetDisposal: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        assetAssignment: {
            findMany: vitest_1.vi.fn(async () => s.unreturnedAssets),
        },
        meeting: {
            findMany: vitest_1.vi.fn(async () => []),
            create: vitest_1.vi.fn(async ({ data }) => ({
                id: "mtg-1",
                ...data,
                startTime: data.startTime,
                endTime: data.endTime,
                attendees: (data.attendees?.create || []).map((a, idx) => ({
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
            findMany: vitest_1.vi.fn(async () => []),
            count: vitest_1.vi.fn(async () => 0),
        },
        wfhRequest: {
            findMany: vitest_1.vi.fn(async (args) => {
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
            count: vitest_1.vi.fn(async () => 1),
        },
        disciplinaryAppeal: {
            findMany: vitest_1.vi.fn(async (args) => {
                s.events.push(`appeals.findMany:${JSON.stringify(args?.where || {})}`);
                return [];
            }),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "app-1", ...data })),
        },
        disciplinaryWarning: {
            findMany: vitest_1.vi.fn(async (args) => {
                s.events.push(`warnings.findMany:${JSON.stringify(args?.where || {})}`);
                return s.warnings;
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return s.warnings.find((w) => w.id === where?.id && w.tenantId === where?.tenantId) || null;
            }),
        },
        employeeExit: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (!s.exitRecord)
                    return null;
                if (where?.id && s.exitRecord.id !== where.id)
                    return null;
                if (where?.tenantId && s.exitRecord.tenantId !== where.tenantId)
                    return null;
                if (where?.status?.notIn && where.status.notIn.includes(s.exitRecord.status))
                    return null;
                return s.exitRecord;
            }),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "exit-new-1", ...data })),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ ...(s.exitRecord || {}), id: where.id, ...data })),
        },
        exitChecklistItem: {
            count: vitest_1.vi.fn(async () => 0),
            createMany: vitest_1.vi.fn(async ({ data }) => {
                s.events.push(`exitChecklist.createMany:${data.length}`);
                return { count: data.length };
            }),
            findMany: vitest_1.vi.fn(async () => Array.from({ length: 7 }, (_, i) => ({
                id: `chk-${i + 1}`,
                exitId: "exit-new-1",
                department: i < 2 ? "IT" : i < 4 ? "Finance" : i < 6 ? "HR" : "Admin",
                title: `Clearance item ${i + 1}`,
                isCompleted: false,
            }))),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (where?.id === "chk-valid" && where?.exitId === "exit-1") {
                    return { id: "chk-valid", exitId: "exit-1" };
                }
                return null;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        employeeTransfer: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "trf-1", ...data })),
        },
        designation: {
            findFirst: vitest_1.vi.fn(async ({ where }) => where?.id === "des-target" ? { id: "des-target", name: "Staff Engineer" } : null),
        },
        workflowDefinition: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        approvalRequest: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "apr-1", ...data })),
        },
        employeeEvent: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "ev-1", ...data })),
        },
        employeeLifecycleEvent: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "ev-1", ...data })),
        },
        payrollRun: {
            findFirst: vitest_1.vi.fn(async ({ where }) => where?.id === "run-1" && where?.tenantId === "t-1"
                ? { id: "run-1", tenantId: "t-1", approvalStatus: "pending" }
                : null),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        payslip: {
            findMany: vitest_1.vi.fn(async (args) => {
                s.events.push(`payslip.findMany:${JSON.stringify(args?.where || {})}`);
                return [];
            }),
            findUnique: vitest_1.vi.fn(async () => ({
                id: "ps-draft",
                employeeId: "emp-a",
                isPublished: false,
            })),
        },
        attendance: {
            findUnique: vitest_1.vi.fn(async ({ where }) => {
                const d = where?.tenantId_employeeId_date?.date;
                const todayUtc = new Date();
                const todayStr = `${todayUtc.getUTCFullYear()}-${String(todayUtc.getUTCMonth() + 1).padStart(2, "0")}-${String(todayUtc.getUTCDate()).padStart(2, "0")}`;
                const queriedStr = d ? new Date(d).toISOString().slice(0, 10) : todayStr;
                if (queriedStr === todayStr)
                    return s.todayAttendance;
                return s.yesterdayAttendance;
            }),
            findFirst: vitest_1.vi.fn(async () => s.todayAttendance),
        },
        attendancePolicy: {
            findFirst: vitest_1.vi.fn(async () => ({ name: "Default", graceMinutes: 15, halfDayHours: 4, fullDayHours: 8 })),
        },
        attendanceMonthLock: {
            findUnique: vitest_1.vi.fn(async () => null),
        },
        shiftDefinition: {
            findFirst: vitest_1.vi.fn(async () => ({ id: "sh-1", name: "General Shift", startTime: "09:30", endTime: "18:30" })),
        },
        shiftRoster: {
            findUnique: vitest_1.vi.fn(async ({ where }) => {
                const empId = where?.tenantId_employeeId_rosterDate?.employeeId;
                if (empId === "emp-a")
                    return { id: "ros-a", employeeId: "emp-a", shiftId: "shift-morning" };
                if (empId === "emp-b")
                    return { id: "ros-b", employeeId: "emp-b", shiftId: "shift-evening" };
                return null;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                s.events.push(`shiftRoster.update:${where.id}->${data.shiftId}`);
                return { id: where.id, ...data };
            }),
            upsert: vitest_1.vi.fn(async () => ({ id: "ros-1" })),
        },
        shiftSwapRequest: {
            findFirst: vitest_1.vi.fn(async () => s.shiftSwap),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        leaveRequest: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        setting: {
            findUnique: vitest_1.vi.fn(async () => null),
            findFirst: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => []),
            upsert: vitest_1.vi.fn(async () => ({})),
        },
        preboardingCase: {
            findFirst: vitest_1.vi.fn(async ({ where }) => where?.id === "pb-1"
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
                : null),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        employeeSalaryAssignment: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "sal-1", ...data })),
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
vitest_1.vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../prisma.js", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockDb }));
vitest_1.vi.mock("../context/tenant-context.js", () => ({ getTenantDb: () => mockDb }));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = req.user?.tenantId || "t-1";
        next();
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware.js", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = req.user?.tenantId || "t-1";
        next();
    },
}));
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!state.user)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = state.user;
        next();
    },
    requireRole: (...roles) => (req, res, next) => {
        const userRoles = (req.user?.roles || []).map((r) => r.toLowerCase());
        if (roles.some((r) => userRoles.includes(r.toLowerCase())))
            return next();
        return res.status(403).json({ error: "Forbidden" });
    },
    requirePermission: () => (_req, _res, next) => next(),
    requireSuperAdmin: (_req, _res, next) => next(),
    invalidateAuthCache: mockInvalidateAuthCache,
}));
vitest_1.vi.mock("../middleware/auth.js", () => ({
    requireAuth: (req, res, next) => {
        if (!state.user)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = state.user;
        next();
    },
    requireRole: (...roles) => (req, res, next) => {
        const userRoles = (req.user?.roles || []).map((r) => r.toLowerCase());
        if (roles.some((r) => userRoles.includes(r.toLowerCase())))
            return next();
        return res.status(403).json({ error: "Forbidden" });
    },
    requirePermission: () => (_req, _res, next) => next(),
    requireSuperAdmin: (_req, _res, next) => next(),
    invalidateAuthCache: mockInvalidateAuthCache,
}));
vitest_1.vi.mock("../middleware/addons", () => ({ requireAddon: () => (_req, _res, next) => next() }));
vitest_1.vi.mock("../middleware/entitlements", () => ({
    requireAddon: () => (_req, _res, next) => next(),
    requireEntitlement: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../middleware/limits", () => ({ requireWithinLimit: () => (_req, _res, next) => next() }));
vitest_1.vi.mock("../middleware/validate.middleware", () => ({ validateBody: () => (_req, _res, next) => next() }));
vitest_1.vi.mock("../middleware/idempotency.middleware", () => ({ enforceIdempotency: (_req, _res, next) => next() }));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: { log: mockAuditLog, logMutation: mockAuditLogMutation, record: mockAuditRecord },
}));
vitest_1.vi.mock("../services/audit.service.js", () => ({
    AuditService: { log: mockAuditLog, logMutation: mockAuditLogMutation, record: mockAuditRecord },
}));
vitest_1.vi.mock("../services/outbox.service", () => ({
    OutboxService: { createOutboxEvent: mockOutboxCreate, createEvent: mockOutboxCreate, publish: mockOutboxPublish },
}));
vitest_1.vi.mock("../services/outbox.service.js", () => ({
    OutboxService: { createOutboxEvent: mockOutboxCreate, createEvent: mockOutboxCreate, publish: mockOutboxPublish },
}));
vitest_1.vi.mock("../services/notification.service", () => ({
    NotificationService: { createNotification: vitest_1.vi.fn(async () => ({})), sendNotification: vitest_1.vi.fn(async () => ({})) },
}));
vitest_1.vi.mock("../services/notification.service.js", () => ({
    NotificationService: { createNotification: vitest_1.vi.fn(async () => ({})), sendNotification: vitest_1.vi.fn(async () => ({})) },
}));
vitest_1.vi.mock("../lib/otp", () => ({ verifyOtpCode: mockVerifyOtpCode }));
vitest_1.vi.mock("../lib/password-worker-pool", () => ({ hashPasswordQueued: mockHashPassword }));
vitest_1.vi.mock("../lib/auth-helpers", () => ({ provisionEmployeeUser: mockProvisionEmployeeUser }));
vitest_1.vi.mock("../services/employee-system-id.service", () => ({
    EmployeeSystemIdService: { generateSystemId: vitest_1.vi.fn(async () => "SYS-001") },
}));
vitest_1.vi.mock("../lib/calendar-auth.js", () => ({
    resolveCalendarActor: vitest_1.vi.fn(async (req) => {
        const roles = (req.user?.roles || []).map((r) => r.toLowerCase());
        return {
            userId: req.user?.userId,
            tenantId: req.user?.tenantId,
            roles,
            isAdminOrHrAdmin: roles.some((r) => ["hr_admin", "hr_manager", "admin", "tenant_admin", "super_admin"].includes(r)),
            isExplicitlyDenied: () => false,
        };
    }),
}));
vitest_1.vi.mock("../services/video-conferencing/conferencing-rbac.service.js", () => ({
    ConferencingRbacService: {
        extractActor: (req) => ({ userId: req.user?.userId, roles: req.user?.roles || [] }),
        hasPermission: () => true,
    },
}));
vitest_1.vi.mock("../socket", () => ({ getIO: () => null, broadcastToTenant: vitest_1.vi.fn() }));
vitest_1.vi.mock("../socket.js", () => ({ getIO: () => null, broadcastToTenant: vitest_1.vi.fn() }));
vitest_1.vi.mock("../routes/hr-payroll.routes", () => ({
    servePayslipPdf: mockServePayslipPdf,
    servePayslipExcel: mockServePayslipExcel,
}));
// Helper HTTP runner
async function requestApp(app, method, path, body) {
    const server = http_1.default.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    try {
        const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
            method,
            headers: { "Content-Type": "application/json" },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        let json = null;
        try {
            json = JSON.parse(text);
        }
        catch {
            json = text;
        }
        return { status: res.status, body: json };
    }
    finally {
        await new Promise((resolve) => server.close(() => resolve()));
    }
}
const PLAIN_EMP_A = { userId: "u-emp-a", id: "u-emp-a", tenantId: "t-1", email: "emp.a@acme.com", roles: ["employee"], permissions: ["hrm.attendance.view"] };
const PLAIN_EMP_B = { userId: "u-emp-b", id: "u-emp-b", tenantId: "t-1", email: "emp.b@acme.com", roles: ["employee"], permissions: ["hrm.attendance.view"] };
const HR_ADMIN = { userId: "u-hr", id: "u-hr", tenantId: "t-1", email: "hr@acme.com", roles: ["hr_admin", "hr_manager"], permissions: ["*"] };
(0, vitest_1.describe)("Phase 0 HR Flows Remediation Suite", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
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
    (0, vitest_1.describe)("M-P0-02: HR RBAC read lockdown & HR Meetings attendeeIds", () => {
        (0, vitest_1.it)("blocks plain employee (403) across HR recruitment, performance, training, documents, assets, meetings & provident funds while allowing non-PII ESS lookups", async () => {
            const { hrRecruitmentRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-recruitment.routes")));
            const { hrPerformanceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-performance.routes")));
            const { hrTrainingRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-training.routes")));
            const { hrDocumentsRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-documents.routes")));
            const { assetsRouter } = await Promise.resolve().then(() => __importStar(require("../routes/assets.routes")));
            const { hrMeetingsRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-meetings.routes")));
            const { providentFundRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hrm-extensions.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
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
                (0, vitest_1.expect)(res.status, `Expected 403 for plain employee on ${path}`).toBe(403);
            }
            // Legitimate non-PII ESS lookups stay accessible
            (0, vitest_1.expect)((await requestApp(app, "GET", "/api/hr/performance/cycles")).status).toBe(200);
            (0, vitest_1.expect)((await requestApp(app, "GET", "/api/hr/performance/indicators")).status).toBe(200);
            (0, vitest_1.expect)((await requestApp(app, "GET", "/api/hr/recruitment/interview-rounds")).status).toBe(200);
            // HR Admin retains full access + in-person meeting creation persists attendeeIds
            state.user = HR_ADMIN;
            (0, vitest_1.expect)((await requestApp(app, "GET", "/api/hr/meetings")).status).toBe(200);
            (0, vitest_1.expect)((await requestApp(app, "GET", "/api/provident-funds")).status).toBe(200);
            const mtgRes = await requestApp(app, "POST", "/api/hr/meetings", {
                title: "Townhall",
                organizerId: "emp-hr",
                mode: "in_person",
                attendeeIds: ["emp-a", "emp-b"],
            });
            (0, vitest_1.expect)(mtgRes.status).toBe(201);
            (0, vitest_1.expect)(mtgRes.body.attendeesCount).toBe(2);
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-05, M-P0-10, M-P0-16: figma-suite & masterhrms-suite-bridges
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-05, M-P0-10 & M-P0-16: Unified Inbox RBAC/delegation, 2FA hardening & Disciplinary Appeals", () => {
        (0, vitest_1.it)("blocks plain employee on unified inbox, sourcing, and agents, and rejects unknown source with 400", async () => {
            const { figmaSuiteRouter } = await Promise.resolve().then(() => __importStar(require("../routes/figma-suite.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/figma-suite", figmaSuiteRouter);
            state.user = PLAIN_EMP_A;
            (0, vitest_1.expect)((await requestApp(app, "GET", "/api/v1/figma-suite/inbox/unified")).status).toBe(403);
            (0, vitest_1.expect)((await requestApp(app, "POST", "/api/v1/figma-suite/sourcing/collections", { name: "x" })).status).toBe(403);
            (0, vitest_1.expect)((await requestApp(app, "GET", "/api/v1/figma-suite/agents/overview")).status).toBe(403);
            state.user = HR_ADMIN;
            const unknownRes = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/unknown_noop/123/decision", {
                action: "approve",
            });
            (0, vitest_1.expect)(unknownRes.status).toBe(400);
            (0, vitest_1.expect)(unknownRes.body.code).toBe("INVALID_APPROVAL_SOURCE");
        });
        (0, vitest_1.it)("delegates leave, regularization, and shift_swap decisions to domain logic instead of bare updateMany", async () => {
            const { LeaveService } = await Promise.resolve().then(() => __importStar(require("../services/leave.service")));
            const { AttendanceService } = await Promise.resolve().then(() => __importStar(require("../services/attendance.service")));
            const leaveSpy = vitest_1.vi.spyOn(LeaveService, "decideApplication").mockImplementation(mockLeaveDecide);
            const regSpy = vitest_1.vi.spyOn(AttendanceService, "decideRegularization").mockImplementation(mockAttendanceDecideReg);
            const { figmaSuiteRouter } = await Promise.resolve().then(() => __importStar(require("../routes/figma-suite.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/figma-suite", figmaSuiteRouter);
            state.user = HR_ADMIN;
            const leaveRes = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/leave/lv-1/decision", { action: "approve" });
            (0, vitest_1.expect)(leaveRes.status).toBe(200);
            (0, vitest_1.expect)(leaveSpy).toHaveBeenCalledTimes(1);
            const regRes = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/regularization/reg-1/decision", { action: "approve" });
            (0, vitest_1.expect)(regRes.status).toBe(200);
            (0, vitest_1.expect)(regSpy).toHaveBeenCalledTimes(1);
            // Pending peer shift swap must be blocked with 409
            state.shiftSwap = { id: "sw-1", tenantId: "t-1", status: "pending_peer", requesterEmployeeId: "emp-a", targetEmployeeId: "emp-b", shiftDate: new Date("2026-12-23") };
            const peerBlocked = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/shift_swap/sw-1/decision", { action: "approve" });
            (0, vitest_1.expect)(peerBlocked.status).toBe(409);
            // Accepted peer shift swap atomically swaps both rosters
            state.shiftSwap.status = "pending_manager";
            const swapRes = await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/shift_swap/sw-1/decision", { action: "approve" });
            (0, vitest_1.expect)(swapRes.status).toBe(200);
            (0, vitest_1.expect)(state.events).toContain("shiftRoster.update:ros-a->shift-evening");
            (0, vitest_1.expect)(state.events).toContain("shiftRoster.update:ros-b->shift-morning");
            leaveSpy.mockRestore();
            regSpy.mockRestore();
        });
        (0, vitest_1.it)("M-P0-10: rejects hardcoded 000000 and unverified non-2FA users on payroll submit-2fa without fraudulent audit log", async () => {
            const { figmaSuiteRouter } = await Promise.resolve().then(() => __importStar(require("../routes/figma-suite.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/figma-suite", figmaSuiteRouter);
            state.user = HR_ADMIN;
            const zeroRes = await requestApp(app, "POST", "/api/v1/figma-suite/payroll/runs/run-1/submit-2fa", { code: "000000" });
            (0, vitest_1.expect)(zeroRes.status).toBe(400);
            (0, vitest_1.expect)(mockAuditLog).not.toHaveBeenCalled();
            // twoFactorEnabled = false, Email OTP invalid -> MUST reject 403 and NEVER log twoFactorVerified: true
            const unverifiedRes = await requestApp(app, "POST", "/api/v1/figma-suite/payroll/runs/run-1/submit-2fa", { code: "123456" });
            (0, vitest_1.expect)(unverifiedRes.status).toBe(403);
            (0, vitest_1.expect)(mockAuditLog).not.toHaveBeenCalled();
            // Valid verified Email OTP succeeds and logs verificationMethod: "email_otp"
            mockVerifyOtpCode.mockResolvedValueOnce({ valid: true });
            const okRes = await requestApp(app, "POST", "/api/v1/figma-suite/payroll/runs/run-1/submit-2fa", { code: "654321" });
            (0, vitest_1.expect)(okRes.status).toBe(200);
            (0, vitest_1.expect)(okRes.body.twoFactorVerified).toBe(true);
            (0, vitest_1.expect)(okRes.body.verificationMethod).toBe("email_otp");
            (0, vitest_1.expect)(mockAuditLog).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                action: "PAYROLL_2FA_SUBMITTED",
                details: vitest_1.expect.objectContaining({ twoFactorVerified: true, verificationMethod: "email_otp" }),
            }));
        });
        (0, vitest_1.it)("M-P0-05: scopes GET /disciplinary/appeals to caller employee and validates warningId ownership on POST", async () => {
            const { masterhrmsSuiteBridgesRouter } = await Promise.resolve().then(() => __importStar(require("../routes/masterhrms-suite-bridges.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/masterhrms-suite", masterhrmsSuiteBridgesRouter);
            state.warnings = [
                { id: "warn-a", tenantId: "t-1", employeeId: "emp-a", subject: "Attendance Notice" },
                { id: "warn-b", tenantId: "t-1", employeeId: "emp-b", subject: "Other Notice" },
            ];
            state.user = PLAIN_EMP_A;
            const getRes = await requestApp(app, "GET", "/api/v1/masterhrms-suite/disciplinary/appeals");
            (0, vitest_1.expect)(getRes.status).toBe(200);
            (0, vitest_1.expect)(state.events.some((e) => e.includes('appeals.findMany:{"tenantId":"t-1","employeeId":"emp-a"}'))).toBe(true);
            // Bogus warningId -> 404
            const bogusRes = await requestApp(app, "POST", "/api/v1/masterhrms-suite/disciplinary/appeals", {
                warningId: "nonexistent",
                reason: "Bogus",
            });
            (0, vitest_1.expect)(bogusRes.status).toBe(404);
            // Foreign warningId belonging to emp-b -> 403
            const foreignRes = await requestApp(app, "POST", "/api/v1/masterhrms-suite/disciplinary/appeals", {
                warningId: "warn-b",
                reason: "Foreign appeal attempt",
            });
            (0, vitest_1.expect)(foreignRes.status).toBe(403);
            // Own warningId -> 201
            const ownRes = await requestApp(app, "POST", "/api/v1/masterhrms-suite/disciplinary/appeals", {
                warningId: "warn-a",
                reason: "Clarification provided",
            });
            (0, vitest_1.expect)(ownRes.status).toBe(201);
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-06 & M-P0-26: Training IDOR/PII, Programs name, Onboarding task ownership
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-06 & M-P0-26: Training IDOR/DTO, Programs name & Onboarding ownership", () => {
        (0, vitest_1.it)("blocks cross-employee progress IDOR, blocks self-scoring/PII leak, and includes name on /me/training/programs", async () => {
            const { meTrainingRouter } = await Promise.resolve().then(() => __importStar(require("../routes/me-training.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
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
            (0, vitest_1.expect)(idorRes.status).toBe(403);
            // Employee A updates own progress: score ignored, no auto-cert, zero PAN/bank/salary leaked
            state.user = PLAIN_EMP_A;
            const ownRes = await requestApp(app, "PATCH", "/api/me/training/trainings/enr-a/progress", {
                progress: 100,
                score: 99,
            });
            (0, vitest_1.expect)(ownRes.status).toBe(200);
            (0, vitest_1.expect)(ownRes.body.score).toBeNull();
            (0, vitest_1.expect)(ownRes.body.certificateId).toBeNull();
            (0, vitest_1.expect)(ownRes.body.employee.pan).toBeUndefined();
            (0, vitest_1.expect)(ownRes.body.employee.bankAccount).toBeUndefined();
            (0, vitest_1.expect)(ownRes.body.employee.salary).toBeUndefined();
            // M-P0-26: /me/training/programs always returns `name` alongside `title`
            const progRes = await requestApp(app, "GET", "/api/me/training/programs");
            (0, vitest_1.expect)(progRes.status).toBe(200);
            (0, vitest_1.expect)(progRes.body.length).toBe(2);
            (0, vitest_1.expect)(progRes.body[0].name).toBe("Security Essentials");
            (0, vitest_1.expect)(() => progRes.body.sort((a, b) => a.name.localeCompare(b.name))).not.toThrow();
        });
        (0, vitest_1.it)("enforces onboarding task ownership and blocks non-HR users from marking tasks verified", async () => {
            const { hrRecruitmentRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-recruitment.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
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
            (0, vitest_1.expect)(foreignRes.status).toBe(403);
            // Assigned buddy Employee A trying to set `verified` -> 403
            state.user = PLAIN_EMP_A;
            const verifyBlocked = await requestApp(app, "PUT", "/api/hr/recruitment/candidate-onboarding/onb-1/tasks/tsk-1", {
                status: "verified",
            });
            (0, vitest_1.expect)(verifyBlocked.status).toBe(403);
            (0, vitest_1.expect)(verifyBlocked.body.code).toBe("HR_VERIFICATION_REQUIRED");
            // Assigned buddy setting `submitted` -> 200
            const submitOk = await requestApp(app, "PUT", "/api/hr/recruitment/candidate-onboarding/onb-1/tasks/tsk-1", {
                status: "submitted",
            });
            (0, vitest_1.expect)(submitOk.status).toBe(200);
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-07, M-P0-28, M-P0-29, M-P0-30: Lifecycle, Resignation, Exit & Transfer
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-07, M-P0-28, M-P0-29 & M-P0-30: Lifecycle & Exit hard gates", () => {
        (0, vitest_1.it)("prevents cross-tenant IDOR on review & checklist update, seeds checklist on HR exits, and gates finalizeExit", async () => {
            const { hrLifecycleRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-lifecycle.routes")));
            const { LifecycleService } = await Promise.resolve().then(() => __importStar(require("../services/lifecycle.service")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/hr/lifecycle", hrLifecycleRouter);
            state.user = HR_ADMIN;
            // Missing/cross-tenant exit -> 404
            state.exitRecord = null;
            (0, vitest_1.expect)((await requestApp(app, "PUT", "/api/v1/hr/lifecycle/resignations/foreign-id/review", { status: "approved" })).status).toBe(404);
            (0, vitest_1.expect)((await requestApp(app, "PUT", "/api/v1/hr/lifecycle/exits/foreign-id/checklist/chk-1", { isCompleted: true })).status).toBe(404);
            // HR-created resignation auto-seeds 7 checklist items
            const hrResig = await requestApp(app, "POST", "/api/v1/hr/lifecycle/resignations", {
                employeeId: "emp-a",
                resignationDate: "2026-12-22",
                reason: "Personal reasons",
            });
            (0, vitest_1.expect)(hrResig.status).toBe(201);
            (0, vitest_1.expect)(hrResig.body.checklists.length).toBe(7);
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
            await (0, vitest_1.expect)(LifecycleService.finalizeExit("t-1", "u-hr", "exit-1")).rejects.toMatchObject({
                statusCode: 409,
                code: "CLEARANCE_INCOMPLETE",
            });
            // finalizeExit fails 409 if unreturned assets remain
            state.exitRecord.checklists = [{ id: "chk-1", isCompleted: true }];
            state.unreturnedAssets = [{ id: "asg-1", asset: { name: "MacBook", assetTag: "MBP-1" } }];
            await (0, vitest_1.expect)(LifecycleService.finalizeExit("t-1", "u-hr", "exit-1")).rejects.toMatchObject({
                statusCode: 409,
                code: "UNRETURNED_ASSETS",
            });
            // When cleared & 0 assets: succeeds, revokes DeviceSession & auth cache, and does NOT falsely stamp fnfSettledAt!
            state.unreturnedAssets = [];
            const finalized = await LifecycleService.finalizeExit("t-1", "u-hr", "exit-1");
            (0, vitest_1.expect)(finalized.status).toBe("completed");
            (0, vitest_1.expect)(finalized.fnfSettledAt).toBeNull();
            (0, vitest_1.expect)(mockDb.deviceSession.updateMany).toHaveBeenCalled();
            (0, vitest_1.expect)(mockInvalidateAuthCache).toHaveBeenCalledWith("u-emp-a");
        });
        (0, vitest_1.it)("M-P0-28/29/30: accepts lastWorkingDay, validates cleanly, maps isCompleted -> cleared, excludes withdrawn exits, and persists transfer fields", async () => {
            const { meLifecycleRouter } = await Promise.resolve().then(() => __importStar(require("../routes/me-lifecycle.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/me/lifecycle", meLifecycleRouter);
            state.user = PLAIN_EMP_A;
            // Missing reason returns clean 400 (never 500 Prisma trace)
            const badResig = await requestApp(app, "POST", "/api/me/lifecycle/resignation", { lastWorkingDay: "2027-01-25" });
            (0, vitest_1.expect)(badResig.status).toBe(400);
            // Accepting lastWorkingDay alias works cleanly (201) and seeds 7 items
            const okResig = await requestApp(app, "POST", "/api/me/lifecycle/resignation", {
                resignationDate: "2026-12-22",
                lastWorkingDay: "2027-01-25",
                reason: "Relocation",
            });
            (0, vitest_1.expect)(okResig.status).toBe(201);
            (0, vitest_1.expect)(okResig.body.checklists.length).toBe(7);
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
            (0, vitest_1.expect)(exitRes.status).toBe(200);
            (0, vitest_1.expect)(exitRes.body.isCleared).toBe(true);
            (0, vitest_1.expect)(exitRes.body.clearanceTasks[0].status).toBe("cleared");
            (0, vitest_1.expect)(exitRes.body.clearanceTasks[0].title).toBe("Return laptop");
            // Withdrawn resignation excluded from active /exit
            state.exitRecord.status = "withdrawn";
            const withdrawnExitRes = await requestApp(app, "GET", "/api/me/lifecycle/exit");
            (0, vitest_1.expect)(withdrawnExitRes.status).toBe(200);
            (0, vitest_1.expect)(withdrawnExitRes.body).toBeNull();
            // M-P0-30: transfer request persists effectiveDate, toDeptId/toDepartmentId, toDesignationId, notes, documentUrl
            const trfRes = await requestApp(app, "POST", "/api/me/lifecycle/transfers/request", {
                toDepartmentId: "dept-2",
                toDesignationId: "des-target",
                effectiveDate: "2027-02-01",
                reason: "Growth",
                notes: "Agreed with VP",
                documentUrl: "https://cdn.acme.com/transfer.pdf",
            });
            (0, vitest_1.expect)(trfRes.status).toBe(201);
            (0, vitest_1.expect)(new Date(trfRes.body.effectiveDate).toISOString().slice(0, 10)).toBe("2027-02-01");
            (0, vitest_1.expect)(trfRes.body.toDeptId).toBe("dept-2");
            (0, vitest_1.expect)(trfRes.body.toDesignationId).toBe("des-target");
            (0, vitest_1.expect)(trfRes.body.notes).toBe("Agreed with VP");
            (0, vitest_1.expect)(trfRes.body.documentUrl).toBe("https://cdn.acme.com/transfer.pdf");
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-21 & M-P0-24: Employee tx order/error sanitization & Performance validation
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-21 & M-P0-24: Employee tx optimization & Performance 400 validation", () => {
        (0, vitest_1.it)("hashes password before $transaction, batches metadata after commit, and sanitizes Prisma path errors", async () => {
            const { EmployeeService } = await Promise.resolve().then(() => __importStar(require("../services/employee.service")));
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
            (0, vitest_1.expect)(hashIdx).toBeGreaterThanOrEqual(0);
            (0, vitest_1.expect)(hashIdx).toBeLessThan(txStartIdx);
            (0, vitest_1.expect)(metaIdx).toBeGreaterThan(txEndIdx);
            // Sanitize Prisma / Windows path errors on POST /api/hr/employees
            const spy = vitest_1.vi
                .spyOn(EmployeeService, "createEmployeeAtomic")
                .mockRejectedValueOnce(new Error("Invalid `tx.outbox.create()` invocation in C:\\Users\\TSV\\server\\src\\services\\outbox.service.ts:36:33 Transaction already closed"));
            const { hrEmployeesRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-employees.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/hr/employees", hrEmployeesRouter);
            state.user = HR_ADMIN;
            const errRes = await requestApp(app, "POST", "/api/hr/employees", { firstName: "A", lastName: "B", email: "a@b.com" });
            (0, vitest_1.expect)(errRes.status).toBe(500);
            (0, vitest_1.expect)(errRes.body.error).not.toContain("C:\\Users");
            (0, vitest_1.expect)(errRes.body.error).not.toContain("outbox.service.ts");
            spy.mockRestore();
        });
        (0, vitest_1.it)("M-P0-24: returns 400 cleanly on missing fields in PIP, self-review, and goal checkin", async () => {
            const { hrPerformanceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-performance.routes")));
            const { mePerformanceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/me-performance.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/hr/performance", hrPerformanceRouter);
            app.use("/api/me/performance", mePerformanceRouter);
            state.user = HR_ADMIN;
            const pipRes = await requestApp(app, "POST", "/api/v1/hr/performance/pip", { employeeId: "emp-a" });
            (0, vitest_1.expect)(pipRes.status).toBe(400);
            (0, vitest_1.expect)(pipRes.body.code).toBe("VALIDATION_ERROR");
            state.user = PLAIN_EMP_A;
            const selfRevRes = await requestApp(app, "POST", "/api/me/performance/reviews/self", {});
            (0, vitest_1.expect)(selfRevRes.status).toBe(400);
            const checkinRes = await requestApp(app, "POST", "/api/me/performance/goals/checkin", {});
            (0, vitest_1.expect)(checkinRes.status).toBe(400);
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-08, M-P0-11, M-P0-20, M-P0-31, M-P0-34, M-P0-35, M-P0-36
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-08, M-P0-11, M-P0-20, M-P0-31, M-P0-34, M-P0-35 & M-P0-36", () => {
        (0, vitest_1.it)("M-P0-08: filters legacy /me/payslips to isPublished: true and passes publishedOnly: true on PDF download", async () => {
            const { employeeSelfServiceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/employee-self-service.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/me", employeeSelfServiceRouter);
            state.user = PLAIN_EMP_A;
            const listRes = await requestApp(app, "GET", "/api/v1/me/payslips");
            (0, vitest_1.expect)(listRes.status).toBe(200);
            (0, vitest_1.expect)(state.events.some((e) => e.includes('payslip.findMany:{"employeeId":"emp-a","isPublished":true}'))).toBe(true);
            const pdfRes = await requestApp(app, "GET", "/api/v1/me/payslips/ps-draft/download/pdf");
            (0, vitest_1.expect)(pdfRes.status).toBe(200);
            (0, vitest_1.expect)(pdfRes.body.opts).toEqual({ employeeId: "emp-a", publishedOnly: true });
            const detailRes = await requestApp(app, "GET", "/api/v1/me/payslips/ps-draft");
            (0, vitest_1.expect)(detailRes.status).toBe(404);
        });
        (0, vitest_1.it)("M-P0-11 & M-P0-20: rejects face-baseline:* tokens, rejects duplicate check-out, and unifies getTodayStatus", async () => {
            const { AttendanceService } = await Promise.resolve().then(() => __importStar(require("../services/attendance.service")));
            await (0, vitest_1.expect)(AttendanceService.recordPunch("t-1", "emp-a", {
                type: "check_in",
                verificationToken: "face-baseline:emp-a|live",
            })).rejects.toMatchObject({ statusCode: 400, code: "SYNTHETIC_BIOMETRIC_TOKEN_REJECTED" });
            state.todayAttendance = {
                id: "att-1",
                date: new Date(),
                checkIn: new Date(Date.now() - 3600000),
                checkOut: new Date(Date.now() - 60000),
                status: "present",
            };
            await (0, vitest_1.expect)(AttendanceService.recordPunch("t-1", "emp-a", { type: "check_out" })).rejects.toMatchObject({ statusCode: 400, code: "ALREADY_CHECKED_OUT" });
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
            (0, vitest_1.expect)(status.isCheckedIn).toBe(false);
            (0, vitest_1.expect)(status.status).toBe("on_leave");
        });
        (0, vitest_1.it)("M-P0-31: GET /api/wfh returns employee.email & employeeId and scopes non-HR callers strictly to self", async () => {
            const { wfhRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hrm-extensions.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/wfh", wfhRouter);
            state.user = PLAIN_EMP_A;
            const res = await requestApp(app, "GET", "/api/wfh");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(state.events.some((e) => e.includes('wfh.findMany:{"tenantId":"t-1","employeeId":"emp-a"}'))).toBe(true);
            (0, vitest_1.expect)(res.body.data[0].employee.email).toBe("emp.a@acme.com");
            (0, vitest_1.expect)(res.body.data[0].employee.employeeId).toBe("emp-a");
        });
        (0, vitest_1.it)("M-P0-34: wires HR document requests, filters /me/documents to published non-[Private], and serves /me/documents/letters", async () => {
            const { hrDocumentsRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-documents.routes")));
            const { meDocumentsRouter } = await Promise.resolve().then(() => __importStar(require("../routes/me-documents.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/hr/documents", hrDocumentsRouter);
            app.use("/api/me/documents", meDocumentsRouter);
            state.user = HR_ADMIN;
            const hrReqs = await requestApp(app, "GET", "/api/hr/documents/requests");
            (0, vitest_1.expect)(hrReqs.status).toBe(200);
            (0, vitest_1.expect)(hrReqs.body[0].letterType).toBe("BONAFIDE");
            const resolveRes = await requestApp(app, "PATCH", "/api/hr/documents/requests/dreq-1", { status: "ISSUED" });
            (0, vitest_1.expect)(resolveRes.status).toBe(200);
            (0, vitest_1.expect)(resolveRes.body.status).toBe("ISSUED");
            state.user = PLAIN_EMP_A;
            const meDocs = await requestApp(app, "GET", "/api/me/documents");
            (0, vitest_1.expect)(meDocs.status).toBe(200);
            (0, vitest_1.expect)(state.events.some((e) => e.includes('"status":"published"') && e.includes("[Private]"))).toBe(true);
            const meLetters = await requestApp(app, "GET", "/api/me/documents/letters");
            (0, vitest_1.expect)(meLetters.status).toBe(200);
            (0, vitest_1.expect)(meLetters.body[0].id).toBe("ltr-1");
        });
        (0, vitest_1.it)("M-P0-35: preboarding convert-to-employee provisions a real non-null userId", async () => {
            const { hrPreboardingRouter } = await Promise.resolve().then(() => __importStar(require("../routes/preboarding-bgv.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/hr/preboarding", hrPreboardingRouter);
            state.user = HR_ADMIN;
            const res = await requestApp(app, "POST", "/api/hr/preboarding/cases/pb-1/convert-to-employee", {});
            (0, vitest_1.expect)(res.status).toBe(201);
            (0, vitest_1.expect)(mockProvisionEmployeeUser).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(res.body.employee.userId).toBe("u-new-emp-001");
        });
        (0, vitest_1.it)("M-P0-36: LeaveService policy sanity validation normalizes contradictory Bereavement/Emergency noticeDays and Maternity maxConsecutiveDays", async () => {
            const { LeaveService } = await Promise.resolve().then(() => __importStar(require("../services/leave.service")));
            const ber = LeaveService.validateAndNormalizePolicyRules({
                code: "LPOL-BER-01",
                name: "Bereavement Leave Policy",
                leaveTypeName: "Bereavement Leave",
                noticeDays: 2,
                maxConsecutiveDays: 5,
            });
            (0, vitest_1.expect)(ber.noticeDays).toBe(0);
            (0, vitest_1.expect)(ber.warnings.length).toBeGreaterThan(0);
            const eme = LeaveService.validateAndNormalizePolicyRules({
                code: "LPOL-EME-01",
                name: "Emergency Leave Policy",
                leaveTypeName: "Emergency Leave",
                noticeDays: 2,
            });
            (0, vitest_1.expect)(eme.noticeDays).toBe(0);
            const mat = LeaveService.validateAndNormalizePolicyRules({
                code: "LPOL-MAT-01",
                name: "Maternity Leave Policy",
                leaveTypeName: "Maternity Leave",
                entitlementDays: 90,
                maxConsecutiveDays: 14,
            });
            (0, vitest_1.expect)(mat.maxConsecutiveDays).toBe(90);
            (0, vitest_1.expect)(mat.warnings.length).toBeGreaterThan(0);
        });
    });
});
