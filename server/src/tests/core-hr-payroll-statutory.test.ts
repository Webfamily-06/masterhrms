import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";

const {
  mockPrisma,
  mockLeaveService,
  mockBankPayoutService,
  mockPaydeskService,
  mockStatutoryReturnService,
  mockForm16Service,
  mockForm24QService,
  mockEvaluateBiometric,
} = vi.hoisted(() => {
  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "t1"
          ? { id: "t1", name: "Acme Corp", timezone: "Asia/Kolkata" }
          : null
      ),
      findFirst: vi.fn(async () => ({ id: "t1", name: "Acme Corp" })),
      count: vi.fn(async () => 2),
    },
    companyProfile: {
      findUnique: vi.fn(async () => ({
        tenantId: "t1",
        legalName: "Acme Corp Pvt Ltd",
        pan: "AABCA1234F",
        tan: "BLRA12345B",
        businessType: "Private Limited",
        registeredAddress: "123 MG Road",
        registeredCity: "Bengaluru",
        registeredState: "Karnataka",
        registeredPostalCode: "560001",
      })),
    },
    employee: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    probationRecord: {
      findFirst: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    employeeEvent: {
      create: vi.fn(async ({ data }: any) => ({ id: "evt-1", ...data })),
    },
    leaveType: {
      findMany: vi.fn(async () => []),
    },
    leaveLedgerEntry: {
      findFirst: vi.fn(async () => null),
    },
    biometricDevice: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    biometricEmployeeMapping: {
      findFirst: vi.fn(async () => null),
    },
    biometricPunchLog: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "pl-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    biometricOfflineBuffer: {
      create: vi.fn(async ({ data }: any) => ({ id: "buf-1", ...data })),
    },
    attendance: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "att-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    bankDisbursementBatch: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    payrollRun: {
      findFirst: vi.fn(async () => null),
    },
    payslip: {
      findMany: vi.fn(async () => []),
    },
    employeeTaxDeclaration: {
      findFirst: vi.fn(async () => null),
    },
    statutoryReturnFiling: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
  };

  return {
    mockPrisma: dbOps,
    mockLeaveService: {
      getEmployeeBalance: vi.fn(async () => 0),
    },
    mockBankPayoutService: {
      maskAccountNumber: vi.fn((acc: string) =>
        acc && acc.length > 4 ? `${"X".repeat(acc.length - 4)}${acc.slice(-4)}` : "XXXX"
      ),
      createPayoutBatch: vi.fn(async (input: any) => ({
        batch: { id: "batch-1", batchReference: "PAY-2026-001", bankCode: input.bankCode },
        validation: { valid: true },
        eligibleCount: 12,
        skippedCount: 0,
        skippedRecords: [],
      })),
      approveBatch: vi.fn(async (_t: string, id: string) => ({ id, status: "approved" })),
      generateBatchFile: vi.fn(async () => ({
        batch: { id: "batch-1", status: "generated" },
        fileName: "PAY-2026-001.csv",
        fileHash: "sha256hash",
        isDigitallySigned: false,
        signatureDigest: null,
      })),
    },
    mockPaydeskService: {
      remindPayslip: vi.fn(async () => ({ sent: true })),
    },
    mockStatutoryReturnService: {
      generateEpfEcr: vi.fn(async () => ({
        filing: { id: "fil-epf-1", returnType: "EPF_ECR" },
        fileName: "EPF_ECR_202604.txt",
        fileHash: "epfhash",
        totalMembers: 25,
        totalChallan: 112500,
      })),
      generateEsicReturn: vi.fn(async () => ({
        filing: { id: "fil-esic-1", returnType: "ESIC_MONTHLY" },
        fileName: "ESIC_202604.xlsx",
        fileHash: "esichash",
        totalMembers: 10,
        totalChallan: 14500,
      })),
    },
    mockForm16Service: {
      generateForm16: vi.fn(async ({ employeeId }: any) => ({
        filingId: "fil-f16-1",
        employeeId,
        employeeName: "Riya Sharma",
        employeeCode: "EMP-101",
      })),
    },
    mockForm24QService: {
      generateQuarterlyReturn: vi.fn(async ({ financialYear, quarter }: any) => ({
        filingId: "fil-24q-1",
        financialYear,
        quarter,
      })),
    },
    mockEvaluateBiometric: vi.fn(async () => ({
      hours: 0,
      status: "present",
      lateMinutes: 0,
      earlyOutMinutes: 0,
      overtimeMinutes: 0,
      policyId: null,
      shiftId: null,
      notes: "Biometric punch synced",
    })),
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../services/audit.service", () => ({
  AuditService: {
    log: vi.fn(async () => undefined),
    logMutation: vi.fn(async () => undefined),
  },
}));
vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    publish: vi.fn(async () => undefined),
    createOutboxEvent: vi.fn(async () => undefined),
  },
}));
vi.mock("../services/notification.service", () => ({
  NotificationService: {
    createNotification: vi.fn(async () => undefined),
  },
}));
vi.mock("../services/leave.service", () => ({
  LeaveService: mockLeaveService,
}));
vi.mock("../services/biometric-attendance-evaluator.service", () => ({
  evaluateSingleDayBiometricAttendance: mockEvaluateBiometric,
  syncEmployeeBiometricAttendanceAndPolicies: vi.fn(async () => undefined),
}));
vi.mock("../services/bank-payout.service", () => ({
  BankPayoutService: mockBankPayoutService,
}));
vi.mock("../services/paydesk-payroll.service", () => ({
  PaydeskPayrollService: mockPaydeskService,
}));
vi.mock("../services/statutory-return.service", () => ({
  StatutoryReturnService: mockStatutoryReturnService,
}));
vi.mock("../services/form-16.service", () => ({
  Form16Service: mockForm16Service,
}));
vi.mock("../services/form-24q.service", () => ({
  Form24QService: mockForm24QService,
}));
vi.mock("../socket", () => ({
  broadcastToTenant: vi.fn(),
  getIO: vi.fn(() => null),
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    if (!req.tenantId && req.user?.tenantId) req.tenantId = req.user.tenantId;
    next();
  },
}));
vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

