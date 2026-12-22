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
// ---------------------------------------------------------------------------
// Hoisted Mocks (Zero DB Mutations — Pure Unit/Integration Regression Suite)
// ---------------------------------------------------------------------------
const { mockDb, mockState } = vitest_1.vi.hoisted(() => {
    const state = {
        user: { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] },
        settingsStore: new Map(),
        runs: [],
        payslips: [],
        bankAccounts: [],
        glMappings: [],
        employees: [],
        salaryAssignments: [],
        salaryStructures: [],
        salaryComponents: [],
        taxDeclarations: [],
        taxProofs: [],
        expenseClaims: [],
        createdPayslips: [],
    };
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (fn) => fn(dbOps)),
        $executeRawUnsafe: vitest_1.vi.fn(async () => 1),
        tenant: {
            findUnique: vitest_1.vi.fn(async () => ({
                id: "t1",
                name: "TSV Global Solutions Pvt Ltd",
                currency: "INR",
                address: "Chennai, TN",
            })),
        },
        setting: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const key = `${where?.scopeId || "t1"}:${where?.key || ""}`;
                return state.settingsStore.get(key) || null;
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
                const scopeId = where?.scope_scopeId_key?.scopeId || create?.scopeId || "t1";
                const keyName = where?.scope_scopeId_key?.key || create?.key || "payroll_config";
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
                if (where?.id)
                    return state.runs.find((r) => r.id === where.id) || null;
                return state.runs.find((r) => !where?.tenantId || r.tenantId === where.tenantId) || null;
            }),
            findUnique: vitest_1.vi.fn(async ({ where }) => state.runs.find((r) => r.id === where?.id) || null),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return state.runs
                    .filter((r) => {
                    if (where?.tenantId && r.tenantId !== where.tenantId)
                        return false;
                    if (where?.id?.not && r.id === where.id.not)
                        return false;
                    if (where?.periodYear !== undefined && r.periodYear !== where.periodYear)
                        return false;
                    if (where?.OR) {
                        const matchesOr = where.OR.some((clause) => {
                            if (clause.isPublished === true)
                                return r.isPublished === true;
                            if (clause.status?.in)
                                return clause.status.in.includes(r.status);
                            if (clause.approvalStatus?.in)
                                return clause.approvalStatus.in.includes(r.approvalStatus);
                            return false;
                        });
                        if (!matchesOr)
                            return false;
                    }
                    return true;
                })
                    .map((r) => ({
                    ...r,
                    payslips: state.payslips.filter((p) => p.payrollRunId === r.id),
                }));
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
                    if (where?.payrollRunId && typeof where.payrollRunId === "string" && p.payrollRunId !== where.payrollRunId)
                        return false;
                    if (where?.payrollRunId?.not && p.payrollRunId === where.payrollRunId.not)
                        return false;
                    if (where?.isPublished === true && !p.isPublished)
                        return false;
                    if (where?.periodMonth !== undefined && p.periodMonth !== where.periodMonth)
                        return false;
                    if (where?.periodYear !== undefined && p.periodYear !== where.periodYear)
                        return false;
                    if (where?.OR) {
                        const match = where.OR.some((c) => {
                            if (c.periodMonth !== undefined && c.periodYear !== undefined) {
                                return p.periodMonth === c.periodMonth && p.periodYear === c.periodYear;
                            }
                            return false;
                        });
                        if (!match)
                            return false;
                    }
                    return true;
                });
            }),
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            create: vitest_1.vi.fn(async ({ data }) => {
                const slip = { id: `ps-new-${state.createdPayslips.length + 1}`, ...data };
                state.createdPayslips.push(slip);
                return slip;
            }),
        },
        payrollSnapshot: {
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "snap-1", ...data })),
        },
        companyBankAccount: {
            findMany: vitest_1.vi.fn(async () => state.bankAccounts),
        },
        payrollApprovalGuardrail: {
            findUnique: vitest_1.vi.fn(async () => ({
                tenantId: "t1",
                requireTwoApproversAbove: 1000000,
                require2faForRelease: true,
            })),
            create: vitest_1.vi.fn(async ({ data }) => data),
        },
        payrollGlMapping: {
            findMany: vitest_1.vi.fn(async () => state.glMappings),
            createMany: vitest_1.vi.fn(async ({ data }) => {
                state.glMappings.push(...data);
                return { count: data.length };
            }),
        },
        accountingPostingLog: {
            findUnique: vitest_1.vi.fn(async () => null),
        },
        costCenter: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        employeeCostAllocation: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        employee: {
            findMany: vitest_1.vi.fn(async () => state.employees),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (state.employees.find((e) => e.userId === where?.userId || e.id === where?.id) || {
                    id: "emp-me",
                    userId: "u-emp",
                    employeeCode: "TSV007",
                    firstName: "Sarah",
                    lastName: "Connor",
                    email: "sarah@acme.com",
                });
            }),
            count: vitest_1.vi.fn(async () => state.employees.length),
        },
        employeeSalaryAssignment: {
            findMany: vitest_1.vi.fn(async () => state.salaryAssignments),
            findFirst: vitest_1.vi.fn(async ({ where }) => state.salaryAssignments.find((a) => a.id === where?.id) || null),
            findUnique: vitest_1.vi.fn(async ({ where }) => state.salaryAssignments.find((a) => a.id === where?.id) || null),
            updateMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = {
                    id: `sal-${state.salaryAssignments.length + 1}`,
                    ...data,
                    items: [],
                    structure: state.salaryStructures.find((s) => s.id === data.structureId) || null,
                    employee: state.employees.find((e) => e.id === data.employeeId) || { id: data.employeeId, firstName: "Emp", lastName: "One" },
                };
                state.salaryAssignments.push(created);
                return created;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = state.salaryAssignments.findIndex((a) => a.id === where.id);
                if (idx >= 0) {
                    state.salaryAssignments[idx] = {
                        ...state.salaryAssignments[idx],
                        ...data,
                        structure: data.structureId !== undefined
                            ? state.salaryStructures.find((s) => s.id === data.structureId) || null
                            : state.salaryAssignments[idx].structure,
                    };
                    return state.salaryAssignments[idx];
                }
                return { id: where.id, ...data };
            }),
        },
        employeeSalaryItem: {
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            createMany: vitest_1.vi.fn(async ({ data }) => {
                const assign = state.salaryAssignments.find((a) => a.id === data[0]?.assignmentId);
                if (assign) {
                    assign.items = data.map((d) => ({
                        ...d,
                        component: state.salaryComponents.find((c) => c.id === d.componentId),
                    }));
                }
                return { count: data.length };
            }),
        },
        salaryStructure: {
            findFirst: vitest_1.vi.fn(async ({ where }) => state.salaryStructures.find((s) => s.id === where?.id) || null),
        },
        salaryComponent: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const ids = where?.id?.in;
                return ids ? state.salaryComponents.filter((c) => ids.includes(c.id)) : state.salaryComponents;
            }),
        },
        employeeLoan: { findMany: vitest_1.vi.fn(async () => []) },
        expenseClaim: {
            findMany: vitest_1.vi.fn(async () => state.expenseClaims),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `clm-${state.expenseClaims.length + 1}`, ...data, category: { name: "Payroll Reimbursement" } };
                state.expenseClaims.push(created);
                return created;
            }),
        },
        expenseCategory: {
            findFirst: vitest_1.vi.fn(async () => ({ id: "cat-1", code: "PAYROLL_REIMB", name: "Payroll Reimbursement" })),
        },
        payrollArrearEntry: { findMany: vitest_1.vi.fn(async () => []) },
        statutoryRule: { findMany: vitest_1.vi.fn(async () => []) },
        employeeTaxDeclaration: {
            findMany: vitest_1.vi.fn(async () => state.taxDeclarations),
            findFirst: vitest_1.vi.fn(async ({ where }) => state.taxDeclarations.find((d) => d.tenantId === where?.tenantId &&
                d.employeeId === where?.employeeId &&
                (!where?.financialYear || d.financialYear === where.financialYear)) || null),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `decl-${state.taxDeclarations.length + 1}`, ...data, proofs: [] };
                state.taxDeclarations.push(created);
                return created;
            }),
        },
        taxDeclarationProof: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `proof-${state.taxProofs.length + 1}`, ...data };
                state.taxProofs.push(created);
                return created;
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const found = state.taxProofs.find((p) => p.id === where?.id);
                if (!found)
                    return null;
                const decl = state.taxDeclarations.find((d) => d.id === found.declarationId);
                return { ...found, declaration: decl };
            }),
            delete: vitest_1.vi.fn(async ({ where }) => {
                const idx = state.taxProofs.findIndex((p) => p.id === where.id);
                if (idx >= 0)
                    state.taxProofs.splice(idx, 1);
                return { id: where.id };
            }),
        },
        payrollVariableInput: { findMany: vitest_1.vi.fn(async () => []) },
        shiftAllowanceRule: { findMany: vitest_1.vi.fn(async () => []) },
        leaveEncashmentRequest: { findMany: vitest_1.vi.fn(async () => []) },
        ewaPolicyConfig: { findUnique: vitest_1.vi.fn(async () => ({ autoRecoverInPayroll: true })) },
        ewaDrawdownRequest: { findMany: vitest_1.vi.fn(async () => []) },
        shiftRoster: { findMany: vitest_1.vi.fn(async () => []) },
    };
    return { mockDb: dbOps, mockState: state };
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
vitest_1.vi.mock("../middleware/hr-rbac.middleware", () => ({
    requireHrOrAdmin: () => (_req, _res, next) => next(),
    isHrOrAdminUser: () => true,
}));
vitest_1.vi.mock("../services/audit.service", () => ({ AuditService: { log: vitest_1.vi.fn(async () => { }) } }));
vitest_1.vi.mock("../services/outbox.service", () => ({ OutboxService: { createEvent: vitest_1.vi.fn(async () => { }) } }));
vitest_1.vi.mock("../services/statutory-rule-registry.service", () => ({
    StatutoryRuleRegistryService: {
        listRules: vitest_1.vi.fn(async () => []),
    },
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
const paydesk_payroll_service_1 = require("../services/paydesk-payroll.service");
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
                    const buf = Buffer.concat(chunks);
                    let parsed = null;
                    try {
                        parsed = JSON.parse(buf.toString("utf8"));
                    }
                    catch {
                        parsed = null;
                    }
                    server.close(() => resolve({ status: res.statusCode || 0, headers: res.headers, body: buf, json: parsed }));
                });
            });
            req.on("error", (e) => server.close(() => reject(e)));
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
(0, vitest_1.beforeEach)(() => {
    mockState.user = { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] };
    mockState.settingsStore.clear();
    mockState.runs = [];
    mockState.payslips = [];
    mockState.bankAccounts = [];
    mockState.glMappings = [];
    mockState.employees = [];
    mockState.salaryAssignments = [];
    mockState.salaryStructures = [];
    mockState.salaryComponents = [];
    mockState.taxDeclarations = [];
    mockState.taxProofs = [];
    mockState.expenseClaims = [];
    mockState.createdPayslips = [];
});
(0, vitest_1.describe)("Phase 1 Payroll P1 Fixes (M-P1-02, M-P1-08, M-P1-09, M-P1-20)", () => {
    (0, vitest_1.it)("M-P1-02: persists and hydrates ALL 6 statutory & working-days fields on /settings without dropping fields", async () => {
        const app = makeApp();
        const saveRes = await httpReq(app, "POST", "/api/v1/hr/payroll/settings", {
            cutoffDay: 22,
            bankFormat: "ICICI_CIB",
            epfCeiling: 21000,
            epfPercentage: 12,
            esiCeiling: 25000,
            esiEmployeePct: 0.75,
            esiEmployerPct: 3.25,
            workingDays: 24,
        });
        (0, vitest_1.expect)(saveRes.status).toBe(200);
        (0, vitest_1.expect)(saveRes.json.settings).toMatchObject({
            cutoffDay: 22,
            bankFormat: "ICICI_CIB",
            epfCeiling: 21000,
            epfPercentage: 12,
            esiCeiling: 25000,
            esiEmployeePct: 0.75,
            esiEmployerPct: 3.25,
            workingDays: 24,
        });
        // Partial save must preserve previously saved statutory fields!
        const partialRes = await httpReq(app, "POST", "/api/v1/hr/payroll/settings", {
            bankFormat: "SBI_CMP",
        });
        (0, vitest_1.expect)(partialRes.status).toBe(200);
        (0, vitest_1.expect)(partialRes.json.settings.epfCeiling).toBe(21000);
        (0, vitest_1.expect)(partialRes.json.settings.esiCeiling).toBe(25000);
        (0, vitest_1.expect)(partialRes.json.settings.workingDays).toBe(24);
        (0, vitest_1.expect)(partialRes.json.settings.bankFormat).toBe("SBI_CMP");
        const getRes = await httpReq(app, "GET", "/api/v1/hr/payroll/settings");
        (0, vitest_1.expect)(getRes.status).toBe(200);
        (0, vitest_1.expect)(getRes.json.settings.epfCeiling).toBe(21000);
        (0, vitest_1.expect)(getRes.json.settings.esiEmployeePct).toBe(0.75);
        (0, vitest_1.expect)(getRes.json.settings.esiEmployerPct).toBe(3.25);
        (0, vitest_1.expect)(getRes.json.settings.workingDays).toBe(24);
    });
    (0, vitest_1.it)("M-P1-08(1): pre-approval-summary returns sufficient: false when balance is ₹0 against ₹198.1k payout", async () => {
        mockState.runs = [
            { id: "run-nov", tenantId: "t1", periodMonth: 11, periodYear: 2026, totalAmount: 203500, totalNet: 198100, employeeCount: 3, approvalStatus: "calculated" },
        ];
        mockState.payslips = [
            {
                id: "ps-1",
                tenantId: "t1",
                payrollRunId: "run-nov",
                employeeId: "e1",
                grossSalary: 203500,
                deductions: 5400,
                netSalary: 198100,
                status: "draft",
                breakdown: {
                    employerStatutory: { epfEmployee: 5400, epfEmployer: 5400, edliCharges: 225, pfAdminCharges: 225, esicEmployee: 0, esicEmployer: 0, professionalTax: 0, incomeTax: 0 },
                },
                employee: { id: "e1", employeeCode: "E01", firstName: "Devon", lastName: "Lane", bankAccount: "12345678", bankIfsc: "HDFC0001234" },
            },
        ];
        mockState.bankAccounts = []; // ₹0 balance, 0 accounts!
        const unfunded = await paydesk_payroll_service_1.PaydeskPayrollService.getPreApprovalSummary("t1", "run-nov");
        (0, vitest_1.expect)(unfunded.funding.availableBalance).toBe(0);
        (0, vitest_1.expect)(unfunded.funding.requiredNet).toBe(198100);
        (0, vitest_1.expect)(unfunded.funding.requiredStatutory).toBe(11250);
        (0, vitest_1.expect)(unfunded.funding.sufficient).toBe(false);
        (0, vitest_1.expect)(unfunded.funding.shortfall).toBe(209350);
        // Once adequately funded, sufficient flips strictly to true
        mockState.bankAccounts = [{ id: "acct-1", purpose: "payroll", isPrimary: true, status: "connected", balance: 300000 }];
        const funded = await paydesk_payroll_service_1.PaydeskPayrollService.getPreApprovalSummary("t1", "run-nov");
        (0, vitest_1.expect)(funded.funding.sufficient).toBe(true);
        (0, vitest_1.expect)(funded.funding.shortfall).toBe(0);
    });
    (0, vitest_1.it)("M-P1-08(2): MoM Variance Bridge strictly compares against last published/completed run and ignores empty ₹0 draft", async () => {
        mockState.runs = [
            { id: "run-nov", tenantId: "t1", periodMonth: 11, periodYear: 2026, totalNet: 198100, employeeCount: 3, status: "draft", isPublished: false, createdAt: new Date("2026-11-25") },
            // Newer empty ₹0 draft for Oct 2026 — MUST be ignored!
            { id: "run-oct-empty-draft", tenantId: "t1", periodMonth: 10, periodYear: 2026, totalNet: 0, employeeCount: 0, status: "draft", approvalStatus: "approved", isPublished: false, createdAt: new Date("2026-11-05") },
            // Real closed Oct 2026 run — MUST be selected!
            { id: "run-oct-closed", tenantId: "t1", periodMonth: 10, periodYear: 2026, totalNet: 274040, employeeCount: 4, status: "completed", approvalStatus: "closed", isPublished: true, createdAt: new Date("2026-10-28") },
        ];
        mockState.payslips = [
            { id: "p-nov-1", tenantId: "t1", payrollRunId: "run-nov", employeeId: "e1", grossSalary: 203500, deductions: 5400, netSalary: 198100, breakdown: {}, employee: { id: "e1", firstName: "Devon", lastName: "Lane", employeeCode: "E01" } },
            { id: "p-oct-1", tenantId: "t1", payrollRunId: "run-oct-closed", employeeId: "e1", grossSalary: 280000, deductions: 5960, netSalary: 274040, breakdown: {}, employee: { id: "e1", firstName: "Devon", lastName: "Lane", employeeCode: "E01" } },
        ];
        const bridge = await paydesk_payroll_service_1.PaydeskPayrollService.getRunBridge("t1", "run-nov");
        (0, vitest_1.expect)(bridge.previousRun?.id).toBe("run-oct-closed");
        (0, vitest_1.expect)(bridge.previousRun?.totalNet).toBe(274040);
        // Ensure DB query ONLY sends valid Prisma PayrollStatus enum values (never invalid "closed"/"COMPLETED")
        const validEnumSet = new Set(["draft", "processing", "completed", "paid"]);
        const findManyCalls = mockDb.payrollRun.findMany.mock.calls;
        const lastWhere = findManyCalls[findManyCalls.length - 1]?.[0]?.where;
        const statusInClause = lastWhere?.OR?.find((c) => c.status?.in)?.status?.in || [];
        (0, vitest_1.expect)(statusInClause.length).toBeGreaterThan(0);
        for (const st of statusInClause) {
            (0, vitest_1.expect)(validEnumSet.has(st), `Invalid PayrollStatus enum value sent to Prisma: ${st}`).toBe(true);
        }
    });
    (0, vitest_1.it)("M-P1-08(3): GL preview & cost allocation include Employer Statutory (5030) and remain strictly balanced", async () => {
        mockState.runs = [
            { id: "run-gl", tenantId: "t1", periodMonth: 11, periodYear: 2026, totalAmount: 203500, totalDeductions: 5400, totalNet: 198100, employeeCount: 1 },
        ];
        mockState.payslips = [
            {
                id: "ps-gl-1",
                tenantId: "t1",
                payrollRunId: "run-gl",
                employeeId: "e1",
                grossSalary: 203500,
                deductions: 5400,
                netSalary: 198100,
                breakdown: {
                    deductions: [{ code: "PF", name: "Provident Fund", amount: 5400 }],
                    employerStatutory: {
                        epfEmployee: 5400,
                        epfEmployer: 5400,
                        edliCharges: 225,
                        pfAdminCharges: 225,
                        esicEmployee: 0,
                        esicEmployer: 0,
                        professionalTax: 0,
                        incomeTax: 0,
                    },
                },
                employee: { id: "e1", department: { id: "d1", name: "Engineering" } },
            },
        ];
        const gl = await paydesk_payroll_service_1.PaydeskPayrollService.previewRunGl("t1", "run-gl");
        const line5030 = gl.lines.find((l) => l.glAccountCode === "5030" || l.componentKey === "EMPLOYER_STATUTORY");
        (0, vitest_1.expect)(line5030).toBeTruthy();
        (0, vitest_1.expect)(line5030.debit).toBe(5850);
        (0, vitest_1.expect)(gl.balanced).toBe(true);
        (0, vitest_1.expect)(gl.totalDebit).toBe(gl.totalCredit);
        (0, vitest_1.expect)(gl.totalDebit).toBe(209350);
        const alloc = await paydesk_payroll_service_1.PaydeskPayrollService.getRunCostAllocation("t1", "run-gl");
        (0, vitest_1.expect)(alloc.allocations[0].employerStatutory).toBe(5850);
        (0, vitest_1.expect)(alloc.totalAllocatedCost).toBe(209350);
    });
    (0, vitest_1.it)("M-P1-08(4): computes realistic monthly YTD TDS under declared Old Regime & catches up shortfall", async () => {
        const app = makeApp();
        mockState.runs = [
            { id: "run-dec", tenantId: "t1", periodMonth: 12, periodYear: 2026, status: "draft", approvalStatus: "draft", isPublished: false },
        ];
        mockState.salaryAssignments = [
            {
                id: "sa-1",
                employeeId: "emp-tds",
                isCurrent: true,
                ctcMonthly: 100000,
                ctcAnnual: 1200000,
                items: [],
                structure: null,
                employee: {
                    id: "emp-tds",
                    firstName: "Asha",
                    lastName: "Menon",
                    employeeCode: "E99",
                    state: "KA",
                    taxRegime: "new", // Employee master defaulted to new, but declared OLD!
                    pfEligible: true,
                    esiEligible: false,
                    ptEligible: true,
                    tdsEligible: true,
                },
            },
        ];
        // Employee explicitly declared OLD regime (annual ₹12L -> taxable ₹10L -> significant tax liability!)
        mockState.taxDeclarations = [
            {
                id: "td-1",
                tenantId: "t1",
                employeeId: "emp-tds",
                financialYear: "2026-2027",
                taxRegime: "old",
                section80C: 150000,
                section80D: 0,
                section80G: 0,
                homeLoanInterest: 0,
                houseRentPaid: 0,
                otherIncome: 0,
            },
        ];
        // 8 prior published FY months with ₹0 TDS deducted previously -> must redistribute & withhold realistic TDS!
        mockState.payslips = Array.from({ length: 8 }, (_, idx) => ({
            id: `prior-${idx}`,
            tenantId: "t1",
            payrollRunId: `run-m-${idx + 4}`,
            employeeId: "emp-tds",
            periodMonth: idx + 4,
            periodYear: 2026,
            isPublished: true,
            grossSalary: 100000,
            breakdown: { employerStatutory: { incomeTax: 0 } },
        }));
        const res = await httpReq(app, "POST", "/api/v1/hr/payroll/runs/run-dec/generate-payslips", {});
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(mockState.createdPayslips.length).toBe(1);
        const bd = mockState.createdPayslips[0].breakdown;
        (0, vitest_1.expect)(bd.employerStatutory.incomeTax).toBeGreaterThan(20000);
        (0, vitest_1.expect)(bd.tdsProjection?.taxRegime).toBe("old");
        (0, vitest_1.expect)(bd.tdsProjection?.remainingPeriods).toBe(4);
        (0, vitest_1.expect)(bd.employerContributions?.totalEmployerCost).toBeGreaterThan(0);
    });
    (0, vitest_1.it)("M-P1-08(5): GET /statutory-registers/:code/export?format=pdf returns genuine application/pdf (%PDF-)", async () => {
        const app = makeApp();
        mockState.employees = [
            {
                id: "e1",
                employeeCode: "TSV001",
                firstName: "Devon",
                lastName: "Lane",
                gender: "Male",
                position: "Principal Engineer",
                pfNumber: "TN/12345/001",
                esiNumber: "N/A",
                bankAccount: "1234567890",
                bankIfsc: "HDFC0001234",
            },
        ];
        mockState.payslips = [
            {
                id: "ps-reg-1",
                tenantId: "t1",
                employeeId: "e1",
                periodMonth: 12,
                periodYear: 2026,
                grossSalary: 85000,
                deductions: 1800,
                netSalary: 83200,
                breakdown: { basicSalary: 42500, attendance: { presentDays: 26, lopDays: 0 } },
            },
        ];
        const pdfRes = await httpReq(app, "GET", "/api/v1/hr/payroll/statutory-registers/FORM_W/export?month=12&year=2026&format=pdf");
        (0, vitest_1.expect)(pdfRes.status).toBe(200);
        (0, vitest_1.expect)(String(pdfRes.headers["content-type"])).toContain("application/pdf");
        (0, vitest_1.expect)(pdfRes.body.subarray(0, 5).toString("ascii")).toBe("%PDF-");
        const xlsxRes = await httpReq(app, "GET", "/api/v1/hr/payroll/statutory-registers/FORM_W/export?month=12&year=2026&format=xlsx");
        (0, vitest_1.expect)(xlsxRes.status).toBe(200);
        (0, vitest_1.expect)(String(xlsxRes.headers["content-type"])).toContain("spreadsheetml");
        (0, vitest_1.expect)(xlsxRes.body[0]).toBe(0x50); // 'P'
        (0, vitest_1.expect)(xlsxRes.body[1]).toBe(0x4b); // 'K'
    });
    (0, vitest_1.it)("M-P1-08(7): POST & PUT /employee-salaries persists Salary Structure Template (structureId) and auto-hydrates items", async () => {
        const app = makeApp();
        mockState.salaryComponents = [
            { id: "c-hra", code: "HRA", name: "HRA", type: "earning", calculationType: "percentage_of_basic", defaultValue: 40, isActive: true },
        ];
        mockState.salaryStructures = [
            { id: "st-std", name: "Standard Indian CTC", items: [{ componentId: "c-hra" }] },
        ];
        const createRes = await httpReq(app, "POST", "/api/v1/hr/payroll/employee-salaries", {
            employeeId: "e1",
            structureId: "st-std",
            basicSalary: 50000,
            status: "active",
        });
        (0, vitest_1.expect)(createRes.status).toBe(201);
        (0, vitest_1.expect)(createRes.json.assignment.structureId).toBe("st-std");
        (0, vitest_1.expect)(createRes.json.assignment.items.length).toBe(1);
        const updateRes = await httpReq(app, "PUT", `/api/v1/hr/payroll/employee-salaries/${createRes.json.assignment.id}`, {
            structureId: "st-std",
            basicSalary: 60000,
        });
        (0, vitest_1.expect)(updateRes.status).toBe(200);
        (0, vitest_1.expect)(updateRes.json.assignment.structureId).toBe("st-std");
    });
    (0, vitest_1.it)("M-P1-20 statutory slice: GET /statutory-summary excludes unpublished draft runs and summarizes PF/ESI/PT/TDS by period", async () => {
        const app = makeApp();
        mockState.runs = [
            { id: "r-draft", tenantId: "t1", periodMonth: 12, periodYear: 2026, status: "draft", isPublished: false, employeeCount: 10 },
            { id: "r-pub", tenantId: "t1", periodMonth: 11, periodYear: 2026, status: "completed", isPublished: true, employeeCount: 2 },
        ];
        mockState.payslips = [
            { id: "p-draft", tenantId: "t1", payrollRunId: "r-draft", employeeId: "e1", grossSalary: 999999, netSalary: 900000, isPublished: false, breakdown: { employerStatutory: { epfEmployee: 50000 } } },
            {
                id: "p-pub-1",
                tenantId: "t1",
                payrollRunId: "r-pub",
                employeeId: "e1",
                grossSalary: 100000,
                netSalary: 90000,
                isPublished: true,
                breakdown: {
                    employerStatutory: { epfEmployee: 1800, epfEmployer: 1800, edliCharges: 75, pfAdminCharges: 75, esicEmployee: 0, esicEmployer: 0, professionalTax: 200, incomeTax: 8000 },
                },
            },
        ];
        const res = await httpReq(app, "GET", "/api/v1/hr/payroll/statutory-summary");
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.json.publishedOnly).toBe(true);
        (0, vitest_1.expect)(res.json.periods.length).toBe(1);
        (0, vitest_1.expect)(res.json.periods[0].runId).toBe("r-pub");
        (0, vitest_1.expect)(res.json.periods[0].pfEmployee).toBe(1800);
        (0, vitest_1.expect)(res.json.periods[0].pfEmployer).toBe(1950);
        (0, vitest_1.expect)(res.json.periods[0].ptTotal).toBe(200);
        (0, vitest_1.expect)(res.json.periods[0].tdsTotal).toBe(8000);
        (0, vitest_1.expect)(res.json.totals.grossPay).toBe(100000);
    });
    (0, vitest_1.it)("M-P1-09 & M-P1-08(6): ESS POI upload (/me/payroll/tax-declaration/proofs) & receiptUrl on /me/payroll/reimbursements", async () => {
        const app = makeApp();
        mockState.user = { userId: "u-emp", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };
        const proofRes = await httpReq(app, "POST", "/api/v1/me/payroll/tax-declaration/proofs", {
            section: "80C",
            fileName: "lic-receipt.pdf",
            fileUrl: "/uploads/payroll/tax-proofs/lic-receipt.pdf",
            declaredAmount: 50000,
            financialYear: "2026-27",
        });
        (0, vitest_1.expect)(proofRes.status).toBe(201);
        (0, vitest_1.expect)(proofRes.json.proof.section).toBe("80C");
        (0, vitest_1.expect)(proofRes.json.proof.fileUrl).toBe("/uploads/payroll/tax-proofs/lic-receipt.pdf");
        const claimRes = await httpReq(app, "POST", "/api/v1/me/payroll/reimbursements", {
            title: "Client Travel Cab",
            merchant: "Uber",
            amount: 650,
            receiptUrl: "/uploads/payroll/receipts/uber-650.pdf",
        });
        (0, vitest_1.expect)(claimRes.status).toBe(201);
        (0, vitest_1.expect)(claimRes.json.claim.receiptUrl).toBe("/uploads/payroll/receipts/uber-650.pdf");
    });
    (0, vitest_1.it)("4-Hub Payroll Architecture: all 4 hub page.tsx files are <250 LOC and use next/dynamic(..., { ssr: false })", () => {
        const base = path_1.default.resolve(__dirname, "../../../CMS/src/app/(workspace)/hr/payroll");
        const hubs = [
            path_1.default.join(base, "page.tsx"),
            path_1.default.join(base, "people", "page.tsx"),
            path_1.default.join(base, "compliance", "page.tsx"),
            path_1.default.join(base, "settings", "page.tsx"),
        ];
        for (const file of hubs) {
            (0, vitest_1.expect)(fs_1.default.existsSync(file), `Missing hub file: ${file}`).toBe(true);
            const src = fs_1.default.readFileSync(file, "utf8");
            const lines = src.split(/\r?\n/).length;
            (0, vitest_1.expect)(lines, `${file} exceeds 250 LOC (${lines})`).toBeLessThan(250);
            (0, vitest_1.expect)(src).toContain('next/dynamic');
            (0, vitest_1.expect)(src).toContain('ssr: false');
        }
        // Verify setState-in-useMemo anti-pattern was removed from statutory settings tab
        const statTab = fs_1.default.readFileSync(path_1.default.join(base, "settings", "_tabs", "statutory-registry-tab.tsx"), "utf8");
        (0, vitest_1.expect)(statTab).not.toMatch(/useMemo\(\s*\(\)\s*=>\s*\{\s*if\s*\(settingsData\?\.settings/);
        (0, vitest_1.expect)(statTab).toContain("useEffect(");
    });
});
