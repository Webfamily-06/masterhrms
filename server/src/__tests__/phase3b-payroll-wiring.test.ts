import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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
    snapshots: any[];
    bankAccounts: any[];
    employees: any[];
    batches: any[];
    batchItems: any[];
    journalEntries: any[];
  } = {
    user: { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["payroll_admin", "hr_admin"] },
    settingsStore: new Map(),
    runs: [],
    payslips: [],
    snapshots: [],
    bankAccounts: [],
    employees: [],
    batches: [],
    batchItems: [],
    journalEntries: [],
  };

  const auditLogMock = vi.fn(async () => ({ id: "aud-1" }));

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $executeRawUnsafe: vi.fn(async () => 1),
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const key = `${where?.scopeId || "t1"}:${where?.key || ""}`;
        return state.settingsStore.get(key) || null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const all = Array.from(state.settingsStore.values());
        return all.filter((rec) => {
          if (where?.scope && rec.scope !== where.scope) return false;
          if (where?.scopeId && rec.scopeId !== where.scopeId) return false;
          if (where?.group && rec.group !== where.group) return false;
          if (where?.key) {
            if (typeof where.key === "string" && rec.key !== where.key) return false;
            if (where.key?.in && !where.key.in.includes(rec.key)) return false;
          }
          return true;
        });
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
      findFirst: vi.fn(async ({ where, include }: any) => {
        const found =
          state.runs.find((r) => {
            if (where?.id && r.id !== where.id) return false;
            if (where?.tenantId && r.tenantId !== where.tenantId) return false;
            if (where?.periodMonth !== undefined && r.periodMonth !== where.periodMonth) return false;
            if (where?.periodYear !== undefined && r.periodYear !== where.periodYear) return false;
            return true;
          }) || null;
        if (!found) return null;
        if (include?.payslips) {
          return {
            ...found,
            payslips: state.payslips
              .filter((p) => p.payrollRunId === found.id)
              .map((p) => ({
                ...p,
                employee: p.employee || state.employees.find((e) => e.id === p.employeeId),
              })),
            snapshots: state.snapshots.filter((s) => s.payrollRunId === found.id),
          };
        }
        return found;
      }),
      findUnique: vi.fn(async ({ where, include }: any) => {
        const found = state.runs.find((r) => r.id === where?.id) || null;
        if (!found) return null;
        if (include?.payslips || include?.snapshots) {
          return {
            ...found,
            payslips: state.payslips
              .filter((p) => p.payrollRunId === found.id)
              .map((p) => ({
                ...p,
                employee: p.employee || state.employees.find((e) => e.id === p.employeeId),
              })),
            snapshots: state.snapshots.filter((s) => s.payrollRunId === found.id),
          };
        }
        return found;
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
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (let i = 0; i < state.runs.length; i++) {
          const r = state.runs[i];
          if (where?.id && r.id !== where.id) continue;
          if (where?.tenantId && r.tenantId !== where.tenantId) continue;
          if (where?.approvalStatus && r.approvalStatus !== where.approvalStatus) continue;
          state.runs[i] = { ...r, ...data };
          count++;
        }
        return { count };
      }),
    },
    payslip: {
      deleteMany: vi.fn(async ({ where }: any) => {
        const before = state.payslips.length;
        state.payslips = state.payslips.filter((p) => p.payrollRunId !== where?.payrollRunId);
        return { count: before - state.payslips.length };
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `ps-${state.payslips.length + 1}`, ...data };
        state.payslips.push(rec);
        return rec;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return state.payslips.filter((p) => {
          if (where?.tenantId && p.tenantId !== where.tenantId) return false;
          if (where?.payrollRunId && p.payrollRunId !== where.payrollRunId) return false;
          if (where?.employeeId && p.employeeId !== where.employeeId) return false;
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
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const p of state.payslips) {
          if (where?.payrollRunId && p.payrollRunId !== where.payrollRunId) continue;
          if (where?.tenantId && p.tenantId !== where.tenantId) continue;
          Object.assign(p, data);
          count++;
        }
        return { count };
      }),
    },
    payrollSnapshot: {
      deleteMany: vi.fn(async ({ where }: any) => {
        const before = state.snapshots.length;
        state.snapshots = state.snapshots.filter((s) => s.payrollRunId !== where?.payrollRunId);
        return { count: before - state.snapshots.length };
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `snap-${state.snapshots.length + 1}`, ...data };
        state.snapshots.push(rec);
        return rec;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const s of state.snapshots) {
          if (where?.payrollRunId && s.payrollRunId !== where.payrollRunId) continue;
          Object.assign(s, data);
          count++;
        }
        return { count };
      }),
      count: vi.fn(async () => 0),
    },
    employee: {
      findMany: vi.fn(async ({ where }: any) => {
        return state.employees.filter((e) => !where?.tenantId || e.tenantId === where.tenantId);
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          state.employees.find((e) => {
            if (where?.tenantId && e.tenantId !== where.tenantId) return false;
            if (where?.id && e.id === where.id) return true;
            return false;
          }) || null
        );
      }),
    },
    employeeSalaryAssignment: {
      findFirst: vi.fn(async () => null),
    },
    companyBankAccount: {
      findMany: vi.fn(async ({ where }: any) =>
        state.bankAccounts.filter((a) => !where?.tenantId || a.tenantId === where.tenantId)
      ),
    },
    employeeLoan: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    expenseClaim: { findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 0 })) },
    leaveEncashmentRequest: { findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 0 })) },
    payrollVariableInput: { findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 0 })) },
    ewaPolicyConfig: { findUnique: vi.fn(async () => null) },
    ewaDrawdownRequest: { findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 0 })) },
    shiftAllowanceRule: { findMany: vi.fn(async () => []) },
    shiftRoster: { findMany: vi.fn(async () => []) },
    statutoryRule: { findMany: vi.fn(async () => []) },
    payrollArrearEntry: { findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 0 })) },
    journalEntry: { findFirst: vi.fn(async () => state.journalEntries[0] || null) },
    bankDisbursementBatch: {
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `batch-${state.batches.length + 1}`, ...data, createdAt: new Date() };
        state.batches.push(rec);
        return rec;
      }),
      findFirst: vi.fn(async ({ where, include }: any) => {
        const batch =
          state.batches.find((b) => b.id === where?.id && (!where?.tenantId || b.tenantId === where.tenantId)) ||
          null;
        if (!batch) return null;
        if (include) {
          return {
            ...batch,
            payrollRun: state.runs.find((r) => r.id === batch.payrollRunId) || null,
            items: state.batchItems
              .filter((i) => i.batchId === batch.id)
              .map((i) => {
                const emp = state.employees.find((e) => e.id === i.employeeId);
                return {
                  ...i,
                  employee: emp
                    ? {
                        id: emp.id,
                        employeeCode: emp.employeeCode,
                        firstName: emp.firstName,
                        lastName: emp.lastName,
                        email: emp.email,
                        bankName: emp.bankName,
                      }
                    : {
                        id: i.employeeId,
                        employeeCode: "EMP",
                        firstName: "Emp",
                        lastName: "",
                      },
                };
              }),
          };
        }
        return batch;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.batches.findIndex((b) => b.id === where.id);
        const updated = idx >= 0 ? { ...state.batches[idx], ...data } : { id: where.id, ...data };
        if (idx >= 0) state.batches[idx] = updated;
        return updated;
      }),
    },
    bankDisbursementItem: {
      findMany: vi.fn(async ({ where }: any) => {
        if (where?.batch) {
          const matchingBatchIds = new Set(
            state.batches
              .filter((b) => {
                if (where.batch.tenantId && b.tenantId !== where.batch.tenantId) return false;
                if (where.batch.payrollRunId && b.payrollRunId !== where.batch.payrollRunId) return false;
                if (where.batch.status?.in && !where.batch.status.in.includes(b.status)) return false;
                return true;
              })
              .map((b) => b.id)
          );
          return state.batchItems.filter((i) => matchingBatchIds.has(i.batchId));
        }
        return state.batchItems;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `bi-${state.batchItems.length + 1}`, ...data };
        state.batchItems.push(rec);
        return rec;
      }),
    },
  };

  return { mockDb: dbOps, mockState: state, mockAuditLog: auditLogMock };
});

vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockDb,
  getTenantContext: () => ({ tenantId: mockState.user.tenantId, userId: mockState.user.userId, db: mockDb }),
  runWithTenantContext: (_ctx: any, fn: any) => fn(),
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
vi.mock("../services/ledger-posting.service", () => ({
  autoPostPayrollToLedger: vi.fn(async () => ({ id: "je-1" })),
}));
vi.mock("../services/leave-encashment-compoff.service", () => ({
  LeaveEncashmentCompOffService: { reconcileAndMarkPayrollPaid: vi.fn(async () => undefined) },
}));
vi.mock("../services/contract-billing.service", () => ({
  ContractBillingService: { generateRunBillingManifest: vi.fn(async () => ({ totalHeadcount: 0 })) },
}));
vi.mock("../services/contract-invoice.service", () => ({
  ContractInvoiceService: { generateInvoicesForPayrollRun: vi.fn(async () => ({ invoices: [] })) },
}));

import {
  PayrollPhase3Service,
  updateAutoPilotConfig,
  cancelAutoPilotWindow,
  getAutoPilotConfigAndState,
  getApprovedFbpClaimsForPeriod,
  saveEmployeeBankSplits,
  getEmployeeBankSplitsForPayout,
} from "../services/payroll-phase3.service";
import {
  ManagedScheduler,
  ManagedSchedulerService,
  InMemoryScheduledJobRunStore,
  PAYROLL_AUTOPILOT_SWEEP_JOB_KEY,
  registerPayrollAutopilotSweepJob,
} from "../services/scheduler/managed-scheduler.service";
import { PayrollOrchestratorService } from "../services/payroll-orchestrator.service";
import { BankPayoutService } from "../services/bank-payout.service";
import { bankDisbursementRouter } from "../routes/bank-disbursement.routes";

function makeBankApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/bank-disbursement", bankDisbursementRouter);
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

const createdTempFiles: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  mockState.user = { userId: "u-hr", tenantId: "t1", email: "hr@acme.com", roles: ["payroll_admin", "hr_admin"] };
  mockState.settingsStore.clear();
  mockState.runs = [];
  mockState.payslips = [];
  mockState.snapshots = [];
  mockState.bankAccounts = [];
  mockState.batches = [];
  mockState.batchItems = [];
  mockState.journalEntries = [];
  mockState.employees = [
    {
      id: "emp-1",
      tenantId: "t1",
      employeeCode: "TSV001",
      firstName: "Sarah",
      lastName: "Connor",
      email: "sarah@acme.com",
      status: "active",
      salary: 120000,
      bankName: "HDFC Bank",
      bankAccount: "50100099881234",
      bankIfsc: "HDFC0001234",
      pan: "ABCDE1234F",
      uan: "100123456789",
      state: "KA",
      taxRegime: "new",
      pfEligible: true,
      esiEligible: false,
      ptEligible: true,
      tdsEligible: true,
      salaryAssignments: [],
    },
    {
      id: "emp-2",
      tenantId: "t1",
      employeeCode: "TSV002",
      firstName: "Devon",
      lastName: "Lane",
      email: "devon@acme.com",
      status: "active",
      salary: 80000,
      bankName: "State Bank of India",
      bankAccount: "301234567890",
      bankIfsc: "SBIN0007890",
      pan: "FGHIJ5678K",
      uan: "100987654321",
      state: "MH",
      taxRegime: "new",
      pfEligible: true,
      esiEligible: false,
      ptEligible: true,
      tdsEligible: true,
      salaryAssignments: [],
    },
  ];
});

afterEach(() => {
  while (createdTempFiles.length > 0) {
    const f = createdTempFiles.pop()!;
    try {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      // ignore cleanup error
    }
  }
});