import { LifecycleService } from "../services/lifecycle.service";
import { publicBiometricRouter } from "../routes/biometric.routes";
import { bankDisbursementRouter } from "../routes/bank-disbursement.routes";
import { paydeskPayrollRouter } from "../routes/paydesk-payroll.routes";
import { complianceRouter } from "../routes/compliance.routes";
import { statutoryReturnsRouter } from "../routes/statutory-returns.routes";

async function sendRequest(
  app: express.Express,
  method: string,
  path: string,
  options?: { body?: any; headers?: Record<string, string> }
): Promise<{ status: number; body: any; text: string; headers: http.IncomingHttpHeaders }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload = options?.body !== undefined ? JSON.stringify(options.body) : undefined;

  try {
    const res = await new Promise<{ status: number; text: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: {
            ...(payload
              ? { "content-type": "application/json", "content-length": String(Buffer.byteLength(payload)) }
              : {}),
            ...(options?.headers || {}),
          },
        },
        (response) => {
          let data = "";
          response.on("data", (chunk) => (data += chunk));
          response.on("end", () =>
            resolve({ status: response.statusCode || 0, text: data, headers: response.headers })
          );
        }
      );
      req.on("error", reject);
      if (payload) req.write(payload);
      req.end();
    });

    let parsed: any = res.text;
    try {
      parsed = JSON.parse(res.text);
    } catch {}
    return { status: res.status, body: parsed, text: res.text, headers: res.headers };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function buildInjectedApp(mountPath: string, router: express.Router, getUser: () => any) {
  const app = express();
  app.use(express.json());
  app.use((req: any, _res, next) => {
    const u = getUser();
    if (u) {
      req.user = u;
      req.tenantId = u.tenantId;
    }
    next();
  });
  app.use(mountPath, router);
  return app;
}

