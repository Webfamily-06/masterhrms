import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";
import fs from "fs";
import path from "path";

// ---------------------------------------------------------------------------
// Hoisted Mocks (Zero DB Mutations — Pure Unit/Integration Regression Suite)
// ---------------------------------------------------------------------------
const { mockDb, mockState } = vi.hoisted(() => {
  const state: {
    user: any;
    settingsStore: Map<string, any>;
    runs: any[];
    payslips: any[];
    bankAccounts: any[];
    glMappings: any[];
    employees: any[];
    salaryAssignments: any[];
    salaryStructures: any[];
    salaryComponents: any[];
    taxDeclarations: any[];
    taxProofs: any[];
    expenseClaims: any[];
    createdPayslips: any[];
  } = {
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

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $executeRawUnsafe: vi.fn(async () => 1),
    tenant: {
      findUnique: vi.fn(async () => ({
        id: "t1",
        name: "TSV Global Solutions Pvt Ltd",
        currency: "INR",
        address: "Chennai, TN",
      })),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const key = `${where?.scopeId || "t1"}:${where?.key || ""}`;
        return state.settingsStore.get(key) || null;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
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
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.id) return state.runs.find((r) => r.id === where.id) || null;
        return state.runs.find((r) => !where?.tenantId || r.tenantId === where.tenantId) || null;
      }),
      findUnique: vi.fn(async ({ where }: any) => state.runs.find((r) => r.id === where?.id) || null),
      findMany: vi.fn(async ({ where }: any) => {
        return state.runs
          .filter((r) => {
            if (where?.tenantId && r.tenantId !== where.tenantId) return false;
            if (where?.id?.not && r.id === where.id.not) return false;
            if (where?.periodYear !== undefined && r.periodYear !== where.periodYear) return false;
            if (where?.OR) {
              const matchesOr = where.OR.some((clause: any) => {
                if (clause.isPublished === true) return r.isPublished === true;
                if (clause.status?.in) return clause.status.in.includes(r.status);
                if (clause.approvalStatus?.in) return clause.approvalStatus.in.includes(r.approvalStatus);
                return false;
              });
              if (!matchesOr) return false;
            }
            return true;
          })
          .map((r) => ({
            ...r,
            payslips: state.payslips.filter((p) => p.payrollRunId === r.id),
          }));
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.runs.findIndex((r) => r.id === where.id);
        const updated = idx >= 0 ? { ...state.runs[idx], ...data } : { id: where.id, ...data };
        if (idx >= 0) state.runs[idx] = updated;
        return updated;
      }),
    },
    payslip: {
      findMany: vi.fn(async ({ where }: any) => {
        return state.payslips.filter((p) => {
          if (where?.tenantId && p.tenantId !== where.tenantId) return false;
          if (where?.payrollRunId && typeof where.payrollRunId === "string" && p.payrollRunId !== where.payrollRunId) return false;
          if (where?.payrollRunId?.not && p.payrollRunId === where.payrollRunId.not) return false;
          if (where?.isPublished === true && !p.isPublished) return false;
          if (where?.periodMonth !== undefined && p.periodMonth !== where.periodMonth) return false;
          if (where?.periodYear !== undefined && p.periodYear !== where.periodYear) return false;
          if (where?.OR) {
            const match = where.OR.some((c: any) => {
              if (c.periodMonth !== undefined && c.periodYear !== undefined) {
                return p.periodMonth === c.periodMonth && p.periodYear === c.periodYear;
              }
              return false;
            });
            if (!match) return false;
          }
          return true;
        });
      }),
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async ({ data }: any) => {
        const slip = { id: `ps-new-${state.createdPayslips.length + 1}`, ...data };
        state.createdPayslips.push(slip);
        return slip;
      }),
    },
    payrollSnapshot: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async ({ data }: any) => ({ id: "snap-1", ...data })),
    },
    companyBankAccount: {
      findMany: vi.fn(async () => state.bankAccounts),
    },
    payrollApprovalGuardrail: {
      findUnique: vi.fn(async () => ({
        tenantId: "t1",
        requireTwoApproversAbove: 1000000,
        require2faForRelease: true,
      })),
      create: vi.fn(async ({ data }: any) => data),
    },
    payrollGlMapping: {
      findMany: vi.fn(async () => state.glMappings),
      createMany: vi.fn(async ({ data }: any) => {
        state.glMappings.push(...data);
        return { count: data.length };
      }),
    },
    accountingPostingLog: {
      findUnique: vi.fn(async () => null),
    },
    costCenter: {
      findMany: vi.fn(async () => []),
    },
    employeeCostAllocation: {
      findMany: vi.fn(async () => []),
    },
    employee: {
      findMany: vi.fn(async () => state.employees),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          state.employees.find((e) => e.userId === where?.userId || e.id === where?.id) || {
            id: "emp-me",
            userId: "u-emp",
            employeeCode: "TSV007",
            firstName: "Sarah",
            lastName: "Connor",
            email: "sarah@acme.com",
          }
        );
      }),
      count: vi.fn(async () => state.employees.length),
    },
    employeeSalaryAssignment: {
      findMany: vi.fn(async () => state.salaryAssignments),
      findFirst: vi.fn(async ({ where }: any) => state.salaryAssignments.find((a) => a.id === where?.id) || null),
      findUnique: vi.fn(async ({ where }: any) => state.salaryAssignments.find((a) => a.id === where?.id) || null),
      updateMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async ({ data }: any) => {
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
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.salaryAssignments.findIndex((a) => a.id === where.id);
        if (idx >= 0) {
          state.salaryAssignments[idx] = {
            ...state.salaryAssignments[idx],
            ...data,
            structure:
              data.structureId !== undefined
                ? state.salaryStructures.find((s) => s.id === data.structureId) || null
                : state.salaryAssignments[idx].structure,
          };
          return state.salaryAssignments[idx];
        }
        return { id: where.id, ...data };
      }),
    },
    employeeSalaryItem: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      createMany: vi.fn(async ({ data }: any) => {
        const assign = state.salaryAssignments.find((a) => a.id === data[0]?.assignmentId);
        if (assign) {
          assign.items = data.map((d: any) => ({
            ...d,
            component: state.salaryComponents.find((c) => c.id === d.componentId),
          }));
        }
        return { count: data.length };
      }),
    },
    salaryStructure: {
      findFirst: vi.fn(async ({ where }: any) => state.salaryStructures.find((s) => s.id === where?.id) || null),
    },
    salaryComponent: {
      findMany: vi.fn(async ({ where }: any) => {
        const ids: string[] | undefined = where?.id?.in;
        return ids ? state.salaryComponents.filter((c) => ids.includes(c.id)) : state.salaryComponents;
      }),
    },
    employeeLoan: { findMany: vi.fn(async () => []) },
    expenseClaim: {
      findMany: vi.fn(async () => state.expenseClaims),
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `clm-${state.expenseClaims.length + 1}`, ...data, category: { name: "Payroll Reimbursement" } };
        state.expenseClaims.push(created);
        return created;
      }),
    },
    expenseCategory: {
      findFirst: vi.fn(async () => ({ id: "cat-1", code: "PAYROLL_REIMB", name: "Payroll Reimbursement" })),
    },
    payrollArrearEntry: { findMany: vi.fn(async () => []) },
    statutoryRule: { findMany: vi.fn(async () => []) },
    employeeTaxDeclaration: {
      findMany: vi.fn(async () => state.taxDeclarations),
      findFirst: vi.fn(async ({ where }: any) =>
        state.taxDeclarations.find(
          (d) =>
            d.tenantId === where?.tenantId &&
            d.employeeId === where?.employeeId &&
            (!where?.financialYear || d.financialYear === where.financialYear)
        ) || null
      ),
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `decl-${state.taxDeclarations.length + 1}`, ...data, proofs: [] };
        state.taxDeclarations.push(created);
        return created;
      }),
    },
    taxDeclarationProof: {
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `proof-${state.taxProofs.length + 1}`, ...data };
        state.taxProofs.push(created);
        return created;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const found = state.taxProofs.find((p) => p.id === where?.id);
        if (!found) return null;
        const decl = state.taxDeclarations.find((d) => d.id === found.declarationId);
        return { ...found, declaration: decl };
      }),
      delete: vi.fn(async ({ where }: any) => {
        const idx = state.taxProofs.findIndex((p) => p.id === where.id);
        if (idx >= 0) state.taxProofs.splice(idx, 1);
        return { id: where.id };
      }),
    },
    payrollVariableInput: { findMany: vi.fn(async () => []) },
    shiftAllowanceRule: { findMany: vi.fn(async () => []) },
    leaveEncashmentRequest: { findMany: vi.fn(async () => []) },
    ewaPolicyConfig: { findUnique: vi.fn(async () => ({ autoRecoverInPayroll: true })) },
    ewaDrawdownRequest: { findMany: vi.fn(async () => []) },
    shiftRoster: { findMany: vi.fn(async () => []) },
  };

  return { mockDb: dbOps, mockState: state };
});

vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockDb,
  getTenantContext: () => ({ tenantId: mockState.user.tenantId, userId: mockState.user.userId }),
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = mockState.user;
    req.tenantId = mockState.user.tenantId;
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t1";
    next();
  },
}));
vi.mock("../middleware/hr-rbac.middleware", () => ({
  requireHrOrAdmin: () => (_req: any, _res: any, next: any) => next(),
  isHrOrAdminUser: () => true,
}));
vi.mock("../services/audit.service", () => ({ AuditService: { log: vi.fn(async () => {}) } }));
vi.mock("../services/outbox.service", () => ({ OutboxService: { createEvent: vi.fn(async () => {}) } }));
vi.mock("../services/statutory-rule-registry.service", () => ({
  StatutoryRuleRegistryService: {
    listRules: vi.fn(async () => []),
  },
}));
vi.mock("../services/payroll-attendance.service", () => ({
  PayrollAttendanceService: class {
    async computeTenantAttendance() {
      return new Map();
    }
  },
}));

import { hrPayrollRouter } from "../routes/hr-payroll.routes";
import { mePayrollRouter } from "../routes/me-payroll.routes";
import { PaydeskPayrollService } from "../services/paydesk-payroll.service";

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/hr/payroll", hrPayrollRouter);
  app.use("/api/v1/me/payroll", mePayrollRouter);
  return app;
}

