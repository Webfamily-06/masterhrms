"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const { mockDb, mockState, mockAuditLog } = vitest_1.vi.hoisted(() => {
    const state = {
        user: { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] },
        settingsStore: new Map(),
        runs: [],
        payslips: [],
        bankAccounts: [],
        employees: [],
        salaryAssignments: [],
        arrearEntries: [],
    };
    const auditLogMock = vitest_1.vi.fn(async () => ({ id: "aud-1" }));
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (fn) => fn(dbOps)),
        setting: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const key = `${where?.scopeId || "t1"}:${where?.key || ""}`;
                return state.settingsStore.get(key) || null;
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
                const scopeId = where?.scope_scopeId_key?.scopeId || create?.scopeId || "t1";
                const keyName = where?.scope_scopeId_key?.key || create?.key || "unknown";
                const storeKey = `${scopeId}:${keyName}`;
                const existing = state.settingsStore.get(storeKey);
                const rec = existing
                    ? { ...existing, ...update }
                    : { id: `set-${state.settingsStore.size + 1}`, ...create };
                state.settingsStore.set(storeKey, rec);
                return rec;
            }),
        },
        payrollRun: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (where?.id) {
                    return state.runs.find((r) => r.id === where.id && (!where.tenantId || r.tenantId === where.tenantId)) || null;
                }
                return state.runs.find((r) => !where?.tenantId || r.tenantId === where.tenantId) || null;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return state.runs.filter((r) => {
                    if (where?.tenantId && r.tenantId !== where.tenantId)
                        return false;
                    if (where?.id?.not && r.id === where.id.not)
                        return false;
                    if (where?.periodMonth !== undefined && r.periodMonth !== where.periodMonth)
                        return false;
                    if (where?.periodYear !== undefined && r.periodYear !== where.periodYear)
                        return false;
                    if (where?.OR) {
                        const matched = where.OR.some((clause) => {
                            if (clause.isPublished === true)
                                return r.isPublished === true;
                            if (clause.status?.in)
                                return clause.status.in.includes(r.status);
                            return false;
                        });
                        if (!matched)
                            return false;
                    }
                    return true;
                });
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = state.runs.findIndex((r) => r.id === where.id);
                const updated = idx >= 0 ? { ...state.runs[idx], ...data } : { id: where.id, ...data };
                if (idx >= 0)
                    state.runs[idx] = updated;
                return updated;
            }),
        },
        payslip: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return state.payslips.filter((p) => {
                    if (where?.tenantId && p.tenantId !== where.tenantId)
                        return false;
                    if (where?.payrollRunId && p.payrollRunId !== where.payrollRunId)
                        return false;
                    if (where?.employeeId && p.employeeId !== where.employeeId)
                        return false;
                    if (where?.isPublished === true && !p.isPublished)
                        return false;
                    return true;
                });
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (state.payslips.find((p) => {
                    if (where?.tenantId && p.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && p.employeeId !== where.employeeId)
                        return false;
                    if (where?.isPublished === true && !p.isPublished)
                        return false;
                    return true;
                }) || null);
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = state.payslips.findIndex((p) => p.id === where.id);
                const updated = idx >= 0 ? { ...state.payslips[idx], ...data } : { id: where.id, ...data };
                if (idx >= 0)
                    state.payslips[idx] = updated;
                return updated;
            }),
        },
        payrollArrearEntry: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const row = { id: `arr-${state.arrearEntries.length + 1}`, ...data };
                state.arrearEntries.push(row);
                return row;
            }),
        },
        companyBankAccount: {
            findMany: vitest_1.vi.fn(async ({ where }) => state.bankAccounts.filter((a) => !where?.tenantId || a.tenantId === where.tenantId)),
        },
        employee: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (state.employees.find((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.id && e.id === where.id)
                        return true;
                    if (where?.userId && e.userId === where.userId)
                        return true;
                    if (where?.email?.equals && String(e.email).toLowerCase() === String(where.email.equals).toLowerCase()) {
                        return true;
                    }
                    return false;
                }) || null);
            }),
        },
        employeeSalaryAssignment: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (state.salaryAssignments.find((a) => (!where?.tenantId || a.tenantId === where.tenantId) &&
                    (!where?.employeeId || a.employeeId === where.employeeId) &&
                    (where?.isCurrent === undefined || a.isCurrent === where.isCurrent)) || null);
            }),
        },
    };
    return { mockDb: dbOps, mockState: state, mockAuditLog: auditLogMock };
});
vitest_1.vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../context/tenant-context", () => ({
    getTenantDb: () => mockDb,
    getTenantContext: () => ({ tenantId: mockState.user.tenantId, userId: mockState.user.userId }),
}));
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, _res, next) => {
        req.user = mockState.user;
        req.tenantId = mockState.user.tenantId;
        next();
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = req.user?.tenantId || "t1";
        next();
    },
}));
vitest_1.vi.mock("../services/audit.service", () => ({ AuditService: { log: mockAuditLog } }));
vitest_1.vi.mock("../services/outbox.service", () => ({ OutboxService: { createEvent: vitest_1.vi.fn(async () => { }) } }));
vitest_1.vi.mock("../services/statutory-rule-registry.service", () => ({
    StatutoryRuleRegistryService: { listRules: vitest_1.vi.fn(async () => []) },
}));
vitest_1.vi.mock("../services/payroll-attendance.service", () => ({
    PayrollAttendanceService: class {
        async computeTenantAttendance() {
            return new Map();
        }
    },
}));
const hr_payroll_routes_1 = require("../routes/hr-payroll.routes");
const me_payroll_routes_1 = require("../routes/me-payroll.routes");
const payroll_phase3_service_1 = require("../services/payroll-phase3.service");
function makeApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
    app.use("/api/v1/me/payroll", me_payroll_routes_1.mePayrollRouter);
    return app;
}
async function httpReq(app, method, urlPath, body) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path: urlPath,
                method,
                headers: payload
                    ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
                    : {},
            }, (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let parsed = null;
                    try {
                        parsed = JSON.parse(text);
                    }
                    catch {
                        parsed = text;
                    }
                    server.close(() => resolve({ status: res.statusCode || 0, json: parsed }));
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
(0, vitest_1.beforeEach)(() => {
    vitest_1.vi.clearAllMocks();
    mockState.user = { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] };
    mockState.settingsStore.clear();
    mockState.runs = [];
    mockState.payslips = [];
    mockState.bankAccounts = [];
    mockState.employees = [
        {
            id: "emp-1",
            tenantId: "t1",
            userId: "u-emp",
            employeeCode: "TSV001",
            firstName: "Sarah",
            lastName: "Connor",
            email: "sarah@acme.com",
            salary: 100000,
            bankName: "HDFC Bank",
            bankAccount: "50100099881234",
            bankIfsc: "HDFC0001234",
            state: "KA",
            taxRegime: "new",
            pfEligible: true,
            esiEligible: false,
            ptEligible: true,
            tdsEligible: true,
        },
        {
            id: "emp-2",
            tenantId: "t1",
            userId: "u-emp-2",
            employeeCode: "TSV002",
            firstName: "Devon",
            lastName: "Lane",
            email: "devon@acme.com",
            salary: 80000,
            state: "MH",
            taxRegime: "new",
            pfEligible: true,
            esiEligible: false,
            ptEligible: true,
            tdsEligible: true,
        },
    ];
    mockState.salaryAssignments = [
        {
            id: "sa-1",
            tenantId: "t1",
            employeeId: "emp-1",
            isCurrent: true,
            ctcMonthly: 100000,
            ctcAnnual: 1200000,
        },
    ];
    mockState.arrearEntries = [];
});
(0, vitest_1.describe)("Phase 3 Track 2: AutoPilot 24h Window, Delta Recalc, FBP & Multi-Bank Split", () => {
    // -------------------------------------------------------------------------
    // 1. TRUE ZERO-TOUCH AUTOPILOT PAYROLL WITH 24-HOUR CANCEL SAFETY WINDOW
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("1. Zero-Touch AutoPilot Payroll (24h Safety Window)", () => {
        (0, vitest_1.it)("persists AutoPilot config, blocks on variance > maxVariancePct or low liquidity, arms 24h window when eligible, and halts cleanly on 1-click cancel", async () => {
            const app = makeApp();
            // Update config with enabled=true, maxVariancePct=5, cancelWindowHours=24
            const putCfg = await httpReq(app, "PUT", "/api/v1/hr/payroll/phase3/autopilot/config", {
                enabled: true,
                runDayOfMonth: 26,
                maxVariancePct: 5,
                requirePositiveLiquidity: true,
                cancelWindowHours: 24,
                notifyEmails: ["cfo@acme.com", "hr@acme.com"],
                autoPublishPayslips: true,
            });
            (0, vitest_1.expect)(putCfg.status).toBe(200);
            (0, vitest_1.expect)(putCfg.json.config).toMatchObject({
                enabled: true,
                runDayOfMonth: 26,
                maxVariancePct: 5,
                requirePositiveLiquidity: true,
                cancelWindowHours: 24,
                notifyEmails: ["cfo@acme.com", "hr@acme.com"],
                autoPublishPayslips: true,
            });
            // Seed baseline completed run (₹200,000 net) & high-variance target run (₹230,000 net = +15% variance!)
            mockState.runs = [
                {
                    id: "run-oct",
                    tenantId: "t1",
                    periodMonth: 10,
                    periodYear: 2026,
                    totalNet: 200000,
                    employeeCount: 2,
                    status: "completed",
                    approvalStatus: "closed",
                    isPublished: true,
                },
                {
                    id: "run-nov",
                    tenantId: "t1",
                    periodMonth: 11,
                    periodYear: 2026,
                    totalNet: 230000,
                    employeeCount: 2,
                    status: "processing",
                    approvalStatus: "calculated",
                    isPublished: false,
                },
            ];
            mockState.bankAccounts = [
                { id: "ba-1", tenantId: "t1", purpose: "payroll", status: "connected", balance: 150000 }, // insufficient too!
            ];
            // Evaluate -> BLOCKED by both variance (15% > 5%) and liquidity (150k < 230k)
            const blockedEval = await httpReq(app, "POST", "/api/v1/hr/payroll/phase3/autopilot/evaluate", {
                runId: "run-nov",
            });
            (0, vitest_1.expect)(blockedEval.status).toBe(200);
            (0, vitest_1.expect)(blockedEval.json.eligible).toBe(false);
            (0, vitest_1.expect)(blockedEval.json.status).toBe("BLOCKED");
            (0, vitest_1.expect)(blockedEval.json.variancePct).toBe(15);
            (0, vitest_1.expect)(blockedEval.json.liquidityOk).toBe(false);
            (0, vitest_1.expect)(blockedEval.json.blockers.length).toBe(2);
            (0, vitest_1.expect)(blockedEval.json.scheduledDisbursementAt).toBeNull();
            // Fix run net to ₹206,000 (+3% variance <= 5%) and top up liquidity to ₹500,000 -> ELIGIBLE!
            mockState.runs[1].totalNet = 206000;
            mockState.bankAccounts[0].balance = 500000;
            const passEval = await httpReq(app, "POST", "/api/v1/hr/payroll/phase3/autopilot/evaluate", {
                runId: "run-nov",
            });
            (0, vitest_1.expect)(passEval.status).toBe(200);
            (0, vitest_1.expect)(passEval.json.eligible).toBe(true);
            (0, vitest_1.expect)(passEval.json.status).toBe("SCHEDULED_24H_WINDOW");
            (0, vitest_1.expect)(passEval.json.variancePct).toBe(3);
            (0, vitest_1.expect)(passEval.json.liquidityOk).toBe(true);
            (0, vitest_1.expect)(passEval.json.blockers).toEqual([]);
            (0, vitest_1.expect)(passEval.json.scheduledDisbursementAt).toBeTruthy();
            (0, vitest_1.expect)(passEval.json.cancelWindowEndsAt).toBe(passEval.json.scheduledDisbursementAt);
            // Verify window duration is ~24 hours
            const windowDeltaHours = (new Date(passEval.json.cancelWindowEndsAt).getTime() - Date.now()) / 3600_000;
            (0, vitest_1.expect)(windowDeltaHours).toBeGreaterThan(23.9);
            (0, vitest_1.expect)(windowDeltaHours).toBeLessThanOrEqual(24.1);
            // Immediate 1-click Cancel during 24h safety window
            const cancelRes = await httpReq(app, "POST", "/api/v1/hr/payroll/phase3/autopilot/cancel", {
                runId: "run-nov",
                reason: "Wait for late bonus approval",
            });
            (0, vitest_1.expect)(cancelRes.status).toBe(200);
            (0, vitest_1.expect)(cancelRes.json.cancelled).toBe(true);
            (0, vitest_1.expect)(cancelRes.json.status).toBe("CANCELLED_TO_MANUAL");
            (0, vitest_1.expect)(cancelRes.json.revertedTo).toBe("manual_review");
            (0, vitest_1.expect)(mockState.runs[1].approvalStatus).toBe("manual_review");
            (0, vitest_1.expect)(mockState.runs[1].autopilotEnabled).toBe(false);
            (0, vitest_1.expect)(mockAuditLog).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                action: "AUTOPILOT_CANCELLED_24H_WINDOW",
                entityId: "run-nov",
            }));
            // Second cancel when no window is active returns 409
            const secondCancel = await httpReq(app, "POST", "/api/v1/hr/payroll/phase3/autopilot/cancel", {
                runId: "run-nov",
            });
            (0, vitest_1.expect)(secondCancel.status).toBe(409);
        });
    });
    // -------------------------------------------------------------------------
    // 2. EMPLOYEE-LEVEL POST-CUTOFF DELTA PROCESSING (DARWINBOX PATTERN)
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("2. Post-Cutoff Employee-Level Delta Processing", () => {
        (0, vitest_1.it)("recalculates a SINGLE employee in-place without resetting PayrollRun to draft, computes exact diffs, updates run totals & logs trail", async () => {
            const app = makeApp();
            mockState.runs = [
                {
                    id: "run-dec",
                    tenantId: "t1",
                    periodMonth: 12,
                    periodYear: 2026,
                    totalAmount: 180000,
                    totalDeductions: 4000,
                    totalNet: 176000,
                    employeeCount: 2,
                    status: "processing",
                    approvalStatus: "under_review",
                    isPublished: false,
                },
            ];
            mockState.payslips = [
                {
                    id: "ps-1",
                    tenantId: "t1",
                    payrollRunId: "run-dec",
                    employeeId: "emp-1",
                    periodMonth: 12,
                    periodYear: 2026,
                    grossSalary: 100000,
                    deductions: 2000,
                    netSalary: 98000,
                    status: "draft",
                    isPublished: false,
                    employee: mockState.employees[0],
                    breakdown: {
                        basicSalary: 50000,
                        nominalBasicSalary: 50000,
                        grossPay: 100000,
                        statutoryGross: 100000,
                        totalDeductions: 2000,
                        netPay: 98000,
                        earnings: [{ code: "HRA", name: "HRA", amount: 50000 }],
                        deductions: [
                            { code: "PF", name: "Provident Fund (EPF)", amount: 1800 },
                            { code: "PT", name: "Professional Tax (PT)", amount: 200 },
                        ],
                        employerStatutory: { epfEmployee: 1800, esicEmployee: 0, professionalTax: 200, incomeTax: 0 },
                        attendance: { workingDays: 30, presentDays: 30, lopDays: 0, overtimeHours: 0 },
                    },
                },
                {
                    id: "ps-2",
                    tenantId: "t1",
                    payrollRunId: "run-dec",
                    employeeId: "emp-2",
                    periodMonth: 12,
                    periodYear: 2026,
                    grossSalary: 80000,
                    deductions: 2000,
                    netSalary: 78000,
                    status: "draft",
                    isPublished: false,
                    employee: mockState.employees[1],
                    breakdown: { basicSalary: 40000, grossPay: 80000, totalDeductions: 2000, netPay: 78000 },
                },
            ];
            // Apply late ₹20,000 spot bonus + ₹3,000 reimbursement to emp-1 ONLY!
            const deltaRes = await httpReq(app, "POST", "/api/v1/hr/payroll/phase3/runs/run-dec/delta-recalc", {
                employeeId: "emp-1",
                reason: "Late spot bonus and travel bill approval",
                overrides: {
                    variableBonus: 20000,
                    reimbursementDelta: 3000,
                },
            });
            (0, vitest_1.expect)(deltaRes.status).toBe(200);
            (0, vitest_1.expect)(deltaRes.json.mode).toBe("IN_PLACE_PAYSLIP_UPDATE");
            // PayrollRun status MUST NOT reset to draft!
            (0, vitest_1.expect)(mockState.runs[0].status).toBe("processing");
            (0, vitest_1.expect)(mockState.runs[0].approvalStatus).toBe("under_review");
            (0, vitest_1.expect)(deltaRes.json.runStatusPreserved).toBe("processing");
            // Exact gross delta = +23,000
            (0, vitest_1.expect)(deltaRes.json.diff.grossDelta).toBe(23000);
            (0, vitest_1.expect)(deltaRes.json.diff.netDelta).toBe(Math.round((deltaRes.json.diff.grossDelta - deltaRes.json.diff.deductionsDelta) * 100) / 100);
            // ONLY emp-1 payslip updated; emp-2 payslip completely untouched!
            (0, vitest_1.expect)(Number(mockState.payslips[0].grossSalary)).toBe(123000);
            (0, vitest_1.expect)(Number(mockState.payslips[1].grossSalary)).toBe(80000);
            (0, vitest_1.expect)(Number(mockState.runs[0].totalAmount)).toBe(203000);
            // Audit trail persisted & readable via GET /runs/:runId/deltas
            const trailRes = await httpReq(app, "GET", "/api/v1/hr/payroll/phase3/runs/run-dec/deltas");
            (0, vitest_1.expect)(trailRes.status).toBe(200);
            (0, vitest_1.expect)(trailRes.json.count).toBe(1);
            (0, vitest_1.expect)(trailRes.json.deltas[0].employeeId).toBe("emp-1");
            (0, vitest_1.expect)(trailRes.json.deltas[0].diff.grossDelta).toBe(23000);
        });
        (0, vitest_1.it)("records a structured Carry-Forward Arrear Delta without mutating payslips on an already-published run", async () => {
            const app = makeApp();
            mockState.runs = [
                {
                    id: "run-pub-dec",
                    tenantId: "t1",
                    periodMonth: 12,
                    periodYear: 2026,
                    totalAmount: 100000,
                    totalDeductions: 2000,
                    totalNet: 98000,
                    employeeCount: 1,
                    status: "completed",
                    approvalStatus: "closed",
                    isPublished: true,
                },
            ];
            mockState.payslips = [
                {
                    id: "ps-pub-1",
                    tenantId: "t1",
                    payrollRunId: "run-pub-dec",
                    employeeId: "emp-1",
                    periodMonth: 12,
                    periodYear: 2026,
                    grossSalary: 100000,
                    deductions: 2000,
                    netSalary: 98000,
                    status: "paid",
                    isPublished: true,
                    employee: mockState.employees[0],
                    breakdown: {
                        basicSalary: 50000,
                        nominalBasicSalary: 50000,
                        grossPay: 100000,
                        statutoryGross: 100000,
                        totalDeductions: 2000,
                        netPay: 98000,
                        earnings: [{ code: "HRA", name: "HRA", amount: 50000 }],
                        deductions: [
                            { code: "PF", name: "Provident Fund (EPF)", amount: 1800 },
                            { code: "PT", name: "Professional Tax (PT)", amount: 200 },
                        ],
                        employerStatutory: { epfEmployee: 1800, esicEmployee: 0, professionalTax: 200, incomeTax: 0 },
                        attendance: { workingDays: 30, presentDays: 28, lopDays: 2, overtimeHours: 0 },
                    },
                },
            ];
            // Reverse 2 LOP days after December run is already published -> must create Jan 2027 Carry-Forward Arrear!
            const cfRes = await httpReq(app, "POST", "/api/v1/hr/payroll/phase3/runs/run-pub-dec/delta-recalc", {
                employeeId: "emp-1",
                reason: "Late manager regularization removing 2 LOP days",
                overrides: { lopDaysDelta: -2 },
            });
            (0, vitest_1.expect)(cfRes.status).toBe(200);
            (0, vitest_1.expect)(cfRes.json.mode).toBe("CARRY_FORWARD_ARREAR");
            (0, vitest_1.expect)(cfRes.json.payslipImmutable).toBe(true);
            (0, vitest_1.expect)(cfRes.json.carryForwardPeriod).toEqual({
                periodMonth: 1,
                periodYear: 2027,
                label: "2027-01",
            });
            (0, vitest_1.expect)(cfRes.json.diff.grossDelta).toBeGreaterThan(0);
            (0, vitest_1.expect)(cfRes.json.diff.netDelta).toBeGreaterThan(0);
            // Published payslip MUST NOT have been mutated!
            (0, vitest_1.expect)(mockDb.payslip.update).not.toHaveBeenCalled();
            (0, vitest_1.expect)(Number(mockState.payslips[0].grossSalary)).toBe(100000);
            // Carry-forward PayrollArrearEntry MUST be created
            (0, vitest_1.expect)(mockState.arrearEntries.length).toBe(1);
            (0, vitest_1.expect)(mockState.arrearEntries[0].sourceType).toBe("post_cutoff_delta");
            (0, vitest_1.expect)(mockState.arrearEntries[0].status).toBe("pending");
        });
    });
    // -------------------------------------------------------------------------
    // 3. FLEXIBLE BENEFIT PLAN (FBP) — ENVELOPE, DECLARATIONS & CLAIMS
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("3. Flexible Benefit Plan (FBP) — Envelope, Cap Enforcement & Claims", () => {
        (0, vitest_1.it)("enforces per-component caps & annual FBP envelope, blocks over-claims, and processes HR claim approval", async () => {
            const app = makeApp();
            // HR configures FBP envelope (10% of 12L = ₹1,20,000; cap min=60k, max=100k -> employee gets ₹1,00,000 envelope!)
            const hrCfg = await httpReq(app, "PUT", "/api/v1/hr/payroll/phase3/fbp/config", {
                enabled: true,
                financialYear: "2026-27",
                envelopePctOfCtc: 10,
                minAnnualEnvelope: 60000,
                maxAnnualEnvelope: 100000,
                declarationWindowOpen: true,
                components: [
                    { code: "FUEL", name: "Fuel Allowance", annualCap: 28800, taxExemptCeiling: 28800, requiresReceipt: true, enabled: true },
                    { code: "MEAL_VOUCHER", name: "Meal Vouchers", annualCap: 26400, taxExemptCeiling: 26400, requiresReceipt: false, enabled: true },
                    { code: "LTA", name: "Leave Travel Allowance", annualCap: 60000, taxExemptCeiling: 60000, requiresReceipt: true, enabled: true },
                    { code: "BOOKS_PERIODICALS", name: "Books & Periodicals", annualCap: 18000, taxExemptCeiling: 18000, requiresReceipt: true, enabled: true },
                    { code: "TELECOM", name: "Telecom", annualCap: 24000, taxExemptCeiling: 24000, requiresReceipt: true, enabled: true },
                    { code: "GADGET_ALLOWANCE", name: "Gadget Allowance", annualCap: 36000, taxExemptCeiling: 36000, requiresReceipt: true, enabled: true },
                ],
            });
            (0, vitest_1.expect)(hrCfg.status).toBe(200);
            (0, vitest_1.expect)(hrCfg.json.config.components.length).toBe(6);
            // Switch to Employee persona
            mockState.user = { userId: "u-emp", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };
            const empGet = await httpReq(app, "GET", "/api/v1/me/payroll/phase3/fbp");
            (0, vitest_1.expect)(empGet.status).toBe(200);
            (0, vitest_1.expect)(empGet.json.envelope.annualEnvelope).toBe(100000);
            // Reject exceeding single component cap (FUEL = 35,000 > 28,800)
            const capFail = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/fbp/declaration", {
                allocations: [{ componentCode: "FUEL", annualAmount: 35000 }],
            });
            (0, vitest_1.expect)(capFail.status).toBe(400);
            (0, vitest_1.expect)(capFail.json.code).toBe("FBP_COMPONENT_CAP_EXCEEDED");
            // Reject sum exceeding total annual envelope (60k + 36k + 24k = 120k > 100k)
            const envFail = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/fbp/declaration", {
                allocations: [
                    { componentCode: "LTA", annualAmount: 60000 },
                    { componentCode: "GADGET_ALLOWANCE", annualAmount: 36000 },
                    { componentCode: "TELECOM", annualAmount: 24000 },
                ],
            });
            (0, vitest_1.expect)(envFail.status).toBe(400);
            (0, vitest_1.expect)(envFail.json.code).toBe("FBP_ENVELOPE_EXCEEDED");
            // Valid declaration summing to ₹90,000 <= ₹1,00,000
            const validDecl = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/fbp/declaration", {
                allocations: [
                    { componentCode: "FUEL", annualAmount: 24000 },
                    { componentCode: "MEAL_VOUCHER", annualAmount: 26400 },
                    { componentCode: "TELECOM", annualAmount: 18000 },
                    { componentCode: "GADGET_ALLOWANCE", annualAmount: 21600 },
                ],
            });
            (0, vitest_1.expect)(validDecl.status).toBe(200);
            (0, vitest_1.expect)(validDecl.json.envelope.totalDeclared).toBe(90000);
            (0, vitest_1.expect)(validDecl.json.envelope.remainingUnallocated).toBe(10000);
            // Submit valid monthly FUEL claim (₹4,000)
            const claimRes = await httpReq(app, "POST", "/api/v1/me/payroll/phase3/fbp/claims", {
                componentCode: "FUEL",
                amount: 4000,
                billNumber: "BPCL-8821",
                receiptUrl: "/uploads/fbp/bpcl-8821.pdf",
            });
            (0, vitest_1.expect)(claimRes.status).toBe(201);
            (0, vitest_1.expect)(claimRes.json.claim.status).toBe("pending");
            (0, vitest_1.expect)(claimRes.json.remainingBalance).toBe(20000);
            // Reject over-claiming beyond remaining ₹20,000 balance
            const overClaim = await httpReq(app, "POST", "/api/v1/me/payroll/phase3/fbp/claims", {
                componentCode: "FUEL",
                amount: 21000,
                billNumber: "BPCL-9999",
            });
            (0, vitest_1.expect)(overClaim.status).toBe(400);
            (0, vitest_1.expect)(overClaim.json.code).toBe("FBP_BALANCE_EXCEEDED");
            // Switch to HR Admin and approve claim
            mockState.user = { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] };
            const approveRes = await httpReq(app, "PATCH", `/api/v1/hr/payroll/phase3/fbp/claims/${claimRes.json.claim.id}`, { status: "approved", approvedAmount: 4000, reviewNotes: "Verified fuel bill" });
            (0, vitest_1.expect)(approveRes.status).toBe(200);
            (0, vitest_1.expect)(approveRes.json.claim.status).toBe("approved");
            (0, vitest_1.expect)(approveRes.json.claim.approvedAmount).toBe(4000);
        });
    });
    // -------------------------------------------------------------------------
    // 4. MULTI-BANK PAYCHECK SPLITTING (GUSTO / RIPPLING PATTERN)
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("4. Multi-Bank Paycheck Splitting (Validation, IFSC, Masking & Math)", () => {
        (0, vitest_1.it)("computes exact rupee payouts for 3-way percentage splits and fixed+remainder splits with zero drift", () => {
            const pctPreview = (0, payroll_phase3_service_1.computePaycheckSplitPreview)(100000, [
                { id: "1", accountHolder: "Sarah", bankName: "HDFC", accountNumber: "111122223333", ifsc: "HDFC0001234", splitType: "percentage", value: 50, isPrimary: true },
                { id: "2", accountHolder: "Sarah", bankName: "ICICI", accountNumber: "444455556666", ifsc: "ICIC0000456", splitType: "percentage", value: 33.33, isPrimary: false },
                { id: "3", accountHolder: "Sarah", bankName: "SBI", accountNumber: "777788889999", ifsc: "SBIN0007890", splitType: "percentage", value: 16.67, isPrimary: false },
            ]);
            (0, vitest_1.expect)(pctPreview.totalAllocated).toBe(100000);
            (0, vitest_1.expect)(pctPreview.unallocatedRemainder).toBe(0);
            (0, vitest_1.expect)(pctPreview.payouts[0].payoutAmount).toBe(50000);
            (0, vitest_1.expect)(pctPreview.payouts[1].payoutAmount).toBe(33330);
            (0, vitest_1.expect)(pctPreview.payouts[2].payoutAmount).toBe(16670);
            (0, vitest_1.expect)(pctPreview.payouts[0].accountNumberMasked).toBe("XXXX3333");
            const fixedPreview = (0, payroll_phase3_service_1.computePaycheckSplitPreview)(95000, [
                { id: "1", accountHolder: "Sarah", bankName: "HDFC", accountNumber: "111122223333", ifsc: "HDFC0001234", splitType: "fixed", value: 0, isPrimary: true },
                { id: "2", accountHolder: "Sarah", bankName: "ICICI", accountNumber: "444455556666", ifsc: "ICIC0000456", splitType: "fixed", value: 25000, isPrimary: false },
                { id: "3", accountHolder: "Sarah", bankName: "SBI", accountNumber: "777788889999", ifsc: "SBIN0007890", splitType: "fixed", value: 15000, isPrimary: false },
            ]);
            (0, vitest_1.expect)(fixedPreview.totalAllocated).toBe(95000);
            (0, vitest_1.expect)(fixedPreview.payouts[0].payoutAmount).toBe(55000); // exact remainder to primary!
            (0, vitest_1.expect)(fixedPreview.payouts[1].payoutAmount).toBe(25000);
            (0, vitest_1.expect)(fixedPreview.payouts[2].payoutAmount).toBe(15000);
        });
        (0, vitest_1.it)("enforces max 3 accounts, IFSC regex, 100% sum, non-negative amounts, and masks accountNumber on employee & HR read views", async () => {
            const app = makeApp();
            mockState.user = { userId: "u-emp", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };
            // Invalid IFSC (5th character is '1' instead of '0')
            const badIfsc = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
                splits: [
                    { accountHolder: "Sarah", bankName: "HDFC", accountNumber: "50100012345678", ifsc: "HDFC1001234", splitType: "percentage", value: 100, isPrimary: true },
                ],
            });
            (0, vitest_1.expect)(badIfsc.status).toBe(400);
            (0, vitest_1.expect)(badIfsc.json.code).toBe("INVALID_IFSC");
            // Percentages sum != 100 (70 + 20 = 90)
            const badSum = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
                splits: [
                    { accountHolder: "Sarah", bankName: "HDFC", accountNumber: "50100012345678", ifsc: "HDFC0001234", splitType: "percentage", value: 70, isPrimary: true },
                    { accountHolder: "Sarah", bankName: "ICICI", accountNumber: "00990087654321", ifsc: "ICIC0000456", splitType: "percentage", value: 20, isPrimary: false },
                ],
            });
            (0, vitest_1.expect)(badSum.status).toBe(400);
            (0, vitest_1.expect)(badSum.json.code).toBe("PERCENTAGE_SUM_INVALID");
            // More than 3 accounts -> 400
            const tooMany = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
                splits: [
                    { accountHolder: "Sarah", bankName: "HDFC", accountNumber: "10000001", ifsc: "HDFC0001234", splitType: "percentage", value: 40, isPrimary: true },
                    { accountHolder: "Sarah", bankName: "ICICI", accountNumber: "10000002", ifsc: "ICIC0000456", splitType: "percentage", value: 20, isPrimary: false },
                    { accountHolder: "Sarah", bankName: "SBI", accountNumber: "10000003", ifsc: "SBIN0007890", splitType: "percentage", value: 20, isPrimary: false },
                    { accountHolder: "Sarah", bankName: "AXIS", accountNumber: "10000004", ifsc: "UTIB0001122", splitType: "percentage", value: 20, isPrimary: false },
                ],
            });
            (0, vitest_1.expect)(tooMany.status).toBe(400);
            (0, vitest_1.expect)(tooMany.json.code).toBe("BANK_SPLITS_MAX_EXCEEDED");
            // Negative amount -> 400
            const negVal = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
                splits: [
                    { accountHolder: "Sarah", bankName: "HDFC", accountNumber: "50100012345678", ifsc: "HDFC0001234", splitType: "fixed", value: 0, isPrimary: true },
                    { accountHolder: "Sarah", bankName: "ICICI", accountNumber: "00990087654321", ifsc: "ICIC0000456", splitType: "fixed", value: -5000, isPrimary: false },
                ],
            });
            (0, vitest_1.expect)(negVal.status).toBe(400);
            (0, vitest_1.expect)(negVal.json.code).toBe("NEGATIVE_SPLIT_VALUE");
            // Valid 2-bank split (70% / 30%) -> persists & masks accountNumber strictly as XXXX1234
            const saveOk = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
                splits: [
                    { accountHolder: "Sarah Connor", bankName: "HDFC Bank", accountNumber: "50100099881234", ifsc: "HDFC0001234", splitType: "percentage", value: 70, isPrimary: true },
                    { accountHolder: "Sarah Connor", bankName: "ICICI Bank", accountNumber: "00990088775678", ifsc: "ICIC0000456", splitType: "percentage", value: 30, isPrimary: false },
                ],
            });
            (0, vitest_1.expect)(saveOk.status).toBe(200);
            (0, vitest_1.expect)(saveOk.json.splits[0].accountNumber).toBe("XXXX1234");
            (0, vitest_1.expect)(saveOk.json.splits[1].accountNumber).toBe("XXXX5678");
            (0, vitest_1.expect)(JSON.stringify(saveOk.json)).not.toContain("50100099881234");
            (0, vitest_1.expect)(JSON.stringify(saveOk.json)).not.toContain("00990088775678");
            // HR Admin read view also masks account numbers strictly
            mockState.user = { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] };
            const hrView = await httpReq(app, "GET", "/api/v1/hr/payroll/phase3/bank-splits/emp-1");
            (0, vitest_1.expect)(hrView.status).toBe(200);
            (0, vitest_1.expect)(hrView.json.splits.length).toBe(2);
            (0, vitest_1.expect)(hrView.json.splits[0].accountNumber).toBe("XXXX1234");
            (0, vitest_1.expect)(hrView.json.splits[1].accountNumber).toBe("XXXX5678");
        });
    });
    // -------------------------------------------------------------------------
    // 5. STRICT RBAC (403 FOR EMPLOYEE ON ALL HR PHASE 3 ROUTES) & UI HUB CHECK
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("5. RBAC Enforcement & Lazy Hub Invariants", () => {
        (0, vitest_1.it)("returns 403 Forbidden when an employee calls any HR Phase 3 route", async () => {
            const app = makeApp();
            mockState.user = { userId: "u-emp", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };
            const hrEndpoints = [
                ["GET", "/api/v1/hr/payroll/phase3/autopilot/config"],
                ["PUT", "/api/v1/hr/payroll/phase3/autopilot/config", { enabled: true }],
                ["POST", "/api/v1/hr/payroll/phase3/autopilot/evaluate", { runId: "run-1" }],
                ["POST", "/api/v1/hr/payroll/phase3/autopilot/cancel", { runId: "run-1" }],
                ["POST", "/api/v1/hr/payroll/phase3/runs/run-1/delta-recalc", { employeeId: "emp-1", overrides: { variableBonus: 1000 } }],
                ["GET", "/api/v1/hr/payroll/phase3/runs/run-1/deltas"],
                ["GET", "/api/v1/hr/payroll/phase3/fbp/config"],
                ["PUT", "/api/v1/hr/payroll/phase3/fbp/config", { enabled: true }],
                ["PATCH", "/api/v1/hr/payroll/phase3/fbp/claims/clm-1", { status: "approved" }],
                ["GET", "/api/v1/hr/payroll/phase3/bank-splits/emp-1"],
            ];
            for (const [method, url, body] of hrEndpoints) {
                const res = await httpReq(app, method, url, body);
                (0, vitest_1.expect)(res.status, `Expected 403 for employee on ${method} ${url}, got ${res.status}`).toBe(403);
            }
        });
        (0, vitest_1.it)("keeps all HR & ESS Payroll hub page.tsx files < 250 LOC with lazy next/dynamic tabs", () => {
            const hrBase = path_1.default.resolve(__dirname, "../../../CMS/src/app/(workspace)/hr/payroll");
            const meBase = path_1.default.resolve(__dirname, "../../../CMS/src/app/(workspace)/me/payroll");
            const hubs = [
                path_1.default.join(hrBase, "page.tsx"),
                path_1.default.join(hrBase, "people", "page.tsx"),
                path_1.default.join(hrBase, "compliance", "page.tsx"),
                path_1.default.join(hrBase, "settings", "page.tsx"),
                path_1.default.join(meBase, "page.tsx"),
            ];
            for (const file of hubs) {
                const src = fs_1.default.readFileSync(file, "utf8");
                const lines = src.split(/\r?\n/).length;
                (0, vitest_1.expect)(lines, `${file} exceeds 250 LOC (${lines})`).toBeLessThan(250);
                (0, vitest_1.expect)(src).toContain("next/dynamic");
                (0, vitest_1.expect)(src).toContain("ssr: false");
            }
        });
    });
});
