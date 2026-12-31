import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";
import fs from "fs";
import path from "path";
import zlib from "zlib";

// ---------------------------------------------------------------------------
// Hoisted Mocks (Zero DB Mutations — Pure Unit/Regression Suite)
// ---------------------------------------------------------------------------
const { mockDb, mockState, mockAttendanceMap } = vi.hoisted(() => {
  const state: {
    user: any;
    createdPayslips: any[];
    createdSnapshots: any[];
    updatedRuns: any[];
    createdInstallments: any[];
    deletedLoanInstallmentQueries: any[];
    updatedEwaQueries: any[];
    createdTaxDeclarations: any[];
    lastTaxFindManyWhere: any;
    lastPayslipsFindManyWhere: any;
    attendanceCount: number;
    activeSalaryAssignment: any;
    runs: any[];
    employeeLoans: any[];
    existingInstallmentCount: number;
    payslipsById: Map<string, any>;
    taxDeclarationForMe: any;
  } = {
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

  const attendanceMap = new Map<string, any>();

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $executeRawUnsafe: vi.fn(async () => 1),
    tenant: {
      findUnique: vi.fn(async () => ({
        id: "t1",
        name: "TSV Global Solutions Pvt Ltd",
        currency: "INR",
        logoUrl: null,
        address: "Bengaluru, KA",
        phone: "+91-9999999999",
      })),
    },
    companyProfile: {
      findUnique: vi.fn(async () => ({
        tenantId: "t1",
        legalName: "TSV Global Solutions Pvt Ltd",
        pan: "AABCT1234F",
        tan: "BLRT12345B",
        registeredAddress: "Bengaluru",
      })),
    },
    setting: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
    },
    payCalendar: { count: vi.fn(async () => 1) },
    companyBankAccount: { count: vi.fn(async () => 1) },
    salaryComponent: { count: vi.fn(async () => 8) },
    userRole: { count: vi.fn(async () => 2) },
    contractorProfile: {
      findMany: vi.fn(async () => [
        { id: "con-1", name: "Alpha Dev LLP", serviceCategory: "IT", withholdingSection: "194J", withholdingRatePct: 10, status: "active" },
      ]),
    },
    payrollRun: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.id) return state.runs.find((r) => r.id === where.id) || null;
        return (
          state.runs.find((r) => {
            if (where?.tenantId && r.tenantId !== where.tenantId) return false;
            if (where?.periodMonth !== undefined && r.periodMonth !== where.periodMonth) return false;
            if (where?.periodYear !== undefined && r.periodYear !== where.periodYear) return false;
            return true;
          }) || null
        );
      }),
      findUnique: vi.fn(async ({ where, include }: any) => {
        const found = state.runs.find((r) => r.id === where?.id) || null;
        if (!found) return null;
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
      findMany: vi.fn(async ({ where }: any) => {
        return state.runs.filter((r) => {
          if (where?.tenantId && r.tenantId !== where.tenantId) return false;
          if (where?.periodMonth !== undefined && r.periodMonth !== where.periodMonth) return false;
          if (where?.periodYear !== undefined && r.periodYear !== where.periodYear) return false;
          if (where?.runType && (r.runType || "regular") !== where.runType) return false;
          return true;
        });
      }),
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `run-${state.runs.length + 1}`, ...data };
        state.runs.push(created);
        return created;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.runs.findIndex((r) => r.id === where.id);
        const updated = idx >= 0 ? { ...state.runs[idx], ...data } : { id: where.id, ...data };
        if (idx >= 0) state.runs[idx] = updated;
        state.updatedRuns.push(updated);
        return updated;
      }),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.userId === "u-emp-unpaid" || where?.OR?.some((o: any) => o.userId === "u-emp-unpaid")) {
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
        if (where?.userId === "u-emp-paid" || where?.OR?.some((o: any) => o.userId === "u-emp-paid")) {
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
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 5),
    },
    employeeSalaryAssignment: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => state.activeSalaryAssignment),
    },
    payrollSnapshot: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async ({ data }: any) => {
        state.createdSnapshots.push(data);
        return { id: `snap-${state.createdSnapshots.length}`, ...data };
      }),
    },
    payslip: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async ({ data }: any) => {
        const slip = { id: `ps-${state.createdPayslips.length + 1}`, ...data };
        state.createdPayslips.push(slip);
        return slip;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const slip = where?.id ? state.payslipsById.get(where.id) : null;
        if (!slip) return null;
        if (where?.tenantId && slip.tenantId !== where.tenantId) return null;
        if (where?.employeeId && slip.employeeId !== where.employeeId) return null;
        if (where?.isPublished === true && !slip.isPublished) return null;
        return slip;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        return where?.id ? state.payslipsById.get(where.id) || null : null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        state.lastPayslipsFindManyWhere = where;
        const all = Array.from(state.payslipsById.values());
        return all.filter((s) => {
          if (where?.tenantId && s.tenantId !== where.tenantId) return false;
          if (where?.payrollRunId && s.payrollRunId !== where.payrollRunId) return false;
          if (where?.employeeId && s.employeeId !== where.employeeId) return false;
          if (where?.isPublished !== undefined && s.isPublished !== where.isPublished) return false;
          return true;
        });
      }),
      count: vi.fn(async ({ where }: any) => {
        const all = Array.from(state.payslipsById.values());
        return all.filter((s) => {
          if (where?.tenantId && s.tenantId !== where.tenantId) return false;
          if (where?.employeeId && s.employeeId !== where.employeeId) return false;
          if (where?.isPublished !== undefined && s.isPublished !== where.isPublished) return false;
          return true;
        }).length;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = state.payslipsById.get(where.id) || { id: where.id };
        const next = { ...existing, ...data };
        state.payslipsById.set(where.id, next);
        return next;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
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
    payslipDeliveryLog: { findMany: vi.fn(async () => []) },
    payslipTemplate: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "tpl-1", ...data })),
    },
    employeeLoan: {
      findMany: vi.fn(async () => state.employeeLoans),
      findFirst: vi.fn(async ({ where }: any) => state.employeeLoans.find((l) => l.id === where?.id) || null),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.employeeLoans.findIndex((l) => l.id === where.id);
        const updated = idx >= 0 ? { ...state.employeeLoans[idx], ...data } : { id: where.id, ...data };
        if (idx >= 0) state.employeeLoans[idx] = updated;
        return updated;
      }),
      delete: vi.fn(async ({ where }: any) => ({ id: where.id })),
    },
    loanInstallment: {
      count: vi.fn(async () => state.existingInstallmentCount),
      createMany: vi.fn(async ({ data }: any) => {
        state.createdInstallments.push(...data);
        return { count: data.length };
      }),
      findMany: vi.fn(async ({ where }: any) =>
        state.createdInstallments.filter((i) => !where?.loanId || i.loanId === where.loanId)
      ),
      deleteMany: vi.fn(async (args: any) => {
        state.deletedLoanInstallmentQueries.push(args);
        return { count: 1 };
      }),
    },
    expenseClaim: {
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    payrollArrearEntry: {
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    statutoryRule: {
      findMany: vi.fn(async () => []),
    },
    employeeTaxDeclaration: {
      findMany: vi.fn(async ({ where }: any) => {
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
      findFirst: vi.fn(async () => state.taxDeclarationForMe),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: "decl-new", ...data, employee: { id: data.employeeId, firstName: "Test", lastName: "User" }, proofs: [] };
        state.createdTaxDeclarations.push(rec);
        return rec;
      }),
    },
    payrollVariableInput: {
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    shiftAllowanceRule: {
      findMany: vi.fn(async () => []),
    },
    shiftRoster: {
      findMany: vi.fn(async () => []),
    },
    leaveEncashmentRequest: {
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    ewaPolicyConfig: {
      findUnique: vi.fn(async () => ({
        tenantId: "t1",
        maxDrawdownPctOfEarned: 50,
        flatConvenienceFeeInr: 49,
        minDaysWorkedRequired: 5,
        autoRecoverInPayroll: true,
      })),
    },
    ewaDrawdownRequest: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({ id: "ewa-new", ...data })),
      updateMany: vi.fn(async (args: any) => {
        state.updatedEwaQueries.push(args);
        return { count: 1 };
      }),
    },
    attendance: {
      count: vi.fn(async () => state.attendanceCount),
    },
  };

  return { mockDb: dbOps, mockState: state, mockAttendanceMap: attendanceMap };
});

vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockDb,
  runWithTenantContext: (_ctx: any, fn: any) => fn(),
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = mockState.user;
    req.tenantId = mockState.user?.tenantId;
    next();
  },
  requireRole: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId;
    next();
  },
}));
vi.mock("../middleware/entitlements", () => ({
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../services/audit.service", () => ({
  AuditService: { log: vi.fn(async () => undefined) },
}));
vi.mock("../services/outbox.service", () => ({
  OutboxService: { createEvent: vi.fn(async () => undefined) },
}));
vi.mock("../services/ledger-posting.service", () => ({
  autoPostPayrollToLedger: vi.fn(async () => undefined),
}));
vi.mock("../services/leave-encashment-compoff.service", () => ({
  LeaveEncashmentCompOffService: { reconcileAndMarkPayrollPaid: vi.fn(async () => undefined) },
}));
vi.mock("../services/payroll-attendance.service", () => ({
  PayrollAttendanceService: class {
    async computeTenantAttendance() {
      return mockAttendanceMap;
    }
  },
}));
vi.mock("../socket", () => ({
  broadcastToTenant: vi.fn(),
  getIO: vi.fn(() => null),
}));

import { hrPayrollRouter, computeSalaryBreakdown } from "../routes/hr-payroll.routes";
import { mePayrollRouter } from "../routes/me-payroll.routes";
import { payrollRouter } from "../routes/payroll.routes";
import { paydeskPayrollRouter } from "../routes/paydesk-payroll.routes";
import { meEwaRouter } from "../routes/wave3-talent-ewa-ai.routes";
import {
  PayrollOrchestratorService,
  computeUnifiedOvertimeAmount,
  normalizeAssignmentComponentsForEngine,
} from "../services/payroll-orchestrator.service";
import { PaydeskPayrollService } from "../services/paydesk-payroll.service";

