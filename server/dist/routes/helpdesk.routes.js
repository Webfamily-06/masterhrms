"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.helpdeskRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const tenant_1 = require("../lib/tenant");
const audit_service_1 = require("../services/audit.service");
const outbox_service_1 = require("../services/outbox.service");
const socket_1 = require("../socket");
const ecosystem_dispatch_service_1 = require("../services/ecosystem/ecosystem-dispatch.service");
const calendar_sync_service_1 = require("../services/ecosystem/calendar-sync.service");
const conferencing_orchestrator_service_1 = require("../services/video-conferencing/conferencing-orchestrator.service");
const conferencing_rbac_service_1 = require("../services/video-conferencing/conferencing-rbac.service");
const types_1 = require("../services/video-conferencing/types");
const mail_delivery_service_1 = require("../services/email/mail-delivery.service");
const mail_hybrid_types_1 = require("../services/email/mail-hybrid.types");
const pagination_1 = require("../lib/pagination");
const ess_validation_helpers_1 = require("../lib/ess-validation-helpers");
exports.helpdeskRouter = (0, express_1.Router)();
exports.helpdeskRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("support"));
const HELPDESK_ADMIN_PERMS = ["hrm.helpdesk", "helpdesk.manage", "support.manage"];
function isHelpdeskAdmin(req) {
    return (0, hr_rbac_middleware_1.isHrOrAdminUser)(req, HELPDESK_ADMIN_PERMS);
}
async function resolveHelpdeskEmployeeId(tenantId, req) {
    const userId = req.user?.userId || req.user?.id;
    if (!userId)
        return null;
    const emp = await prisma_1.prisma.employee.findFirst({
        where: { tenantId, userId },
        select: { id: true },
    });
    return emp?.id || null;
}
// Standard default internal tickets for a new organization
const DEFAULT_INTERNAL_TICKETS = [
    {
        subject: "VPN credentials not connecting for remote work",
        category: "IT & Hardware",
        priority: "high",
        description: "I am unable to authenticate through the corporate WireGuard VPN gateway when working remotely.",
        assignedAgent: "IT Support Desk",
        slaHours: 12,
    },
    {
        subject: "Payroll salary slip tax deduction breakdown query",
        category: "Payroll & Salary",
        priority: "medium",
        description: "Requesting clarification on the professional tax and provident fund calculation in this month's payslip.",
        assignedAgent: "Finance & Accounts",
        slaHours: 24,
    },
    {
        subject: "Leave balance carry-forward policy inquiry",
        category: "Leave & Attendance",
        priority: "low",
        description: "How many days of privilege leave can be carried forward into the upcoming financial year?",
        assignedAgent: "People Operations (HR)",
        slaHours: 48,
    },
];
const DEFAULT_SLA_POLICY_TIERS = [
    {
        id: "sla-urgent",
        key: "urgent",
        priority: "P1 - Critical / Urgent",
        description: "System-wide outage or payroll blocker affecting staff",
        responseHours: 1,
        resolutionHours: 4,
        escalationHours: 2,
        escalatesTo: "Engineering & Payroll Lead",
        targetCompliancePct: 99.5,
        active: true,
    },
    {
        id: "sla-high",
        key: "high",
        priority: "P2 - High Severity",
        description: "Hardware outage, access lockout, or urgent payroll discrepancy",
        responseHours: 2,
        resolutionHours: 12,
        escalationHours: 4,
        escalatesTo: "HR & IT Operations Lead",
        targetCompliancePct: 98.0,
        active: true,
    },
    {
        id: "sla-medium",
        key: "medium",
        priority: "P3 - Medium Operational",
        description: "Standard software requests, leave queries, or policy clarifications",
        responseHours: 4,
        resolutionHours: 24,
        escalationHours: 8,
        escalatesTo: "HR Operations Officer",
        targetCompliancePct: 95.0,
        active: true,
    },
    {
        id: "sla-low",
        key: "low",
        priority: "P4 - Low / Inquiries",
        description: "General questions, documentation feedback, or asset inquiries",
        responseHours: 12,
        resolutionHours: 48,
        escalationHours: 24,
        escalatesTo: "Helpdesk Queue",
        targetCompliancePct: 90.0,
        active: true,
    },
];
function sanitizeSlaTier(t, idx = 0) {
    const key = String(t?.key || t?.priority || `tier-${idx + 1}`)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-|-$/g, "") || `tier-${idx + 1}`;
    return {
        id: String(t?.id || `sla-${key}-${idx + 1}`).slice(0, 80),
        key,
        priority: String(t?.priority || key).trim().slice(0, 80),
        description: String(t?.description || "").trim().slice(0, 300),
        responseHours: Math.max(0.5, Number(t?.responseHours) || 4),
        resolutionHours: Math.max(1, Number(t?.resolutionHours) || 24),
        escalationHours: Math.max(1, Number(t?.escalationHours) || Math.max(1, Math.round((Number(t?.resolutionHours) || 24) / 2))),
        escalatesTo: String(t?.escalatesTo || "HR & Helpdesk Lead").trim().slice(0, 120),
        targetCompliancePct: Math.min(100, Math.max(50, Number(t?.targetCompliancePct) || 95)),
        active: t?.active !== false,
    };
}
async function loadTenantSlaPolicies(tenantId) {
    const setting = await prisma_1.prisma.setting.findFirst({
        where: {
            scope: "TENANT",
            scopeId: tenantId,
            OR: [
                { group: "helpdesk_sla", key: "helpdesk_sla_policies" },
                { key: "helpdesk_sla_policies" },
            ],
        },
    });
    const rawTiers = setting?.valueJson?.tiers;
    if (Array.isArray(rawTiers) && rawTiers.length > 0) {
        return rawTiers.map((t, idx) => sanitizeSlaTier(t, idx));
    }
    return DEFAULT_SLA_POLICY_TIERS;
}
async function saveTenantSlaPolicies(tenantId, tiers, actorId) {
    await prisma_1.prisma.setting.upsert({
        where: {
            scope_scopeId_key: {
                scope: "TENANT",
                scopeId: tenantId,
                key: "helpdesk_sla_policies",
            },
        },
        update: {
            group: "helpdesk_sla",
            valueJson: { tiers },
            valueType: "json",
            updatedBy: actorId,
        },
        create: {
            scope: "TENANT",
            scopeId: tenantId,
            group: "helpdesk_sla",
            key: "helpdesk_sla_policies",
            valueJson: { tiers },
            valueType: "json",
            updatedBy: actorId,
        },
    });
}
async function emitHelpdeskEmployeeNotification(params) {
    if (!params.userId)
        return;
    try {
        await prisma_1.prisma.notification.create({
            data: {
                tenantId: params.tenantId,
                userId: params.userId,
                title: params.title,
                body: params.body,
                module: "HELPDESK",
                channel: "IN_APP",
                linkTo: "/me/helpdesk",
                metadataJson: params.metadata || null,
            },
        });
    }
    catch (err) {
        console.warn("[Helpdesk] In-app notification failed:", err?.message || err);
    }
}
function buildDeskCategoryFilter(desk) {
    const normalized = desk.toLowerCase().trim();
    if (normalized === "payroll")
        return ["Payroll & Salary", "Payroll", "Compensation & Tax"];
    if (normalized === "hr")
        return ["HR Policies", "Leave & Attendance", "HR & People Ops", "Onboarding & Lifecycle"];
    if (normalized === "it")
        return ["IT & Hardware", "IT & Access", "Software & Access"];
    if (normalized === "assets")
        return ["Assets & Equipment", "Workplace & Facilities", "IT & Hardware", "Assets"];
    return null;
}
function computeLiveHelpdeskStats(allTickets) {
    const nowMs = Date.now();
    const totalTickets = allTickets.length;
    const openCount = allTickets.filter((t) => t.status === "open").length;
    const inProgressCount = allTickets.filter((t) => t.status === "in_progress").length;
    const resolvedCount = allTickets.filter((t) => t.status === "resolved").length;
    const closedCount = allTickets.filter((t) => t.status === "closed").length;
    const completedCount = resolvedCount + closedCount;
    let breachedCount = 0;
    let withinSlaCount = 0;
    const responseDurationsHours = [];
    const resolutionDurationsHours = [];
    const categoryMap = new Map();
    const priorityMap = new Map();
    const agentMap = new Map();
    for (const t of allTickets) {
        const createdMs = new Date(t.createdAt).getTime();
        const slaMs = Math.max(1, Number(t.slaHours || 24)) * 60 * 60 * 1000;
        const isCompleted = t.status === "resolved" || t.status === "closed";
        const endMs = isCompleted && t.resolvedAt ? new Date(t.resolvedAt).getTime() : nowMs;
        const isBreached = Number.isFinite(createdMs) && endMs - createdMs > slaMs;
        if (isBreached)
            breachedCount += 1;
        else
            withinSlaCount += 1;
        if (isCompleted && t.resolvedAt && Number.isFinite(createdMs)) {
            const resHours = Math.max(0, (new Date(t.resolvedAt).getTime() - createdMs) / 3600000);
            resolutionDurationsHours.push(resHours);
        }
        if (Array.isArray(t.comments)) {
            const firstStaffReply = t.comments.find((c) => c.isStaff && c.authorName !== "System Automation");
            if (firstStaffReply && Number.isFinite(createdMs)) {
                const respHours = Math.max(0, (new Date(firstStaffReply.createdAt).getTime() - createdMs) / 3600000);
                responseDurationsHours.push(respHours);
            }
        }
        const cat = String(t.category || "General");
        const catRow = categoryMap.get(cat) || { category: cat, count: 0, openCount: 0, resolvedCount: 0 };
        catRow.count += 1;
        if (isCompleted)
            catRow.resolvedCount += 1;
        else
            catRow.openCount += 1;
        categoryMap.set(cat, catRow);
        const pri = String(t.priority || "medium").toLowerCase();
        const priRow = priorityMap.get(pri) || { priority: pri, count: 0, openCount: 0, breachedCount: 0 };
        priRow.count += 1;
        if (!isCompleted)
            priRow.openCount += 1;
        if (isBreached)
            priRow.breachedCount += 1;
        priorityMap.set(pri, priRow);
        const agent = String(t.assignedAgent || "Unassigned");
        const agentRow = agentMap.get(agent) || { agent, total: 0, open: 0, inProgress: 0, resolved: 0 };
        agentRow.total += 1;
        if (isCompleted)
            agentRow.resolved += 1;
        else if (t.status === "in_progress")
            agentRow.inProgress += 1;
        else
            agentRow.open += 1;
        agentMap.set(agent, agentRow);
    }
    const slaCompliance = totalTickets > 0 ? Math.round((withinSlaCount / totalTickets) * 100) : 100;
    const avgResponseHours = responseDurationsHours.length > 0
        ? Math.round((responseDurationsHours.reduce((a, b) => a + b, 0) / responseDurationsHours.length) * 10) / 10
        : 0;
    const avgResolutionHours = resolutionDurationsHours.length > 0
        ? Math.round((resolutionDurationsHours.reduce((a, b) => a + b, 0) / resolutionDurationsHours.length) * 10) / 10
        : 0;
    const byCategory = Array.from(categoryMap.values())
        .sort((a, b) => b.count - a.count)
        .map((c) => ({
        ...c,
        pct: totalTickets > 0 ? Math.round((c.count / totalTickets) * 100) : 0,
    }));
    const byPriority = Array.from(priorityMap.values());
    const agentWorkload = Array.from(agentMap.values()).sort((a, b) => b.total - a.total);
    return {
        totalTickets,
        openCount,
        inProgressCount,
        resolvedCount: completedCount,
        closedCount,
        breachedCount,
        withinSlaCount,
        slaCompliance,
        avgResponseHours,
        avgResolutionHours,
        byCategory,
        byPriority,
        agentWorkload,
    };
}
// GET /api/helpdesk/taxonomy (Shared cascading Category -> Sub-Category -> Priority metadata)
exports.helpdeskRouter.get("/taxonomy", auth_1.requireAuth, (_req, res) => {
    return res.json({
        success: true,
        ...ess_validation_helpers_1.HELPDESK_TAXONOMY,
    });
});
// GET /api/helpdesk/tickets (List tenant internal tickets)
exports.helpdeskRouter.get("/tickets", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { category, desk, priority, status, employeeId, search } = req.query;
        const where = { tenantId };
        if (!isHelpdeskAdmin(req)) {
            const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
            if (!callerEmpId)
                return res.json([]);
            where.employeeId = callerEmpId;
        }
        else if (employeeId && employeeId !== "all") {
            where.employeeId = String(employeeId);
        }
        if (category && category !== "all") {
            where.category = String(category);
        }
        else if (desk && desk !== "all") {
            const deskCategories = buildDeskCategoryFilter(String(desk));
            if (deskCategories) {
                where.category = { in: deskCategories };
            }
        }
        if (priority && priority !== "all") {
            where.priority = String(priority);
        }
        if (status && status !== "all") {
            where.status = String(status);
        }
        if (search) {
            where.OR = [
                { ticketCode: { contains: String(search) } },
                { subject: { contains: String(search) } },
                { description: { contains: String(search) } },
                { assignedAgent: { contains: String(search) } },
                { employee: { firstName: { contains: String(search) } } },
                { employee: { lastName: { contains: String(search) } } },
            ];
        }
        const tickets = await prisma_1.prisma.helpdeskTicket.findMany({
            where,
            include: {
                employee: {
                    include: { department: true },
                },
                comments: {
                    orderBy: { createdAt: "asc" },
                },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(tickets);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list internal tickets." });
    }
});
// POST /api/helpdesk/tickets (Create internal ticket)
exports.helpdeskRouter.post("/tickets", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { employeeId, subject, category, subCategory, priority, description, assignedAgent, attachmentUrl } = req.body;
        const isAdmin = isHelpdeskAdmin(req);
        const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
        const targetEmployeeId = isAdmin ? String(employeeId || callerEmpId || "") : callerEmpId;
        if (!targetEmployeeId) {
            return res.status(400).json({ error: "Employee profile is required to raise a ticket." });
        }
        const validated = (0, ess_validation_helpers_1.validateHelpdeskTicketInput)({
            subject,
            category,
            subCategory,
            priority,
            description,
            attachmentUrl,
        });
        if (!validated.ok || !validated.data) {
            return res.status(400).json({ error: validated.error || "Employee, subject, and description are required." });
        }
        const empExists = await prisma_1.prisma.employee.findFirst({
            where: { id: targetEmployeeId, tenantId },
            select: { id: true },
        });
        if (!empExists) {
            return res.status(404).json({ error: "Employee not found in this workspace." });
        }
        const slaMap = {
            urgent: 4,
            high: 12,
            medium: 24,
            low: 48,
        };
        const pri = validated.data.priority;
        let slaHours = slaMap[pri] || 24;
        try {
            const tenantPolicies = await loadTenantSlaPolicies(tenantId);
            const matchedPolicy = tenantPolicies.find((p) => p.active !== false && (String(p.key).toLowerCase() === pri || String(p.priority).toLowerCase().includes(pri)));
            if (matchedPolicy?.resolutionHours) {
                slaHours = Math.max(1, Math.round(Number(matchedPolicy.resolutionHours)));
            }
        }
        catch { }
        const randomCode = Math.floor(1000 + Math.random() * 9000);
        const ticketCode = `TICK-${randomCode}`;
        const defaultAgentMap = {
            "IT & Hardware": "IT Support Desk",
            "Payroll & Salary": "Finance & Payroll Dept",
            "Leave & Attendance": "People Operations (HR)",
            "HR Policies": "People Operations (HR)",
            "Workplace & Facilities": "Admin & Facilities Team",
        };
        const resolvedCategory = validated.data.category;
        const agent = (isAdmin ? assignedAgent : undefined) || defaultAgentMap[resolvedCategory] || "Helpdesk Support Agent";
        const ticket = await prisma_1.prisma.helpdeskTicket.create({
            data: {
                tenantId,
                employeeId: targetEmployeeId,
                ticketCode,
                subject: validated.data.subject,
                category: resolvedCategory,
                priority: pri,
                description: validated.data.description,
                assignedAgent: agent,
                slaHours,
                status: "open",
            },
            include: {
                employee: { include: { department: true } },
                comments: true,
            },
        });
        // Initial system comment
        await prisma_1.prisma.helpdeskComment.create({
            data: {
                ticketId: ticket.id,
                authorName: "System Automation",
                message: `Ticket ${ticketCode} submitted. Assigned to ${agent}. SLA Target: ${slaHours}h.`,
                isStaff: true,
            },
        });
        const refreshed = await prisma_1.prisma.helpdeskTicket.findUnique({
            where: { id: ticket.id },
            include: {
                employee: { include: { department: true } },
                comments: { orderBy: { createdAt: "asc" } },
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "helpdesk.ticket.created",
            entityType: "HelpdeskTicket",
            entityId: ticket.id,
            newState: { ticketCode, subject: ticket.subject, priority: ticket.priority, category: ticket.category },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: "helpdesk.ticket.created",
            entityType: "helpdesk_ticket",
            entityId: ticket.id,
            actorId: req.user?.userId || req.user?.id,
            payload: { ticketCode, subject: ticket.subject, priority: ticket.priority },
        }).catch(() => { });
        // Sync Helpdesk SLA target to Calendar Spine (fail-safe)
        const slaDue = new Date(Date.now() + slaHours * 60 * 60 * 1000);
        await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
            tenantId,
            userId: req.user?.userId || req.user?.id,
            sourceModule: "helpdesk_ticket",
            sourceId: ticket.id,
            sourceUrl: "/helpdesk",
            title: `[SLA ${ticketCode}] ${ticket.subject}`,
            description: `Priority: ${pri.toUpperCase()} | Assigned: ${agent}`,
            dueDate: slaDue,
            allDay: false,
            category: "helpdesk",
            participantUserIds: ticket.employee?.userId ? [ticket.employee.userId] : [],
        }).catch(() => { });
        return res.status(201).json(refreshed);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create internal ticket." });
    }
});
// GET /api/helpdesk/tickets/:id (Ticket details + comments)
exports.helpdeskRouter.get("/tickets/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const ticket = await prisma_1.prisma.helpdeskTicket.findUnique({
            where: { id },
            include: {
                employee: { include: { department: true } },
                comments: { orderBy: { createdAt: "asc" } },
            },
        });
        if (!ticket || ticket.tenantId !== tenantId) {
            return res.status(404).json({ error: "Ticket not found." });
        }
        if (!isHelpdeskAdmin(req)) {
            const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
            if (!callerEmpId || ticket.employeeId !== callerEmpId) {
                return res.status(403).json({ error: "Forbidden: You can only view your own tickets." });
            }
        }
        return res.json(ticket);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch ticket." });
    }
});
// PUT & PATCH /api/helpdesk/tickets/:id (Edit ticket details — supports both PUT and PATCH)
const handleUpdateHelpdeskTicket = async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { subject, category, priority, description, assignedAgent, status, resolutionNotes } = req.body;
        const existing = await prisma_1.prisma.helpdeskTicket.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Ticket not found." });
        }
        const isAdmin = isHelpdeskAdmin(req);
        if (!isAdmin) {
            const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
            if (!callerEmpId || existing.employeeId !== callerEmpId) {
                return res.status(403).json({ error: "Forbidden: You can only edit your own tickets." });
            }
            if (status !== undefined && status !== existing.status) {
                return res.status(403).json({
                    error: "Forbidden: HR or Helpdesk Admin privileges required to update ticket status.",
                });
            }
        }
        const updated = await prisma_1.prisma.helpdeskTicket.update({
            where: { id },
            data: {
                ...(subject && { subject }),
                ...(category && { category }),
                ...(priority && { priority }),
                ...(description && { description }),
                ...(isAdmin && assignedAgent !== undefined && { assignedAgent }),
                ...(isAdmin && status && { status }),
                ...(isAdmin && resolutionNotes !== undefined && { resolutionNotes }),
                ...(isAdmin && (status === "resolved" || status === "closed") ? { resolvedAt: new Date() } : {}),
            },
            include: {
                employee: { include: { department: true } },
                comments: { orderBy: { createdAt: "asc" } },
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId: existing.tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "helpdesk.ticket.updated",
            entityType: "HelpdeskTicket",
            entityId: id,
            oldState: { subject: existing.subject, priority: existing.priority },
            newState: { subject: updated.subject, priority: updated.priority },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId: existing.tenantId,
            eventType: "helpdesk.ticket.updated",
            entityType: "helpdesk_ticket",
            entityId: id,
            actorId: req.user?.userId || req.user?.id,
            payload: { ticketCode: updated.ticketCode, subject: updated.subject },
        }).catch(() => { });
        if (updated.status !== "resolved" &&
            updated.status !== "closed" &&
            (subject !== undefined || priority !== undefined || description !== undefined)) {
            const slaDue = new Date(new Date(updated.createdAt).getTime() + (updated.slaHours || 24) * 60 * 60 * 1000);
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId: existing.tenantId,
                expectedSourceTenantId: updated.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "helpdesk_ticket",
                sourceId: updated.id,
                sourceUrl: "/helpdesk",
                title: `[SLA ${updated.ticketCode}] ${updated.subject}`,
                description: `Priority: ${updated.priority} | Status: ${updated.status}`,
                startDate: slaDue,
                dueDate: slaDue,
                allDay: false,
                category: "helpdesk",
                participantUserIds: updated.employee?.userId ? [updated.employee.userId] : [],
            }).catch((syncErr) => {
                console.warn("[Helpdesk] Calendar sync failed on ticket update:", syncErr?.message || syncErr);
            });
        }
        if (isAdmin && status !== undefined && status !== existing.status && updated.employee?.userId) {
            await emitHelpdeskEmployeeNotification({
                tenantId: existing.tenantId,
                userId: updated.employee.userId,
                title: `Ticket ${updated.ticketCode}: ${updated.status}`,
                body: resolutionNotes
                    ? `Your support ticket "${updated.subject}" is now ${updated.status}. Note: ${resolutionNotes}`
                    : `Your support ticket "${updated.subject}" status was updated to ${updated.status}.`,
                metadata: { ticketId: id, ticketCode: updated.ticketCode, status: updated.status },
            });
        }
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update ticket." });
    }
};
exports.helpdeskRouter.put("/tickets/:id", auth_1.requireAuth, handleUpdateHelpdeskTicket);
exports.helpdeskRouter.patch("/tickets/:id", auth_1.requireAuth, handleUpdateHelpdeskTicket);
// POST /api/helpdesk/tickets/:id/comments (Add reply to ticket)
exports.helpdeskRouter.post("/tickets/:id/comments", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { message, isStaff } = req.body;
        const authorName = req.user?.email || "Support Agent";
        if (!message || !message.trim()) {
            return res.status(400).json({ error: "Message text is required." });
        }
        const ticket = await prisma_1.prisma.helpdeskTicket.findUnique({
            where: { id },
            include: { employee: { select: { id: true, userId: true } } },
        });
        if (!ticket || ticket.tenantId !== tenantId) {
            return res.status(404).json({ error: "Ticket not found." });
        }
        const isAdmin = isHelpdeskAdmin(req);
        if (!isAdmin) {
            const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
            if (!callerEmpId || ticket.employeeId !== callerEmpId) {
                return res.status(403).json({ error: "Forbidden: You can only comment on your own tickets." });
            }
        }
        const comment = await prisma_1.prisma.helpdeskComment.create({
            data: {
                ticketId: id,
                authorName,
                message,
                isStaff: isAdmin ? Boolean(isStaff ?? true) : false,
            },
        });
        // Auto-update ticket status to in_progress if still open
        if (isAdmin && ticket.status === "open") {
            await prisma_1.prisma.helpdeskTicket.update({
                where: { id },
                data: { status: "in_progress" },
            });
        }
        // M-P1-18: Notify employee in-app when HR/Support replies to their ticket
        if (isAdmin && ticket.employee?.userId) {
            await emitHelpdeskEmployeeNotification({
                tenantId,
                userId: ticket.employee.userId,
                title: `New Reply on Ticket ${ticket.ticketCode}`,
                body: `${authorName} replied to "${ticket.subject}": ${String(message).trim().slice(0, 220)}`,
                metadata: { ticketId: ticket.id, ticketCode: ticket.ticketCode, commentId: comment.id },
            });
        }
        return res.status(201).json(comment);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to add comment." });
    }
});
// PUT /api/helpdesk/tickets/:id/status (Update ticket status & resolution — HR/Support Admin only)
exports.helpdeskRouter.put("/tickets/:id/status", auth_1.requireAuth, async (req, res) => {
    try {
        if (!isHelpdeskAdmin(req)) {
            return res.status(403).json({ error: "Forbidden: HR or Helpdesk Admin privileges required to update ticket status." });
        }
        const { id } = req.params;
        const { status, assignedAgent, resolutionNotes } = req.body;
        const tenantId = req.user?.tenantId;
        const existing = await prisma_1.prisma.helpdeskTicket.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Ticket not found." });
        }
        const isResolved = status === "resolved" || status === "closed";
        const resolvedAt = isResolved ? new Date() : existing.resolvedAt;
        const updated = await prisma_1.prisma.helpdeskTicket.update({
            where: { id },
            data: {
                ...(status && { status }),
                ...(assignedAgent && { assignedAgent }),
                ...(resolutionNotes && { resolutionNotes }),
                ...(isResolved && { resolvedAt }),
            },
            include: {
                employee: { include: { department: true } },
                comments: { orderBy: { createdAt: "asc" } },
            },
        });
        if (resolutionNotes) {
            await prisma_1.prisma.helpdeskComment.create({
                data: {
                    ticketId: id,
                    authorName: req.user?.email || "Support Agent",
                    message: `[Resolution Notes]: ${resolutionNotes}`,
                    isStaff: true,
                },
            });
        }
        await audit_service_1.AuditService.logMutation({
            tenantId: existing.tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "helpdesk.ticket.status_changed",
            entityType: "HelpdeskTicket",
            entityId: id,
            oldState: { status: existing.status },
            newState: { status: updated.status, resolutionNotes },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId: existing.tenantId,
            eventType: "helpdesk.ticket.status_changed",
            entityType: "helpdesk_ticket",
            entityId: id,
            actorId: req.user?.userId || req.user?.id,
            payload: { ticketCode: updated.ticketCode, status: updated.status },
        }).catch(() => { });
        if (isResolved) {
            await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
                tenantId: existing.tenantId,
                expectedSourceTenantId: existing.tenantId,
                sourceModule: "helpdesk_ticket",
                sourceId: id,
            }).catch((syncErr) => {
                console.warn("[Helpdesk] Calendar delete failed on ticket resolve:", syncErr?.message || syncErr);
            });
        }
        else {
            const slaDue = new Date(new Date(updated.createdAt).getTime() + (updated.slaHours || 24) * 60 * 60 * 1000);
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId: existing.tenantId,
                expectedSourceTenantId: updated.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "helpdesk_ticket",
                sourceId: updated.id,
                sourceUrl: "/helpdesk",
                title: `[SLA ${updated.ticketCode}] ${updated.subject}`,
                description: `Priority: ${updated.priority} | Status: ${updated.status}`,
                startDate: slaDue,
                dueDate: slaDue,
                allDay: false,
                category: "helpdesk",
                participantUserIds: updated.employee?.userId ? [updated.employee.userId] : [],
            }).catch((syncErr) => {
                console.warn("[Helpdesk] Calendar sync failed on ticket reopen:", syncErr?.message || syncErr);
            });
        }
        if (updated.employee?.userId) {
            const notifIdempotencyKey = `helpdesk-status-${id}-${updated.status}-${Date.now()}`;
            await emitHelpdeskEmployeeNotification({
                tenantId: existing.tenantId,
                userId: updated.employee.userId,
                title: `Ticket ${updated.ticketCode}: ${updated.status}`,
                body: resolutionNotes
                    ? `Your support ticket "${updated.subject}" was updated to ${updated.status}. Resolution: ${resolutionNotes}`
                    : `Your support ticket "${updated.subject}" was updated to ${updated.status}.`,
                metadata: {
                    ticketId: id,
                    ticketCode: updated.ticketCode,
                    status: updated.status,
                    resolutionNotes: resolutionNotes || null,
                    idempotencyKey: notifIdempotencyKey,
                },
            });
            await ecosystem_dispatch_service_1.EcosystemDispatchService.dispatch({
                tenantId: existing.tenantId,
                userIds: [updated.employee.userId],
                eventKey: "helpdesk.ticket_updated",
                title: `Ticket ${updated.ticketCode}: ${updated.status}`,
                message: `Your support ticket "${updated.subject}" was updated to ${updated.status}.`,
                module: "HELPDESK",
                actionUrl: "/me/helpdesk",
                priority: "normal",
                actorName: req.user?.email || "Support Agent",
                entityTitle: `${updated.ticketCode} - ${updated.subject}`,
                whatsappVariables: {
                    ticketCode: updated.ticketCode,
                    status: updated.status,
                    subject: updated.subject,
                },
                metadata: {
                    ticketId: id,
                    ticketCode: updated.ticketCode,
                    status: updated.status,
                    idempotencyKey: notifIdempotencyKey,
                },
            }).catch(() => { });
        }
        return res.json({
            success: true,
            message: `Ticket status updated to ${status}!`,
            ticket: updated,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update ticket status." });
    }
});
// DELETE /api/helpdesk/tickets/:id
exports.helpdeskRouter.delete("/tickets/:id", auth_1.requireAuth, async (req, res) => {
    try {
        if (!isHelpdeskAdmin(req)) {
            return res.status(403).json({ error: "Forbidden: HR or Helpdesk Admin privileges required to delete tickets." });
        }
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const existing = await prisma_1.prisma.helpdeskTicket.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Ticket not found." });
        }
        await prisma_1.prisma.helpdeskComment.deleteMany({ where: { ticketId: id } });
        await prisma_1.prisma.helpdeskTicket.delete({ where: { id } });
        await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
            tenantId: existing.tenantId,
            expectedSourceTenantId: existing.tenantId,
            sourceModule: "helpdesk_ticket",
            sourceId: id,
        }).catch((syncErr) => {
            console.warn("[Helpdesk] Calendar delete failed on ticket deletion:", syncErr?.message || syncErr);
        });
        await audit_service_1.AuditService.logMutation({
            tenantId: existing.tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "helpdesk.ticket.deleted",
            entityType: "HelpdeskTicket",
            entityId: id,
            oldState: { ticketCode: existing.ticketCode, subject: existing.subject },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId: existing.tenantId,
            eventType: "helpdesk.ticket.deleted",
            entityType: "helpdesk_ticket",
            entityId: id,
            actorId: req.user?.userId || req.user?.id,
            payload: { ticketCode: existing.ticketCode },
        }).catch(() => { });
        return res.json({ success: true, message: "Ticket deleted." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete ticket." });
    }
});
// GET /api/helpdesk/stats & GET /api/helpdesk/summary/stats (Real live SLA & ticket analytics)
const handleGetHelpdeskStats = async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const statsWhere = { tenantId };
        if (!isHelpdeskAdmin(req)) {
            const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
            if (!callerEmpId) {
                return res.json(computeLiveHelpdeskStats([]));
            }
            statsWhere.employeeId = callerEmpId;
        }
        // @bounded-exception: internal-service-helper — Internal OTHER module (helpdeskTicket) requires complete scoped set for transactional/business integrity
        const allTickets = await prisma_1.prisma.helpdeskTicket.findMany({
            where: statsWhere,
            include: {
                comments: {
                    select: { isStaff: true, authorName: true, createdAt: true },
                    orderBy: { createdAt: "asc" },
                },
            },
        });
        return res.json(computeLiveHelpdeskStats(allTickets));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate helpdesk stats." });
    }
};
exports.helpdeskRouter.get("/stats", auth_1.requireAuth, handleGetHelpdeskStats);
exports.helpdeskRouter.get("/summary/stats", auth_1.requireAuth, handleGetHelpdeskStats);
// POST /api/helpdesk/tickets/:id/escalate-to-project - Escalate Helpdesk Ticket into a Project Task
exports.helpdeskRouter.post("/tickets/:id/escalate-to-project", auth_1.requireAuth, async (req, res) => {
    try {
        if (!isHelpdeskAdmin(req)) {
            return res.status(403).json({ error: "Forbidden: HR or Helpdesk Admin privileges required to escalate tickets." });
        }
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const requestedProjectId = req.body?.projectId ? String(req.body.projectId).trim() : null;
        const ticket = await prisma_1.prisma.helpdeskTicket.findFirst({
            where: { id, tenantId },
        });
        if (!ticket) {
            return res.status(404).json({ error: "Helpdesk ticket not found." });
        }
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            let targetProject = requestedProjectId
                ? await tx.project.findFirst({ where: { id: requestedProjectId, tenantId } })
                : await tx.project.findFirst({ where: { tenantId, name: "Support Escalations" } });
            if (!targetProject) {
                const creatorId = req.user?.userId || req.user?.id || null;
                const creatorEmail = String(req.user?.email || "owner@workspace.local").trim().toLowerCase();
                const creatorName = String(req.user?.profile?.fullName || req.user?.name || creatorEmail);
                targetProject = await tx.project.create({
                    data: {
                        tenantId,
                        name: "Support Escalations",
                        description: "Cross-module engineering escalations originating from Support & Helpdesk.",
                        status: "active",
                        priority: "high",
                        ownerId: creatorId ? String(creatorId) : null,
                        startDate: new Date(),
                        members: {
                            create: {
                                tenantId,
                                userId: creatorId ? String(creatorId) : null,
                                email: creatorEmail,
                                name: creatorName,
                                accessLevel: "can_edit",
                                inviteStatus: "active",
                                lastActiveAt: new Date(),
                            },
                        },
                    },
                });
            }
            const task = await tx.projectTask.create({
                data: {
                    tenantId,
                    projectId: targetProject.id,
                    title: `[Ticket ${ticket.ticketCode}] ${ticket.subject}`,
                    description: `${ticket.description || ""}\n\nEscalated from Helpdesk Ticket ${ticket.ticketCode} (${ticket.category}).`.trim(),
                    status: "todo",
                    priority: ticket.priority || "medium",
                },
            });
            const updatedTicket = ticket.status === "open"
                ? await tx.helpdeskTicket.update({
                    where: { id: ticket.id },
                    data: { status: "in_progress" },
                })
                : ticket;
            return { project: targetProject, task, ticket: updatedTicket };
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "helpdesk.ticket.escalated_to_project",
            entityType: "HelpdeskTicket",
            entityId: ticket.id,
            newState: { projectId: result.project.id, taskId: result.task.id, status: result.ticket.status },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: "helpdesk.ticket.escalated",
            entityType: "helpdesk_ticket",
            entityId: ticket.id,
            actorId: req.user?.userId || req.user?.id,
            payload: { ticketCode: ticket.ticketCode, projectId: result.project.id, taskId: result.task.id },
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "helpdesk:ticket:escalated", {
            ticketId: ticket.id,
            ticketCode: ticket.ticketCode,
            projectId: result.project.id,
            taskId: result.task.id,
        });
        return res.status(201).json({
            success: true,
            message: `Ticket ${ticket.ticketCode} escalated to Project "${result.project.name}".`,
            projectId: result.project.id,
            taskId: result.task.id,
            task: result.task,
            ticket: result.ticket,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to escalate helpdesk ticket." });
    }
});
// GET /api/helpdesk/sla-policies (Persisted tenant SLA matrix + live compliance stats)
exports.helpdeskRouter.get("/sla-policies", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const statsWhere = { tenantId };
        if (!isHelpdeskAdmin(req)) {
            const callerEmpId = await resolveHelpdeskEmployeeId(tenantId, req);
            if (callerEmpId)
                statsWhere.employeeId = callerEmpId;
        }
        const [tiers, tickets] = await Promise.all([
            loadTenantSlaPolicies(tenantId),
            prisma_1.prisma.helpdeskTicket.findMany({
                where: statsWhere,
                select: { priority: true, status: true, slaHours: true, createdAt: true, resolvedAt: true, category: true, assignedAgent: true },
                take: (0, pagination_1.resolveSafeTake)(req),
                skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
            }),
        ]);
        const live = computeLiveHelpdeskStats(tickets);
        return res.json({
            success: true,
            policies: tiers,
            tiers,
            liveStats: {
                totalTickets: live.totalTickets,
                openTickets: live.openCount + live.inProgressCount,
                resolvedTickets: live.resolvedCount,
                breachedTickets: live.breachedCount,
                slaCompliancePct: live.slaCompliance,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load SLA policies." });
    }
});
// POST /api/helpdesk/sla-policies (Create a new SLA policy tier — HR/Admin only)
exports.helpdeskRouter.post("/sla-policies", auth_1.requireAuth, async (req, res) => {
    try {
        if (!isHelpdeskAdmin(req)) {
            return res.status(403).json({ error: "Forbidden: Helpdesk or HR Admin privileges required to create SLA policies." });
        }
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body || {};
        if (!body.priority && !body.key) {
            return res.status(400).json({ error: "SLA policy priority or key is required." });
        }
        const existingTiers = await loadTenantSlaPolicies(tenantId);
        const createdTier = sanitizeSlaTier({
            ...body,
            id: body.id || `sla-${Date.now().toString(36)}`,
        }, existingTiers.length);
        const updatedTiers = [...existingTiers, createdTier];
        const actorId = req.user?.userId || req.user?.id || null;
        await saveTenantSlaPolicies(tenantId, updatedTiers, actorId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            actorEmail: req.user?.email,
            action: "helpdesk.sla_policy.created",
            entityType: "Setting",
            entityId: createdTier.id,
            newState: createdTier,
        }).catch(() => { });
        return res.status(201).json({
            success: true,
            policy: createdTier,
            policies: updatedTiers,
            tiers: updatedTiers,
            message: "SLA policy created.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create SLA policy." });
    }
});
// PUT /api/helpdesk/sla-policies (Replace full tenant SLA matrix — HR/Admin only)
exports.helpdeskRouter.put("/sla-policies", auth_1.requireAuth, async (req, res) => {
    try {
        if (!isHelpdeskAdmin(req)) {
            return res.status(403).json({ error: "Forbidden: Helpdesk or HR Admin privileges required to update SLA policies." });
        }
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const incoming = Array.isArray(req.body?.tiers)
            ? req.body.tiers
            : Array.isArray(req.body?.policies)
                ? req.body.policies
                : null;
        if (!incoming || incoming.length === 0) {
            return res.status(400).json({ error: "At least one SLA policy tier is required." });
        }
        const sanitizedTiers = incoming.map((t, idx) => sanitizeSlaTier(t, idx));
        const actorId = req.user?.userId || req.user?.id || null;
        await saveTenantSlaPolicies(tenantId, sanitizedTiers, actorId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            actorEmail: req.user?.email,
            action: "helpdesk.sla_policies.updated",
            entityType: "Setting",
            entityId: "helpdesk_sla_policies",
            newState: { tiers: sanitizedTiers },
        }).catch(() => { });
        return res.json({ success: true, policies: sanitizedTiers, tiers: sanitizedTiers, message: "SLA policies saved." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save SLA policies." });
    }
});
// PUT /api/helpdesk/sla-policies/:id (Update single SLA policy tier — HR/Admin only)
exports.helpdeskRouter.put("/sla-policies/:id", auth_1.requireAuth, async (req, res) => {
    try {
        if (!isHelpdeskAdmin(req)) {
            return res.status(403).json({ error: "Forbidden: Helpdesk or HR Admin privileges required to update SLA policies." });
        }
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const targetId = String(req.params.id);
        const existingTiers = await loadTenantSlaPolicies(tenantId);
        const idx = existingTiers.findIndex((t) => t.id === targetId || t.key === targetId);
        if (idx === -1) {
            return res.status(404).json({ error: "SLA policy not found." });
        }
        const updatedTier = sanitizeSlaTier({ ...existingTiers[idx], ...(req.body || {}), id: existingTiers[idx].id }, idx);
        const nextTiers = existingTiers.map((t, i) => (i === idx ? updatedTier : t));
        const actorId = req.user?.userId || req.user?.id || null;
        await saveTenantSlaPolicies(tenantId, nextTiers, actorId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            actorEmail: req.user?.email,
            action: "helpdesk.sla_policy.updated",
            entityType: "Setting",
            entityId: updatedTier.id,
            oldState: existingTiers[idx],
            newState: updatedTier,
        }).catch(() => { });
        return res.json({
            success: true,
            policy: updatedTier,
            policies: nextTiers,
            tiers: nextTiers,
            message: "SLA policy updated.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update SLA policy." });
    }
});
// DELETE /api/helpdesk/sla-policies/:id (Remove single SLA policy tier — HR/Admin only)
exports.helpdeskRouter.delete("/sla-policies/:id", auth_1.requireAuth, async (req, res) => {
    try {
        if (!isHelpdeskAdmin(req)) {
            return res.status(403).json({ error: "Forbidden: Helpdesk or HR Admin privileges required to delete SLA policies." });
        }
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const targetId = String(req.params.id);
        const existingTiers = await loadTenantSlaPolicies(tenantId);
        const target = existingTiers.find((t) => t.id === targetId || t.key === targetId);
        if (!target) {
            return res.status(404).json({ error: "SLA policy not found." });
        }
        const nextTiers = existingTiers.filter((t) => t.id !== target.id);
        const actorId = req.user?.userId || req.user?.id || null;
        await saveTenantSlaPolicies(tenantId, nextTiers, actorId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            actorEmail: req.user?.email,
            action: "helpdesk.sla_policy.deleted",
            entityType: "Setting",
            entityId: target.id,
            oldState: target,
        }).catch(() => { });
        return res.json({
            success: true,
            deletedId: target.id,
            policies: nextTiers,
            tiers: nextTiers,
            message: "SLA policy deleted.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete SLA policy." });
    }
});
// ==========================================
// HELPDESK TICKET SUPPORT VIDEO CALLS
// ==========================================
exports.helpdeskRouter.get("/tickets/:id/meetings", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const ticketId = String(req.params.id);
        const ticket = await prisma_1.prisma.helpdeskTicket.findFirst({ where: { id: ticketId, tenantId }, select: { id: true } });
        if (!ticket)
            return res.status(404).json({ error: "Helpdesk ticket not found." });
        const actor = conferencing_rbac_service_1.ConferencingRbacService.extractActor(req);
        const meetings = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.listMeetings(actor, {
            sourceModule: "helpdesk",
            ticketId,
        });
        return res.json({ success: true, data: meetings });
    }
    catch (err) {
        if (err instanceof types_1.VideoConferenceError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code, providerId: err.providerId });
        }
        return res.status(500).json({ error: err.message || "Failed to list support meetings." });
    }
});
exports.helpdeskRouter.post("/tickets/:id/meetings", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const ticketId = String(req.params.id);
        const ticket = await prisma_1.prisma.helpdeskTicket.findFirst({
            where: { id: ticketId, tenantId },
            include: { employee: { select: { id: true, userId: true, email: true, firstName: true, lastName: true } } },
        });
        if (!ticket)
            return res.status(404).json({ error: "Helpdesk ticket not found." });
        const actor = conferencing_rbac_service_1.ConferencingRbacService.extractActor(req);
        const created = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.scheduleMeeting(actor, {
            title: String(req.body?.title || `Support Call [${ticket.ticketCode}]: ${ticket.subject}`),
            description: `Support call for ticket ${ticket.ticketCode}`,
            mode: req.body?.mode || (req.body?.providerId ? "online" : "in_person"),
            providerId: req.body?.providerId,
            startIso: req.body?.startIso,
            durationMinutes: Number(req.body?.durationMinutes) || 30,
            timezone: req.body?.timezone || "UTC",
            sourceModule: "helpdesk",
            sourceRecordId: ticket.id,
            sourceSubType: "support_troubleshooting",
            ticketId: ticket.id,
            hostEmail: req.body?.hostEmail,
            internalEmployeeIds: ticket.employeeId ? [ticket.employeeId] : [],
            internalUserIds: ticket.employee?.userId ? [ticket.employee.userId] : [],
            externalAttendees: req.body?.externalAttendees || [],
            options: req.body?.options,
            idempotencyKey: req.body?.idempotencyKey,
            additionalModulePermissions: ["helpdesk.manage", "support.manage", "hrm.helpdesk"],
        });
        return res.status(201).json({ success: true, data: created });
    }
    catch (err) {
        if (err instanceof types_1.VideoConferenceError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code, providerId: err.providerId });
        }
        return res.status(500).json({ error: err.message || "Failed to schedule support call." });
    }
});
// POST /api/helpdesk/tickets/:id/email-update - Email requester/stakeholder via Hybrid Mail
exports.helpdeskRouter.post("/tickets/:id/email-update", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const ticketId = String(req.params.id);
        if (!isHelpdeskAdmin(req)) {
            return res.status(403).json({ error: "Forbidden: Helpdesk admin permission required to email ticket updates." });
        }
        const ticket = await prisma_1.prisma.helpdeskTicket.findFirst({
            where: { id: ticketId, tenantId },
            include: { employee: { select: { email: true, firstName: true, lastName: true } } },
        });
        if (!ticket)
            return res.status(404).json({ error: "Helpdesk ticket not found." });
        const { email, to, cc, subject, message, text, requestedSenderId, senderId } = req.body || {};
        const recipient = String(to || email || ticket.employee?.email || "").trim();
        if (!recipient || !recipient.includes("@")) {
            return res.status(400).json({ error: "A valid recipient email address is required.", code: "RECIPIENT_REQUIRED" });
        }
        const bodyText = String(message || text || "").trim() ||
            `Update on Ticket [${ticket.ticketCode}]: ${ticket.subject}\nStatus: ${ticket.status}`;
        const escaped = bodyText.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] || c)).replace(/\n/g, "<br/>");
        const mailResult = await (0, mail_delivery_service_1.sendMail)({
            tenantId,
            userId: req.user?.userId || req.user?.id || null,
            actorEmail: req.user?.email || null,
            roles: req.user?.roles || [],
            isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
            sourceModule: "helpdesk",
            sourceResourceId: ticket.id,
            to: recipient,
            cc: cc || undefined,
            subject: String(subject || `[${ticket.ticketCode}] ${ticket.subject}`).trim(),
            html: `<div style="font-family:Inter,Arial,sans-serif;color:#0f172a;line-height:1.6;"><p>${escaped}</p></div>`,
            text: bodyText,
            requestedSenderId: (requestedSenderId || senderId || null),
            classification: "business",
        });
        return res.json({
            success: true,
            sender: mailResult.sender,
            deliveryId: mailResult.deliveryId,
            fallbackApplied: mailResult.fallbackApplied,
            warning: mailResult.warning || null,
        });
    }
    catch (err) {
        if (err instanceof mail_hybrid_types_1.MailDeliveryError) {
            return res.status(err.status).json({ success: false, error: err.message, code: err.code });
        }
        return res.status(502).json({ success: false, error: err?.message || "Failed to send ticket email update." });
    }
});
