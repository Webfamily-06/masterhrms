"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STANDARD_PROJECT_TEMPLATES = exports.projectsRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_1 = require("../lib/tenant");
const pagination_1 = require("../lib/pagination");
const idempotency_middleware_1 = require("../middleware/idempotency.middleware");
const calendar_sync_service_1 = require("../services/ecosystem/calendar-sync.service");
const ecosystem_dispatch_service_1 = require("../services/ecosystem/ecosystem-dispatch.service");
const ledger_posting_service_1 = require("../services/ledger-posting.service");
const audit_service_1 = require("../services/audit.service");
const mail_delivery_service_1 = require("../services/email/mail-delivery.service");
const mail_hybrid_types_1 = require("../services/email/mail-hybrid.types");
exports.projectsRouter = (0, express_1.Router)();
// Enforce Request-Scoped Tenant Context + Core Module gating on all project endpoints
exports.projectsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("projects"));
function isCallerProjectAdmin(req) {
    const callerRoles = [
        ...(req.user?.roles || []),
        String(req.user?.workspaceRole || ""),
    ].map((r) => String(r).toLowerCase().trim().replace(/[-_ ]/g, ""));
    const isProjectTenantAdmin = callerRoles.some((r) => ["superadmin", "tenantadmin", "workspaceadmin", "admin", "owner", "hradmin", "hrmanager", "projectadmin", "projectmanager"].includes(r));
    const callerScope = String(req.user?.permissionScopes?.projects || "").toLowerCase();
    return isProjectTenantAdmin || callerScope === "tenant";
}
function personListMatches(list, callerUserId, callerEmail) {
    if (!Array.isArray(list))
        return false;
    return list.some((entry) => {
        if (!entry)
            return false;
        if (typeof entry === "string") {
            return (callerUserId && entry === callerUserId) || (callerEmail && entry.toLowerCase().trim() === callerEmail);
        }
        return ((callerUserId && (entry.userId === callerUserId || entry.employeeId === callerUserId || entry.id === callerUserId)) ||
            (callerEmail && String(entry.email || "").toLowerCase().trim() === callerEmail));
    });
}
async function ensureProjectAccess(req, res, tenantId, project) {
    if (isCallerProjectAdmin(req))
        return true;
    const callerUserId = req.user?.userId || req.user?.id || "";
    const callerEmail = String(req.user?.email || "").toLowerCase().trim();
    if (callerUserId && project.ownerId && String(project.ownerId) === String(callerUserId))
        return true;
    let isMember = Array.isArray(project.members) &&
        project.members.some((m) => (callerUserId && m.userId === callerUserId) ||
            (callerEmail && String(m.email || "").toLowerCase().trim() === callerEmail));
    if (!isMember && !Array.isArray(project.members) && (callerUserId || callerEmail)) {
        const memberRow = await prisma_1.prisma.projectMember.findFirst({
            where: {
                projectId: project.id,
                OR: [
                    ...(callerUserId ? [{ userId: callerUserId }] : []),
                    ...(callerEmail ? [{ email: callerEmail }] : []),
                ],
            },
            select: { id: true },
        });
        isMember = Boolean(memberRow);
    }
    if (isMember)
        return true;
    let hasAssignedTask = Array.isArray(project.tasks) &&
        project.tasks.some((t) => (callerUserId && t.assignedTo === callerUserId) ||
            (callerEmail && String(t.assignedTo || "").toLowerCase().trim() === callerEmail) ||
            personListMatches(t.assignees, callerUserId, callerEmail) ||
            personListMatches(t.viewers, callerUserId, callerEmail));
    if (!hasAssignedTask && !Array.isArray(project.tasks) && (callerUserId || callerEmail)) {
        const taskRow = await prisma_1.prisma.projectTask.findFirst({
            where: {
                projectId: project.id,
                OR: [
                    ...(callerUserId ? [{ assignedTo: callerUserId }] : []),
                    ...(callerEmail ? [{ assignedTo: callerEmail }] : []),
                ],
            },
            select: { id: true },
        });
        hasAssignedTask = Boolean(taskRow);
    }
    if (hasAssignedTask)
        return true;
    res.status(403).json({
        error: "Forbidden: You are not a member of this project.",
        code: "PROJECT_MEMBERSHIP_REQUIRED",
    });
    return false;
}
// ==========================================
// PROJECTS API (Relational MySQL backed)
// ==========================================
// GET /api/projects - List all projects for tenant (pure read-only, zero DB side effects)
exports.projectsRouter.get("/", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pagination = (0, pagination_1.parsePaginationParams)(req, "createdAt", 20);
        const includeArchived = String(req.query.includeArchived ?? "true") !== "false";
        const where = {
            tenantId,
            isDeleted: false,
            isTemplate: false,
            ...(includeArchived ? {} : { isArchived: false }),
        };
        const callerIsAdmin = isCallerProjectAdmin(req);
        const callerUserId = req.user?.userId || req.user?.id || "";
        const callerEmail = String(req.user?.email || "").toLowerCase().trim();
        const dbProjectsAll = await prisma_1.prisma.project.findMany({
            where,
            include: {
                tasks: true,
                members: true,
                _count: { select: { tasks: true, milestones: true, members: true } },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const visibleDbProjects = callerIsAdmin
            ? dbProjectsAll
            : dbProjectsAll.filter((p) => {
                if (callerUserId && p.ownerId && String(p.ownerId) === String(callerUserId))
                    return true;
                const isMember = Array.isArray(p.members) && p.members.some((m) => (callerUserId && m.userId === callerUserId) ||
                    (callerEmail && String(m.email || "").toLowerCase().trim() === callerEmail));
                if (isMember)
                    return true;
                return Array.isArray(p.tasks) && p.tasks.some((t) => (callerUserId && t.assignedTo === callerUserId) ||
                    (callerEmail && String(t.assignedTo || "").toLowerCase().trim() === callerEmail) ||
                    personListMatches(t.assignees, callerUserId, callerEmail) ||
                    personListMatches(t.viewers, callerUserId, callerEmail));
            });
        const total = visibleDbProjects.length;
        const dbProjects = pagination.isPaginated
            ? visibleDbProjects.slice(pagination.skip, pagination.skip + pagination.limit)
            : visibleDbProjects;
        const formattedProjects = dbProjects.map((p) => {
            const dueIso = p.dueDate ? p.dueDate.toISOString().slice(0, 10) : null;
            return {
                id: p.id,
                name: p.name,
                description: p.description || "",
                status: p.status,
                priority: p.priority,
                progress: p.progress,
                clientName: p.clientName || "",
                budget: Number(p.budget || 0),
                hourlyRate: Number(p.hourlyRate || 0),
                healthStatus: p.healthStatus || "on_track",
                isArchived: Boolean(p.isArchived),
                startDate: p.startDate ? p.startDate.toISOString().slice(0, 10) : null,
                dueDate: dueIso,
                endDate: dueIso,
                color: p.color || "#3b82f6",
                _count: p._count,
                createdAt: p.createdAt.toISOString(),
            };
        });
        const formattedTasks = dbProjects.flatMap((p) => p.tasks.map((t) => ({
            id: t.id,
            projectId: t.projectId,
            title: t.title,
            description: t.description || "",
            status: t.status,
            priority: t.priority,
            assignee: t.assignedTo || "Unassigned",
            dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : "",
            createdAt: t.createdAt.toISOString(),
        })));
        if (pagination.isPaginated) {
            const paginated = (0, pagination_1.formatPaginatedResponse)(formattedProjects, total, pagination);
            return res.json({
                ...paginated,
                projects: formattedProjects,
                tasks: formattedTasks,
            });
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json({
            projects: formattedProjects,
            tasks: formattedTasks,
        });
    }
    catch (err) {
        console.error("Projects GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch projects" });
    }
});
// GET /api/projects/kanban-state - Retrieve shared board state for tenant
exports.projectsRouter.get("/kanban-state", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const slug = `system-kanban-state-${tenantId}`;
        const page = await prisma_1.prisma.cmsPage.findUnique({ where: { slug } });
        if (!page?.content) {
            return res.json({ success: true, state: null, boardData: null });
        }
        const state = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
        return res.json({ success: true, state, boardData: state });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load kanban state" });
    }
});
// PUT /api/projects/kanban-state - Persist shared board state for tenant
exports.projectsRouter.put("/kanban-state", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const slug = `system-kanban-state-${tenantId}`;
        const state = req.body.state ?? req.body.boardData;
        if (!state) {
            return res.status(400).json({ error: "State or boardData payload is required" });
        }
        const contentJson = typeof state === "object" ? state : JSON.parse(state);
        await prisma_1.prisma.cmsPage.upsert({
            where: { slug },
            create: {
                slug,
                title: `Kanban State (${tenantId})`,
                content: contentJson,
                published: true,
            },
            update: {
                content: contentJson,
                updatedAt: new Date(),
            },
        });
        return res.json({ success: true, message: "Kanban state persisted to database" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save kanban state" });
    }
});
// GET /api/projects/pipeline-state - Retrieve shared pipeline state for tenant
exports.projectsRouter.get("/pipeline-state", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const slug = `system-pipeline-state-${tenantId}`;
        const page = await prisma_1.prisma.cmsPage.findUnique({ where: { slug } });
        if (!page?.content) {
            return res.json({ success: true, state: null, pipelineData: null });
        }
        const state = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
        return res.json({ success: true, state, pipelineData: state });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load pipeline state" });
    }
});
// PUT /api/projects/pipeline-state - Persist shared pipeline state for tenant
exports.projectsRouter.put("/pipeline-state", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const slug = `system-pipeline-state-${tenantId}`;
        const state = req.body.state ?? req.body.pipelineData;
        if (!state) {
            return res.status(400).json({ error: "State or pipelineData payload is required" });
        }
        const contentJson = typeof state === "object" ? state : JSON.parse(state);
        await prisma_1.prisma.cmsPage.upsert({
            where: { slug },
            create: {
                slug,
                title: `Pipeline State (${tenantId})`,
                content: contentJson,
                published: true,
            },
            update: {
                content: contentJson,
                updatedAt: new Date(),
            },
        });
        return res.json({ success: true, message: "Pipeline state persisted to database" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save pipeline state" });
    }
});
exports.STANDARD_PROJECT_TEMPLATES = [
    {
        id: "template-epms",
        code: "EPMS_HEALTHCARE",
        name: "Hospital Administration System (EPMS)",
        category: "Healthcare & Operations",
        description: "End-to-end hospital administration, patient management, doctor scheduling, and compliance framework.",
        estimatedDays: 120,
        tasks: [
            { title: "Patient appointment booking", status: "todo", priority: "medium", assignee: "Lewis" },
            { title: "Appointment booking with payment gateway", status: "todo", priority: "high", assignee: "Leona" },
            { title: "Patient and Doctor video conferencing", status: "todo", priority: "critical", assignee: "Pineiro" },
            { title: "Private chat module", status: "todo", priority: "medium", assignee: "Moseley" },
            { title: "Go-Live and Post-Implementation Support", status: "todo", priority: "high", assignee: "Cameron" },
        ],
        milestones: [
            { title: "Architecture & HIPAA Compliance Review", status: "not_started", targetDateOffsetDays: 30 },
            { title: "Core Patient Telehealth & Booking Modules", status: "not_started", targetDateOffsetDays: 60 },
            { title: "UAT Sign-off & Production Cutover", status: "not_started", targetDateOffsetDays: 120 },
        ],
    },
    {
        id: "template-software-agile",
        code: "SOFTWARE_AGILE",
        name: "Enterprise Software Agile Sprint",
        category: "Engineering & IT",
        description: "Full-stack software development lifecycle template covering sprint planning, CI/CD setup, API development, and QA testing.",
        estimatedDays: 60,
        tasks: [
            { title: "CI/CD Pipeline & Infrastructure Setup", status: "todo", priority: "high", assignee: "DevOps Lead" },
            { title: "Core Data Models & Prisma Schema Migration", status: "todo", priority: "critical", assignee: "Backend Engineer" },
            { title: "RESTful API Routes & RBAC Middleware", status: "todo", priority: "high", assignee: "API Developer" },
            { title: "Responsive Frontend UI & Component Library", status: "todo", priority: "medium", assignee: "Frontend Engineer" },
            { title: "Automated Integration Test Verification", status: "todo", priority: "high", assignee: "QA Engineer" },
        ],
        milestones: [
            { title: "Foundation & Database Migration", status: "not_started", targetDateOffsetDays: 14 },
            { title: "Backend API Feature Freeze", status: "not_started", targetDateOffsetDays: 35 },
            { title: "QA Certification & Release", status: "not_started", targetDateOffsetDays: 60 },
        ],
    },
    {
        id: "template-hr-transformation",
        code: "HR_ONBOARDING",
        name: "HR Digital Transformation & Employee Onboarding",
        category: "Human Resources",
        description: "Enterprise HR workflow template for policy rollout, digital document collection, biometric enrollment, and shift scheduling.",
        estimatedDays: 45,
        tasks: [
            { title: "Company Document Vault & Policy Seed", status: "todo", priority: "medium", assignee: "HR Ops" },
            { title: "Biometric Device Enrollment & Shift Mapping", status: "todo", priority: "high", assignee: "HR Admin" },
            { title: "Statutory Payroll & Tax Slabs Configuration", status: "todo", priority: "critical", assignee: "Payroll Manager" },
            { title: "Staff Onboarding & 2FA Security Verification", status: "todo", priority: "high", assignee: "IT Security" },
        ],
        milestones: [
            { title: "Policy & Master Data Ingestion", status: "not_started", targetDateOffsetDays: 15 },
            { title: "Payroll & Biometric Operational Pilot", status: "not_started", targetDateOffsetDays: 30 },
            { title: "Full Organization Go-Live", status: "not_started", targetDateOffsetDays: 45 },
        ],
    },
];
// GET /api/projects/templates - Return pre-configured project templates
exports.projectsRouter.get("/templates", auth_1.requireAuth, async (req, res) => {
    return res.json({ success: true, templates: exports.STANDARD_PROJECT_TEMPLATES });
});
// POST /api/projects/from-template - Instantiate a new project from a selected template
exports.projectsRouter.post("/from-template", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { templateCode, name, clientName, budget, startDate } = req.body;
        const template = exports.STANDARD_PROJECT_TEMPLATES.find((t) => t.code === templateCode || t.id === templateCode);
        if (!template) {
            return res.status(404).json({
                error: `Project template not found. Available templates: ${exports.STANDARD_PROJECT_TEMPLATES.map((t) => t.code).join(", ")}`,
            });
        }
        const projectName = name?.trim() || template.name;
        const projectStartDate = startDate ? new Date(startDate) : new Date();
        const dueDate = new Date(projectStartDate.getTime() + template.estimatedDays * 86400000);
        const creatorId = req.user?.userId || req.user?.id || null;
        const creatorEmail = String(req.user?.email || "owner@workspace.local").trim().toLowerCase();
        const creatorName = String(req.user?.profile?.fullName || req.user?.name || creatorEmail);
        const project = await prisma_1.prisma.project.create({
            data: {
                tenantId,
                name: projectName,
                description: template.description,
                status: "in_progress",
                priority: "high",
                clientName: clientName?.trim() || null,
                ownerId: creatorId ? String(creatorId) : null,
                budget: budget ? Number(budget) : null,
                startDate: projectStartDate,
                dueDate,
                progress: 0,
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
                tasks: {
                    create: template.tasks.map((task) => ({
                        tenantId,
                        title: task.title,
                        description: `Generated from template: ${template.name}`,
                        status: task.status,
                        priority: task.priority,
                        assignedTo: task.assignee,
                    })),
                },
                milestones: {
                    create: template.milestones.map((m) => ({
                        tenantId,
                        title: m.title,
                        status: m.status,
                        dueDate: new Date(projectStartDate.getTime() + m.targetDateOffsetDays * 86400000),
                    })),
                },
            },
            include: {
                tasks: true,
                milestones: true,
            },
        });
        const callerUid = req.user?.userId || req.user?.id || null;
        if (project.dueDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: project.tenantId,
                userId: callerUid,
                sourceModule: "project_deadline",
                sourceId: project.id,
                sourceUrl: `/projects?project=${project.id}&tab=overview`,
                title: `Project Deadline: ${project.name}`,
                description: project.description || undefined,
                startDate: project.dueDate,
                dueDate: project.dueDate,
                category: "projects",
            }).catch((err) => console.warn("[Projects] Template deadline sync failed:", err?.message || err));
        }
        for (const ms of project.milestones || []) {
            if (!ms?.dueDate)
                continue;
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: ms.tenantId,
                userId: callerUid,
                sourceModule: "project_milestone",
                sourceId: ms.id,
                sourceUrl: `/projects?project=${project.id}&tab=overview`,
                title: `Milestone: ${ms.title}`,
                description: ms.description || undefined,
                startDate: ms.dueDate,
                dueDate: ms.dueDate,
                category: "projects",
            }).catch((err) => console.warn("[Projects] Template milestone sync failed:", err?.message || err));
        }
        return res.status(201).json({
            success: true,
            message: `Project "${project.name}" instantiated from template "${template.name}" successfully.`,
            project,
        });
    }
    catch (err) {
        console.error("Projects from-template POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create project from template" });
    }
});
// POST /api/projects - Create project
exports.projectsRouter.post("/", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, description } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ error: "Project name is required" });
        }
        const creatorId = req.user?.userId || req.user?.id || null;
        const creatorEmail = String(req.user?.email || "owner@workspace.local").trim().toLowerCase();
        const creatorName = String(req.user?.profile?.fullName || req.user?.name || creatorEmail);
        const project = await prisma_1.prisma.project.create({
            data: {
                tenantId,
                name: name.trim(),
                description: description || null,
                status: "in_progress",
                ownerId: creatorId ? String(creatorId) : null,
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
        return res.status(201).json({
            id: project.id,
            name: project.name,
            description: project.description || "",
            color: project.color || "#3b82f6",
            createdAt: project.createdAt.toISOString(),
        });
    }
    catch (err) {
        console.error("Projects POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create project" });
    }
});
// DELETE /api/projects/:id - Delete project & tasks
exports.projectsRouter.delete("/:id", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const existingProject = await prisma_1.prisma.project.findFirst({
            where: { id, tenantId },
            select: { id: true, tenantId: true },
        });
        if (!existingProject) {
            return res.status(404).json({ error: "Project not found in this workspace." });
        }
        const [childTasks, childMilestones, childSprints] = await Promise.all([
            // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /:id (projectTask) requires complete scoped set for transactional/business integrity
            prisma_1.prisma.projectTask.findMany({ where: { tenantId, projectId: id }, select: { id: true } }),
            // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /:id (projectMilestone) requires complete scoped set for transactional/business integrity
            prisma_1.prisma.projectMilestone.findMany({ where: { tenantId, projectId: id }, select: { id: true } }),
            // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /:id (projectSprint) requires complete scoped set for transactional/business integrity
            prisma_1.prisma.projectSprint?.findMany?.({ where: { tenantId, projectId: id }, select: { id: true } }) || [],
        ]);
        const result = await prisma_1.prisma.project.deleteMany({
            where: { id, tenantId },
        });
        if (result.count === 0) {
            return res.status(404).json({ error: "Project not found in this workspace." });
        }
        await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEventsBatch({
            tenantId,
            clauses: [
                { sourceModule: "project_deadline", sourceIds: [id] },
                { sourceModule: "project_task", sourceIds: childTasks.map((t) => t.id) },
                { sourceModule: "project_milestone", sourceIds: childMilestones.map((m) => m.id) },
                { sourceModule: "project_sprint", sourceIds: (childSprints || []).map((s) => s.id) },
            ],
        }).catch((err) => console.warn("[Projects] Cascade calendar cleanup failed:", err?.message || err));
        return res.json({ success: true, message: "Project deleted" });
    }
    catch (err) {
        console.error("Projects DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete project" });
    }
});
// GET /api/projects/tasks - List tasks across projects with filtering
exports.projectsRouter.get("/tasks", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { status, priority, assignedTo, search } = req.query;
        const where = { tenantId };
        if (status && status !== "all")
            where.status = String(status);
        if (priority && priority !== "all")
            where.priority = String(priority);
        if (assignedTo && assignedTo !== "all")
            where.assignedTo = String(assignedTo);
        if (search) {
            where.OR = [
                { title: { contains: String(search) } },
                { description: { contains: String(search) } },
            ];
        }
        const tasks = await prisma_1.prisma.projectTask.findMany({
            where,
            include: {
                project: {
                    select: { id: true, name: true, status: true },
                },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(tasks.map((t) => ({
            id: t.id,
            projectId: t.projectId,
            projectName: t.project?.name || "General Project",
            title: t.title,
            description: t.description || "",
            status: t.status,
            priority: t.priority,
            assignee: t.assignedTo || "Unassigned",
            dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : "",
            createdAt: t.createdAt.toISOString(),
        })));
    }
    catch (err) {
        console.error("Tasks GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to list tasks" });
    }
});
// POST /api/projects/tasks - Create task directly (for global task board)
exports.projectsRouter.post("/tasks", auth_1.requireAuth, (0, auth_1.requirePermission)("project.tasks.create"), idempotency_middleware_1.enforceIdempotency, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { title, description, priority, assignee, dueDate, status, projectId } = req.body;
        if (!title || !title.trim()) {
            return res.status(400).json({ error: "Task title is required." });
        }
        let targetProjectId = projectId ? String(projectId).trim() : "";
        if (targetProjectId) {
            const targetProj = await prisma_1.prisma.project.findFirst({ where: { id: targetProjectId, tenantId, isDeleted: false } });
            if (!targetProj) {
                return res.status(404).json({ error: "Target project not found in this workspace." });
            }
        }
        else {
            const defaultPrj = await prisma_1.prisma.project.findFirst({ where: { tenantId, isDeleted: false, isTemplate: false } });
            if (!defaultPrj) {
                return res.status(400).json({ error: "projectId is required. Create a project first." });
            }
            targetProjectId = defaultPrj.id;
        }
        const task = await prisma_1.prisma.projectTask.create({
            data: {
                tenantId,
                projectId: targetProjectId,
                title: title.trim(),
                description: description || null,
                status: status || "todo",
                priority: priority || "medium",
                assignedTo: assignee || null,
                dueDate: dueDate ? new Date(dueDate) : null,
            },
            include: {
                project: {
                    select: { id: true, name: true },
                },
            },
        });
        if (task.dueDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: task.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "project_task",
                sourceId: task.id,
                sourceUrl: `/projects?project=${task.projectId}&tab=tasks`,
                title: `Task Due: ${task.title}`,
                description: task.description || undefined,
                startDate: task.dueDate,
                dueDate: task.dueDate,
                category: "projects",
            }).catch((err) => console.warn("[Projects] Standalone task create calendar sync failed:", err?.message || err));
        }
        return res.status(201).json({
            id: task.id,
            projectId: task.projectId,
            projectName: task.project?.name || "General Project",
            title: task.title,
            description: task.description || "",
            status: task.status,
            priority: task.priority,
            assignee: task.assignedTo || "Unassigned",
            dueDate: task.dueDate ? task.dueDate.toISOString().slice(0, 10) : "",
            createdAt: task.createdAt.toISOString(),
        });
    }
    catch (err) {
        console.error("Task POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create task" });
    }
});
// ==========================================
// TEAMS & PROJECTS HUB API (Tenant-scoped — mounted BEFORE GET /:id so /teams is never shadowed)
// ==========================================
const getTeamsSlug = (tenantId) => `system-teams-hub-${tenantId}`;
async function loadTenantTeams(tenantId) {
    const slug = getTeamsSlug(tenantId);
    const page = await prisma_1.prisma.cmsPage.findUnique({ where: { slug } }).catch(() => null);
    const stored = page?.content?.teams;
    if (Array.isArray(stored) && stored.length > 0) {
        return stored;
    }
    // Bootstrap initial teams from relational Prisma projects & departments
    const [projects, departments] = await Promise.all([
        prisma_1.prisma.project.findMany({ where: { tenantId }, take: 12, orderBy: { createdAt: "desc" } }).catch(() => []),
        prisma_1.prisma.department.findMany({ where: { tenantId }, take: 6 }).catch(() => []),
    ]);
    const colors = ["#4F46E5", "#10B981", "#F59E0B", "#0EA5E9", "#EC4899", "#8B5CF6"];
    const seeded = departments.length > 0
        ? departments.map((dept, idx) => ({
            id: `team-${dept.id}`,
            name: dept.name,
            department: dept.name,
            description: dept.description || `${dept.name} collaborative workspace team.`,
            color: colors[idx % colors.length],
            inviteCode: `${dept.name.slice(0, 3).toUpperCase()}-${1000 + idx * 111}`,
            memberUserIds: [],
            members: [],
            projects: idx === 0
                ? projects.map((p) => ({
                    id: p.id,
                    name: p.name,
                    client: p.clientName || "Internal",
                    priority: p.priority || "High",
                    progress: Number(p.progress || 0),
                    tasksCount: 0,
                }))
                : [],
        }))
        : [
            {
                id: `team-core-${tenantId}`,
                name: "Core Workspace Team",
                department: "Engineering",
                description: "Default cross-functional team for projects & deliverables.",
                color: "#4F46E5",
                inviteCode: "CORE-2026",
                memberUserIds: [],
                members: [],
                projects: projects.map((p) => ({
                    id: p.id,
                    name: p.name,
                    client: p.clientName || "Internal",
                    priority: p.priority || "High",
                    progress: Number(p.progress || 0),
                    tasksCount: 0,
                })),
            },
        ];
    return seeded;
}
async function saveTenantTeams(tenantId, teams) {
    const slug = getTeamsSlug(tenantId);
    await prisma_1.prisma.cmsPage.upsert({
        where: { slug },
        create: {
            slug,
            title: `Teams Hub (${tenantId})`,
            content: { teams },
        },
        update: {
            content: { teams },
        },
    });
}
// GET /api/projects/teams
exports.projectsRouter.get("/teams", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const userId = req.user?.userId || req.user?.id || "";
        const teams = await loadTenantTeams(tenantId);
        const enriched = teams.map((t) => ({
            ...t,
            isJoined: Array.isArray(t.memberUserIds) && t.memberUserIds.length > 0
                ? t.memberUserIds.includes(userId)
                : true,
        }));
        return res.json({ success: true, data: enriched, teams: enriched });
    }
    catch (err) {
        console.error("GET /projects/teams error:", err);
        return res.status(500).json({ error: err.message || "Failed to load teams" });
    }
});
// POST /api/projects/teams
exports.projectsRouter.post("/teams", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const userId = req.user?.userId || req.user?.id || "";
        const userEmail = req.user?.email || "Team Lead";
        const { name, department, description, color } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: "Team name is required" });
        }
        const teams = await loadTenantTeams(tenantId);
        const code = `${String(name).trim().slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const created = {
            id: `team-${Date.now()}`,
            name: String(name).trim(),
            department: String(department || "General").trim(),
            description: String(description || "Collaborative workspace team.").trim(),
            color: String(color || "#4F46E5"),
            inviteCode: code,
            isJoined: true,
            memberUserIds: [userId],
            members: [
                {
                    id: userId || `mem-${Date.now()}`,
                    name: userEmail.split("@")[0],
                    role: "Lead",
                    designation: "Team Creator",
                    online: true,
                },
            ],
            projects: [],
        };
        await saveTenantTeams(tenantId, [created, ...teams]);
        return res.status(201).json({ success: true, data: created });
    }
    catch (err) {
        console.error("POST /projects/teams error:", err);
        return res.status(500).json({ error: err.message || "Failed to create team" });
    }
});
// POST /api/projects/teams/join
exports.projectsRouter.post("/teams/join", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const userId = req.user?.userId || req.user?.id || "";
        const userEmail = req.user?.email || "Member";
        const code = String(req.body?.inviteCode || "").trim().toUpperCase();
        if (!code) {
            return res.status(400).json({ error: "Invite code is required" });
        }
        const teams = await loadTenantTeams(tenantId);
        const idx = teams.findIndex((t) => String(t.inviteCode || "").toUpperCase() === code);
        if (idx === -1) {
            return res.status(404).json({ error: "Invalid team invite code" });
        }
        const target = teams[idx];
        const memberUserIds = Array.isArray(target.memberUserIds) ? target.memberUserIds : [];
        if (userId && !memberUserIds.includes(userId)) {
            memberUserIds.push(userId);
        }
        const members = Array.isArray(target.members) ? target.members : [];
        if (!members.some((m) => m.id === userId)) {
            members.push({
                id: userId || `mem-${Date.now()}`,
                name: userEmail.split("@")[0],
                role: "Member",
                designation: "Team Member",
                online: true,
            });
        }
        teams[idx] = { ...target, memberUserIds, members, isJoined: true };
        await saveTenantTeams(tenantId, teams);
        return res.json({ success: true, data: teams[idx] });
    }
    catch (err) {
        console.error("POST /projects/teams/join error:", err);
        return res.status(500).json({ error: err.message || "Failed to join team" });
    }
});
// POST /api/projects/teams/:teamId/members
exports.projectsRouter.post("/teams/:teamId/members", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { teamId } = req.params;
        const { name, role, designation } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: "Member name or email is required" });
        }
        const teams = await loadTenantTeams(tenantId);
        const idx = teams.findIndex((t) => t.id === teamId);
        if (idx === -1) {
            return res.status(404).json({ error: "Team not found" });
        }
        const member = {
            id: `mem-${Date.now()}`,
            name: String(name).trim(),
            role: role === "Lead" || role === "Reviewer" ? role : "Member",
            designation: String(designation || "Workspace Contributor"),
            online: true,
        };
        const members = Array.isArray(teams[idx].members) ? [...teams[idx].members, member] : [member];
        teams[idx] = { ...teams[idx], members };
        await saveTenantTeams(tenantId, teams);
        return res.status(201).json({ success: true, data: member, team: teams[idx] });
    }
    catch (err) {
        console.error("POST /projects/teams/:teamId/members error:", err);
        return res.status(500).json({ error: err.message || "Failed to invite team member" });
    }
});
// GET /api/projects/:id - Retrieve project details by ID with tasks, team, stats
exports.projectsRouter.get("/:id", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.view"), async (req, res, next) => {
    if (req.params.id === "teams")
        return next();
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        let project = await prisma_1.prisma.project.findFirst({
            where: { id, tenantId },
            include: {
                tasks: {
                    orderBy: { createdAt: "desc" },
                },
                members: true,
                projectFiles: {
                    orderBy: { createdAt: "desc" },
                },
            },
        });
        if (!project && id === "default") {
            project = await prisma_1.prisma.project.findFirst({
                where: { tenantId, isDeleted: false, isTemplate: false },
                include: {
                    tasks: {
                        orderBy: { createdAt: "desc" },
                    },
                    members: true,
                    projectFiles: {
                        orderBy: { createdAt: "desc" },
                    },
                },
            });
        }
        if (!project) {
            return res.status(404).json({ error: "Project not found in this workspace." });
        }
        if (!(await ensureProjectAccess(req, res, tenantId, project)))
            return;
        const tasks = project.tasks.map((t) => ({
            id: t.id,
            projectId: t.projectId,
            title: t.title,
            description: t.description || "",
            status: t.status,
            priority: t.priority,
            assignee: t.assignedTo || "Unassigned",
            dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : "",
            createdAt: t.createdAt.toISOString(),
        }));
        const totalTasks = tasks.length;
        const completedTasks = tasks.filter((t) => t.status === "completed" || t.status === "done").length;
        const inProgressTasks = tasks.filter((t) => t.status === "in_progress").length;
        const onHoldTasks = tasks.filter((t) => t.status === "on_hold" || t.status === "onhold").length;
        const todoTasks = tasks.filter((t) => t.status === "todo").length;
        // Real project members (fallback to distinct task assignees only if no members rows yet)
        const team = Array.isArray(project.members) && project.members.length > 0
            ? project.members.map((m, idx) => ({
                id: m.id,
                userId: m.userId,
                name: m.name,
                email: m.email,
                avatarUrl: m.avatarUrl,
                role: idx === 0 || m.accessLevel === "can_edit" ? "Project Lead" : "Contributor",
                accessLevel: m.accessLevel,
            }))
            : Array.from(new Set(tasks.map((t) => t.assignee).filter((a) => a && a !== "Unassigned"))).map((name, idx) => ({
                id: `member-${idx + 1}`,
                name,
                role: idx === 0 ? "Project Lead" : "Contributor",
            }));
        // Real files only (zero fabricated mock files)
        const files = Array.isArray(project.files) && project.files.length > 0
            ? project.files
            : Array.isArray(project.projectFiles)
                ? project.projectFiles.map((f) => ({
                    id: f.id,
                    name: f.name,
                    size: `${Math.max(1, Math.round((f.sizeBytes || 0) / 1024))} KB`,
                    sizeBytes: f.sizeBytes || 0,
                    type: f.extension || "file",
                    url: f.url,
                    uploadedAt: f.createdAt.toISOString(),
                    uploadedBy: f.uploadedBy || "Workspace Member",
                }))
                : [];
        // Real notes & activities only (zero fabricated mock entries)
        const notes = Array.isArray(project.notes) ? project.notes : [];
        const activities = Array.isArray(project.activities) ? project.activities : [];
        const computedProgress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : (project.progress || 0);
        const dueIso = project.dueDate ? project.dueDate.toISOString().slice(0, 10) : "";
        return res.json({
            id: project.id,
            name: project.name,
            description: project.description || "",
            status: project.status,
            priority: project.priority,
            progress: computedProgress,
            clientName: project.clientName || "",
            budget: Number(project.budget || 0),
            isArchived: Boolean(project.isArchived),
            startDate: project.startDate ? project.startDate.toISOString().slice(0, 10) : "",
            dueDate: dueIso,
            endDate: dueIso,
            createdAt: project.createdAt.toISOString(),
            updatedAt: project.updatedAt.toISOString(),
            tasksCount: {
                total: totalTasks,
                completed: completedTasks,
                inProgress: inProgressTasks,
                onHold: onHoldTasks,
                todo: todoTasks,
            },
            team,
            tasks,
            files,
            notes,
            activities,
        });
    }
    catch (err) {
        console.error("Project GET by ID error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch project details" });
    }
});
// PUT /api/projects/:id - Update project fields
exports.projectsRouter.put("/:id", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const body = req.body;
        const dataToUpdate = {};
        if (body.name !== undefined)
            dataToUpdate.name = body.name.trim();
        if (body.description !== undefined)
            dataToUpdate.description = body.description;
        if (body.status !== undefined)
            dataToUpdate.status = body.status;
        if (body.priority !== undefined)
            dataToUpdate.priority = body.priority;
        if (body.clientName !== undefined)
            dataToUpdate.clientName = body.clientName;
        if (body.budget !== undefined)
            dataToUpdate.budget = Number(body.budget) || 0;
        if (body.progress !== undefined)
            dataToUpdate.progress = Number(body.progress) || 0;
        if (body.startDate !== undefined)
            dataToUpdate.startDate = body.startDate ? new Date(body.startDate) : null;
        if (body.dueDate !== undefined)
            dataToUpdate.dueDate = body.dueDate ? new Date(body.dueDate) : null;
        if (body.files !== undefined)
            dataToUpdate.files = body.files;
        if (body.notes !== undefined)
            dataToUpdate.notes = body.notes;
        if (body.activities !== undefined)
            dataToUpdate.activities = body.activities;
        const existing = await prisma_1.prisma.project.findFirst({
            where: { id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Project not found in this workspace." });
        }
        const updated = await prisma_1.prisma.project.update({
            where: { id: existing.id },
            data: dataToUpdate,
            include: { tasks: true },
        });
        if (updated.isArchived || updated.isDeleted || updated.status === "cancelled" || !updated.dueDate) {
            await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: updated.tenantId,
                sourceModule: "project_deadline",
                sourceId: updated.id,
            }).catch((err) => console.warn("[Projects] Calendar cleanup failed on project PUT:", err?.message || err));
        }
        else if (body.dueDate !== undefined ||
            body.name !== undefined ||
            body.description !== undefined ||
            body.status !== undefined) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: updated.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "project_deadline",
                sourceId: updated.id,
                sourceUrl: `/projects?project=${updated.id}&tab=overview`,
                title: `Project Deadline: ${updated.name}`,
                description: updated.description || undefined,
                startDate: updated.dueDate,
                dueDate: updated.dueDate,
                category: "projects",
            }).catch((err) => console.warn("[Projects] Calendar sync failed on project PUT:", err?.message || err));
        }
        return res.json({
            id: updated.id,
            name: updated.name,
            description: updated.description || "",
            status: updated.status,
            priority: updated.priority,
            clientName: updated.clientName || "",
            budget: Number(updated.budget || 0),
            progress: updated.progress,
            startDate: updated.startDate ? updated.startDate.toISOString().slice(0, 10) : "",
            dueDate: updated.dueDate ? updated.dueDate.toISOString().slice(0, 10) : "",
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
            tasks: updated.tasks,
        });
    }
    catch (err) {
        console.error("Project PUT error:", err);
        return res.status(500).json({ error: err.message || "Failed to update project" });
    }
});
// POST /api/projects/:id/notes - Add a note to project
exports.projectsRouter.post("/:id/notes", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { title, content } = req.body;
        if (!title || !title.trim()) {
            return res.status(400).json({ error: "Note title is required" });
        }
        const project = await prisma_1.prisma.project.findFirst({ where: { id, tenantId } });
        if (!project)
            return res.status(404).json({ error: "Project not found" });
        const existingNotes = project.notes || [];
        const newNote = {
            id: `note-${Date.now()}`,
            title: title.trim(),
            content: content || "",
            date: new Date().toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }),
            author: req.user?.name || req.user?.email || "Team Member",
        };
        const updated = await prisma_1.prisma.project.update({
            where: { id },
            data: {
                notes: [newNote, ...existingNotes],
            },
        });
        return res.status(201).json(newNote);
    }
    catch (err) {
        console.error("Project Add Note error:", err);
        return res.status(500).json({ error: err.message || "Failed to add note" });
    }
});
// POST /api/projects/:id/files - Add a document/file record
exports.projectsRouter.post("/:id/files", auth_1.requireAuth, (0, auth_1.requirePermission)("project.files.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { name, size = "2.4 MB", type = "pdf" } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ error: "File name is required" });
        }
        const project = await prisma_1.prisma.project.findFirst({ where: { id, tenantId } });
        if (!project)
            return res.status(404).json({ error: "Project not found" });
        const existingFiles = project.files || [];
        const newFile = {
            id: `file-${Date.now()}`,
            name: name.trim(),
            size,
            type,
            uploadedAt: new Date().toISOString(),
            uploadedBy: req.user?.name || req.user?.email || "Team Member",
        };
        await prisma_1.prisma.project.update({
            where: { id },
            data: {
                files: [newFile, ...existingFiles],
            },
        });
        return res.status(201).json(newFile);
    }
    catch (err) {
        console.error("Project Add File error:", err);
        return res.status(500).json({ error: err.message || "Failed to add file" });
    }
});
// GET /api/projects/:id/tasks - Get tasks under a specific project
exports.projectsRouter.get("/:id/tasks", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id: projectId } = req.params;
        const project = await prisma_1.prisma.project.findFirst({
            where: { id: projectId, tenantId },
        });
        if (!project) {
            return res.status(404).json({ error: "Project not found in this workspace." });
        }
        if (!(await ensureProjectAccess(req, res, tenantId, project)))
            return;
        const tasks = await prisma_1.prisma.projectTask.findMany({
            where: { projectId: project.id, tenantId },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({
            tasks: tasks.map((t) => ({
                id: t.id,
                projectId: t.projectId,
                title: t.title,
                description: t.description || "",
                status: t.status,
                priority: t.priority,
                category: t.category || "Web Layout",
                progress: t.progress || 0,
                assignee: t.assignedTo || "Unassigned",
                dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : "",
                createdAt: t.createdAt.toISOString(),
            })),
        });
    }
    catch (err) {
        console.error("Project GET tasks error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch project tasks" });
    }
});
// POST /api/projects/:id/tasks - Create task under project
exports.projectsRouter.post("/:id/tasks", auth_1.requireAuth, (0, auth_1.requirePermission)("project.tasks.create"), idempotency_middleware_1.enforceIdempotency, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id: projectId } = req.params;
        const body = req.body;
        if (!body.title || !body.title.trim()) {
            return res.status(400).json({ error: "Task title is required" });
        }
        const project = await prisma_1.prisma.project.findFirst({
            where: { id: projectId, tenantId },
        });
        if (!project) {
            return res.status(404).json({ error: "Project not found in this workspace." });
        }
        if (!(await ensureProjectAccess(req, res, tenantId, project)))
            return;
        const task = await prisma_1.prisma.projectTask.create({
            data: {
                tenantId,
                projectId: project.id,
                title: body.title.trim(),
                description: body.description || null,
                status: body.status || "todo",
                priority: body.priority || "medium",
                assignedTo: body.assignee || null,
                dueDate: body.dueDate ? new Date(body.dueDate) : null,
            },
        });
        if (task.dueDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: task.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "project_task",
                sourceId: task.id,
                sourceUrl: `/projects?project=${task.projectId}&tab=tasks`,
                title: `Task Due: ${task.title}`,
                description: task.description || undefined,
                startDate: task.dueDate,
                dueDate: task.dueDate,
                category: "projects",
            }).catch((err) => console.warn("[Projects] Nested task create calendar sync failed:", err?.message || err));
        }
        return res.status(201).json({
            id: task.id,
            projectId: task.projectId,
            title: task.title,
            description: task.description || "",
            status: task.status,
            priority: task.priority,
            assignee: task.assignedTo || "Unassigned",
            dueDate: task.dueDate ? task.dueDate.toISOString().slice(0, 10) : "",
            createdAt: task.createdAt.toISOString(),
        });
    }
    catch (err) {
        console.error("Task POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create task" });
    }
});
// PUT /api/projects/tasks/:taskId - Update task
exports.projectsRouter.put("/tasks/:taskId", auth_1.requireAuth, (0, auth_1.requirePermission)("project.tasks.edit"), idempotency_middleware_1.enforceIdempotency, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { taskId } = req.params;
        const body = req.body;
        const dataToUpdate = {};
        if (body.title !== undefined)
            dataToUpdate.title = body.title;
        if (body.description !== undefined)
            dataToUpdate.description = body.description;
        if (body.status !== undefined)
            dataToUpdate.status = body.status;
        if (body.priority !== undefined)
            dataToUpdate.priority = body.priority;
        if (body.assignee !== undefined)
            dataToUpdate.assignedTo = body.assignee;
        if (body.dueDate !== undefined)
            dataToUpdate.dueDate = body.dueDate ? new Date(body.dueDate) : null;
        const result = await prisma_1.prisma.projectTask.updateMany({
            where: { id: taskId, tenantId },
            data: dataToUpdate,
        });
        if (result.count === 0) {
            return res.status(404).json({ error: "Task not found in this workspace." });
        }
        const updatedTask = await prisma_1.prisma.projectTask.findFirst({
            where: { id: taskId, tenantId },
        });
        if (updatedTask) {
            if (!updatedTask.dueDate) {
                await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
                    tenantId,
                    expectedSourceTenantId: updatedTask.tenantId,
                    sourceModule: "project_task",
                    sourceId: updatedTask.id,
                }).catch((err) => console.warn("[Projects] Task delete calendar sync failed:", err?.message || err));
            }
            else {
                await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                    tenantId,
                    expectedSourceTenantId: updatedTask.tenantId,
                    userId: req.user?.userId || req.user?.id || null,
                    sourceModule: "project_task",
                    sourceId: updatedTask.id,
                    sourceUrl: `/projects?project=${updatedTask.projectId}&tab=tasks`,
                    title: `Task Due: ${updatedTask.title}`,
                    description: updatedTask.description || undefined,
                    startDate: updatedTask.dueDate,
                    dueDate: updatedTask.dueDate,
                    category: "projects",
                }).catch((err) => console.warn("[Projects] Task PUT calendar sync failed:", err?.message || err));
            }
        }
        return res.json({ success: true, taskId });
    }
    catch (err) {
        console.error("Task PUT error:", err);
        return res.status(500).json({ error: err.message || "Failed to update task" });
    }
});
// DELETE /api/projects/tasks/:taskId - Delete task
exports.projectsRouter.delete("/tasks/:taskId", auth_1.requireAuth, (0, auth_1.requirePermission)("project.tasks.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { taskId } = req.params;
        const result = await prisma_1.prisma.projectTask.deleteMany({
            where: { id: taskId, tenantId },
        });
        if (result.count === 0) {
            return res.status(404).json({ error: "Task not found in this workspace." });
        }
        await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
            tenantId,
            expectedSourceTenantId: tenantId,
            sourceModule: "project_task",
            sourceId: taskId,
        }).catch((err) => console.warn("[Projects] Task DELETE calendar cleanup failed:", err?.message || err));
        return res.json({ success: true, message: "Task deleted" });
    }
    catch (err) {
        console.error("Task DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete task" });
    }
});
// -------------------------------------------------------------
// TIMESHEETS & PROJECT AUTO-INVOICE BATCH ENGINE
// -------------------------------------------------------------
// POST /api/projects/:id/generate-invoice
exports.projectsRouter.post("/:id/generate-invoice", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { hourlyRate: bodyRate, customHours, taxPercent = 18, notes = "Consulting services rendered as per approved project timesheets", dueDateDays = 30, timesheetIds: explicitTimesheetIds, } = req.body || {};
        const project = await prisma_1.prisma.project.findFirst({
            where: { id, tenantId },
            include: { tasks: true },
        });
        if (!project) {
            return res.status(404).json({ error: "Project not found in this workspace." });
        }
        if (!(await ensureProjectAccess(req, res, tenantId, project)))
            return;
        // Aggregate real approved/locked unbilled billable timesheets
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /:id/generate-invoice (timesheet) requires complete scoped set for transactional/business integrity
        const unbilledTimesheets = await prisma_1.prisma.timesheet.findMany({
            where: {
                tenantId,
                projectId: project.id,
                status: { in: ["approved", "locked"] },
                billedAt: null,
                billable: true,
                ...(Array.isArray(explicitTimesheetIds) && explicitTimesheetIds.length > 0
                    ? { id: { in: explicitTimesheetIds.map(String) } }
                    : {}),
            },
            include: {
                employee: { select: { id: true, firstName: true, lastName: true } },
            },
            orderBy: { date: "asc" },
        });
        const projectRate = Number(project.hourlyRate || 0);
        const fallbackRate = Number(bodyRate ?? (projectRate > 0 ? projectRate : 1500));
        let totalHours = 0;
        let subtotal = 0;
        if (customHours !== undefined && customHours !== null && Number(customHours) > 0) {
            totalHours = Math.round(Number(customHours) * 100) / 100;
            subtotal = Math.round(totalHours * fallbackRate * 100) / 100;
        }
        else if (unbilledTimesheets.length > 0) {
            for (const ts of unbilledTimesheets) {
                const hrs = Number(ts.hours || 0);
                if (hrs <= 0)
                    continue;
                const rate = ts.billingRate !== null && ts.billingRate !== undefined && Number(ts.billingRate) > 0
                    ? Number(ts.billingRate)
                    : fallbackRate;
                totalHours += hrs;
                subtotal += hrs * rate;
            }
            totalHours = Math.round(totalHours * 100) / 100;
            subtotal = Math.round(subtotal * 100) / 100;
        }
        else {
            return res.status(400).json({
                error: "No approved unbilled billable timesheets found for this project. Approve timesheets or pass customHours to generate an invoice.",
                code: "NO_UNBILLED_TIMESHEETS",
            });
        }
        const effectiveRate = totalHours > 0 ? Math.round((subtotal / totalHours) * 100) / 100 : fallbackRate;
        const taxAmt = Math.round(subtotal * (Number(taxPercent) / 100) * 100) / 100;
        const total = Math.round((subtotal + taxAmt) * 100) / 100;
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + Number(dueDateDays || 30));
        // Fallback warehouse
        let defaultWh = await prisma_1.prisma.warehouse.findFirst({ where: { tenantId } });
        if (!defaultWh) {
            defaultWh = await prisma_1.prisma.warehouse.create({
                data: { tenantId, name: "Consulting Operations HQ", location: "Main HQ" },
            });
        }
        // Match or create fallback service product for timesheet/milestone billing
        let serviceProduct = await prisma_1.prisma.product.findFirst({
            where: { tenantId, name: "Consulting & Professional Services" },
        });
        if (!serviceProduct) {
            serviceProduct = await prisma_1.prisma.product.findFirst({ where: { tenantId } });
        }
        if (!serviceProduct) {
            serviceProduct = await prisma_1.prisma.product.create({
                data: {
                    tenantId,
                    name: "Consulting & Professional Services",
                    sku: `SRV-${Date.now().toString().slice(-6)}`,
                    purchasePrice: 0,
                    salePrice: effectiveRate,
                    lowStockThreshold: 0,
                },
            });
        }
        // Match or create client customer (prefer linked customerId!)
        let customer = project.customerId
            ? await prisma_1.prisma.customer.findFirst({ where: { id: project.customerId, tenantId } })
            : null;
        if (!customer && project.clientName) {
            customer = await prisma_1.prisma.customer.findFirst({
                where: { tenantId, name: project.clientName },
            });
            if (!customer) {
                try {
                    customer = await prisma_1.prisma.customer.create({
                        data: {
                            tenantId,
                            name: project.clientName,
                            email: `billing@${project.clientName.toLowerCase().replace(/[^a-z0-9]/g, "")}.com`,
                        },
                    });
                }
                catch { }
            }
        }
        const count = await prisma_1.prisma.sale.count({ where: { tenantId, type: "invoice" } });
        const invoiceNo = `INV-PRJ-${Date.now().toString().slice(-4)}-${count + 1}`;
        const invoice = await prisma_1.prisma.sale.create({
            data: {
                tenantId,
                invoiceNo,
                type: "invoice",
                warehouseId: defaultWh.id,
                customerId: customer?.id || null,
                customerName: customer?.name || project.clientName || "Project Client",
                paymentStatus: "unpaid",
                subtotal,
                taxMode: "sgst_cgst",
                cgst: Math.round((taxAmt / 2) * 100) / 100,
                sgst: Math.round((taxAmt / 2) * 100) / 100,
                igst: 0,
                totalTax: taxAmt,
                total,
                paidAmount: 0,
                date: new Date(),
                dueDate,
                notes: `[Project: ${project.name} (${project.id})] ${notes}`,
                details: {
                    create: [
                        {
                            productId: serviceProduct.id,
                            productName: `${project.name} - Approved Timesheets (${totalHours} hrs @ ₹${effectiveRate.toLocaleString("en-IN")}/hr)`,
                            quantity: totalHours,
                            price: effectiveRate,
                            taxRate: Number(taxPercent),
                            taxAmount: taxAmt,
                            subtotal,
                            hsnSac: "998311",
                        },
                    ],
                },
            },
            include: { details: true },
        });
        if (unbilledTimesheets.length > 0 && !(customHours !== undefined && customHours !== null && Number(customHours) > 0)) {
            await prisma_1.prisma.timesheet.updateMany({
                where: { id: { in: unbilledTimesheets.map((t) => t.id) }, tenantId },
                data: { saleId: invoice.id, billedAt: new Date() },
            });
        }
        await (0, ledger_posting_service_1.autoPostSaleToLedger)({
            tenantId,
            saleId: invoice.id,
            invoiceNo: invoice.invoiceNo,
            total,
            subtotal,
            totalTax: taxAmt,
            paymentMode: "Credit",
            isPaid: false,
        }).catch(() => { });
        await audit_service_1.AuditService.record({
            tenantId,
            actorId: req.user?.userId || null,
            action: "project.invoice_generated",
            entityType: "Project",
            entityId: project.id,
            newValues: {
                saleId: invoice.id,
                invoiceNo: invoice.invoiceNo,
                totalHours,
                billedTimesheetCount: unbilledTimesheets.length,
                total,
            },
        }).catch(() => { });
        return res.status(201).json({
            success: true,
            id: invoice.id,
            invoiceNo: invoice.invoiceNo,
            billedTimesheetCount: unbilledTimesheets.length,
            subtotal,
            total,
            invoice: {
                id: invoice.id,
                invoiceNo: invoice.invoiceNo,
                projectName: project.name,
                clientName: invoice.customerName,
                totalHours,
                hourlyRate: effectiveRate,
                subtotal,
                tax: taxAmt,
                total,
                dueDate: invoice.dueDate,
                status: invoice.paymentStatus,
            },
            message: `Generated Invoice ${invoice.invoiceNo} from ${totalHours} approved project hours for '${project.name}'.`,
        });
    }
    catch (err) {
        console.error("Generate invoice error:", err);
        return res.status(500).json({ error: err.message || "Failed to generate project invoice" });
    }
});
// -------------------------------------------------------------
// PROJECT MILESTONES (RELATIONAL DB BACKED)
// -------------------------------------------------------------
// GET /api/projects/:id/milestones
exports.projectsRouter.get("/:id/milestones", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const milestones = await prisma_1.prisma.projectMilestone.findMany({
            where: { projectId: id, tenantId },
            orderBy: { createdAt: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(milestones.map((m) => ({
            id: m.id,
            projectId: m.projectId,
            title: m.title,
            description: m.description || "",
            cost: Number(m.cost),
            status: m.status,
            dueDate: m.dueDate ? m.dueDate.toISOString().split("T")[0] : null,
            completedAt: m.completedAt ? m.completedAt.toISOString() : null,
            createdAt: m.createdAt.toISOString(),
        })));
    }
    catch (err) {
        console.error("Milestones GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch milestones" });
    }
});
// POST /api/projects/:id/milestones
exports.projectsRouter.post("/:id/milestones", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { title, description, cost, dueDate, status } = req.body;
        if (!title) {
            return res.status(400).json({ error: "Milestone title is required" });
        }
        const project = await prisma_1.prisma.project.findFirst({
            where: { id, tenantId },
        });
        if (!project) {
            return res.status(404).json({ error: "Project not found" });
        }
        const milestone = await prisma_1.prisma.projectMilestone.create({
            data: {
                tenantId,
                projectId: id,
                title: title.trim(),
                description: description || null,
                cost: Number(cost || 0),
                dueDate: dueDate ? new Date(dueDate) : null,
                status: status || "pending",
                completedAt: status === "completed" ? new Date() : null,
            },
        });
        if (milestone.dueDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "project_milestone",
                sourceId: milestone.id,
                sourceUrl: `/projects?project=${id}&tab=overview`,
                title: `Milestone: ${milestone.title} (${project.name})`,
                description: milestone.description || `Project milestone for ${project.name}`,
                startDate: milestone.dueDate,
                dueDate: milestone.dueDate,
                category: "projects",
            }).catch(() => { });
        }
        return res.status(201).json({
            id: milestone.id,
            projectId: milestone.projectId,
            title: milestone.title,
            description: milestone.description,
            cost: Number(milestone.cost),
            status: milestone.status,
            dueDate: milestone.dueDate ? milestone.dueDate.toISOString().split("T")[0] : null,
            createdAt: milestone.createdAt.toISOString(),
        });
    }
    catch (err) {
        console.error("Milestone POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create milestone" });
    }
});
// PATCH /api/projects/:id/milestones/:mid
exports.projectsRouter.patch("/:id/milestones/:mid", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id, mid } = req.params;
        const { status, title, description, cost, dueDate } = req.body;
        const existing = await prisma_1.prisma.projectMilestone.findFirst({
            where: { id: mid, projectId: id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Milestone not found" });
        }
        const dataToUpdate = {};
        if (status !== undefined) {
            dataToUpdate.status = status;
            if (status === "completed") {
                dataToUpdate.completedAt = new Date();
            }
            else {
                dataToUpdate.completedAt = null;
            }
        }
        if (title !== undefined)
            dataToUpdate.title = title;
        if (description !== undefined)
            dataToUpdate.description = description;
        if (cost !== undefined)
            dataToUpdate.cost = Number(cost);
        if (dueDate !== undefined)
            dataToUpdate.dueDate = dueDate ? new Date(dueDate) : null;
        const updated = await prisma_1.prisma.projectMilestone.update({
            where: { id: mid },
            data: dataToUpdate,
        });
        if (dueDate !== undefined || title !== undefined || description !== undefined || status !== undefined) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: updated.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "project_milestone",
                sourceId: updated.id,
                sourceUrl: `/projects?project=${id}&tab=overview`,
                title: `Milestone: ${updated.title}`,
                description: updated.description || undefined,
                startDate: updated.dueDate,
                dueDate: updated.dueDate,
                category: "projects",
            }).catch((err) => console.warn("[Projects] Milestone update calendar sync failed:", err?.message || err));
        }
        if (status === "completed" && existing.status !== "completed") {
            // @bounded-exception: mutation-batch-or-cascade — Internal PATCH /:id/milestones/:mid (projectMember) requires complete scoped set for transactional/business integrity
            const members = await prisma_1.prisma.projectMember.findMany({
                where: { tenantId, projectId: id, accessLevel: { not: "no_access" } },
                select: { userId: true },
            });
            const recipientIds = members.map((m) => String(m.userId || "")).filter(Boolean);
            if (recipientIds.length > 0) {
                await ecosystem_dispatch_service_1.EcosystemDispatchService.dispatch({
                    tenantId,
                    userIds: recipientIds,
                    eventKey: "project.milestone_completed",
                    title: `Milestone Completed: ${updated.title}`,
                    message: `Milestone "${updated.title}" has been marked completed.`,
                    module: "PROJECTS",
                    actionUrl: `/projects?project=${id}&tab=overview`,
                    entityTitle: updated.title,
                    emailTemplateId: "project-milestone-completed",
                    whatsappEventKey: "project.milestone_completed",
                }).catch(() => { });
            }
        }
        // Update project progress percentage based on completed milestones
        // @bounded-exception: mutation-batch-or-cascade — Internal PATCH /:id/milestones/:mid (projectMilestone) requires complete scoped set for transactional/business integrity
        const allMilestones = await prisma_1.prisma.projectMilestone.findMany({
            where: { projectId: id, tenantId },
        });
        if (allMilestones.length > 0) {
            const completed = allMilestones.filter((m) => m.status === "completed").length;
            const progress = Math.round((completed / allMilestones.length) * 100);
            await prisma_1.prisma.project.update({
                where: { id },
                data: { progress },
            });
        }
        return res.json({ success: true, milestone: updated });
    }
    catch (err) {
        console.error("Milestone PATCH error:", err);
        return res.status(500).json({ error: err.message || "Failed to update milestone" });
    }
});
// DELETE /api/projects/:id/milestones/:mid
exports.projectsRouter.delete("/:id/milestones/:mid", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id, mid } = req.params;
        const existing = await prisma_1.prisma.projectMilestone.findFirst({
            where: { id: mid, projectId: id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Milestone not found" });
        }
        await prisma_1.prisma.projectMilestone.delete({ where: { id: mid } });
        await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
            tenantId,
            sourceModule: "project_milestone",
            sourceId: mid,
        }).catch(() => { });
        return res.json({ success: true, message: "Milestone deleted" });
    }
    catch (err) {
        console.error("Milestone DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete milestone" });
    }
});
// POST /api/projects/:id/milestones/:mid/create-invoice - Bridge Project Milestone into Finance Invoice & GL
exports.projectsRouter.post("/:id/milestones/:mid/create-invoice", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id, mid } = req.params;
        const [project, milestone] = await Promise.all([
            prisma_1.prisma.project.findFirst({ where: { id, tenantId } }),
            prisma_1.prisma.projectMilestone.findFirst({ where: { id: mid, projectId: id, tenantId } }),
        ]);
        if (!project || !milestone) {
            return res.status(404).json({ error: "Project or milestone not found" });
        }
        if (milestone.saleId || milestone.invoicedAt) {
            return res.status(409).json({
                error: `Milestone "${milestone.title}" has already been invoiced.`,
                code: "MILESTONE_ALREADY_INVOICED",
                saleId: milestone.saleId,
            });
        }
        const subtotal = Number(req.body?.amount ?? milestone.cost ?? project.budget ?? 0);
        if (subtotal <= 0) {
            return res.status(400).json({ error: "Milestone cost or billing amount must be greater than 0." });
        }
        const taxPercent = Number(req.body?.taxPercent ?? 18);
        const taxAmt = Math.round(subtotal * (taxPercent / 100) * 100) / 100;
        const total = Math.round((subtotal + taxAmt) * 100) / 100;
        let customer = project.customerId
            ? await prisma_1.prisma.customer.findFirst({ where: { id: project.customerId, tenantId } })
            : null;
        if (!customer && project.clientName) {
            customer = await prisma_1.prisma.customer.findFirst({ where: { tenantId, name: project.clientName } });
        }
        const count = await prisma_1.prisma.sale.count({ where: { tenantId } });
        const invoiceNo = `PRJ-INV-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;
        const sale = await prisma_1.prisma.sale.create({
            data: {
                tenantId,
                invoiceNo,
                type: "invoice",
                customerId: customer?.id || null,
                customerName: customer?.name || project.clientName || `${project.name} Client`,
                subtotal,
                taxMode: taxAmt > 0 ? "sgst_cgst" : "none",
                cgst: Math.round((taxAmt / 2) * 100) / 100,
                sgst: Math.round((taxAmt / 2) * 100) / 100,
                igst: 0,
                totalTax: taxAmt,
                total,
                paidAmount: 0,
                paymentStatus: "unpaid",
                notes: `Milestone billing for ${project.name} (${project.id}): ${milestone.title}`,
            },
        });
        await prisma_1.prisma.projectMilestone.update({
            where: { id: milestone.id },
            data: {
                saleId: sale.id,
                invoicedAt: new Date(),
            },
        }).catch(() => { });
        await (0, ledger_posting_service_1.autoPostSaleToLedger)({
            tenantId,
            saleId: sale.id,
            invoiceNo: sale.invoiceNo,
            total,
            subtotal,
            totalTax: taxAmt,
            paymentMode: "Credit",
            isPaid: false,
        }).catch(() => { });
        await audit_service_1.AuditService.record({
            tenantId,
            actorId: req.user?.userId || null,
            action: "project.milestone_invoiced",
            entityType: "ProjectMilestone",
            entityId: milestone.id,
            newValues: { projectId: project.id, saleId: sale.id, invoiceNo: sale.invoiceNo, subtotal, total },
        }).catch(() => { });
        return res.status(201).json({
            success: true,
            message: `Created invoice ${sale.invoiceNo} for milestone "${milestone.title}".`,
            saleId: sale.id,
            invoiceNo: sale.invoiceNo,
            subtotal,
            tax: taxAmt,
            amount: total,
        });
    }
    catch (err) {
        console.error("Milestone create invoice error:", err);
        return res.status(500).json({ error: err.message || "Failed to generate milestone invoice" });
    }
});
// (Teams Hub routes moved above GET /:id to prevent route shadowing)
// PATCH /api/projects/:id - Update project progress cleanly
exports.projectsRouter.patch("/:id", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const progress = req.body?.progress !== undefined ? Math.max(0, Math.min(100, Number(req.body.progress))) : undefined;
        if (progress !== undefined) {
            await prisma_1.prisma.project
                .updateMany({
                where: { id, tenantId },
                data: { progress },
            })
                .catch(() => { });
            const teams = await loadTenantTeams(tenantId);
            const updatedTeams = teams.map((t) => ({
                ...t,
                projects: Array.isArray(t.projects)
                    ? t.projects.map((p) => (p.id === id ? { ...p, progress } : p))
                    : [],
            }));
            await saveTenantTeams(tenantId, updatedTeams);
        }
        return res.json({ success: true, projectId: id, progress });
    }
    catch (err) {
        console.error("PATCH /projects/:id error:", err);
        return res.status(500).json({ error: err.message || "Failed to update project" });
    }
});
// PATCH /api/projects/:id/archive - Archive or unarchive project cleanly
exports.projectsRouter.patch("/:id/archive", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const nextArchived = req.body?.isArchived !== undefined ? Boolean(req.body.isArchived) : true;
        const result = await prisma_1.prisma.project.updateMany({
            where: { id, tenantId },
            data: { isArchived: nextArchived },
        });
        if (result.count === 0) {
            return res.status(404).json({ error: "Project not found in this workspace." });
        }
        if (nextArchived) {
            const teams = await loadTenantTeams(tenantId);
            const updatedTeams = teams.map((t) => ({
                ...t,
                projects: Array.isArray(t.projects) ? t.projects.filter((p) => p.id !== id) : [],
            }));
            await saveTenantTeams(tenantId, updatedTeams);
            await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: tenantId,
                sourceModule: "project_deadline",
                sourceId: id,
            }).catch((err) => console.warn("[Projects] Archive calendar cleanup failed:", err?.message || err));
        }
        else {
            const restored = await prisma_1.prisma.project.findFirst({ where: { id, tenantId } });
            if (restored?.dueDate && !restored.isDeleted) {
                await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                    tenantId,
                    expectedSourceTenantId: restored.tenantId,
                    userId: req.user?.userId || req.user?.id || null,
                    sourceModule: "project_deadline",
                    sourceId: restored.id,
                    sourceUrl: `/projects?project=${restored.id}&tab=overview`,
                    title: `Project Deadline: ${restored.name}`,
                    description: restored.description || undefined,
                    startDate: restored.dueDate,
                    dueDate: restored.dueDate,
                    category: "projects",
                }).catch((err) => console.warn("[Projects] Unarchive calendar re-sync failed:", err?.message || err));
            }
        }
        return res.json({
            success: true,
            message: nextArchived ? "Project archived" : "Project restored from archive",
            projectId: id,
            isArchived: nextArchived,
        });
    }
    catch (err) {
        console.error("PATCH /projects/:id/archive error:", err);
        return res.status(500).json({ error: err.message || "Failed to archive project" });
    }
});
// POST /api/projects/:id/send-update - Send project status/milestone update via Hybrid Mail
exports.projectsRouter.post("/:id/send-update", auth_1.requireAuth, (0, auth_1.requirePermission)("project.projects.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { email, to, cc, subject, message, text, requestedSenderId, senderId } = req.body || {};
        const project = await prisma_1.prisma.project.findFirst({ where: { id, tenantId } }).catch(() => null);
        if (!project) {
            return res.status(404).json({ error: "Project not found in this workspace." });
        }
        const hasAccess = await ensureProjectAccess(req, res, tenantId, project);
        if (!hasAccess)
            return;
        const recipient = String(to || email || "").trim();
        if (!recipient || !recipient.includes("@")) {
            return res.status(400).json({ error: "A valid recipient email address is required.", code: "RECIPIENT_REQUIRED" });
        }
        const bodyText = String(message || text || "").trim() ||
            `Project update for "${project.name}" (Progress: ${Number(project.progress || 0)}%).`;
        const escaped = bodyText.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] || c)).replace(/\n/g, "<br/>");
        const mailResult = await (0, mail_delivery_service_1.sendMail)({
            tenantId,
            userId: req.user?.userId || req.user?.id || null,
            actorEmail: req.user?.email || null,
            roles: req.user?.roles || [],
            isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
            sourceModule: "projects",
            sourceResourceId: project.id,
            to: recipient,
            cc: cc || undefined,
            subject: String(subject || `Project Update: ${project.name}`).trim(),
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
        return res.status(502).json({ success: false, error: err?.message || "Failed to send project update email." });
    }
});
