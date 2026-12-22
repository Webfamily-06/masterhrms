import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { state, mockDb, mockAuditLogMutation, mockAiGateway } = vi.hoisted(() => {
  const s: {
    user: any;
    settings: Map<string, any>;
    employees: any[];
    leaveTypes: any[];
    leaveRequests: any[];
    payslips: any[];
    tickets: any[];
    ticketComments: any[];
    attendance: any[];
    waLogs: any[];
    companyDocuments: any[];
    announcements: any[];
    audits: any[];
    aiRuntime: any;
    aiBudgetError: Error | null;
    aiRecordedUsage: Array<{ tenantId: string; capability: string; tokensIn: number; tokensOut: number }>;
  } = {
    user: null,
    settings: new Map(),
    employees: [],
    leaveTypes: [],
    leaveRequests: [],
    payslips: [],
    tickets: [],
    ticketComments: [],
    attendance: [],
    waLogs: [],
    companyDocuments: [],
    announcements: [],
    audits: [],
    aiRuntime: null,
    aiBudgetError: null,
    aiRecordedUsage: [],
  };

  const mockAuditLogMutation = vi.fn(async (params: any) => {
    const entry = { id: `audit-${s.audits.length + 1}`, createdAt: new Date(), ...params };
    s.audits.push(entry);
    return entry;
  });

  const mockAiGateway = {
    resolveRuntimeCredentials: vi.fn(async (_tenantId: string) => s.aiRuntime),
    assertWithinBudget: vi.fn(async (_tenantId: string, _cap: string, _est?: number) => {
      if (s.aiBudgetError) throw s.aiBudgetError;
      return { config: { monthlyTokenLimit: 500000 }, usage: { totalTokensUsed: 0 } };
    }),
    redactPii: vi.fn((text: string) =>
      String(text)
        .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]")
        .replace(/\b[6-9]\d{9}\b/g, "[REDACTED_PHONE]")
    ),
    checkAndRecordUsage: vi.fn(async (tenantId: string, capability: string, tokensIn: number, tokensOut: number) => {
      s.aiRecordedUsage.push({ tenantId, capability, tokensIn, tokensOut });
      return { totalTokensUsed: tokensIn + tokensOut };
    }),
  };

  const dbOps: any = {
    setting: {
      findUnique: vi.fn(async ({ where }: any) => {
        const key = `${where.scope_scopeId_key.scopeId}:${where.scope_scopeId_key.key}`;
        return s.settings.get(key) || null;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const key = `${where.scopeId}:${where.key}`;
        return s.settings.get(key) || null;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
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
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          s.employees.find((e) => {
            if (where?.tenantId && e.tenantId !== where.tenantId) return false;
            if (where?.id && e.id !== where.id) return false;
            if (where?.OR) {
              const matchedOr = where.OR.some((clause: any) => {
                if (clause.userId && e.userId === clause.userId) return true;
                if (clause.email && e.email.toLowerCase() === String(clause.email).toLowerCase()) return true;
                return false;
              });
              if (!matchedOr) return false;
            }
            if (where?.userId && e.userId !== where.userId) return false;
            if (where?.email) {
              const target = typeof where.email === "string" ? where.email : where.email.equals;
              if (target && e.email.toLowerCase() !== String(target).toLowerCase()) return false;
            }
            if (where?.status?.notIn && where.status.notIn.includes(e.status)) return false;
            return true;
          }) || null
        );
      }),
      findMany: vi.fn(async ({ where }: any) =>
        s.employees.filter((e) => {
          if (where?.tenantId && e.tenantId !== where.tenantId) return false;
          if (where?.managerId && e.managerId !== where.managerId) return false;
          if (where?.status && typeof where.status === "string" && e.status !== where.status) return false;
          if (where?.status?.not && e.status === where.status.not) return false;
          if (where?.status?.notIn && where.status.notIn.includes(e.status)) return false;
          return true;
        })
      ),
    },
    leaveType: {
      findMany: vi.fn(async ({ where }: any) =>
        s.leaveTypes.filter(
          (lt) => (!where?.tenantId || lt.tenantId === where.tenantId) && (!where?.status || lt.status === where.status)
        )
      ),
    },
    leaveRequest: {
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          s.leaveRequests.find((r) => {
            if (where?.tenantId && r.tenantId !== where.tenantId) return false;
            if (where?.employeeId && r.employeeId !== where.employeeId) return false;
            if (where?.status?.in && !where.status.in.includes(r.status)) return false;
            if (where?.startDate?.lte && new Date(r.startDate) > new Date(where.startDate.lte)) return false;
            if (where?.endDate?.gte && new Date(r.endDate) < new Date(where.endDate.gte)) return false;
            return true;
          }) || null
        );
      }),
      findMany: vi.fn(async ({ where }: any) =>
        s.leaveRequests
          .filter((r) => {
            if (where?.tenantId && r.tenantId !== where.tenantId) return false;
            if (where?.employeeId && typeof where.employeeId === "string" && r.employeeId !== where.employeeId) return false;
            if (where?.status && typeof where.status === "string" && r.status !== where.status) return false;
            if (where?.status?.in && !where.status.in.includes(r.status)) return false;
            if (where?.OR) {
              const matchedOr = where.OR.some((clause: any) => {
                if (clause.approverId && r.approverId === clause.approverId) return true;
                if (clause.employee?.managerId) {
                  const emp = s.employees.find((e) => e.id === r.employeeId);
                  if (emp?.managerId === clause.employee.managerId) return true;
                }
                return false;
              });
              if (!matchedOr) return false;
            }
            return true;
          })
          .map((r) => ({
            ...r,
            employee: s.employees.find((e) => e.id === r.employeeId) || null,
            leaveType: s.leaveTypes.find((lt) => lt.id === r.leaveTypeId) || null,
          }))
      ),
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `lr-wa-${s.leaveRequests.length + 1}`, createdAt: new Date(), ...data };
        s.leaveRequests.push(created);
        return created;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const target = s.leaveRequests.find((r) => r.id === where.id);
        if (target) Object.assign(target, data);
        return target;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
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
      findMany: vi.fn(async () => []),
    },
    payslip: {
      findFirst: vi.fn(async ({ where }: any) => {
        const matched = s.payslips
          .filter((p) => {
            if (where?.tenantId && p.tenantId !== where.tenantId) return false;
            if (where?.employeeId && p.employeeId !== where.employeeId) return false;
            if (where?.isPublished !== undefined && p.isPublished !== where.isPublished) return false;
            if (where?.periodMonth !== undefined && p.periodMonth !== where.periodMonth) return false;
            if (where?.periodYear !== undefined && p.periodYear !== where.periodYear) return false;
            return true;
          })
          .sort((a, b) => b.periodYear - a.periodYear || b.periodMonth - a.periodMonth);
        return matched[0] || null;
      }),
    },
    helpdeskTicket: {
      findMany: vi.fn(async ({ where }: any) =>
        s.tickets.filter((t) => {
          if (where?.tenantId && t.tenantId !== where.tenantId) return false;
          if (where?.employeeId && t.employeeId !== where.employeeId) return false;
          return true;
        })
      ),
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `tkt-wa-${s.tickets.length + 1}`, createdAt: new Date(), ...data };
        s.tickets.push(created);
        return created;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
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
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `cmt-${s.ticketComments.length + 1}`, createdAt: new Date(), ...data };
        s.ticketComments.push(created);
        return created;
      }),
    },
    attendance: {
      findMany: vi.fn(async ({ where }: any) =>
        s.attendance.filter((a) => {
          if (where?.tenantId && a.tenantId !== where.tenantId) return false;
          if (where?.employeeId && typeof where.employeeId === "string" && a.employeeId !== where.employeeId) return false;
          if (where?.employeeId?.in && !where.employeeId.in.includes(a.employeeId)) return false;
          return true;
        })
      ),
    },
    companyDocument: {
      findMany: vi.fn(async ({ where }: any) =>
        s.companyDocuments.filter((d) => !where?.tenantId || d.tenantId === where.tenantId)
      ),
    },
    announcement: {
      findMany: vi.fn(async ({ where }: any) =>
        s.announcements.filter((a) => !where?.tenantId || a.tenantId === where.tenantId)
      ),
    },
    whatsAppBotMessageLog: {
      findMany: vi.fn(async ({ where }: any) =>
        s.waLogs.filter((l) => {
          if (where?.tenantId && l.tenantId !== where.tenantId) return false;
          if (where?.employeeId && l.employeeId !== where.employeeId) return false;
          return true;
        })
      ),
      create: vi.fn(async ({ data }: any) => {
        const created = { id: `walog-${s.waLogs.length + 1}`, createdAt: new Date(), ...data };
        s.waLogs.push(created);
        return created;
      }),
    },
    whatsAppBotConfig: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
    },
  };

  return { state: s, mockDb: dbOps, mockAuditLogMutation, mockAiGateway };
});

