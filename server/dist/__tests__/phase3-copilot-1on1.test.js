"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockDb, mockAuditLogMutation } = vitest_1.vi.hoisted(() => {
    const s = {
        user: null,
        settings: new Map(),
        employees: [],
        leaveTypes: [],
        leaveRequests: [],
        payslips: [],
        tickets: [],
        ticketComments: [],
        attendance: [],
        regularizations: [],
        appraisalParticipants: [],
        okrReviews: [],
        salaryAssignments: [],
        audits: [],
    };
    const mockAuditLogMutation = vitest_1.vi.fn(async (params) => {
        const entry = { id: `audit-${s.audits.length + 1}`, createdAt: new Date(), ...params };
        s.audits.push(entry);
        return entry;
    });
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (fnOrArr) => {
            if (Array.isArray(fnOrArr))
                return Promise.all(fnOrArr);
            return fnOrArr(dbOps);
        }),
        setting: {
            findUnique: vitest_1.vi.fn(async ({ where }) => {
                const key = `${where.scope_scopeId_key.scopeId}:${where.scope_scopeId_key.key}`;
                return s.settings.get(key) || null;
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
                const key = `${where.scope_scopeId_key.scopeId}:${where.scope_scopeId_key.key}`;
                const existing = s.settings.get(key);
                const next = existing
                    ? { ...existing, ...update, valueJson: update.valueJson }
                    : { id: `set-${s.settings.size + 1}`, ...create };
                s.settings.set(key, next);
                return next;
            }),
        },
        employee: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.employees.find((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.id && e.id !== where.id)
                        return false;
                    if (where?.userId && e.userId !== where.userId)
                        return false;
                    if (where?.email) {
                        const target = typeof where.email === "string" ? where.email : where.email.equals;
                        if (target && e.email.toLowerCase() !== String(target).toLowerCase())
                            return false;
                    }
                    if (where?.status?.notIn && where.status.notIn.includes(e.status))
                        return false;
                    return true;
                }) || null);
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.employees.filter((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.id?.in && !where.id.in.includes(e.id))
                        return false;
                    if (where?.managerId && e.managerId !== where.managerId)
                        return false;
                    if (where?.status && typeof where.status === "string" && e.status !== where.status)
                        return false;
                    if (where?.status?.notIn && where.status.notIn.includes(e.status))
                        return false;
                    if (where?.phone?.not === null && !e.phone)
                        return false;
                    return true;
                });
            }),
        },
        leaveType: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.leaveTypes.filter((lt) => (!where?.tenantId || lt.tenantId === where.tenantId) && (!where?.status || lt.status === where.status))),
        },
        leaveRequest: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.leaveRequests.find((r) => {
                    if (where?.tenantId && r.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && r.employeeId !== where.employeeId)
                        return false;
                    if (where?.status?.in && !where.status.in.includes(r.status))
                        return false;
                    if (where?.startDate?.lte && new Date(r.startDate) > new Date(where.startDate.lte))
                        return false;
                    if (where?.endDate?.gte && new Date(r.endDate) < new Date(where.endDate.gte))
                        return false;
                    return true;
                }) || null);
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.leaveRequests
                    .filter((r) => {
                    if (where?.tenantId && r.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId) {
                        if (typeof where.employeeId === "string" && r.employeeId !== where.employeeId)
                            return false;
                        if (where.employeeId?.in && !where.employeeId.in.includes(r.employeeId))
                            return false;
                    }
                    if (where?.status) {
                        if (typeof where.status === "string" && r.status !== where.status)
                            return false;
                        if (where.status?.in && !where.status.in.includes(r.status))
                            return false;
                    }
                    return true;
                })
                    .map((r) => ({
                    ...r,
                    employee: s.employees.find((e) => e.id === r.employeeId) || null,
                    leaveType: s.leaveTypes.find((lt) => lt.id === r.leaveTypeId) || null,
                }));
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = {
                    id: `lr-${s.leaveRequests.length + 1}`,
                    createdAt: new Date(),
                    ...data,
                };
                s.leaveRequests.push(created);
                return created;
            }),
            updateMany: vitest_1.vi.fn(async ({ where, data }) => {
                let count = 0;
                for (const r of s.leaveRequests) {
                    if (r.id === where.id && (!where.tenantId || r.tenantId === where.tenantId)) {
                        Object.assign(r, data);
                        count += 1;
                    }
                }
                return { count };
            }),
        },
        attendanceRegularization: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.regularizations.filter((reg) => {
                if (where?.tenantId && reg.tenantId !== where.tenantId)
                    return false;
                if (where?.employeeId) {
                    if (typeof where.employeeId === "string" && reg.employeeId !== where.employeeId)
                        return false;
                    if (where.employeeId?.in && !where.employeeId.in.includes(reg.employeeId))
                        return false;
                }
                if (where?.status && reg.status !== where.status)
                    return false;
                return true;
            })),
        },
        payslip: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const matched = s.payslips
                    .filter((p) => {
                    if (where?.tenantId && p.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && p.employeeId !== where.employeeId)
                        return false;
                    if (where?.isPublished !== undefined && p.isPublished !== where.isPublished)
                        return false;
                    if (where?.periodMonth !== undefined && p.periodMonth !== where.periodMonth)
                        return false;
                    if (where?.periodYear !== undefined && p.periodYear !== where.periodYear)
                        return false;
                    return true;
                })
                    .sort((a, b) => b.periodYear - a.periodYear || b.periodMonth - a.periodMonth);
                return matched[0] || null;
            }),
        },
        helpdeskTicket: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.tickets.filter((t) => {
                if (where?.tenantId && t.tenantId !== where.tenantId)
                    return false;
                if (where?.employeeId && t.employeeId !== where.employeeId)
                    return false;
                if (where?.status?.in && !where.status.in.includes(t.status))
                    return false;
                return true;
            })),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `tkt-${s.tickets.length + 1}`, createdAt: new Date(), ...data };
                s.tickets.push(created);
                return created;
            }),
            updateMany: vitest_1.vi.fn(async ({ where, data }) => {
                let count = 0;
                for (const t of s.tickets) {
                    if (t.id === where.id && (!where.tenantId || t.tenantId === where.tenantId)) {
                        Object.assign(t, data);
                        count += 1;
                    }
                }
                return { count };
            }),
        },
        helpdeskComment: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const c = { id: `cmt-${s.ticketComments.length + 1}`, createdAt: new Date(), ...data };
                s.ticketComments.push(c);
                return c;
            }),
        },
        attendance: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.attendance.filter((a) => {
                if (where?.tenantId && a.tenantId !== where.tenantId)
                    return false;
                if (where?.employeeId?.in && !where.employeeId.in.includes(a.employeeId))
                    return false;
                return true;
            })),
        },
        companyDocument: { findMany: vitest_1.vi.fn(async () => []) },
        announcement: { findMany: vitest_1.vi.fn(async () => []) },
        appraisalParticipant: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.appraisalParticipants
                .filter((p) => !where?.tenantId || p.tenantId === where.tenantId)
                .map((p) => ({
                ...p,
                employee: s.employees.find((e) => e.id === p.employeeId) || null,
            }))),
        },
        okrReview: {
            findMany: vitest_1.vi.fn(async () => s.okrReviews),
        },
        employeeSalaryAssignment: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.salaryAssignments.filter((a) => {
                if (where?.tenantId && a.tenantId !== where.tenantId)
                    return false;
                if (where?.isCurrent !== undefined && a.isCurrent !== where.isCurrent)
                    return false;
                if (where?.employeeId?.in && !where.employeeId.in.includes(a.employeeId))
                    return false;
                return true;
            })),
            updateMany: vitest_1.vi.fn(async ({ where, data }) => {
                let count = 0;
                for (const a of s.salaryAssignments) {
                    if (a.tenantId === where.tenantId &&
                        a.employeeId === where.employeeId &&
                        (where.isCurrent === undefined || a.isCurrent === where.isCurrent)) {
                        Object.assign(a, data);
                        count += 1;
                    }
                }
                return { count };
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = {
                    id: `sal-assign-${s.salaryAssignments.length + 1}`,
                    createdAt: new Date(),
                    ...data,
                };
                s.salaryAssignments.push(created);
                return created;
            }),
        },
    };
    return { state: s, mockDb: dbOps, mockAuditLogMutation };
});
vitest_1.vi.mock("../prisma", () => ({
    rawPrisma: mockDb,
    prisma: mockDb,
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: {
        logMutation: mockAuditLogMutation,
        log: mockAuditLogMutation,
        record: mockAuditLogMutation,
    },
}));
vitest_1.vi.mock("../services/leave.service", () => {
    class LeaveHttpError extends Error {
        status;
        code;
        details;
        constructor(message, status = 400, code, details) {
            super(message);
            this.status = status;
            this.code = code;
            this.details = details;
        }
    }
    return {
        LeaveHttpError,
        LeaveService: {
            getEmployeeDetailedBalances: vitest_1.vi.fn(async (_tenantId, employeeId) => {
                return state.leaveTypes.map((lt) => {
                    const used = state.leaveRequests
                        .filter((r) => r.employeeId === employeeId && r.leaveTypeId === lt.id && r.status === "approved")
                        .reduce((acc, r) => acc + Number(r.days || 0), 0);
                    const pending = state.leaveRequests
                        .filter((r) => r.employeeId === employeeId && r.leaveTypeId === lt.id && r.status === "pending")
                        .reduce((acc, r) => acc + Number(r.days || 0), 0);
                    return {
                        leaveTypeId: lt.id,
                        leaveTypeName: lt.name,
                        leaveTypeCode: lt.code,
                        totalEntitlement: lt.daysPerYear,
                        used,
                        pending,
                        available: Math.max(0, lt.daysPerYear - used - pending),
                    };
                });
            }),
            validateDryRun: vitest_1.vi.fn(async (opts) => {
                const lt = state.leaveTypes.find((t) => t.id === opts.leaveTypeId);
                const s = new Date(opts.startDate);
                const e = new Date(opts.endDate);
                const days = opts.halfDay ? 0.5 : Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
                return {
                    isValid: true,
                    warnings: [],
                    effectiveDays: days,
                    availableBalance: lt ? lt.daysPerYear : 10,
                };
            }),
            submitApplication: vitest_1.vi.fn(async (tenantId, employeeId, data) => {
                const s = new Date(data.startDate);
                const e = new Date(data.endDate);
                const days = data.halfDay ? 0.5 : Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
                return mockDb.leaveRequest.create({
                    data: {
                        tenantId,
                        employeeId,
                        leaveTypeId: data.leaveTypeId,
                        startDate: s,
                        endDate: e,
                        days,
                        status: "pending",
                        reason: data.reason,
                        halfDay: Boolean(data.halfDay),
                    },
                });
            }),
            cancelApplication: vitest_1.vi.fn(async (tenantId, requestId, _actorId, reason) => {
                await mockDb.leaveRequest.updateMany({
                    where: { id: requestId, tenantId },
                    data: { status: "cancelled", rejectionReason: reason },
                });
                return { id: requestId, status: "cancelled" };
            }),
        },
    };
});
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!state.user) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        req.user = state.user;
        return next();
    },
}));
const hr_copilot_1on1_routes_1 = require("../routes/hr-copilot-1on1.routes");
const hr_copilot_agent_service_1 = require("../services/hr-copilot-agent.service");
function buildTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/v1/figma-suite/copilot", hr_copilot_1on1_routes_1.copilotAgentRouter);
    app.use("/api/hr/performance/one-on-ones", hr_copilot_1on1_routes_1.hr1on1Router);
    app.use("/api/me/performance/one-on-ones", hr_copilot_1on1_routes_1.me1on1Router);
    app.use("/api/hr/performance/merit-sync", hr_copilot_1on1_routes_1.hrMeritSyncRouter);
    return app;
}
async function reqJson(app, method, path, body, headers) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: {
                    ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
                    ...(headers || {}),
                },
            }, (res) => {
                let raw = "";
                res.on("data", (chunk) => (raw += chunk));
                res.on("end", () => {
                    server.close(() => {
                        try {
                            resolve({ status: res.statusCode || 500, body: raw ? JSON.parse(raw) : {}, rawText: raw });
                        }
                        catch {
                            resolve({ status: res.statusCode || 500, body: raw, rawText: raw });
                        }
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
function seedWorkspace() {
    state.settings.clear();
    state.leaveRequests = [];
    state.tickets = [];
    state.ticketComments = [];
    state.regularizations = [];
    state.audits = [];
    state.employees = [
        {
            id: "emp-hr",
            tenantId: "t-1",
            userId: "u-hr",
            firstName: "Priya",
            lastName: "Sharma",
            email: "hr@acme.com",
            phone: "+919800000001",
            employeeCode: "HR001",
            position: "HR Admin",
            managerId: null,
            departmentId: "dept-hr",
            department: { id: "dept-hr", name: "People Ops" },
            status: "active",
            salary: 120000,
        },
        {
            id: "emp-mgr",
            tenantId: "t-1",
            userId: "u-mgr",
            firstName: "Arjun",
            lastName: "Mehta",
            email: "manager@acme.com",
            phone: "+919800000002",
            employeeCode: "ENG010",
            position: "Engineering Manager",
            managerId: "emp-hr",
            departmentId: "dept-eng",
            department: { id: "dept-eng", name: "Engineering" },
            status: "active",
            salary: 150000,
        },
        {
            id: "emp-ic",
            tenantId: "t-1",
            userId: "u-ic",
            firstName: "Sarah",
            lastName: "Connor",
            email: "sarah@acme.com",
            phone: "+919811223344",
            employeeCode: "ENG101",
            position: "Senior Engineer",
            managerId: "emp-mgr",
            departmentId: "dept-eng",
            department: { id: "dept-eng", name: "Engineering" },
            status: "active",
            salary: 100000,
        },
        {
            id: "emp-ic-2",
            tenantId: "t-1",
            userId: "u-ic-2",
            firstName: "Kavya",
            lastName: "Nair",
            email: "kavya@acme.com",
            phone: "+919822334455",
            employeeCode: "ENG102",
            position: "Product Engineer",
            managerId: "emp-mgr",
            departmentId: "dept-eng",
            department: { id: "dept-eng", name: "Engineering" },
            status: "active",
            salary: 66666.67,
        },
    ];
    state.leaveTypes = [
        { id: "lt-sl", tenantId: "t-1", name: "Sick Leave", code: "SL", daysPerYear: 10, status: "active" },
        { id: "lt-cl", tenantId: "t-1", name: "Casual Leave", code: "CL", daysPerYear: 12, status: "active" },
        { id: "lt-el", tenantId: "t-1", name: "Earned Leave", code: "EL", daysPerYear: 15, status: "active" },
    ];
    state.payslips = [
        {
            id: "ps-dec-draft",
            tenantId: "t-1",
            employeeId: "emp-ic",
            periodMonth: 12,
            periodYear: 2026,
            grossSalary: 100000,
            deductions: 15000,
            netSalary: 85000,
            status: "draft",
            isPublished: false,
            publishedAt: null,
        },
        {
            id: "ps-nov-pub",
            tenantId: "t-1",
            employeeId: "emp-ic",
            periodMonth: 11,
            periodYear: 2026,
            grossSalary: 100000,
            deductions: 14000,
            netSalary: 86000,
            status: "published",
            isPublished: true,
            publishedAt: new Date("2026-12-01T00:00:00Z"),
        },
    ];
    state.attendance = [
        { id: "att-1", tenantId: "t-1", employeeId: "emp-ic", date: new Date("2026-12-22T00:00:00Z"), status: "present", checkIn: new Date("2026-12-22T04:00:00Z") },
        { id: "att-2", tenantId: "t-1", employeeId: "emp-ic-2", date: new Date("2026-12-22T00:00:00Z"), status: "on_leave", checkIn: null },
        { id: "att-3", tenantId: "t-1", employeeId: "emp-mgr", date: new Date("2026-12-22T00:00:00Z"), status: "late", checkIn: new Date("2026-12-22T05:15:00Z") },
    ];
    state.salaryAssignments = [
        {
            id: "sa-ic-1",
            tenantId: "t-1",
            employeeId: "emp-ic",
            structureId: "struct-1",
            ctcAnnual: 1200000,
            ctcMonthly: 100000,
            effectiveFrom: new Date("2026-04-01"),
            isCurrent: true,
            taxRegime: "new",
            items: [],
        },
        {
            id: "sa-ic-2",
            tenantId: "t-1",
            employeeId: "emp-ic-2",
            structureId: "struct-1",
            ctcAnnual: 800000,
            ctcMonthly: 66666.67,
            effectiveFrom: new Date("2026-04-01"),
            isCurrent: true,
            taxRegime: "new",
            items: [],
        },
    ];
    state.appraisalParticipants = [
        {
            id: "ap-1",
            tenantId: "t-1",
            cycleId: "cyc-2026",
            employeeId: "emp-ic",
            departmentId: "dept-eng",
            stage: "published",
            calibratedRating: 5,
            computedWeightedScore: 4.9,
            managerScore: 5,
            cycle: { id: "cyc-2026", name: "FY 2026-27 Annual Appraisal", code: "FY26", financialYear: "2026-27" },
        },
        {
            id: "ap-2",
            tenantId: "t-1",
            cycleId: "cyc-2026",
            employeeId: "emp-ic-2",
            departmentId: "dept-eng",
            stage: "calibrated",
            calibratedRating: 3,
            computedWeightedScore: 3.1,
            managerScore: 3,
            cycle: { id: "cyc-2026", name: "FY 2026-27 Annual Appraisal", code: "FY26", financialYear: "2026-27" },
        },
    ];
}
const USERS = {
    hr: { userId: "u-hr", tenantId: "t-1", email: "hr@acme.com", roles: ["hr_admin"], permissions: ["hrm.*"] },
    manager: { userId: "u-mgr", tenantId: "t-1", email: "manager@acme.com", roles: ["manager"], permissions: ["hrm.performance.view"] },
    ic: { userId: "u-ic", tenantId: "t-1", email: "sarah@acme.com", roles: ["employee"], permissions: ["hrm.leave.view"] },
    ic2: { userId: "u-ic-2", tenantId: "t-1", email: "kavya@acme.com", roles: ["employee"], permissions: ["hrm.leave.view"] },
};
(0, vitest_1.describe)("Phase 3 Track 4 — Omnichannel HR Super Agent, 7-Day Reversible Undo, 1:1 Coaching Notes & Appraisal Merit Sync", () => {
    (0, vitest_1.beforeEach)(() => {
        seedWorkspace();
        vitest_1.vi.clearAllMocks();
    });
    // =========================================================================
    // 1. DETERMINISTIC NL PARSER ACROSS ALL 6 INTENTS
    // =========================================================================
    (0, vitest_1.describe)("1. Deterministic Natural-Language Intent & Entity Parser", () => {
        (0, vitest_1.it)("parses all 6 core HR intents and extracts dates, categories, and months cleanly", () => {
            const ref = "2026-12-22";
            const p1 = (0, hr_copilot_agent_service_1.parseNaturalLanguageIntent)("How many leaves do I have left?", ref);
            (0, vitest_1.expect)(p1.intent).toBe("check_leave_balance");
            (0, vitest_1.expect)(p1.actionType).toBe("read");
            const p2a = (0, hr_copilot_agent_service_1.parseNaturalLanguageIntent)("Apply sick leave tomorrow", ref);
            (0, vitest_1.expect)(p2a.intent).toBe("apply_leave");
            (0, vitest_1.expect)(p2a.actionType).toBe("write");
            (0, vitest_1.expect)(p2a.entities.leaveTypeHint).toBe("sick");
            (0, vitest_1.expect)(p2a.entities.startDate).toBe("2026-12-23");
            (0, vitest_1.expect)(p2a.entities.endDate).toBe("2026-12-23");
            (0, vitest_1.expect)(p2a.entities.days).toBe(1);
            const p2b = (0, hr_copilot_agent_service_1.parseNaturalLanguageIntent)("Apply casual leave from 2026-12-28 to 2026-12-29 for family event", ref);
            (0, vitest_1.expect)(p2b.intent).toBe("apply_leave");
            (0, vitest_1.expect)(p2b.entities.leaveTypeHint).toBe("casual");
            (0, vitest_1.expect)(p2b.entities.startDate).toBe("2026-12-28");
            (0, vitest_1.expect)(p2b.entities.endDate).toBe("2026-12-29");
            (0, vitest_1.expect)(p2b.entities.days).toBe(2);
            (0, vitest_1.expect)(p2b.entities.reason).toBe("family event");
            const p3 = (0, hr_copilot_agent_service_1.parseNaturalLanguageIntent)("Download November payslip", ref);
            (0, vitest_1.expect)(p3.intent).toBe("view_payslip");
            (0, vitest_1.expect)(p3.entities.payslipMonth).toBe(11);
            const p4 = (0, hr_copilot_agent_service_1.parseNaturalLanguageIntent)("Raise a payroll ticket: HRA mismatch", ref);
            (0, vitest_1.expect)(p4.intent).toBe("raise_ticket");
            (0, vitest_1.expect)(p4.actionType).toBe("write");
            (0, vitest_1.expect)(p4.entities.ticketCategory).toBe("Payroll & Salary");
            (0, vitest_1.expect)(p4.entities.ticketSubject).toBe("HRA mismatch");
            const p5 = (0, hr_copilot_agent_service_1.parseNaturalLanguageIntent)("Show pending approvals", ref);
            (0, vitest_1.expect)(p5.intent).toBe("pending_approvals");
            const p6 = (0, hr_copilot_agent_service_1.parseNaturalLanguageIntent)("Show team attendance today", ref);
            (0, vitest_1.expect)(p6.intent).toBe("team_attendance_today");
        });
    });
    // =========================================================================
    // 2. COPILOT LIVE ENDPOINTS, DRY-RUN -> EXECUTE -> 7-DAY UNDO & >7D EXPIRED 409
    // =========================================================================
    (0, vitest_1.describe)("2. Copilot Dry-Run -> Execute -> 7-Day Reversible Undo & Strict Payslip/RBAC Guards", () => {
        (0, vitest_1.it)("returns live leave balance and strictly published payslip only (never unpublished draft)", async () => {
            const app = buildTestApp();
            state.user = USERS.ic;
            const balRes = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/command", {
                message: "Check my leave balance",
            });
            (0, vitest_1.expect)(balRes.status).toBe(200);
            (0, vitest_1.expect)(balRes.body.intent).toBe("check_leave_balance");
            (0, vitest_1.expect)(balRes.body.data.totalRemaining).toBe(37); // 10 + 12 + 15
            (0, vitest_1.expect)(balRes.body.data.balances).toHaveLength(3);
            // Should return Nov 2026 published payslip and NEVER Dec 2026 unpublished draft
            const slipRes = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/command", {
                message: "Show my latest payslip",
            });
            (0, vitest_1.expect)(slipRes.status).toBe(200);
            (0, vitest_1.expect)(slipRes.body.data.payslip.id).toBe("ps-nov-pub");
            (0, vitest_1.expect)(slipRes.body.data.payslip.isPublished).toBe(true);
            (0, vitest_1.expect)(slipRes.body.data.payslip.pdfDownloadUrl).toBe("/api/v1/me/payroll/payslips/ps-nov-pub/download/pdf");
        });
        (0, vitest_1.it)("enforces dry-run preview before apply_leave execute, supports 7-day undo, enforces owner RBAC, and rejects >7d with 409 UNDO_WINDOW_EXPIRED", async () => {
            const app = buildTestApp();
            state.user = USERS.ic;
            // Step 1: Dry-Run Preview (no DB mutation)
            const previewRes = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/command", {
                message: "Apply casual leave from 2026-12-28 to 2026-12-29 for family event",
                mode: "preview",
                channel: "web",
            });
            (0, vitest_1.expect)(previewRes.status).toBe(200);
            (0, vitest_1.expect)(previewRes.body.requiresConfirmation).toBe(true);
            (0, vitest_1.expect)(previewRes.body.preview.leaveTypeName).toBe("Casual Leave");
            (0, vitest_1.expect)(previewRes.body.preview.days).toBe(2);
            (0, vitest_1.expect)(state.leaveRequests).toHaveLength(0);
            // Step 2: Explicit Execute
            const execRes = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/command", {
                message: "Apply casual leave from 2026-12-28 to 2026-12-29 for family event",
                mode: "execute",
                channel: "web",
            });
            (0, vitest_1.expect)(execRes.status).toBe(200);
            (0, vitest_1.expect)(state.leaveRequests).toHaveLength(1);
            (0, vitest_1.expect)(execRes.body.receipt).toBeDefined();
            const actionId = execRes.body.receipt.id;
            const revWindowDays = (new Date(execRes.body.receipt.reversibleUntil).getTime() -
                new Date(execRes.body.receipt.createdAt).getTime()) /
                86400000;
            (0, vitest_1.expect)(Math.round(revWindowDays)).toBe(7);
            // Step 3: Another IC cannot undo Sarah's receipt -> 403
            state.user = USERS.ic2;
            const forbiddenUndo = await reqJson(app, "POST", `/api/v1/figma-suite/copilot/actions/${actionId}/undo`, { reason: "Unauthorized attempt" });
            (0, vitest_1.expect)(forbiddenUndo.status).toBe(403);
            (0, vitest_1.expect)(forbiddenUndo.body.code).toBe("UNDO_FORBIDDEN");
            // Step 4: Owner undoes cleanly within 7 days -> LeaveRequest cancelled
            state.user = USERS.ic;
            const undoRes = await reqJson(app, "POST", `/api/v1/figma-suite/copilot/actions/${actionId}/undo`, { reason: "Plans changed" });
            (0, vitest_1.expect)(undoRes.status).toBe(200);
            (0, vitest_1.expect)(undoRes.body.receipt.status).toBe("undone");
            (0, vitest_1.expect)(state.leaveRequests[0].status).toBe("cancelled");
            // Step 5: Raise a payroll ticket via preview -> execute -> simulate >7d expiration -> 409 UNDO_WINDOW_EXPIRED
            const ticketExec = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/command", {
                message: "Raise a payroll ticket: HRA mismatch",
                mode: "execute",
                channel: "mobile",
            });
            (0, vitest_1.expect)(ticketExec.status).toBe(200);
            (0, vitest_1.expect)(state.tickets).toHaveLength(1);
            (0, vitest_1.expect)(state.tickets[0].category).toBe("Payroll & Salary");
            (0, vitest_1.expect)(state.tickets[0].subject).toBe("HRA mismatch");
            const ticketActionId = ticketExec.body.receipt.id;
            // Backdate reversibleUntil to 8 days ago to simulate expired >7d window
            const storedSetting = state.settings.get("t-1:copilot_action_receipts");
            const targetReceipt = storedSetting.valueJson.find((r) => r.id === ticketActionId);
            targetReceipt.reversibleUntil = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            const expiredUndo = await reqJson(app, "POST", `/api/v1/figma-suite/copilot/actions/${ticketActionId}/undo`, { reason: "Too late" });
            (0, vitest_1.expect)(expiredUndo.status).toBe(409);
            (0, vitest_1.expect)(expiredUndo.body.code).toBe("UNDO_WINDOW_EXPIRED");
        });
        (0, vitest_1.it)("enforces RBAC: blocks plain IC from team attendance (403), scopes IC approvals to self, allows Manager/HR team attendance", async () => {
            const app = buildTestApp();
            // Seed a pending leave for Kavya (emp-ic-2) and Sarah (emp-ic)
            state.leaveRequests.push({ id: "lr-other", tenantId: "t-1", employeeId: "emp-ic-2", leaveTypeId: "lt-cl", status: "pending", days: 1, startDate: new Date("2026-12-28"), endDate: new Date("2026-12-28") }, { id: "lr-self", tenantId: "t-1", employeeId: "emp-ic", leaveTypeId: "lt-sl", status: "pending", days: 1, startDate: new Date("2026-12-29"), endDate: new Date("2026-12-29") });
            // Plain IC blocked from team attendance -> 403!
            state.user = USERS.ic;
            const icTeamAtt = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/command", {
                message: "Show team attendance today",
                referenceDate: "2026-12-22",
            });
            (0, vitest_1.expect)(icTeamAtt.status).toBe(403);
            (0, vitest_1.expect)(icTeamAtt.body.code).toBe("HR_OR_MANAGER_REQUIRED");
            // Plain IC pending approvals returns ONLY self requests (never Kavya's)
            const icApprovals = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/command", {
                message: "Show pending approvals",
            });
            (0, vitest_1.expect)(icApprovals.status).toBe(200);
            (0, vitest_1.expect)(icApprovals.body.data.scope).toBe("self");
            (0, vitest_1.expect)(icApprovals.body.data.pendingLeaves).toHaveLength(1);
            (0, vitest_1.expect)(icApprovals.body.data.pendingLeaves[0].id).toBe("lr-self");
            // Manager sees direct reports' attendance (Sarah + Kavya = 2)
            state.user = USERS.manager;
            const mgrTeamAtt = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/command", {
                message: "Show team attendance today",
                referenceDate: "2026-12-22",
            });
            (0, vitest_1.expect)(mgrTeamAtt.status).toBe(200);
            (0, vitest_1.expect)(mgrTeamAtt.body.data.scope).toBe("team");
            (0, vitest_1.expect)(mgrTeamAtt.body.data.summary.total).toBe(2);
            (0, vitest_1.expect)(mgrTeamAtt.body.data.summary.present).toBe(1);
            (0, vitest_1.expect)(mgrTeamAtt.body.data.summary.onLeave).toBe(1);
            // HR sees full tenant attendance (4 active employees)
            state.user = USERS.hr;
            const hrTeamAtt = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/command", {
                message: "Show team attendance today",
                referenceDate: "2026-12-22",
            });
            (0, vitest_1.expect)(hrTeamAtt.status).toBe(200);
            (0, vitest_1.expect)(hrTeamAtt.body.data.scope).toBe("tenant");
            (0, vitest_1.expect)(hrTeamAtt.body.data.summary.total).toBe(4);
        });
    });
    // =========================================================================
    // 3. OMNICHANNEL WEBHOOK ADAPTER (SLACK / MS TEAMS / WHATSAPP + AUTH GATE)
    // =========================================================================
    (0, vitest_1.describe)("3. Omnichannel Channel Webhook (Slack, Teams, WhatsApp) & Authentication Enforcement", () => {
        (0, vitest_1.it)("rejects unauthenticated and bad-secret webhooks with 401 and normalizes Slack, Teams & WhatsApp payloads", async () => {
            const app = buildTestApp();
            // Configure tenant webhook secret as HR
            state.user = USERS.hr;
            const cfgRes = await reqJson(app, "PUT", "/api/v1/figma-suite/copilot/channels/config", {
                whatsappSecret: "wa-super-secret-999",
                slackSecret: "slack-super-secret-888",
                teamsSecret: "teams-super-secret-777",
            });
            (0, vitest_1.expect)(cfgRes.status).toBe(200);
            // Unauthenticated call -> 401!
            state.user = null;
            const unauth = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/channel-webhook", {
                command: "/hrms",
                text: "Check my leave balance",
            });
            (0, vitest_1.expect)(unauth.status).toBe(401);
            (0, vitest_1.expect)(unauth.body.code).toBe("CHANNEL_AUTH_REQUIRED");
            // Wrong secret -> 401!
            const badSecret = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/channel-webhook", {
                object: "whatsapp_business_account",
                entry: [{ changes: [{ value: { messages: [{ from: "919811223344", text: { body: "Check my leave balance" } }] } }] }],
            }, { "x-tenant-id": "t-1", "x-copilot-channel-secret": "wrong-secret" });
            (0, vitest_1.expect)(badSecret.status).toBe(401);
            (0, vitest_1.expect)(badSecret.body.code).toBe("INVALID_CHANNEL_SECRET");
            // Valid WhatsApp Cloud API payload authenticated via channel secret + phone mapping
            const waRes = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/channel-webhook", {
                object: "whatsapp_business_account",
                entry: [
                    {
                        changes: [
                            {
                                value: {
                                    contacts: [{ profile: { name: "Sarah Connor" } }],
                                    messages: [{ from: "919811223344", text: { body: "Apply sick leave tomorrow" } }],
                                },
                            },
                        ],
                    },
                ],
                referenceDate: "2026-12-22",
            }, { "x-tenant-id": "t-1", "x-copilot-channel-secret": "wa-super-secret-999" });
            (0, vitest_1.expect)(waRes.status).toBe(200);
            (0, vitest_1.expect)(waRes.body.channel).toBe("whatsapp");
            (0, vitest_1.expect)(waRes.body.intent).toBe("apply_leave");
            (0, vitest_1.expect)(waRes.body.requiresConfirmation).toBe(true);
            (0, vitest_1.expect)(waRes.body.channelPayload.messaging_product).toBe("whatsapp");
            // Valid Slack Slash Command authenticated via Bearer user token
            state.user = USERS.ic;
            const slackRes = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/channel-webhook", {
                command: "/hrms",
                text: "Show my latest payslip",
                user_name: "sarah",
            }, { Authorization: "Bearer test-token" });
            (0, vitest_1.expect)(slackRes.status).toBe(200);
            (0, vitest_1.expect)(slackRes.body.channel).toBe("slack");
            (0, vitest_1.expect)(slackRes.body.intent).toBe("view_payslip");
            (0, vitest_1.expect)(slackRes.body.channelPayload.response_type).toBe("ephemeral");
            (0, vitest_1.expect)(Array.isArray(slackRes.body.channelPayload.blocks)).toBe(true);
            // Valid Microsoft Teams Bot Activity payload
            const teamsNorm = (0, hr_copilot_agent_service_1.normalizeChannelWebhookPayload)({
                type: "message",
                channelId: "msteams",
                text: "<at>MasterHRMS</at> Raise a payroll ticket: HRA mismatch",
                from: { id: "aad-1", name: "Sarah Connor", email: "sarah@acme.com" },
                conversation: { id: "conv-1" },
            });
            (0, vitest_1.expect)(teamsNorm.channel).toBe("teams");
            (0, vitest_1.expect)(teamsNorm.message).toBe("Raise a payroll ticket: HRA mismatch");
            const teamsRes = await reqJson(app, "POST", "/api/v1/figma-suite/copilot/channel-webhook", {
                type: "message",
                channelId: "msteams",
                text: "<at>MasterHRMS</at> Raise a payroll ticket: HRA mismatch",
                from: { id: "aad-1", name: "Sarah Connor", email: "sarah@acme.com" },
                conversation: { id: "conv-1" },
            }, { Authorization: "Bearer test-token" });
            (0, vitest_1.expect)(teamsRes.status).toBe(200);
            (0, vitest_1.expect)(teamsRes.body.channel).toBe("teams");
            (0, vitest_1.expect)(teamsRes.body.intent).toBe("raise_ticket");
            (0, vitest_1.expect)(teamsRes.body.requiresConfirmation).toBe(true);
            (0, vitest_1.expect)(teamsRes.body.channelPayload.attachments[0].content.type).toBe("AdaptiveCard");
        });
    });
    // =========================================================================
    // 4. STRUCTURED 1:1 COACHING NOTES (STRICT PRIVACY + AUTO-CARRY-FORWARD)
    // =========================================================================
    (0, vitest_1.describe)("4. Structured Manager–Reportee 1:1 Coaching Notes (Strict Privacy & Auto-Carry-Forward)", () => {
        (0, vitest_1.it)("strictly strips managerPrivateNotes for reportee, exposes to manager, blocks reportee edits, and auto-carries incomplete action items forward", async () => {
            const app = buildTestApp();
            const PRIVATE_SECRET = "CONFIDENTIAL_CALIBRATION_NOTE_PROMOTE_Q2_2027";
            // Manager creates recurring 1:1 series with Sarah (emp-ic)
            state.user = USERS.manager;
            const seriesRes = await reqJson(app, "POST", "/api/hr/performance/one-on-ones/series", {
                title: "Weekly Engineering 1:1",
                managerId: "emp-mgr",
                employeeId: "emp-ic",
                cadence: "weekly",
            });
            (0, vitest_1.expect)(seriesRes.status).toBe(201);
            const seriesId = seriesRes.body.series.id;
            // Manager schedules Session #1 with private notes + 2 action items (1 done, 1 open)
            const s1Res = await reqJson(app, "POST", "/api/hr/performance/one-on-ones/sessions", {
                seriesId,
                title: "1:1 Session #1",
                scheduledAt: "2026-12-15T10:00:00Z",
                sharedNotes: "Great delivery on Q4 architecture.",
                managerPrivateNotes: PRIVATE_SECRET,
                agendaItems: [{ text: "Discuss Q1 system design ownership" }],
                actionItems: [
                    { text: "Complete RFC draft", owner: "employee", dueDate: "2026-12-20", completed: true },
                    { text: "Share mentorship rubric with Sarah", owner: "manager", dueDate: "2026-12-25", completed: false },
                ],
            });
            (0, vitest_1.expect)(s1Res.status).toBe(201);
            (0, vitest_1.expect)(s1Res.body.session.managerPrivateNotes).toBe(PRIVATE_SECRET);
            (0, vitest_1.expect)(s1Res.body.session.canEditPrivateNotes).toBe(true);
            const session1Id = s1Res.body.session.id;
            // Collection root GET /api/hr/performance/one-on-ones returns { series, sessions, count } with managerPrivateNotes for manager
            const hrRootRes = await reqJson(app, "GET", "/api/hr/performance/one-on-ones");
            (0, vitest_1.expect)(hrRootRes.status).toBe(200);
            (0, vitest_1.expect)(hrRootRes.body.series).toHaveLength(1);
            (0, vitest_1.expect)(hrRootRes.body.sessions).toHaveLength(1);
            (0, vitest_1.expect)(hrRootRes.body.count).toBe(1);
            (0, vitest_1.expect)(hrRootRes.body.sessions[0].managerPrivateNotes).toBe(PRIVATE_SECRET);
            // Reportee (Sarah) fetches collection root GET /api/me/performance/one-on-ones -> managerPrivateNotes MUST BE STRIPPED!
            state.user = USERS.ic;
            const meRootRes = await reqJson(app, "GET", "/api/me/performance/one-on-ones");
            (0, vitest_1.expect)(meRootRes.status).toBe(200);
            (0, vitest_1.expect)(meRootRes.body.series).toHaveLength(1);
            (0, vitest_1.expect)(meRootRes.body.sessions).toHaveLength(1);
            (0, vitest_1.expect)(meRootRes.body.count).toBe(1);
            (0, vitest_1.expect)(meRootRes.body.sessions[0]).not.toHaveProperty("managerPrivateNotes");
            (0, vitest_1.expect)(meRootRes.rawText).not.toContain(PRIVATE_SECRET);
            // Reportee (Sarah) fetches via /api/me/performance/one-on-ones/sessions -> managerPrivateNotes MUST BE STRIPPED!
            const listMeRes = await reqJson(app, "GET", "/api/me/performance/one-on-ones/sessions");
            (0, vitest_1.expect)(listMeRes.status).toBe(200);
            (0, vitest_1.expect)(listMeRes.body.sessions).toHaveLength(1);
            (0, vitest_1.expect)(listMeRes.body.sessions[0]).not.toHaveProperty("managerPrivateNotes");
            (0, vitest_1.expect)(listMeRes.body.sessions[0].canEditPrivateNotes).toBe(false);
            (0, vitest_1.expect)(listMeRes.body.sessions[0].viewerRole).toBe("reportee");
            (0, vitest_1.expect)(listMeRes.rawText).not.toContain(PRIVATE_SECRET);
            // Single GET by reportee also strips managerPrivateNotes completely
            const getMeRes = await reqJson(app, "GET", `/api/me/performance/one-on-ones/sessions/${session1Id}`);
            (0, vitest_1.expect)(getMeRes.status).toBe(200);
            (0, vitest_1.expect)(getMeRes.body.session).not.toHaveProperty("managerPrivateNotes");
            (0, vitest_1.expect)(getMeRes.rawText).not.toContain(PRIVATE_SECRET);
            // Reportee attempting to write managerPrivateNotes -> 403 PRIVATE_NOTES_FORBIDDEN
            const writePrivRes = await reqJson(app, "PUT", `/api/me/performance/one-on-ones/sessions/${session1Id}`, {
                managerPrivateNotes: "Trying to overwrite private notes",
            });
            (0, vitest_1.expect)(writePrivRes.status).toBe(403);
            (0, vitest_1.expect)(writePrivRes.body.code).toBe("PRIVATE_NOTES_FORBIDDEN");
            // Reportee CAN add a shared agenda talking point & response STILL strips managerPrivateNotes
            const agendaRes = await reqJson(app, "POST", `/api/me/performance/one-on-ones/sessions/${session1Id}/agenda`, { text: "Request AWS certification budget" });
            (0, vitest_1.expect)(agendaRes.status).toBe(201);
            (0, vitest_1.expect)(agendaRes.body.session.agendaItems).toHaveLength(2);
            (0, vitest_1.expect)(agendaRes.body.session).not.toHaveProperty("managerPrivateNotes");
            (0, vitest_1.expect)(agendaRes.rawText).not.toContain(PRIVATE_SECRET);
            // Unrelated colleague (emp-ic-2) CANNOT view Manager–Sarah session -> 403
            state.user = USERS.ic2;
            const outsiderRes = await reqJson(app, "GET", `/api/me/performance/one-on-ones/sessions/${session1Id}`);
            (0, vitest_1.expect)(outsiderRes.status).toBe(403);
            // Manager schedules Session #2 in same series -> incomplete action item auto-carries forward!
            state.user = USERS.manager;
            const s2Res = await reqJson(app, "POST", "/api/hr/performance/one-on-ones/sessions", {
                seriesId,
                title: "1:1 Session #2",
                scheduledAt: "2026-12-22T10:00:00Z",
                actionItems: [{ text: "Prepare Q1 OKR draft", owner: "employee" }],
            });
            (0, vitest_1.expect)(s2Res.status).toBe(201);
            (0, vitest_1.expect)(s2Res.body.session.carriedForwardCount).toBe(1);
            const carriedItem = s2Res.body.session.actionItems.find((a) => a.text === "Share mentorship rubric with Sarah");
            (0, vitest_1.expect)(carriedItem).toBeDefined();
            (0, vitest_1.expect)(carriedItem.carriedForwardFromSessionId).toBe(session1Id);
            (0, vitest_1.expect)(carriedItem.completed).toBe(false);
            // Completed item from Session #1 must NOT be carried forward
            const completedFromS1 = s2Res.body.session.actionItems.find((a) => a.text === "Complete RFC draft");
            (0, vitest_1.expect)(completedFromS1).toBeUndefined();
            (0, vitest_1.expect)(s2Res.body.session.actionItems).toHaveLength(2);
        });
    });
    // =========================================================================
    // 5. APPRAISAL -> PAYROLL MERIT SYNC (RBAC 403, MATRIX MATH, BUDGET CAP, PAYSLIP SAFETY)
    // =========================================================================
    (0, vitest_1.describe)("5. Appraisal → Payroll Merit Sync (HR RBAC 403, Matrix Math, Budget Cap & Published Payslip Safety)", () => {
        (0, vitest_1.it)("blocks plain employee and non-HR manager with 403, calculates exact matrix deltas, enforces budget cap, and applies without mutating published payslips", async () => {
            const app = buildTestApp();
            // Plain employee -> 403 on all merit-sync endpoints
            state.user = USERS.ic;
            const empGet = await reqJson(app, "GET", "/api/hr/performance/merit-sync/proposals");
            (0, vitest_1.expect)(empGet.status).toBe(403);
            (0, vitest_1.expect)(empGet.body.code).toBe("HR_ROLE_REQUIRED");
            const empPut = await reqJson(app, "PUT", "/api/hr/performance/merit-sync/matrix", { budgetCapAmount: 500000 });
            (0, vitest_1.expect)(empPut.status).toBe(403);
            const empApply = await reqJson(app, "POST", "/api/hr/performance/merit-sync/apply", {
                effectiveDate: "2027-01-01",
                proposals: [{ employeeId: "emp-ic", incrementPercent: 15 }],
            });
            (0, vitest_1.expect)(empApply.status).toBe(403);
            // Plain non-HR manager -> also 403 on merit-sync!
            state.user = USERS.manager;
            const mgrGet = await reqJson(app, "GET", "/api/hr/performance/merit-sync/proposals");
            (0, vitest_1.expect)(mgrGet.status).toBe(403);
            // HR Admin configures matrix & strict ₹200,000 budget cap
            state.user = USERS.hr;
            const matRes = await reqJson(app, "PUT", "/api/hr/performance/merit-sync/matrix", {
                bands: [
                    { rating: 5, label: "5 ★ Exceptional", incrementPercent: 15 },
                    { rating: 4, label: "4 ★ Exceeds", incrementPercent: 10 },
                    { rating: 3, label: "3 ★ Meets", incrementPercent: 6 },
                    { rating: 2, label: "2 ★ Needs Improvement", incrementPercent: 2 },
                    { rating: 1, label: "1 ★ Unsatisfactory", incrementPercent: 0 },
                ],
                budgetCapAmount: 200000,
                budgetCapPercent: 15,
            });
            (0, vitest_1.expect)(matRes.status).toBe(200);
            // Inspect proposals math:
            // Sarah (5★, ₹1,200,000) -> 15% = +₹180,000/yr (+₹15,000/mo) => ₹1,380,000
            // Kavya (3★, ₹800,000)  ->  6% =  +₹48,000/yr  (+₹4,000/mo) => ₹848,000
            // Total annual delta = ₹228,000 > ₹200,000 cap -> withinBudget: false, overBudgetBy: 28000
            const propRes = await reqJson(app, "GET", "/api/hr/performance/merit-sync/proposals");
            (0, vitest_1.expect)(propRes.status).toBe(200);
            (0, vitest_1.expect)(propRes.body.proposals).toHaveLength(2);
            const sarahProp = propRes.body.proposals.find((p) => p.employeeId === "emp-ic");
            const kavyaProp = propRes.body.proposals.find((p) => p.employeeId === "emp-ic-2");
            (0, vitest_1.expect)(sarahProp.recommendedIncrementPercent).toBe(15);
            (0, vitest_1.expect)(sarahProp.recommendedAnnualDelta).toBe(180000);
            (0, vitest_1.expect)(sarahProp.recommendedMonthlyDelta).toBe(15000);
            (0, vitest_1.expect)(sarahProp.recommendedNewAnnualCtc).toBe(1380000);
            (0, vitest_1.expect)(kavyaProp.recommendedIncrementPercent).toBe(6);
            (0, vitest_1.expect)(kavyaProp.recommendedAnnualDelta).toBe(48000);
            (0, vitest_1.expect)(kavyaProp.recommendedNewAnnualCtc).toBe(848000);
            (0, vitest_1.expect)(propRes.body.summary.totalAnnualDelta).toBe(228000);
            (0, vitest_1.expect)(propRes.body.summary.withinBudget).toBe(false);
            (0, vitest_1.expect)(propRes.body.summary.overBudgetBy).toBe(28000);
            // Applying over budget cap MUST fail with 422 MERIT_BUDGET_CAP_EXCEEDED!
            const overCapApply = await reqJson(app, "POST", "/api/hr/performance/merit-sync/apply", {
                effectiveDate: "2027-01-01",
                proposals: [
                    { employeeId: "emp-ic", rating: 5 },
                    { employeeId: "emp-ic-2", rating: 3 },
                ],
            });
            (0, vitest_1.expect)(overCapApply.status).toBe(422);
            (0, vitest_1.expect)(overCapApply.body.code).toBe("MERIT_BUDGET_CAP_EXCEEDED");
            (0, vitest_1.expect)(state.salaryAssignments).toHaveLength(2); // unchanged
            // Update cap to ₹300,000 (15%) and apply cleanly
            await reqJson(app, "PUT", "/api/hr/performance/merit-sync/matrix", {
                budgetCapAmount: 300000,
                budgetCapPercent: 15,
            });
            const payslipSnapshotBefore = JSON.stringify(state.payslips);
            const applyRes = await reqJson(app, "POST", "/api/hr/performance/merit-sync/apply", {
                effectiveDate: "2027-01-01",
                remarks: "FY26-27 Approved Merit Sync",
                proposals: [
                    { employeeId: "emp-ic", rating: 5 },
                    { employeeId: "emp-ic-2", rating: 3 },
                ],
            });
            (0, vitest_1.expect)(applyRes.status).toBe(201);
            (0, vitest_1.expect)(applyRes.body.ok).toBe(true);
            (0, vitest_1.expect)(applyRes.body.publishedPayslipsModified).toBe(0);
            (0, vitest_1.expect)(applyRes.body.batch.employeeCount).toBe(2);
            (0, vitest_1.expect)(applyRes.body.batch.totalAnnualDelta).toBe(228000);
            (0, vitest_1.expect)(applyRes.body.batch.totalMonthlyDelta).toBe(19000);
            // Created 2 new effective-dated EmployeeSalaryAssignment rows & closed old ones
            (0, vitest_1.expect)(state.salaryAssignments).toHaveLength(4);
            (0, vitest_1.expect)(state.salaryAssignments.filter((a) => a.isCurrent)).toHaveLength(2);
            // Published payslips strictly untouched!
            (0, vitest_1.expect)(JSON.stringify(state.payslips)).toBe(payslipSnapshotBefore);
            // AuditLog recorded!
            (0, vitest_1.expect)(state.audits.some((a) => a.action === "APPRAISAL_MERIT_SYNC_APPLIED")).toBe(true);
        });
    });
});