async function reqHttp(
  app: express.Express,
  method: string,
  urlPath: string,
  body?: any
): Promise<{ status: number; body: any; raw: Buffer; headers: http.IncomingHttpHeaders }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload = body !== undefined ? JSON.stringify(body) : undefined;

  try {
    return await new Promise((resolve, reject) => {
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
          res.on("data", (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
          res.on("end", () => {
            const raw = Buffer.concat(chunks);
            let parsed: any = null;
            try {
              parsed = JSON.parse(raw.toString("utf8"));
            } catch {
              parsed = raw.toString("utf8");
            }
            resolve({ status: res.statusCode || 0, body: parsed, raw, headers: res.headers });
          });
        }
      );
      req.on("error", reject);
      if (payload) req.write(payload);
      req.end();
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function buildApp(mountPath: string, router: express.Router) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  return app;
}

function extractPdfText(pdfBuffer: Buffer): string {
  const str = pdfBuffer.toString("latin1");
  const pieces: string[] = [];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(str)) !== null) {
    try {
      const inflated = zlib.inflateSync(Buffer.from(match[1], "latin1")).toString("utf8");
      // Decode PDFKit hex-encoded TJ arrays: [<hex1> kern <hex2> 0] TJ
      const tjRegex = /\[([^\]]+)\]\s*TJ/g;
      let tjMatch: RegExpExecArray | null;
      while ((tjMatch = tjRegex.exec(inflated)) !== null) {
        let line = "";
        const hexRegex = /<([0-9a-fA-F]+)>/g;
        let hexMatch: RegExpExecArray | null;
        while ((hexMatch = hexRegex.exec(tjMatch[1])) !== null) {
          line += Buffer.from(hexMatch[1], "hex").toString("utf8");
        }
        if (line) pieces.push(line);
      }
      pieces.push(inflated);
    } catch {
      // non-deflated stream
    }
  }
  return pieces.join("\n");
}

