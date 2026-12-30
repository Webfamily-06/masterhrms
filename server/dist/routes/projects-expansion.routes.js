"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.projectsExpansionRouter = exports.projectsPublicRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const entity_chat_bridge_service_1 = require("../services/ecosystem/entity-chat-bridge.service");
const calendar_sync_service_1 = require("../services/ecosystem/calendar-sync.service");
const ecosystem_dispatch_service_1 = require("../services/ecosystem/ecosystem-dispatch.service");
const project_automation_service_1 = require("../services/ecosystem/project-automation.service");
const audit_service_1 = require("../services/audit.service");
const socket_1 = require("../socket");
const projects_workspace_routes_1 = require("./projects-workspace.routes");
const pagination_1 = require("../lib/pagination");
const db = prisma_1.prisma;
exports.projectsPublicRouter = (0, express_1.Router)();
exports.projectsExpansionRouter = (0, express_1.Router)();
function isPortfolioOrWorkloadManager(req) {
    if ((0, projects_workspace_routes_1.isAdminUser)(req))
        return true;
    const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
    const wsRole = String(req.user?.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
    const managerRoleTokens = [
        "manager",
        "projectmanager",
        "operationsmanager",
        "teamlead",
        "departmenthead",
        "reportingmanager",
        "financemanager",
        "salesmanager",
        "hr",
    ];
    return (roles.some((r) => managerRoleTokens.includes(r)) ||
        wsRole.includes("manager") ||
        wsRole.includes("admin") ||
        wsRole.includes("lead") ||
        wsRole.includes("head") ||
        wsRole === "hr");
}
async function assertProjectAccess(req, res, projectId, requireEdit = true) {
    const { project, accessLevel } = await (0, projects_workspace_routes_1.resolveProjectAccess)(req, projectId);
    if (!project) {
        res.status(404).json({ error: "Project not found in this workspace." });
        return null;
    }
    if (accessLevel === "no_access" || accessLevel === "none") {
        res.status(403).json({
            error: "Forbidden: You do not have access to this project.",
            code: "PROJECT_NO_ACCESS",
        });
        return null;
    }
    if (requireEdit && accessLevel === "can_view") {
        res.status(403).json({
            error: "Forbidden: Your project access is read-only (Can View).",
            code: "PROJECT_READ_ONLY",
        });
        return null;
    }
    return { project, accessLevel };
}
const STARTER_BLUEPRINTS = [
    {
        id: "builtin-software-sprint",
        name: "Agile Product Release",
        description: "Pre-configured software delivery workflow with Triage, In Progress, QA Review, and Done columns plus 3 release milestones.",
        color: "#0d6efd",
        taskStates: [
            { key: "todo", label: "Backlog / To Do", color: "#64748b", hidden: false, order: 0 },
            { key: "in_progress", label: "In Progress", color: "#0d6efd", hidden: false, order: 1 },
            { key: "in_review", label: "QA & Code Review", color: "#f59e0b", hidden: false, order: 2 },
            { key: "done", label: "Done", color: "#16a34a", hidden: false, order: 3 },
        ],
        milestones: [
            { title: "Architecture & Spec Sign-off", offsetDays: 5, cost: 0 },
            { title: "Beta QA Release", offsetDays: 14, cost: 0 },
            { title: "Production Deployment", offsetDays: 21, cost: 0 },
        ],
        tasks: [
            { title: "Define technical requirements & acceptance criteria", priority: "high", storyPoints: 3, offsetDays: 3 },
            { title: "Build core backend endpoints & schema", priority: "high", storyPoints: 5, offsetDays: 8 },
            { title: "Frontend UI & end-to-end verification", priority: "medium", storyPoints: 5, offsetDays: 14 },
        ],
        isBuiltin: true,
    },
    {
        id: "builtin-client-onboarding",
        name: "Client Implementation & Delivery",
        description: "Structured client delivery blueprint with kickoff, milestone sign-offs, and invoice billing checkpoints.",
        color: "#16a34a",
        taskStates: [
            { key: "todo", label: "Queued", color: "#64748b", hidden: false, order: 0 },
            { key: "in_progress", label: "Active Delivery", color: "#0d6efd", hidden: false, order: 1 },
            { key: "client_review", label: "Client UAT", color: "#8b5cf6", hidden: false, order: 2 },
            { key: "done", label: "Signed Off", color: "#16a34a", hidden: false, order: 3 },
        ],
        milestones: [
            { title: "Discovery & Kickoff Deposit", offsetDays: 3, cost: 2500 },
            { title: "UAT Staging Delivery", offsetDays: 15, cost: 5000 },
            { title: "Go-Live Handover", offsetDays: 25, cost: 2500 },
        ],
        tasks: [
            { title: "Host client kickoff & share Client View portal link", priority: "high", storyPoints: 2, offsetDays: 2 },
            { title: "Configure workspace data & integration credentials", priority: "medium", storyPoints: 5, offsetDays: 10 },
            { title: "Collect milestone UAT approval via Client Portal", priority: "high", storyPoints: 3, offsetDays: 18 },
        ],
        isBuiltin: true,
    },
    {
        id: "builtin-hr-rollout",
        name: "Enterprise HR & Payroll Rollout",
        description: "Cross-functional HRMS rollout template aligning policies, leave calendars, and employee onboarding checklists.",
        color: "#0284c7",
        taskStates: [
            { key: "todo", label: "Planned", color: "#64748b", hidden: false, order: 0 },
            { key: "in_progress", label: "Configuring", color: "#0284c7", hidden: false, order: 1 },
            { key: "done", label: "Live", color: "#16a34a", hidden: false, order: 2 },
        ],
        milestones: [
            { title: "Org Structure & Shift Rules Complete", offsetDays: 7, cost: 0 },
            { title: "Parallel Payroll Dry Run", offsetDays: 18, cost: 0 },
        ],
        tasks: [
            { title: "Import department hierarchy & holiday calendar", priority: "high", storyPoints: 3, offsetDays: 4 },
            { title: "Verify leave approval & attendance sync policies", priority: "medium", storyPoints: 5, offsetDays: 12 },
        ],
        isBuiltin: true,
    },
];
// ============================================================================
// 1. UNAUTHENTICATED PUBLIC CLIENT SHARE, INTAKE FORMS & MILESTONE SIGN-OFF
// ============================================================================
// Unauthenticated Read-Only Client Share View (strictly non-sensitive project/milestone/task summary)
exports.projectsPublicRouter.get("/public/:token", async (req, res) => {
    try {
        const token = String(req.params.token || "").trim();
        if (!token)
            return res.status(400).json({ error: "Share token is required." });
        const project = await db.project.findFirst({
            where: { shareToken: token, isDeleted: false },
            include: {
                milestones: {
                    orderBy: { dueDate: "asc" },
                    select: {
                        id: true,
                        title: true,
                        description: true,
                        status: true,
                        dueDate: true,
                        completedAt: true,
                        clientApprovalStatus: true,
                        clientApprovalComment: true,
                        clientApprovedAt: true,
                    },
                },
                tasks: {
                    orderBy: { createdAt: "desc" },
                    select: { id: true, taskKey: true, title: true, status: true, priority: true, progress: true, dueDate: true },
                },
            },
        });
        if (!project)
            return res.status(404).json({ error: "Shared project not found or link revoked." });
        const tasks = Array.isArray(project.tasks) ? project.tasks : [];
        const doneCount = tasks.filter((t) => String(t.status || "").toLowerCase() === "done").length;
        const progress = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : Number(project.progress || 0);
        return res.json({
            project: {
                id: project.id,
                name: project.name,
                description: project.description || "",
                status: project.status,
                priority: project.priority,
                color: project.color || "#0d6efd",
                clientName: project.clientName || "",
                progress,
                startDate: project.startDate ? project.startDate.toISOString().slice(0, 10) : null,
                dueDate: project.dueDate ? project.dueDate.toISOString().slice(0, 10) : null,
                updatedAt: project.updatedAt?.toISOString?.() || new Date().toISOString(),
            },
            milestones: project.milestones || [],
            tasks,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load shared project view." });
    }
});
exports.projectsPublicRouter.get("/public/forms/:formToken", async (req, res) => {
    try {
        const publicToken = String(req.params.formToken || "").trim();
        if (!publicToken)
            return res.status(400).json({ error: "Form token is required." });
        const form = await db.projectIntakeForm.findFirst({
            where: { publicToken, isActive: true, isPublic: true },
            include: {
                project: { select: { id: true, name: true, color: true, clientName: true, isDeleted: true } },
            },
        });
        if (!form || form.project?.isDeleted) {
            return res.status(404).json({ error: "Intake form not found or inactive." });
        }
        return res.json({
            id: form.id,
            title: form.title,
            description: form.description || "",
            project: form.project,
            fields: Array.isArray(form.fieldsJson) ? form.fieldsJson : [],
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load intake form." });
    }
});
exports.projectsPublicRouter.post("/public/forms/:formToken/submit", async (req, res) => {
    try {
        const publicToken = String(req.params.formToken || "").trim();
        const b = req.body || {};
        const form = await db.projectIntakeForm.findFirst({
            where: { publicToken, isActive: true, isPublic: true },
            include: {
                project: { select: { id: true, name: true, tenantId: true, isDeleted: true } },
            },
        });
        if (!form || form.project?.isDeleted) {
            return res.status(404).json({ error: "Intake form not found or closed." });
        }
        const title = String(b.title || b.subject || "").trim();
        if (!title)
            return res.status(400).json({ error: "Request title is required." });
        const tenantId = form.tenantId;
        const projectId = form.projectId;
        const submitterName = String(b.requesterName || b.name || "External Requester").trim();
        const submitterEmail = String(b.requesterEmail || b.email || "").trim();
        const count = await db.projectTask.count({ where: { tenantId, projectId } });
        const dueDate = b.dueDate ? new Date(b.dueDate) : null;
        const created = await db.projectTask.create({
            data: {
                tenantId,
                projectId,
                taskKey: `IN-${100 + count}`,
                title,
                description: String(b.description || "").trim() || null,
                status: form.defaultStatus || "todo",
                priority: String(b.priority || form.defaultPriority || "medium").toLowerCase(),
                dueDate: dueDate && !isNaN(dueDate.getTime()) ? dueDate : null,
                createdBy: submitterName,
                customFields: {
                    intakeFormId: form.id,
                    intakeFormTitle: form.title,
                    requesterName: submitterName,
                    requesterEmail: submitterEmail,
                    answers: b.answers || {},
                },
                activities: [
                    {
                        id: `act-${Date.now()}`,
                        actor: submitterName,
                        action: `submitted via Intake Form "${form.title}"`,
                        createdAt: new Date().toISOString(),
                    },
                ],
            },
        });
        await db.projectIntakeForm.update({
            where: { id: form.id },
            data: { submissionCount: { increment: 1 } },
        });
        if (created.dueDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                sourceModule: "project_task",
                sourceId: created.id,
                sourceUrl: `/projects?project=${projectId}&tab=tasks`,
                title: `Intake Due: ${created.title}`,
                description: `Submitted by ${submitterName}`,
                startDate: created.dueDate,
                dueDate: created.dueDate,
                category: "projects",
            }).catch(() => { });
        }
        await entity_chat_bridge_service_1.EntityChatBridgeService.postEntityChatMessage({
            tenantId,
            category: "project",
            sourceEntityId: projectId,
            senderName: "Intake Portal",
            content: `New Intake Submission (${created.taskKey}): "${created.title}" from ${submitterName}${submitterEmail ? ` (${submitterEmail})` : ""}.`,
            isSystemEvent: true,
        }).catch(() => { });
        await project_automation_service_1.ProjectAutomationService.evaluateAndRun({
            tenantId,
            projectId,
            triggerEvent: "intake.submitted",
            task: created,
            actorName: submitterName,
        }).catch(() => { });
        return res.status(201).json({
            success: true,
            taskKey: created.taskKey,
            message: "Request submitted cleanly into the project queue.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to submit intake form." });
    }
});
exports.projectsPublicRouter.post("/public/:token/milestones/:mid/client-decision", async (req, res) => {
    try {
        const token = String(req.params.token || "").trim();
        const mid = String(req.params.mid || "").trim();
        const decision = String(req.body?.decision || "").trim().toLowerCase();
        const comment = String(req.body?.comment || "").trim();
        const clientActor = String(req.body?.clientName || "Client Stakeholder").trim();
        if (!["approved", "changes_requested"].includes(decision)) {
            return res.status(400).json({ error: "Decision must be approved or changes_requested." });
        }
        const project = await db.project.findFirst({
            where: { shareToken: token, isDeleted: false },
            include: { members: { select: { userId: true } } },
        });
        if (!project)
            return res.status(404).json({ error: "Shared project not found." });
        const milestone = await db.projectMilestone.findFirst({
            where: { id: mid, projectId: project.id, tenantId: project.tenantId },
        });
        if (!milestone)
            return res.status(404).json({ error: "Milestone not found." });
        const updated = await db.projectMilestone.update({
            where: { id: milestone.id },
            data: {
                clientApprovalStatus: decision,
                clientApprovalComment: comment || null,
                clientApprovedAt: new Date(),
                ...(decision === "approved" && milestone.status !== "completed"
                    ? { status: "completed", completedAt: new Date() }
                    : {}),
            },
        });
        const statusText = decision === "approved" ? "APPROVED deliverable" : "REQUESTED CHANGES on";
        await entity_chat_bridge_service_1.EntityChatBridgeService.postEntityChatMessage({
            tenantId: project.tenantId,
            category: "project",
            sourceEntityId: project.id,
            senderName: `${clientActor} (Client Portal)`,
            content: `Client ${statusText} milestone "${milestone.title}"${comment ? `: "${comment}"` : "."}`,
            isSystemEvent: true,
        }).catch(() => { });
        const memberUserIds = (project.members || []).map((m) => String(m.userId || "")).filter(Boolean);
        if (memberUserIds.length > 0) {
            await ecosystem_dispatch_service_1.EcosystemDispatchService.dispatch({
                tenantId: project.tenantId,
                userIds: memberUserIds,
                eventKey: "project.milestone_completed",
                title: `Client ${decision === "approved" ? "Approved" : "Reviewed"} Milestone`,
                message: `${clientActor} ${statusText} "${milestone.title}" in ${project.name}.`,
                module: "PROJECTS",
                actionUrl: `/projects?project=${project.id}&tab=overview`,
                entityTitle: milestone.title,
                actorName: clientActor,
                emailTemplateId: "project-milestone-completed",
            }).catch(() => { });
        }
        return res.json({ success: true, milestone: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to submit client decision." });
    }
});
// Mount unauthenticated public routes first (also exported as projectsPublicRouter for root mounting)
exports.projectsExpansionRouter.use(exports.projectsPublicRouter);
// ============================================================================
// AUTHENTICATED PLATFORM EXPANSION ROUTES
// ============================================================================
exports.projectsExpansionRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("projects"));
// 2. PORTFOLIO EXECUTIVE HEALTH & BUDGET BURN SUMMARY
exports.projectsExpansionRouter.get("/portfolio/summary", (0, auth_1.requirePermission)("project.dashboard.view"), async (req, res) => {
    try {
        if (!isPortfolioOrWorkloadManager(req)) {
            return res.status(403).json({
                error: "Forbidden: Manager, HR, or Admin role is required to view company-wide portfolio summaries.",
                code: "PROJECT_MANAGER_ROLE_REQUIRED",
            });
        }
        const tenantId = req.user.tenantId;
        const now = new Date();
        const [projects, timesheets, expenses] = await Promise.all([
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /portfolio/summary (project) totals
            db.project.findMany({
                where: { tenantId, isDeleted: false, isTemplate: false },
                include: {
                    tasks: { select: { id: true, status: true, dueDate: true, estimatedHours: true, storyPoints: true } },
                    milestones: { select: { id: true, title: true, status: true, cost: true, dueDate: true, clientApprovalStatus: true, saleId: true, invoicedAt: true } },
                    members: { select: { id: true, name: true, avatarUrl: true } },
                    risks: { select: { id: true, type: true, severity: true, status: true } },
                },
                orderBy: { updatedAt: "desc" },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /portfolio/summary (timesheet) totals
            db.timesheet.findMany({
                where: { tenantId, projectId: { not: null }, status: { in: ["approved", "locked"] } },
                select: { projectId: true, hours: true, billingRate: true, status: true },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /portfolio/summary (expenseClaim) totals
            db.expenseClaim.findMany({
                where: { tenantId, projectId: { not: null }, status: { in: ["approved", "reimbursed", "paid"] } },
                select: { projectId: true, amount: true },
            }).catch(() => []),
        ]);
        const linkedSaleIds = Array.from(new Set(projects.flatMap((p) => (p.milestones || []).map((m) => m.saleId).filter(Boolean).map(String))));
        const salesList = linkedSaleIds.length > 0
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /portfolio/summary (sale) totals
            ? await db.sale.findMany({
                where: { id: { in: linkedSaleIds }, tenantId },
                select: { id: true, total: true, subtotal: true, paidAmount: true },
            }).catch(() => [])
            : [];
        const saleById = new Map(salesList.map((s) => [s.id, s]));
        const hoursByProject = new Map();
        const weightedRateByProject = new Map();
        for (const ts of timesheets) {
            if (!ts.projectId)
                continue;
            const hrs = Number(ts.hours || 0);
            hoursByProject.set(ts.projectId, (hoursByProject.get(ts.projectId) || 0) + hrs);
            if (ts.billingRate !== null && ts.billingRate !== undefined && Number(ts.billingRate) > 0) {
                weightedRateByProject.set(ts.projectId, (weightedRateByProject.get(ts.projectId) || 0) + hrs * Number(ts.billingRate));
            }
        }
        const expensesByProject = new Map();
        for (const exp of expenses) {
            if (!exp.projectId)
                continue;
            expensesByProject.set(exp.projectId, (expensesByProject.get(exp.projectId) || 0) + Number(exp.amount || 0));
        }
        let totalBudget = 0;
        let totalLaborCost = 0;
        let totalExpenseCost = 0;
        let totalBilledRevenue = 0;
        let onTrack = 0;
        let atRisk = 0;
        let offTrack = 0;
        const isTaskDone = (st) => {
            const s = String(st || "").toLowerCase();
            return s === "done" || s === "completed";
        };
        const items = projects.map((p) => {
            const tasks = p.tasks || [];
            const milestones = p.milestones || [];
            const risks = p.risks || [];
            const totalTasks = tasks.length;
            const doneTasks = tasks.filter((t) => isTaskDone(t.status)).length;
            const overdueTasks = tasks.filter((t) => !isTaskDone(t.status) && t.dueDate && new Date(t.dueDate) < now).length;
            const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : Number(p.progress || 0);
            const estimatedHours = tasks.reduce((sum, t) => sum + Number(t.estimatedHours || 0), 0);
            const loggedHours = Number((hoursByProject.get(p.id) || 0).toFixed(2));
            const budget = Number(p.budget || 0);
            const projectHourlyRate = Number(p.hourlyRate || 0);
            const effectiveRate = projectHourlyRate > 0 ? projectHourlyRate : 1500;
            const explicitRateCost = weightedRateByProject.get(p.id);
            const laborCost = Number((explicitRateCost !== undefined && explicitRateCost > 0 ? explicitRateCost : loggedHours * effectiveRate).toFixed(2));
            const expenseCost = Number((expensesByProject.get(p.id) || 0).toFixed(2));
            const totalBurnCost = Number((laborCost + expenseCost).toFixed(2));
            const milestoneTotalValue = milestones.reduce((s, m) => s + Number(m.cost || 0), 0);
            const billedRevenue = milestones
                .filter((m) => m.saleId || m.invoicedAt || m.status === "completed")
                .reduce((s, m) => {
                const linkedSale = m.saleId ? saleById.get(m.saleId) : null;
                return s + (linkedSale ? Number(linkedSale.total || m.cost || 0) : Number(m.cost || 0));
            }, 0);
            const openHighRisks = risks.filter((r) => r.status !== "closed" && r.status !== "resolved" && ["high", "critical"].includes(String(r.severity || "").toLowerCase())).length;
            const healthStatus = p.healthStatus || (overdueTasks > 3 || openHighRisks > 0 ? "at_risk" : "on_track");
            if (healthStatus === "off_track")
                offTrack++;
            else if (healthStatus === "at_risk")
                atRisk++;
            else
                onTrack++;
            totalBudget += budget;
            totalLaborCost += totalBurnCost;
            totalExpenseCost += expenseCost;
            totalBilledRevenue += billedRevenue;
            return {
                id: p.id,
                name: p.name,
                clientName: p.clientName || "",
                currency: p.currency || "INR",
                status: p.status,
                priority: p.priority,
                color: p.color || "#0d6efd",
                isArchived: Boolean(p.isArchived),
                healthStatus,
                healthSummary: p.healthSummary || "",
                startDate: p.startDate ? p.startDate.toISOString().slice(0, 10) : null,
                dueDate: p.dueDate ? p.dueDate.toISOString().slice(0, 10) : null,
                progress,
                totalTasks,
                doneTasks,
                overdueTasks,
                estimatedHours,
                loggedHours,
                budget,
                hourlyRate: effectiveRate,
                laborCost,
                expenseCost,
                totalBurnCost,
                budgetUtilizationPct: budget > 0 ? Math.round((totalBurnCost / budget) * 100) : 0,
                milestoneTotalValue,
                billedRevenue: Number(billedRevenue.toFixed(2)),
                openRisksCount: risks.filter((r) => r.status !== "closed" && r.status !== "resolved").length,
                memberCount: (p.members || []).length,
            };
        });
        return res.json({
            currency: "INR",
            kpis: {
                activeProjects: items.filter((i) => !i.isArchived).length,
                onTrack,
                atRisk,
                offTrack,
                totalBudget: Number(totalBudget.toFixed(2)),
                totalLaborCost: Number(totalLaborCost.toFixed(2)),
                totalExpenseCost: Number(totalExpenseCost.toFixed(2)),
                totalBilledRevenue: Number(totalBilledRevenue.toFixed(2)),
            },
            projects: items,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load portfolio summary" });
    }
});
exports.projectsExpansionRouter.patch("/:id/health", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { id } = req.params;
        const b = req.body || {};
        const access = await assertProjectAccess(req, res, id, true);
        if (!access)
            return;
        const updated = await db.project.update({
            where: { id: access.project.id },
            data: {
                ...(b.healthStatus ? { healthStatus: String(b.healthStatus) } : {}),
                ...(b.healthSummary !== undefined ? { healthSummary: b.healthSummary } : {}),
                ...(b.budget !== undefined ? { budget: Number(b.budget || 0) } : {}),
                ...(b.hourlyRate !== undefined ? { hourlyRate: Number(b.hourlyRate || 0) } : {}),
                ...(b.clientName !== undefined ? { clientName: b.clientName || null } : {}),
                ...(b.status ? { status: String(b.status) } : {}),
                ...(b.priority ? { priority: String(b.priority) } : {}),
                ...(b.startDate !== undefined ? { startDate: b.startDate ? new Date(b.startDate) : null } : {}),
                ...(b.dueDate !== undefined ? { dueDate: b.dueDate ? new Date(b.dueDate) : null } : {}),
            },
            include: { members: { select: { userId: true } } },
        });
        if (b.dueDate !== undefined) {
            const participantUserIds = (updated.members || []).map((m) => String(m.userId || "")).filter(Boolean);
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "project_deadline",
                sourceId: updated.id,
                sourceUrl: `/projects?project=${updated.id}&tab=overview`,
                title: `Project Deadline: ${updated.name}`,
                description: updated.description || "Project target deadline",
                startDate: updated.dueDate,
                dueDate: updated.dueDate,
                category: "projects",
                participantUserIds,
            }).catch(() => { });
        }
        return res.json({ success: true, project: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update project health" });
    }
});
// 3. HR-AWARE TEAM WORKLOAD & CAPACITY HEATMAP MATRIX
exports.projectsExpansionRouter.get("/workload/matrix", (0, auth_1.requirePermission)("project.dashboard.view"), async (req, res) => {
    try {
        if (!isPortfolioOrWorkloadManager(req)) {
            return res.status(403).json({
                error: "Forbidden: Manager, HR, or Admin role is required to view the team workload matrix.",
                code: "PROJECT_MANAGER_ROLE_REQUIRED",
            });
        }
        const tenantId = req.user.tenantId;
        const projectIdFilter = req.query.projectId ? String(req.query.projectId).trim() : "";
        const baseStart = req.query.weekStart ? new Date(String(req.query.weekStart)) : new Date();
        const weekStart = new Date(baseStart);
        const day = weekStart.getDay();
        const diffToMon = day === 0 ? -6 : 1 - day;
        weekStart.setDate(weekStart.getDate() + diffToMon);
        weekStart.setHours(0, 0, 0, 0);
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 6);
        weekEnd.setHours(23, 59, 59, 999);
        const [employees, tasks, timesheets, leaves, holidays, activeProjects] = await Promise.all([
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (employee) totals
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                include: {
                    department: { select: { name: true } },
                    user: {
                        select: {
                            id: true,
                            email: true,
                            roles: true,
                            profile: { select: { avatarUrl: true, fullName: true } },
                        },
                    },
                },
                orderBy: { firstName: "asc" },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (projectTask) totals
            db.projectTask.findMany({
                where: {
                    tenantId,
                    status: { not: "done" },
                    ...(projectIdFilter ? { projectId: projectIdFilter } : {}),
                    project: { isDeleted: false, isArchived: false, isTemplate: false },
                },
                select: {
                    id: true,
                    title: true,
                    taskKey: true,
                    priority: true,
                    estimatedHours: true,
                    dueDate: true,
                    assignedTo: true,
                    assignees: true,
                    projectId: true,
                    project: { select: { name: true, color: true } },
                },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (timesheet) totals
            db.timesheet.findMany({
                where: {
                    tenantId,
                    date: { gte: weekStart, lte: weekEnd },
                    ...(projectIdFilter ? { projectId: projectIdFilter } : {}),
                },
                select: { employeeId: true, hours: true },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (leaveRequest) totals
            db.leaveRequest.findMany({
                where: {
                    tenantId,
                    status: "approved",
                    startDate: { lte: weekEnd },
                    endDate: { gte: weekStart },
                },
                select: { employeeId: true, startDate: true, endDate: true, days: true, leaveType: { select: { name: true } } },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (holiday) totals
            db.holiday.findMany({
                where: { tenantId, date: { gte: weekStart, lte: weekEnd } },
                select: { id: true, name: true, date: true },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (project) totals
            db.project.findMany({
                where: { tenantId, isDeleted: false, isArchived: false, isTemplate: false },
                select: { id: true, name: true, clientName: true },
                orderBy: { name: "asc" },
            }),
        ]);
        const holidayDaysCount = Math.min(5, holidays.length);
        const loggedHoursByEmp = new Map();
        for (const ts of timesheets) {
            loggedHoursByEmp.set(ts.employeeId, (loggedHoursByEmp.get(ts.employeeId) || 0) + Number(ts.hours || 0));
        }
        const leavesByEmp = new Map();
        for (const lv of leaves) {
            const s = new Date(Math.max(new Date(lv.startDate).getTime(), weekStart.getTime()));
            const e = new Date(Math.min(new Date(lv.endDate).getTime(), weekEnd.getTime()));
            let overlapDays = 0;
            const cur = new Date(s);
            cur.setHours(0, 0, 0, 0);
            while (cur <= e) {
                const dow = cur.getDay();
                if (dow !== 0 && dow !== 6)
                    overlapDays++;
                cur.setDate(cur.getDate() + 1);
            }
            const list = leavesByEmp.get(lv.employeeId) || [];
            list.push({
                label: lv.leaveType?.name || "Approved Leave",
                startDate: new Date(lv.startDate).toISOString().slice(0, 10),
                endDate: new Date(lv.endDate).toISOString().slice(0, 10),
                overlapDays: overlapDays || 1,
            });
            leavesByEmp.set(lv.employeeId, list);
        }
        const rows = employees
            .filter((emp) => {
            const roles = Array.isArray(emp.user?.roles) ? emp.user.roles : [];
            return !roles.some((r) => String(r).toLowerCase().includes("super"));
        })
            .map((emp) => {
            const uid = emp.userId || emp.user?.id || "";
            const emailLower = String(emp.email || emp.user?.email || "").toLowerCase();
            const empName = [emp.firstName, emp.lastName].filter(Boolean).join(" ").trim();
            const fullNameLower = String(emp.user?.profile?.fullName || empName || "").toLowerCase();
            const assignedTasks = tasks.filter((t) => {
                const list = Array.isArray(t.assignees) ? t.assignees : [];
                const inList = list.some((a) => (uid && String(a?.userId || "") === String(uid)) ||
                    (emailLower && String(a?.email || "").toLowerCase() === emailLower) ||
                    (fullNameLower && String(a?.name || "").trim().toLowerCase() === fullNameLower));
                const fallbackName = fullNameLower && String(t.assignedTo || "").trim().toLowerCase() === fullNameLower;
                return inList || fallbackName;
            });
            const estimatedHours = assignedTasks.reduce((sum, t) => sum + Number(t.estimatedHours || 0), 0);
            const loggedHours = Number((loggedHoursByEmp.get(emp.id) || 0).toFixed(2));
            const empLeaves = leavesByEmp.get(emp.id) || [];
            const leaveDays = Math.min(5, empLeaves.reduce((sum, l) => sum + l.overlapDays, 0));
            const baseCapacity = 40;
            const deductedHours = (leaveDays + holidayDaysCount) * 8;
            const availableCapacity = Math.max(0, baseCapacity - deductedHours);
            const committedHours = Number((estimatedHours > 0 ? estimatedHours : assignedTasks.length * 4).toFixed(1));
            const utilizationPct = availableCapacity > 0 ? Math.round((committedHours / availableCapacity) * 100) : (committedHours > 0 ? 150 : 0);
            const status = leaveDays >= 5
                ? "on_leave"
                : utilizationPct > 100
                    ? "overloaded"
                    : utilizationPct >= 65
                        ? "optimal"
                        : "available";
            return {
                employeeId: emp.id,
                userId: uid || null,
                name: emp.user?.profile?.fullName || empName || emailLower,
                email: emailLower,
                avatarUrl: emp.user?.profile?.avatarUrl || null,
                department: emp.department?.name || "General",
                position: emp.position || "Member",
                openTaskCount: assignedTasks.length,
                estimatedHours,
                committedHours,
                loggedHours,
                leaveDays,
                leaves: empLeaves,
                availableCapacity,
                utilizationPct,
                status,
                tasks: assignedTasks.slice(0, 6).map((t) => ({
                    id: t.id,
                    taskKey: t.taskKey,
                    title: t.title,
                    projectId: t.projectId,
                    projectName: t.project?.name || "Project",
                    estimatedHours: Number(t.estimatedHours || 0),
                    priority: t.priority,
                })),
            };
        });
        return res.json({
            weekStart: weekStart.toISOString().slice(0, 10),
            weekEnd: weekEnd.toISOString().slice(0, 10),
            holidays: holidays.map((h) => ({ id: h.id, name: h.name, date: new Date(h.date).toISOString().slice(0, 10) })),
            projects: activeProjects,
            departments: Array.from(new Set(rows.map((r) => r.department).filter(Boolean))).sort(),
            summary: {
                totalMembers: rows.length,
                overloadedCount: rows.filter((r) => r.status === "overloaded").length,
                onLeaveCount: rows.filter((r) => r.leaveDays > 0).length,
                availableCount: rows.filter((r) => r.status === "available").length,
            },
            members: rows,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to compute workload matrix" });
    }
});
// 4. LIVE STOPWATCH TIMER TRACKING -> AUTO TIMESHEET LOGGING
exports.projectsExpansionRouter.get("/timer/active", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = String(req.user?.userId || req.user?.id || "");
        const timer = await db.projectActiveTimer.findUnique({
            where: { tenantId_userId: { tenantId, userId } },
            include: { project: { select: { id: true, name: true } } },
        });
        if (!timer)
            return res.json({ timer: null });
        let task = null;
        if (timer.taskId) {
            task = await db.projectTask.findFirst({
                where: { id: timer.taskId, tenantId },
                select: { id: true, title: true, taskKey: true },
            });
        }
        return res.json({ timer: { ...timer, task } });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch active timer" });
    }
});
exports.projectsExpansionRouter.post("/timer/start", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = String(req.user?.userId || req.user?.id || "");
        const { projectId, taskId, notes } = req.body || {};
        if (!projectId)
            return res.status(400).json({ error: "projectId is required" });
        const access = await assertProjectAccess(req, res, String(projectId), false);
        if (!access)
            return;
        if (taskId) {
            const task = await db.projectTask.findFirst({
                where: { id: String(taskId), projectId: access.project.id, tenantId },
                select: { id: true },
            });
            if (!task)
                return res.status(404).json({ error: "Task not found in this project." });
        }
        const timer = await db.projectActiveTimer.upsert({
            where: { tenantId_userId: { tenantId, userId } },
            create: {
                tenantId,
                userId,
                projectId: String(projectId),
                taskId: taskId ? String(taskId) : null,
                notes: notes ? String(notes) : null,
                startedAt: new Date(),
            },
            update: {
                projectId: String(projectId),
                taskId: taskId ? String(taskId) : null,
                notes: notes ? String(notes) : null,
                startedAt: new Date(),
            },
        });
        return res.json({ success: true, timer });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to start timer" });
    }
});
exports.projectsExpansionRouter.post("/timer/stop", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = String(req.user?.userId || req.user?.id || "");
        const existing = await db.projectActiveTimer.findUnique({
            where: { tenantId_userId: { tenantId, userId } },
        });
        if (!existing)
            return res.status(404).json({ error: "No active running timer found." });
        const elapsedMs = Math.max(60000, Date.now() - new Date(existing.startedAt).getTime());
        const rawHours = elapsedMs / 3600000;
        const billedHours = Math.max(0.25, Math.min(24, Math.round(rawHours * 4) / 4));
        const employee = await db.employee.findFirst({ where: { tenantId, userId } });
        await db.projectActiveTimer.delete({ where: { id: existing.id } });
        let timesheet = null;
        if (employee) {
            timesheet = await db.timesheet.create({
                data: {
                    tenantId,
                    employeeId: employee.id,
                    projectId: existing.projectId,
                    taskId: existing.taskId || null,
                    date: new Date(),
                    hours: billedHours,
                    description: String(req.body?.notes || existing.notes || "Tracked via live project stopwatch"),
                    status: "pending",
                },
            });
            (0, socket_1.broadcastToTenant)(tenantId, "timesheet:submitted", {
                id: timesheet.id,
                hours: Number(timesheet.hours),
                date: timesheet.date,
            });
        }
        return res.json({
            success: true,
            hoursLogged: billedHours,
            timesheet,
            message: employee
                ? `Stopped timer and logged ${billedHours}h to Timesheets.`
                : `Stopped timer (${billedHours}h). Link an Employee profile to persist Timesheet logs.`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to stop timer" });
    }
});
// 5. PROJECT BLUEPRINT TEMPLATES
exports.projectsExpansionRouter.get("/templates", (0, auth_1.requirePermission)("project.projects.view"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const saved = await db.project.findMany({
            where: { tenantId, isTemplate: true, isDeleted: false },
            include: {
                tasks: { select: { id: true, title: true, priority: true, storyPoints: true } },
                milestones: { select: { id: true, title: true, cost: true } },
            },
            orderBy: { updatedAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const customTemplates = saved.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description || "",
            color: p.color || "#0d6efd",
            taskStates: Array.isArray(p.taskStates) ? p.taskStates : [],
            milestones: p.milestones || [],
            tasks: p.tasks || [],
            isBuiltin: false,
        }));
        return res.json({ templates: [...customTemplates, ...STARTER_BLUEPRINTS] });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list templates" });
    }
});
exports.projectsExpansionRouter.post("/:id/save-as-template", (0, auth_1.requirePermission)("project.projects.create"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { id } = req.params;
        const access = await assertProjectAccess(req, res, id, true);
        if (!access)
            return;
        const source = await db.project.findFirst({
            where: { id: access.project.id, tenantId },
            include: { tasks: true, milestones: true },
        });
        if (!source)
            return res.status(404).json({ error: "Source project not found" });
        const creatorId = req.user?.userId || req.user?.id || null;
        const tplName = String(req.body?.name || `${source.name} Blueprint`).trim();
        const tpl = await db.project.create({
            data: {
                tenantId,
                name: tplName,
                description: source.description || "",
                color: source.color || "#0d6efd",
                status: "active",
                isTemplate: true,
                ownerId: creatorId ? String(creatorId) : null,
                taskStates: source.taskStates || undefined,
                tagsCatalog: source.tagsCatalog || undefined,
                budget: source.budget || 0,
                hourlyRate: source.hourlyRate || 0,
            },
        });
        for (const m of source.milestones || []) {
            await db.projectMilestone.create({
                data: {
                    tenantId,
                    projectId: tpl.id,
                    title: m.title,
                    description: m.description,
                    cost: m.cost || 0,
                    status: "pending",
                },
            });
        }
        for (const t of source.tasks || []) {
            await db.projectTask.create({
                data: {
                    tenantId,
                    projectId: tpl.id,
                    taskKey: t.taskKey,
                    title: t.title,
                    description: t.description,
                    status: t.status === "done" ? "todo" : t.status,
                    priority: t.priority,
                    tags: t.tags || [],
                    subtasks: Array.isArray(t.subtasks) ? t.subtasks.map((s) => ({ ...s, done: false })) : [],
                    storyPoints: t.storyPoints || 0,
                    estimatedHours: t.estimatedHours || 0,
                },
            });
        }
        return res.status(201).json({ success: true, template: tpl });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save template" });
    }
});
exports.projectsExpansionRouter.post("/templates/:templateId/instantiate", (0, auth_1.requirePermission)("project.projects.create"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { templateId } = req.params;
        const b = req.body || {};
        const startDt = b.startDate ? new Date(b.startDate) : new Date();
        const dueDt = b.dueDate ? new Date(b.dueDate) : null;
        const creatorId = req.user?.userId || req.user?.id || null;
        const creatorEmail = String(req.user?.email || "owner@workspace.local").trim().toLowerCase();
        const creatorName = String(req.user?.profile?.fullName || req.user?.name || creatorEmail);
        const builtin = STARTER_BLUEPRINTS.find((bp) => bp.id === templateId);
        let sourceProject = null;
        if (!builtin) {
            sourceProject = await db.project.findFirst({
                where: { id: templateId, tenantId },
                include: { tasks: true, milestones: true },
            });
            if (!sourceProject)
                return res.status(404).json({ error: "Blueprint template not found" });
        }
        const name = String(b.name || (builtin ? builtin.name : sourceProject.name)).trim();
        const shareToken = crypto_1.default.randomBytes(12).toString("hex");
        const created = await db.project.create({
            data: {
                tenantId,
                name,
                description: b.description !== undefined ? b.description : builtin?.description || sourceProject?.description,
                color: b.color || builtin?.color || sourceProject?.color || "#0d6efd",
                section: b.section === "company_stuff" ? "company_stuff" : "all",
                priority: b.priority ? String(b.priority) : "medium",
                clientName: b.clientName || null,
                ownerId: creatorId ? String(creatorId) : null,
                budget: b.budget !== undefined ? Number(b.budget) : Number(sourceProject?.budget || 0),
                hourlyRate: b.hourlyRate !== undefined ? Number(b.hourlyRate) : Number(sourceProject?.hourlyRate || 0),
                startDate: startDt,
                dueDate: dueDt,
                taskStates: builtin?.taskStates || sourceProject?.taskStates || undefined,
                tagsCatalog: sourceProject?.tagsCatalog || undefined,
                shareToken,
                isTemplate: false,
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
        const createdMilestones = [];
        const msList = builtin ? builtin.milestones : sourceProject.milestones || [];
        for (const m of msList) {
            const mDue = m.offsetDays ? new Date(startDt.getTime() + m.offsetDays * 86400000) : dueDt;
            const createdMs = await db.projectMilestone.create({
                data: {
                    tenantId,
                    projectId: created.id,
                    title: m.title,
                    description: m.description || null,
                    cost: m.cost || 0,
                    dueDate: mDue,
                    status: "pending",
                },
            });
            createdMilestones.push(createdMs);
        }
        const createdTasks = [];
        const taskList = builtin ? builtin.tasks : sourceProject.tasks || [];
        let idx = 1;
        for (const t of taskList) {
            const tDue = t.offsetDays ? new Date(startDt.getTime() + t.offsetDays * 86400000) : dueDt;
            const createdTask = await db.projectTask.create({
                data: {
                    tenantId,
                    projectId: created.id,
                    taskKey: `A-${197 + idx++}`,
                    title: t.title,
                    description: t.description || null,
                    status: t.status || "todo",
                    priority: t.priority || "medium",
                    storyPoints: t.storyPoints || 0,
                    estimatedHours: t.estimatedHours || 0,
                    subtasks: t.subtasks || [],
                    tags: t.tags || [],
                    dueDate: tDue,
                },
            });
            createdTasks.push(createdTask);
        }
        const memberUserIds = Array.from(new Set([creatorId, b.leadUserId].map((u) => String(u || "").trim()).filter(Boolean)));
        if (b.leadUserId && b.leadEmail) {
            await db.projectMember
                .create({
                data: {
                    tenantId,
                    projectId: created.id,
                    userId: String(b.leadUserId),
                    email: String(b.leadEmail).toLowerCase(),
                    name: String(b.leadName || b.leadEmail),
                    accessLevel: "can_edit",
                    inviteStatus: "active",
                },
            })
                .catch(() => { });
        }
        await entity_chat_bridge_service_1.EntityChatBridgeService.ensureEntityChatGroup({
            tenantId,
            category: "project",
            sourceEntityId: created.id,
            name: created.name,
            description: created.description,
            ownerUserId: creatorId ? String(creatorId) : undefined,
            memberUserIds,
        }).catch(() => { });
        if (dueDt) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: created.tenantId,
                userId: creatorId ? String(creatorId) : null,
                sourceModule: "project_deadline",
                sourceId: created.id,
                sourceUrl: `/projects?project=${created.id}&tab=overview`,
                title: `Project Deadline: ${created.name}`,
                startDate: dueDt,
                dueDate: dueDt,
                category: "projects",
                participantUserIds: memberUserIds,
            }).catch((err) => console.warn("[ProjectsExpansion] Instantiate project deadline sync failed:", err?.message || err));
        }
        for (const ms of createdMilestones) {
            if (!ms?.dueDate)
                continue;
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: ms.tenantId,
                userId: creatorId ? String(creatorId) : null,
                sourceModule: "project_milestone",
                sourceId: ms.id,
                sourceUrl: `/projects?project=${created.id}&tab=overview`,
                title: `Milestone: ${ms.title}`,
                description: ms.description || undefined,
                startDate: ms.dueDate,
                dueDate: ms.dueDate,
                category: "projects",
                participantUserIds: memberUserIds,
            }).catch((err) => console.warn("[ProjectsExpansion] Instantiate milestone sync failed:", err?.message || err));
        }
        for (const tk of createdTasks) {
            if (!tk?.dueDate)
                continue;
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: tk.tenantId,
                userId: creatorId ? String(creatorId) : null,
                sourceModule: "project_task",
                sourceId: tk.id,
                sourceUrl: `/projects?project=${created.id}&tab=tasks`,
                title: `Task Due: ${tk.title}`,
                description: tk.description || undefined,
                startDate: tk.dueDate,
                dueDate: tk.dueDate,
                category: "projects",
                participantUserIds: memberUserIds,
            }).catch((err) => console.warn("[ProjectsExpansion] Instantiate task sync failed:", err?.message || err));
        }
        return res.status(201).json({ success: true, project: created });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to instantiate template" });
    }
});
// 6. AUTOMATION RULES ENGINE CRUD
exports.projectsExpansionRouter.get("/automations", (0, auth_1.requirePermission)("project.projects.view"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const projectId = req.query.projectId ? String(req.query.projectId) : undefined;
        const rules = await db.projectAutomationRule.findMany({
            where: { tenantId, ...(projectId ? { OR: [{ projectId }, { projectId: null }] } : {}) },
            include: { project: { select: { id: true, name: true } } },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ rules });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load automation rules" });
    }
});
exports.projectsExpansionRouter.post("/automations", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const b = req.body || {};
        const name = String(b.name || "").trim();
        if (!name || !b.triggerEvent || !b.actionType) {
            return res.status(400).json({ error: "name, triggerEvent, and actionType are required." });
        }
        const targetProjectId = b.projectId ? String(b.projectId).trim() : null;
        if (targetProjectId) {
            const access = await assertProjectAccess(req, res, targetProjectId, true);
            if (!access)
                return;
        }
        else if (!isPortfolioOrWorkloadManager(req)) {
            return res.status(403).json({
                error: "Forbidden: Manager, HR, or Admin role is required to create workspace-wide automation rules.",
                code: "PROJECT_MANAGER_ROLE_REQUIRED",
            });
        }
        const rule = await db.projectAutomationRule.create({
            data: {
                tenantId,
                projectId: targetProjectId,
                name,
                triggerEvent: String(b.triggerEvent),
                conditionJson: b.conditionJson || {},
                actionType: String(b.actionType),
                actionConfig: b.actionConfig || {},
                isActive: b.isActive !== false,
            },
        });
        return res.status(201).json({ rule });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create automation rule" });
    }
});
exports.projectsExpansionRouter.patch("/automations/:ruleId", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { ruleId } = req.params;
        const existing = await db.projectAutomationRule.findFirst({ where: { id: ruleId, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Automation rule not found" });
        if (existing.projectId) {
            const access = await assertProjectAccess(req, res, existing.projectId, true);
            if (!access)
                return;
        }
        else if (!isPortfolioOrWorkloadManager(req)) {
            return res.status(403).json({
                error: "Forbidden: Manager, HR, or Admin role is required to update workspace-wide automation rules.",
                code: "PROJECT_MANAGER_ROLE_REQUIRED",
            });
        }
        const b = req.body || {};
        const updated = await db.projectAutomationRule.update({
            where: { id: existing.id },
            data: {
                ...(b.name !== undefined ? { name: String(b.name) } : {}),
                ...(b.isActive !== undefined ? { isActive: Boolean(b.isActive) } : {}),
                ...(b.conditionJson !== undefined ? { conditionJson: b.conditionJson } : {}),
                ...(b.actionConfig !== undefined ? { actionConfig: b.actionConfig } : {}),
            },
        });
        return res.json({ rule: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update automation rule" });
    }
});
exports.projectsExpansionRouter.delete("/automations/:ruleId", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const existing = await db.projectAutomationRule.findFirst({
            where: { id: req.params.ruleId, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Automation rule not found" });
        if (existing.projectId) {
            const access = await assertProjectAccess(req, res, existing.projectId, true);
            if (!access)
                return;
        }
        else if (!isPortfolioOrWorkloadManager(req)) {
            return res.status(403).json({
                error: "Forbidden: Manager, HR, or Admin role is required to delete workspace-wide automation rules.",
                code: "PROJECT_MANAGER_ROLE_REQUIRED",
            });
        }
        await db.projectAutomationRule.deleteMany({ where: { id: existing.id, tenantId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete automation rule" });
    }
});
// 7. INTAKE FORMS BUILDER CRUD
exports.projectsExpansionRouter.get("/intake-forms", (0, auth_1.requirePermission)("project.projects.view"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const projectId = req.query.projectId ? String(req.query.projectId) : undefined;
        const forms = await db.projectIntakeForm.findMany({
            where: { tenantId, ...(projectId ? { projectId } : {}) },
            include: { project: { select: { id: true, name: true } } },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ forms });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch intake forms" });
    }
});
exports.projectsExpansionRouter.post("/intake-forms", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const b = req.body || {};
        if (!b.projectId || !String(b.title || "").trim()) {
            return res.status(400).json({ error: "projectId and title are required." });
        }
        const access = await assertProjectAccess(req, res, String(b.projectId), true);
        if (!access)
            return;
        const form = await db.projectIntakeForm.create({
            data: {
                tenantId,
                projectId: access.project.id,
                title: String(b.title).trim(),
                description: b.description || null,
                publicToken: crypto_1.default.randomBytes(10).toString("hex"),
                isPublic: b.isPublic !== false,
                isActive: true,
                defaultStatus: b.defaultStatus || "todo",
                defaultPriority: b.defaultPriority || "medium",
                fieldsJson: Array.isArray(b.fields) ? b.fields : [
                    { key: "environment", label: "Environment / Module", type: "text", required: false },
                    { key: "impact", label: "Business Impact", type: "select", options: ["Low", "Medium", "High"], required: false },
                ],
            },
            include: { project: { select: { id: true, name: true } } },
        });
        return res.status(201).json({ form });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create intake form" });
    }
});
exports.projectsExpansionRouter.delete("/intake-forms/:formId", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const existing = await db.projectIntakeForm.findFirst({
            where: { id: req.params.formId, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Intake form not found" });
        const access = await assertProjectAccess(req, res, existing.projectId, true);
        if (!access)
            return;
        await db.projectIntakeForm.deleteMany({ where: { id: existing.id, tenantId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete intake form" });
    }
});
// 8. SPRINTS & AGILE BACKLOG LIFECYCLE
exports.projectsExpansionRouter.get("/:id/sprints", (0, auth_1.requirePermission)("project.tasks.view"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { id: projectId } = req.params;
        const access = await assertProjectAccess(req, res, projectId, false);
        if (!access)
            return;
        const sprints = await db.projectSprint.findMany({
            where: { tenantId, projectId: access.project.id },
            include: {
                tasks: {
                    select: { id: true, status: true, storyPoints: true, updatedAt: true, closedAt: true },
                },
            },
            orderBy: [{ status: "asc" }, { createdAt: "desc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const enriched = sprints.map((sp) => {
            const tasks = sp.tasks || [];
            const totalPoints = tasks.reduce((s, t) => s + Number(t.storyPoints || 0), 0);
            const completedPoints = tasks
                .filter((t) => t.status === "done")
                .reduce((s, t) => s + Number(t.storyPoints || 0), 0);
            const doneCount = tasks.filter((t) => t.status === "done").length;
            return {
                ...sp,
                taskCount: tasks.length,
                doneCount,
                totalPoints,
                completedPoints,
                remainingPoints: Math.max(0, totalPoints - completedPoints),
            };
        });
        return res.json({ sprints: enriched });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list sprints" });
    }
});
exports.projectsExpansionRouter.post("/:id/sprints", (0, auth_1.requirePermission)("project.tasks.create"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { id: projectId } = req.params;
        const access = await assertProjectAccess(req, res, projectId, true);
        if (!access)
            return;
        const b = req.body || {};
        const name = String(b.name || "").trim();
        if (!name)
            return res.status(400).json({ error: "Sprint name is required" });
        const sprint = await db.projectSprint.create({
            data: {
                tenantId,
                projectId: access.project.id,
                name,
                goal: b.goal || null,
                status: b.status || "planning",
                startDate: b.startDate ? new Date(b.startDate) : null,
                endDate: b.endDate ? new Date(b.endDate) : null,
                velocityTarget: Number(b.velocityTarget || 0),
            },
        });
        if (sprint.endDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "project_sprint",
                sourceId: sprint.id,
                sourceUrl: `/projects?project=${access.project.id}&tab=tasks`,
                title: `Sprint Window: ${sprint.name}`,
                startDate: sprint.startDate || sprint.endDate,
                dueDate: sprint.endDate,
                category: "projects",
            }).catch(() => { });
        }
        return res.status(201).json({ sprint });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create sprint" });
    }
});
exports.projectsExpansionRouter.post("/:id/sprints/:sid/start", (0, auth_1.requirePermission)("project.tasks.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { id: projectId, sid } = req.params;
        const access = await assertProjectAccess(req, res, projectId, true);
        if (!access)
            return;
        const sprint = await db.projectSprint.findFirst({
            where: { id: sid, projectId: access.project.id, tenantId },
        });
        if (!sprint)
            return res.status(404).json({ error: "Sprint not found in this project." });
        await db.projectSprint.updateMany({
            where: { tenantId, projectId: access.project.id, status: "active" },
            data: { status: "planning" },
        });
        const updated = await db.projectSprint.update({
            where: { id: sprint.id },
            data: { status: "active", startDate: req.body?.startDate ? new Date(req.body.startDate) : new Date() },
        });
        if (updated.endDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: updated.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "project_sprint",
                sourceId: updated.id,
                sourceUrl: `/projects?project=${access.project.id}&tab=tasks`,
                title: `Sprint Window: ${updated.name}`,
                startDate: updated.startDate || updated.endDate,
                dueDate: updated.endDate,
                category: "projects",
            }).catch((err) => console.warn("[ProjectsExpansion] Sprint start sync failed:", err?.message || err));
        }
        return res.json({ sprint: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to start sprint" });
    }
});
exports.projectsExpansionRouter.post("/:id/sprints/:sid/complete", (0, auth_1.requirePermission)("project.tasks.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { id: projectId, sid } = req.params;
        const access = await assertProjectAccess(req, res, projectId, true);
        if (!access)
            return;
        const sprint = await db.projectSprint.findFirst({
            where: { id: sid, projectId: access.project.id, tenantId },
        });
        if (!sprint)
            return res.status(404).json({ error: "Sprint not found in this project." });
        const rolloverSprintId = req.body?.rolloverSprintId ? String(req.body.rolloverSprintId) : null;
        if (rolloverSprintId) {
            const rolloverTarget = await db.projectSprint.findFirst({
                where: { id: rolloverSprintId, projectId: access.project.id, tenantId },
                select: { id: true },
            });
            if (!rolloverTarget) {
                return res.status(400).json({ error: "Rollover sprint does not belong to this project." });
            }
        }
        await db.projectTask.updateMany({
            where: { tenantId, projectId: access.project.id, sprintId: sprint.id, status: { not: "done" } },
            data: { sprintId: rolloverSprintId },
        });
        const updated = await db.projectSprint.update({
            where: { id: sprint.id },
            data: { status: "completed", endDate: new Date() },
        });
        await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
            tenantId,
            expectedSourceTenantId: updated.tenantId,
            userId: req.user?.userId || req.user?.id || null,
            sourceModule: "project_sprint",
            sourceId: updated.id,
            sourceUrl: `/projects?project=${access.project.id}&tab=tasks`,
            title: `Sprint Completed: ${updated.name}`,
            startDate: updated.startDate || updated.endDate,
            dueDate: updated.endDate,
            category: "projects",
        }).catch((err) => console.warn("[ProjectsExpansion] Sprint complete sync failed:", err?.message || err));
        return res.json({ sprint: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to complete sprint" });
    }
});
// 9. WORKFLOW STATES CUSTOMIZATION & TASK BULK OPERATIONS
exports.projectsExpansionRouter.put("/:id/workflow-states", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { id: projectId } = req.params;
        const access = await assertProjectAccess(req, res, projectId, true);
        if (!access)
            return;
        const rawStates = Array.isArray(req.body?.taskStates) ? req.body.taskStates : [];
        if (rawStates.length === 0)
            return res.status(400).json({ error: "At least one task status is required." });
        const normalized = rawStates.map((st, idx) => ({
            key: String(st.key || st.label || `state_${idx}`)
                .toLowerCase()
                .replace(/[^a-z0-9_]+/g, "_"),
            label: String(st.label || st.key || "Column").trim().slice(0, 40),
            color: String(st.color || "#64748b"),
            hidden: Boolean(st.hidden),
            order: Number(st.order ?? idx),
        }));
        const fallbackKey = normalized[0].key;
        const validKeys = new Set(normalized.map((s) => s.key));
        // Remap tasks orphaned from deleted columns onto fallback column cleanly
        await db.projectTask.updateMany({
            where: { tenantId, projectId: access.project.id, status: { notIn: Array.from(validKeys) } },
            data: { status: fallbackKey },
        });
        const updated = await db.project.update({
            where: { id: access.project.id },
            data: { taskStates: normalized },
        });
        return res.json({ success: true, taskStates: updated.taskStates });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update workflow states" });
    }
});
exports.projectsExpansionRouter.post("/:id/tasks/bulk", (0, auth_1.requirePermission)("project.tasks.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const { id: projectId } = req.params;
        const access = await assertProjectAccess(req, res, projectId, true);
        if (!access)
            return;
        const taskIds = Array.isArray(req.body?.taskIds) ? req.body.taskIds.map(String).filter(Boolean) : [];
        const action = String(req.body?.action || "").trim();
        const value = req.body?.value;
        if (taskIds.length === 0)
            return res.status(400).json({ error: "No tasks selected" });
        if (action === "delete") {
            const deleted = await db.projectTask.deleteMany({
                where: { tenantId, projectId: access.project.id, id: { in: taskIds } },
            });
            // Clean dangling blockedByTaskIds references on remaining tasks
            const deletedSet = new Set(taskIds);
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /:id/tasks/bulk (projectTask) requires complete scoped set for transactional/business integrity
            const remaining = await db.projectTask.findMany({
                where: { tenantId, projectId: access.project.id },
                select: { id: true, blockedByTaskIds: true },
            });
            for (const rem of remaining) {
                if (Array.isArray(rem.blockedByTaskIds) && rem.blockedByTaskIds.some((bid) => deletedSet.has(String(bid)))) {
                    await db.projectTask.update({
                        where: { id: rem.id },
                        data: {
                            blockedByTaskIds: rem.blockedByTaskIds.filter((bid) => !deletedSet.has(String(bid))),
                        },
                    }).catch(() => { });
                }
            }
            await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEventsBatch({
                tenantId,
                clauses: [{ sourceModule: "project_task", sourceIds: taskIds }],
            }).catch((err) => console.warn("[ProjectsExpansion] Bulk task delete sync failed:", err?.message || err));
            return res.json({ success: true, affected: deleted.count });
        }
        const data = {};
        if (action === "status" && value) {
            const nextStatus = String(value);
            if (nextStatus === "done" || nextStatus === "completed") {
                // @bounded-exception: mutation-batch-or-cascade — Internal POST /:id/tasks/bulk (projectTask) requires complete scoped set for transactional/business integrity
                const selectedTasks = await db.projectTask.findMany({
                    where: { tenantId, projectId: access.project.id, id: { in: taskIds } },
                    select: { id: true, title: true, blockedByTaskIds: true },
                });
                for (const st of selectedTasks) {
                    const blockers = await project_automation_service_1.ProjectAutomationService.getUnfinishedBlockers(tenantId, access.project.id, st.blockedByTaskIds);
                    if (blockers.length > 0) {
                        return res.status(409).json({
                            error: `Task "${st.title}" is blocked by unfinished task(s): ${blockers.map((b) => b.title).join(", ")}`,
                            code: "TASK_BLOCKED",
                            blockers,
                        });
                    }
                }
                data.closedAt = new Date();
                data.progress = 100;
            }
            data.status = nextStatus;
        }
        else if (action === "priority" && value) {
            data.priority = String(value);
        }
        else if (action === "sprintId") {
            if (value) {
                const sprint = await db.projectSprint.findFirst({
                    where: { id: String(value), projectId: access.project.id, tenantId },
                    select: { id: true },
                });
                if (!sprint)
                    return res.status(400).json({ error: "Target sprint not found in this project." });
                data.sprintId = sprint.id;
            }
            else {
                data.sprintId = null;
            }
        }
        else if (action === "dueDate") {
            data.dueDate = value ? new Date(value) : null;
        }
        else {
            return res.status(400).json({ error: "Unsupported bulk action" });
        }
        const result = await db.projectTask.updateMany({
            where: { tenantId, projectId: access.project.id, id: { in: taskIds } },
            data,
        });
        if (action === "dueDate") {
            if (!data.dueDate) {
                await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEventsBatch({
                    tenantId,
                    clauses: [{ sourceModule: "project_task", sourceIds: taskIds }],
                }).catch((err) => console.warn("[ProjectsExpansion] Bulk task dueDate clear failed:", err?.message || err));
            }
            else {
                // @bounded-exception: mutation-batch-or-cascade — Internal POST /:id/tasks/bulk (projectTask) requires complete scoped set for transactional/business integrity
                const updatedTasks = await db.projectTask.findMany({
                    where: { tenantId, projectId: access.project.id, id: { in: taskIds } },
                });
                for (const tk of updatedTasks) {
                    await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                        tenantId,
                        expectedSourceTenantId: tk.tenantId,
                        userId: req.user?.userId || req.user?.id || null,
                        sourceModule: "project_task",
                        sourceId: tk.id,
                        sourceUrl: `/projects?project=${access.project.id}&tab=tasks`,
                        title: `Task Due: ${tk.title}`,
                        description: tk.description || undefined,
                        startDate: tk.scheduledStart || tk.dueDate,
                        dueDate: tk.dueDate,
                        category: "projects",
                        participantUserIds: Array.isArray(tk.assignees) ? tk.assignees : [],
                    }).catch((err) => console.warn("[ProjectsExpansion] Bulk task dueDate sync failed:", err?.message || err));
                }
            }
        }
        return res.json({ success: true, affected: result.count });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to apply bulk action" });
    }
});
// 10. PROJECT RAID LOG (RISKS, ISSUES & CHANGE REQUESTS)
exports.projectsExpansionRouter.get("/:id/risks", (0, auth_1.requirePermission)("project.projects.view"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const access = await assertProjectAccess(req, res, req.params.id, false);
        if (!access)
            return;
        const risks = await db.projectRisk.findMany({
            where: { tenantId, projectId: access.project.id },
            orderBy: [{ status: "asc" }, { createdAt: "desc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ success: true, risks });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load RAID log" });
    }
});
exports.projectsExpansionRouter.post("/:id/risks", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const access = await assertProjectAccess(req, res, req.params.id, true);
        if (!access)
            return;
        const b = req.body || {};
        const title = String(b.title || "").trim();
        if (!title)
            return res.status(400).json({ error: "Risk or issue title is required." });
        const risk = await db.projectRisk.create({
            data: {
                tenantId,
                projectId: access.project.id,
                type: ["risk", "issue", "change_request"].includes(String(b.type || "")) ? String(b.type) : "risk",
                title,
                description: b.description ? String(b.description) : null,
                severity: ["low", "medium", "high", "critical"].includes(String(b.severity || "")) ? String(b.severity) : "medium",
                probability: ["low", "medium", "high"].includes(String(b.probability || "")) ? String(b.probability) : "medium",
                status: ["open", "mitigating", "resolved", "closed"].includes(String(b.status || "")) ? String(b.status) : "open",
                ownerId: b.ownerId ? String(b.ownerId) : null,
                ownerName: b.ownerName ? String(b.ownerName) : null,
                mitigation: b.mitigation ? String(b.mitigation) : null,
                dueDate: b.dueDate ? new Date(b.dueDate) : null,
                createdBy: req.user?.userId ? String(req.user.userId) : null,
            },
        });
        await audit_service_1.AuditService.record({
            tenantId,
            actorId: req.user?.userId || null,
            action: "project.risk_created",
            entityType: "ProjectRisk",
            entityId: risk.id,
            newValues: { projectId: access.project.id, type: risk.type, title: risk.title, severity: risk.severity },
        }).catch(() => { });
        return res.status(201).json({ success: true, risk });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create RAID entry" });
    }
});
exports.projectsExpansionRouter.patch("/:id/risks/:riskId", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const access = await assertProjectAccess(req, res, req.params.id, true);
        if (!access)
            return;
        const existing = await db.projectRisk.findFirst({
            where: { id: req.params.riskId, projectId: access.project.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "RAID entry not found in this project." });
        const b = req.body || {};
        const updated = await db.projectRisk.update({
            where: { id: existing.id },
            data: {
                ...(b.type !== undefined ? { type: String(b.type) } : {}),
                ...(b.title !== undefined && String(b.title).trim() ? { title: String(b.title).trim() } : {}),
                ...(b.description !== undefined ? { description: b.description || null } : {}),
                ...(b.severity !== undefined ? { severity: String(b.severity) } : {}),
                ...(b.probability !== undefined ? { probability: String(b.probability) } : {}),
                ...(b.status !== undefined ? { status: String(b.status) } : {}),
                ...(b.ownerId !== undefined ? { ownerId: b.ownerId || null } : {}),
                ...(b.ownerName !== undefined ? { ownerName: b.ownerName || null } : {}),
                ...(b.mitigation !== undefined ? { mitigation: b.mitigation || null } : {}),
                ...(b.dueDate !== undefined ? { dueDate: b.dueDate ? new Date(b.dueDate) : null } : {}),
            },
        });
        return res.json({ success: true, risk: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update RAID entry" });
    }
});
exports.projectsExpansionRouter.delete("/:id/risks/:riskId", (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const access = await assertProjectAccess(req, res, req.params.id, true);
        if (!access)
            return;
        const deleted = await db.projectRisk.deleteMany({
            where: { id: req.params.riskId, projectId: access.project.id, tenantId },
        });
        if (deleted.count === 0)
            return res.status(404).json({ error: "RAID entry not found." });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete RAID entry" });
    }
});