describe("Core Domain — HR Lifecycle F&F, Matrix COSEC Biometric Auth, Bank Disbursement, Paydesk & Statutory Compliance", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...origEnv };
    process.env.NODE_ENV = "test";
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  // =========================================================================
  // 1. Core HR LifecycleService — F&F Leave Encashment & Gratuity Calculations
  // =========================================================================
  describe("Core HR Employee F&F Settlement & Probation Rules (LifecycleService)", () => {
    it("calculates prorated salary, Earned Leave encashment, 5+ year statutory gratuity, and net deductions accurately", async () => {
      // Employee with ₹90,000 monthly salary -> ₹45,000 statutory basic, 6 years of service (gratuity eligible)
      mockPrisma.employee.findFirst.mockResolvedValue({
        id: "emp-fnf-1",
        tenantId: "t1",
        firstName: "Aarav",
        lastName: "Mehta",
        salary: 90000,
        joinedAt: new Date("2020-06-01T00:00:00Z"),
        status: "active",
      });
      mockPrisma.leaveType.findMany.mockResolvedValue([
        { id: "lt-cl", code: "CL", name: "Casual Leave", isPaid: true },
        { id: "lt-el", code: "EL", name: "Earned Leave", isPaid: true },
      ]);
      // 12 Earned Leave days remaining
      mockLeaveService.getEmployeeBalance.mockResolvedValue(12);

      // Exit on June 15, 2026 (June has 30 days -> 15 days worked)
      const fnf = await LifecycleService.calculateFnFSettlement(
        "t1",
        "emp-fnf-1",
        new Date(2026, 5, 15),
        { noticeShortfallDays: 5, outstandingLoans: 10000 }
      );

      // Monthly 90,000, Basic 45,000
      expect(fnf.monthlySalary).toBe(90000);
      expect(fnf.basicSalary).toBe(45000);
      // Prorated salary = (90000 / 30) * 15 = 45,000
      expect(fnf.breakdown.proratedSalary).toBe(45000);
      // Leave encashment = 12 * (45000 / 30) = 18,000
      expect(fnf.breakdown.earnedLeaveDays).toBe(12);
      expect(fnf.breakdown.leaveEncashment).toBe(18000);
      // Gratuity = floor((15 * 45000 * 6) / 26) = floor(4050000 / 26) = 155,769
      expect(fnf.breakdown.isGratuityEligible).toBe(true);
      expect(fnf.breakdown.gratuity).toBe(Math.floor((15 * 45000 * 6) / 26));
      // Notice shortfall = 5 * (90000 / 30) = 15,000 + Loans 10,000 = 25,000
      expect(fnf.breakdown.noticeShortfallDeduction).toBe(15000);
      expect(fnf.breakdown.loanDeductions).toBe(10000);
      expect(fnf.breakdown.totalDeductions).toBe(25000);
      expect(fnf.breakdown.netSettlementAmount).toBe(
        45000 + 18000 + Math.floor((15 * 45000 * 6) / 26) - 25000
      );
      expect(mockLeaveService.getEmployeeBalance).toHaveBeenCalledWith(
        "t1",
        "emp-fnf-1",
        "lt-el",
        2026,
        { tx: mockPrisma }
      );
    });

    it("falls back to latest leaveLedgerEntry balance when LeaveService returns 0, excludes gratuity under 5 yrs, and floors net at 0", async () => {
      mockPrisma.employee.findFirst.mockResolvedValue({
        id: "emp-fnf-short",
        tenantId: "t1",
        firstName: "Neha",
        lastName: "Verma",
        salary: 60000, // Basic = 30,000
        joinedAt: new Date("2024-06-01T00:00:00Z"), // ~2 years (< 5 yrs)
        status: "active",
      });
      mockPrisma.leaveType.findMany.mockResolvedValue([
        { id: "lt-pl", code: "PL", name: "Privilege Leave", isPaid: true },
      ]);
      mockLeaveService.getEmployeeBalance.mockResolvedValue(0);
      mockPrisma.leaveLedgerEntry.findFirst.mockResolvedValue({ balance: 6 });

      const fnf = await LifecycleService.calculateFnFSettlement(
        "t1",
        "emp-fnf-short",
        new Date(2026, 5, 10),
        { noticeShortfallDays: 30, outstandingLoans: 50000 }
      );

      // Prorated = (60000 / 30) * 10 = 20,000; Encashment = 6 * (30000 / 30) = 6,000; Gratuity = 0
      expect(fnf.breakdown.earnedLeaveDays).toBe(6);
      expect(fnf.breakdown.leaveEncashment).toBe(6000);
      expect(fnf.breakdown.isGratuityEligible).toBe(false);
      expect(fnf.breakdown.gratuity).toBe(0);
      // Gross = 26,000; Deductions = 60,000 + 50,000 = 110,000 => Net floored at 0
      expect(fnf.breakdown.netSettlementAmount).toBe(0);
    });

    it("enforces probation extension bounds (1-90 days, <= 180 cumulative cap, cannot extend confirmed)", async () => {
      await expect(
        LifecycleService.extendProbation("t1", "hr-1", "prob-1", 0, "Invalid")
      ).rejects.toThrow("between 1 and 90");

      mockPrisma.probationRecord.findFirst.mockResolvedValueOnce({
        id: "prob-1",
        tenantId: "t1",
        employeeId: "emp-1",
        status: "confirmed",
        probationPeriodDays: 90,
        endDate: new Date("2026-06-01"),
      });
      await expect(
        LifecycleService.extendProbation("t1", "hr-1", "prob-1", 30, "Too late")
      ).rejects.toThrow("already confirmed");

      mockPrisma.probationRecord.findFirst.mockResolvedValueOnce({
        id: "prob-2",
        tenantId: "t1",
        employeeId: "emp-1",
        status: "active",
        probationPeriodDays: 120,
        endDate: new Date("2026-06-01"),
      });
      await expect(
        LifecycleService.extendProbation("t1", "hr-1", "prob-2", 75, "Exceeds 180")
      ).rejects.toThrow("cannot exceed 180 days");
    });
  });

  // =========================================================================
  // 2. Matrix COSEC Biometric Push Auth (x-biometric-key)
  // =========================================================================
  describe("Matrix COSEC Biometric Push Auth (x-biometric-key)", () => {
    const sampleCosecEvent = {
      UserCode: "10042",
      DeviceCode: "COSEC-DOOR-01",
      EventTime: "2026-12-20T09:05:00",
      EventCode: 1,
      VerifyMode: "FP",
    };

    it("requires x-biometric-key in production, rejects invalid keys, and blocks cross-tenant x-tenant-id impersonation", async () => {
      const app = express();
      app.use(express.json());
      app.use("/api/biometric", publicBiometricRouter);

      // 1. Production without x-biometric-key -> 401
      process.env.NODE_ENV = "production";
      const prodNoKey = await sendRequest(app, "POST", "/api/biometric/matrix/push", {
        headers: { "x-tenant-id": "t1" },
        body: sampleCosecEvent,
      });
      expect(prodNoKey.status).toBe(401);
      expect(prodNoKey.body.error).toContain("x-biometric-key");

      // 2. Unknown/forged x-biometric-key -> 401
      mockPrisma.biometricDevice.findUnique.mockResolvedValueOnce(null);
      const badKey = await sendRequest(app, "POST", "/api/biometric/matrix/push", {
        headers: { "x-biometric-key": "forged-key-xyz" },
        body: sampleCosecEvent,
      });
      expect(badKey.status).toBe(401);
      expect(badKey.body.error).toContain("Invalid biometric device API key");

      // 3. Valid key for t1 with mismatched x-tenant-id: t2 -> 403 tenant impersonation block
      mockPrisma.biometricDevice.findUnique.mockResolvedValueOnce({
        id: "dev-cosec-1",
        tenantId: "t1",
        deviceName: "Main Lobby COSEC",
        purpose: "both",
        apiKey: "valid-cosec-key-t1",
      });
      const impersonateRes = await sendRequest(app, "POST", "/api/biometric/matrix/push", {
        headers: { "x-biometric-key": "valid-cosec-key-t1", "x-tenant-id": "t2" },
        body: sampleCosecEvent,
      });
      expect(impersonateRes.status).toBe(403);
      expect(impersonateRes.body.error).toContain("Tenant impersonation forbidden");

      // 4. Non-production multi-tenant without key or tenant header -> 401
      process.env.NODE_ENV = "test";
      mockPrisma.tenant.count.mockResolvedValueOnce(3);
      const multiTenantNoKey = await sendRequest(app, "POST", "/api/biometric/matrix/push", {
        body: sampleCosecEvent,
      });
      expect(multiTenantNoKey.status).toBe(401);
    });

    it("accepts authenticated COSEC punch via x-biometric-key, maps PIN to employee, and deduplicates repeat punches", async () => {
      process.env.NODE_ENV = "production";
      const app = express();
      app.use(express.json());
      app.use("/api/biometric", publicBiometricRouter);

      const deviceFixture = {
        id: "dev-cosec-1",
        tenantId: "t1",
        deviceName: "Main Lobby COSEC",
        purpose: "both",
        apiKey: "valid-cosec-key-t1",
      };
      mockPrisma.biometricDevice.findUnique.mockResolvedValue(deviceFixture);
      mockPrisma.biometricDevice.findFirst.mockResolvedValue(deviceFixture);
      mockPrisma.biometricEmployeeMapping.findFirst.mockResolvedValue({
        devicePin: "10042",
        employee: { id: "emp-42", employeeCode: "EMP-042", firstName: "Riya", lastName: "S" },
      });
      mockPrisma.employee.findFirst.mockResolvedValue({
        id: "emp-42",
        employeeCode: "EMP-042",
        tenantId: "t1",
      });

      // First push -> accepted: 1
      mockPrisma.biometricPunchLog.findFirst.mockResolvedValueOnce(null);
      const firstPush = await sendRequest(app, "POST", "/api/biometric/matrix/push", {
        headers: { "x-biometric-key": "valid-cosec-key-t1" },
        body: sampleCosecEvent,
      });
      expect(firstPush.status).toBe(200);
      expect(firstPush.body.status).toBe("SUCCESS");
      expect(firstPush.body.accepted).toBe(1);
      expect(firstPush.body.duplicate).toBe(0);
      expect(mockPrisma.biometricPunchLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: "t1",
            employeeCode: "EMP-042",
            employeeId: "emp-42",
          }),
        })
      );

      // Identical repeat punch -> duplicate: 1
      mockPrisma.biometricPunchLog.findFirst.mockResolvedValueOnce({
        id: "pl-existing",
        tenantId: "t1",
        employeeCode: "EMP-042",
        syncStatus: "processed",
      });
      const dupPush = await sendRequest(app, "POST", "/api/biometric/matrix/push", {
        headers: { "x-biometric-key": "valid-cosec-key-t1" },
        body: sampleCosecEvent,
      });
      expect(dupPush.status).toBe(200);
      expect(dupPush.body.accepted).toBe(0);
      expect(dupPush.body.duplicate).toBe(1);
    });
  });

  // =========================================================================
  // 3. Payroll Bank Disbursement RBAC & Paydesk remind-unopened
  // =========================================================================
  describe("Payroll Bank Disbursement RBAC & Paydesk remind-unopened", () => {
    it("enforces Payroll/Finance/Admin RBAC on bank disbursement and masks account numbers on batch read", async () => {
      let currentUser: any = null;
      const app = buildInjectedApp("/api/payroll/disbursement", bankDisbursementRouter, () => currentUser);

      // Denied for employee, recruiter, manager
      for (const deniedRole of ["employee", "recruiter", "manager"]) {
        currentUser = { userId: `u-${deniedRole}`, tenantId: "t1", roles: [deniedRole], permissions: [] };
        const res = await sendRequest(app, "GET", "/api/payroll/disbursement/banks");
        expect(res.status, `Role ${deniedRole} must be denied`).toBe(403);
      }

      // Allowed for payroll_admin & finance_admin
      currentUser = { userId: "u-pay", email: "pay@acme.com", tenantId: "t1", roles: ["payroll_admin"], permissions: [] };
      const banksRes = await sendRequest(app, "GET", "/api/payroll/disbursement/banks");
      expect(banksRes.status).toBe(200);
      expect(Array.isArray(banksRes.body.banks)).toBe(true);

      // Batch detail masks both debitAccountNumber and employee item accountNumber
      mockPrisma.bankDisbursementBatch.findFirst.mockResolvedValueOnce({
        id: "batch-1",
        tenantId: "t1",
        debitAccountNumber: "123456789012",
        items: [
          {
            id: "bi-1",
            accountNumber: "987654321098",
            employee: { id: "emp-1", employeeCode: "EMP001", firstName: "Aarav", lastName: "M" },
          },
        ],
      });
      const detailRes = await sendRequest(app, "GET", "/api/payroll/disbursement/batches/batch-1");
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.batch.debitAccountNumber).toBe("XXXXXXXX9012");
      expect(detailRes.body.batch.items[0].accountNumber).toBe("XXXXXXXX1098");

      // Create batch validates mandatory fields and invokes BankPayoutService
      const badCreate = await sendRequest(app, "POST", "/api/payroll/disbursement/batches", {
        body: { payrollRunId: "run-1" },
      });
      expect(badCreate.status).toBe(400);

      const okCreate = await sendRequest(app, "POST", "/api/payroll/disbursement/batches", {
        body: { payrollRunId: "run-1", bankCode: "hdfc", debitAccountNumber: "123456789012" },
      });
      expect(okCreate.status).toBe(201);
      expect(mockBankPayoutService.createPayoutBatch).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: "t1", bankCode: "HDFC" })
      );
    });

    it("guards Paydesk remind-unopened by Payroll/HR RBAC, handles unknown runs, and tallies reminders + partial failures", async () => {
      let currentUser: any = null;
      const app = buildInjectedApp("/api/v1/payroll/suite", paydeskPayrollRouter, () => currentUser);

      // Blocked for employee, recruiter, manager
      for (const deniedRole of ["employee", "recruiter", "manager"]) {
        currentUser = { userId: `u-${deniedRole}`, tenantId: "t1", roles: [deniedRole], permissions: [] };
        const res = await sendRequest(app, "POST", "/api/v1/payroll/suite/runs/run-1/remind-unopened", {
          body: { channel: "email" },
        });
        expect(res.status, `Role ${deniedRole} must be denied on remind-unopened`).toBe(403);
      }

      // Payroll admin: unknown run -> 404
      currentUser = {
        userId: "u-pay",
        email: "payroll@acme.com",
        tenantId: "t1",
        roles: ["payroll_admin"],
        permissions: [],
      };
      mockPrisma.payrollRun.findFirst.mockResolvedValueOnce(null);
      const missingRun = await sendRequest(app, "POST", "/api/v1/payroll/suite/runs/run-missing/remind-unopened", {
        body: {},
      });
      expect(missingRun.status).toBe(404);

      // Payroll admin: dispatches only for unopened slips, captures partial failure gracefully
      mockPrisma.payrollRun.findFirst.mockResolvedValueOnce({
        id: "run-dec",
        periodMonth: 12,
        periodYear: 2026,
      });
      mockPrisma.payslip.findMany.mockResolvedValueOnce([
        { id: "ps-1", employeeId: "emp-1" },
        { id: "ps-2", employeeId: "emp-2" },
      ]);
      mockPaydeskService.remindPayslip
        .mockResolvedValueOnce({ sent: true })
        .mockRejectedValueOnce(new Error("SMTP recipient bounced"));

      const okRemind = await sendRequest(app, "POST", "/api/v1/payroll/suite/runs/run-dec/remind-unopened", {
        body: { channel: "email", employeeIds: ["emp-1", "emp-2"] },
      });

      expect(okRemind.status).toBe(200);
      expect(okRemind.body.data.totalUnopened).toBe(2);
      expect(okRemind.body.data.remindedCount).toBe(1);
      expect(okRemind.body.data.failedCount).toBe(1);
      expect(okRemind.body.data.failures[0]).toMatchObject({
        payslipId: "ps-2",
        employeeId: "emp-2",
      });
      expect(mockPrisma.payslip.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: "t1",
            payrollRunId: "run-dec",
            openedAt: null,
            employeeId: { in: ["emp-1", "emp-2"] },
          }),
        })
      );
    });
  });

  // =========================================================================
  // 4. Statutory Compliance (Form 16 / Form 24Q / EPF ECR) Access Guards
  // =========================================================================
  describe("Statutory Compliance Access Guards (Form 16, Form 24Q, EPF ECR)", () => {
    it("restricts employee Form 16 strictly to own record and enforces Payroll/Finance RBAC on Form 24Q / Form 138 / Form 130", async () => {
      let currentUser: any = null;
      const app = buildInjectedApp("/api/compliance", complianceRouter, () => currentUser);

      // 1. Employee querying OTHER employee's Form 16 -> 403 FORBIDDEN_OTHER_EMPLOYEE_TAX_DATA
      currentUser = { userId: "u-emp1", tenantId: "t1", roles: ["employee"], permissions: [] };
      mockPrisma.employee.findFirst.mockResolvedValueOnce({ id: "emp-1", userId: "u-emp1", tenantId: "t1" });
      const otherForm16 = await sendRequest(
        app,
        "GET",
        "/api/compliance/forms/form-16?employeeId=emp-other&financialYear=2025-26"
      );
      expect(otherForm16.status).toBe(403);
      expect(otherForm16.body.code).toBe("FORBIDDEN_OTHER_EMPLOYEE_TAX_DATA");

      // 2. Employee querying OWN Form 16 -> 200 with live payslip totals (no mock fallback)
      mockPrisma.employee.findFirst
        .mockResolvedValueOnce({ id: "emp-1", userId: "u-emp1", tenantId: "t1" }) // resolveActorEmployee
        .mockResolvedValueOnce({
          id: "emp-1",
          tenantId: "t1",
          firstName: "Riya",
          lastName: "Sharma",
          employeeCode: "EMP-101",
          pan: "ABCDE1234F",
          taxRegime: "new",
        });
      mockPrisma.payslip.findMany.mockResolvedValueOnce([
        { periodYear: 2025, periodMonth: 4, grossSalary: 100000, breakdown: { deductions: { tds: 8000 } } },
        { periodYear: 2025, periodMonth: 5, grossSalary: 100000, breakdown: { deductions: { tds: 8000 } } },
      ]);
      const ownForm16 = await sendRequest(app, "GET", "/api/compliance/forms/form-16?financialYear=2025-26");
      expect(ownForm16.status).toBe(200);
      expect(ownForm16.body.success).toBe(true);
      expect(ownForm16.body.partA.totalTdsDeposited).toBe(16000);
      expect(ownForm16.body.partB.grossSalary).toBe(200000);

      // 3. Employee, recruiter, and manager are blocked on Form 24Q, Form 138, and Form 130
      for (const deniedRole of ["employee", "recruiter", "manager"]) {
        currentUser = { userId: `u-${deniedRole}`, tenantId: "t1", roles: [deniedRole], permissions: [] };
        expect((await sendRequest(app, "GET", "/api/compliance/forms/form-24q?financialYear=2025-26&quarter=Q1")).status).toBe(403);
        expect((await sendRequest(app, "GET", "/api/compliance/forms/form-138?financialYear=2026-27&quarter=Q1")).status).toBe(403);
        expect((await sendRequest(app, "GET", "/api/compliance/forms/form-130?financialYear=2026-27")).status).toBe(403);
      }

      // 4. Payroll Admin can generate Form 24Q with live deductee records
      currentUser = { userId: "u-pay", tenantId: "t1", roles: ["payroll_admin"], permissions: [] };
      mockPrisma.payslip.findMany.mockResolvedValueOnce([
        {
          employeeId: "emp-1",
          periodYear: 2025,
          periodMonth: 4,
          grossSalary: 100000,
          breakdown: { deductions: { tds: 10400 } },
          employee: { id: "emp-1", employeeCode: "EMP-101", firstName: "Riya", lastName: "Sharma", pan: "ABCDE1234F" },
        },
      ]);
      const form24qRes = await sendRequest(
        app,
        "GET",
        "/api/compliance/forms/form-24q?financialYear=2025-26&quarter=Q1"
      );
      expect(form24qRes.status).toBe(200);
      expect(form24qRes.body.annexureI.totalRecords).toBe(1);
      expect(form24qRes.body.annexureI.totalTaxDeducted).toBe(10400);
    });

    it("enforces strict admin/HR role gate on statutoryReturnsRouter (EPF ECR, Form 16, Form 24Q generation)", async () => {
      let currentUser: any = null;
      const app = buildInjectedApp("/api/payroll/statutory", statutoryReturnsRouter, () => currentUser);

      // Non-admin roles blocked with 403
      for (const deniedRole of ["employee", "manager", "recruiter", "payroll_admin"]) {
        currentUser = { userId: `u-${deniedRole}`, tenantId: "t1", roles: [deniedRole], permissions: [] };
        expect((await sendRequest(app, "GET", "/api/payroll/statutory/filings")).status).toBe(403);
        expect((await sendRequest(app, "POST", "/api/payroll/statutory/epf/generate", { body: { payrollRunId: "run-1" } })).status).toBe(403);
        expect((await sendRequest(app, "POST", "/api/payroll/statutory/form16/generate", { body: { employeeId: "emp-1" } })).status).toBe(403);
        expect((await sendRequest(app, "POST", "/api/payroll/statutory/form24q/generate", { body: { quarter: "Q1" } })).status).toBe(403);
      }

      // HR Admin allowed -> validates required params and generates EPF ECR, Form 16, Form 24Q
      currentUser = { userId: "u-hr", email: "hr@acme.com", tenantId: "t1", roles: ["hr_admin"], permissions: [] };

      const badEpf = await sendRequest(app, "POST", "/api/payroll/statutory/epf/generate", { body: {} });
      expect(badEpf.status).toBe(400);

      const okEpf = await sendRequest(app, "POST", "/api/payroll/statutory/epf/generate", {
        body: { payrollRunId: "run-apr-2026" },
      });
      expect(okEpf.status).toBe(201);
      expect(okEpf.body.fileName).toBe("EPF_ECR_202604.txt");
      expect(okEpf.body.totalMembers).toBe(25);

      const okF16 = await sendRequest(app, "POST", "/api/payroll/statutory/form16/generate", {
        body: { employeeId: "emp-1", financialYear: "2025-2026" },
      });
      expect(okF16.status).toBe(201);
      expect(okF16.body.form16.employeeCode).toBe("EMP-101");

      const ok24Q = await sendRequest(app, "POST", "/api/payroll/statutory/form24q/generate", {
        body: { financialYear: "2025-2026", quarter: "Q2", payrollRunId: "run-apr-2026" },
      });
      expect(ok24Q.status).toBe(201);
      expect(ok24Q.body.form24q.quarter).toBe("Q2");
    });
  });
});