beforeEach(() => {
  vi.clearAllMocks();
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
describe("Phase 0 Payroll Engine Math & Unification (M-P0-12 / M-P0-14)", () => {
  it("never double-counts Basic Salary when structured Basic component (including BASIC_9045 variants) is present", () => {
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

    const bd = computeSalaryBreakdown(marcusAssignment);
    expect(bd.basicSalary).toBe(25000);
    expect(bd.additionalEarnings).toBe(17500);
    expect(bd.grossSalary).toBe(42500); // NEVER 50000 + 25000 + 17500 = 92500!

    // Orchestrator normalizer also maps BASIC_9045 -> canonical BASIC and deduplicates
    const normalized = normalizeAssignmentComponentsForEngine(marcusAssignment, 50000);
    expect(normalized.filter((c) => c.code === "BASIC")).toHaveLength(1);
    expect(normalized[0].value).toBe(50);
  });

  it("pays active employees with empty assignment.items (Devon ₹85k, Sarah HR ₹26k) and base Employee.salary (never ₹0)", async () => {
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

    const app = buildApp("/api/v1/hr/payroll", hrPayrollRouter);
    const calcRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-1/calculate", {});
    expect(calcRes.status).toBe(200);
    expect(calcRes.body.employeeCount).toBe(3);

    const devonSlip = mockState.createdPayslips.find((p) => p.employeeId === "emp-devon");
    const sarahSlip = mockState.createdPayslips.find((p) => p.employeeId === "emp-sarah");
    const baseSlip = mockState.createdPayslips.find((p) => p.employeeId === "emp-base");

    expect(Number(devonSlip.grossSalary)).toBe(85000);
    expect(Number(sarahSlip.grossSalary)).toBe(26000);
    expect(Number(baseSlip.grossSalary)).toBe(32000);
  });

  it("produces identical unified overtime math across generate-payslips, calculate, and orchestrator", async () => {
    // 2x hourly Basic (26 days * 8 hrs): (52000 / 26 / 8) * 2 * 4 = 2000
    expect(computeUnifiedOvertimeAmount(52000, 4)).toBe(2000);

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

    const app = buildApp("/api/v1/hr/payroll", hrPayrollRouter);
    const genRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-ot/generate-payslips", {});
    expect(genRes.status).toBe(200);
    const genGross = Number(mockState.createdPayslips[0].grossSalary);
    expect(genGross).toBe(54000); // 52000 + 2000 OT

    mockState.createdPayslips = [];
    const calcRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-ot/calculate", {});
    expect(calcRes.status).toBe(200);
    const calcGross = Number(mockState.createdPayslips[0].grossSalary);
    expect(calcGross).toBe(genGross);
  });

  it("ingests Variable Inputs, Shift Allowances, Leave Encashment, and deducts EWA post-tax without corrupting PF/ESI", async () => {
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

    const app = buildApp("/api/v1/hr/payroll", hrPayrollRouter);

    // Baseline run WITHOUT EWA drawdown
    mockDb.ewaDrawdownRequest.findMany.mockResolvedValue([]);
    await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-inputs/generate-payslips", {});
    const baseline = mockState.createdPayslips[0];
    // Gross = 20000 (Basic) + 500 (Bonus) + 400 (2 night shifts * 200) + 100 (Leave Encashment) = 21000
    expect(Number(baseline.grossSalary)).toBe(21000);
    const baselinePf = baseline.breakdown.employerStatutory.epfEmployee;
    const baselineEsi = baseline.breakdown.employerStatutory.esicEmployee;
    const baselineNet = Number(baseline.netSalary);
    expect(baselinePf).toBe(1800); // 12% capped at 15000
    expect(baselineEsi).toBe(158); // ceil(21000 * 0.0075)

    // Re-run WITH disbursed ₹1,500 EWA drawdown
    mockState.createdPayslips = [];
    mockDb.ewaDrawdownRequest.findMany.mockResolvedValue([
      { id: "ewa-1", employeeId: "emp-1", requestedAmountInr: 1500, status: "disbursed", recoveredAt: null },
    ]);
    await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-inputs/generate-payslips", {});
    const withEwa = mockState.createdPayslips[0];

    expect(Number(withEwa.grossSalary)).toBe(21000);
    // Statutory PF & ESI must remain 100% unchanged!
    expect(withEwa.breakdown.employerStatutory.epfEmployee).toBe(baselinePf);
    expect(withEwa.breakdown.employerStatutory.esicEmployee).toBe(baselineEsi);
    // EWA appears cleanly as post-tax recovery deduction & reduces net by exact ₹1,500
    expect(withEwa.breakdown.deductions.some((d: any) => d.code === "EWA_RECOVERY" && d.amount === 1500)).toBe(true);
    expect(Number(withEwa.netSalary)).toBe(baselineNet - 1500);
  });

  it("enforces duplicate regular-run protection returning 409 Conflict", async () => {
    mockState.runs = [
      { id: "run-existing", tenantId: "t1", periodMonth: 12, periodYear: 2026, runType: "regular", status: "draft", varianceSummary: { meta: { isCancelled: false } } },
    ];
    const app = buildApp("/api/v1/hr/payroll", hrPayrollRouter);

    const dupRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs", {
      periodMonth: 12,
      periodYear: 2026,
      runType: "regular",
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe("DUPLICATE_PAYROLL_RUN");
    expect(dupRes.body.existingRunId).toBe("run-existing");

    // Off-cycle run for same month is allowed
    const offCycleRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs", {
      periodMonth: 12,
      periodYear: 2026,
      runType: "off_cycle",
    });
    expect(offCycleRes.status).toBe(201);
  });

  it("PayrollOrchestratorService skips unpaid employees instead of fabricating ₹23,200", async () => {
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

    const res = await PayrollOrchestratorService.calculatePayroll("t1", "run-orch", "u-hr");
    expect(res.headcount).toBe(1);
    expect(res.totalGross).toBe(85000);
    expect(mockState.createdPayslips).toHaveLength(1);
    expect(mockState.createdPayslips[0].status).toBe("draft");
    expect(mockState.createdPayslips[0].isPublished).toBe(false);
  });
});

