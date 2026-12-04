"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WHATSAPP_MENU_TEXT = void 0;
exports.normalizeIndianPhoneDigits = normalizeIndianPhoneDigits;
exports.parseWhatsAppEssCommand = parseWhatsAppEssCommand;
exports.executeWhatsAppEssIntent = executeWhatsAppEssIntent;
const crypto_1 = __importDefault(require("crypto"));
const compliance_rules_service_1 = require("./compliance-rules.service");
function normalizeIndianPhoneDigits(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (digits.length >= 10)
        return digits.slice(-10);
    return digits;
}
function parseWhatsAppEssCommand(rawText) {
    const text = String(rawText || "").trim();
    const upper = text.toUpperCase();
    if (!text || /^(HI|HELLO|HEY|MENU|HELP|START|\?)$/.test(upper)) {
        return { intent: "help_menu" };
    }
    // Manager approvals
    const approveMatch = text.match(/^(?:APPROVE|OK)\s+([A-Za-z0-9-]{4,36})(?:\s+(.*))?$/i);
    if (approveMatch) {
        return { intent: "manager_approve", targetId: approveMatch[1], reason: approveMatch[2]?.trim() };
    }
    const rejectMatch = text.match(/^(?:REJECT|DECLINE)\s+([A-Za-z0-9-]{4,36})(?:\s+(.*))?$/i);
    if (rejectMatch) {
        return { intent: "manager_reject", targetId: rejectMatch[1], reason: rejectMatch[2]?.trim() };
    }
    if (/PENDING\s*APPROVAL|APPROVALS|TEAM\s*LEAVES/i.test(text)) {
        return { intent: "pending_approvals" };
    }
    // Apply Leave: e.g. "APPLY LEAVE 2 CL Family event" or "LEAVE APPLY 1 SL Fever"
    const applyLeaveMatch = text.match(/^(?:APPLY\s+LEAVE|LEAVE\s+APPLY)\s+(\d+(?:\.\d+)?)(?:\s+([A-Za-z]+))?(?:\s+(.*))?$/i);
    if (applyLeaveMatch) {
        const days = Math.min(30, Math.max(0.5, Number(applyLeaveMatch[1] || 1)));
        return {
            intent: "apply_leave",
            days,
            leaveTypeHint: applyLeaveMatch[2]?.trim(),
            reason: applyLeaveMatch[3]?.trim() || "Applied via WhatsApp ESS Bot",
        };
    }
    if (/LEAVE\s*BALANCE|LEAVES?\b|\bBAL\b/i.test(text)) {
        return { intent: "leave_balance" };
    }
    if (/ATTENDANCE|PUNCH|CLOCK|PRESENT/i.test(text)) {
        return { intent: "attendance_status" };
    }
    if (/PAYSLIP|SALARY\s*SLIP|NET\s*PAY/i.test(text)) {
        return { intent: "payslip_latest" };
    }
    if (/FORM\s*130|FORM\s*16|TDS|TAX\s*CERT/i.test(text)) {
        return { intent: "tax_form" };
    }
    const ticketMatch = text.match(/^(?:TICKET|HELPDESK|SUPPORT|ISSUE)\s+(.+)$/i);
    if (ticketMatch) {
        return { intent: "create_ticket", subject: ticketMatch[1].trim() };
    }
    return { intent: "unknown" };
}
exports.WHATSAPP_MENU_TEXT = [
    "MasterHRMS WhatsApp Self-Service Menu:",
    "1. LEAVE BALANCE — View your leave types & remaining days",
    "2. APPLY LEAVE <days> <CL/SL/PL> <reason> — Submit a leave request",
    "3. ATTENDANCE — Check today's clock-in & monthly present days",
    "4. PAYSLIP — Fetch latest published payslip summary",
    "5. FORM 130 (or FORM 16) — Check Income-tax Act 2025 TDS certificate status",
    "6. TICKET <subject> — Log an HR/IT Helpdesk ticket",
    "7. PENDING APPROVALS / APPROVE <id> / REJECT <id> — Manager approvals",
].join("\n");
async function executeWhatsAppEssIntent(params) {
    const { db, tenantId, employee, rawMessage, fromPhone, channel = "sandbox" } = params;
    const parsed = parseWhatsAppEssCommand(rawMessage);
    let replyText = "";
    let executionStatus = "processed";
    let linkedEntityType = null;
    let linkedEntityId = null;
    try {
        if (parsed.intent === "help_menu") {
            replyText = `Hello ${employee.firstName}!\n\n${exports.WHATSAPP_MENU_TEXT}`;
        }
        else if (parsed.intent === "leave_balance") {
            const leaveTypes = await db.leaveType.findMany({
                where: { tenantId, status: "active" },
                orderBy: { name: "asc" },
            });
            const currentYear = new Date().getFullYear();
            const approved = await db.leaveRequest.findMany({
                where: {
                    tenantId,
                    employeeId: employee.id,
                    status: "approved",
                    startDate: { gte: new Date(Date.UTC(currentYear, 0, 1)) },
                },
                select: { leaveTypeId: true, days: true },
            });
            const usedMap = new Map();
            for (const req of approved) {
                if (req.leaveTypeId) {
                    usedMap.set(req.leaveTypeId, (usedMap.get(req.leaveTypeId) || 0) + Number(req.days || 0));
                }
            }
            if (leaveTypes.length === 0) {
                replyText = `Hi ${employee.firstName}, no active leave types are configured for your organization yet.`;
            }
            else {
                const lines = leaveTypes.map((lt) => {
                    const used = usedMap.get(lt.id) || 0;
                    const remaining = Math.max(0, Number(lt.daysPerYear || 0) - used);
                    return `- ${lt.name} (${lt.code || "LV"}): ${remaining} / ${lt.daysPerYear} day(s) remaining`;
                });
                replyText = `Leave Balances for ${employee.firstName} (${currentYear}):\n${lines.join("\n")}`;
            }
        }
        else if (parsed.intent === "apply_leave") {
            const days = parsed.days || 1;
            const hint = (parsed.leaveTypeHint || "").toLowerCase();
            const leaveTypes = await db.leaveType.findMany({
                where: { tenantId, status: "active" },
                orderBy: { name: "asc" },
            });
            const matchedType = leaveTypes.find((lt) => (lt.code && lt.code.toLowerCase() === hint) ||
                lt.name.toLowerCase().includes(hint)) || leaveTypes[0] || null;
            const start = new Date();
            start.setUTCDate(start.getUTCDate() + 1);
            const startDate = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
            const endDate = new Date(startDate.getTime() + Math.max(0, Math.ceil(days) - 1) * 86400000);
            const created = await db.leaveRequest.create({
                data: {
                    tenantId,
                    employeeId: employee.id,
                    leaveTypeId: matchedType?.id || null,
                    approverId: employee.managerId || null,
                    startDate,
                    endDate,
                    days,
                    status: "pending",
                    reason: parsed.reason || "Applied via WhatsApp ESS",
                },
            });
            linkedEntityType = "LeaveRequest";
            linkedEntityId = created.id;
            const shortRef = created.id.slice(0, 8).toUpperCase();
            replyText =
                `Leave request submitted!\n` +
                    `Ref: ${shortRef} | Type: ${matchedType?.name || "General Leave"} | Days: ${days}\n` +
                    `Dates: ${startDate.toISOString().split("T")[0]} to ${endDate.toISOString().split("T")[0]}\n` +
                    `Status: Pending Manager Approval.`;
        }
        else if (parsed.intent === "pending_approvals") {
            const pending = await db.leaveRequest.findMany({
                where: {
                    tenantId,
                    status: "pending",
                    OR: [{ approverId: employee.id }, { employee: { managerId: employee.id } }],
                },
                include: {
                    employee: { select: { firstName: true, lastName: true, employeeCode: true } },
                    leaveType: { select: { name: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 10,
            });
            if (pending.length === 0) {
                replyText = `No pending team leave requests awaiting your approval right now.`;
            }
            else {
                const lines = pending.map((p) => `- [${p.id.slice(0, 8).toUpperCase()}] ${p.employee?.firstName} ${p.employee?.lastName}: ${Number(p.days)}d ${p.leaveType?.name || "Leave"} (${new Date(p.startDate).toISOString().split("T")[0]})`);
                replyText = `Pending Approvals (${pending.length}):\n${lines.join("\n")}\n\nReply: APPROVE <REF> or REJECT <REF> <reason>`;
            }
        }
        else if (parsed.intent === "manager_approve" || parsed.intent === "manager_reject") {
            const refLower = (parsed.targetId || "").toLowerCase();
            const candidates = await db.leaveRequest.findMany({
                where: {
                    tenantId,
                    status: "pending",
                    OR: [{ approverId: employee.id }, { employee: { managerId: employee.id } }],
                },
                include: { employee: { select: { firstName: true, lastName: true } } },
                take: 50,
            });
            const target = candidates.find((c) => c.id.toLowerCase() === refLower || c.id.toLowerCase().startsWith(refLower));
            if (!target) {
                executionStatus = "denied";
                replyText = `No pending approval found matching reference "${parsed.targetId}" assigned to you.`;
            }
            else {
                const nextStatus = parsed.intent === "manager_approve" ? "approved" : "rejected";
                await db.leaveRequest.update({
                    where: { id: target.id },
                    data: {
                        status: nextStatus,
                        approverId: employee.id,
                        approvedAt: nextStatus === "approved" ? new Date() : null,
                        rejectionReason: nextStatus === "rejected" ? parsed.reason || "Rejected via WhatsApp" : null,
                    },
                });
                linkedEntityType = "LeaveRequest";
                linkedEntityId = target.id;
                replyText = `Leave request [${target.id.slice(0, 8).toUpperCase()}] for ${target.employee?.firstName} ${target.employee?.lastName} has been ${nextStatus.toUpperCase()}.`;
            }
        }
        else if (parsed.intent === "attendance_status") {
            const now = new Date();
            const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
            const records = await db.attendance.findMany({
                where: { tenantId, employeeId: employee.id, date: { gte: monthStart } },
                orderBy: { date: "desc" },
            });
            const todayKey = now.toISOString().split("T")[0];
            const todayRec = records.find((r) => new Date(r.date).toISOString().split("T")[0] === todayKey);
            const presentDays = records.filter((r) => ["present", "half_day", "late", "wfh"].includes(String(r.status))).length;
            replyText =
                `Attendance Summary for ${employee.firstName}:\n` +
                    `Today (${todayKey}): ${todayRec ? `${todayRec.status.toUpperCase()} | In: ${todayRec.checkIn ? new Date(todayRec.checkIn).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"} | Out: ${todayRec.checkOut ? new Date(todayRec.checkOut).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"}` : "Not clocked in yet"}\n` +
                    `Month-to-Date Present Days: ${presentDays}`;
        }
        else if (parsed.intent === "payslip_latest") {
            const latest = await db.payslip.findFirst({
                where: { tenantId, employeeId: employee.id, isPublished: true },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
            });
            if (!latest) {
                replyText = `Hi ${employee.firstName}, no published payslips were found yet for your profile.`;
            }
            else {
                linkedEntityType = "Payslip";
                linkedEntityId = latest.id;
                replyText =
                    `Latest Payslip (${String(latest.periodMonth).padStart(2, "0")}/${latest.periodYear}):\n` +
                        `Gross: INR ${Number(latest.grossSalary || 0).toLocaleString("en-IN")}\n` +
                        `Deductions: INR ${Number(latest.deductions || 0).toLocaleString("en-IN")}\n` +
                        `Net Pay: INR ${Number(latest.netSalary || 0).toLocaleString("en-IN")}\n` +
                        `Portal Download: /me/payroll/payslips`;
            }
        }
        else if (parsed.intent === "tax_form") {
            const now = new Date();
            const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
            const fyLabel = `${fyStart}-${String(fyStart + 1).slice(-2)}`;
            const fw = (0, compliance_rules_service_1.resolveIncomeTaxActFramework)(fyLabel);
            replyText =
                `Statutory TDS Certificate (${fw.actTitle} — ${fw.taxYearLabel}):\n` +
                    `Active Form: ${fw.salaryCertificateNumber} (${fw.certificateSection}) | Quarterly Return: ${fw.quarterlyReturnNumber} (${fw.withholdingSection})\n` +
                    `Download from Employee Portal: /me/payroll/payslips`;
        }
        else if (parsed.intent === "create_ticket") {
            const ticketCode = `TKT-WA-${crypto_1.default.randomBytes(2).toString("hex").toUpperCase()}`;
            const ticket = await db.helpdeskTicket.create({
                data: {
                    tenantId,
                    employeeId: employee.id,
                    ticketCode,
                    subject: parsed.subject || "WhatsApp Support Request",
                    category: "HR & Payroll",
                    priority: "medium",
                    status: "open",
                    description: `Logged via WhatsApp Self-Service Bot from ${fromPhone}: ${rawMessage}`,
                },
            });
            linkedEntityType = "HelpdeskTicket";
            linkedEntityId = ticket.id;
            replyText = `Helpdesk ticket created!\nTicket ID: ${ticket.ticketCode}\nSubject: ${ticket.subject}\nStatus: Open (24h SLA).`;
        }
        else {
            executionStatus = "unrecognized";
            replyText = `Sorry ${employee.firstName}, I didn't recognize that command.\n\n${exports.WHATSAPP_MENU_TEXT}`;
        }
    }
    catch (err) {
        executionStatus = "failed";
        replyText = `Could not complete your request: ${err.message || "Unexpected error."}`;
    }
    const log = await db.whatsAppBotMessageLog.create({
        data: {
            tenantId,
            employeeId: employee.id,
            fromPhone,
            direction: "inbound",
            rawMessage,
            parsedIntent: parsed.intent,
            executionStatus,
            replyText,
            linkedEntityType,
            linkedEntityId,
            channel,
        },
    });
    return {
        log,
        parsedIntent: parsed.intent,
        executionStatus,
        replyText,
        linkedEntityType,
        linkedEntityId,
    };
}
