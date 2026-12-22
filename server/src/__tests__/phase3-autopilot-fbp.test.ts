import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";
import fs from "fs";
import path from "path";

const { mockDb, mockState, mockAuditLog } = vi.hoisted(() => {
  const state: {
    user: any;
    settingsStore: Map<string, any>;
    runs: any[];
    payslips: any[];
    bankAccounts: any[];
    employees: any[];
    salaryAssignments: any[];
    arrearEntries: any[];
  } = {
    user: { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] },
    settingsStore: new Map(),
    runs: [],
    payslips: [],
    bankAccounts: [],
    employees: [],
    salaryAssignments: [],
    arrearEntries: [],
  };

  const auditLogMock = vi.fn(async () => ({ id: "aud-1" }));

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const key = `${where?.scopeId || "t1"}:${where?.key || ""}`;
        return state.settingsStore.get(key) || null;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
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
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.id) {
          return state.runs.find((r) => r.id === where.id && (!where.tenantId || r.tenantId === where.tenantId)) || null;
        }
        return state.runs.find((r) => !where?.tenantId || r.tenantId === where.tenantId) || null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return state.runs.filter((r) => {
          if (where?.tenantId && r.tenantId !== where.tenantId) return false;
          if (where?.id?.not && r.id === where.id.not) return false;
          if (where?.periodMonth !== undefined && r.periodMonth !== where.periodMonth) return false;
          if (where?.periodYear !== undefined && r.periodYear !== where.periodYear) return false;
          if (where?.OR) {
            const matched = where.OR.some((clause: any) => {
              if (clause.isPublished === true) return r.isPublished === true;
              if (clause.status?.in) return clause.status.in.includes(r.status);
              return false;
            });
            if (!matched) return false;
          }
          return true;
        });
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
          if (where?.payrollRunId && p.payrollRunId !== where.payrollRunId) return false;
          if (where?.employeeId && p.employeeId !== where.employeeId) return false;
          if (where?.isPublished === true && !p.isPublished) return false;
          return true;
        });
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          state.payslips.find((p) => {
            if (where?.tenantId && p.tenantId !== where.tenantId) return false;
            if (where?.employeeId && p.employeeId !== where.employeeId) return false;
            if (where?.isPublished === true && !p.isPublished) return false;
            return true;
          }) || null
        );
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.payslips.findIndex((p) => p.id === where.id);
        const updated = idx >= 0 ? { ...state.payslips[idx], ...data } : { id: where.id, ...data };
        if (idx >= 0) state.payslips[idx] = updated;
        return updated;
      }),
    },
    payrollArrearEntry: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `arr-${state.arrearEntries.length + 1}`, ...data };
        state.arrearEntries.push(row);
        return row;
      }),
    },
    companyBankAccount: {
      findMany: vi.fn(async ({ where }: any) =>
        state.bankAccounts.filter((a) => !where?.tenantId || a.tenantId === where.tenantId)
      ),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          state.employees.find((e) => {
            if (where?.tenantId && e.tenantId !== where.tenantId) return false;
            if (where?.id && e.id === where.id) return true;
            if (where?.userId && e.userId === where.userId) return true;
            if (where?.email?.equals && String(e.email).toLowerCase() === String(where.email.equals).toLowerCase()) {
              return true;
            }
            return false;
          }) || null
        );
      }),
    },
    employeeSalaryAssignment: {
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          state.salaryAssignments.find(
            (a) =>
              (!where?.tenantId || a.tenantId === where.tenantId) &&
              (!where?.employeeId || a.employeeId === where.employeeId) &&
              (where?.isCurrent === undefined || a.isCurrent === where.isCurrent)
          ) || null
        );
      }),
    },
  };

  return { mockDb: dbOps, mockState: state, mockAuditLog: auditLogMock };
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
vi.mock("../services/audit.service", () => ({ AuditService: { log: mockAuditLog } }));
vi.mock("../services/outbox.service", () => ({ OutboxService: { createEvent: vi.fn(async () => {}) } }));
vi.mock("../services/statutory-rule-registry.service", () => ({
  StatutoryRuleRegistryService: { listRules: vi.fn(async () => []) },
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
import { computePaycheckSplitPreview } from "../services/payroll-phase3.service";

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
): Promise<{ status: number; json: any }> {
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
            const text = Buffer.concat(chunks).toString("utf8");
            let parsed: any = null;
            try {
              parsed = JSON.parse(text);
            } catch {
              parsed = text;
            }
            server.close(() => resolve({ status: res.statusCode || 0, json: parsed }));
          });
        }
      );
      req.on("error", (err) => server.close(() => reject(err)));
      if (payload) req.write(payload);
      req.end();
    });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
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