vi.mock("../prisma", () => ({
  rawPrisma: mockDb,
  prisma: mockDb,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockDb,
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: mockAuditLogMutation,
    log: mockAuditLogMutation,
  },
}));

vi.mock("../services/ai-gateway.service", () => ({
  TenantAiGatewayService: mockAiGateway,
}));

vi.mock("../services/leave.service", () => {
  class LeaveHttpError extends Error {
    status: number;
    code?: string;
    details?: any;
    constructor(message: string, status = 400, code?: string, details?: any) {
      super(message);
      this.status = status;
      this.code = code;
      this.details = details;
    }
  }
  return {
    LeaveHttpError,
    LeaveService: {
      getEmployeeDetailedBalances: vi.fn(async (_tenantId: string, employeeId: string) =>
        state.leaveTypes.map((lt) => {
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
        })
      ),
      validateDryRun: vi.fn(async (opts: any) => {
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
      submitApplication: vi.fn(async (tenantId: string, employeeId: string, data: any) => {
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
      cancelApplication: vi.fn(async (tenantId: string, requestId: string, _actorId: string, reason?: string) => {
        await mockDb.leaveRequest.updateMany({
          where: { id: requestId, tenantId },
          data: { status: "cancelled", rejectionReason: reason },
        });
        return { id: requestId, status: "cancelled" };
      }),
    },
  };
});

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!state.user) return res.status(401).json({ error: "Unauthorized" });
    req.user = state.user;
    return next();
  },
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../middleware/entitlements", () => ({
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

import {
  parseWhatsAppEssCommand,
  executeWhatsAppEssIntent,
  clearWhatsAppPendingPreviewCache,
} from "../services/whatsapp-ess-engine.service";
import { HrCopilotAgentService } from "../services/hr-copilot-agent.service";
import { meWhatsappBotRouter, hrWhatsappBotRouter } from "../routes/whatsapp-ess.routes";

function buildWhatsAppTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/me/whatsapp-bot", meWhatsappBotRouter);
  app.use("/api/hr/whatsapp-bot", hrWhatsappBotRouter);
  return app;
}

async function reqJson(
  app: express.Express,
  method: string,
  path: string,
  body?: any
): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr: any = server.address();
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: payload
            ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
            : {},
        },
        (res) => {
          let raw = "";
          res.on("data", (chunk) => (raw += chunk));
          res.on("end", () => {
            server.close(() => {
              try {
                resolve({ status: res.statusCode || 500, body: raw ? JSON.parse(raw) : {} });
              } catch {
                resolve({ status: res.statusCode || 500, body: raw });
              }
            });
          });
        }
      );
      req.on("error", (err) => server.close(() => reject(err)));
      if (payload) req.write(payload);
      req.end();
    });
  });
}