describe("Phase 3B Live Payroll Engine Wiring", () => {
  // =========================================================================
  // 1. AUTOPILOT PAYROLL CRON SWEEP (ARM -> CANCEL SKIP / AUTO-EXECUTE / HALT)
  // =========================================================================
  describe("1. PayrollPhase3Service.runScheduledAutopilotSweep()", () => {
    it("arms SCHEDULED_24H_WINDOW on runDayOfMonth with T-1 notification, waits inside window, and auto-executes after 24h expires", async () => {
      await updateAutoPilotConfig(
        "t1",
        {
          enabled: true,
          runDayOfMonth: 25,
          maxVariancePct: 5,
          requirePositiveLiquidity: true,
          cancelWindowHours: 24,
          notifyEmails: ["cfo@acme.com"],
          autoPublishPayslips: true,
        },
        { actorId: "u-hr", actorEmail: "hr@acme.com" }
      );

      // Baseline Oct run (₹200,000) + current Nov run (₹204,000 = +2% variance <= 5%)
      mockState.runs = [
        {
          id: "run-oct",
          tenantId: "t1",
          periodMonth: 10,
          periodYear: 2026,
          runType: "regular",
          totalNet: 200000,
          employeeCount: 2,
          status: "completed",
          approvalStatus: "CLOSED",
          isPublished: true,
        },
        {
          id: "run-nov",
          tenantId: "t1",
          periodMonth: 11,
          periodYear: 2026,
          runType: "regular",
          totalNet: 204000,
          employeeCount: 2,
          status: "draft",
          approvalStatus: "PREVIEW_READY",
          isPublished: false,
          autopilotEnabled: false,
        },
      ];
      mockState.payslips = [
        {
          id: "ps-nov-1",
          tenantId: "t1",
          payrollRunId: "run-nov",
          employeeId: "emp-1",
          netSalary: 104000,
          status: "draft",
          isPublished: false,
          breakdown: { fbpClaimIds: ["fbp-clm-auto-1"] },
        },
      ];
      mockState.bankAccounts = [
        { id: "ba-1", tenantId: "t1", purpose: "payroll", status: "connected", balance: 500000 },
      ];
      // Seed an approved FBP claim included in run-nov so AutoPilot also marks it paid_in_payroll!
      mockState.settingsStore.set("t1:fbp_claims_2026-2027", {
        scope: "TENANT",
        scopeId: "t1",
        group: "payroll_phase3",
        key: "fbp_claims_2026-2027",
        valueJson: [
          {
            id: "fbp-clm-auto-1",
            tenantId: "t1",
            employeeId: "emp-1",
            employeeCode: "TSV001",
            employeeName: "Sarah Connor",
            financialYear: "2026-2027",
            componentCode: "FUEL",
            componentName: "Fuel",
            claimMonth: 11,
            claimYear: 2026,
            amount: 4000,
            approvedAmount: 4000,
            billNumber: "BPCL-101",
            billDate: "2026-11-10",
            receiptUrl: null,
            notes: "",
            status: "approved",
            reviewerId: "u-hr",
            reviewerEmail: "hr@acme.com",
            reviewNotes: "OK",
            reviewedAt: "2026-11-12T00:00:00Z",
            createdAt: "2026-11-10T00:00:00Z",
          },
        ],
      });

      // Step 0: Day 24 (NOT runDayOfMonth) -> skipped
      const day24 = new Date("2026-11-24T09:00:00.000Z");
      const sweep24 = await PayrollPhase3Service.runScheduledAutopilotSweep(day24);
      expect(sweep24.armed).toHaveLength(0);
      expect(sweep24.executed).toHaveLength(0);
      expect(sweep24.skipped[0]?.reason).toContain("NOT_RUN_DAY");

      // Step 1: Day 25 (runDayOfMonth) -> arms SCHEDULED_24H_WINDOW & logs T-1 notification
      const day25 = new Date("2026-11-25T09:00:00.000Z");
      const sweep25 = await PayrollPhase3Service.runScheduledAutopilotSweep(day25);
      expect(sweep25.enabledTenantCount).toBe(1);
      expect(sweep25.armed).toHaveLength(1);
      expect(sweep25.armed[0]).toMatchObject({
        tenantId: "t1",
        runId: "run-nov",
        cancelWindowEndsAt: "2026-11-26T09:00:00.000Z",
        notifyEmails: ["cfo@acme.com"],
      });
      expect(mockAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "AUTOPILOT_T_MINUS_1_NOTIFICATION_SENT",
          entityId: "run-nov",
        })
      );

      // Step 2: 12 hours later -> still waiting inside 24h safety window!
      const plus12h = new Date("2026-11-25T21:00:00.000Z");
      const sweep12h = await PayrollPhase3Service.runScheduledAutopilotSweep(plus12h);
      expect(sweep12h.waiting).toHaveLength(1);
      expect(sweep12h.executed).toHaveLength(0);
      expect(mockState.runs[1].isPublished).toBe(false);

      // Step 3: 24h+1m later -> window expired & clean -> auto-finalizes & publishes!
      const plus24h = new Date("2026-11-26T09:01:00.000Z");
      const sweepExec = await PayrollPhase3Service.runScheduledAutopilotSweep(plus24h);
      expect(sweepExec.executed).toHaveLength(1);
      expect(sweepExec.executed[0]).toMatchObject({
        tenantId: "t1",
        runId: "run-nov",
        autopilotExecutedAt: "2026-11-26T09:01:00.000Z",
        totalNet: 204000,
        fbpClaimsMarkedPaid: 1,
      });

      // Verify PayrollRun transitioned cleanly & marked autopilotExecutedAt + AuditLog
      expect(mockState.runs[1].status).toBe("completed");
      expect(mockState.runs[1].approvalStatus).toBe("CLOSED");
      expect(mockState.runs[1].isPublished).toBe(true);
      expect(mockState.runs[1].varianceSummary.autopilotExecutedAt).toBe("2026-11-26T09:01:00.000Z");
      expect(mockState.payslips[0].isPublished).toBe(true);
      expect(mockState.payslips[0].status).toBe("published");

      // Verify AutoPilot state transitioned to DISBURSED & FBP claim marked paid_in_payroll
      const afterState = await getAutoPilotConfigAndState("t1");
      expect(afterState.state.status).toBe("DISBURSED");
      expect(afterState.state.autopilotExecutedAt).toBe("2026-11-26T09:01:00.000Z");

      const claimsSetting = mockState.settingsStore.get("t1:fbp_claims_2026-2027");
      expect(claimsSetting.valueJson[0].status).toBe("paid_in_payroll");
      expect(claimsSetting.valueJson[0].payrollRunId).toBe("run-nov");

      expect(mockAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "AUTOPILOT_PAYROLL_EXECUTED",
          entityId: "run-nov",
        })
      );
    });

    it("skips cleanly if HR cancelled the 24h safety window and never auto-executes or re-arms", async () => {
      await updateAutoPilotConfig(
        "t1",
        { enabled: true, runDayOfMonth: 25, maxVariancePct: 5, requirePositiveLiquidity: true, cancelWindowHours: 24 },
        { actorId: "u-hr", actorEmail: "hr@acme.com" }
      );
      mockState.runs = [
        {
          id: "run-oct",
          tenantId: "t1",
          periodMonth: 10,
          periodYear: 2026,
          runType: "regular",
          totalNet: 200000,
          employeeCount: 2,
          status: "completed",
          approvalStatus: "CLOSED",
          isPublished: true,
        },
        {
          id: "run-nov-cancel",
          tenantId: "t1",
          periodMonth: 11,
          periodYear: 2026,
          runType: "regular",
          totalNet: 202000,
          employeeCount: 2,
          status: "draft",
          approvalStatus: "PREVIEW_READY",
          isPublished: false,
        },
      ];
      mockState.bankAccounts = [
        { id: "ba-1", tenantId: "t1", purpose: "payroll", status: "connected", balance: 400000 },
      ];

      // Arm on Day 25
      const t0 = new Date("2026-11-25T08:00:00.000Z");
      const armed = await PayrollPhase3Service.runScheduledAutopilotSweep(t0);
      expect(armed.armed).toHaveLength(1);

      // HR cancels 2 hours later
      await cancelAutoPilotWindow(
        "t1",
        { runId: "run-nov-cancel", reason: "Hold for executive revision", now: new Date("2026-11-25T10:00:00.000Z") },
        { actorId: "u-hr", actorEmail: "hr@acme.com" }
      );

      // Same-day sweep must NOT re-arm!
      const sameDaySweep = await PayrollPhase3Service.runScheduledAutopilotSweep(new Date("2026-11-25T15:00:00.000Z"));
      expect(sameDaySweep.armed).toHaveLength(0);
      expect(sameDaySweep.executed).toHaveLength(0);
      expect(sameDaySweep.skipped[0]?.reason).toBe("CANCELLED_TO_MANUAL");

      // Sweep AFTER 24h window would have expired must NOT execute!
      const after24h = await PayrollPhase3Service.runScheduledAutopilotSweep(new Date("2026-11-26T10:00:00.000Z"));
      expect(after24h.executed).toHaveLength(0);
      expect(mockState.runs[1].isPublished).toBe(false);
      expect(mockState.runs[1].approvalStatus).toBe("manual_review");
    });

    it("halts immediately after 24h window expires if treasury liquidity dropped or variance spiked", async () => {
      await updateAutoPilotConfig(
        "t1",
        { enabled: true, runDayOfMonth: 25, maxVariancePct: 5, requirePositiveLiquidity: true, cancelWindowHours: 24 },
        { actorId: "u-hr", actorEmail: "hr@acme.com" }
      );
      mockState.runs = [
        {
          id: "run-oct",
          tenantId: "t1",
          periodMonth: 10,
          periodYear: 2026,
          runType: "regular",
          totalNet: 200000,
          employeeCount: 2,
          status: "completed",
          approvalStatus: "CLOSED",
          isPublished: true,
        },
        {
          id: "run-nov-halt",
          tenantId: "t1",
          periodMonth: 11,
          periodYear: 2026,
          runType: "regular",
          totalNet: 204000,
          employeeCount: 2,
          status: "draft",
          approvalStatus: "PREVIEW_READY",
          isPublished: false,
        },
      ];
      mockState.bankAccounts = [
        { id: "ba-1", tenantId: "t1", purpose: "payroll", status: "connected", balance: 400000 },
      ];

      // Arm cleanly on Day 25
      const armed = await PayrollPhase3Service.runScheduledAutopilotSweep(new Date("2026-11-25T08:00:00.000Z"));
      expect(armed.armed).toHaveLength(1);

      // Liquidity drops to ₹1,00,000 before window ends!
      mockState.bankAccounts[0].balance = 100000;

      const after24h = await PayrollPhase3Service.runScheduledAutopilotSweep(new Date("2026-11-26T09:00:00.000Z"));
      expect(after24h.executed).toHaveLength(0);
      expect(after24h.halted).toHaveLength(1);
      expect(after24h.halted[0].runId).toBe("run-nov-halt");
      expect(after24h.halted[0].blockers[0]).toContain("Treasury liquidity insufficient");
      expect(mockState.runs[1].isPublished).toBe(false);
      expect(mockState.runs[1].autopilotEnabled).toBe(false);
      expect(mockState.runs[1].approvalStatus).toBe("manual_review");
      expect(mockAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "AUTOPILOT_EXECUTION_HALTED",
          entityId: "run-nov-halt",
        })
      );
    });
  });

  // =========================================================================
  // 2. MANAGED SCHEDULER REGISTRATION, SINGLE-FLIGHT LOCK & ERROR ISOLATION
  // =========================================================================
  describe("2. ManagedSchedulerService payroll_autopilot_sweep Registration", () => {
    it("auto-registers payroll_autopilot_sweep hourly job cleanly with single-flight lock and startup logging", async () => {
      expect(ManagedSchedulerService.hasJob(PAYROLL_AUTOPILOT_SWEEP_JOB_KEY)).toBe(true);
      const def = ManagedSchedulerService.getJobDefinition(PAYROLL_AUTOPILOT_SWEEP_JOB_KEY);
      expect(def).toBeDefined();
      expect(def?.category).toBe("payroll");
      expect(def?.intervalMs).toBe(60 * 60 * 1000);
      expect(def?.scheduleLabel).toBe("Every 60 minutes");

      // Verify clean startup logging, idempotent registration, and single-flight lock on isolated ManagedScheduler
      const logs: string[] = [];
      const store = new InMemoryScheduledJobRunStore();
      const scheduler = new ManagedScheduler({
        store,
        logger: {
          log: (m: any) => logs.push(String(m)),
          warn: (m: any) => logs.push(String(m)),
          error: (m: any) => logs.push(String(m)),
        },
      });

      registerPayrollAutopilotSweepJob(scheduler);
      registerPayrollAutopilotSweepJob(scheduler); // idempotent no-op
      expect(scheduler.hasJob("payroll_autopilot_sweep")).toBe(true);

      scheduler.startAll();
      expect(logs.some((l) => l.includes("payroll_autopilot_sweep"))).toBe(true);

      // Trigger manual sweep -> succeeds cleanly and isolates any empty/error state
      const triggered = await scheduler.triggerJob("payroll_autopilot_sweep", { triggerType: "manual" });
      expect(triggered.skipped).toBe(false);
      expect(triggered.run?.status).toBe("succeeded");

      // Verify single-flight lock prevents overlapping execution
      let releaseFirst!: () => void;
      const firstGate = new Promise<void>((res) => {
        releaseFirst = res;
      });
      scheduler.registerJob({
        jobKey: "payroll_autopilot_sweep",
        name: "Slow Sweep Lock Test",
        category: "payroll",
        scheduleLabel: "Every 60 minutes",
        intervalMs: 60 * 60 * 1000,
        handler: async () => {
          await firstGate;
          return { ok: true };
        },
      });
      const p1 = scheduler.triggerJob("payroll_autopilot_sweep", { triggerType: "scheduled" });
      const p2 = await scheduler.triggerJob("payroll_autopilot_sweep", { triggerType: "scheduled" });
      expect(p2.skipped).toBe(true);
      expect(p2.reason).toBe("already_running");
      releaseFirst();
      const r1 = await p1;
      expect(r1.skipped).toBe(false);
      expect(r1.run?.status).toBe("succeeded");

      scheduler.stopAll();
    });
  });

  // =========================================================================
  // 3. LIVE APPROVED FBP CLAIMS INGESTION INTO PAYROLL ORCHESTRATOR
  // =========================================================================
  describe("3. PayrollOrchestratorService Tax-Exempt FBP Claims Ingestion & Settlement", () => {
    it("ingests approved unpaid FBP claims into net pay as tax-exempt FBP_REIMBURSEMENT without altering PF/ESI/PT/TDS and marks them paid_in_payroll on finalize", async () => {
      mockState.runs = [
        {
          id: "run-fbp-base",
          tenantId: "t1",
          periodMonth: 11,
          periodYear: 2026,
          runType: "regular",
          status: "draft",
          approvalStatus: "DRAFT",
          isPublished: false,
        },
        {
          id: "run-fbp-with",
          tenantId: "t1",
          periodMonth: 11,
          periodYear: 2026,
          runType: "regular",
          status: "draft",
          approvalStatus: "DRAFT",
          isPublished: false,
        },
      ];

      // 1) Baseline calculation WITHOUT FBP claims
      const baseCalc = await PayrollOrchestratorService.calculatePayroll("t1", "run-fbp-base", "u-hr");
      const baseSlipEmp1 = mockState.payslips.find(
        (p) => p.payrollRunId === "run-fbp-base" && p.employeeId === "emp-1"
      );
      expect(baseSlipEmp1).toBeDefined();
      const baseGross = Number(baseSlipEmp1.grossSalary);
      const baseNet = Number(baseSlipEmp1.netSalary);
      const basePf = baseSlipEmp1.breakdown.deductions.providentFund;
      const basePt = baseSlipEmp1.breakdown.deductions.professionalTax;
      const baseTds = baseSlipEmp1.breakdown.deductions.tds;
      const baseTaxable = baseSlipEmp1.breakdown.taxation.netTaxableIncome;
      expect(baseTds).toBeGreaterThan(0); // ₹120k/mo -> ₹14.4L/yr -> non-zero TDS!
      expect(baseCalc.headcount).toBe(2);

      // 2) Seed approved, pending, rejected, already-paid, and future-month FBP claims for emp-1
      mockState.settingsStore.set("t1:fbp_claims_2026-2027", {
        scope: "TENANT",
        scopeId: "t1",
        group: "payroll_phase3",
        key: "fbp_claims_2026-2027",
        valueJson: [
          {
            id: "fbp-ok-fuel",
            tenantId: "t1",
            employeeId: "emp-1",
            employeeCode: "TSV001",
            employeeName: "Sarah Connor",
            financialYear: "2026-2027",
            componentCode: "FUEL",
            componentName: "Fuel & Motor Vehicle Maintenance",
            claimMonth: 11,
            claimYear: 2026,
            amount: 3500,
            approvedAmount: 3500,
            billNumber: "IOCL-1",
            billDate: "2026-11-05",
            receiptUrl: null,
            notes: "",
            status: "approved",
            reviewerId: "u-hr",
            reviewerEmail: "hr@acme.com",
            reviewNotes: null,
            reviewedAt: "2026-11-10T00:00:00Z",
            createdAt: "2026-11-05T00:00:00Z",
          },
          {
            id: "fbp-ok-telecom",
            tenantId: "t1",
            employeeId: "emp-1",
            employeeCode: "TSV001",
            employeeName: "Sarah Connor",
            financialYear: "2026-2027",
            componentCode: "TELECOM",
            componentName: "Telephone & Internet",
            claimMonth: 11,
            claimYear: 2026,
            amount: 1500,
            approvedAmount: 1500,
            billNumber: "AIRTEL-2",
            billDate: "2026-11-08",
            receiptUrl: null,
            notes: "",
            status: "approved",
            reviewerId: "u-hr",
            reviewerEmail: "hr@acme.com",
            reviewNotes: null,
            reviewedAt: "2026-11-10T00:00:00Z",
            createdAt: "2026-11-08T00:00:00Z",
          },
          {
            id: "fbp-ok-meal",
            tenantId: "t1",
            employeeId: "emp-1",
            employeeCode: "TSV001",
            employeeName: "Sarah Connor",
            financialYear: "2026-2027",
            componentCode: "MEAL_VOUCHER",
            componentName: "Meal Vouchers",
            claimMonth: 11,
            claimYear: 2026,
            amount: 2200,
            approvedAmount: 2200,
            billNumber: "SODEXO-3",
            billDate: "2026-11-09",
            receiptUrl: null,
            notes: "",
            status: "approved",
            reviewerId: "u-hr",
            reviewerEmail: "hr@acme.com",
            reviewNotes: null,
            reviewedAt: "2026-11-10T00:00:00Z",
            createdAt: "2026-11-09T00:00:00Z",
          },
          {
            id: "fbp-pending-lta",
            tenantId: "t1",
            employeeId: "emp-1",
            employeeCode: "TSV001",
            employeeName: "Sarah Connor",
            financialYear: "2026-2027",
            componentCode: "LTA",
            componentName: "LTA",
            claimMonth: 11,
            claimYear: 2026,
            amount: 10000,
            approvedAmount: null,
            billNumber: "INDIGO-9",
            billDate: "2026-11-09",
            receiptUrl: null,
            notes: "",
            status: "pending",
            reviewerId: null,
            reviewerEmail: null,
            reviewNotes: null,
            reviewedAt: null,
            createdAt: "2026-11-09T00:00:00Z",
          },
          {
            id: "fbp-already-paid",
            tenantId: "t1",
            employeeId: "emp-1",
            employeeCode: "TSV001",
            employeeName: "Sarah Connor",
            financialYear: "2026-2027",
            componentCode: "BOOKS_PERIODICALS",
            componentName: "Books",
            claimMonth: 10,
            claimYear: 2026,
            amount: 1800,
            approvedAmount: 1800,
            billNumber: "AMZN-1",
            billDate: "2026-10-12",
            receiptUrl: null,
            notes: "",
            status: "paid_in_payroll",
            payrollRunId: "run-oct",
            paidInPayrollAt: "2026-10-31T00:00:00Z",
            reviewerId: "u-hr",
            reviewerEmail: "hr@acme.com",
            reviewNotes: null,
            reviewedAt: "2026-10-15T00:00:00Z",
            createdAt: "2026-10-12T00:00:00Z",
          },
          {
            id: "fbp-future-dec",
            tenantId: "t1",
            employeeId: "emp-1",
            employeeCode: "TSV001",
            employeeName: "Sarah Connor",
            financialYear: "2026-2027",
            componentCode: "GADGET_ALLOWANCE",
            componentName: "Gadget Allowance",
            claimMonth: 12,
            claimYear: 2026,
            amount: 5000,
            approvedAmount: 5000,
            billNumber: "APPLE-1",
            billDate: "2026-12-01",
            receiptUrl: null,
            notes: "",
            status: "approved",
            reviewerId: "u-hr",
            reviewerEmail: "hr@acme.com",
            reviewNotes: null,
            reviewedAt: "2026-11-15T00:00:00Z",
            createdAt: "2026-11-15T00:00:00Z",
          },
        ],
      });

      // Verify helper filters accurately
      const eligibleFbp = await getApprovedFbpClaimsForPeriod("t1", 11, 2026);
      expect(eligibleFbp["emp-1"]).toBeDefined();
      expect(eligibleFbp["emp-1"].totalTaxExemptAmount).toBe(7200);
      expect(eligibleFbp["emp-1"].claimIds).toEqual(["fbp-ok-fuel", "fbp-ok-telecom", "fbp-ok-meal"]);

      // 3) Run PayrollOrchestratorService.calculatePayroll() with approved FBP claims
      await PayrollOrchestratorService.calculatePayroll("t1", "run-fbp-with", "u-hr");
      const withFbpSlip = mockState.payslips.find(
        (p) => p.payrollRunId === "run-fbp-with" && p.employeeId === "emp-1"
      );
      expect(withFbpSlip).toBeDefined();

      // Exact +₹7,200 tax-exempt addition to net & gross pay
      expect(Number(withFbpSlip.grossSalary)).toBe(baseGross + 7200);
      expect(Number(withFbpSlip.netSalary)).toBe(baseNet + 7200);

      // PF, PT, TDS, and netTaxableIncome MUST remain 100% unchanged!
      expect(withFbpSlip.breakdown.deductions.providentFund).toBe(basePf);
      expect(withFbpSlip.breakdown.deductions.professionalTax).toBe(basePt);
      expect(withFbpSlip.breakdown.deductions.tds).toBe(baseTds);
      expect(withFbpSlip.breakdown.taxation.netTaxableIncome).toBe(baseTaxable);

      // Clearly labeled tax-exempt FBP_REIMBURSEMENT line item
      const fbpLine = withFbpSlip.breakdown.earnings.itemized.find((e: any) => e.code === "FBP_REIMBURSEMENT");
      expect(fbpLine).toBeDefined();
      expect(fbpLine.isTaxable).toBe(false);
      expect(fbpLine.amount).toBe(7200);
      expect(withFbpSlip.breakdown.fbpClaimIds).toEqual(["fbp-ok-fuel", "fbp-ok-telecom", "fbp-ok-meal"]);

      // 4) Promote to APPROVED and Finalize -> FBP claims MUST be marked paid_in_payroll!
      const runWith = mockState.runs.find((r) => r.id === "run-fbp-with")!;
      runWith.approvalStatus = "APPROVED";
      await PayrollOrchestratorService.finalizePayroll("t1", "run-fbp-with", {
        id: "u-cfo",
        email: "cfo@acme.com",
        role: "finance_director",
      });

      const updatedClaims = mockState.settingsStore.get("t1:fbp_claims_2026-2027").valueJson;
      expect(updatedClaims.find((c: any) => c.id === "fbp-ok-fuel").status).toBe("paid_in_payroll");
      expect(updatedClaims.find((c: any) => c.id === "fbp-ok-telecom").status).toBe("paid_in_payroll");
      expect(updatedClaims.find((c: any) => c.id === "fbp-ok-meal").status).toBe("paid_in_payroll");
      expect(updatedClaims.find((c: any) => c.id === "fbp-ok-fuel").payrollRunId).toBe("run-fbp-with");
      // Untouched claims stay untouched
      expect(updatedClaims.find((c: any) => c.id === "fbp-pending-lta").status).toBe("pending");
      expect(updatedClaims.find((c: any) => c.id === "fbp-future-dec").status).toBe("approved");

      // Re-querying for period 11/2026 returns NO remaining unpaid claims (zero double payout!)
      const remaining = await getApprovedFbpClaimsForPeriod("t1", 11, 2026);
      expect(remaining["emp-1"]).toBeUndefined();
    });
  });

  // =========================================================================
  // 4. MULTI-BANK PAYCHECK SPLITTING INSIDE BANK PAYOUT SERVICE & ROUTES
  // =========================================================================
  describe("4. BankPayoutService & Routes Multi-Bank Paycheck Splitting", () => {
    it("splits a ₹1,00,000 employee payout into exact ₹70,000 + ₹30,000 transfer rows while keeping 1-row behavior for non-split employees", async () => {
      // Configure 70% HDFC + 30% ICICI split for emp-1 (emp-2 has NO split configured)
      const savedSplits = await saveEmployeeBankSplits(
        "t1",
        mockState.employees[0],
        [
          {
            accountHolder: "Sarah Connor",
            bankName: "HDFC Bank",
            accountNumber: "50100099881234",
            ifsc: "HDFC0001234",
            splitType: "percentage",
            value: 70,
            isPrimary: true,
          },
          {
            accountHolder: "Sarah Connor",
            bankName: "ICICI Bank",
            accountNumber: "00990088775678",
            ifsc: "ICIC0000456",
            splitType: "percentage",
            value: 30,
            isPrimary: false,
          },
        ],
        { actorId: "u-emp", actorEmail: "sarah@acme.com" }
      );

      // Public response MUST strictly mask account numbers
      expect(savedSplits.splits[0].accountNumber).toBe("XXXX1234");
      expect(savedSplits.splits[1].accountNumber).toBe("XXXX5678");
      expect(JSON.stringify(savedSplits)).not.toContain("50100099881234");
      expect(JSON.stringify(savedSplits)).not.toContain("00990088775678");

      // Server-only payout helper resolves exact unmasked settlement account numbers
      const settlementSplits = await getEmployeeBankSplitsForPayout("t1", ["emp-1", "emp-2"]);
      expect(settlementSplits["emp-1"]).toHaveLength(2);
      expect(settlementSplits["emp-1"][0].accountNumber).toBe("50100099881234");
      expect(settlementSplits["emp-1"][1].accountNumber).toBe("00990088775678");
      expect(settlementSplits["emp-2"]).toBeUndefined();

      // Seed approved payroll run with emp-1 (₹1,00,000) & emp-2 (₹80,000)
      mockState.runs = [
        {
          id: "run-payout-1",
          tenantId: "t1",
          periodMonth: 11,
          periodYear: 2026,
          totalNet: 180000,
          status: "completed",
          approvalStatus: "approved",
          isPublished: true,
        },
      ];
      mockState.payslips = [
        {
          id: "ps-p1",
          tenantId: "t1",
          payrollRunId: "run-payout-1",
          employeeId: "emp-1",
          netSalary: 100000,
          employee: mockState.employees[0],
        },
        {
          id: "ps-p2",
          tenantId: "t1",
          payrollRunId: "run-payout-1",
          employeeId: "emp-2",
          netSalary: 80000,
          employee: mockState.employees[1],
        },
      ];

      // 1) Preview via HTTP route: masked account numbers + multiBankSplitApplied metadata
      const app = makeBankApp();
      const previewRes = await httpReq(app, "POST", "/api/v1/bank-disbursement/batches/preview", {
        payrollRunId: "run-payout-1",
        bankCode: "HDFC",
      });
      expect(previewRes.status).toBe(200);
      expect(previewRes.json.multiBankSplitApplied).toBe(true);
      expect(previewRes.json.splitLegCount).toBe(2);
      expect(previewRes.json.splitEmployeeCount).toBe(1);
      expect(previewRes.json.instructions).toHaveLength(3);
      expect(JSON.stringify(previewRes.json)).not.toContain("50100099881234");
      expect(JSON.stringify(previewRes.json)).not.toContain("00990088775678");

      // 2) Create Payout Batch via BankPayoutService
      const batchResult = await BankPayoutService.createPayoutBatch({
        tenantId: "t1",
        payrollRunId: "run-payout-1",
        bankCode: "HDFC",
        debitAccountNumber: "998877665544",
        generatedBy: "finance@acme.com",
      });

      expect(batchResult.validation.isValid).toBe(true);
      expect(batchResult.eligibleCount).toBe(3);
      expect(batchResult.multiBankSplitApplied).toBe(true);
      expect(batchResult.splitLegCount).toBe(2);
      expect(batchResult.splitEmployeeCount).toBe(1);
      expect(batchResult.splitPreviewMetadata.totalAmount).toBe(180000);
      expect(JSON.stringify(batchResult.splitPreviewMetadata)).not.toContain("50100099881234");

      // Inspect persisted bankDisbursementItems: exact ₹70,000 + ₹30,000 for emp-1 and ₹80,000 for emp-2!
      const emp1Rows = mockState.batchItems.filter((i) => i.employeeId === "emp-1");
      const emp2Rows = mockState.batchItems.filter((i) => i.employeeId === "emp-2");
      expect(emp1Rows).toHaveLength(2);
      expect(emp1Rows[0]).toMatchObject({
        accountNumber: "50100099881234",
        ifscCode: "HDFC0001234",
        amount: 70000,
      });
      expect(emp1Rows[1]).toMatchObject({
        accountNumber: "00990088775678",
        ifscCode: "ICIC0000456",
        amount: 30000,
      });
      expect(emp1Rows.reduce((s, r) => s + Number(r.amount), 0)).toBe(100000);

      expect(emp2Rows).toHaveLength(1);
      expect(emp2Rows[0]).toMatchObject({
        accountNumber: "301234567890",
        ifscCode: "SBIN0007890",
        amount: 80000,
      });

      // 3) Generate HDFC ENET CSV bank file -> contains all 3 exact rows summing to ₹1,80,000.00
      const fileRes = await BankPayoutService.generateBatchFile("t1", batchResult.batch.id);
      if (fileRes.batch.filePath) createdTempFiles.push(fileRes.batch.filePath);
      expect(fileRes.multiBankSplitApplied).toBe(true);
      expect(fileRes.splitLegCount).toBe(2);
      const csvLines = fileRes.content.split(/\r?\n/).filter(Boolean);
      expect(csvLines).toHaveLength(4); // 1 header + 3 transfer rows
      expect(fileRes.content).toContain("50100099881234,70000.00");
      expect(fileRes.content).toContain("00990088775678,30000.00");
      expect(fileRes.content).toContain("301234567890,80000.00");

      // 4) GET /batches/:id masks account numbers while surfacing split metadata
      const detailRes = await httpReq(app, "GET", `/api/v1/bank-disbursement/batches/${batchResult.batch.id}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.json.multiBankSplitApplied).toBe(true);
      expect(detailRes.json.splitLegCount).toBe(2);
      expect(detailRes.json.batch.items).toHaveLength(3);
      expect(JSON.stringify(detailRes.json)).not.toContain("50100099881234");
      expect(JSON.stringify(detailRes.json)).not.toContain("00990088775678");

      // 5) Orchestrator CSV advice export also splits emp-1 into exact 70k + 30k rows
      const advice = await PayrollOrchestratorService.generateBankDisbursementExport("t1", "run-payout-1", {
        masked: false,
      });
      expect(advice.isBalanced).toBe(true);
      expect(advice.totalAmount).toBe(180000);
      expect(advice.recordCount).toBe(3);
      expect(advice.multiBankSplitApplied).toBe(true);
      expect(advice.splitLegCount).toBe(2);
      expect(advice.csvContent).toContain('"50100099881234","HDFC0001234",70000.00');
      expect(advice.csvContent).toContain('"00990088775678","ICIC0000456",30000.00');
      expect(advice.csvContent).toContain('"301234567890","SBIN0007890",80000.00');
    });

    it("guarantees exact paise sum on 3-way splits and preserves single-account behavior when no split exists", async () => {
      // 3-way split on ₹1,00,000.01 (33.33% / 33.33% / 33.34%)
      await saveEmployeeBankSplits(
        "t1",
        mockState.employees[0],
        [
          {
            accountHolder: "Sarah Connor",
            bankName: "HDFC Bank",
            accountNumber: "50100099881234",
            ifsc: "HDFC0001234",
            splitType: "percentage",
            value: 33.33,
            isPrimary: true,
          },
          {
            accountHolder: "Sarah Connor",
            bankName: "ICICI Bank",
            accountNumber: "00990088775678",
            ifsc: "ICIC0000456",
            splitType: "percentage",
            value: 33.33,
            isPrimary: false,
          },
          {
            accountHolder: "Sarah Connor",
            bankName: "Axis Bank",
            accountNumber: "918010011223344",
            ifsc: "UTIB0001122",
            splitType: "percentage",
            value: 33.34,
            isPrimary: false,
          },
        ],
        { actorId: "u-emp", actorEmail: "sarah@acme.com" }
      );

      mockState.runs = [
        {
          id: "run-3way",
          tenantId: "t1",
          periodMonth: 12,
          periodYear: 2026,
          totalNet: 100000.01,
          status: "completed",
          approvalStatus: "approved",
          isPublished: true,
        },
        {
          id: "run-nosplit",
          tenantId: "t1",
          periodMonth: 12,
          periodYear: 2026,
          totalNet: 80000,
          status: "completed",
          approvalStatus: "approved",
          isPublished: true,
        },
      ];
      mockState.payslips = [
        {
          id: "ps-3w",
          tenantId: "t1",
          payrollRunId: "run-3way",
          employeeId: "emp-1",
          netSalary: 100000.01,
          employee: mockState.employees[0],
        },
        {
          id: "ps-ns",
          tenantId: "t1",
          payrollRunId: "run-nosplit",
          employeeId: "emp-2",
          netSalary: 80000,
          employee: mockState.employees[1],
        },
      ];

      const threeWay = await BankPayoutService.createPayoutBatch({
        tenantId: "t1",
        payrollRunId: "run-3way",
        bankCode: "ICICI",
        debitAccountNumber: "112233445566",
      });
      expect(threeWay.multiBankSplitApplied).toBe(true);
      expect(threeWay.splitLegCount).toBe(3);
      const threeWayItems = mockState.batchItems.filter((i) => i.batchId === threeWay.batch.id);
      expect(threeWayItems).toHaveLength(3);
      const exactSum = Math.round(threeWayItems.reduce((s, r) => s + Number(r.amount), 0) * 100) / 100;
      expect(exactSum).toBe(100000.01);

      // Run with ONLY non-split employee -> preserves 1-row single-account behavior 100%
      const noSplit = await BankPayoutService.createPayoutBatch({
        tenantId: "t1",
        payrollRunId: "run-nosplit",
        bankCode: "SBI",
        debitAccountNumber: "112233445566",
      });
      expect(noSplit.multiBankSplitApplied).toBe(false);
      expect(noSplit.splitLegCount).toBe(0);
      expect(noSplit.eligibleCount).toBe(1);
      const noSplitItems = mockState.batchItems.filter((i) => i.batchId === noSplit.batch.id);
      expect(noSplitItems).toHaveLength(1);
      expect(noSplitItems[0]).toMatchObject({
        accountNumber: "301234567890",
        ifscCode: "SBIN0007890",
        amount: 80000,
      });
    });
  });
});
