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
const { state, mockDb, mockAuditLog, mockAuditLogMutation, mockOutboxCreate, mockHashPassword, mockProvisionEmployeeUser, mockPusherGetConfig, mockGetActivePopups, mockDecideEncashment, mockDecideCompOff, mockResolveCallerProfile, } = vitest_1.vi.hoisted(() => {
    const s = {
        user: null,
        txDepth: 0,
        events: [],
        settingStore: new Map(),
        onboarding: null,
        onboardingTasks: [],
        payrollRun: null,
        payslips: [],
        shiftSwap: null,
        docRequest: null,
        referral: null,
        timesheet: null,
        monthLocked: false,
        employeeGender: "Female",
        leaveType: null,
        leavePolicy: null,
    };
    const mockAuditLog = vitest_1.vi.fn(async () => ({}));
    const mockAuditLogMutation = vitest_1.vi.fn(async () => ({}));
    const mockOutboxCreate = vitest_1.vi.fn(async () => ({}));
    const mockHashPassword = vitest_1.vi.fn(async (pw) => `hashed:${pw}`);
    const mockProvisionEmployeeUser = vitest_1.vi.fn(async () => "u-new-hire-1");
    const mockPusherGetConfig = vitest_1.vi.fn(async () => ({
        appId: "",
        key: "",
        secret: "",
        cluster: "ap2",
        useTLS: true,
        enabled: false,
    }));
    const mockGetActivePopups = vitest_1.vi.fn(async () => ({ popups: [], banners: [] }));
    const mockDecideEncashment = vitest_1.vi.fn(async () => ({ id: "enc-1", status: "APPROVED" }));
    const mockDecideCompOff = vitest_1.vi.fn(async () => ({ id: "comp-1", status: "APPROVED" }));
    const mockResolveCallerProfile = vitest_1.vi.fn(async () => ({
        userId: "u-hr",
        isHrAdmin: true,
        isHrManager: true,
        directReportIds: [],
    }));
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
            findUnique: vitest_1.vi.fn(async () => ({
                id: "u-hr",
                email: "hr@acme.com",
                profile: { fullName: "HR Admin", avatarUrl: null },
            })),
            findMany: vitest_1.vi.fn(async () => []),
        },
        employee: {
            count: vitest_1.vi.fn(async () => 13),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (where?.email === "quick.hire@acme.com")
                    return null;
                if (where?.employeeCode === "QH-001")
                    return null;
                if (where?.id === "emp-target") {
                    return {
                        id: "emp-target",
                        tenantId: "t-1",
                        userId: "u-emp-target",
                        firstName: "Kavya",
                        lastName: "Nair",
                        email: "kavya@acme.com",
                        gender: s.employeeGender,
                        branchId: "br-1",
                        departmentId: "dept-1",
                        employmentCategory: "permanent",
                        employmentType: "full_time",
                        joinedAt: new Date("2026-01-01"),
                        status: "active",
                        department: { id: "dept-1", name: "Engineering" },
                    };
                }
                if (where?.userId === "u-emp-a" || where?.id === "emp-a") {
                    return {
                        id: "emp-a",
                        tenantId: "t-1",
                        userId: "u-emp-a",
                        firstName: "Sarah",
                        lastName: "Connor",
                        email: "sarah@acme.com",
                        gender: s.employeeGender,
                        branchId: "br-1",
                        departmentId: "dept-1",
                        department: { id: "dept-1", name: "Engineering" },
                        status: "active",
                    };
                }
                if (where?.userId === "u-emp-b" || where?.id === "emp-b") {
                    return {
                        id: "emp-b",
                        tenantId: "t-1",
                        userId: "u-emp-b",
                        firstName: "Rohan",
                        lastName: "Verma",
                        email: "rohan@acme.com",
                        gender: "Male",
                        branchId: "br-1",
                        departmentId: "dept-1",
                        department: { id: "dept-1", name: "Sales" },
                        status: "active",
                    };
                }
                if (where?.userId === "u-hr" || where?.id === "emp-hr") {
                    return {
                        id: "emp-hr",
                        tenantId: "t-1",
                        userId: "u-hr",
                        firstName: "HR",
                        lastName: "Lead",
                        email: "hr@acme.com",
                        status: "active",
                    };
                }
                return null;
            }),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "emp-a",
                    userId: "u-emp-a",
                    firstName: "Sarah",
                    lastName: "Connor",
                    email: "sarah@acme.com",
                    position: "Engineer",
                    department: { name: "Engineering" },
                },
            ]),
            create: vitest_1.vi.fn(async ({ data }) => {
                s.events.push(`employee.create(txDepth=${s.txDepth})`);
                return {
                    id: "emp-qh-1",
                    ...data,
                    department: { id: "dept-1", name: "Engineering" },
                    branch: { id: "br-1", name: "Chennai HQ", code: "CHN" },
                    designation: { id: "des-1", name: "Software Engineer" },
                };
            }),
        },
        customField: {
            findMany: vitest_1.vi.fn(async () => [{ id: "cf-1", label: "systemId" }]),
            createMany: vitest_1.vi.fn(async () => ({ count: 1 })),
        },
        customFieldValue: {
            findMany: vitest_1.vi.fn(async () => []),
            createMany: vitest_1.vi.fn(async () => ({ count: 1 })),
            update: vitest_1.vi.fn(async () => ({})),
        },
        shiftDefinition: {
            findFirst: vitest_1.vi.fn(async () => ({ id: "shift-gen-1", name: "General Shift", code: "GEN" })),
        },
        shiftRoster: {
            createMany: vitest_1.vi.fn(async ({ data }) => {
                s.events.push(`shiftRoster.createMany(txDepth=${s.txDepth},count=${data.length})`);
                return { count: data.length };
            }),
            upsert: vitest_1.vi.fn(async () => ({ id: "roster-1" })),
        },
        leaveType: {
            findFirst: vitest_1.vi.fn(async () => s.leaveType),
            findMany: vitest_1.vi.fn(async () => [
                { id: "lt-annual", name: "Annual Leave", code: "AL", daysPerYear: 24, isPaid: true, status: "active" },
                { id: "lt-pat", name: "Paternity Leave", code: "PL", daysPerYear: 15, isPaid: true, status: "active" },
                { id: "lt-mat", name: "Maternity Leave", code: "ML", daysPerYear: 90, isPaid: true, status: "active" },
            ]),
        },
        leavePolicy: {
            findMany: vitest_1.vi.fn(async () => (s.leavePolicy ? [s.leavePolicy] : [])),
        },
        compOffConfig: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        leaveLedgerEntry: {
            findMany: vitest_1.vi.fn(async () => []),
            createMany: vitest_1.vi.fn(async ({ data }) => {
                s.events.push(`leaveLedgerEntry.createMany(txDepth=${s.txDepth},count=${data.length})`);
                return { count: data.length };
            }),
        },
        leaveRequest: {
            findFirst: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "lv-today-1",
                    tenantId: "t-1",
                    employeeId: "emp-on-leave",
                    status: "approved",
                    startDate: new Date("2026-12-22"),
                    endDate: new Date("2026-12-22"),
                    createdAt: new Date("2026-12-20"),
                    employee: { firstName: "Priya", lastName: "Menon", department: { name: "HR" } },
                    leaveType: { name: "Annual Leave" },
                },
            ]),
        },
        holiday: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        employeeContract: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        probationRecord: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        onboardingChecklistTemplate: {
            findFirst: vitest_1.vi.fn(async () => ({
                id: "tpl-onb-1",
                name: "Default Onboarding",
                isActive: true,
                items: [
                    { title: "Upload PAN & Bank Proof", category: "document", isMandatory: true, sequence: 1, dueOffsetDays: 3 },
                ],
            })),
        },
        jobPosting: {
            findFirst: vitest_1.vi.fn(async () => ({ id: "job-1" })),
        },
        jobCandidate: {
            findFirst: vitest_1.vi.fn(async () => null),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "cand-new-1", ...data })),
        },
        candidateOnboarding: {
            findFirst: vitest_1.vi.fn(async () => s.onboarding),
            findMany: vitest_1.vi.fn(async () => (s.onboarding ? [{ ...s.onboarding, tasks: s.onboardingTasks }] : [])),
            create: vitest_1.vi.fn(async ({ data }) => {
                s.events.push(`candidateOnboarding.create(txDepth=${s.txDepth})`);
                return { id: "onb-created-1", ...data };
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                if (s.onboarding && s.onboarding.id === where.id) {
                    s.onboarding = { ...s.onboarding, ...data };
                }
                return { id: where.id, ...data };
            }),
        },
        candidateOnboardingTask: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.onboardingTasks.find((t) => t.id === where.id) || null),
            findMany: vitest_1.vi.fn(async () => s.onboardingTasks),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.onboardingTasks.findIndex((t) => t.id === where.id);
                if (idx >= 0) {
                    s.onboardingTasks[idx] = { ...s.onboardingTasks[idx], ...data };
                    return s.onboardingTasks[idx];
                }
                return { id: where.id, ...data };
            }),
        },
        attendance: {
            findUnique: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "att-late-1",
                    tenantId: "t-1",
                    employeeId: "emp-a",
                    date: new Date("2026-12-22T00:00:00.000Z"),
                    checkIn: new Date("2026-12-22T04:20:00.000Z"),
                    checkOut: new Date("2026-12-22T13:05:00.000Z"),
                    hours: 8.75,
                    status: "late",
                    employee: {
                        id: "emp-a",
                        userId: "u-emp-a",
                        firstName: "Sarah",
                        lastName: "Connor",
                        email: "sarah@acme.com",
                        position: "Engineer",
                        department: { name: "Engineering" },
                    },
                },
                {
                    id: "att-leave-1",
                    tenantId: "t-1",
                    employeeId: "emp-on-leave",
                    date: new Date("2026-12-22T00:00:00.000Z"),
                    checkIn: null,
                    checkOut: null,
                    hours: null,
                    status: "on_leave",
                    employee: {
                        id: "emp-on-leave",
                        userId: "u-emp-leave",
                        firstName: "Priya",
                        lastName: "Menon",
                        email: "priya@acme.com",
                        position: "Analyst",
                        department: { name: "HR" },
                    },
                },
            ]),
            count: vitest_1.vi.fn(async ({ where }) => {
                if (where?.status?.in?.includes("late"))
                    return 1;
                if (where?.status?.in?.includes("absent"))
                    return 1;
                return 0;
            }),
        },
        attendanceRegularization: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "reg-created-1", ...data })),
            findMany: vitest_1.vi.fn(async () => []),
        },
        attendanceMonthLock: {
            findFirst: vitest_1.vi.fn(async () => (s.monthLocked ? { isLocked: true } : null)),
            findUnique: vitest_1.vi.fn(async () => (s.monthLocked ? { isLocked: true } : null)),
        },
        projectTask: {
            count: vitest_1.vi.fn(async () => 2),
        },
        workspaceTodo: {
            findMany: vitest_1.vi.fn(async () => []),
            create: vitest_1.vi.fn(async () => {
                throw new Error("workspaceTodo.create must NOT be called for ESS daily reports!");
            }),
        },
        setting: {
            findFirst: vitest_1.vi.fn(async () => null),
            findUnique: vitest_1.vi.fn(async ({ where }) => s.settingStore.get(where?.scope_scopeId_key?.key) || null),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const all = Array.from(s.settingStore.values());
                return all.filter((row) => {
                    if (where?.group && row.group !== where.group)
                        return false;
                    if (where?.key?.startsWith && !String(row.key).startsWith(where.key.startsWith))
                        return false;
                    return true;
                });
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
                const key = where?.scope_scopeId_key?.key || create.key;
                const existing = s.settingStore.get(key);
                const row = existing
                    ? { ...existing, ...update, updatedAt: new Date() }
                    : { id: `set-${key}`, ...create, updatedAt: new Date() };
                s.settingStore.set(key, row);
                return row;
            }),
        },
        overtimeRequest: { findMany: vitest_1.vi.fn(async () => []) },
        shiftSwapRequest: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.shiftSwap && s.shiftSwap.id === where.id && s.shiftSwap.tenantId === where.tenantId ? s.shiftSwap : null),
            findMany: vitest_1.vi.fn(async () => []),
            delete: vitest_1.vi.fn(async ({ where }) => ({ id: where.id })),
        },
        payrollRun: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.payrollRun && s.payrollRun.id === where.id && s.payrollRun.tenantId === where.tenantId ? s.payrollRun : null),
            findMany: vitest_1.vi.fn(async () => []),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                s.payrollRun = { ...s.payrollRun, ...data, id: where.id };
                return s.payrollRun;
            }),
        },
        payslip: {
            findMany: vitest_1.vi.fn(async () => s.payslips),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.payslips.findIndex((p) => p.id === where.id);
                if (idx >= 0) {
                    s.payslips[idx] = { ...s.payslips[idx], ...data };
                    return s.payslips[idx];
                }
                return { id: where.id, ...data };
            }),
        },
        payrollRunComment: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "prc-1", ...data })),
        },
        candidateOffer: { findMany: vitest_1.vi.fn(async () => []) },
        approvalRequest: { findMany: vitest_1.vi.fn(async () => []) },
        auditLog: { findMany: vitest_1.vi.fn(async () => []) },
        wfhRequest: {
            findFirst: vitest_1.vi.fn(async ({ where }) => where.id === "wfh-1" ? { id: "wfh-1", tenantId: "t-1", employeeId: "emp-a", status: "pending" } : null),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "wfh-1",
                    tenantId: "t-1",
                    employeeId: "emp-a",
                    fromDate: new Date("2026-12-23"),
                    toDate: new Date("2026-12-24"),
                    reason: "Home broadband maintenance",
                    status: "pending",
                    createdAt: new Date("2026-12-22"),
                    employee: { firstName: "Sarah", lastName: "Connor", department: { name: "Engineering" } },
                },
            ]),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        timesheet: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.timesheet && s.timesheet.id === where.id && s.timesheet.tenantId === where.tenantId ? s.timesheet : null),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "ts-1",
                    tenantId: "t-1",
                    employeeId: "emp-a",
                    date: new Date("2026-12-22"),
                    hours: 8,
                    description: "Sprint delivery",
                    status: "pending",
                    createdAt: new Date("2026-12-22"),
                    employee: { firstName: "Sarah", lastName: "Connor", department: { name: "Engineering" } },
                    project: { name: "HRMS Core" },
                },
            ]),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
            delete: vitest_1.vi.fn(async ({ where }) => ({ id: where.id })),
        },
        assetRequest: {
            findFirst: vitest_1.vi.fn(async ({ where }) => where.id === "ar-1" ? { id: "ar-1", tenantId: "t-1", employeeId: "emp-a", itemName: "MacBook Pro", status: "pending" } : null),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "ar-1",
                    tenantId: "t-1",
                    employeeId: "emp-a",
                    categoryName: "Laptops",
                    itemName: "MacBook Pro 14",
                    quantity: 1,
                    purpose: "New joiner setup",
                    priority: "high",
                    status: "pending",
                    requestedAt: new Date("2026-12-22"),
                    employee: { firstName: "Sarah", lastName: "Connor", department: { name: "Engineering" } },
                },
            ]),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        assetActivityLog: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "aal-1", ...data })),
        },
        leaveEncashmentRequest: {
            findFirst: vitest_1.vi.fn(async ({ where }) => ({ id: where.id, tenantId: "t-1", type: "COMP_OFF", status: "PENDING" })),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "enc-1",
                    tenantId: "t-1",
                    employeeId: "emp-a",
                    type: "ENCASHMENT",
                    days: 5,
                    status: "PENDING",
                    reason: "Year-end encashment",
                    createdAt: new Date("2026-12-22"),
                    employee: { firstName: "Sarah", lastName: "Connor", department: { name: "Engineering" } },
                    leaveType: { name: "Annual Leave" },
                },
                {
                    id: "comp-1",
                    tenantId: "t-1",
                    employeeId: "emp-a",
                    type: "COMP_OFF",
                    days: 1,
                    status: "PENDING",
                    reason: "Worked Saturday release",
                    createdAt: new Date("2026-12-22"),
                    employee: { firstName: "Sarah", lastName: "Connor", department: { name: "Engineering" } },
                    leaveType: { name: "Compensatory Off" },
                },
            ]),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        helpdeskTicket: {
            findFirst: vitest_1.vi.fn(async ({ where }) => where.id === "tk-1" ? { id: "tk-1", tenantId: "t-1", subject: "Payslip TDS query", status: "open" } : null),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "tk-1",
                    tenantId: "t-1",
                    employeeId: "emp-a",
                    ticketCode: "HD-1042",
                    subject: "Payslip TDS query",
                    category: "Payroll",
                    priority: "high",
                    status: "open",
                    description: "Please verify Form 12BB deduction.",
                    createdAt: new Date("2026-12-22"),
                    employee: { firstName: "Sarah", lastName: "Connor", department: { name: "Engineering" } },
                },
            ]),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        companyDocument: {
            create: vitest_1.vi.fn(async ({ data }) => ({
                id: "doc-1",
                createdAt: new Date(),
                updatedAt: new Date(),
                ...data,
            })),
            findMany: vitest_1.vi.fn(async () => []),
        },
        documentCategory: {
            findMany: vitest_1.vi.fn(async () => [{ id: "cat-1", name: "KYC", color: "#3B82F6", icon: "folder" }]),
        },
        documentRequest: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.docRequest && s.docRequest.id === where.id && s.docRequest.tenantId === where.tenantId ? s.docRequest : null),
            delete: vitest_1.vi.fn(async ({ where }) => ({ id: where.id })),
        },
        employeeReferral: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.referral && s.referral.id === where.id && s.referral.tenantId === where.tenantId ? s.referral : null),
            delete: vitest_1.vi.fn(async ({ where }) => ({ id: where.id })),
        },
    };
    return {
        state: s,
        mockDb: dbOps,
        mockAuditLog,
        mockAuditLogMutation,
        mockOutboxCreate,
        mockHashPassword,
        mockProvisionEmployeeUser,
        mockPusherGetConfig,
        mockGetActivePopups,
        mockDecideEncashment,
        mockDecideCompOff,
        mockResolveCallerProfile,
    };
});
vitest_1.vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../prisma.js", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../context/tenant-context", () => ({
    getTenantDb: () => mockDb,
    getTenantContext: () => ({ tenantId: "t-1" }),
}));
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, _res, next) => {
        req.user = state.user;
        req.tenantId = state.user?.tenantId || "t-1";
        next();
    },
    requireSuperAdmin: (_req, _res, next) => next(),
    requirePermission: () => (_req, _res, next) => next(),
    requireRole: () => (_req, _res, next) => next(),
    invalidateAuthCache: vitest_1.vi.fn(),
}));
vitest_1.vi.mock("../middleware/auth.js", () => ({
    requireAuth: (req, _res, next) => {
        req.user = state.user;
        req.tenantId = state.user?.tenantId || "t-1";
        next();
    },
    requireSuperAdmin: (_req, _res, next) => next(),
    requirePermission: () => (_req, _res, next) => next(),
    requireRole: () => (_req, _res, next) => next(),
    invalidateAuthCache: vitest_1.vi.fn(),
}));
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
vitest_1.vi.mock("../lib/super-audit", () => ({
    requireTenantAdmin: (_req, _res, next) => next(),
    superAuditMiddleware: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: {
        log: mockAuditLog,
        logMutation: mockAuditLogMutation,
    },
}));
vitest_1.vi.mock("../services/audit.service.js", () => ({
    AuditService: {
        log: mockAuditLog,
        logMutation: mockAuditLogMutation,
    },
}));
vitest_1.vi.mock("../services/outbox.service", () => ({
    OutboxService: {
        createOutboxEvent: mockOutboxCreate,
    },
}));
vitest_1.vi.mock("../services/notification.service", () => ({
    NotificationService: {
        sendNotification: vitest_1.vi.fn(async () => ({})),
        clearRead: vitest_1.vi.fn(async () => ({})),
        clearAll: vitest_1.vi.fn(async () => ({})),
    },
}));
vitest_1.vi.mock("../lib/password-worker-pool", () => ({
    hashPasswordQueued: mockHashPassword,
}));
vitest_1.vi.mock("../lib/auth-helpers", () => ({
    provisionEmployeeUser: mockProvisionEmployeeUser,
}));
vitest_1.vi.mock("../services/employee-system-id.service", () => ({
    EmployeeSystemIdService: {
        generateSystemId: vitest_1.vi.fn(async () => "TSV015"),
    },
}));
vitest_1.vi.mock("../services/employee-change-request.service", () => ({
    EmployeeChangeRequestService: {
        listHrRequests: vitest_1.vi.fn(async () => ({ items: [] })),
        processReviewDecision: vitest_1.vi.fn(async () => ({ data: { status: "approved" } })),
    },
}));
vitest_1.vi.mock("../services/pusher.service", () => ({
    PusherService: {
        getConfig: mockPusherGetConfig,
        authorizeChannel: vitest_1.vi.fn(async () => ({ authorized: true, authResponse: {} })),
    },
}));
vitest_1.vi.mock("../services/global-notifications/global-notification.service", () => ({
    GlobalNotificationService: {
        getActivePopupsForUser: mockGetActivePopups,
    },
}));
vitest_1.vi.mock("../services/leave-encashment-compoff.service", () => ({
    LeaveEncashmentCompOffService: {
        resolveCallerProfile: mockResolveCallerProfile,
        decideEncashmentRequest: mockDecideEncashment,
        decideCompOffRequest: mockDecideCompOff,
    },
}));
vitest_1.vi.mock("../services/sandwich-leave.service", () => ({
    SandwichLeaveService: {
        evaluateEmployeeSandwichLeave: vitest_1.vi.fn(async () => ({ sandwichDates: [] })),
    },
}));
vitest_1.vi.mock("../services/sandwich-leave.service.js", () => ({
    SandwichLeaveService: {
        evaluateEmployeeSandwichLeave: vitest_1.vi.fn(async () => ({ sandwichDates: [] })),
    },
}));
vitest_1.vi.mock("../socket", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
    getIO: vitest_1.vi.fn(() => null),
}));
async function requestApp(app, method, urlPath, body) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                return reject(new Error("Invalid server address"));
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path: urlPath,
                method,
                headers: {
                    ...(payload
                        ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
                        : {}),
                },
            }, (res) => {
                let raw = "";
                res.on("data", (chunk) => (raw += chunk));
                res.on("end", () => {
                    server.close(() => {
                        let parsed = raw;
                        try {
                            parsed = raw ? JSON.parse(raw) : {};
                        }
                        catch { }
                        resolve({ status: res.statusCode || 0, body: parsed });
                    });
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
const HR_ADMIN = {
    userId: "u-hr",
    tenantId: "t-1",
    email: "hr@acme.com",
    roles: ["hr_admin"],
    permissions: ["hrm.attendance.manage", "hrm.documents.manage", "hrm.recruitment.manage", "hrm.shifts.manage"],
};
const EMP_A = {
    userId: "u-emp-a",
    tenantId: "t-1",
    email: "sarah@acme.com",
    roles: ["employee"],
    permissions: ["hrm.attendance.view", "hrm.leave.view"],
};
const EMP_B = {
    userId: "u-emp-b",
    tenantId: "t-1",
    email: "rohan@acme.com",
    roles: ["employee"],
    permissions: ["hrm.attendance.view"],
};
(0, vitest_1.describe)("Phase 1 HR Core — Quick-Hire Provisioning, Attendance IST/Daily/Live, Onboarding, Unified Approvals, Leave Gender, Shell 500s & Audited Deletes", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.user = HR_ADMIN;
        state.txDepth = 0;
        state.events = [];
        state.settingStore.clear();
        state.monthLocked = false;
        state.employeeGender = "Female";
        state.onboarding = null;
        state.onboardingTasks = [];
        state.payrollRun = null;
        state.payslips = [];
        state.shiftSwap = null;
        state.docRequest = null;
        state.referral = null;
        state.timesheet = null;
        state.leaveType = null;
        state.leavePolicy = null;
    });
    // -------------------------------------------------------------------------
    // M-P1-07: Atomic Day-1 Post-Commit Provisioning
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-07: EmployeeService post-commit Day-1 provisioning", () => {
        (0, vitest_1.it)("seeds default shift roster, pro-rated leave accruals (respecting gender), and default onboarding checklist AFTER tx commit", async () => {
            const { EmployeeService } = await Promise.resolve().then(() => __importStar(require("../services/employee.service")));
            await EmployeeService.createEmployeeAtomic("t-1", "u-hr", {
                firstName: "Aarav",
                lastName: "Sharma",
                email: "quick.hire@acme.com",
                employeeCode: "QH-001",
                joinedAt: "2026-07-01",
                gender: "Female",
                departmentId: "dept-1",
                createLoginAccount: true,
                password: "Welcome@1234",
                autoProvisionDay1: true,
            });
            const txEndIdx = state.events.indexOf("tx:end");
            const shiftIdx = state.events.findIndex((e) => e.startsWith("shiftRoster.createMany"));
            const leaveIdx = state.events.findIndex((e) => e.startsWith("leaveLedgerEntry.createMany"));
            const onbIdx = state.events.findIndex((e) => e.startsWith("candidateOnboarding.create"));
            (0, vitest_1.expect)(txEndIdx).toBeGreaterThan(-1);
            (0, vitest_1.expect)(shiftIdx).toBeGreaterThan(txEndIdx);
            (0, vitest_1.expect)(leaveIdx).toBeGreaterThan(txEndIdx);
            (0, vitest_1.expect)(onbIdx).toBeGreaterThan(txEndIdx);
            // Female hire joining July 1 (6/12 months) gets pro-rated Annual (12d) + Maternity (90d), skipping Paternity!
            const leaveCallArgs = mockDb.leaveLedgerEntry.createMany.mock.calls[0][0].data;
            const annualEntry = leaveCallArgs.find((e) => e.leaveTypeId === "lt-annual");
            const matEntry = leaveCallArgs.find((e) => e.leaveTypeId === "lt-mat");
            const patEntry = leaveCallArgs.find((e) => e.leaveTypeId === "lt-pat");
            (0, vitest_1.expect)(annualEntry?.days).toBe(12);
            (0, vitest_1.expect)(matEntry?.days).toBe(90);
            (0, vitest_1.expect)(patEntry).toBeUndefined();
        });
        (0, vitest_1.it)("skips Day-1 provisioning when autoProvisionDay1 is explicitly false", async () => {
            const { EmployeeService } = await Promise.resolve().then(() => __importStar(require("../services/employee.service")));
            await EmployeeService.createEmployeeAtomic("t-1", "u-hr", {
                firstName: "Aarav",
                lastName: "Sharma",
                email: "quick.hire@acme.com",
                employeeCode: "QH-001",
                createLoginAccount: false,
                autoProvisionDay1: false,
            });
            (0, vitest_1.expect)(mockDb.shiftRoster.createMany).not.toHaveBeenCalled();
            (0, vitest_1.expect)(mockDb.leaveLedgerEntry.createMany).not.toHaveBeenCalled();
            (0, vitest_1.expect)(mockDb.candidateOnboarding.create).not.toHaveBeenCalled();
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-10: Regularization Wall-Clock IST Timezone Parsing (No UTC +5h30m Shift)
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-10: Attendance regularization IST wall-clock parsing", () => {
        (0, vitest_1.it)("interprets HH:mm wall-clock time in Asia/Kolkata (09:30 IST -> 04:00Z, NOT 09:30Z)", async () => {
            const { hrAttendanceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-attendance.routes")));
            const { meAttendanceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/me-attendance.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/hr/attendance", hrAttendanceRouter);
            app.use("/api/v1/me/attendance", meAttendanceRouter);
            state.user = HR_ADMIN;
            const hrRes = await requestApp(app, "POST", "/api/v1/hr/attendance/regularizations", {
                employeeId: "emp-a",
                attendanceDate: "2026-12-22",
                proposedIn: "09:30",
                proposedOut: "18:30",
                reason: "Forgot biometric punch",
            });
            (0, vitest_1.expect)(hrRes.status).toBe(201);
            (0, vitest_1.expect)(hrRes.body.proposedIn).toBe("2026-12-22T04:00:00.000Z");
            (0, vitest_1.expect)(hrRes.body.proposedOut).toBe("2026-12-22T13:00:00.000Z");
            state.user = EMP_A;
            const meRes = await requestApp(app, "POST", "/api/v1/me/attendance/regularizations", {
                attendanceDate: "2026-12-22",
                proposedIn: "09:30",
                proposedOut: "18:30",
                reason: "Field client meeting",
            });
            (0, vitest_1.expect)(meRes.status).toBe(201);
            (0, vitest_1.expect)(meRes.body.proposedIn).toBe("2026-12-22T04:00:00.000Z");
            (0, vitest_1.expect)(meRes.body.proposedOut).toBe("2026-12-22T13:00:00.000Z");
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-11: Daily Report Visibility (Zero /me/todo Pollution) + Live Math
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-11: Daily Reports Handoff & Live Attendance Distinct-Employee Math", () => {
        (0, vitest_1.it)("saves ESS daily report without polluting workspaceTodo, surfaces it in HR daily-reports, and counts late in totalPresent", async () => {
            const { meAttendanceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/me-attendance.routes")));
            const { hrAttendanceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-attendance.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/me/attendance", meAttendanceRouter);
            app.use("/api/v1/hr/attendance", hrAttendanceRouter);
            state.user = EMP_A;
            const submitRes = await requestApp(app, "POST", "/api/v1/me/attendance/daily-reports", {
                date: "2026-12-22",
                hours: 8.5,
                tasksCompleted: 4,
                summary: "Shipped Quick-Hire drawer and attendance timezone fixes",
                blockers: "None",
                planForTomorrow: "Run full QA suite",
                status: "submitted",
            });
            (0, vitest_1.expect)(submitRes.status).toBe(201);
            (0, vitest_1.expect)(mockDb.workspaceTodo.create).not.toHaveBeenCalled();
            state.user = HR_ADMIN;
            const hrRes = await requestApp(app, "GET", "/api/v1/hr/attendance/daily-reports?date=2026-12-22&year=2026");
            (0, vitest_1.expect)(hrRes.status).toBe(200);
            (0, vitest_1.expect)(hrRes.body.metrics.totalPresent).toBe(1); // late punch counted inside totalPresent!
            (0, vitest_1.expect)(hrRes.body.metrics.dailyReportsSubmitted).toBe(1);
            const sarahRow = hrRes.body.records.find((r) => r.employeeId === "emp-a");
            (0, vitest_1.expect)(sarahRow?.reportSummary).toContain("Quick-Hire drawer");
            (0, vitest_1.expect)(sarahRow?.tasksCompleted).toBe(4);
        });
        (0, vitest_1.it)("computes live attendance notYetIn using distinct employee IDs without double-subtracting on_leave", async () => {
            const { hrAttendanceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-attendance.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/hr/attendance", hrAttendanceRouter);
            state.user = HR_ADMIN;
            const liveRes = await requestApp(app, "GET", "/api/v1/hr/attendance/live");
            (0, vitest_1.expect)(liveRes.status).toBe(200);
            // totalActive=13, 1 late checked-out punch (emp-a), 1 on_leave (emp-on-leave in both punches & leaves)
            // Distinct accounted = 2 -> notYetIn MUST be 11 (not 10!)
            (0, vitest_1.expect)(liveRes.body.summary).toMatchObject({
                totalActive: 13,
                checkedIn: 0,
                checkedOut: 1,
                late: 1,
                onLeave: 1,
                notYetIn: 11,
            });
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-21: HR Onboarding Parent Status Auto-Advance
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-21: CandidateOnboarding status auto-advance (pending -> in_progress -> completed)", () => {
        (0, vitest_1.it)("recalculates completion percentage and advances parent onboarding status on task updates", async () => {
            const { hrRecruitmentRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-recruitment.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/hr/recruitment", hrRecruitmentRouter);
            state.onboarding = {
                id: "onb-1",
                tenantId: "t-1",
                status: "pending",
                candidate: { id: "cand-1", email: "sarah@acme.com" },
            };
            state.onboardingTasks = [
                { id: "tsk-1", onboardingId: "onb-1", tenantId: "t-1", status: "pending", isMandatory: true },
                { id: "tsk-2", onboardingId: "onb-1", tenantId: "t-1", status: "pending", isMandatory: true },
            ];
            state.user = HR_ADMIN;
            const firstRes = await requestApp(app, "PUT", "/api/v1/hr/recruitment/candidate-onboarding/onb-1/tasks/tsk-1", {
                status: "verified",
            });
            (0, vitest_1.expect)(firstRes.status).toBe(200);
            (0, vitest_1.expect)(firstRes.body.onboardingStatus).toBe("in_progress");
            (0, vitest_1.expect)(firstRes.body.completionPercentage).toBe(50);
            (0, vitest_1.expect)(state.onboarding.status).toBe("in_progress");
            const secondRes = await requestApp(app, "PUT", "/api/v1/hr/recruitment/candidate-onboarding/onb-1/tasks/tsk-2", {
                status: "verified",
            });
            (0, vitest_1.expect)(secondRes.status).toBe(200);
            (0, vitest_1.expect)(secondRes.body.onboardingStatus).toBe("completed");
            (0, vitest_1.expect)(secondRes.body.completionPercentage).toBe(100);
            (0, vitest_1.expect)(state.onboarding.status).toBe("completed");
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-22 & M-P1-08(2): Unified Inbox Expansion & Payroll Persistence
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-22 & M-P1-08(2): Unified Approvals Queue & Payroll exclude-offcycle / request-changes", () => {
        (0, vitest_1.it)("includes WFH, Timesheets, Asset Requests, Encashment, Comp-Off, and Helpdesk Tickets in unified inbox and delegates decisions", async () => {
            const { figmaSuiteRouter } = await Promise.resolve().then(() => __importStar(require("../routes/figma-suite.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/figma-suite", figmaSuiteRouter);
            state.user = HR_ADMIN;
            const inboxRes = await requestApp(app, "GET", "/api/v1/figma-suite/inbox/unified");
            (0, vitest_1.expect)(inboxRes.status).toBe(200);
            const sources = new Set(inboxRes.body.items.map((i) => i.source));
            (0, vitest_1.expect)(sources.has("wfh")).toBe(true);
            (0, vitest_1.expect)(sources.has("timesheet")).toBe(true);
            (0, vitest_1.expect)(sources.has("asset_request")).toBe(true);
            (0, vitest_1.expect)(sources.has("leave_encashment")).toBe(true);
            (0, vitest_1.expect)(sources.has("comp_off")).toBe(true);
            (0, vitest_1.expect)(sources.has("helpdesk_ticket")).toBe(true);
            state.timesheet = { id: "ts-1", tenantId: "t-1", employeeId: "emp-a", status: "pending", date: new Date("2026-12-22") };
            (0, vitest_1.expect)((await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/wfh/wfh-1/decision", { action: "approve" })).status).toBe(200);
            (0, vitest_1.expect)((await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/timesheet/ts-1/decision", { action: "approve" })).status).toBe(200);
            (0, vitest_1.expect)((await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/asset_request/ar-1/decision", { action: "reject", comment: "Out of stock" })).status).toBe(200);
            (0, vitest_1.expect)((await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/leave_encashment/enc-1/decision", { action: "approve" })).status).toBe(200);
            (0, vitest_1.expect)((await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/comp_off/comp-1/decision", { action: "approve" })).status).toBe(200);
            (0, vitest_1.expect)((await requestApp(app, "POST", "/api/v1/figma-suite/inbox/unified/helpdesk_ticket/tk-1/decision", { action: "approve", comment: "Verified TDS" })).status).toBe(200);
            (0, vitest_1.expect)(mockDb.wfhRequest.update).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockDb.timesheet.update).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockDb.assetRequest.update).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockDecideEncashment).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockDecideCompOff).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockDb.helpdeskTicket.update).toHaveBeenCalledTimes(1);
        });
        (0, vitest_1.it)("persists exclude-offcycle and request-changes onto actual Payslip & PayrollRun records instead of dead tenantSettings", async () => {
            const { figmaSuiteRouter } = await Promise.resolve().then(() => __importStar(require("../routes/figma-suite.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/v1/figma-suite", figmaSuiteRouter);
            state.payrollRun = {
                id: "run-1",
                tenantId: "t-1",
                periodMonth: 12,
                periodYear: 2026,
                employeeCount: 2,
                totalAmount: 150000,
                totalDeductions: 15000,
                totalNet: 135000,
                approvalStatus: "pending_approval",
                varianceSummary: {},
                notes: null,
            };
            state.payslips = [
                { id: "ps-1", tenantId: "t-1", payrollRunId: "run-1", employeeId: "emp-a", grossSalary: 100000, deductions: 10000, netSalary: 90000, status: "calculated", isPublished: false, breakdown: {} },
                { id: "ps-2", tenantId: "t-1", payrollRunId: "run-1", employeeId: "emp-b", grossSalary: 50000, deductions: 5000, netSalary: 45000, status: "calculated", isPublished: false, breakdown: {} },
            ];
            state.user = HR_ADMIN;
            const exclRes = await requestApp(app, "POST", "/api/v1/figma-suite/payroll/runs/run-1/exclude-offcycle", {
                employeeIds: ["emp-b"],
                reason: "Missing IFSC",
            });
            (0, vitest_1.expect)(exclRes.status).toBe(200);
            (0, vitest_1.expect)(exclRes.body.excludedPayslipCount).toBe(1);
            (0, vitest_1.expect)(state.payslips[1].status).toBe("excluded_offcycle");
            (0, vitest_1.expect)(state.payrollRun.employeeCount).toBe(1);
            (0, vitest_1.expect)(state.payrollRun.totalNet).toBe(90000);
            (0, vitest_1.expect)(mockDb.setting.upsert).not.toHaveBeenCalled();
            const reqChgRes = await requestApp(app, "POST", "/api/v1/figma-suite/payroll/runs/run-1/request-changes", {
                items: ["Verify overtime hours"],
                note: "Recalculate Q4 bonus",
            });
            (0, vitest_1.expect)(reqChgRes.status).toBe(200);
            (0, vitest_1.expect)(state.payrollRun.approvalStatus).toBe("changes_requested");
            (0, vitest_1.expect)(state.payrollRun.varianceSummary?.latestChangeRequest?.note).toBe("Recalculate Q4 bonus");
            (0, vitest_1.expect)(mockDb.payrollRunComment.create).toHaveBeenCalledTimes(2);
            (0, vitest_1.expect)(mockDb.setting.upsert).not.toHaveBeenCalled();
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-13: Leave Gender Eligibility Enforcement
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-13: Gender eligibility on Leave dry-run & apply", () => {
        (0, vitest_1.it)("blocks Female employee on Paternity Leave and Male employee on Maternity Leave while allowing eligible genders", async () => {
            const { LeaveService } = await Promise.resolve().then(() => __importStar(require("../services/leave.service")));
            // Female employee applying for Paternity Leave -> BLOCKED
            state.employeeGender = "Female";
            state.leaveType = {
                id: "lt-pat",
                tenantId: "t-1",
                name: "Paternity Leave",
                code: "PL",
                daysPerYear: 15,
                isPaid: true,
                status: "active",
                halfDayAllowed: false,
                sandwichRule: false,
            };
            state.leavePolicy = {
                id: "pol-pat",
                tenantId: "t-1",
                leaveTypeId: "lt-pat",
                name: "Paternity Leave Policy",
                code: "LPOL-PAT-01",
                status: "active",
                noticeDays: 0,
                maxConsecutiveDays: 15,
                probationAllowed: true,
                requiresApproval: true,
            };
            const femalePat = await LeaveService.validateDryRun({
                tenantId: "t-1",
                employeeId: "emp-target",
                leaveTypeId: "lt-pat",
                startDate: "2027-02-01",
                endDate: "2027-02-03",
            });
            (0, vitest_1.expect)(femalePat.isValid).toBe(false);
            (0, vitest_1.expect)(femalePat.warnings.some((w) => /restricted to Male employees/i.test(w))).toBe(true);
            await (0, vitest_1.expect)(LeaveService.submitApplication("t-1", "emp-target", {
                leaveTypeId: "lt-pat",
                startDate: "2027-02-01",
                endDate: "2027-02-03",
                reason: "Paternity test",
            })).rejects.toThrow(/restricted to Male employees/i);
            // Male employee applying for Paternity Leave -> ALLOWED
            state.employeeGender = "Male";
            const malePat = await LeaveService.validateDryRun({
                tenantId: "t-1",
                employeeId: "emp-target",
                leaveTypeId: "lt-pat",
                startDate: "2027-02-01",
                endDate: "2027-02-03",
            });
            (0, vitest_1.expect)(malePat.isValid).toBe(true);
            // Male employee applying for Maternity Leave -> BLOCKED
            state.leaveType = {
                id: "lt-mat",
                tenantId: "t-1",
                name: "Maternity Leave",
                code: "ML",
                daysPerYear: 90,
                isPaid: true,
                status: "active",
                halfDayAllowed: false,
                sandwichRule: false,
            };
            state.leavePolicy = {
                id: "pol-mat",
                tenantId: "t-1",
                leaveTypeId: "lt-mat",
                name: "Maternity Leave Policy",
                code: "LPOL-MAT-01",
                status: "active",
                noticeDays: 0,
                maxConsecutiveDays: 90,
                probationAllowed: true,
                requiresApproval: true,
            };
            const maleMat = await LeaveService.validateDryRun({
                tenantId: "t-1",
                employeeId: "emp-target",
                leaveTypeId: "lt-mat",
                startDate: "2027-02-01",
                endDate: "2027-02-10",
            });
            (0, vitest_1.expect)(maleMat.isValid).toBe(false);
            (0, vitest_1.expect)(maleMat.warnings.some((w) => /restricted to Female employees/i.test(w))).toBe(true);
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-24: Auxiliary Shell 500 Fixes
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-24: Auxiliary shell endpoints return graceful 200 instead of 500", () => {
        (0, vitest_1.it)("returns 200 { enabled: false } from GET /api/pusher/config even when unconfigured or on error", async () => {
            const { pusherRouter } = await Promise.resolve().then(() => __importStar(require("../routes/pusher.routes")));
            const app = (0, express_1.default)();
            app.use("/api/pusher", pusherRouter);
            state.user = EMP_A;
            const unconfiguredRes = await requestApp(app, "GET", "/api/pusher/config");
            (0, vitest_1.expect)(unconfiguredRes.status).toBe(200);
            (0, vitest_1.expect)(unconfiguredRes.body.enabled).toBe(false);
            (0, vitest_1.expect)(unconfiguredRes.body.data.enabled).toBe(false);
            mockPusherGetConfig.mockRejectedValueOnce(new Error("DB timeout"));
            const fallbackRes = await requestApp(app, "GET", "/api/pusher/config");
            (0, vitest_1.expect)(fallbackRes.status).toBe(200);
            (0, vitest_1.expect)(fallbackRes.body.enabled).toBe(false);
        });
        (0, vitest_1.it)("returns 200 { popups: [] } from GET /api/platform/notifications/popups/active on empty config or error", async () => {
            const { platformGlobalNotificationsRouter } = await Promise.resolve().then(() => __importStar(require("../routes/global-notifications.routes")));
            const app = (0, express_1.default)();
            app.use("/api/platform/notifications", platformGlobalNotificationsRouter);
            state.user = EMP_A;
            const okRes = await requestApp(app, "GET", "/api/platform/notifications/popups/active");
            (0, vitest_1.expect)(okRes.status).toBe(200);
            (0, vitest_1.expect)(okRes.body.popups).toEqual([]);
            mockGetActivePopups.mockRejectedValueOnce(new Error("Missing notification config"));
            const errRes = await requestApp(app, "GET", "/api/platform/notifications/popups/active");
            (0, vitest_1.expect)(errRes.status).toBe(200);
            (0, vitest_1.expect)(errRes.body.popups).toEqual([]);
            (0, vitest_1.expect)(errRes.body.data.popups).toEqual([]);
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-28: POST /api/hr/documents employeeId + 4 Audited DELETE Endpoints
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-28: Document employeeId persistence & audited DELETE endpoints", () => {
        (0, vitest_1.it)("persists and returns employeeId on POST /api/hr/documents", async () => {
            const { hrDocumentsRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-documents.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/hr/documents", hrDocumentsRouter);
            state.user = HR_ADMIN;
            const res = await requestApp(app, "POST", "/api/hr/documents", {
                title: "PAN Card Copy",
                employeeId: "emp-target",
                category: "KYC",
                fileUrl: "/uploads/pan.pdf",
            });
            (0, vitest_1.expect)(res.status).toBe(201);
            (0, vitest_1.expect)(res.body.employeeId).toBe("emp-target");
            (0, vitest_1.expect)(mockDb.companyDocument.create).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                data: vitest_1.expect.objectContaining({ employeeId: "emp-target" }),
            }));
        });
        (0, vitest_1.it)("enforces RBAC/ownership and logs audits for DELETE swaps, document requests, referrals, and timesheets", async () => {
            const { shiftsRouter } = await Promise.resolve().then(() => __importStar(require("../routes/shifts.routes")));
            const { hrDocumentsRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-documents.routes")));
            const { hrRecruitmentRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-recruitment.routes")));
            const { hrAttendanceRouter } = await Promise.resolve().then(() => __importStar(require("../routes/hr-attendance.routes")));
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/shifts", shiftsRouter);
            app.use("/api/hr/documents", hrDocumentsRouter);
            app.use("/api/v1/hr/recruitment", hrRecruitmentRouter);
            app.use("/api/v1/hr/attendance", hrAttendanceRouter);
            // 1. Shift swap delete: non-owner blocked 403, self-pending allowed 200
            state.shiftSwap = {
                id: "sw-del-1",
                tenantId: "t-1",
                requesterEmployeeId: "emp-a",
                targetEmployeeId: "emp-b",
                shiftDate: new Date("2026-12-25"),
                status: "pending_peer",
            };
            state.user = EMP_B;
            (0, vitest_1.expect)((await requestApp(app, "DELETE", "/api/shifts/swaps/sw-del-1")).status).toBe(403);
            state.user = EMP_A;
            const swapDel = await requestApp(app, "DELETE", "/api/shifts/swaps/sw-del-1");
            (0, vitest_1.expect)(swapDel.status).toBe(200);
            (0, vitest_1.expect)(swapDel.body.deletedId).toBe("sw-del-1");
            // 2. Document request delete: non-owner blocked 403, self-pending & HR allowed 200
            state.docRequest = {
                id: "dr-del-1",
                tenantId: "t-1",
                employeeId: "emp-a",
                letterType: "BONAFIDE",
                status: "PENDING",
            };
            state.user = EMP_B;
            (0, vitest_1.expect)((await requestApp(app, "DELETE", "/api/hr/documents/requests/dr-del-1")).status).toBe(403);
            state.user = HR_ADMIN;
            const docDel = await requestApp(app, "DELETE", "/api/hr/documents/requests/dr-del-1");
            (0, vitest_1.expect)(docDel.status).toBe(200);
            (0, vitest_1.expect)(docDel.body.deletedId).toBe("dr-del-1");
            // 3. Referral delete: non-owner blocked 403, self-pending allowed 200
            state.referral = {
                id: "ref-del-1",
                tenantId: "t-1",
                referrerId: "emp-a",
                referralCode: "REF-ABC123",
                refereeEmail: "friend@example.com",
                status: "pending",
            };
            state.user = EMP_B;
            (0, vitest_1.expect)((await requestApp(app, "DELETE", "/api/v1/hr/recruitment/referrals/ref-del-1")).status).toBe(403);
            state.user = EMP_A;
            const refDel = await requestApp(app, "DELETE", "/api/v1/hr/recruitment/referrals/ref-del-1");
            (0, vitest_1.expect)(refDel.status).toBe(200);
            (0, vitest_1.expect)(refDel.body.deletedId).toBe("ref-del-1");
            // 4. Timesheet delete: HR allowed on unlocked approved entry (200), blocked 423 when month locked
            state.timesheet = {
                id: "ts-del-1",
                tenantId: "t-1",
                employeeId: "emp-a",
                date: new Date("2026-12-22"),
                hours: 8,
                status: "approved",
            };
            state.user = HR_ADMIN;
            state.monthLocked = true;
            (0, vitest_1.expect)((await requestApp(app, "DELETE", "/api/v1/hr/attendance/timesheets/ts-del-1")).status).toBe(423);
            state.monthLocked = false;
            const tsDel = await requestApp(app, "DELETE", "/api/v1/hr/attendance/timesheets/ts-del-1");
            (0, vitest_1.expect)(tsDel.status).toBe(200);
            (0, vitest_1.expect)(tsDel.body.deletedId).toBe("ts-del-1");
            (0, vitest_1.expect)(mockAuditLogMutation).toHaveBeenCalledTimes(4);
        });
    });
});