// ===========================================================================
// 2. DRAFT / UNPUBLISHED STATE MACHINE (M-P0-13)
// ===========================================================================
describe("Phase 0 Payroll Draft/Unpublished State Machine (M-P0-13)", () => {
  it("saves payslips as draft/unpublished on generate-payslips and only publishes after explicit approval", async () => {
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

    const app = buildApp("/api/v1/hr/payroll", hrPayrollRouter);

    // Step 1: generate-payslips -> strictly draft & unpublished!
    const genRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-sm/generate-payslips", {});
    expect(genRes.status).toBe(200);
    expect(mockState.createdPayslips[0].status).toBe("draft");
    expect(mockState.createdPayslips[0].isPublished).toBe(false);
    expect(mockState.runs[0].status).toBe("draft");
    expect(mockState.runs[0].approvalStatus).toBe("calculated");
    expect(mockState.runs[0].isPublished).toBe(false);

    // Step 2: publish BEFORE approval MUST fail 400!
    const prematurePub = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-sm/publish", {});
    expect(prematurePub.status).toBe(400);

    // Step 3: explicit approval -> approvalStatus: "approved"
    const approveRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-sm/approve", {});
    expect(approveRes.status).toBe(200);
    expect(mockState.runs[0].approvalStatus).toBe("approved");

    // Step 4: explicit publish AFTER approval -> publishes payslips & recovers EWA!
    mockState.payslipsById.set(mockState.createdPayslips[0].id, mockState.createdPayslips[0]);
    const pubRes = await reqHttp(app, "POST", "/api/v1/hr/payroll/runs/run-sm/publish", {});
    expect(pubRes.status).toBe(200);
    expect(mockState.createdPayslips[0].status).toBe("published");
    expect(mockState.createdPayslips[0].isPublished).toBe(true);
    expect(mockState.runs[0].isPublished).toBe(true);
    expect(mockState.runs[0].status).toBe("completed");
    expect(mockState.runs[0].approvalStatus).toBe("finalized");
    expect(mockState.updatedEwaQueries.length).toBeGreaterThan(0);
  });
});

