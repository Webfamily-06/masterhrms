"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
// ---------------------------------------------------------------------------
// Hoisted Mocks (Zero DB Mutations — Phase 2 HR IA & P2 Backend Regression)
// ---------------------------------------------------------------------------
const { mockDb, mockState } = vitest_1.vi.hoisted(() => {
    const state = {
        user: {
            userId: "u-hr-001",
            tenantId: "tenant-hr-1",
            email: "hr@acme.com",
            roles: ["hr_admin"],
            permissions: ["hrm.payroll.manage", "hrm.training.manage", "hrm.trips.manage"],
        },
        settingRecord: null,
        payCalendarRecord: null,
        lastPayCalendarUpdate: null,
        runs: [],
        lastRunsQueryArgs: null,
        loans: [],
        installments: [],
        lastInstallmentUpdateMany: null,
        createdTrips: [],
        createdEnrollments: [],
    };
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (fn) => fn(dbOps)),
        setting: {
            findFirst: vitest_1.vi.fn(async () => state.settingRecord),
            upsert: vitest_1.vi.fn(async ({ create, update }) => {
                const now = new Date();
                if (!state.settingRecord) {
                    state.settingRecord = {
                        id: "set-payroll-1",
                        ...create,
                        updatedAt: now,
                    };
                }
                else {
                    state.settingRecord = {
                        ...state.settingRecord,
                        ...update,
                        updatedAt: now,
                    };
                }
                return state.settingRecord;
            }),
        },
        payCalendar: {
            findFirst: vitest_1.vi.fn(async () => state.payCalendarRecord),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                state.lastPayCalendarUpdate = { where, data };
                if (state.payCalendarRecord && state.payCalendarRecord.id === where.id) {
                    state.payCalendarRecord = {
                        ...state.payCalendarRecord,
                        ...data,
                        updatedAt: new Date(),
                    };
                }
                return state.payCalendarRecord;
            }),
        },
        payrollRun: {
            findMany: vitest_1.vi.fn(async (args) => {
                state.lastRunsQueryArgs = args;
                return state.runs.filter((r) => !args?.where?.tenantId || r.tenantId === args.where.tenantId);
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return state.runs.find((r) => r.id === where?.id && r.tenantId === where?.tenantId) || null;
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = {
                    id: `run-${state.runs.length + 1}`,
                    ...data,
                    _count: { payslips: 0, snapshots: 0 },
                };
                state.runs.push(created);
                return created;
            }),
        },
        employeeLoan: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return state.loans.find((l) => l.id === where?.id && l.tenantId === where?.tenantId) || null;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return state.loans
                    .filter((l) => !where?.tenantId || l.tenantId === where.tenantId)
                    .map((l) => ({
                    ...l,
                    installments: state.installments.filter((i) => i.loanId === l.id),
                }));
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = state.loans.findIndex((l) => l.id === where?.id);
                if (idx >= 0) {
                    state.loans[idx] = { ...state.loans[idx], ...data };
                    return state.loans[idx];
                }
                return { id: where?.id, ...data };
            }),
        },
        loanInstallment: {
            count: vitest_1.vi.fn(async ({ where }) => {
                return state.installments.filter((i) => i.loanId === where?.loanId).length;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return state.installments.filter((i) => i.loanId === where?.loanId);
            }),
            updateMany: vitest_1.vi.fn(async ({ where, data }) => {
                state.lastInstallmentUpdateMany = { where, data };
                let count = 0;
                const allowedStatuses = where?.status?.in || (typeof where?.status === "string" ? [where.status] : null);
                state.installments = state.installments.map((inst) => {
                    if (inst.loanId === where?.loanId && (!allowedStatuses || allowedStatuses.includes(inst.status))) {
                        count++;
                        return { ...inst, ...data };
                    }
                    return inst;
                });
                return { count };
            }),
            createMany: vitest_1.vi.fn(async ({ data }) => {
                state.installments.push(...data);
                return { count: data.length };
            }),
        },
        employeeTrip: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `trip-${state.createdTrips.length + 1}`, ...data, expenses: [] };
                state.createdTrips.push(created);
                return created;
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return state.createdTrips.find((t) => t.id === where?.id && t.tenantId === where?.tenantId) || null;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = state.createdTrips.findIndex((t) => t.id === where?.id);
                if (idx >= 0) {
                    state.createdTrips[idx] = { ...state.createdTrips[idx], ...data };
                    return state.createdTrips[idx];
                }
                return { id: where?.id, ...data };
            }),
        },
        courseEnrollment: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (state.createdEnrollments.find((e) => e.tenantId === where?.tenantId &&
                    e.courseId === where?.courseId &&
                    e.employeeId === where?.employeeId) || null);
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = {
                    id: `enr-${state.createdEnrollments.length + 1}`,
                    ...data,
                    createdAt: new Date(),
                    employee: {
                        id: data.employeeId,
                        firstName: "Asha",
                        lastName: "Patel",
                        employeeCode: "EMP001",
                        email: "asha@acme.com",
                        department: { id: "d1", name: "Engineering" },
                        branch: { id: "b1", name: "HQ" },
                    },
                    course: {
                        id: data.courseId,
                        title: "Cloud Security 101",
                        category: "Security",
                        durationHours: 4,
                        trainingType: { id: "tt1", name: "Compliance" },
                    },
                };
                state.createdEnrollments.push(created);
                return created;
            }),
        },
    };
    return { mockDb: dbOps, mockState: state };
});
vitest_1.vi.mock("../context/tenant-context", () => ({
    getTenantDb: () => mockDb,
}));
vitest_1.vi.mock("../context/tenant-context.js", () => ({
    getTenantDb: () => mockDb,
}));
vitest_1.vi.mock("../prisma", () => ({
    prisma: mockDb,
    rawPrisma: mockDb,
}));
vitest_1.vi.mock("../prisma.js", () => ({
    prisma: mockDb,
    rawPrisma: mockDb,
}));
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, _res, next) => {
        req.user = mockState.user;
        req.tenantId = mockState.user?.tenantId;
        next();
    },
    requireRole: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../middleware/auth.js", () => ({
    requireAuth: (req, _res, next) => {
        req.user = mockState.user;
        req.tenantId = mockState.user?.tenantId;
        next();
    },
    requireRole: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = mockState.user?.tenantId;
        next();
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware.js", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = mockState.user?.tenantId;
        next();
    },
}));
vitest_1.vi.mock("../middleware/hr-rbac.middleware", () => ({
    requireHrOrAdmin: () => (_req, _res, next) => next(),
    isHrOrAdminUser: () => true,
}));
vitest_1.vi.mock("../middleware/hr-rbac.middleware.js", () => ({
    requireHrOrAdmin: () => (_req, _res, next) => next(),
    isHrOrAdminUser: () => true,
}));
vitest_1.vi.mock("../middleware/domain-rbac.middleware", () => ({
    requireHrAdminGuard: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../middleware/domain-rbac.middleware.js", () => ({
    requireHrAdminGuard: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: { log: vitest_1.vi.fn(async () => undefined) },
}));
vitest_1.vi.mock("../services/audit.service.js", () => ({
    AuditService: { log: vitest_1.vi.fn(async () => undefined) },
}));
vitest_1.vi.mock("../services/outbox.service", () => ({
    OutboxService: {
        createEvent: vitest_1.vi.fn(async () => undefined),
        publish: vitest_1.vi.fn(async () => undefined),
    },
}));
vitest_1.vi.mock("../services/outbox.service.js", () => ({
    OutboxService: {
        createEvent: vitest_1.vi.fn(async () => undefined),
        publish: vitest_1.vi.fn(async () => undefined),
    },
}));
vitest_1.vi.mock("../services/statutory-rule-registry.service", () => ({
    StatutoryRuleRegistryService: {
        listRules: vitest_1.vi.fn(async () => []),
    },
}));
vitest_1.vi.mock("../services/statutory-rule-registry.service.js", () => ({
    StatutoryRuleRegistryService: {
        listRules: vitest_1.vi.fn(async () => []),
    },
}));
vitest_1.vi.mock("../socket", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
}));
vitest_1.vi.mock("../socket.js", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
}));
const hr_payroll_routes_1 = require("../routes/hr-payroll.routes");
const hr_lifecycle_routes_1 = require("../routes/hr-lifecycle.routes");
const hr_training_routes_1 = require("../routes/hr-training.routes");
// Lightweight HTTP helper
function createTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
    app.use("/api/v1/hr/lifecycle", hr_lifecycle_routes_1.hrLifecycleRouter);
    app.use("/api/v1/hr/training", hr_training_routes_1.hrTrainingRouter);
    return app;
}
async function requestJson(app, method, path, body) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: payload
                    ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
                    : {},
            }, (res) => {
                let raw = "";
                res.on("data", (chunk) => (raw += chunk));
                res.on("end", () => {
                    server.close();
                    try {
                        resolve({ status: res.statusCode || 500, body: raw ? JSON.parse(raw) : null, headers: res.headers });
                    }
                    catch {
                        resolve({ status: res.statusCode || 500, body: raw, headers: res.headers });
                    }
                });
            });
            req.on("error", (err) => {
                server.close();
                reject(err);
            });
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
(0, vitest_1.describe)("Phase 2 HR IA & Backend P2 Fixes (M-P2-08, M-P2-14, /runs Speedup)", () => {
    const app = createTestApp();
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        (0, hr_payroll_routes_1.invalidatePayrollRunsCache)();
        mockState.settingRecord = null;
        mockState.payCalendarRecord = null;
        mockState.lastPayCalendarUpdate = null;
        mockState.runs = [];
        mockState.lastRunsQueryArgs = null;
        mockState.loans = [];
        mockState.installments = [];
        mockState.lastInstallmentUpdateMany = null;
        mockState.createdTrips = [];
        mockState.createdEnrollments = [];
    });
    // -------------------------------------------------------------------------
    // 1. M-P2-08: Real persisted updatedAt & unified cutoffDay
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("Payroll Settings real updatedAt & unified cutoffDay (M-P2-08)", () => {
        (0, vitest_1.it)("returns null updatedAt when unconfigured instead of fabricating new Date() on every GET", async () => {
            const res1 = await requestJson(app, "GET", "/api/v1/hr/payroll/settings");
            const res2 = await requestJson(app, "GET", "/api/v1/hr/payroll/settings");
            (0, vitest_1.expect)(res1.status).toBe(200);
            (0, vitest_1.expect)(res2.status).toBe(200);
            (0, vitest_1.expect)(res1.body.settings.updatedAt).toBeNull();
            (0, vitest_1.expect)(res2.body.settings.updatedAt).toBeNull();
        });
        (0, vitest_1.it)("persists real updatedAt and returns identical timestamp across consecutive GETs", async () => {
            const fixedTs = "2026-11-15T08:30:00.000Z";
            mockState.settingRecord = {
                id: "set-1",
                scope: "TENANT",
                scopeId: "tenant-hr-1",
                group: "payroll",
                key: "payroll_config",
                valueJson: {
                    cutoffDay: 24,
                    bankFormat: "ICICI_CMS",
                    updatedAt: fixedTs,
                },
                updatedAt: new Date(fixedTs),
            };
            const r1 = await requestJson(app, "GET", "/api/v1/hr/payroll/settings");
            await new Promise((r) => setTimeout(r, 15));
            const r2 = await requestJson(app, "GET", "/api/v1/hr/payroll/settings");
            (0, vitest_1.expect)(r1.status).toBe(200);
            (0, vitest_1.expect)(r1.body.settings.updatedAt).toBe(fixedTs);
            (0, vitest_1.expect)(r2.body.settings.updatedAt).toBe(fixedTs);
            (0, vitest_1.expect)(r1.body.settings.cutoffDay).toBe(24);
        });
        (0, vitest_1.it)("unifies PayrollSettings.cutoffDay and PayCalendar.cutoffDay in both directions", async () => {
            mockState.payCalendarRecord = {
                id: "cal-1",
                tenantId: "tenant-hr-1",
                cutoffDay: 22,
                payDay: 28,
                approvalDay: 25,
                isDefault: true,
                updatedAt: new Date("2026-11-01T00:00:00.000Z"),
            };
            // Direction A: POST /settings updates PayCalendar.cutoffDay too
            const postRes = await requestJson(app, "POST", "/api/v1/hr/payroll/settings", {
                cutoffDay: 25,
                epfCeiling: 15000,
            });
            (0, vitest_1.expect)(postRes.status).toBe(200);
            (0, vitest_1.expect)(postRes.body.settings.cutoffDay).toBe(25);
            (0, vitest_1.expect)(typeof postRes.body.settings.updatedAt).toBe("string");
            (0, vitest_1.expect)(mockState.lastPayCalendarUpdate).toEqual({
                where: { id: "cal-1" },
                data: { cutoffDay: 25 },
            });
            (0, vitest_1.expect)(mockState.payCalendarRecord.cutoffDay).toBe(25);
            // Direction B: When PayCalendar is later updated to cutoffDay=20, GET /settings reflects 20
            const laterTs = new Date(Date.now() + 60_000);
            mockState.payCalendarRecord = {
                ...mockState.payCalendarRecord,
                cutoffDay: 20,
                updatedAt: laterTs,
            };
            const getAfterCalUpdate = await requestJson(app, "GET", "/api/v1/hr/payroll/settings");
            (0, vitest_1.expect)(getAfterCalUpdate.status).toBe(200);
            (0, vitest_1.expect)(getAfterCalUpdate.body.settings.cutoffDay).toBe(20);
            (0, vitest_1.expect)(getAfterCalUpdate.body.settings.updatedAt).toBe(laterTs.toISOString());
        });
    });
    // -------------------------------------------------------------------------
    // 2. Lean GET /api/v1/hr/payroll/runs + caching & invalidation
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("Lean GET /api/v1/hr/payroll/runs Optimization", () => {
        (0, vitest_1.it)("uses lean select + _count without heavy nested payslip includes, strips heavy JSON, and caches warm hits", async () => {
            mockState.runs = [
                {
                    id: "run-oct-2026",
                    tenantId: "tenant-hr-1",
                    periodMonth: 10,
                    periodYear: 2026,
                    totalAmount: 500000,
                    totalNet: 425000,
                    totalDeductions: 75000,
                    employeeCount: 12,
                    approvalStatus: "approved",
                    status: "completed",
                    isPublished: true,
                    createdAt: new Date("2026-10-25T10:00:00.000Z"),
                    varianceSummary: {
                        meta: { title: "October 2026 Payroll", frequency: "Monthly" },
                        hugeEmployeesArray: new Array(100).fill({ detail: "heavy" }),
                    },
                    statutoryManifest: { hugeBlob: true },
                    _count: { payslips: 12, snapshots: 12 },
                },
            ];
            const missRes = await requestJson(app, "GET", "/api/v1/hr/payroll/runs?year=2026");
            (0, vitest_1.expect)(missRes.status).toBe(200);
            (0, vitest_1.expect)(missRes.headers["x-payroll-runs-cache"]).toBe("MISS");
            (0, vitest_1.expect)(missRes.body.runs).toHaveLength(1);
            (0, vitest_1.expect)(missRes.body.runs[0].title).toBe("October 2026 Payroll");
            (0, vitest_1.expect)(missRes.body.runs[0].employeeCount).toBe(12);
            // Heavy blobs stripped from list response
            (0, vitest_1.expect)(missRes.body.runs[0].varianceSummary).toBeUndefined();
            (0, vitest_1.expect)(missRes.body.runs[0].statutoryManifest).toBeUndefined();
            // Lean select verified (no `include`, no `statutoryManifest` in select)
            (0, vitest_1.expect)(mockState.lastRunsQueryArgs.select).toBeDefined();
            (0, vitest_1.expect)(mockState.lastRunsQueryArgs.include).toBeUndefined();
            (0, vitest_1.expect)(mockState.lastRunsQueryArgs.select.statutoryManifest).toBeUndefined();
            (0, vitest_1.expect)(mockState.lastRunsQueryArgs.select._count).toEqual({
                select: { payslips: true, snapshots: true },
            });
            // Second call hits cache without another DB query
            const callCountBefore = mockDb.payrollRun.findMany.mock.calls.length;
            const hitRes = await requestJson(app, "GET", "/api/v1/hr/payroll/runs?year=2026");
            (0, vitest_1.expect)(hitRes.status).toBe(200);
            (0, vitest_1.expect)(hitRes.headers["x-payroll-runs-cache"]).toBe("HIT");
            (0, vitest_1.expect)(mockDb.payrollRun.findMany.mock.calls.length).toBe(callCountBefore);
        });
    });
    // -------------------------------------------------------------------------
    // 3. M-P2-08: Closed Loan Balance & Installment Reconciliation
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("Closed Loan Reconciliation (M-P2-08)", () => {
        (0, vitest_1.it)("sets outstandingBalance to 0 and marks pending installments cancelled when closing a loan", async () => {
            mockState.loans = [
                {
                    id: "loan-close-1",
                    tenantId: "tenant-hr-1",
                    employeeId: "emp-1",
                    principal: 24000,
                    outstandingBalance: 12000,
                    tenureMonths: 12,
                    monthlyEmi: 2000,
                    status: "active",
                },
            ];
            mockState.installments = [
                { id: "i1", loanId: "loan-close-1", installmentNumber: 1, status: "paid", emiAmount: 2000 },
                { id: "i2", loanId: "loan-close-1", installmentNumber: 2, status: "pending", emiAmount: 2000 },
                { id: "i3", loanId: "loan-close-1", installmentNumber: 3, status: "pending", emiAmount: 2000 },
            ];
            const res = await requestJson(app, "PATCH", "/api/v1/hr/payroll/loans/loan-close-1", {
                status: "closed",
            });
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.body.loan.status).toBe("closed");
            (0, vitest_1.expect)(Number(res.body.loan.outstandingBalance)).toBe(0);
            // Paid installment stays paid; pending installments become cancelled
            const statuses = res.body.loan.installments.map((i) => i.status);
            (0, vitest_1.expect)(statuses).toEqual(["paid", "cancelled", "cancelled"]);
            (0, vitest_1.expect)(mockState.lastInstallmentUpdateMany).toMatchObject({
                where: {
                    loanId: "loan-close-1",
                    status: { in: ["pending", "scheduled", "overdue"] },
                },
                data: { status: "cancelled" },
            });
        });
        (0, vitest_1.it)("normalizes legacy already-closed loans in GET /loans to 0 balance and cancelled pending installments", async () => {
            mockState.loans = [
                {
                    id: "loan-legacy-closed",
                    tenantId: "tenant-hr-1",
                    employeeId: "emp-1",
                    principal: 10000,
                    outstandingBalance: 2500,
                    status: "closed",
                },
            ];
            mockState.installments = [
                { id: "li-1", loanId: "loan-legacy-closed", installmentNumber: 1, status: "paid" },
                { id: "li-2", loanId: "loan-legacy-closed", installmentNumber: 2, status: "pending" },
            ];
            const res = await requestJson(app, "GET", "/api/v1/hr/payroll/loans");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.body.loans[0].outstandingBalance).toBe(0);
            (0, vitest_1.expect)(res.body.loans[0].installments.map((i) => i.status)).toEqual(["paid", "cancelled"]);
        });
    });
    // -------------------------------------------------------------------------
    // 4. M-P2-14: POST /trips & POST /employee-trainings field aliases
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("Field Alias Support & Accurate Validation Messages (M-P2-14)", () => {
        (0, vitest_1.it)("accepts startDate/endDate AND fromDate/toDate on POST /trips and returns accurate error when missing", async () => {
            const badRes = await requestJson(app, "POST", "/api/v1/hr/lifecycle/trips", {
                employeeId: "emp-1",
                purpose: "Client Kickoff",
                destination: "Mumbai",
            });
            (0, vitest_1.expect)(badRes.status).toBe(400);
            (0, vitest_1.expect)(badRes.body.error).toContain("fromDate/toDate");
            (0, vitest_1.expect)(badRes.body.error).toContain("startDate/endDate");
            const aliasRes = await requestJson(app, "POST", "/api/v1/hr/lifecycle/trips", {
                employeeId: "emp-1",
                purpose: "Client Kickoff",
                destination: "Mumbai",
                startDate: "2026-12-10",
                endDate: "2026-12-12",
            });
            (0, vitest_1.expect)(aliasRes.status).toBe(201);
            (0, vitest_1.expect)(new Date(aliasRes.body.fromDate).toISOString().slice(0, 10)).toBe("2026-12-10");
            (0, vitest_1.expect)(new Date(aliasRes.body.toDate).toISOString().slice(0, 10)).toBe("2026-12-12");
            const canonicalRes = await requestJson(app, "POST", "/api/v1/hr/lifecycle/trips", {
                employeeId: "emp-1",
                purpose: "Summit",
                destination: "Bengaluru",
                fromDate: "2026-12-15",
                toDate: "2026-12-18",
            });
            (0, vitest_1.expect)(canonicalRes.status).toBe(201);
            (0, vitest_1.expect)(new Date(canonicalRes.body.fromDate).toISOString().slice(0, 10)).toBe("2026-12-15");
        });
        (0, vitest_1.it)("accepts programId AND courseId on POST /employee-trainings and returns accurate error when missing", async () => {
            const badRes = await requestJson(app, "POST", "/api/v1/hr/training/employee-trainings", {
                employeeId: "emp-1",
            });
            (0, vitest_1.expect)(badRes.status).toBe(400);
            (0, vitest_1.expect)(badRes.body.error).toContain("courseId");
            (0, vitest_1.expect)(badRes.body.error).toContain("programId");
            const aliasRes = await requestJson(app, "POST", "/api/v1/hr/training/employee-trainings", {
                employeeId: "emp-1",
                programId: "course-sec-101",
            });
            (0, vitest_1.expect)(aliasRes.status).toBe(201);
            (0, vitest_1.expect)(aliasRes.body.courseId).toBe("course-sec-101");
            const canonicalRes = await requestJson(app, "POST", "/api/v1/hr/training/employee-trainings", {
                employeeId: "emp-2",
                courseId: "course-sec-102",
            });
            (0, vitest_1.expect)(canonicalRes.status).toBe(201);
            (0, vitest_1.expect)(canonicalRes.body.courseId).toBe("course-sec-102");
        });
    });
});