async function httpReq(
  app: express.Express,
  method: string,
  urlPath: string,
  body?: any
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer; json: any }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as any;
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path: urlPath,
          method,
          headers: payload
            ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
            : {},
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            const buf = Buffer.concat(chunks);
            let parsed: any = null;
            try {
              parsed = JSON.parse(buf.toString("utf8"));
            } catch {
              parsed = null;
            }
            server.close(() => resolve({ status: res.statusCode || 0, headers: res.headers, body: buf, json: parsed }));
          });
        }
      );
      req.on("error", (e) => server.close(() => reject(e)));
      if (payload) req.write(payload);
      req.end();
    });
  });
}

beforeEach(() => {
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

describe("Phase 1 Payroll P1 Fixes (M-P1-02, M-P1-08, M-P1-09, M-P1-20)", () => {
  it("M-P1-02: persists and hydrates ALL 6 statutory & working-days fields on /settings without dropping fields", async () => {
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
    expect(saveRes.status).toBe(200);
    expect(saveRes.json.settings).toMatchObject({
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
    expect(partialRes.status).toBe(200);
    expect(partialRes.json.settings.epfCeiling).toBe(21000);
    expect(partialRes.json.settings.esiCeiling).toBe(25000);
    expect(partialRes.json.settings.workingDays).toBe(24);
    expect(partialRes.json.settings.bankFormat).toBe("SBI_CMP");

    const getRes = await httpReq(app, "GET", "/api/v1/hr/payroll/settings");
    expect(getRes.status).toBe(200);
    expect(getRes.json.settings.epfCeiling).toBe(21000);
    expect(getRes.json.settings.esiEmployeePct).toBe(0.75);
    expect(getRes.json.settings.esiEmployerPct).toBe(3.25);
    expect(getRes.json.settings.workingDays).toBe(24);
  });

  it("M-P1-08(1): pre-approval-summary returns sufficient: false when balance is ₹0 against ₹198.1k payout", async () => {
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

    const unfunded = await PaydeskPayrollService.getPreApprovalSummary("t1", "run-nov");
    expect(unfunded.funding.availableBalance).toBe(0);
    expect(unfunded.funding.requiredNet).toBe(198100);
    expect(unfunded.funding.requiredStatutory).toBe(11250);
    expect(unfunded.funding.sufficient).toBe(false);
    expect(unfunded.funding.shortfall).toBe(209350);

    // Once adequately funded, sufficient flips strictly to true
    mockState.bankAccounts = [{ id: "acct-1", purpose: "payroll", isPrimary: true, status: "connected", balance: 300000 }];
    const funded = await PaydeskPayrollService.getPreApprovalSummary("t1", "run-nov");
    expect(funded.funding.sufficient).toBe(true);
    expect(funded.funding.shortfall).toBe(0);
  });

  it("M-P1-08(2): MoM Variance Bridge strictly compares against last published/completed run and ignores empty ₹0 draft", async () => {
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

    const bridge = await PaydeskPayrollService.getRunBridge("t1", "run-nov");
    expect(bridge.previousRun?.id).toBe("run-oct-closed");
    expect(bridge.previousRun?.totalNet).toBe(274040);

    // Ensure DB query ONLY sends valid Prisma PayrollStatus enum values (never invalid "closed"/"COMPLETED")
    const validEnumSet = new Set(["draft", "processing", "completed", "paid"]);
    const findManyCalls = mockDb.payrollRun.findMany.mock.calls;
    const lastWhere = findManyCalls[findManyCalls.length - 1]?.[0]?.where;
    const statusInClause = lastWhere?.OR?.find((c: any) => c.status?.in)?.status?.in || [];
    expect(statusInClause.length).toBeGreaterThan(0);
    for (const st of statusInClause) {
      expect(validEnumSet.has(st), `Invalid PayrollStatus enum value sent to Prisma: ${st}`).toBe(true);
    }
  });

  it("M-P1-08(3): GL preview & cost allocation include Employer Statutory (5030) and remain strictly balanced", async () => {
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

    const gl = await PaydeskPayrollService.previewRunGl("t1", "run-gl");
    const line5030 = gl.lines.find((l: any) => l.glAccountCode === "5030" || l.componentKey === "EMPLOYER_STATUTORY");
    expect(line5030).toBeTruthy();
    expect(line5030!.debit).toBe(5850);
    expect(gl.balanced).toBe(true);
    expect(gl.totalDebit).toBe(gl.totalCredit);
    expect(gl.totalDebit).toBe(209350);

    const alloc = await PaydeskPayrollService.getRunCostAllocation("t1", "run-gl");
    expect(alloc.allocations[0].employerStatutory).toBe(5850);
    expect(alloc.totalAllocatedCost).toBe(209350);
  });

  it("M-P1-08(4): computes realistic monthly YTD TDS under declared Old Regime & catches up shortfall", async () => {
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
    expect(res.status).toBe(200);
    expect(mockState.createdPayslips.length).toBe(1);
    const bd = mockState.createdPayslips[0].breakdown;
    expect(bd.employerStatutory.incomeTax).toBeGreaterThan(20000);
    expect(bd.tdsProjection?.taxRegime).toBe("old");
    expect(bd.tdsProjection?.remainingPeriods).toBe(4);
    expect(bd.employerContributions?.totalEmployerCost).toBeGreaterThan(0);
  });

  it("M-P1-08(5): GET /statutory-registers/:code/export?format=pdf returns genuine application/pdf (%PDF-)", async () => {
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
    expect(pdfRes.status).toBe(200);
    expect(String(pdfRes.headers["content-type"])).toContain("application/pdf");
    expect(pdfRes.body.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const xlsxRes = await httpReq(app, "GET", "/api/v1/hr/payroll/statutory-registers/FORM_W/export?month=12&year=2026&format=xlsx");
    expect(xlsxRes.status).toBe(200);
    expect(String(xlsxRes.headers["content-type"])).toContain("spreadsheetml");
    expect(xlsxRes.body[0]).toBe(0x50); // 'P'
    expect(xlsxRes.body[1]).toBe(0x4b); // 'K'
  });

  it("M-P1-08(7): POST & PUT /employee-salaries persists Salary Structure Template (structureId) and auto-hydrates items", async () => {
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
    expect(createRes.status).toBe(201);
    expect(createRes.json.assignment.structureId).toBe("st-std");
    expect(createRes.json.assignment.items.length).toBe(1);

    const updateRes = await httpReq(app, "PUT", `/api/v1/hr/payroll/employee-salaries/${createRes.json.assignment.id}`, {
      structureId: "st-std",
      basicSalary: 60000,
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.json.assignment.structureId).toBe("st-std");
  });

  it("M-P1-20 statutory slice: GET /statutory-summary excludes unpublished draft runs and summarizes PF/ESI/PT/TDS by period", async () => {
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
    expect(res.status).toBe(200);
    expect(res.json.publishedOnly).toBe(true);
    expect(res.json.periods.length).toBe(1);
    expect(res.json.periods[0].runId).toBe("r-pub");
    expect(res.json.periods[0].pfEmployee).toBe(1800);
    expect(res.json.periods[0].pfEmployer).toBe(1950);
    expect(res.json.periods[0].ptTotal).toBe(200);
    expect(res.json.periods[0].tdsTotal).toBe(8000);
    expect(res.json.totals.grossPay).toBe(100000);
  });

  it("M-P1-09 & M-P1-08(6): ESS POI upload (/me/payroll/tax-declaration/proofs) & receiptUrl on /me/payroll/reimbursements", async () => {
    const app = makeApp();
    mockState.user = { userId: "u-emp", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };

    const proofRes = await httpReq(app, "POST", "/api/v1/me/payroll/tax-declaration/proofs", {
      section: "80C",
      fileName: "lic-receipt.pdf",
      fileUrl: "/uploads/payroll/tax-proofs/lic-receipt.pdf",
      declaredAmount: 50000,
      financialYear: "2026-27",
    });
    expect(proofRes.status).toBe(201);
    expect(proofRes.json.proof.section).toBe("80C");
    expect(proofRes.json.proof.fileUrl).toBe("/uploads/payroll/tax-proofs/lic-receipt.pdf");

    const claimRes = await httpReq(app, "POST", "/api/v1/me/payroll/reimbursements", {
      title: "Client Travel Cab",
      merchant: "Uber",
      amount: 650,
      receiptUrl: "/uploads/payroll/receipts/uber-650.pdf",
    });
    expect(claimRes.status).toBe(201);
    expect(claimRes.json.claim.receiptUrl).toBe("/uploads/payroll/receipts/uber-650.pdf");
  });

  it("4-Hub Payroll Architecture: all 4 hub page.tsx files are <250 LOC and use next/dynamic(..., { ssr: false })", () => {
    const base = path.resolve(__dirname, "../../../CMS/src/app/(workspace)/hr/payroll");
    const hubs = [
      path.join(base, "page.tsx"),
      path.join(base, "people", "page.tsx"),
      path.join(base, "compliance", "page.tsx"),
      path.join(base, "settings", "page.tsx"),
    ];
    for (const file of hubs) {
      expect(fs.existsSync(file), `Missing hub file: ${file}`).toBe(true);
      const src = fs.readFileSync(file, "utf8");
      const lines = src.split(/\r?\n/).length;
      expect(lines, `${file} exceeds 250 LOC (${lines})`).toBeLessThan(250);
      expect(src).toContain('next/dynamic');
      expect(src).toContain('ssr: false');
    }

    // Verify setState-in-useMemo anti-pattern was removed from statutory settings tab
    const statTab = fs.readFileSync(path.join(base, "settings", "_tabs", "statutory-registry-tab.tsx"), "utf8");
    expect(statTab).not.toMatch(/useMemo\(\s*\(\)\s*=>\s*\{\s*if\s*\(settingsData\?\.settings/);
    expect(statTab).toContain("useEffect(");
  });
});
