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
const zlib_1 = __importDefault(require("zlib"));
// ---------------------------------------------------------------------------
// Hoisted Mocks (Zero DB Mutations — Pure Unit/Regression Suite)
// ---------------------------------------------------------------------------
const { mockDb, mockState, mockAttendanceMap } = vitest_1.vi.hoisted(() => {
    const state = {
        user: { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] },
        createdPayslips: [],
        createdSnapshots: [],
        updatedRuns: [],
        createdInstallments: [],
        deletedLoanInstallmentQueries: [],
        updatedEwaQueries: [],
        createdTaxDeclarations: [],
        lastTaxFindManyWhere: null,
        lastPayslipsFindManyWhere: null,
        attendanceCount: 0,
        activeSalaryAssignment: null,
        runs: [],
        employeeLoans: [],
        existingInstallmentCount: 0,
        payslipsById: new Map(),
        taxDeclarationForMe: null,
    };
    const attendanceMap = new Map();
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (fn) => fn(dbOps)),
        $executeRawUnsafe: vitest_1.vi.fn(async () => 1),
        tenant: {
            findUnique: vitest_1.vi.fn(async () => ({
                id: "t1",
                name: "TSV Global Solutions Pvt Ltd",
                currency: "INR",
                logoUrl: null,
                address: "Bengaluru, KA",
                phone: "+91-9999999999",
            })),
        },
        companyProfile: {
            findUnique: vitest_1.vi.fn(async () => ({
                tenantId: "t1",
                legalName: "TSV Global Solutions Pvt Ltd",
                pan: "AABCT1234F",
                tan: "BLRT12345B",
                registeredAddress: "Bengaluru",
            })),
        },
        setting: {
            findMany: vitest_1.vi.fn(async () => []),
            findFirst: vitest_1.vi.fn(async () => null),
        },
        payCalendar: { count: vitest_1.vi.fn(async () => 1) },
        companyBankAccount: { count: vitest_1.vi.fn(async () => 1) },
        salaryComponent: { count: vitest_1.vi.fn(async () => 8) },
        userRole: { count: vitest_1.vi.fn(async () => 2) },
        contractorProfile: {
            findMany: vitest_1.vi.fn(async () => [
                { id: "con-1", name: "Alpha Dev LLP", serviceCategory: "IT", withholdingSection: "194J", withholdingRatePct: 10, status: "active" },
            ]),
        },
        payrollRun: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (where?.id)
                    return state.runs.find((r) => r.id === where.id) || null;
                return (state.runs.find((r) => {
                    if (where?.tenantId && r.tenantId !== where.tenantId)
                        return false;
                    if (where?.periodMonth !== undefined && r.periodMonth !== where.periodMonth)
                        return false;
                    if (where?.periodYear !== undefined && r.periodYear !== where.periodYear)
                        return false;
                    return true;
                }) || null);
            }),
            findUnique: vitest_1.vi.fn(async ({ where, include }) => {
                const found = state.runs.find((r) => r.id === where?.id) || null;
                if (!found)
                    return null;
                if (include?.payslips) {
                    return {
                        ...found,
                        payslips: state.createdPayslips
                            .filter((p) => p.payrollRunId === found.id)
                            .map((p) => ({
                            ...p,
                            employee: {
                                id: p.employeeId,
                                employeeCode: "D01",
                                firstName: "Devon",
                                lastName: "Lane",
                                status: "active",
                                bankAccount: "1234567890",
                                bankIfsc: "HDFC0001234",
                                pan: "ABCDE1234F",
                                uan: "100123456789",
                                pfEligible: true,
                                esiEligible: false,
                            },
                        })),
                    };
                }
                return found;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return state.runs.filter((r) => {
                    if (where?.tenantId && r.tenantId !== where.tenantId)
                        return false;
                    if (where?.periodMonth !== undefined && r.periodMonth !== where.periodMonth)
                        return false;
                    if (where?.periodYear !== undefined && r.periodYear !== where.periodYear)
                        return false;
                    if (where?.runType && (r.runType || "regular") !== where.runType)
                        return false;
                    return true;
                });
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `run-${state.runs.length + 1}`, ...data };
                state.runs.push(created);
                return created;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = state.runs.findIndex((r) => r.id === where.id);
                const updated = idx >= 0 ? { ...state.runs[idx], ...data } : { id: where.id, ...data };
                if (idx >= 0)
                    state.runs[idx] = updated;
                state.updatedRuns.push(updated);
                return updated;
            }),
            updateMany: vitest_1.vi.fn(async () => ({ count: 1 })),
        },
        employee: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (where?.userId === "u-emp-unpaid" || where?.OR?.some((o) => o.userId === "u-emp-unpaid")) {
                    return {
                        id: "emp-unpaid",
                        userId: "u-emp-unpaid",
                        employeeCode: "TSV007",
                        firstName: "Sarah",
                        lastName: "Connor",
                        email: "sarah@acme.com",
                        salary: null,
                        position: "Analyst",
                        departmentId: "dept-1",
                        pan: "ABCDE1234F",
                        uan: "100123456789",
                    };
                }
                if (where?.userId === "u-emp-paid" || where?.OR?.some((o) => o.userId === "u-emp-paid")) {
                    return {
                        id: "emp-paid",
                        userId: "u-emp-paid",
                        employeeCode: "TSV008",
                        firstName: "Devon",
                        lastName: "Lane",
                        email: "devon@acme.com",
                        salary: null,
                        position: "Engineer",
                        departmentId: "dept-1",
                        pan: "ABCDE9999F",
                        uan: "100999999999",
                    };
                }
                return null;
            }),
            findMany: vitest_1.vi.fn(async () => []),
            count: vitest_1.vi.fn(async () => 5),
        },
        employeeSalaryAssignment: {
            findMany: vitest_1.vi.fn(async () => []),
            findFirst: vitest_1.vi.fn(async () => state.activeSalaryAssignment),
        },
        payrollSnapshot: {
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            create: vitest_1.vi.fn(async ({ data }) => {
                state.createdSnapshots.push(data);
                return { id: `snap-${state.createdSnapshots.length}`, ...data };
            }),
        },
        payslip: {
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            create: vitest_1.vi.fn(async ({ data }) => {
                const slip = { id: `ps-${state.createdPayslips.length + 1}`, ...data };
                state.createdPayslips.push(slip);
                return slip;
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const slip = where?.id ? state.payslipsById.get(where.id) : null;
                if (!slip)
                    return null;
                if (where?.tenantId && slip.tenantId !== where.tenantId)
                    return null;
                if (where?.employeeId && slip.employeeId !== where.employeeId)
                    return null;
                if (where?.isPublished === true && !slip.isPublished)
                    return null;
                return slip;
            }),
            findUnique: vitest_1.vi.fn(async ({ where }) => {
                return where?.id ? state.payslipsById.get(where.id) || null : null;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                state.lastPayslipsFindManyWhere = where;
                const all = Array.from(state.payslipsById.values());
                return all.filter((s) => {
                    if (where?.tenantId && s.tenantId !== where.tenantId)
                        return false;
                    if (where?.payrollRunId && s.payrollRunId !== where.payrollRunId)
                        return false;
                    if (where?.employeeId && s.employeeId !== where.employeeId)
                        return false;
                    if (where?.isPublished !== undefined && s.isPublished !== where.isPublished)
                        return false;
                    return true;
                });
            }),
            count: vitest_1.vi.fn(async ({ where }) => {
                const all = Array.from(state.payslipsById.values());
                return all.filter((s) => {
                    if (where?.tenantId && s.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && s.employeeId !== where.employeeId)
                        return false;
                    if (where?.isPublished !== undefined && s.isPublished !== where.isPublished)
                        return false;
                    return true;
                }).length;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const existing = state.payslipsById.get(where.id) || { id: where.id };
                const next = { ...existing, ...data };
                state.payslipsById.set(where.id, next);
                return next;
            }),
            updateMany: vitest_1.vi.fn(async ({ where, data }) => {
                let count = 0;
                for (const s of state.createdPayslips) {
                    if (!where?.payrollRunId || s.payrollRunId === where.payrollRunId) {
                        Object.assign(s, data);
                        count++;
                    }
                }
                return { count };
            }),
        },
        payslipDeliveryLog: { findMany: vitest_1.vi.fn(async () => []) },
        payslipTemplate: {
            findUnique: vitest_1.vi.fn(async () => null),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "tpl-1", ...data })),
        },
        employeeLoan: {
            findMany: vitest_1.vi.fn(async () => state.employeeLoans),
            findFirst: vitest_1.vi.fn(async ({ where }) => state.employeeLoans.find((l) => l.id === where?.id) || null),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = state.employeeLoans.findIndex((l) => l.id === where.id);
                const updated = idx >= 0 ? { ...state.employeeLoans[idx], ...data } : { id: where.id, ...data };
                if (idx >= 0)
                    state.employeeLoans[idx] = updated;
                return updated;
            }),
            delete: vitest_1.vi.fn(async ({ where }) => ({ id: where.id })),
        },
        loanInstallment: {
            count: vitest_1.vi.fn(async () => state.existingInstallmentCount),
            createMany: vitest_1.vi.fn(async ({ data }) => {
                state.createdInstallments.push(...data);
                return { count: data.length };
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => state.createdInstallments.filter((i) => !where?.loanId || i.loanId === where.loanId)),
            deleteMany: vitest_1.vi.fn(async (args) => {
                state.deletedLoanInstallmentQueries.push(args);
                return { count: 1 };
            }),
        },
        expenseClaim: {
            findMany: vitest_1.vi.fn(async () => []),
            updateMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        payrollArrearEntry: {
            findMany: vitest_1.vi.fn(async () => []),
            updateMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        statutoryRule: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        employeeTaxDeclaration: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                state.lastTaxFindManyWhere = where;
                return [
                    {
                        id: "decl-1",
                        tenantId: "t1",
                        employeeId: "emp-1",
                        financialYear: "2026-2027",
                        taxRegime: "old",
                        section80C: 50000,
                        section80D: 15000,
                        totalDeductionClaimed: 65000,
                        totalDeductionApproved: 50000,
                        status: "submitted",
                        employee: { id: "emp-1", employeeCode: "TSV007", firstName: "Sarah", lastName: "Connor" },
                        proofs: [],
                    },
                ];
            }),
            findFirst: vitest_1.vi.fn(async () => state.taxDeclarationForMe),
            create: vitest_1.vi.fn(async ({ data }) => {
                const rec = { id: "decl-new", ...data, employee: { id: data.employeeId, firstName: "Test", lastName: "User" }, proofs: [] };
                state.createdTaxDeclarations.push(rec);
                return rec;
            }),
        },
        payrollVariableInput: {
            findMany: vitest_1.vi.fn(async () => []),
            updateMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        shiftAllowanceRule: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        shiftRoster: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        leaveEncashmentRequest: {
            findMany: vitest_1.vi.fn(async () => []),
            updateMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        ewaPolicyConfig: {
            findUnique: vitest_1.vi.fn(async () => ({
                tenantId: "t1",
                maxDrawdownPctOfEarned: 50,
                flatConvenienceFeeInr: 49,
                minDaysWorkedRequired: 5,
                autoRecoverInPayroll: true,
            })),
        },
        ewaDrawdownRequest: {
            findMany: vitest_1.vi.fn(async () => []),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "ewa-new", ...data })),
            updateMany: vitest_1.vi.fn(async (args) => {
                state.updatedEwaQueries.push(args);
                return { count: 1 };
            }),
        },
        attendance: {
            count: vitest_1.vi.fn(async () => state.attendanceCount),
        },
    };
    return { mockDb: dbOps, mockState: state, mockAttendanceMap: attendanceMap };
});
vitest_1.vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../context/tenant-context", () => ({
    getTenantDb: () => mockDb,
    runWithTenantContext: (_ctx, fn) => fn(),
}));
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, _res, next) => {
        req.user = mockState.user;
        req.tenantId = mockState.user?.tenantId;
        next();
    },
    requireRole: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = req.user?.tenantId;
        next();
    },
}));
vitest_1.vi.mock("../middleware/entitlements", () => ({
    requireAddon: () => (_req, _res, next) => next(),
    requireCoreModule: () => (_req, _res, next) => next(),
    requireEntitlement: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: { log: vitest_1.vi.fn(async () => undefined) },
}));
vitest_1.vi.mock("../services/outbox.service", () => ({
    OutboxService: { createEvent: vitest_1.vi.fn(async () => undefined) },
}));
vitest_1.vi.mock("../services/ledger-posting.service", () => ({
    autoPostPayrollToLedger: vitest_1.vi.fn(async () => undefined),
}));
vitest_1.vi.mock("../services/leave-encashment-compoff.service", () => ({
    LeaveEncashmentCompOffService: { reconcileAndMarkPayrollPaid: vitest_1.vi.fn(async () => undefined) },
}));
vitest_1.vi.mock("../services/payroll-attendance.service", () => ({
    PayrollAttendanceService: class {
        async computeTenantAttendance() {
            return mockAttendanceMap;
        }
    },
}));
vitest_1.vi.mock("../socket", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
    getIO: vitest_1.vi.fn(() => null),
}));
const hr_payroll_routes_1 = require("../routes/hr-payroll.routes");
const me_payroll_routes_1 = require("../routes/me-payroll.routes");
const payroll_routes_1 = require("../routes/payroll.routes");
const paydesk_payroll_routes_1 = require("../routes/paydesk-payroll.routes");
const wave3_talent_ewa_ai_routes_1 = require("../routes/wave3-talent-ewa-ai.routes");
const payroll_orchestrator_service_1 = require("../services/payroll-orchestrator.service");
const paydesk_payroll_service_1 = require("../services/paydesk-payroll.service");
async function reqHttp(app, method, urlPath, body) {
    const server = http_1.default.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const payload = body !== undefined ? JSON.stringify(body) : undefined;
    try {
        return await new Promise((resolve, reject) => {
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
                res.on("data", (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
                res.on("end", () => {
                    const raw = Buffer.concat(chunks);
                    let parsed = null;
                    try {
                        parsed = JSON.parse(raw.toString("utf8"));
                    }
                    catch {
                        parsed = raw.toString("utf8");
                    }
                    resolve({ status: res.statusCode || 0, body: parsed, raw, headers: res.headers });
                });
            });
            req.on("error", reject);
            if (payload)
                req.write(payload);
            req.end();
        });
    }
    finally {
        await new Promise((resolve) => server.close(() => resolve()));
    }
}
function buildApp(mountPath, router) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use(mountPath, router);
    return app;
}
function extractPdfText(pdfBuffer) {
    const str = pdfBuffer.toString("latin1");
    const pieces = [];
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match;
    while ((match = streamRegex.exec(str)) !== null) {
        try {
            const inflated = zlib_1.default.inflateSync(Buffer.from(match[1], "latin1")).toString("utf8");
            // Decode PDFKit hex-encoded TJ arrays: [<hex1> kern <hex2> 0] TJ
            const tjRegex = /\[([^\]]+)\]\s*TJ/g;
            let tjMatch;
            while ((tjMatch = tjRegex.exec(inflated)) !== null) {
                let line = "";
                const hexRegex = /<([0-9a-fA-F]+)>/g;
                let hexMatch;
                while ((hexMatch = hexRegex.exec(tjMatch[1])) !== null) {
                    line += Buffer.from(hexMatch[1], "hex").toString("utf8");
                }
                if (line)
                    pieces.push(line);
            }
            pieces.push(inflated);
        }
        catch {
            // non-deflated stream
        }
    }
    return pieces.join("\n");
}
(0, vitest_1.beforeEach)(() => {
    vitest_1.vi.clearAllMocks();
    mockState.user = { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] };
    mockState.createdPayslips = [];
    mockState.createdSnapshots = [];
    mockState.updatedRuns = [];
    mockState.createdInstallments = [];
    mockState.deletedLoanInstallmentQueries = [];
    mockState.updatedEwaQueries = [];
    mockState.createdTaxDeclarations = [];
    mockState.lastTaxFindManyWhere = null;
    mockState.lastPayslipsFindManyWhere = null;
    mockState.attendanceCount = 0;
    mockState.activeSalaryAssignment = null;
    mockState.runs = [];
    mockState.employeeLoans = [];
    mockState.existingInstallmentCount = 0;
    mockState.payslipsById = new Map();
    mockState.taxDeclarationForMe = null;
    mockAttendanceMap.clear();
    mockDb.employee.findMany.mockResolvedValue([]);
    mockDb.employeeSalaryAssignment.findMany.mockResolvedValue([]);
    mockDb.payrollVariableInput.findMany.mockResolvedValue([]);
    mockDb.shiftAllowanceRule.findMany.mockResolvedValue([]);
    mockDb.shiftRoster.findMany.mockResolvedValue([]);
    mockDb.leaveEncashmentRequest.findMany.mockResolvedValue([]);
    mockDb.ewaDrawdownRequest.findMany.mockResolvedValue([]);
    mockDb.expenseClaim.findMany.mockResolvedValue([]);
    mockDb.employeeLoan.findMany.mockResolvedValue([]);
});
// ===========================================================================
// 1. PAYROLL CALCULATION MATH, UNIFICATION & INPUT INGESTION (M-P0-12, M-P0-14)
// ===========================================================================
(0, vitest_1.describe)("Phase 0 Payroll Engine Math & Unification (M-P0-12 / M-P0-14)", () => {
    (0, vitest_1.it)("never double-counts Basic Salary when structured Basic component (including BASIC_9045 variants) is present", () => {
        const marcusAssignment = {
            ctcMonthly: 50000,
            items: [
                {
                    id: "i1",
                    componentId: "c1",
                    monthlyAmount: 25000,
                    component: { id: "c1", code: "BASIC_9045", name: "Basic Salary", type: "earning", calculationType: "percentage_of_ctc", defaultValue: 50, isActive: true },
                },
                {
                    id: "i2",
                    componentId: "c2",
                    monthlyAmount: 10000,
                    component: { id: "c2", code: "HRA", name: "House Rent Allowance", type: "earning", calculationType: "fixed", defaultValue: 10000, isActive: true },
                },
                {
                    id: "i3",
                    componentId: "c3",
                    monthlyAmount: 7500,
                    component: { id: "c3", code: "SPECIAL", name: "Special Allowance", type: "earning", calculationType: "fixed", defaultValue: 7500, isActive: true },
                },
            ],
        };
        const bd = (0, hr_payroll_routes_1.computeSalaryBreakdown)(marcusAssignment);
        (0, vitest_1.expect)(bd.basicSalary).toBe(25000);
        (0, vitest_1.expect)(bd.additionalEarnings).toBe(17500);
        (0, vitest_1.expect)(bd.grossSalary).toBe(42500); // NEVER 50000 + 25000 + 17500 = 92500!
        // Orchestrator normalizer also maps BASIC_9045 -> canonical BASIC and deduplicates
        const normalized = (0, payroll_orchestrator_service_1.normalizeAssignmentComponentsForEngine)(marcusAssignment, 50000);
        (0, vitest_1.expect)(normalized.filter((c) => c.code === "BASIC")).toHaveLength(1);
        (0, vitest_1.expect)(normalized[0].value).toBe(50);
    });
    (0, vitest_1.it)("pays active employees with empty assignment.items (Devon ₹85k, Sarah HR ₹26k) and base Employee.salary (never ₹0)", async () => {
        mockState.runs = [
            { id: "run-1", tenantId: "t1", periodMonth: 1, periodYear: 2027, status: "draft", approvalStatus: "draft", isPublished: false },
        ];
        mockDb.employeeSalaryAssignment.findMany.mockResolvedValue([
            {
                id: "asg-devon",
                employeeId: "emp-devon",
                ctcMonthly: 85000,
                ctcAnnual: 1020000,
                items: [],
                structure: null,
                employee: { id: "emp-devon", firstName: "Devon", lastName: "Lane", employeeCode: "EMP01", state: "MH", pfEligible: true, esiEligible: false, ptEligible: true, tdsEligible: false },
            },
            {
                id: "asg-sarah",
                employeeId: "emp-sarah",
                ctcMonthly: 26000,
                ctcAnnual: 312000,
                items: [],
                structure: null,
                employee: { id: "emp-sarah", firstName: "Sarah", lastName: "HR", employeeCode: "EMP02", state: "MH", pfEligible: true, esiEligible: false, ptEligible: true, tdsEligible: false },
            },
        ]);
        mockDb.employee.findMany.mockResolvedValue([
            { id: "emp-base", firstName: "Base", lastName: "Emp", employeeCode: "EMP03", salary: 32000, state: "MH", pfEligible: true, esiEligible: false, ptEligible: true, tdsEligible: false },
        ]);
        const app = buildApp("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
        const calcRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-1/calculate", {});
        (0, vitest_1.expect)(calcRes.status).toBe(200);
        (0, vitest_1.expect)(calcRes.body.employeeCount).toBe(3);
        const devonSlip = mockState.createdPayslips.find((p) => p.employeeId === "emp-devon");
        const sarahSlip = mockState.createdPayslips.find((p) => p.employeeId === "emp-sarah");
        const baseSlip = mockState.createdPayslips.find((p) => p.employeeId === "emp-base");
        (0, vitest_1.expect)(Number(devonSlip.grossSalary)).toBe(85000);
        (0, vitest_1.expect)(Number(sarahSlip.grossSalary)).toBe(26000);
        (0, vitest_1.expect)(Number(baseSlip.grossSalary)).toBe(32000);
    });
    (0, vitest_1.it)("produces identical unified overtime math across generate-payslips, calculate, and orchestrator", async () => {
        // 2x hourly Basic (26 days * 8 hrs): (52000 / 26 / 8) * 2 * 4 = 2000
        (0, vitest_1.expect)((0, payroll_orchestrator_service_1.computeUnifiedOvertimeAmount)(52000, 4)).toBe(2000);
        mockState.runs = [
            { id: "run-ot", tenantId: "t1", periodMonth: 1, periodYear: 2027, status: "draft", approvalStatus: "draft", isPublished: false },
        ];
        mockAttendanceMap.set("emp-ot", { totalMonthDays: 31, finalLopDays: 0, overtimeHours: 4 });
        mockDb.employeeSalaryAssignment.findMany.mockResolvedValue([
            {
                id: "asg-ot",
                employeeId: "emp-ot",
                ctcMonthly: 52000,
                ctcAnnual: 624000,
                items: [],
                structure: null,
                employee: { id: "emp-ot", firstName: "OT", lastName: "Worker", employeeCode: "OT1", state: "DL", pfEligible: true, esiEligible: false, ptEligible: false, tdsEligible: false },
            },
        ]);
        const app = buildApp("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
        const genRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-ot/generate-payslips", {});
        (0, vitest_1.expect)(genRes.status).toBe(200);
        const genGross = Number(mockState.createdPayslips[0].grossSalary);
        (0, vitest_1.expect)(genGross).toBe(54000); // 52000 + 2000 OT
        mockState.createdPayslips = [];
        const calcRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-ot/calculate", {});
        (0, vitest_1.expect)(calcRes.status).toBe(200);
        const calcGross = Number(mockState.createdPayslips[0].grossSalary);
        (0, vitest_1.expect)(calcGross).toBe(genGross);
    });
    (0, vitest_1.it)("ingests Variable Inputs, Shift Allowances, Leave Encashment, and deducts EWA post-tax without corrupting PF/ESI", async () => {
        mockState.runs = [
            { id: "run-inputs", tenantId: "t1", periodMonth: 12, periodYear: 2026, status: "draft", approvalStatus: "draft", isPublished: false },
        ];
        mockDb.employeeSalaryAssignment.findMany.mockResolvedValue([
            {
                id: "asg-1",
                employeeId: "emp-1",
                ctcMonthly: 20000,
                ctcAnnual: 240000,
                items: [],
                structure: null,
                employee: { id: "emp-1", firstName: "Riya", lastName: "Patel", employeeCode: "E01", departmentId: "d1", state: "DL", pfEligible: true, esiEligible: true, ptEligible: false, tdsEligible: false },
            },
        ]);
        mockDb.payrollVariableInput.findMany.mockResolvedValue([
            { id: "vi-1", employeeId: "emp-1", inputType: "bonus", label: "Spot Bonus", amount: 500, status: "approved" },
            { id: "vi-2", employeeId: "emp-1", inputType: "deduction", label: "Canteen Recovery", amount: 250, status: "validated" },
        ]);
        mockDb.shiftAllowanceRule.findMany.mockResolvedValue([
            { id: "sr-1", name: "Night Shift Premium", shiftWindow: "night", ratePerShift: 200, monthlyCap: 1000, minDaysWorked: 1, includeInPf: false, isActive: true },
        ]);
        mockDb.shiftRoster.findMany.mockResolvedValue([
            { id: "r1", employeeId: "emp-1", shift: { startTime: "22:00", endTime: "06:00" } },
            { id: "r2", employeeId: "emp-1", shift: { startTime: "22:00", endTime: "06:00" } },
        ]);
        mockDb.leaveEncashmentRequest.findMany.mockResolvedValue([
            { id: "le-1", employeeId: "emp-1", netPayableAmount: 100, days: 1, leaveType: { name: "Earned Leave" }, payrollComponent: { code: "LEAVE_ENCASH", name: "Leave Encashment" } },
        ]);
        const app = buildApp("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
        // Baseline run WITHOUT EWA drawdown
        mockDb.ewaDrawdownRequest.findMany.mockResolvedValue([]);
        await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-inputs/generate-payslips", {});
        const baseline = mockState.createdPayslips[0];
        // Gross = 20000 (Basic) + 500 (Bonus) + 400 (2 night shifts * 200) + 100 (Leave Encashment) = 21000
        (0, vitest_1.expect)(Number(baseline.grossSalary)).toBe(21000);
        const baselinePf = baseline.breakdown.employerStatutory.epfEmployee;
        const baselineEsi = baseline.breakdown.employerStatutory.esicEmployee;
        const baselineNet = Number(baseline.netSalary);
        (0, vitest_1.expect)(baselinePf).toBe(1800); // 12% capped at 15000
        (0, vitest_1.expect)(baselineEsi).toBe(158); // ceil(21000 * 0.0075)
        // Re-run WITH disbursed ₹1,500 EWA drawdown
        mockState.createdPayslips = [];
        mockDb.ewaDrawdownRequest.findMany.mockResolvedValue([
            { id: "ewa-1", employeeId: "emp-1", requestedAmountInr: 1500, status: "disbursed", recoveredAt: null },
        ]);
        await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-inputs/generate-payslips", {});
        const withEwa = mockState.createdPayslips[0];
        (0, vitest_1.expect)(Number(withEwa.grossSalary)).toBe(21000);
        // Statutory PF & ESI must remain 100% unchanged!
        (0, vitest_1.expect)(withEwa.breakdown.employerStatutory.epfEmployee).toBe(baselinePf);
        (0, vitest_1.expect)(withEwa.breakdown.employerStatutory.esicEmployee).toBe(baselineEsi);
        // EWA appears cleanly as post-tax recovery deduction & reduces net by exact ₹1,500
        (0, vitest_1.expect)(withEwa.breakdown.deductions.some((d) => d.code === "EWA_RECOVERY" && d.amount === 1500)).toBe(true);
        (0, vitest_1.expect)(Number(withEwa.netSalary)).toBe(baselineNet - 1500);
    });
    (0, vitest_1.it)("enforces duplicate regular-run protection returning 409 Conflict", async () => {
        mockState.runs = [
            { id: "run-existing", tenantId: "t1", periodMonth: 12, periodYear: 2026, runType: "regular", status: "draft", varianceSummary: { meta: { isCancelled: false } } },
        ];
        const app = buildApp("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
        const dupRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs", {
            periodMonth: 12,
            periodYear: 2026,
            runType: "regular",
        });
        (0, vitest_1.expect)(dupRes.status).toBe(409);
        (0, vitest_1.expect)(dupRes.body.code).toBe("DUPLICATE_PAYROLL_RUN");
        (0, vitest_1.expect)(dupRes.body.existingRunId).toBe("run-existing");
        // Off-cycle run for same month is allowed
        const offCycleRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs", {
            periodMonth: 12,
            periodYear: 2026,
            runType: "off_cycle",
        });
        (0, vitest_1.expect)(offCycleRes.status).toBe(201);
    });
    (0, vitest_1.it)("PayrollOrchestratorService skips unpaid employees instead of fabricating ₹23,200", async () => {
        mockState.runs = [
            { id: "run-orch", tenantId: "t1", periodMonth: 12, periodYear: 2026, status: "draft", approvalStatus: "DRAFT", isPublished: false },
        ];
        mockDb.employee.findMany.mockResolvedValue([
            {
                id: "emp-zero",
                employeeCode: "Z01",
                firstName: "No",
                lastName: "Salary",
                status: "active",
                salary: null,
                pfEligible: true,
                esiEligible: true,
                salaryAssignments: [],
            },
            {
                id: "emp-devon",
                employeeCode: "D01",
                firstName: "Devon",
                lastName: "Lane",
                status: "active",
                salary: null,
                pfEligible: true,
                esiEligible: false,
                salaryAssignments: [{ id: "a1", ctcMonthly: 85000, ctcAnnual: 1020000, isCurrent: true, items: [], structure: null }],
            },
        ]);
        const res = await payroll_orchestrator_service_1.PayrollOrchestratorService.calculatePayroll("t1", "run-orch", "u-hr");
        (0, vitest_1.expect)(res.headcount).toBe(1);
        (0, vitest_1.expect)(res.totalGross).toBe(85000);
        (0, vitest_1.expect)(mockState.createdPayslips).toHaveLength(1);
        (0, vitest_1.expect)(mockState.createdPayslips[0].status).toBe("draft");
        (0, vitest_1.expect)(mockState.createdPayslips[0].isPublished).toBe(false);
    });
});
// ===========================================================================
// 2. DRAFT / UNPUBLISHED STATE MACHINE (M-P0-13)
// ===========================================================================
(0, vitest_1.describe)("Phase 0 Payroll Draft/Unpublished State Machine (M-P0-13)", () => {
    (0, vitest_1.it)("saves payslips as draft/unpublished on generate-payslips and only publishes after explicit approval", async () => {
        mockState.runs = [
            { id: "run-sm", tenantId: "t1", periodMonth: 1, periodYear: 2027, status: "draft", approvalStatus: "draft", isPublished: false },
        ];
        mockDb.employeeSalaryAssignment.findMany.mockResolvedValue([
            {
                id: "asg-sm",
                employeeId: "emp-sm",
                ctcMonthly: 50000,
                ctcAnnual: 600000,
                items: [],
                structure: null,
                employee: { id: "emp-sm", firstName: "Jane", lastName: "Doe", employeeCode: "J01", state: "DL", pfEligible: true, esiEligible: false, ptEligible: false, tdsEligible: false },
            },
        ]);
        mockDb.ewaDrawdownRequest.findMany.mockResolvedValue([
            { id: "ewa-sm-1", employeeId: "emp-sm", requestedAmountInr: 1000, status: "disbursed", recoveredAt: null },
        ]);
        const app = buildApp("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
        // Step 1: generate-payslips -> strictly draft & unpublished!
        const genRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-sm/generate-payslips", {});
        (0, vitest_1.expect)(genRes.status).toBe(200);
        (0, vitest_1.expect)(mockState.createdPayslips[0].status).toBe("draft");
        (0, vitest_1.expect)(mockState.createdPayslips[0].isPublished).toBe(false);
        (0, vitest_1.expect)(mockState.runs[0].status).toBe("draft");
        (0, vitest_1.expect)(mockState.runs[0].approvalStatus).toBe("calculated");
        (0, vitest_1.expect)(mockState.runs[0].isPublished).toBe(false);
        // Step 2: publish BEFORE approval MUST fail 400!
        const prematurePub = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-sm/publish", {});
        (0, vitest_1.expect)(prematurePub.status).toBe(400);
        // Step 3: explicit approval -> approvalStatus: "approved"
        const approveRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-sm/approve", {});
        (0, vitest_1.expect)(approveRes.status).toBe(200);
        (0, vitest_1.expect)(mockState.runs[0].approvalStatus).toBe("approved");
        // Step 4: explicit publish AFTER approval -> publishes payslips & recovers EWA!
        mockState.payslipsById.set(mockState.createdPayslips[0].id, mockState.createdPayslips[0]);
        const pubRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-sm/publish", {});
        (0, vitest_1.expect)(pubRes.status).toBe(200);
        (0, vitest_1.expect)(mockState.createdPayslips[0].status).toBe("published");
        (0, vitest_1.expect)(mockState.createdPayslips[0].isPublished).toBe(true);
        (0, vitest_1.expect)(mockState.runs[0].isPublished).toBe(true);
        (0, vitest_1.expect)(mockState.runs[0].status).toBe("completed");
        (0, vitest_1.expect)(mockState.runs[0].approvalStatus).toBe("finalized");
        (0, vitest_1.expect)(mockState.updatedEwaQueries.length).toBeGreaterThan(0);
    });
});
// ===========================================================================
// 3. EWA FAIL-CLOSED (M-P0-14)
// ===========================================================================
(0, vitest_1.describe)("Phase 0 EWA Fail-Closed (M-P0-14)", () => {
    (0, vitest_1.it)("fails closed on GET /my-ewa and rejects POST /drawdown with 400 when no active salary exists", async () => {
        mockState.user = { userId: "u-emp-unpaid", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };
        mockState.activeSalaryAssignment = null;
        mockState.attendanceCount = 15;
        const app = buildApp("/api/me/ewa", wave3_talent_ewa_ai_routes_1.meEwaRouter);
        const getRes = await reqHttp(app, "GET", "/api/me/ewa/my-ewa");
        (0, vitest_1.expect)(getRes.status).toBe(200);
        (0, vitest_1.expect)(getRes.body.eligibility.eligible).toBe(false);
        (0, vitest_1.expect)(getRes.body.eligibility.maxEligibleInr).toBe(0);
        (0, vitest_1.expect)(getRes.body.eligibility.reason).toBe("No active salary structure assigned");
        const postRes = await reqHttp(app, "POST", "/api/me/ewa/drawdown", { requestedAmountInr: 1500 });
        (0, vitest_1.expect)(postRes.status).toBe(400);
        (0, vitest_1.expect)(postRes.body.error).toContain("No active salary structure assigned");
    });
    (0, vitest_1.it)("uses real attendance count (never fabricates elapsed calendar days) and active EmployeeSalaryAssignment", async () => {
        mockState.user = { userId: "u-emp-paid", tenantId: "t1", email: "devon@acme.com", roles: ["employee"] };
        mockState.activeSalaryAssignment = { id: "asg-1", ctcMonthly: 60000 };
        mockState.attendanceCount = 0;
        const app = buildApp("/api/me/ewa", wave3_talent_ewa_ai_routes_1.meEwaRouter);
        // 0 worked days -> must NOT fabricate elapsed days!
        const zeroDaysRes = await reqHttp(app, "GET", "/api/me/ewa/my-ewa");
        (0, vitest_1.expect)(zeroDaysRes.status).toBe(200);
        (0, vitest_1.expect)(zeroDaysRes.body.eligibility.daysWorkedSoFar).toBe(0);
        (0, vitest_1.expect)(zeroDaysRes.body.eligibility.eligible).toBe(false);
        (0, vitest_1.expect)(zeroDaysRes.body.eligibility.maxEligibleInr).toBe(0);
        // 15 worked days on ₹60,000 -> accrued ₹30,000, max 50% = ₹15,000
        mockState.attendanceCount = 15;
        const validRes = await reqHttp(app, "GET", "/api/me/ewa/my-ewa");
        (0, vitest_1.expect)(validRes.status).toBe(200);
        (0, vitest_1.expect)(validRes.body.eligibility.daysWorkedSoFar).toBe(15);
        (0, vitest_1.expect)(validRes.body.eligibility.earnedWageAccruedInr).toBe(30000);
        (0, vitest_1.expect)(validRes.body.eligibility.maxEligibleInr).toBe(15000);
        (0, vitest_1.expect)(validRes.body.eligibility.eligible).toBe(true);
    });
});
// ===========================================================================
// 4. UNPUBLISHED PAYSLIP LOCKS (M-P0-08)
// ===========================================================================
(0, vitest_1.describe)("Phase 0 Unpublished Payslip PDF/Excel & Detail Locks (M-P0-08)", () => {
    (0, vitest_1.beforeEach)(() => {
        mockState.payslipsById.set("ps-draft", {
            id: "ps-draft",
            tenantId: "t1",
            employeeId: "emp-unpaid",
            periodMonth: 10,
            periodYear: 2026,
            grossSalary: 50000,
            deductions: 1800,
            netSalary: 48200,
            status: "draft",
            isPublished: false,
            breakdown: { basicSalary: 50000, earnings: [], deductions: [] },
            employee: { id: "emp-unpaid", userId: "u-emp-unpaid", employeeCode: "TSV007", firstName: "Sarah", lastName: "Connor" },
        });
        mockState.payslipsById.set("ps-published", {
            id: "ps-published",
            tenantId: "t1",
            employeeId: "emp-unpaid",
            periodMonth: 9,
            periodYear: 2026,
            grossSalary: 50000,
            deductions: 1800,
            netSalary: 48200,
            status: "published",
            isPublished: true,
            breakdown: { basicSalary: 50000, earnings: [], deductions: [] },
            employee: { id: "emp-unpaid", userId: "u-emp-unpaid", employeeCode: "TSV007", firstName: "Sarah", lastName: "Connor" },
        });
    });
    (0, vitest_1.it)("blocks non-HR employee from downloading unpublished PDF/Excel on /me/payroll/payslips/:id", async () => {
        mockState.user = { userId: "u-emp-unpaid", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };
        const app = buildApp("/api/v1/me/payroll", me_payroll_routes_1.mePayrollRouter);
        const draftPdf = await reqHttp(app, "GET", "/api/v1/me/payroll/payslips/ps-draft/download/pdf");
        (0, vitest_1.expect)(draftPdf.status).toBe(404);
        const draftExcel = await reqHttp(app, "GET", "/api/v1/me/payroll/payslips/ps-draft/download/excel");
        (0, vitest_1.expect)(draftExcel.status).toBe(404);
        const pubPdf = await reqHttp(app, "GET", "/api/v1/me/payroll/payslips/ps-published/download/pdf");
        (0, vitest_1.expect)(pubPdf.status).toBe(200);
        (0, vitest_1.expect)(pubPdf.raw.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    });
    (0, vitest_1.it)("blocks non-HR employee from viewing unpublished payslip detail on /payroll/suite & /payroll/payslips", async () => {
        mockState.user = { userId: "u-emp-unpaid", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"], permissions: [] };
        const paydeskApp = buildApp("/api/payroll/suite", paydesk_payroll_routes_1.paydeskPayrollRouter);
        const draftDetail = await reqHttp(paydeskApp, "GET", "/api/payroll/suite/payslips/ps-draft/detail");
        (0, vitest_1.expect)(draftDetail.status).toBe(404);
        const pubDetail = await reqHttp(paydeskApp, "GET", "/api/payroll/suite/payslips/ps-published/detail");
        (0, vitest_1.expect)(pubDetail.status).toBe(200);
        const legacyApp = buildApp("/api/payroll", payroll_routes_1.payrollRouter);
        const listRes = await reqHttp(legacyApp, "GET", "/api/payroll/payslips");
        (0, vitest_1.expect)(listRes.status).toBe(200);
        (0, vitest_1.expect)(mockState.lastPayslipsFindManyWhere?.isPublished).toBe(true);
        (0, vitest_1.expect)(listRes.body).toHaveLength(1);
        (0, vitest_1.expect)(listRes.body[0].id).toBe("ps-published");
        const singleDraftRes = await reqHttp(legacyApp, "GET", "/api/payroll/payslips/ps-draft");
        (0, vitest_1.expect)(singleDraftRes.status).toBe(404);
    });
});
// ===========================================================================
// 5. TAX NORMALIZATION, EXEMPTION INTEGRITY & STATUTORY PDF REGIME (M-P0-15)
// ===========================================================================
(0, vitest_1.describe)("Phase 0 Tax Declarations & Statutory Forms (M-P0-15)", () => {
    (0, vitest_1.it)("normalizes short FY 2026-27 and maps canonical totalDeductionClaimed / totalDeductionApproved", async () => {
        const app = buildApp("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
        const res = await reqHttp(app, "GET", "/api/v1/hr/payroll/tax/declarations?financialYear=2026-27");
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(mockState.lastTaxFindManyWhere.financialYear).toEqual({ in: ["2026-2027", "2026-27"] });
        (0, vitest_1.expect)(res.body.declarations[0].totalDeductionClaimed).toBe(65000);
        (0, vitest_1.expect)(res.body.declarations[0].totalDeclared).toBe(65000);
        (0, vitest_1.expect)(res.body.declarations[0].totalDeductionApproved).toBe(50000);
        (0, vitest_1.expect)(res.body.declarations[0].totalApproved).toBe(50000);
    });
    (0, vitest_1.it)("never writes otherExemptions into taxable otherIncome on POST /tax/declarations", async () => {
        const app = buildApp("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
        const res = await reqHttp(app, "POST", "/api/v1/hr/payroll/tax/declarations", {
            employeeId: "emp-1",
            financialYear: "2026-27",
            regime: "old",
            section80c: 50000,
            section80d: 15000,
            hraExemption: 20000,
            otherExemptions: 10000,
        });
        (0, vitest_1.expect)(res.status).toBe(201);
        const saved = mockState.createdTaxDeclarations[0];
        (0, vitest_1.expect)(saved.financialYear).toBe("2026-2027");
        (0, vitest_1.expect)(Number(saved.otherIncome)).toBe(0); // NEVER populated from otherExemptions!
        (0, vitest_1.expect)(Number(saved.totalDeductionClaimed)).toBe(95000);
    });
    (0, vitest_1.it)("prints saved OLD taxRegime accurately in FORM_12BB & FORM_16 statutory PDFs", async () => {
        mockState.user = { userId: "u-emp-unpaid", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };
        mockState.taxDeclarationForMe = {
            id: "decl-old",
            financialYear: "2026-2027",
            taxRegime: "old",
            section80C: 50000,
            section80D: 15000,
            houseRentPaid: 0,
            homeLoanInterest: 0,
        };
        const app = buildApp("/api/v1/me/payroll", me_payroll_routes_1.mePayrollRouter);
        const res = await reqHttp(app, "GET", "/api/v1/me/payroll/statutory-forms/FORM_12BB/download");
        (0, vitest_1.expect)(res.status).toBe(200);
        const pdfText = extractPdfText(res.raw);
        (0, vitest_1.expect)(pdfText).toContain("Declared Tax Regime: OLD (2026-2027)");
        (0, vitest_1.expect)(pdfText).not.toContain("Declared Tax Regime: NEW");
    });
});
// ===========================================================================
// 6. LOAN DELETE & EMI SCHEDULE GENERATION (M-P0-19)
// ===========================================================================
(0, vitest_1.describe)("Phase 0 Loan Delete & Auto EMI Installment Generation (M-P0-19)", () => {
    (0, vitest_1.it)("deletes loan via tx.loanInstallment without crashing on nonexistent loanRepaymentSchedule", async () => {
        mockState.employeeLoans = [
            { id: "loan-1", tenantId: "t1", employeeId: "emp-1", principal: 12000, tenureMonths: 4, monthlyEmi: 3000, deductionStartMonth: "2026-11", status: "pending" },
        ];
        const app = buildApp("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
        const res = await reqHttp(app, "DELETE", "/api/v1/hr/payroll/loans/loan-1");
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.success).toBe(true);
        (0, vitest_1.expect)(mockState.deletedLoanInstallmentQueries).toHaveLength(1);
        (0, vitest_1.expect)(mockState.deletedLoanInstallmentQueries[0]).toEqual({ where: { loanId: "loan-1", tenantId: "t1" } });
    });
    (0, vitest_1.it)("auto-generates monthly LoanInstallment schedule on HR activation when none exist yet", async () => {
        mockState.employeeLoans = [
            {
                id: "loan-2",
                tenantId: "t1",
                employeeId: "emp-1",
                principal: 12000,
                interestRate: 0,
                tenureMonths: 4,
                monthlyEmi: 3000,
                disbursedAmount: 0,
                outstandingBalance: 12000,
                deductionStartMonth: "2026-11",
                status: "pending",
            },
        ];
        mockState.existingInstallmentCount = 0;
        const app = buildApp("/api/v1/hr/payroll", hr_payroll_routes_1.hrPayrollRouter);
        const res = await reqHttp(app, "PATCH", "/api/v1/hr/payroll/loans/loan-2", { status: "active" });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(mockState.createdInstallments).toHaveLength(4);
        (0, vitest_1.expect)(mockState.createdInstallments.map((i) => `${i.periodYear}-${String(i.periodMonth).padStart(2, "0")}`)).toEqual([
            "2026-11",
            "2026-12",
            "2027-01",
            "2027-02",
        ]);
        // Subsequent PATCH when installments already exist must not duplicate them
        mockState.existingInstallmentCount = 4;
        await reqHttp(app, "PATCH", "/api/v1/hr/payroll/loans/loan-2", { status: "active" });
        (0, vitest_1.expect)(mockState.createdInstallments).toHaveLength(4);
    });
});
// ===========================================================================
// 7. PAYDESK 26 BROKEN HREFS REMEDIATION (M-P0-38)
// ===========================================================================
(0, vitest_1.describe)("Phase 0 Paydesk Href Prefixing & Route Verification (M-P0-38)", () => {
    (0, vitest_1.it)("prefixes every globalSearch and onboardingChecklist href with valid existing /hr/payroll/* routes", async () => {
        mockDb.employee.findMany.mockResolvedValue([
            { id: "e1", employeeCode: "E01", firstName: "Jane", lastName: "Doe", email: "j@acme.com", position: "Eng", status: "active", department: { name: "Eng" } },
        ]);
        mockState.runs = [
            { id: "r1", tenantId: "t1", periodMonth: 12, periodYear: 2026, runType: "regular", employeeCount: 5, totalNet: 100000, status: "draft", approvalStatus: "draft" },
        ];
        mockState.payslipsById.set("p1", {
            id: "p1",
            tenantId: "t1",
            employeeId: "e1",
            periodMonth: 12,
            periodYear: 2026,
            netSalary: 50000,
            status: "published",
            employee: { id: "e1", employeeCode: "E01", firstName: "Jane", lastName: "Doe" },
        });
        mockState.employeeLoans = [
            { id: "l1", tenantId: "t1", loanType: "personal", outstandingBalance: 5000, monthlyEmi: 1000, status: "active", employee: { id: "e1", firstName: "Jane", lastName: "Doe" } },
        ];
        mockDb.employeeLoan.findMany.mockResolvedValue(mockState.employeeLoans);
        mockDb.expenseClaim.findMany.mockResolvedValue([
            { id: "ex1", claimCode: "CLM-1", title: "Travel", merchant: "Uber", amount: 400, status: "pending", employee: { id: "e1", firstName: "Jane", lastName: "Doe" } },
        ]);
        const [searchRes, searchFnf, searchShift, searchTreasury, searchGl, searchSim, searchGuard, checklistRes] = await Promise.all([
            paydesk_payroll_service_1.PaydeskPayrollService.globalSearch("t1", "", "all"),
            paydesk_payroll_service_1.PaydeskPayrollService.globalSearch("t1", "fnf", "actions"),
            paydesk_payroll_service_1.PaydeskPayrollService.globalSearch("t1", "shift", "actions"),
            paydesk_payroll_service_1.PaydeskPayrollService.globalSearch("t1", "treasury", "actions"),
            paydesk_payroll_service_1.PaydeskPayrollService.globalSearch("t1", "ledger", "actions"),
            paydesk_payroll_service_1.PaydeskPayrollService.globalSearch("t1", "simulator", "actions"),
            paydesk_payroll_service_1.PaydeskPayrollService.globalSearch("t1", "guardrails", "actions"),
            paydesk_payroll_service_1.PaydeskPayrollService.getOnboardingChecklist("t1"),
        ]);
        const allHrefs = Array.from(new Set([
            ...searchRes.actions.map((x) => x.href),
            ...searchFnf.actions.map((x) => x.href),
            ...searchShift.actions.map((x) => x.href),
            ...searchTreasury.actions.map((x) => x.href),
            ...searchGl.actions.map((x) => x.href),
            ...searchSim.actions.map((x) => x.href),
            ...searchGuard.actions.map((x) => x.href),
            ...searchRes.employees.map((x) => x.href),
            ...searchRes.runs.map((x) => x.href),
            ...searchRes.payslips.map((x) => x.href),
            ...searchRes.loans.map((x) => x.href),
            ...searchRes.expenses.map((x) => x.href),
            ...searchRes.contractors.map((x) => x.href),
            ...checklistRes.steps.map((x) => x.href),
        ]));
        // Every single unique Paydesk action, entity & onboarding href is verified!
        (0, vitest_1.expect)(allHrefs.length).toBeGreaterThanOrEqual(20);
        const cmsPayrollRoot = path_1.default.resolve(__dirname, "../../../CMS/src/app/(workspace)");
        for (const href of allHrefs) {
            (0, vitest_1.expect)(href.startsWith("/hr/payroll/")).toBe(true);
            (0, vitest_1.expect)(href.startsWith("/payroll/")).toBe(false);
            const cleanPath = href.split("?")[0];
            const directPage = path_1.default.join(cmsPayrollRoot, cleanPath, "page.tsx");
            const dynamicRunPage = cleanPath.startsWith("/hr/payroll/runs/")
                ? path_1.default.join(cmsPayrollRoot, "hr/payroll/runs/[id]/page.tsx")
                : null;
            const exists = fs_1.default.existsSync(directPage) || Boolean(dynamicRunPage && fs_1.default.existsSync(dynamicRunPage));
            (0, vitest_1.expect)(exists, `Expected CMS page to exist for href: ${href}`).toBe(true);
        }
    });
});