// ===========================================================================
// 3. EWA FAIL-CLOSED (M-P0-14)
// ===========================================================================
describe("Phase 0 EWA Fail-Closed (M-P0-14)", () => {
  it("fails closed on GET /my-ewa and rejects POST /drawdown with 400 when no active salary exists", async () => {
    mockState.user = { userId: "u-emp-unpaid", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };
    mockState.activeSalaryAssignment = null;
    mockState.attendanceCount = 15;

    const app = buildApp("/api/me/ewa", meEwaRouter);

    const getRes = await reqHttp(app, "GET", "/api/me/ewa/my-ewa");
    expect(getRes.status).toBe(200);
    expect(getRes.body.eligibility.eligible).toBe(false);
    expect(getRes.body.eligibility.maxEligibleInr).toBe(0);
    expect(getRes.body.eligibility.reason).toBe("No active salary structure assigned");

    const postRes = await reqHttp(app, "POST", "/api/me/ewa/drawdown", { requestedAmountInr: 1500 });
    expect(postRes.status).toBe(400);
    expect(postRes.body.error).toContain("No active salary structure assigned");
  });

  it("uses real attendance count (never fabricates elapsed calendar days) and active EmployeeSalaryAssignment", async () => {
    mockState.user = { userId: "u-emp-paid", tenantId: "t1", email: "devon@acme.com", roles: ["employee"] };
    mockState.activeSalaryAssignment = { id: "asg-1", ctcMonthly: 60000 };
    mockState.attendanceCount = 0;

    const app = buildApp("/api/me/ewa", meEwaRouter);

    // 0 worked days -> must NOT fabricate elapsed days!
    const zeroDaysRes = await reqHttp(app, "GET", "/api/me/ewa/my-ewa");
    expect(zeroDaysRes.status).toBe(200);
    expect(zeroDaysRes.body.eligibility.daysWorkedSoFar).toBe(0);
    expect(zeroDaysRes.body.eligibility.eligible).toBe(false);
    expect(zeroDaysRes.body.eligibility.maxEligibleInr).toBe(0);

    // 15 worked days on ₹60,000 -> accrued ₹30,000, max 50% = ₹15,000
    mockState.attendanceCount = 15;
    const validRes = await reqHttp(app, "GET", "/api/me/ewa/my-ewa");
    expect(validRes.status).toBe(200);
    expect(validRes.body.eligibility.daysWorkedSoFar).toBe(15);
    expect(validRes.body.eligibility.earnedWageAccruedInr).toBe(30000);
    expect(validRes.body.eligibility.maxEligibleInr).toBe(15000);
    expect(validRes.body.eligibility.eligible).toBe(true);
  });
});

