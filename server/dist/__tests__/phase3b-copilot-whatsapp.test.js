"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockDb, mockAuditLogMutation, mockAiGateway } = vitest_1.vi.hoisted(() => {
    const s = {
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
    const mockAuditLogMutation = vitest_1.vi.fn(async (params) => {
        const entry = { id: `audit-${s.audits.length + 1}`, createdAt: new Date(), ...params };
        s.audits.push(entry);
        return entry;
    });
    const mockAiGateway = {
        resolveRuntimeCredentials: vitest_1.vi.fn(async (_tenantId) => s.aiRuntime),
        assertWithinBudget: vitest_1.vi.fn(async (_tenantId, _cap, _est) => {
            if (s.aiBudgetError)
                throw s.aiBudgetError;
            return { config: { monthlyTokenLimit: 500000 }, usage: { totalTokensUsed: 0 } };
        }),
        redactPii: vitest_1.vi.fn((text) => String(text)
            .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]")
            .replace(/\b[6-9]\d{9}\b/g, "[REDACTED_PHONE]")),
        checkAndRecordUsage: vitest_1.vi.fn(async (tenantId, capability, tokensIn, tokensOut) => {
            s.aiRecordedUsage.push({ tenantId, capability, tokensIn, tokensOut });
            return { totalTokensUsed: tokensIn + tokensOut };
        }),
    };
    const dbOps = {
        setting: {
            findUnique: vitest_1.vi.fn(async ({ where }) => {
                const key = `${where.scope_scopeId_key.scopeId}:${where.scope_scopeId_key.key}`;
                return s.settings.get(key) || null;
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const key = `${where.scopeId}:${where.key}`;
                return s.settings.get(key) || null;
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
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
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.employees.find((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.id && e.id !== where.id)
                        return false;
                    if (where?.OR) {
                        const matchedOr = where.OR.some((clause) => {
                            if (clause.userId && e.userId === clause.userId)
                                return true;
                            if (clause.email && e.email.toLowerCase() === String(clause.email).toLowerCase())
                                return true;
                            return false;
                        });
                        if (!matchedOr)
                            return false;
                    }
                    if (where?.userId && e.userId !== where.userId)
                        return false;
                    if (where?.email) {
                        const target = typeof where.email === "string" ? where.email : where.email.equals;
                        if (target && e.email.toLowerCase() !== String(target).toLowerCase())
                            return false;
                    }
                    if (where?.status?.notIn && where.status.notIn.includes(e.status))
                        return false;
                    return true;
                }) || null);
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => s.employees.filter((e) => {
                if (where?.tenantId && e.tenantId !== where.tenantId)
                    return false;
                if (where?.managerId && e.managerId !== where.managerId)
                    return false;
                if (where?.status && typeof where.status === "string" && e.status !== where.status)
                    return false;
                if (where?.status?.not && e.status === where.status.not)
                    return false;
                if (where?.status?.notIn && where.status.notIn.includes(e.status))
                    return false;
                return true;
            })),
        },
        leaveType: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.leaveTypes.filter((lt) => (!where?.tenantId || lt.tenantId === where.tenantId) && (!where?.status || lt.status === where.status))),
        },
        leaveRequest: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.leaveRequests.find((r) => {
                    if (where?.tenantId && r.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && r.employeeId !== where.employeeId)
                        return false;
                    if (where?.status?.in && !where.status.in.includes(r.status))
                        return false;
                    if (where?.startDate?.lte && new Date(r.startDate) > new Date(where.startDate.lte))
                        return false;
                    if (where?.endDate?.gte && new Date(r.endDate) < new Date(where.endDate.gte))
                        return false;
                    return true;
                }) || null);
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => s.leaveRequests
                .filter((r) => {
                if (where?.tenantId && r.tenantId !== where.tenantId)
                    return false;
                if (where?.employeeId && typeof where.employeeId === "string" && r.employeeId !== where.employeeId)
                    return false;
                if (where?.status && typeof where.status === "string" && r.status !== where.status)
                    return false;
                if (where?.status?.in && !where.status.in.includes(r.status))
                    return false;
                if (where?.OR) {
                    const matchedOr = where.OR.some((clause) => {
                        if (clause.approverId && r.approverId === clause.approverId)
                            return true;
                        if (clause.employee?.managerId) {
                            const emp = s.employees.find((e) => e.id === r.employeeId);
                            if (emp?.managerId === clause.employee.managerId)
                                return true;
                        }
                        return false;
                    });
                    if (!matchedOr)
                        return false;
                }
                return true;
            })
                .map((r) => ({
                ...r,
                employee: s.employees.find((e) => e.id === r.employeeId) || null,
                leaveType: s.leaveTypes.find((lt) => lt.id === r.leaveTypeId) || null,
            }))),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `lr-wa-${s.leaveRequests.length + 1}`, createdAt: new Date(), ...data };
                s.leaveRequests.push(created);
                return created;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const target = s.leaveRequests.find((r) => r.id === where.id);
                if (target)
                    Object.assign(target, data);
                return target;
            }),
            updateMany: vitest_1.vi.fn(async ({ where, data }) => {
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
            findMany: vitest_1.vi.fn(async () => []),
        },
        payslip: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const matched = s.payslips
                    .filter((p) => {
                    if (where?.tenantId && p.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && p.employeeId !== where.employeeId)
                        return false;
                    if (where?.isPublished !== undefined && p.isPublished !== where.isPublished)
                        return false;
                    if (where?.periodMonth !== undefined && p.periodMonth !== where.periodMonth)
                        return false;
                    if (where?.periodYear !== undefined && p.periodYear !== where.periodYear)
                        return false;
                    return true;
                })
                    .sort((a, b) => b.periodYear - a.periodYear || b.periodMonth - a.periodMonth);
                return matched[0] || null;
            }),
        },
        helpdeskTicket: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.tickets.filter((t) => {
                if (where?.tenantId && t.tenantId !== where.tenantId)
                    return false;
                if (where?.employeeId && t.employeeId !== where.employeeId)
                    return false;
                return true;
            })),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `tkt-wa-${s.tickets.length + 1}`, createdAt: new Date(), ...data };
                s.tickets.push(created);
                return created;
            }),
            updateMany: vitest_1.vi.fn(async ({ where, data }) => {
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
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `cmt-${s.ticketComments.length + 1}`, createdAt: new Date(), ...data };
                s.ticketComments.push(created);
                return created;
            }),
        },
        attendance: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.attendance.filter((a) => {
                if (where?.tenantId && a.tenantId !== where.tenantId)
                    return false;
                if (where?.employeeId && typeof where.employeeId === "string" && a.employeeId !== where.employeeId)
                    return false;
                if (where?.employeeId?.in && !where.employeeId.in.includes(a.employeeId))
                    return false;
                return true;
            })),
        },
        companyDocument: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.companyDocuments.filter((d) => !where?.tenantId || d.tenantId === where.tenantId)),
        },
        announcement: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.announcements.filter((a) => !where?.tenantId || a.tenantId === where.tenantId)),
        },
        whatsAppBotMessageLog: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.waLogs.filter((l) => {
                if (where?.tenantId && l.tenantId !== where.tenantId)
                    return false;
                if (where?.employeeId && l.employeeId !== where.employeeId)
                    return false;
                return true;
            })),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = { id: `walog-${s.waLogs.length + 1}`, createdAt: new Date(), ...data };
                s.waLogs.push(created);
                return created;
            }),
        },
        whatsAppBotConfig: {
            findUnique: vitest_1.vi.fn(async () => null),
            findFirst: vitest_1.vi.fn(async () => null),
        },
    };
    return { state: s, mockDb: dbOps, mockAuditLogMutation, mockAiGateway };
});
vitest_1.vi.mock("../prisma", () => ({
    rawPrisma: mockDb,
    prisma: mockDb,
}));
vitest_1.vi.mock("../context/tenant-context", () => ({
    getTenantDb: () => mockDb,
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: {
        logMutation: mockAuditLogMutation,
        log: mockAuditLogMutation,
    },
}));
vitest_1.vi.mock("../services/ai-gateway.service", () => ({
    TenantAiGatewayService: mockAiGateway,
}));
vitest_1.vi.mock("../services/leave.service", () => {
    class LeaveHttpError extends Error {
        status;
        code;
        details;
        constructor(message, status = 400, code, details) {
            super(message);
            this.status = status;
            this.code = code;
            this.details = details;
        }
    }
    return {
        LeaveHttpError,
        LeaveService: {
            getEmployeeDetailedBalances: vitest_1.vi.fn(async (_tenantId, employeeId) => state.leaveTypes.map((lt) => {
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
            })),
            validateDryRun: vitest_1.vi.fn(async (opts) => {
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
            submitApplication: vitest_1.vi.fn(async (tenantId, employeeId, data) => {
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
            cancelApplication: vitest_1.vi.fn(async (tenantId, requestId, _actorId, reason) => {
                await mockDb.leaveRequest.updateMany({
                    where: { id: requestId, tenantId },
                    data: { status: "cancelled", rejectionReason: reason },
                });
                return { id: requestId, status: "cancelled" };
            }),
        },
    };
});
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!state.user)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = state.user;
        return next();
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../middleware/entitlements", () => ({
    requireAddon: () => (_req, _res, next) => next(),
}));
const whatsapp_ess_engine_service_1 = require("../services/whatsapp-ess-engine.service");
const hr_copilot_agent_service_1 = require("../services/hr-copilot-agent.service");
const whatsapp_ess_routes_1 = require("../routes/whatsapp-ess.routes");
function buildWhatsAppTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/me/whatsapp-bot", whatsapp_ess_routes_1.meWhatsappBotRouter);
    app.use("/api/hr/whatsapp-bot", whatsapp_ess_routes_1.hrWhatsappBotRouter);
    return app;
}
async function reqJson(app, method, path, body) {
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
                    server.close(() => {
                        try {
                            resolve({ status: res.statusCode || 500, body: raw ? JSON.parse(raw) : {} });
                        }
                        catch {
                            resolve({ status: res.statusCode || 500, body: raw });
                        }
                    });
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
function seedFixture() {
    (0, whatsapp_ess_engine_service_1.clearWhatsAppPendingPreviewCache)();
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
(0, vitest_1.describe)("Phase 3b — Live WhatsApp Natural-Language Super Agent & Optional TenantAiGatewayService LLM Augmentation", () => {
    (0, vitest_1.beforeEach)(() => {
        seedFixture();
        vitest_1.vi.clearAllMocks();
    });
    // =========================================================================
    // 1. WHATSAPP LEGACY BACKWARD COMPATIBILITY + NL ROUTING
    // =========================================================================
    (0, vitest_1.describe)("1. WhatsApp Engine — Legacy Commands + Natural-Language Copilot + 2-Step Confirm & 7-Day Undo", () => {
        (0, vitest_1.it)("preserves 100% backward compatibility with legacy uppercase commands", async () => {
            const emp = state.employees[1];
            (0, vitest_1.expect)((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("BALANCE").intent).toBe("leave_balance");
            (0, vitest_1.expect)((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("LEAVE BALANCE").intent).toBe("leave_balance");
            (0, vitest_1.expect)((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("PUNCH IN").intent).toBe("attendance_status");
            (0, vitest_1.expect)((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("PAYSLIP").intent).toBe("payslip_latest");
            (0, vitest_1.expect)((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("APPLY LEAVE 2 CL Family event").intent).toBe("apply_leave");
            (0, vitest_1.expect)((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("TICKET Laptop keyboard stuck").intent).toBe("create_ticket");
            // Legacy BALANCE
            const bal = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "BALANCE",
                fromPhone: emp.phone,
            });
            (0, vitest_1.expect)(bal.parsedIntent).toBe("leave_balance");
            (0, vitest_1.expect)(bal.executionStatus).toBe("processed");
            (0, vitest_1.expect)(bal.replyText).toContain("Sick Leave (SL)");
            (0, vitest_1.expect)(bal.replyText).toContain("Casual Leave (CL)");
            // Legacy PUNCH IN
            const att = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "PUNCH IN",
                fromPhone: emp.phone,
            });
            (0, vitest_1.expect)(att.parsedIntent).toBe("attendance_status");
            (0, vitest_1.expect)(att.replyText).toContain("Attendance Summary for Sarah");
            (0, vitest_1.expect)(att.replyText).toContain("PRESENT");
            // Legacy APPLY LEAVE <days> <type> <reason> executes immediately as before
            const legacyLeave = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "APPLY LEAVE 2 CL Family wedding",
                fromPhone: emp.phone,
            });
            (0, vitest_1.expect)(legacyLeave.parsedIntent).toBe("apply_leave");
            (0, vitest_1.expect)(legacyLeave.linkedEntityType).toBe("LeaveRequest");
            (0, vitest_1.expect)(state.leaveRequests).toHaveLength(1);
            (0, vitest_1.expect)(state.leaveRequests[0].days).toBe(2);
            (0, vitest_1.expect)(legacyLeave.replyText).toContain("Leave request submitted!");
            // Legacy PAYSLIP
            const slip = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "PAYSLIP",
                fromPhone: emp.phone,
            });
            (0, vitest_1.expect)(slip.parsedIntent).toBe("payslip_latest");
            (0, vitest_1.expect)(slip.linkedEntityId).toBe("ps-nov-pub");
            (0, vitest_1.expect)(slip.replyText).toContain("11/2026");
        });
        (0, vitest_1.it)("routes natural-language queries through HrCopilotAgentService: Check balance, November payslip, Apply sick leave preview -> CONFIRM -> UNDO", async () => {
            const emp = state.employees[1];
            const refDate = "2026-12-22";
            // Natural language leave balance
            (0, vitest_1.expect)((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("Check my leave balance").intent).toBe("unknown");
            (0, vitest_1.expect)((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("How many leaves do I have left?").intent).toBe("unknown");
            const nlBal = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "Check my leave balance",
                fromPhone: emp.phone,
                referenceDate: refDate,
            });
            (0, vitest_1.expect)(nlBal.parsedIntent).toBe("check_leave_balance");
            (0, vitest_1.expect)(nlBal.executionStatus).toBe("processed");
            (0, vitest_1.expect)(nlBal.replyText).toContain("37 total leave day(s) remaining");
            (0, vitest_1.expect)(nlBal.copilot?.data?.totalRemaining).toBe(37);
            // Natural language month-specific payslip (strictly published only)
            const nlPayslip = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "Send my November payslip",
                fromPhone: emp.phone,
                referenceDate: refDate,
            });
            (0, vitest_1.expect)(nlPayslip.parsedIntent).toBe("view_payslip");
            (0, vitest_1.expect)(nlPayslip.linkedEntityType).toBe("Payslip");
            (0, vitest_1.expect)(nlPayslip.linkedEntityId).toBe("ps-nov-pub");
            (0, vitest_1.expect)(nlPayslip.replyText).toContain("2026-11");
            (0, vitest_1.expect)(nlPayslip.replyText).toContain("86,000");
            // Step 1: Natural-language leave request -> Dry-Run Preview (ZERO DB writes yet!)
            const preview = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "Apply sick leave tomorrow",
                fromPhone: emp.phone,
                referenceDate: refDate,
            });
            (0, vitest_1.expect)(preview.parsedIntent).toBe("apply_leave");
            (0, vitest_1.expect)(preview.executionStatus).toBe("processed");
            (0, vitest_1.expect)(preview.copilot?.requiresConfirmation).toBe(true);
            (0, vitest_1.expect)(preview.copilot?.preview?.leaveTypeName).toBe("Sick Leave");
            (0, vitest_1.expect)(preview.copilot?.preview?.startDate).toBe("2026-12-23");
            (0, vitest_1.expect)(preview.replyText).toContain("Dry-Run Preview");
            (0, vitest_1.expect)(preview.replyText).toContain("Reply YES or CONFIRM");
            (0, vitest_1.expect)(state.leaveRequests).toHaveLength(0);
            // Step 2: Reply "CONFIRM" -> Executes leave creation & records 7-day reversible receipt
            const confirmed = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "CONFIRM",
                fromPhone: emp.phone,
                referenceDate: refDate,
            });
            (0, vitest_1.expect)(confirmed.executionStatus).toBe("processed");
            (0, vitest_1.expect)(confirmed.parsedIntent).toBe("apply_leave");
            (0, vitest_1.expect)(confirmed.linkedEntityType).toBe("LeaveRequest");
            (0, vitest_1.expect)(state.leaveRequests).toHaveLength(1);
            (0, vitest_1.expect)(state.leaveRequests[0].status).toBe("pending");
            (0, vitest_1.expect)(confirmed.copilot?.confirmed).toBe(true);
            (0, vitest_1.expect)(confirmed.copilot?.receipt?.channel).toBe("whatsapp");
            (0, vitest_1.expect)(confirmed.replyText).toContain("Reply UNDO within 7 days");
            // Step 3: Reply "UNDO" -> Rolls back LeaveRequest within 7-day window!
            const undone = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "UNDO",
                fromPhone: emp.phone,
                referenceDate: refDate,
            });
            (0, vitest_1.expect)(undone.executionStatus).toBe("processed");
            (0, vitest_1.expect)(undone.parsedIntent).toBe("copilot_undo");
            (0, vitest_1.expect)(undone.copilot?.undone).toBe(true);
            (0, vitest_1.expect)(undone.copilot?.receipt?.status).toBe("undone");
            (0, vitest_1.expect)(state.leaveRequests[0].status).toBe("cancelled");
            (0, vitest_1.expect)(undone.replyText).toContain("Action undone!");
        });
        (0, vitest_1.it)("supports natural-language ticket preview -> YES execute -> 'Undo last action' rollback, NO cancel, and enforces RBAC on team attendance", async () => {
            const emp = state.employees[1];
            // Preview -> NO cancels cleanly
            const prev1 = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "Raise payroll ticket: HRA mismatch",
                fromPhone: emp.phone,
            });
            (0, vitest_1.expect)(prev1.copilot?.requiresConfirmation).toBe(true);
            (0, vitest_1.expect)(state.tickets).toHaveLength(0);
            const cancelled = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "NO",
                fromPhone: emp.phone,
            });
            (0, vitest_1.expect)(cancelled.parsedIntent).toBe("copilot_cancel");
            (0, vitest_1.expect)(cancelled.replyText).toContain("Cancelled pending preview");
            // Re-preview -> YES executes -> "Undo last action" rolls back
            await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "Raise payroll ticket: HRA mismatch",
                fromPhone: emp.phone,
            });
            const execTicket = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "YES",
                fromPhone: emp.phone,
            });
            (0, vitest_1.expect)(execTicket.linkedEntityType).toBe("HelpdeskTicket");
            (0, vitest_1.expect)(state.tickets).toHaveLength(1);
            (0, vitest_1.expect)(state.tickets[0].category).toBe("Payroll & Salary");
            (0, vitest_1.expect)(state.tickets[0].subject).toBe("HRA mismatch");
            const undoTicket = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "Undo last action",
                fromPhone: emp.phone,
            });
            (0, vitest_1.expect)(undoTicket.copilot?.undone).toBe(true);
            (0, vitest_1.expect)(state.tickets[0].status).toBe("cancelled");
            // Plain IC requesting team attendance via WhatsApp -> denied cleanly without crashing
            const deniedAtt = await (0, whatsapp_ess_engine_service_1.executeWhatsAppEssIntent)({
                db: mockDb,
                tenantId: "t-1",
                employee: emp,
                rawMessage: "Show team attendance today",
                fromPhone: emp.phone,
            });
            (0, vitest_1.expect)(deniedAtt.executionStatus).toBe("denied");
            (0, vitest_1.expect)(deniedAtt.replyText).toContain("Access denied");
        });
        (0, vitest_1.it)("executes WhatsApp NL preview -> CONFIRM -> UNDO over Express /api/me/whatsapp-bot/send route", async () => {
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
            (0, vitest_1.expect)(r1.status).toBe(201);
            (0, vitest_1.expect)(r1.body.copilot?.requiresConfirmation).toBe(true);
            (0, vitest_1.expect)(state.leaveRequests).toHaveLength(0);
            const r2 = await reqJson(app, "POST", "/api/me/whatsapp-bot/send", {
                message: "CONFIRM",
            });
            (0, vitest_1.expect)(r2.status).toBe(201);
            (0, vitest_1.expect)(state.leaveRequests).toHaveLength(1);
            const r3 = await reqJson(app, "POST", "/api/me/whatsapp-bot/send", {
                message: "UNDO",
            });
            (0, vitest_1.expect)(r3.status).toBe(201);
            (0, vitest_1.expect)(state.leaveRequests[0].status).toBe("cancelled");
        });
    });
    // =========================================================================
    // 2. OPTIONAL AI GATEWAY LLM AUGMENTATION & ZERO-CRASH FALLBACK
    // =========================================================================
    (0, vitest_1.describe)("2. HrCopilotAgentService — Optional TenantAiGatewayService LLM Augmentation & Graceful Fallback", () => {
        (0, vitest_1.it)("invokes TenantAiGatewayService ONLY on open-ended policy questions when configured, redacts PII, records token usage, and skips LLM on deterministic intents", async () => {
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
            const mockFetch = vitest_1.vi.fn(async (_url, init) => {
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
                };
            });
            // Deterministic intent must NEVER call AI Gateway or fetch!
            const detRes = await hr_copilot_agent_service_1.HrCopilotAgentService.handleQuery({
                tenantId: "t-1",
                employee: state.employees[1],
                userId: "u-ic",
                email: "sarah@acme.com",
                roles: ["employee"],
                message: "Check my leave balance",
                channel: "web",
                fetchImpl: mockFetch,
            });
            (0, vitest_1.expect)(detRes.intent).toBe("check_leave_balance");
            (0, vitest_1.expect)(mockAiGateway.resolveRuntimeCredentials).not.toHaveBeenCalled();
            (0, vitest_1.expect)(mockFetch).not.toHaveBeenCalled();
            // Open-ended policy question WITH PII -> calls Gemini via TenantAiGatewayService with PII redacted!
            const llmRes = await hr_copilot_agent_service_1.HrCopilotAgentService.handleQuery({
                tenantId: "t-1",
                employee: state.employees[1],
                userId: "u-ic",
                email: "sarah@acme.com",
                roles: ["employee"],
                message: "What is our remote work reimbursement policy? Contact me at sarah@acme.com or 9811223344.",
                channel: "web",
                fetchImpl: mockFetch,
            });
            (0, vitest_1.expect)(llmRes.intent).toBe("policy_help");
            (0, vitest_1.expect)(llmRes.llmAugmented).toBe(true);
            (0, vitest_1.expect)(llmRes.provider).toBe("gemini");
            (0, vitest_1.expect)(llmRes.model).toBe("gemini-1.5-flash");
            (0, vitest_1.expect)(llmRes.reply).toContain("INR 2,500/month");
            (0, vitest_1.expect)(mockFetch).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(capturedBody).not.toContain("sarah@acme.com");
            (0, vitest_1.expect)(capturedBody).not.toContain("9811223344");
            (0, vitest_1.expect)(capturedBody).toContain("[REDACTED_EMAIL]");
            (0, vitest_1.expect)(capturedBody).toContain("[REDACTED_PHONE]");
            (0, vitest_1.expect)(state.aiRecordedUsage).toHaveLength(1);
            (0, vitest_1.expect)(state.aiRecordedUsage[0]).toMatchObject({
                tenantId: "t-1",
                capability: "assistant",
                tokensIn: 90,
                tokensOut: 42,
            });
        });
        (0, vitest_1.it)("falls back gracefully with zero crash when AI Gateway is unconfigured, over budget, or provider errors/times out", async () => {
            // Case A: Unconfigured (no API key)
            state.aiRuntime = null;
            const unconfiguredRes = await hr_copilot_agent_service_1.HrCopilotAgentService.handleQuery({
                tenantId: "t-1",
                employee: state.employees[1],
                userId: "u-ic",
                email: "sarah@acme.com",
                roles: ["employee"],
                message: "What is our remote work reimbursement policy?",
                channel: "web",
            });
            (0, vitest_1.expect)(unconfiguredRes.ok).toBe(true);
            (0, vitest_1.expect)(unconfiguredRes.intent).toBe("policy_help");
            (0, vitest_1.expect)(unconfiguredRes.llmAugmented).toBe(false);
            (0, vitest_1.expect)(unconfiguredRes.reply).toContain("Hybrid & Remote Work Reimbursement Policy");
            (0, vitest_1.expect)(Array.isArray(unconfiguredRes.data.suggestions)).toBe(true);
            (0, vitest_1.expect)(unconfiguredRes.data.suggestions.length).toBeGreaterThan(0);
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
            const failingFetch = vitest_1.vi.fn(async () => {
                throw new Error("ETIMEDOUT upstream LLM");
            });
            const timeoutRes = await hr_copilot_agent_service_1.HrCopilotAgentService.handleQuery({
                tenantId: "t-1",
                employee: state.employees[1],
                userId: "u-ic",
                email: "sarah@acme.com",
                roles: ["employee"],
                message: "Explain our remote work policy",
                channel: "whatsapp",
                fetchImpl: failingFetch,
            });
            (0, vitest_1.expect)(timeoutRes.ok).toBe(true);
            (0, vitest_1.expect)(timeoutRes.llmAugmented).toBe(false);
            (0, vitest_1.expect)(timeoutRes.reply).toContain("Hybrid & Remote Work Reimbursement Policy");
            // Case C: Monthly token budget exceeded -> graceful fallback, never throws 429/500
            state.aiBudgetError = new Error("AI_TOKEN_BUDGET_EXCEEDED");
            const budgetRes = await hr_copilot_agent_service_1.HrCopilotAgentService.handleQuery({
                tenantId: "t-1",
                employee: state.employees[1],
                userId: "u-ic",
                email: "sarah@acme.com",
                roles: ["employee"],
                message: "How does onboarding work here?",
                channel: "web",
            });
            (0, vitest_1.expect)(budgetRes.ok).toBe(true);
            (0, vitest_1.expect)(budgetRes.llmAugmented).toBe(false);
            (0, vitest_1.expect)(budgetRes.data.suggestions.length).toBeGreaterThan(0);
        });
        (0, vitest_1.it)("returns workspace leave policy catalog (200 OK) when an HR Admin without an Employee row runs 'Check my leave balance'", async () => {
            const hrRes = await hr_copilot_agent_service_1.HrCopilotAgentService.handleQuery({
                tenantId: "t-1",
                employee: null,
                userId: "u-admin-no-emp",
                email: "admin@acme.com",
                roles: ["hr_admin"],
                isHrOrAdmin: true,
                message: "Check my leave balance",
                channel: "web",
            });
            (0, vitest_1.expect)(hrRes.ok).toBe(true);
            (0, vitest_1.expect)(hrRes.intent).toBe("check_leave_balance");
            (0, vitest_1.expect)(hrRes.data.scope).toBe("workspace_policy_catalog");
            (0, vitest_1.expect)(hrRes.data.balances).toHaveLength(3);
            (0, vitest_1.expect)(hrRes.reply).toContain("Sick Leave");
        });
    });
});