function seedFixture() {
  clearWhatsAppPendingPreviewCache();
  state.settings.clear();
  state.leaveRequests = [];
  state.tickets = [];
  state.ticketComments = [];
  state.waLogs = [];
  state.audits = [];
  state.aiRuntime = null;
  state.aiBudgetError = null;
  state.aiRecordedUsage = [];

  state.employees = [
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
      managerId: null,
      departmentId: "dept-eng",
      branchId: "br-1",
      status: "active",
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
      branchId: "br-1",
      status: "active",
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
    {
      id: "att-today",
      tenantId: "t-1",
      employeeId: "emp-ic",
      date: new Date(),
      status: "present",
      checkIn: new Date(),
      checkOut: null,
    },
  ];

  state.companyDocuments = [
    {
      id: "doc-wfh",
      tenantId: "t-1",
      title: "Hybrid & Remote Work Reimbursement Policy",
      notes: "Eligible employees receive up to INR 2,500 per month for home broadband and ergonomic accessories.",
    },
  ];

  state.announcements = [
    {
      id: "ann-1",
      tenantId: "t-1",
      title: "Annual Wellness Stipend",
      summary: "All full-time staff can claim wellness reimbursement via FBP claims.",
      status: "published",
    },
  ];
}

describe("Phase 3b — Live WhatsApp Natural-Language Super Agent & Optional TenantAiGatewayService LLM Augmentation", () => {
  beforeEach(() => {
    seedFixture();
    vi.clearAllMocks();
  });

  // =========================================================================
  // 1. WHATSAPP LEGACY BACKWARD COMPATIBILITY + NL ROUTING
  // =========================================================================
  describe("1. WhatsApp Engine — Legacy Commands + Natural-Language Copilot + 2-Step Confirm & 7-Day Undo", () => {
    it("preserves 100% backward compatibility with legacy uppercase commands", async () => {
      const emp = state.employees[1];

      expect(parseWhatsAppEssCommand("BALANCE").intent).toBe("leave_balance");
      expect(parseWhatsAppEssCommand("LEAVE BALANCE").intent).toBe("leave_balance");
      expect(parseWhatsAppEssCommand("PUNCH IN").intent).toBe("attendance_status");
      expect(parseWhatsAppEssCommand("PAYSLIP").intent).toBe("payslip_latest");
      expect(parseWhatsAppEssCommand("APPLY LEAVE 2 CL Family event").intent).toBe("apply_leave");
      expect(parseWhatsAppEssCommand("TICKET Laptop keyboard stuck").intent).toBe("create_ticket");

      // Legacy BALANCE
      const bal = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "BALANCE",
        fromPhone: emp.phone,
      });
      expect(bal.parsedIntent).toBe("leave_balance");
      expect(bal.executionStatus).toBe("processed");
      expect(bal.replyText).toContain("Sick Leave (SL)");
      expect(bal.replyText).toContain("Casual Leave (CL)");

      // Legacy PUNCH IN
      const att = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "PUNCH IN",
        fromPhone: emp.phone,
      });
      expect(att.parsedIntent).toBe("attendance_status");
      expect(att.replyText).toContain("Attendance Summary for Sarah");
      expect(att.replyText).toContain("PRESENT");

      // Legacy APPLY LEAVE <days> <type> <reason> executes immediately as before
      const legacyLeave = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "APPLY LEAVE 2 CL Family wedding",
        fromPhone: emp.phone,
      });
      expect(legacyLeave.parsedIntent).toBe("apply_leave");
      expect(legacyLeave.linkedEntityType).toBe("LeaveRequest");
      expect(state.leaveRequests).toHaveLength(1);
      expect(state.leaveRequests[0].days).toBe(2);
      expect(legacyLeave.replyText).toContain("Leave request submitted!");

      // Legacy PAYSLIP
      const slip = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "PAYSLIP",
        fromPhone: emp.phone,
      });
      expect(slip.parsedIntent).toBe("payslip_latest");
      expect(slip.linkedEntityId).toBe("ps-nov-pub");
      expect(slip.replyText).toContain("11/2026");
    });

    it("routes natural-language queries through HrCopilotAgentService: Check balance, November payslip, Apply sick leave preview -> CONFIRM -> UNDO", async () => {
      const emp = state.employees[1];
      const refDate = "2026-12-22";

      // Natural language leave balance
      expect(parseWhatsAppEssCommand("Check my leave balance").intent).toBe("unknown");
      expect(parseWhatsAppEssCommand("How many leaves do I have left?").intent).toBe("unknown");
      const nlBal = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "Check my leave balance",
        fromPhone: emp.phone,
        referenceDate: refDate,
      });
      expect(nlBal.parsedIntent).toBe("check_leave_balance");
      expect(nlBal.executionStatus).toBe("processed");
      expect(nlBal.replyText).toContain("37 total leave day(s) remaining");
      expect(nlBal.copilot?.data?.totalRemaining).toBe(37);

      // Natural language month-specific payslip (strictly published only)
      const nlPayslip = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "Send my November payslip",
        fromPhone: emp.phone,
        referenceDate: refDate,
      });
      expect(nlPayslip.parsedIntent).toBe("view_payslip");
      expect(nlPayslip.linkedEntityType).toBe("Payslip");
      expect(nlPayslip.linkedEntityId).toBe("ps-nov-pub");
      expect(nlPayslip.replyText).toContain("2026-11");
      expect(nlPayslip.replyText).toContain("86,000");

      // Step 1: Natural-language leave request -> Dry-Run Preview (ZERO DB writes yet!)
      const preview = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "Apply sick leave tomorrow",
        fromPhone: emp.phone,
        referenceDate: refDate,
      });
      expect(preview.parsedIntent).toBe("apply_leave");
      expect(preview.executionStatus).toBe("processed");
      expect(preview.copilot?.requiresConfirmation).toBe(true);
      expect(preview.copilot?.preview?.leaveTypeName).toBe("Sick Leave");
      expect(preview.copilot?.preview?.startDate).toBe("2026-12-23");
      expect(preview.replyText).toContain("Dry-Run Preview");
      expect(preview.replyText).toContain("Reply YES or CONFIRM");
      expect(state.leaveRequests).toHaveLength(0);

      // Step 2: Reply "CONFIRM" -> Executes leave creation & records 7-day reversible receipt
      const confirmed = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "CONFIRM",
        fromPhone: emp.phone,
        referenceDate: refDate,
      });
      expect(confirmed.executionStatus).toBe("processed");
      expect(confirmed.parsedIntent).toBe("apply_leave");
      expect(confirmed.linkedEntityType).toBe("LeaveRequest");
      expect(state.leaveRequests).toHaveLength(1);
      expect(state.leaveRequests[0].status).toBe("pending");
      expect(confirmed.copilot?.confirmed).toBe(true);
      expect(confirmed.copilot?.receipt?.channel).toBe("whatsapp");
      expect(confirmed.replyText).toContain("Reply UNDO within 7 days");

      // Step 3: Reply "UNDO" -> Rolls back LeaveRequest within 7-day window!
      const undone = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "UNDO",
        fromPhone: emp.phone,
        referenceDate: refDate,
      });
      expect(undone.executionStatus).toBe("processed");
      expect(undone.parsedIntent).toBe("copilot_undo");
      expect(undone.copilot?.undone).toBe(true);
      expect(undone.copilot?.receipt?.status).toBe("undone");
      expect(state.leaveRequests[0].status).toBe("cancelled");
      expect(undone.replyText).toContain("Action undone!");
    });

    it("supports natural-language ticket preview -> YES execute -> 'Undo last action' rollback, NO cancel, and enforces RBAC on team attendance", async () => {
      const emp = state.employees[1];

      // Preview -> NO cancels cleanly
      const prev1 = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "Raise payroll ticket: HRA mismatch",
        fromPhone: emp.phone,
      });
      expect(prev1.copilot?.requiresConfirmation).toBe(true);
      expect(state.tickets).toHaveLength(0);

      const cancelled = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "NO",
        fromPhone: emp.phone,
      });
      expect(cancelled.parsedIntent).toBe("copilot_cancel");
      expect(cancelled.replyText).toContain("Cancelled pending preview");

      // Re-preview -> YES executes -> "Undo last action" rolls back
      await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "Raise payroll ticket: HRA mismatch",
        fromPhone: emp.phone,
      });
      const execTicket = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "YES",
        fromPhone: emp.phone,
      });
      expect(execTicket.linkedEntityType).toBe("HelpdeskTicket");
      expect(state.tickets).toHaveLength(1);
      expect(state.tickets[0].category).toBe("Payroll & Salary");
      expect(state.tickets[0].subject).toBe("HRA mismatch");

      const undoTicket = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "Undo last action",
        fromPhone: emp.phone,
      });
      expect(undoTicket.copilot?.undone).toBe(true);
      expect(state.tickets[0].status).toBe("cancelled");

      // Plain IC requesting team attendance via WhatsApp -> denied cleanly without crashing
      const deniedAtt = await executeWhatsAppEssIntent({
        db: mockDb,
        tenantId: "t-1",
        employee: emp,
        rawMessage: "Show team attendance today",
        fromPhone: emp.phone,
      });
      expect(deniedAtt.executionStatus).toBe("denied");
      expect(deniedAtt.replyText).toContain("Access denied");
    });

    it("executes WhatsApp NL preview -> CONFIRM -> UNDO over Express /api/me/whatsapp-bot/send route", async () => {
      const app = buildWhatsAppTestApp();
      state.user = {
        userId: "u-ic",
        tenantId: "t-1",
        email: "sarah@acme.com",
        roles: ["employee"],
        permissions: ["hrm.leave.view"],
      };

      const r1 = await reqJson(app, "POST", "/api/me/whatsapp-bot/send", {
        message: "Apply sick leave tomorrow",
      });
      expect(r1.status).toBe(201);
      expect(r1.body.copilot?.requiresConfirmation).toBe(true);
      expect(state.leaveRequests).toHaveLength(0);

      const r2 = await reqJson(app, "POST", "/api/me/whatsapp-bot/send", {
        message: "CONFIRM",
      });
      expect(r2.status).toBe(201);
      expect(state.leaveRequests).toHaveLength(1);

      const r3 = await reqJson(app, "POST", "/api/me/whatsapp-bot/send", {
        message: "UNDO",
      });
      expect(r3.status).toBe(201);
      expect(state.leaveRequests[0].status).toBe("cancelled");
    });
  });

  // =========================================================================
  // 2. OPTIONAL AI GATEWAY LLM AUGMENTATION & ZERO-CRASH FALLBACK
  // =========================================================================
  describe("2. HrCopilotAgentService — Optional TenantAiGatewayService LLM Augmentation & Graceful Fallback", () => {
    it("invokes TenantAiGatewayService ONLY on open-ended policy questions when configured, redacts PII, records token usage, and skips LLM on deterministic intents", async () => {
      state.aiRuntime = {
        tenantId: "t-1",
        provider: "gemini",
        model: "gemini-1.5-flash",
        apiKey: "AIzaSy-test-key-123456",
        piiRedactionEnabled: true,
        monthlyTokenLimit: 500000,
        enabledCapabilities: { advisor: true, assistant: true, document: true, image: true },
        source: "gateway_vault",
      };

      let capturedBody = "";
      const mockFetch = vi.fn(async (_url: any, init: any) => {
        capturedBody = String(init?.body || "");
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: "Under the Hybrid & Remote Work Reimbursement Policy, eligible employees can claim up to INR 2,500/month for broadband and ergonomic gear.",
                    },
                  ],
                },
              },
            ],
            usageMetadata: { promptTokenCount: 90, candidatesTokenCount: 42 },
          }),
        } as any;
      });

      // Deterministic intent must NEVER call AI Gateway or fetch!
      const detRes = await HrCopilotAgentService.handleQuery({
        tenantId: "t-1",
        employee: state.employees[1],
        userId: "u-ic",
        email: "sarah@acme.com",
        roles: ["employee"],
        message: "Check my leave balance",
        channel: "web",
        fetchImpl: mockFetch as any,
      });
      expect(detRes.intent).toBe("check_leave_balance");
      expect(mockAiGateway.resolveRuntimeCredentials).not.toHaveBeenCalled();
      expect(mockFetch).not.toHaveBeenCalled();

      // Open-ended policy question WITH PII -> calls Gemini via TenantAiGatewayService with PII redacted!
      const llmRes = await HrCopilotAgentService.handleQuery({
        tenantId: "t-1",
        employee: state.employees[1],
        userId: "u-ic",
        email: "sarah@acme.com",
        roles: ["employee"],
        message: "What is our remote work reimbursement policy? Contact me at sarah@acme.com or 9811223344.",
        channel: "web",
        fetchImpl: mockFetch as any,
      });
      expect(llmRes.intent).toBe("policy_help");
      expect(llmRes.llmAugmented).toBe(true);
      expect(llmRes.provider).toBe("gemini");
      expect(llmRes.model).toBe("gemini-1.5-flash");
      expect(llmRes.reply).toContain("INR 2,500/month");
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(capturedBody).not.toContain("sarah@acme.com");
      expect(capturedBody).not.toContain("9811223344");
      expect(capturedBody).toContain("[REDACTED_EMAIL]");
      expect(capturedBody).toContain("[REDACTED_PHONE]");
      expect(state.aiRecordedUsage).toHaveLength(1);
      expect(state.aiRecordedUsage[0]).toMatchObject({
        tenantId: "t-1",
        capability: "assistant",
        tokensIn: 90,
        tokensOut: 42,
      });
    });

    it("falls back gracefully with zero crash when AI Gateway is unconfigured, over budget, or provider errors/times out", async () => {
      // Case A: Unconfigured (no API key)
      state.aiRuntime = null;
      const unconfiguredRes = await HrCopilotAgentService.handleQuery({
        tenantId: "t-1",
        employee: state.employees[1],
        userId: "u-ic",
        email: "sarah@acme.com",
        roles: ["employee"],
        message: "What is our remote work reimbursement policy?",
        channel: "web",
      });
      expect(unconfiguredRes.ok).toBe(true);
      expect(unconfiguredRes.intent).toBe("policy_help");
      expect(unconfiguredRes.llmAugmented).toBe(false);
      expect(unconfiguredRes.reply).toContain("Hybrid & Remote Work Reimbursement Policy");
      expect(Array.isArray(unconfiguredRes.data.suggestions)).toBe(true);
      expect(unconfiguredRes.data.suggestions.length).toBeGreaterThan(0);

      // Case B: Configured but provider returns HTTP 500 / network error -> graceful fallback, never throws 500
      state.aiRuntime = {
        tenantId: "t-1",
        provider: "openai",
        model: "gpt-4o-mini",
        apiKey: "sk-test-openai-key",
        piiRedactionEnabled: true,
        monthlyTokenLimit: 500000,
        enabledCapabilities: { advisor: true, assistant: true, document: true, image: true },
        source: "gateway_vault",
      };
      const failingFetch = vi.fn(async () => {
        throw new Error("ETIMEDOUT upstream LLM");
      });
      const timeoutRes = await HrCopilotAgentService.handleQuery({
        tenantId: "t-1",
        employee: state.employees[1],
        userId: "u-ic",
        email: "sarah@acme.com",
        roles: ["employee"],
        message: "Explain our remote work policy",
        channel: "whatsapp",
        fetchImpl: failingFetch as any,
      });
      expect(timeoutRes.ok).toBe(true);
      expect(timeoutRes.llmAugmented).toBe(false);
      expect(timeoutRes.reply).toContain("Hybrid & Remote Work Reimbursement Policy");

      // Case C: Monthly token budget exceeded -> graceful fallback, never throws 429/500
      state.aiBudgetError = new Error("AI_TOKEN_BUDGET_EXCEEDED");
      const budgetRes = await HrCopilotAgentService.handleQuery({
        tenantId: "t-1",
        employee: state.employees[1],
        userId: "u-ic",
        email: "sarah@acme.com",
        roles: ["employee"],
        message: "How does onboarding work here?",
        channel: "web",
      });
      expect(budgetRes.ok).toBe(true);
      expect(budgetRes.llmAugmented).toBe(false);
      expect(budgetRes.data.suggestions.length).toBeGreaterThan(0);
    });

    it("returns workspace leave policy catalog (200 OK) when an HR Admin without an Employee row runs 'Check my leave balance'", async () => {
      const hrRes = await HrCopilotAgentService.handleQuery({
        tenantId: "t-1",
        employee: null,
        userId: "u-admin-no-emp",
        email: "admin@acme.com",
        roles: ["hr_admin"],
        isHrOrAdmin: true,
        message: "Check my leave balance",
        channel: "web",
      });
      expect(hrRes.ok).toBe(true);
      expect(hrRes.intent).toBe("check_leave_balance");
      expect(hrRes.data.scope).toBe("workspace_policy_catalog");
      expect(hrRes.data.balances).toHaveLength(3);
      expect(hrRes.reply).toContain("Sick Leave");
    });
  });
});