// ===========================================================================
// 4. UNPUBLISHED PAYSLIP LOCKS (M-P0-08)
// ===========================================================================
describe("Phase 0 Unpublished Payslip PDF/Excel & Detail Locks (M-P0-08)", () => {
  beforeEach(() => {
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

  it("blocks non-HR employee from downloading unpublished PDF/Excel on /me/payroll/payslips/:id", async () => {
    mockState.user = { userId: "u-emp-unpaid", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };
    const app = buildApp("/api/v1/me/payroll", mePayrollRouter);

    const draftPdf = await reqHttp(app, "GET", "/api/v1/me/payroll/payslips/ps-draft/download/pdf");
    expect(draftPdf.status).toBe(404);

    const draftExcel = await reqHttp(app, "GET", "/api/v1/me/payroll/payslips/ps-draft/download/excel");
    expect(draftExcel.status).toBe(404);

    const pubPdf = await reqHttp(app, "GET", "/api/v1/me/payroll/payslips/ps-published/download/pdf");
    expect(pubPdf.status).toBe(200);
    expect(pubPdf.raw.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("blocks non-HR employee from viewing unpublished payslip detail on /payroll/suite & /payroll/payslips", async () => {
    mockState.user = { userId: "u-emp-unpaid", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"], permissions: [] };

    const paydeskApp = buildApp("/api/payroll/suite", paydeskPayrollRouter);
    const draftDetail = await reqHttp(paydeskApp, "GET", "/api/payroll/suite/payslips/ps-draft/detail");
    expect(draftDetail.status).toBe(404);

    const pubDetail = await reqHttp(paydeskApp, "GET", "/api/payroll/suite/payslips/ps-published/detail");
    expect(pubDetail.status).toBe(200);

    const legacyApp = buildApp("/api/payroll", payrollRouter);
    const listRes = await reqHttp(legacyApp, "GET", "/api/payroll/payslips");
    expect(listRes.status).toBe(200);
    expect(mockState.lastPayslipsFindManyWhere?.isPublished).toBe(true);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].id).toBe("ps-published");

    const singleDraftRes = await reqHttp(legacyApp, "GET", "/api/payroll/payslips/ps-draft");
    expect(singleDraftRes.status).toBe(404);
  });
});

// ===========================================================================
// 5. TAX NORMALIZATION, EXEMPTION INTEGRITY & STATUTORY PDF REGIME (M-P0-15)
// ===========================================================================
describe("Phase 0 Tax Declarations & Statutory Forms (M-P0-15)", () => {
  it("normalizes short FY 2026-27 and maps canonical totalDeductionClaimed / totalDeductionApproved", async () => {
    const app = buildApp("/api/v1/hr/payroll", hrPayrollRouter);
    const res = await reqHttp(app, "GET", "/api/v1/hr/payroll/tax/declarations?financialYear=2026-27");
    expect(res.status).toBe(200);
    expect(mockState.lastTaxFindManyWhere.financialYear).toEqual({ in: ["2026-2027", "2026-27"] });
    expect(res.body.declarations[0].totalDeductionClaimed).toBe(65000);
    expect(res.body.declarations[0].totalDeclared).toBe(65000);
    expect(res.body.declarations[0].totalDeductionApproved).toBe(50000);
    expect(res.body.declarations[0].totalApproved).toBe(50000);
  });

  it("never writes otherExemptions into taxable otherIncome on POST /tax/declarations", async () => {
    const app = buildApp("/api/v1/hr/payroll", hrPayrollRouter);
    const res = await reqHttp(app, "POST", "/api/v1/hr/payroll/tax/declarations", {
      employeeId: "emp-1",
      financialYear: "2026-27",
      regime: "old",
      section80c: 50000,
      section80d: 15000,
      hraExemption: 20000,
      otherExemptions: 10000,
    });
    expect(res.status).toBe(201);
    const saved = mockState.createdTaxDeclarations[0];
    expect(saved.financialYear).toBe("2026-2027");
    expect(Number(saved.otherIncome)).toBe(0); // NEVER populated from otherExemptions!
    expect(Number(saved.totalDeductionClaimed)).toBe(95000);
  });

  it("prints saved OLD taxRegime accurately in FORM_12BB & FORM_16 statutory PDFs", async () => {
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
    const app = buildApp("/api/v1/me/payroll", mePayrollRouter);
    const res = await reqHttp(app, "GET", "/api/v1/me/payroll/statutory-forms/FORM_12BB/download");
    expect(res.status).toBe(200);
    const pdfText = extractPdfText(res.raw);
    expect(pdfText).toContain("Declared Tax Regime: OLD (2026-2027)");
    expect(pdfText).not.toContain("Declared Tax Regime: NEW");
  });
});

// ===========================================================================
// 6. LOAN DELETE & EMI SCHEDULE GENERATION (M-P0-19)
// ===========================================================================
describe("Phase 0 Loan Delete & Auto EMI Installment Generation (M-P0-19)", () => {
  it("deletes loan via tx.loanInstallment without crashing on nonexistent loanRepaymentSchedule", async () => {
    mockState.employeeLoans = [
      { id: "loan-1", tenantId: "t1", employeeId: "emp-1", principal: 12000, tenureMonths: 4, monthlyEmi: 3000, deductionStartMonth: "2026-11", status: "pending" },
    ];
    const app = buildApp("/api/v1/hr/payroll", hrPayrollRouter);
    const res = await reqHttp(app, "DELETE", "/api/v1/hr/payroll/loans/loan-1");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(mockState.deletedLoanInstallmentQueries).toHaveLength(1);
    expect(mockState.deletedLoanInstallmentQueries[0]).toEqual({ where: { loanId: "loan-1", tenantId: "t1" } });
  });

  it("auto-generates monthly LoanInstallment schedule on HR activation when none exist yet", async () => {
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

    const app = buildApp("/api/v1/hr/payroll", hrPayrollRouter);
    const res = await reqHttp(app, "PATCH", "/api/v1/hr/payroll/loans/loan-2", { status: "active" });
    expect(res.status).toBe(200);
    expect(mockState.createdInstallments).toHaveLength(4);
    expect(mockState.createdInstallments.map((i) => `${i.periodYear}-${String(i.periodMonth).padStart(2, "0")}`)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);

    // Subsequent PATCH when installments already exist must not duplicate them
    mockState.existingInstallmentCount = 4;
    await reqHttp(app, "PATCH", "/api/v1/hr/payroll/loans/loan-2", { status: "active" });
    expect(mockState.createdInstallments).toHaveLength(4);
  });
});

// ===========================================================================
// 7. PAYDESK 26 BROKEN HREFS REMEDIATION (M-P0-38)
// ===========================================================================
describe("Phase 0 Paydesk Href Prefixing & Route Verification (M-P0-38)", () => {
  it("prefixes every globalSearch and onboardingChecklist href with valid existing /hr/payroll/* routes", async () => {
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

    const hrPayrollActor = {
      userId: "hr-admin-1",
      roles: ["payroll_admin", "hr_admin"],
      permissions: ["hrm.payroll.view", "hrm.employees.view"],
    };
    const [searchRes, searchFnf, searchShift, searchTreasury, searchGl, searchSim, searchGuard, checklistRes] = await Promise.all([
      PaydeskPayrollService.globalSearch("t1", "", "all", hrPayrollActor),
      PaydeskPayrollService.globalSearch("t1", "fnf", "actions", hrPayrollActor),
      PaydeskPayrollService.globalSearch("t1", "shift", "actions", hrPayrollActor),
      PaydeskPayrollService.globalSearch("t1", "treasury", "actions", hrPayrollActor),
      PaydeskPayrollService.globalSearch("t1", "ledger", "actions", hrPayrollActor),
      PaydeskPayrollService.globalSearch("t1", "simulator", "actions", hrPayrollActor),
      PaydeskPayrollService.globalSearch("t1", "guardrails", "actions", hrPayrollActor),
      PaydeskPayrollService.getOnboardingChecklist("t1"),
    ]);

    const allHrefs = Array.from(
      new Set<string>([
        ...searchRes.actions.map((x: any) => x.href),
        ...searchFnf.actions.map((x: any) => x.href),
        ...searchShift.actions.map((x: any) => x.href),
        ...searchTreasury.actions.map((x: any) => x.href),
        ...searchGl.actions.map((x: any) => x.href),
        ...searchSim.actions.map((x: any) => x.href),
        ...searchGuard.actions.map((x: any) => x.href),
        ...searchRes.employees.map((x: any) => x.href),
        ...searchRes.runs.map((x: any) => x.href),
        ...searchRes.payslips.map((x: any) => x.href),
        ...searchRes.loans.map((x: any) => x.href),
        ...searchRes.expenses.map((x: any) => x.href),
        ...searchRes.contractors.map((x: any) => x.href),
        ...checklistRes.steps.map((x: any) => x.href),
      ])
    );

    // Every single unique Paydesk action, entity & onboarding href is verified!
    expect(allHrefs.length).toBeGreaterThanOrEqual(20);
    const cmsPayrollRoot = path.resolve(__dirname, "../../../CMS/src/app/(workspace)");

    for (const href of allHrefs) {
      expect(href.startsWith("/hr/payroll/")).toBe(true);
      expect(href.startsWith("/payroll/")).toBe(false);

      const cleanPath = href.split("?")[0];
      const directPage = path.join(cmsPayrollRoot, cleanPath, "page.tsx");
      const dynamicRunPage = cleanPath.startsWith("/hr/payroll/runs/")
        ? path.join(cmsPayrollRoot, "hr/payroll/runs/[id]/page.tsx")
        : null;
      const exists = fs.existsSync(directPage) || Boolean(dynamicRunPage && fs.existsSync(dynamicRunPage));
      expect(exists, `Expected CMS page to exist for href: ${href}`).toBe(true);
    }
  });
});