describe("Phase 3 Track 2: AutoPilot 24h Window, Delta Recalc, FBP & Multi-Bank Split", () => {
  // -------------------------------------------------------------------------
  // 1. TRUE ZERO-TOUCH AUTOPILOT PAYROLL WITH 24-HOUR CANCEL SAFETY WINDOW
  // -------------------------------------------------------------------------
  describe("1. Zero-Touch AutoPilot Payroll (24h Safety Window)", () => {
    it("persists AutoPilot config, blocks on variance > maxVariancePct or low liquidity, arms 24h window when eligible, and halts cleanly on 1-click cancel", async () => {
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
      expect(putCfg.status).toBe(200);
      expect(putCfg.json.config).toMatchObject({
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
      expect(blockedEval.status).toBe(200);
      expect(blockedEval.json.eligible).toBe(false);
      expect(blockedEval.json.status).toBe("BLOCKED");
      expect(blockedEval.json.variancePct).toBe(15);
      expect(blockedEval.json.liquidityOk).toBe(false);
      expect(blockedEval.json.blockers.length).toBe(2);
      expect(blockedEval.json.scheduledDisbursementAt).toBeNull();

      // Fix run net to ₹206,000 (+3% variance <= 5%) and top up liquidity to ₹500,000 -> ELIGIBLE!
      mockState.runs[1].totalNet = 206000;
      mockState.bankAccounts[0].balance = 500000;

      const passEval = await httpReq(app, "POST", "/api/v1/hr/payroll/phase3/autopilot/evaluate", {
        runId: "run-nov",
      });
      expect(passEval.status).toBe(200);
      expect(passEval.json.eligible).toBe(true);
      expect(passEval.json.status).toBe("SCHEDULED_24H_WINDOW");
      expect(passEval.json.variancePct).toBe(3);
      expect(passEval.json.liquidityOk).toBe(true);
      expect(passEval.json.blockers).toEqual([]);
      expect(passEval.json.scheduledDisbursementAt).toBeTruthy();
      expect(passEval.json.cancelWindowEndsAt).toBe(passEval.json.scheduledDisbursementAt);

      // Verify window duration is ~24 hours
      const windowDeltaHours =
        (new Date(passEval.json.cancelWindowEndsAt).getTime() - Date.now()) / 3600_000;
      expect(windowDeltaHours).toBeGreaterThan(23.9);
      expect(windowDeltaHours).toBeLessThanOrEqual(24.1);

      // Immediate 1-click Cancel during 24h safety window
      const cancelRes = await httpReq(app, "POST", "/api/v1/hr/payroll/phase3/autopilot/cancel", {
        runId: "run-nov",
        reason: "Wait for late bonus approval",
      });
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.json.cancelled).toBe(true);
      expect(cancelRes.json.status).toBe("CANCELLED_TO_MANUAL");
      expect(cancelRes.json.revertedTo).toBe("manual_review");
      expect(mockState.runs[1].approvalStatus).toBe("manual_review");
      expect(mockState.runs[1].autopilotEnabled).toBe(false);
      expect(mockAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "AUTOPILOT_CANCELLED_24H_WINDOW",
          entityId: "run-nov",
        })
      );

      // Second cancel when no window is active returns 409
      const secondCancel = await httpReq(app, "POST", "/api/v1/hr/payroll/phase3/autopilot/cancel", {
        runId: "run-nov",
      });
      expect(secondCancel.status).toBe(409);
    });
  });

  // -------------------------------------------------------------------------
  // 2. EMPLOYEE-LEVEL POST-CUTOFF DELTA PROCESSING (DARWINBOX PATTERN)
  // -------------------------------------------------------------------------
  describe("2. Post-Cutoff Employee-Level Delta Processing", () => {
    it("recalculates a SINGLE employee in-place without resetting PayrollRun to draft, computes exact diffs, updates run totals & logs trail", async () => {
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

      expect(deltaRes.status).toBe(200);
      expect(deltaRes.json.mode).toBe("IN_PLACE_PAYSLIP_UPDATE");
      // PayrollRun status MUST NOT reset to draft!
      expect(mockState.runs[0].status).toBe("processing");
      expect(mockState.runs[0].approvalStatus).toBe("under_review");
      expect(deltaRes.json.runStatusPreserved).toBe("processing");

      // Exact gross delta = +23,000
      expect(deltaRes.json.diff.grossDelta).toBe(23000);
      expect(deltaRes.json.diff.netDelta).toBe(
        Math.round((deltaRes.json.diff.grossDelta - deltaRes.json.diff.deductionsDelta) * 100) / 100
      );

      // ONLY emp-1 payslip updated; emp-2 payslip completely untouched!
      expect(Number(mockState.payslips[0].grossSalary)).toBe(123000);
      expect(Number(mockState.payslips[1].grossSalary)).toBe(80000);
      expect(Number(mockState.runs[0].totalAmount)).toBe(203000);

      // Audit trail persisted & readable via GET /runs/:runId/deltas
      const trailRes = await httpReq(app, "GET", "/api/v1/hr/payroll/phase3/runs/run-dec/deltas");
      expect(trailRes.status).toBe(200);
      expect(trailRes.json.count).toBe(1);
      expect(trailRes.json.deltas[0].employeeId).toBe("emp-1");
      expect(trailRes.json.deltas[0].diff.grossDelta).toBe(23000);
    });

    it("records a structured Carry-Forward Arrear Delta without mutating payslips on an already-published run", async () => {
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

      expect(cfRes.status).toBe(200);
      expect(cfRes.json.mode).toBe("CARRY_FORWARD_ARREAR");
      expect(cfRes.json.payslipImmutable).toBe(true);
      expect(cfRes.json.carryForwardPeriod).toEqual({
        periodMonth: 1,
        periodYear: 2027,
        label: "2027-01",
      });
      expect(cfRes.json.diff.grossDelta).toBeGreaterThan(0);
      expect(cfRes.json.diff.netDelta).toBeGreaterThan(0);

      // Published payslip MUST NOT have been mutated!
      expect(mockDb.payslip.update).not.toHaveBeenCalled();
      expect(Number(mockState.payslips[0].grossSalary)).toBe(100000);
      // Carry-forward PayrollArrearEntry MUST be created
      expect(mockState.arrearEntries.length).toBe(1);
      expect(mockState.arrearEntries[0].sourceType).toBe("post_cutoff_delta");
      expect(mockState.arrearEntries[0].status).toBe("pending");
    });
  });

  // -------------------------------------------------------------------------
  // 3. FLEXIBLE BENEFIT PLAN (FBP) — ENVELOPE, DECLARATIONS & CLAIMS
  // -------------------------------------------------------------------------
  describe("3. Flexible Benefit Plan (FBP) — Envelope, Cap Enforcement & Claims", () => {
    it("enforces per-component caps & annual FBP envelope, blocks over-claims, and processes HR claim approval", async () => {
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
      expect(hrCfg.status).toBe(200);
      expect(hrCfg.json.config.components.length).toBe(6);

      // Switch to Employee persona
      mockState.user = { userId: "u-emp", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };

      const empGet = await httpReq(app, "GET", "/api/v1/me/payroll/phase3/fbp");
      expect(empGet.status).toBe(200);
      expect(empGet.json.envelope.annualEnvelope).toBe(100000);

      // Reject exceeding single component cap (FUEL = 35,000 > 28,800)
      const capFail = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/fbp/declaration", {
        allocations: [{ componentCode: "FUEL", annualAmount: 35000 }],
      });
      expect(capFail.status).toBe(400);
      expect(capFail.json.code).toBe("FBP_COMPONENT_CAP_EXCEEDED");

      // Reject sum exceeding total annual envelope (60k + 36k + 24k = 120k > 100k)
      const envFail = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/fbp/declaration", {
        allocations: [
          { componentCode: "LTA", annualAmount: 60000 },
          { componentCode: "GADGET_ALLOWANCE", annualAmount: 36000 },
          { componentCode: "TELECOM", annualAmount: 24000 },
        ],
      });
      expect(envFail.status).toBe(400);
      expect(envFail.json.code).toBe("FBP_ENVELOPE_EXCEEDED");

      // Valid declaration summing to ₹90,000 <= ₹1,00,000
      const validDecl = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/fbp/declaration", {
        allocations: [
          { componentCode: "FUEL", annualAmount: 24000 },
          { componentCode: "MEAL_VOUCHER", annualAmount: 26400 },
          { componentCode: "TELECOM", annualAmount: 18000 },
          { componentCode: "GADGET_ALLOWANCE", annualAmount: 21600 },
        ],
      });
      expect(validDecl.status).toBe(200);
      expect(validDecl.json.envelope.totalDeclared).toBe(90000);
      expect(validDecl.json.envelope.remainingUnallocated).toBe(10000);

      // Submit valid monthly FUEL claim (₹4,000)
      const claimRes = await httpReq(app, "POST", "/api/v1/me/payroll/phase3/fbp/claims", {
        componentCode: "FUEL",
        amount: 4000,
        billNumber: "BPCL-8821",
        receiptUrl: "/uploads/fbp/bpcl-8821.pdf",
      });
      expect(claimRes.status).toBe(201);
      expect(claimRes.json.claim.status).toBe("pending");
      expect(claimRes.json.remainingBalance).toBe(20000);

      // Reject over-claiming beyond remaining ₹20,000 balance
      const overClaim = await httpReq(app, "POST", "/api/v1/me/payroll/phase3/fbp/claims", {
        componentCode: "FUEL",
        amount: 21000,
        billNumber: "BPCL-9999",
      });
      expect(overClaim.status).toBe(400);
      expect(overClaim.json.code).toBe("FBP_BALANCE_EXCEEDED");

      // Switch to HR Admin and approve claim
      mockState.user = { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] };
      const approveRes = await httpReq(
        app,
        "PATCH",
        `/api/v1/hr/payroll/phase3/fbp/claims/${claimRes.json.claim.id}`,
        { status: "approved", approvedAmount: 4000, reviewNotes: "Verified fuel bill" }
      );
      expect(approveRes.status).toBe(200);
      expect(approveRes.json.claim.status).toBe("approved");
      expect(approveRes.json.claim.approvedAmount).toBe(4000);
    });
  });

  // -------------------------------------------------------------------------
  // 4. MULTI-BANK PAYCHECK SPLITTING (GUSTO / RIPPLING PATTERN)
  // -------------------------------------------------------------------------
  describe("4. Multi-Bank Paycheck Splitting (Validation, IFSC, Masking & Math)", () => {
    it("computes exact rupee payouts for 3-way percentage splits and fixed+remainder splits with zero drift", () => {
      const pctPreview = computePaycheckSplitPreview(100000, [
        { id: "1", accountHolder: "Sarah", bankName: "HDFC", accountNumber: "111122223333", ifsc: "HDFC0001234", splitType: "percentage", value: 50, isPrimary: true },
        { id: "2", accountHolder: "Sarah", bankName: "ICICI", accountNumber: "444455556666", ifsc: "ICIC0000456", splitType: "percentage", value: 33.33, isPrimary: false },
        { id: "3", accountHolder: "Sarah", bankName: "SBI", accountNumber: "777788889999", ifsc: "SBIN0007890", splitType: "percentage", value: 16.67, isPrimary: false },
      ]);
      expect(pctPreview.totalAllocated).toBe(100000);
      expect(pctPreview.unallocatedRemainder).toBe(0);
      expect(pctPreview.payouts[0].payoutAmount).toBe(50000);
      expect(pctPreview.payouts[1].payoutAmount).toBe(33330);
      expect(pctPreview.payouts[2].payoutAmount).toBe(16670);
      expect(pctPreview.payouts[0].accountNumberMasked).toBe("XXXX3333");

      const fixedPreview = computePaycheckSplitPreview(95000, [
        { id: "1", accountHolder: "Sarah", bankName: "HDFC", accountNumber: "111122223333", ifsc: "HDFC0001234", splitType: "fixed", value: 0, isPrimary: true },
        { id: "2", accountHolder: "Sarah", bankName: "ICICI", accountNumber: "444455556666", ifsc: "ICIC0000456", splitType: "fixed", value: 25000, isPrimary: false },
        { id: "3", accountHolder: "Sarah", bankName: "SBI", accountNumber: "777788889999", ifsc: "SBIN0007890", splitType: "fixed", value: 15000, isPrimary: false },
      ]);
      expect(fixedPreview.totalAllocated).toBe(95000);
      expect(fixedPreview.payouts[0].payoutAmount).toBe(55000); // exact remainder to primary!
      expect(fixedPreview.payouts[1].payoutAmount).toBe(25000);
      expect(fixedPreview.payouts[2].payoutAmount).toBe(15000);
    });

    it("enforces max 3 accounts, IFSC regex, 100% sum, non-negative amounts, and masks accountNumber on employee & HR read views", async () => {
      const app = makeApp();
      mockState.user = { userId: "u-emp", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };

      // Invalid IFSC (5th character is '1' instead of '0')
      const badIfsc = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
        splits: [
          { accountHolder: "Sarah", bankName: "HDFC", accountNumber: "50100012345678", ifsc: "HDFC1001234", splitType: "percentage", value: 100, isPrimary: true },
        ],
      });
      expect(badIfsc.status).toBe(400);
      expect(badIfsc.json.code).toBe("INVALID_IFSC");

      // Percentages sum != 100 (70 + 20 = 90)
      const badSum = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
        splits: [
          { accountHolder: "Sarah", bankName: "HDFC", accountNumber: "50100012345678", ifsc: "HDFC0001234", splitType: "percentage", value: 70, isPrimary: true },
          { accountHolder: "Sarah", bankName: "ICICI", accountNumber: "00990087654321", ifsc: "ICIC0000456", splitType: "percentage", value: 20, isPrimary: false },
        ],
      });
      expect(badSum.status).toBe(400);
      expect(badSum.json.code).toBe("PERCENTAGE_SUM_INVALID");

      // More than 3 accounts -> 400
      const tooMany = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
        splits: [
          { accountHolder: "Sarah", bankName: "HDFC", accountNumber: "10000001", ifsc: "HDFC0001234", splitType: "percentage", value: 40, isPrimary: true },
          { accountHolder: "Sarah", bankName: "ICICI", accountNumber: "10000002", ifsc: "ICIC0000456", splitType: "percentage", value: 20, isPrimary: false },
          { accountHolder: "Sarah", bankName: "SBI", accountNumber: "10000003", ifsc: "SBIN0007890", splitType: "percentage", value: 20, isPrimary: false },
          { accountHolder: "Sarah", bankName: "AXIS", accountNumber: "10000004", ifsc: "UTIB0001122", splitType: "percentage", value: 20, isPrimary: false },
        ],
      });
      expect(tooMany.status).toBe(400);
      expect(tooMany.json.code).toBe("BANK_SPLITS_MAX_EXCEEDED");

      // Negative amount -> 400
      const negVal = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
        splits: [
          { accountHolder: "Sarah", bankName: "HDFC", accountNumber: "50100012345678", ifsc: "HDFC0001234", splitType: "fixed", value: 0, isPrimary: true },
          { accountHolder: "Sarah", bankName: "ICICI", accountNumber: "00990087654321", ifsc: "ICIC0000456", splitType: "fixed", value: -5000, isPrimary: false },
        ],
      });
      expect(negVal.status).toBe(400);
      expect(negVal.json.code).toBe("NEGATIVE_SPLIT_VALUE");

      // Valid 2-bank split (70% / 30%) -> persists & masks accountNumber strictly as XXXX1234
      const saveOk = await httpReq(app, "PUT", "/api/v1/me/payroll/phase3/bank-splits", {
        splits: [
          { accountHolder: "Sarah Connor", bankName: "HDFC Bank", accountNumber: "50100099881234", ifsc: "HDFC0001234", splitType: "percentage", value: 70, isPrimary: true },
          { accountHolder: "Sarah Connor", bankName: "ICICI Bank", accountNumber: "00990088775678", ifsc: "ICIC0000456", splitType: "percentage", value: 30, isPrimary: false },
        ],
      });
      expect(saveOk.status).toBe(200);
      expect(saveOk.json.splits[0].accountNumber).toBe("XXXX1234");
      expect(saveOk.json.splits[1].accountNumber).toBe("XXXX5678");
      expect(JSON.stringify(saveOk.json)).not.toContain("50100099881234");
      expect(JSON.stringify(saveOk.json)).not.toContain("00990088775678");

      // HR Admin read view also masks account numbers strictly
      mockState.user = { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["hr_admin"] };
      const hrView = await httpReq(app, "GET", "/api/v1/hr/payroll/phase3/bank-splits/emp-1");
      expect(hrView.status).toBe(200);
      expect(hrView.json.splits.length).toBe(2);
      expect(hrView.json.splits[0].accountNumber).toBe("XXXX1234");
      expect(hrView.json.splits[1].accountNumber).toBe("XXXX5678");
    });
  });

  // -------------------------------------------------------------------------
  // 5. STRICT RBAC (403 FOR EMPLOYEE ON ALL HR PHASE 3 ROUTES) & UI HUB CHECK
  // -------------------------------------------------------------------------
  describe("5. RBAC Enforcement & Lazy Hub Invariants", () => {
    it("returns 403 Forbidden when an employee calls any HR Phase 3 route", async () => {
      const app = makeApp();
      mockState.user = { userId: "u-emp", tenantId: "t1", email: "sarah@acme.com", roles: ["employee"] };

      const hrEndpoints: Array<[string, string, any?]> = [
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
        expect(res.status, `Expected 403 for employee on ${method} ${url}, got ${res.status}`).toBe(403);
      }
    });

    it("keeps all HR & ESS Payroll hub page.tsx files < 250 LOC with lazy next/dynamic tabs", () => {
      const hrBase = path.resolve(__dirname, "../../../CMS/src/app/(workspace)/hr/payroll");
      const meBase = path.resolve(__dirname, "../../../CMS/src/app/(workspace)/me/payroll");
      const hubs = [
        path.join(hrBase, "page.tsx"),
        path.join(hrBase, "people", "page.tsx"),
        path.join(hrBase, "compliance", "page.tsx"),
        path.join(hrBase, "settings", "page.tsx"),
        path.join(meBase, "page.tsx"),
      ];

      for (const file of hubs) {
        const src = fs.readFileSync(file, "utf8");
        const lines = src.split(/\r?\n/).length;
        expect(lines, `${file} exceeds 250 LOC (${lines})`).toBeLessThan(250);
        expect(src).toContain("next/dynamic");
        expect(src).toContain("ssr: false");
      }
    });
  });
});
