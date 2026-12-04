"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getQuickTemplates = getQuickTemplates;
exports.answerSupportChatbotQuery = answerSupportChatbotQuery;
exports.createChatbotSupportTicket = createChatbotSupportTicket;
exports.listRecentChatbotTickets = listRecentChatbotTickets;
const prisma_1 = require("../prisma");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const super_audit_1 = require("../lib/super-audit");
const leave_service_1 = require("./leave.service");
const ai_assistant_service_1 = require("./ai-assistant.service");
const audit_service_1 = require("./audit.service");
const outbox_service_1 = require("./outbox.service");
const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];
const SLA_HOURS_BY_PRIORITY = {
    urgent: 4,
    high: 12,
    medium: 24,
    low: 48,
};
const DEFAULT_AGENT_BY_CATEGORY = {
    "IT & Hardware": "IT Support Desk",
    "Payroll & Salary": "Finance & Payroll Dept",
    "Leave & Attendance": "People Operations (HR)",
    "HR Policies": "People Operations (HR)",
    "Workplace & Facilities": "Admin & Facilities Team",
};
function canUserEscalatePlatform(req) {
    return (0, super_audit_1.isWorkspaceAdminUser)(req);
}
function getQuickTemplates(req) {
    const isHrAdmin = (0, hr_rbac_middleware_1.isHrOrAdminUser)(req);
    const base = [
        {
            id: "my-leave-balance",
            title: "My Leave Balance",
            prompt: "What is my current leave balance across leave types?",
            category: "Leave",
        },
        {
            id: "today-attendance",
            title: "Today's Attendance",
            prompt: "Show my attendance status for today and this month.",
            category: "Attendance",
        },
        {
            id: "latest-payslip",
            title: "Latest Payslip",
            prompt: "Summarize my latest published payslip and deductions.",
            category: "Payroll",
        },
        {
            id: "my-tickets",
            title: "My Open Tickets",
            prompt: "Check the status of my support tickets.",
            category: "Support",
        },
        {
            id: "raise-ticket",
            title: "Raise Support Ticket",
            prompt: "I need help raising an IT or HR support ticket.",
            category: "Helpdesk",
        },
    ];
    if (isHrAdmin) {
        return [
            {
                id: "hr-overview",
                title: "Workforce & Approvals",
                prompt: "Give me today's live workforce attendance, pending approvals, and open helpdesk queue.",
                category: "HR Live",
            },
            {
                id: "hr-payroll-status",
                title: "Payroll Run Status",
                prompt: "What is the status of the latest payroll run?",
                category: "HR Payroll",
            },
            ...base,
        ];
    }
    return base;
}
async function loadScopedContext(req, tenantId) {
    const userId = req.user?.userId || req.user?.id || "";
    const userEmail = req.user?.email || "";
    const isHrAdmin = (0, hr_rbac_middleware_1.isHrOrAdminUser)(req);
    const canEscalatePlatform = canUserEscalatePlatform(req);
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const todayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [tenant, employee, upcomingHolidays] = await Promise.all([
        prisma_1.prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } }),
        userId
            ? prisma_1.prisma.employee.findFirst({
                where: { tenantId, userId },
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    employeeCode: true,
                    department: { select: { name: true } },
                    designation: { select: { name: true } },
                },
            })
            : Promise.resolve(null),
        prisma_1.prisma.holiday.findMany({
            where: { tenantId, status: "active", date: { gte: todayStart } },
            orderBy: { date: "asc" },
            take: 3,
            select: { name: true, date: true, type: true },
        }),
    ]);
    let leaveBalances = [];
    let attendanceToday = {
        status: "not_marked",
        checkIn: null,
        checkOut: null,
        hours: null,
        monthPresentCount: 0,
    };
    let latestPayslip = null;
    let myTickets = [];
    if (employee) {
        const [detailedBalances, todayAtt, monthAttCount, payslipRow, ticketRows] = await Promise.all([
            leave_service_1.LeaveService.getEmployeeDetailedBalances(tenantId, employee.id).catch(() => []),
            prisma_1.prisma.attendance.findFirst({
                where: { tenantId, employeeId: employee.id, date: { gte: todayStart, lte: todayEnd } },
                select: { status: true, checkIn: true, checkOut: true, hours: true },
            }),
            prisma_1.prisma.attendance.count({
                where: {
                    tenantId,
                    employeeId: employee.id,
                    date: { gte: monthStart, lte: todayEnd },
                    status: { in: ["present", "late", "half_day"] },
                },
            }),
            prisma_1.prisma.payslip.findFirst({
                where: { tenantId, employeeId: employee.id, isPublished: true },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
                select: {
                    id: true,
                    periodMonth: true,
                    periodYear: true,
                    grossSalary: true,
                    deductions: true,
                    netSalary: true,
                },
            }),
            prisma_1.prisma.helpdeskTicket.findMany({
                where: { tenantId, employeeId: employee.id },
                orderBy: { createdAt: "desc" },
                take: 5,
                select: {
                    id: true,
                    ticketCode: true,
                    subject: true,
                    category: true,
                    priority: true,
                    status: true,
                    slaHours: true,
                    createdAt: true,
                },
            }),
        ]);
        leaveBalances = (detailedBalances || []).map((b) => ({
            name: String(b.leaveTypeName || b.name || "Leave"),
            available: Number(b.available ?? 0),
            used: Number(b.used ?? 0),
            pending: Number(b.pending ?? 0),
            total: Number(b.total ?? 0),
        }));
        attendanceToday = {
            status: todayAtt ? String(todayAtt.status) : "not_marked",
            checkIn: todayAtt?.checkIn ? todayAtt.checkIn.toISOString() : null,
            checkOut: todayAtt?.checkOut ? todayAtt.checkOut.toISOString() : null,
            hours: todayAtt?.hours != null ? Number(todayAtt.hours) : null,
            monthPresentCount: monthAttCount,
        };
        if (payslipRow) {
            latestPayslip = {
                id: payslipRow.id,
                periodMonth: payslipRow.periodMonth,
                periodYear: payslipRow.periodYear,
                grossSalary: Number(payslipRow.grossSalary || 0),
                deductions: Number(payslipRow.deductions || 0),
                netSalary: Number(payslipRow.netSalary || 0),
            };
        }
        myTickets = ticketRows.map((t) => ({
            ...t,
            createdAt: t.createdAt.toISOString(),
        }));
    }
    let hrSummary = null;
    if (isHrAdmin) {
        const [activeEmployees, presentTodayCount, pendingLeavesCount, pendingRegularizationsCount, openHelpdeskTicketsCount, openPlatformTicketsCount, latestRun,] = await Promise.all([
            prisma_1.prisma.employee.count({ where: { tenantId, status: "active" } }),
            prisma_1.prisma.attendance.count({
                where: { tenantId, date: { gte: todayStart, lte: todayEnd }, status: { in: ["present", "late"] } },
            }),
            prisma_1.prisma.leaveRequest.count({ where: { tenantId, status: "pending" } }),
            prisma_1.prisma.attendanceRegularization.count({ where: { tenantId, status: "pending" } }),
            prisma_1.prisma.helpdeskTicket.count({ where: { tenantId, status: { in: ["open", "in_progress"] } } }),
            canEscalatePlatform
                ? prisma_1.rawPrisma.platformSupportTicket.count({ where: { tenantId, status: { in: ["open", "in_progress"] } } })
                : Promise.resolve(0),
            prisma_1.prisma.payrollRun.findFirst({
                where: { tenantId },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
                select: { periodMonth: true, periodYear: true, status: true, employeeCount: true },
            }),
        ]);
        hrSummary = {
            activeEmployees,
            presentTodayCount,
            pendingLeavesCount,
            pendingRegularizationsCount,
            openHelpdeskTicketsCount,
            openPlatformTicketsCount,
            latestPayrollRun: latestRun
                ? {
                    periodMonth: latestRun.periodMonth,
                    periodYear: latestRun.periodYear,
                    status: String(latestRun.status),
                    employeeCount: latestRun.employeeCount,
                }
                : null,
        };
    }
    return {
        tenantId,
        tenantName: tenant?.name || "Workspace",
        userId,
        userEmail,
        isHrAdmin,
        canEscalatePlatform,
        employee: employee
            ? {
                id: employee.id,
                firstName: employee.firstName,
                lastName: employee.lastName,
                employeeCode: employee.employeeCode,
                departmentName: employee.department?.name || null,
                designationName: employee.designation?.name || null,
            }
            : null,
        leaveBalances,
        attendanceToday,
        latestPayslip,
        myTickets,
        upcomingHolidays: upcomingHolidays.map((h) => ({
            name: h.name,
            date: h.date.toISOString().slice(0, 10),
            type: h.type,
        })),
        hrSummary,
    };
}
function inferTicketPrefill(prompt, isHrAdmin) {
    const lower = prompt.toLowerCase();
    let category = "IT & Hardware";
    if (/salary|payslip|pf|esic|tds|tax|reimburse|loan/.test(lower))
        category = "Payroll & Salary";
    else if (/leave|attendance|punch|shift|biometric|holiday/.test(lower))
        category = "Leave & Attendance";
    else if (/policy|document|contract|resign|appraisal/.test(lower))
        category = "HR Policies";
    else if (/office|desk|badge|parking|facility/.test(lower))
        category = "Workplace & Facilities";
    const priority = /urgent|blocked|down|crash|cannot login|locked/.test(lower) ? "high" : "medium";
    const cleanSubject = prompt.trim().slice(0, 80) || "Support Request from Assistant";
    return {
        subject: cleanSubject,
        category,
        priority,
        description: prompt.trim(),
        scope: isHrAdmin && /billing|addon|api|platform|bug|outage|upgrade/.test(lower) ? "platform" : "helpdesk",
    };
}
function buildSuggestedActions(intent, prompt, ctx) {
    const actions = [];
    if (intent === "leave") {
        actions.push({ label: "Open Leave Applications", href: "/me/leave/applications" });
        actions.push({ label: "View Leave Balance", href: "/me/leave/balance" });
    }
    else if (intent === "attendance") {
        actions.push({ label: "Attendance Records", href: "/me/attendance/records" });
        actions.push({ label: "Request Regularization", href: "/me/attendance/regularizations" });
    }
    else if (intent === "payroll") {
        actions.push({ label: "View My Payslips", href: "/me/payroll/payslips" });
        actions.push({ label: "Tax Declarations", href: "/me/payroll/tax" });
    }
    else if (intent === "tickets") {
        actions.push({ label: "Open Helpdesk", href: "/me/helpdesk" });
    }
    else if (intent === "holidays") {
        actions.push({ label: "Holiday Calendar", href: "/me/organization/holidays" });
    }
    else if (intent === "hr_overview" && ctx.isHrAdmin) {
        actions.push({ label: "Review Approvals", href: "/hr/approvals" });
        actions.push({ label: "Attendance Overview", href: "/hr/attendance" });
        actions.push({ label: "Payroll Runs", href: "/hr/payroll/runs" });
    }
    if (ctx.employee || ctx.canEscalatePlatform) {
        actions.push({
            label: intent === "escalate" ? "Submit Support Ticket Now" : "Escalate to Support Ticket",
            action: "escalate_ticket",
            prefill: inferTicketPrefill(prompt, ctx.canEscalatePlatform),
        });
    }
    return actions.slice(0, 3);
}
function detectIntent(prompt, isHrAdmin) {
    const q = prompt.toLowerCase();
    if (isHrAdmin && /workforce|headcount|approval|payroll run|helpdesk queue|org summary/.test(q)) {
        return "hr_overview";
    }
    if (/raise.*ticket|open.*ticket|create.*ticket|escalate|not working|bug|error|broken|issue|support/.test(q)) {
        if (/status|my.*ticket|open ticket/.test(q) && !/raise|create|new|open a/.test(q))
            return "tickets";
        return "escalate";
    }
    if (/ticket|helpdesk|sla/.test(q))
        return "tickets";
    if (/leave|vacation|sick|casual|comp[- ]?off|balance/.test(q))
        return "leave";
    if (/attend|punch|check[- ]?in|check[- ]?out|biometric|shift|regulariz|late/.test(q))
        return "attendance";
    if (/payslip|salary|payroll|ctc|deduction|pf|esic|tds|tax|form 16|form 130/.test(q))
        return "payroll";
    if (/holiday|calendar|festival/.test(q))
        return "holidays";
    return "general";
}
function buildDeterministicLiveReply(prompt, ctx) {
    const intent = detectIntent(prompt, ctx.isHrAdmin);
    const fullName = ctx.employee ? `${ctx.employee.firstName} ${ctx.employee.lastName}`.trim() : ctx.userEmail;
    if (intent === "hr_overview" && ctx.hrSummary) {
        const s = ctx.hrSummary;
        const runLine = s.latestPayrollRun
            ? `${MONTH_NAMES[(s.latestPayrollRun.periodMonth - 1 + 12) % 12]} ${s.latestPayrollRun.periodYear} (${s.latestPayrollRun.status}, ${s.latestPayrollRun.employeeCount} employees)`
            : "No payroll runs created yet";
        return {
            intent,
            response: [
                `**${ctx.tenantName} — Live HR & Operations Summary**`,
                `• Active Employees: **${s.activeEmployees}**`,
                `• Marked Present Today: **${s.presentTodayCount}**`,
                `• Pending Approvals: **${s.pendingLeavesCount}** Leave request(s), **${s.pendingRegularizationsCount}** Regularization(s)`,
                `• Support Queue: **${s.openHelpdeskTicketsCount}** open internal ticket(s), **${s.openPlatformTicketsCount}** open platform ticket(s)`,
                `• Latest Payroll Run: **${runLine}**`,
            ].join("\n"),
        };
    }
    if (intent === "leave") {
        if (!ctx.employee) {
            return {
                intent,
                response: `No employee profile is linked to ${ctx.userEmail} in ${ctx.tenantName}, so personal leave balances cannot be read. You can apply or check workspace leave policies from Leave Management.`,
            };
        }
        if (ctx.leaveBalances.length === 0) {
            return {
                intent,
                response: `Hi ${fullName}, there are no active leave types configured yet in ${ctx.tenantName}. Contact HR or raise a Helpdesk ticket if you expect a leave quota.`,
            };
        }
        const lines = ctx.leaveBalances.slice(0, 6).map((b) => `• **${b.name}**: **${b.available}** available (${b.used} used, ${b.pending} pending of ${b.total})`);
        return {
            intent,
            response: [`**Your Live Leave Balances (${new Date().getUTCFullYear()})**`, ...lines].join("\n"),
        };
    }
    if (intent === "attendance") {
        if (!ctx.employee) {
            return {
                intent,
                response: `No employee profile is linked to ${ctx.userEmail} in ${ctx.tenantName}.`,
            };
        }
        const a = ctx.attendanceToday;
        const fmt = (iso) => iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—";
        return {
            intent,
            response: [
                `**Your Live Attendance Status**`,
                `• Today's Status: **${a.status.replace(/_/g, " ").toUpperCase()}**`,
                `• Check-In: **${fmt(a.checkIn)}** | Check-Out: **${fmt(a.checkOut)}**${a.hours != null ? ` (${a.hours} hrs)` : ""}`,
                `• Days Marked This Month: **${a.monthPresentCount}**`,
                `Need to fix a missed punch? Use **Request Regularization** below or escalate a support ticket.`,
            ].join("\n"),
        };
    }
    if (intent === "payroll") {
        if (!ctx.employee) {
            return {
                intent,
                response: ctx.hrSummary?.latestPayrollRun
                    ? `Latest workspace payroll run: **${MONTH_NAMES[(ctx.hrSummary.latestPayrollRun.periodMonth - 1 + 12) % 12]} ${ctx.hrSummary.latestPayrollRun.periodYear}** (${ctx.hrSummary.latestPayrollRun.status}).`
                    : `No employee profile is linked to ${ctx.userEmail} for personal payslips.`,
            };
        }
        if (!ctx.latestPayslip) {
            return {
                intent,
                response: `No published payslips are available yet for ${fullName}. Once HR publishes your monthly payroll run, your payslip and PDF download will appear under **My Payslips**.`,
            };
        }
        const p = ctx.latestPayslip;
        const period = `${MONTH_NAMES[(p.periodMonth - 1 + 12) % 12]} ${p.periodYear}`;
        return {
            intent,
            response: [
                `**Latest Published Payslip (${period})**`,
                `• Gross Salary: **INR ${p.grossSalary.toLocaleString("en-IN")}**`,
                `• Total Deductions: **INR ${p.deductions.toLocaleString("en-IN")}**`,
                `• Net Take-Home Pay: **INR ${p.netSalary.toLocaleString("en-IN")}**`,
            ].join("\n"),
        };
    }
    if (intent === "tickets") {
        if (ctx.myTickets.length === 0) {
            return {
                intent,
                response: `You currently have **0** internal helpdesk tickets in ${ctx.tenantName}. If you need IT, Payroll, or HR assistance, click **Escalate to Support Ticket** below.`,
            };
        }
        const lines = ctx.myTickets.map((t) => `• **${t.ticketCode}** — ${t.subject} (**${t.status.replace(/_/g, " ").toUpperCase()}**, ${t.priority}, SLA ${t.slaHours}h)`);
        return {
            intent,
            response: [`**Your Recent Helpdesk Tickets**`, ...lines].join("\n"),
        };
    }
    if (intent === "holidays") {
        if (ctx.upcomingHolidays.length === 0) {
            return {
                intent,
                response: `No upcoming holidays are scheduled in the ${ctx.tenantName} calendar right now.`,
            };
        }
        const lines = ctx.upcomingHolidays.map((h) => `• **${h.date}** — ${h.name} (${h.type})`);
        return {
            intent,
            response: [`**Upcoming Company Holidays**`, ...lines].join("\n"),
        };
    }
    if (intent === "escalate") {
        return {
            intent,
            response: [
                `I can help log that right away for **${ctx.tenantName}** support.`,
                `• Click **Submit Support Ticket Now** below (or switch to the **Raise Ticket** tab) with your exact issue details.`,
                `• Your ticket will be routed directly to the right IT / HR / Payroll team with automatic SLA tracking.`,
            ].join("\n"),
        };
    }
    const quickStats = [];
    if (ctx.employee) {
        const totalAvail = ctx.leaveBalances.reduce((s, b) => s + b.available, 0);
        quickStats.push(`• Leave Available: **${totalAvail} day(s)** across ${ctx.leaveBalances.length} type(s)`);
        quickStats.push(`• Today's Attendance: **${ctx.attendanceToday.status.replace(/_/g, " ")}**`);
        quickStats.push(`• Recent Helpdesk Tickets: **${ctx.myTickets.length}**`);
    }
    if (ctx.hrSummary) {
        quickStats.push(`• HR Queue: **${ctx.hrSummary.pendingLeavesCount}** pending leaves, **${ctx.hrSummary.openHelpdeskTicketsCount}** open helpdesk tickets`);
    }
    return {
        intent: "general",
        response: [
            `Hi **${fullName}**! I'm connected to live **${ctx.tenantName}** data.`,
            ...(quickStats.length > 0 ? quickStats : []),
            `Ask me about your **leave balance**, **attendance**, **latest payslip**, **holidays**, **ticket status**, or click **Escalate to Support Ticket** to log an issue.`,
        ].join("\n"),
    };
}
async function callConfiguredLlm(prompt, history, ctx, currentPath) {
    const runtime = await ai_assistant_service_1.AiAssistantService.getActiveProviderRuntime(ctx.tenantId);
    if (!runtime?.apiKey)
        return null;
    const systemPrompt = [
        `You are the MasterHRMS Support & HR Assistant for workspace "${ctx.tenantName}".`,
        `Answer concisely using ONLY the verified live JSON context below. Never invent numbers, employees, or policies not present in the context.`,
        `If the user reports a bug, technical failure, or needs human HR/IT/Payroll intervention, advise them clearly and tell them they can click "Escalate to Support Ticket" below.`,
        currentPath ? `Current UI Route: ${currentPath}` : "",
        `Live Scoped Context JSON:\n${JSON.stringify({
            tenantName: ctx.tenantName,
            userEmail: ctx.userEmail,
            isHrAdmin: ctx.isHrAdmin,
            employee: ctx.employee,
            leaveBalances: ctx.leaveBalances,
            attendanceToday: ctx.attendanceToday,
            latestPayslip: ctx.latestPayslip,
            myTickets: ctx.myTickets,
            upcomingHolidays: ctx.upcomingHolidays,
            hrSummary: ctx.hrSummary,
        })}`,
    ]
        .filter(Boolean)
        .join("\n\n");
    const recentHistory = (Array.isArray(history) ? history : [])
        .slice(-6)
        .filter((m) => m && typeof m.text === "string" && m.text.trim())
        .map((m) => ({
        role: m.sender === "user" ? "user" : "assistant",
        content: m.text.slice(0, 1200),
    }));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
        if (runtime.provider === "openai") {
            const resp = await fetch("https://api.openai.com/v1/chat/completions", {
                method: "POST",
                signal: controller.signal,
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${runtime.apiKey}`,
                },
                body: JSON.stringify({
                    model: runtime.model || "gpt-4o-mini",
                    temperature: 0.2,
                    max_tokens: 550,
                    messages: [
                        { role: "system", content: systemPrompt },
                        ...recentHistory,
                        { role: "user", content: prompt },
                    ],
                }),
            });
            if (!resp.ok)
                return null;
            const json = await resp.json();
            const text = json?.choices?.[0]?.message?.content?.trim();
            return text ? { text, provider: `openai:${runtime.model}` } : null;
        }
        if (runtime.provider === "anthropic") {
            const resp = await fetch("https://api.anthropic.com/v1/messages", {
                method: "POST",
                signal: controller.signal,
                headers: {
                    "Content-Type": "application/json",
                    "x-api-key": runtime.apiKey,
                    "anthropic-version": "2023-06-01",
                },
                body: JSON.stringify({
                    model: runtime.model || "claude-3-5-haiku-20241022",
                    max_tokens: 550,
                    system: systemPrompt,
                    messages: [...recentHistory, { role: "user", content: prompt }],
                }),
            });
            if (!resp.ok)
                return null;
            const json = await resp.json();
            const text = json?.content?.[0]?.text?.trim();
            return text ? { text, provider: `anthropic:${runtime.model}` } : null;
        }
        const geminiModel = runtime.model || "gemini-1.5-flash";
        const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(runtime.apiKey)}`, {
            method: "POST",
            signal: controller.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [
                    ...recentHistory.map((m) => ({
                        role: m.role === "user" ? "user" : "model",
                        parts: [{ text: m.content }],
                    })),
                    { role: "user", parts: [{ text: prompt }] },
                ],
                generationConfig: { temperature: 0.2, maxOutputTokens: 550 },
            }),
        });
        if (!resp.ok)
            return null;
        const json = await resp.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        return text ? { text, provider: `gemini:${geminiModel}` } : null;
    }
    catch {
        return null;
    }
    finally {
        clearTimeout(timer);
    }
}
async function answerSupportChatbotQuery(req, tenantId, payload) {
    const ctx = await loadScopedContext(req, tenantId);
    const intent = detectIntent(payload.prompt, ctx.isHrAdmin);
    const llmResult = await callConfiguredLlm(payload.prompt, payload.history || [], ctx, payload.currentPath);
    const suggestedActions = buildSuggestedActions(intent, payload.prompt, ctx);
    if (llmResult) {
        return {
            response: llmResult.text,
            mode: "llm",
            provider: llmResult.provider,
            intent,
            suggestedActions,
            canEscalatePlatform: ctx.canEscalatePlatform,
            hasEmployeeProfile: Boolean(ctx.employee),
        };
    }
    const deterministic = buildDeterministicLiveReply(payload.prompt, ctx);
    return {
        response: deterministic.response,
        mode: "live_engine",
        provider: "masterhrms-live",
        intent: deterministic.intent,
        suggestedActions: buildSuggestedActions(deterministic.intent, payload.prompt, ctx),
        canEscalatePlatform: ctx.canEscalatePlatform,
        hasEmployeeProfile: Boolean(ctx.employee),
    };
}
async function createChatbotSupportTicket(req, tenantId, input) {
    const userId = req.user?.userId || req.user?.id;
    const userEmail = req.user?.email || "user@workspace";
    const subject = String(input.subject || "").trim();
    const description = String(input.description || "").trim();
    const priority = ["low", "medium", "high", "urgent"].includes(String(input.priority || "").toLowerCase())
        ? String(input.priority).toLowerCase()
        : "medium";
    if (!subject || !description) {
        throw Object.assign(new Error("Subject and description are required."), { status: 400 });
    }
    if (input.scope === "platform") {
        if (!canUserEscalatePlatform(req)) {
            throw Object.assign(new Error("Only Workspace Admins can escalate tickets to Platform Super Admin."), { status: 403 });
        }
        const senderName = String(req.user?.profile?.fullName ||
            req.user?.fullName ||
            req.user?.name ||
            userEmail ||
            "Workspace Admin")
            .trim()
            .slice(0, 150) || "Workspace Admin";
        const ticketCode = `TIC${Date.now().toString(36).toUpperCase().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
        const ticket = await prisma_1.rawPrisma.platformSupportTicket.create({
            data: {
                tenantId,
                ticketCode,
                subject,
                requestType: "technical_api",
                priority,
                status: "open",
                messages: {
                    create: {
                        senderType: (0, super_audit_1.isSuperAdminUser)(req) ? "super_admin" : "tenant_admin",
                        senderName,
                        message: description,
                    },
                },
            },
            include: { messages: true },
        });
        await (0, super_audit_1.writeSuperAuditLog)(req, {
            action: "support.platform.ticket_created_chatbot",
            entityType: "platform_support_ticket",
            entityId: ticket.id,
            tenantId,
            after: { ticketCode, subject, priority },
        }).catch(() => { });
        return { scope: "platform", ticket };
    }
    const employee = userId
        ? await prisma_1.prisma.employee.findFirst({ where: { tenantId, userId }, select: { id: true } })
        : null;
    if (!employee) {
        throw Object.assign(new Error("No employee profile is linked to your account. Switch to Platform Support or contact your HR Admin."), { status: 400 });
    }
    const category = String(input.category || "IT & Hardware").trim() || "IT & Hardware";
    const slaHours = SLA_HOURS_BY_PRIORITY[priority] || 24;
    const assignedAgent = DEFAULT_AGENT_BY_CATEGORY[category] || "Helpdesk Support Agent";
    const ticketCode = `TICK-${Math.floor(1000 + Math.random() * 9000)}`;
    const ticket = await prisma_1.prisma.helpdeskTicket.create({
        data: {
            tenantId,
            employeeId: employee.id,
            ticketCode,
            subject,
            category,
            priority,
            description,
            assignedAgent,
            slaHours,
            status: "open",
        },
    });
    await prisma_1.prisma.helpdeskComment.create({
        data: {
            ticketId: ticket.id,
            authorName: "Support Assistant",
            message: `Ticket ${ticketCode} created from Workspace Support Chatbot. Assigned to ${assignedAgent}. SLA Target: ${slaHours}h.`,
            isStaff: true,
        },
    });
    await audit_service_1.AuditService.logMutation({
        tenantId,
        actorId: userId,
        actorEmail: userEmail,
        action: "helpdesk.ticket.created_chatbot",
        entityType: "HelpdeskTicket",
        entityId: ticket.id,
        newState: { ticketCode, subject, category, priority },
    }).catch(() => { });
    await outbox_service_1.OutboxService.createOutboxEvent({
        tenantId,
        eventType: "helpdesk.ticket.created",
        entityType: "helpdesk_ticket",
        entityId: ticket.id,
        actorId: userId,
        payload: { ticketCode, subject, priority },
    }).catch(() => { });
    return { scope: "helpdesk", ticket };
}
async function listRecentChatbotTickets(req, tenantId) {
    const userId = req.user?.userId || req.user?.id;
    const canPlatform = canUserEscalatePlatform(req);
    const employee = userId
        ? await prisma_1.prisma.employee.findFirst({ where: { tenantId, userId }, select: { id: true } })
        : null;
    const [helpdeskTickets, platformTickets] = await Promise.all([
        employee
            ? prisma_1.prisma.helpdeskTicket.findMany({
                where: { tenantId, employeeId: employee.id },
                orderBy: { createdAt: "desc" },
                take: 10,
                select: {
                    id: true,
                    ticketCode: true,
                    subject: true,
                    category: true,
                    priority: true,
                    status: true,
                    slaHours: true,
                    createdAt: true,
                },
            })
            : Promise.resolve([]),
        canPlatform
            ? prisma_1.rawPrisma.platformSupportTicket.findMany({
                where: { tenantId },
                orderBy: { createdAt: "desc" },
                take: 10,
                select: {
                    id: true,
                    ticketCode: true,
                    subject: true,
                    requestType: true,
                    priority: true,
                    status: true,
                    createdAt: true,
                },
            })
            : Promise.resolve([]),
    ]);
    return {
        helpdeskTickets,
        platformTickets,
        canEscalatePlatform: canPlatform,
        hasEmployeeProfile: Boolean(employee),
    };
}
