"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.userEmailFeaturesRouter = void 0;
const express_1 = require("express");
const archiver_1 = __importDefault(require("archiver"));
const prisma_1 = require("../prisma");
const mail_entitlement_service_1 = require("../services/email/mail-entitlement.service");
const user_email_crypto_service_1 = require("../services/email/user-email-crypto.service");
const user_mail_client_service_1 = require("../services/email/user-mail-client.service");
const mail_oauth_service_1 = require("../services/email/mail-oauth.service");
const mail_cache_service_1 = require("../services/email/mail-cache.service");
const mail_rules_and_search_service_1 = require("../services/email/mail-rules-and-search.service");
const mail_background_worker_service_1 = require("../services/email/mail-background-worker.service");
const pagination_1 = require("../lib/pagination");
exports.userEmailFeaturesRouter = (0, express_1.Router)();
function sendFeatureAdapterFailure(res, failure, fallbackMessage) {
    const upstreamStatus = Number(failure?.upstreamStatus || failure?.graphError?.status || 0) || undefined;
    const requiresReauth = Boolean(failure?.requiresReauth || failure?.graphError?.requiresReauth);
    const authExpired = Boolean(failure?.authExpired || failure?.graphError?.authExpired);
    const accountStatus = failure?.accountStatus ||
        failure?.status ||
        failure?.graphError?.classification ||
        (requiresReauth ? "REAUTH_REQUIRED" : authExpired ? "AUTH_EXPIRED" : "SYNC_FAILED");
    const code = String(failure?.code ||
        (accountStatus === "REAUTH_REQUIRED" || requiresReauth
            ? "MAIL_REAUTH_REQUIRED"
            : accountStatus === "AUTH_EXPIRED" || authExpired
                ? "MAIL_AUTH_EXPIRED"
                : upstreamStatus === 401
                    ? "MAIL_GRAPH_UNAUTHORIZED"
                    : "MAIL_SYNC_FAILED"));
    const httpStatus = requiresReauth || authExpired || upstreamStatus === 401 || upstreamStatus === 403 ? 424 : 502;
    return res.status(httpStatus).json({
        success: false,
        code,
        accountStatus,
        upstreamStatus,
        requiresReauth,
        authExpired,
        error: failure?.error || failure?.message || fallbackMessage,
    });
}
async function resolveOwnedEntitledAccount(req, res, accountId) {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    if (!userId || !tenantId) {
        res.status(401).json({ error: "Unauthorized user or workspace context" });
        return null;
    }
    const acc = await prisma_1.prisma.userEmailAccount.findFirst({
        where: { id: accountId, userId, tenantId },
    });
    if (!acc) {
        res.status(404).json({ error: "Email account not found" });
        return null;
    }
    const isSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
    const entitlement = await (0, mail_entitlement_service_1.checkAccountMailboxEntitlement)(tenantId, acc, isSuperAdmin);
    if (!entitlement.entitled) {
        res.status(403).json({
            error: entitlement.reason ||
                `An active mail add-on ('${entitlement.requiredAddon}') is required for this mailbox.`,
            code: "ADDON_NOT_ENTITLED",
            requiredAddon: entitlement.requiredAddon,
        });
        return null;
    }
    return { acc, userId, tenantId };
}
/* --------------------------------------------------------------------------
 * ACCOUNT-AGNOSTIC ROUTES (LABELS, TEMPLATES, CONTACTS, AUTOCOMPLETE, SYNC)
 * -------------------------------------------------------------------------- */
exports.userEmailFeaturesRouter.get("/labels", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const labels = await prisma_1.prisma.userEmailLabel.findMany({
            where: { userId, tenantId },
            orderBy: [{ name: "asc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ labels });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load labels" });
    }
});
exports.userEmailFeaturesRouter.post("/labels", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const name = String(req.body?.name || "").trim().slice(0, 80);
        const color = String(req.body?.color || "#6366f1").trim().slice(0, 20);
        if (!name)
            return res.status(400).json({ error: "Label name is required" });
        const label = await prisma_1.prisma.userEmailLabel.create({
            data: { userId, tenantId, name, color },
        });
        return res.status(201).json({ label });
    }
    catch (err) {
        if (err?.code === "P2002") {
            return res.status(409).json({ error: "A label with that name already exists." });
        }
        return res.status(500).json({ error: err.message || "Failed to create label" });
    }
});
exports.userEmailFeaturesRouter.patch("/labels/:labelId", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const existing = await prisma_1.prisma.userEmailLabel.findFirst({
            where: { id: req.params.labelId, userId, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Label not found" });
        const label = await prisma_1.prisma.userEmailLabel.update({
            where: { id: existing.id },
            data: {
                ...(req.body?.name ? { name: String(req.body.name).trim().slice(0, 80) } : {}),
                ...(req.body?.color ? { color: String(req.body.color).trim().slice(0, 20) } : {}),
            },
        });
        return res.json({ label });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update label" });
    }
});
exports.userEmailFeaturesRouter.delete("/labels/:labelId", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const existing = await prisma_1.prisma.userEmailLabel.findFirst({
            where: { id: req.params.labelId, userId, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Label not found" });
        await prisma_1.prisma.userEmailLabel.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete label" });
    }
});
exports.userEmailFeaturesRouter.get("/templates", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const templates = await prisma_1.prisma.userEmailTemplate.findMany({
            where: { tenantId, userId },
            orderBy: [{ updatedAt: "desc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ templates });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load templates" });
    }
});
exports.userEmailFeaturesRouter.post("/templates", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const name = String(req.body?.name || "").trim().slice(0, 120);
        if (!name)
            return res.status(400).json({ error: "Template name is required" });
        const template = await prisma_1.prisma.userEmailTemplate.create({
            data: {
                userId,
                tenantId,
                name,
                subject: String(req.body?.subject || "(No Subject)").slice(0, 255),
                htmlBody: String(req.body?.htmlBody || req.body?.bodyHtml || req.body?.body || ""),
                category: String(req.body?.category || "General").slice(0, 60),
            },
        });
        return res.status(201).json({ template });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create template" });
    }
});
exports.userEmailFeaturesRouter.patch("/templates/:templateId", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const existing = await prisma_1.prisma.userEmailTemplate.findFirst({
            where: { id: req.params.templateId, userId, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Template not found" });
        const template = await prisma_1.prisma.userEmailTemplate.update({
            where: { id: existing.id },
            data: {
                ...(req.body?.name !== undefined ? { name: String(req.body.name).trim().slice(0, 120) } : {}),
                ...(req.body?.subject !== undefined ? { subject: String(req.body.subject || "(No Subject)").slice(0, 255) } : {}),
                ...(req.body?.htmlBody !== undefined || req.body?.bodyHtml !== undefined
                    ? { htmlBody: String(req.body?.htmlBody ?? req.body?.bodyHtml ?? "") }
                    : {}),
                ...(req.body?.category !== undefined ? { category: String(req.body.category || "General").slice(0, 60) } : {}),
            },
        });
        return res.json({ template });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update template" });
    }
});
exports.userEmailFeaturesRouter.delete("/templates/:templateId", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const existing = await prisma_1.prisma.userEmailTemplate.findFirst({
            where: { id: req.params.templateId, userId, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Template not found" });
        await prisma_1.prisma.userEmailTemplate.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete template" });
    }
});
exports.userEmailFeaturesRouter.get("/contacts", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const q = String(req.query.q || "").trim();
        const groupName = String(req.query.group || "").trim();
        const contacts = await prisma_1.prisma.userEmailContact.findMany({
            where: {
                userId,
                tenantId,
                ...(groupName ? { groupName } : {}),
                ...(q
                    ? {
                        OR: [
                            { name: { contains: q, mode: "insensitive" } },
                            { email: { contains: q, mode: "insensitive" } },
                            { company: { contains: q, mode: "insensitive" } },
                        ],
                    }
                    : {}),
            },
            orderBy: [{ name: "asc" }],
            take: 200,
        });
        return res.json({ contacts });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load email contacts" });
    }
});
exports.userEmailFeaturesRouter.post("/contacts", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const email = String(req.body?.email || "").trim().toLowerCase();
        const name = String(req.body?.name || email.split("@")[0] || "").trim().slice(0, 120);
        if (!email || !email.includes("@"))
            return res.status(400).json({ error: "Valid contact email is required" });
        const contact = await prisma_1.prisma.userEmailContact.upsert({
            where: { userId_tenantId_email: { userId, tenantId, email } },
            create: {
                userId,
                tenantId,
                name: name || email,
                email,
                phone: req.body?.phone ? String(req.body.phone).slice(0, 60) : null,
                company: req.body?.company ? String(req.body.company).slice(0, 160) : null,
                jobTitle: req.body?.jobTitle || req.body?.roleTitle ? String(req.body.jobTitle || req.body.roleTitle).slice(0, 120) : null,
                groupName: req.body?.groupName ? String(req.body.groupName).slice(0, 80) : null,
                notes: req.body?.notes ? String(req.body.notes).slice(0, 1000) : null,
            },
            update: {
                name: name || email,
                ...(req.body?.phone !== undefined ? { phone: req.body.phone ? String(req.body.phone).slice(0, 60) : null } : {}),
                ...(req.body?.company !== undefined ? { company: req.body.company ? String(req.body.company).slice(0, 160) : null } : {}),
                ...(req.body?.jobTitle !== undefined || req.body?.roleTitle !== undefined
                    ? { jobTitle: req.body.jobTitle || req.body.roleTitle ? String(req.body.jobTitle || req.body.roleTitle).slice(0, 120) : null }
                    : {}),
                ...(req.body?.groupName !== undefined ? { groupName: req.body.groupName ? String(req.body.groupName).slice(0, 80) : null } : {}),
                ...(req.body?.notes !== undefined ? { notes: req.body.notes ? String(req.body.notes).slice(0, 1000) : null } : {}),
            },
        });
        return res.status(201).json({ contact });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save contact" });
    }
});
exports.userEmailFeaturesRouter.patch("/contacts/:contactId", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const existing = await prisma_1.prisma.userEmailContact.findFirst({
            where: { id: req.params.contactId, userId, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Contact not found" });
        const contact = await prisma_1.prisma.userEmailContact.update({
            where: { id: existing.id },
            data: {
                ...(req.body?.name ? { name: String(req.body.name).trim().slice(0, 120) } : {}),
                ...(req.body?.email ? { email: String(req.body.email).trim().toLowerCase() } : {}),
                ...(req.body?.phone !== undefined ? { phone: req.body.phone ? String(req.body.phone).slice(0, 60) : null } : {}),
                ...(req.body?.company !== undefined ? { company: req.body.company ? String(req.body.company).slice(0, 160) : null } : {}),
                ...(req.body?.jobTitle !== undefined || req.body?.roleTitle !== undefined
                    ? { jobTitle: req.body.jobTitle || req.body.roleTitle ? String(req.body.jobTitle || req.body.roleTitle).slice(0, 120) : null }
                    : {}),
                ...(req.body?.groupName !== undefined ? { groupName: req.body.groupName ? String(req.body.groupName).slice(0, 80) : null } : {}),
                ...(req.body?.notes !== undefined ? { notes: req.body.notes ? String(req.body.notes).slice(0, 1000) : null } : {}),
            },
        });
        return res.json({ contact });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update contact" });
    }
});
exports.userEmailFeaturesRouter.delete("/contacts/:contactId", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const existing = await prisma_1.prisma.userEmailContact.findFirst({
            where: { id: req.params.contactId, userId, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Contact not found" });
        await prisma_1.prisma.userEmailContact.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete contact" });
    }
});
/**
 * GET /api/user/email-accounts/autocomplete-recipients?q=...
 * Merges Personal Email Contacts + Org Employees + CRM Contacts + Customers safely inside tenant context.
 */
exports.userEmailFeaturesRouter.get("/autocomplete-recipients", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const q = String(req.query.q || "").trim();
        const [personal, employees, crmContacts, customers] = await Promise.all([
            prisma_1.prisma.userEmailContact
                .findMany({
                where: {
                    userId,
                    tenantId,
                    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
                },
                take: 10,
                orderBy: { name: "asc" },
            })
                .catch(() => []),
            prisma_1.prisma.employee
                .findMany({
                where: {
                    tenantId,
                    status: "active",
                    ...(q
                        ? {
                            OR: [
                                { firstName: { contains: q, mode: "insensitive" } },
                                { lastName: { contains: q, mode: "insensitive" } },
                                { email: { contains: q, mode: "insensitive" } },
                            ],
                        }
                        : {}),
                },
                select: { id: true, firstName: true, lastName: true, email: true, position: true },
                take: 10,
            })
                .catch(() => []),
            prisma_1.prisma.crmContact
                .findMany({
                where: {
                    tenantId,
                    email: { not: null },
                    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
                },
                select: { id: true, name: true, email: true, company: true, role: true },
                take: 10,
            })
                .catch(() => []),
            prisma_1.prisma.customer
                .findMany({
                where: {
                    tenantId,
                    email: { not: null },
                    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
                },
                select: { id: true, name: true, email: true },
                take: 8,
            })
                .catch(() => []),
        ]);
        const dedup = new Map();
        for (const c of personal) {
            const k = c.email.toLowerCase();
            dedup.set(k, { email: k, name: c.name, source: "Contact", subtitle: c.company || c.groupName || undefined });
        }
        for (const e of employees) {
            if (!e.email)
                continue;
            const k = e.email.toLowerCase();
            if (!dedup.has(k)) {
                dedup.set(k, {
                    email: k,
                    name: `${e.firstName} ${e.lastName}`.trim(),
                    source: "Employee",
                    subtitle: e.position || undefined,
                });
            }
        }
        for (const c of crmContacts) {
            if (!c.email)
                continue;
            const k = c.email.toLowerCase();
            if (!dedup.has(k)) {
                dedup.set(k, { email: k, name: c.name, source: "CRM", subtitle: c.company || c.role || undefined });
            }
        }
        for (const c of customers) {
            if (!c.email)
                continue;
            const k = c.email.toLowerCase();
            if (!dedup.has(k)) {
                dedup.set(k, { email: k, name: c.name, source: "Customer" });
            }
        }
        return res.json({ recipients: Array.from(dedup.values()).slice(0, 25) });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to search recipients" });
    }
});
function resolvePortalUrlsForEntity(req, entityType, entityId, extra) {
    const roles = [
        ...(req.user?.roles || []),
        String(req.user?.workspaceRole || ""),
    ].map((r) => String(r).toLowerCase().trim().replace(/[-_ ]/g, ""));
    const isTenantAdmin = roles.some((r) => ["tenantadmin", "workspaceadmin", "admin", "owner"].includes(r));
    const isHr = roles.some((r) => ["hradmin", "hrmanager", "hradministrator", "hr"].includes(r));
    const isProjectManager = roles.some((r) => ["projectadmin", "projectmanager"].includes(r));
    const todoPrefix = isTenantAdmin ? "/tenant" : isHr ? "/hr" : "/me";
    const calendarPrefix = isTenantAdmin ? "/tenant" : isHr ? "/hr" : "/me";
    const projectsBase = isTenantAdmin || isHr || isProjectManager ? "/projects" : "/me/projects";
    switch (entityType) {
        case "todo":
            return `${todoPrefix}/todo?taskId=${encodeURIComponent(entityId)}`;
        case "project":
            return `${projectsBase}?project=${encodeURIComponent(entityId)}`;
        case "project_task":
            if (extra?.projectId) {
                return `${projectsBase}?project=${encodeURIComponent(extra.projectId)}&tab=tasks&taskId=${encodeURIComponent(entityId)}`;
            }
            return `${projectsBase}?tab=tasks&taskId=${encodeURIComponent(entityId)}`;
        case "crm_lead":
            return `/leads?highlight=${encodeURIComponent(entityId)}`;
        case "crm_contact":
            return `/contacts?highlight=${encodeURIComponent(entityId)}`;
        case "crm_deal":
            return `/deals?highlight=${encodeURIComponent(entityId)}`;
        case "calendar_event":
            return `${calendarPrefix}/calendar?eventId=${encodeURIComponent(entityId)}`;
        default:
            return `${todoPrefix}/todo`;
    }
}
async function hydrateEntityLinksForCaller(req, tenantId, links) {
    if (!Array.isArray(links) || links.length === 0)
        return [];
    const todoIds = links.filter((l) => l.entityType === "todo").map((l) => l.entityId);
    const projectIds = links.filter((l) => l.entityType === "project").map((l) => l.entityId);
    const projectTaskIds = links.filter((l) => l.entityType === "project_task").map((l) => l.entityId);
    const leadIds = links.filter((l) => l.entityType === "crm_lead").map((l) => l.entityId);
    const contactIds = links.filter((l) => l.entityType === "crm_contact").map((l) => l.entityId);
    const dealIds = links.filter((l) => l.entityType === "crm_deal").map((l) => l.entityId);
    const eventIds = links.filter((l) => l.entityType === "calendar_event").map((l) => l.entityId);
    const [todos, projects, projectTasks, leads, contacts, deals, events] = await Promise.all([
        todoIds.length > 0
            // @bounded-exception: internal-service-helper — Internal FN hydrateEntityLinksForCaller (workspaceTodo) requires complete scoped set for transactional/business integrity
            ? prisma_1.rawPrisma.workspaceTodo.findMany({
                where: { tenantId, id: { in: todoIds } },
                select: { id: true, title: true, completed: true, priority: true, dueDate: true, tag: true, userId: true },
            })
            : Promise.resolve([]),
        projectIds.length > 0
            // @bounded-exception: internal-service-helper — Internal FN hydrateEntityLinksForCaller (project) requires complete scoped set for transactional/business integrity
            ? prisma_1.rawPrisma.project.findMany({
                where: { tenantId, id: { in: projectIds } },
                select: { id: true, name: true, status: true, priority: true, healthStatus: true, progress: true, dueDate: true },
            })
            : Promise.resolve([]),
        projectTaskIds.length > 0
            // @bounded-exception: internal-service-helper — Internal FN hydrateEntityLinksForCaller (projectTask) requires complete scoped set for transactional/business integrity
            ? prisma_1.rawPrisma.projectTask.findMany({
                where: { tenantId, id: { in: projectTaskIds } },
                select: { id: true, projectId: true, taskKey: true, title: true, status: true, priority: true, assignedTo: true, assignees: true, dueDate: true },
            })
            : Promise.resolve([]),
        leadIds.length > 0
            // @bounded-exception: internal-service-helper — Internal FN hydrateEntityLinksForCaller (crmLead) requires complete scoped set for transactional/business integrity
            ? prisma_1.rawPrisma.crmLead.findMany({
                where: { tenantId, id: { in: leadIds } },
                select: { id: true, title: true, contactName: true, email: true, company: true, stage: true, priority: true, value: true, assignedTo: true },
            })
            : Promise.resolve([]),
        contactIds.length > 0
            // @bounded-exception: internal-service-helper — Internal FN hydrateEntityLinksForCaller (crmContact) requires complete scoped set for transactional/business integrity
            ? prisma_1.rawPrisma.crmContact.findMany({
                where: { tenantId, id: { in: contactIds } },
                select: { id: true, name: true, email: true, company: true, status: true, owner: true },
            })
            : Promise.resolve([]),
        dealIds.length > 0
            // @bounded-exception: internal-service-helper — Internal FN hydrateEntityLinksForCaller (crmDeal) requires complete scoped set for transactional/business integrity
            ? prisma_1.rawPrisma.crmDeal.findMany({
                where: { tenantId, id: { in: dealIds } },
                select: { id: true, name: true, customer: true, stage: true, status: true, value: true, owner: true, pipelineId: true },
            })
            : Promise.resolve([]),
        eventIds.length > 0
            // @bounded-exception: internal-service-helper — Internal FN hydrateEntityLinksForCaller (calendarEvent) requires complete scoped set for transactional/business integrity
            ? prisma_1.rawPrisma.calendarEvent.findMany({
                where: { tenantId, id: { in: eventIds } },
                select: { id: true, title: true, startDate: true, endDate: true, status: true, location: true, meetingLink: true },
            })
            : Promise.resolve([]),
    ]);
    const todoMap = new Map(todos.map((t) => [t.id, t]));
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const projectTaskMap = new Map(projectTasks.map((t) => [t.id, t]));
    const leadMap = new Map(leads.map((l) => [l.id, l]));
    const contactMap = new Map(contacts.map((c) => [c.id, c]));
    const dealMap = new Map(deals.map((d) => [d.id, d]));
    const eventMap = new Map(events.map((e) => [e.id, e]));
    return links.map((l) => {
        let hydrated = { exists: false, resolvedUrl: resolvePortalUrlsForEntity(req, l.entityType, l.entityId) };
        if (l.entityType === "todo") {
            const rec = todoMap.get(l.entityId);
            if (rec) {
                hydrated = {
                    exists: true,
                    title: rec.title,
                    status: rec.completed ? "Completed" : "Open",
                    completed: Boolean(rec.completed),
                    priority: rec.priority,
                    dueDate: rec.dueDate,
                    tag: rec.tag,
                    resolvedUrl: resolvePortalUrlsForEntity(req, "todo", rec.id),
                };
            }
        }
        else if (l.entityType === "project") {
            const rec = projectMap.get(l.entityId);
            if (rec) {
                hydrated = {
                    exists: true,
                    title: rec.name,
                    status: rec.status,
                    priority: rec.priority,
                    healthStatus: rec.healthStatus,
                    progress: rec.progress,
                    dueDate: rec.dueDate,
                    resolvedUrl: resolvePortalUrlsForEntity(req, "project", rec.id),
                };
            }
        }
        else if (l.entityType === "project_task") {
            const rec = projectTaskMap.get(l.entityId);
            if (rec) {
                const assignees = Array.isArray(rec.assignees) ? rec.assignees : [];
                hydrated = {
                    exists: true,
                    title: rec.title,
                    taskKey: rec.taskKey,
                    projectId: rec.projectId,
                    status: rec.status,
                    priority: rec.priority,
                    assignee: assignees.map((a) => a?.name || a?.email).filter(Boolean).join(", ") || rec.assignedTo || null,
                    dueDate: rec.dueDate,
                    resolvedUrl: resolvePortalUrlsForEntity(req, "project_task", rec.id, { projectId: rec.projectId }),
                };
            }
        }
        else if (l.entityType === "crm_lead") {
            const rec = leadMap.get(l.entityId);
            if (rec) {
                hydrated = {
                    exists: true,
                    title: rec.title || rec.contactName,
                    status: rec.stage,
                    priority: rec.priority,
                    company: rec.company,
                    value: Number(rec.value || 0),
                    assignee: rec.assignedTo || null,
                    resolvedUrl: resolvePortalUrlsForEntity(req, "crm_lead", rec.id),
                };
            }
        }
        else if (l.entityType === "crm_contact") {
            const rec = contactMap.get(l.entityId);
            if (rec) {
                hydrated = {
                    exists: true,
                    title: rec.name,
                    status: rec.status,
                    email: rec.email,
                    company: rec.company,
                    assignee: rec.owner || null,
                    resolvedUrl: resolvePortalUrlsForEntity(req, "crm_contact", rec.id),
                };
            }
        }
        else if (l.entityType === "crm_deal") {
            const rec = dealMap.get(l.entityId);
            if (rec) {
                hydrated = {
                    exists: true,
                    title: rec.name,
                    status: `${rec.stage}${rec.status ? ` (${rec.status})` : ""}`,
                    value: Number(rec.value || 0),
                    assignee: rec.owner || null,
                    resolvedUrl: resolvePortalUrlsForEntity(req, "crm_deal", rec.id),
                };
            }
        }
        else if (l.entityType === "calendar_event") {
            const rec = eventMap.get(l.entityId);
            if (rec) {
                hydrated = {
                    exists: true,
                    title: rec.title,
                    status: rec.status || "confirmed",
                    startDate: rec.startDate,
                    endDate: rec.endDate,
                    location: rec.location,
                    meetingLink: rec.meetingLink,
                    resolvedUrl: resolvePortalUrlsForEntity(req, "calendar_event", rec.id),
                };
            }
        }
        return {
            ...l,
            resolvedUrl: hydrated.resolvedUrl,
            hydrated,
        };
    });
}
// Query linked emails for any workspace entity (CRM, Project, Task, Calendar) for two-way email history
exports.userEmailFeaturesRouter.get("/entity-links", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const entityType = req.query.entityType ? String(req.query.entityType).trim() : undefined;
        const entityId = req.query.entityId ? String(req.query.entityId).trim() : undefined;
        const links = await prisma_1.prisma.userEmailEntityLink.findMany({
            where: {
                tenantId,
                userId,
                ...(entityType ? { entityType } : {}),
                ...(entityId ? { entityId } : {}),
            },
            orderBy: { createdAt: "desc" },
            take: 100,
        });
        const enriched = links.map((l) => ({
            ...l,
            emailUrl: `/email?accountId=${encodeURIComponent(l.accountId)}&messageUid=${encodeURIComponent(l.externalMessageId)}`,
        }));
        return res.json({ links: enriched });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load entity email links" });
    }
});
exports.userEmailFeaturesRouter.post("/sync-all", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId)
            return res.status(401).json({ error: "Unauthorized" });
        const accounts = await prisma_1.prisma.userEmailAccount.findMany({
            where: { userId, tenantId, status: "CONNECTED" },
            take: 10,
        });
        const results = [];
        for (const acc of accounts) {
            const r = await mail_background_worker_service_1.MailBackgroundWorker.syncSingleAccount({ ...acc, _forceManualSync: true });
            results.push({ accountId: acc.id, email: acc.email, ...r });
        }
        return res.json({ success: true, syncedCount: results.length, results });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to trigger background sync" });
    }
});
/* --------------------------------------------------------------------------
 * ACCOUNT-SCOPED ROUTES (SUMMARY, THREADING, ZIP, SNOOZE, LINKS, DRAFTS, SCHEDULE, FOLDERS, RULES, SIGNATURES, PREFS, AI)
 * -------------------------------------------------------------------------- */
exports.userEmailFeaturesRouter.get("/:id/summary", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const { acc, userId, tenantId } = ctx;
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const [folderUnreadGroups, folderTotalGroups, categoryGroups, starredCount, importantCount, draftCount, labels] = await Promise.all([
            db.userEmailMessage.groupBy({
                by: ["folderKey"],
                where: { accountId: acc.id, tenantId, userId, isDeleted: false, isRead: false },
                _count: { _all: true },
            }),
            db.userEmailMessage.groupBy({
                by: ["folderKey"],
                where: { accountId: acc.id, tenantId, userId, isDeleted: false },
                _count: { _all: true },
            }),
            db.userEmailMessage.groupBy({
                by: ["category"],
                where: { accountId: acc.id, tenantId, userId, isDeleted: false, folderKey: "INBOX" },
                _count: { _all: true },
            }),
            db.userEmailMessage.count({ where: { accountId: acc.id, tenantId, userId, isDeleted: false, isStarred: true } }),
            db.userEmailMessage.count({ where: { accountId: acc.id, tenantId, userId, isDeleted: false, isImportant: true } }),
            db.userEmailMessage.count({ where: { accountId: acc.id, tenantId, userId, isDeleted: false, folderKey: "Drafts" } }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /:id/summary (userEmailLabel) totals
            prisma_1.prisma.userEmailLabel.findMany({ where: { userId, tenantId }, orderBy: { name: "asc" } }),
        ]);
        const unreadByFolder = {};
        for (const g of folderUnreadGroups)
            unreadByFolder[g.folderKey] = g._count._all;
        const totalByFolder = {};
        for (const g of folderTotalGroups)
            totalByFolder[g.folderKey] = g._count._all;
        const inboxCategories = { primary: 0, updates: 0, promotions: 0 };
        for (const g of categoryGroups)
            inboxCategories[g.category] = g._count._all;
        return res.json({
            unreadByFolder,
            totalByFolder,
            inboxCategories,
            starredCount,
            importantCount,
            draftCount,
            labels,
            storageUsedBytes: Number(acc.storageUsedBytes || 0),
            storageQuotaBytes: Number(acc.storageQuotaBytes || 16106127360),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load mailbox summary" });
    }
});
exports.userEmailFeaturesRouter.get("/:id/messages/:uid/thread", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const messages = await mail_cache_service_1.MailCacheService.getConversationThread({
            accountId: ctx.acc.id,
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            uid: req.params.uid,
            subject: typeof req.query.subject === "string" ? req.query.subject : undefined,
        });
        const mapped = messages.map((m) => ({
            uid: m.externalMessageId,
            subject: m.subject,
            from: m.fromFormatted || m.fromAddress || "Unknown",
            to: Array.isArray(m.toRecipients) ? m.toRecipients.join(", ") : ctx.acc.email,
            cc: Array.isArray(m.ccRecipients) ? m.ccRecipients.join(", ") : undefined,
            date: m.receivedAt ? new Date(m.receivedAt).toISOString() : m.createdAt,
            unread: !m.isRead,
            starred: Boolean(m.isStarred),
            isImportant: Boolean(m.isImportant),
            labels: Array.isArray(m.labelsJson) ? m.labelsJson : [],
            snippet: m.snippet || "",
            text: m.bodyText || "",
            html: m.bodyHtml || "",
            rawHeadersText: m.rawHeadersText || "",
            attachments: Array.isArray(m.attachmentsJson) ? m.attachmentsJson : [],
            calendarInvite: (0, mail_rules_and_search_service_1.detectCalendarInviteInEmail)({
                subject: m.subject,
                from: m.fromFormatted || m.fromAddress,
                text: m.bodyText,
                html: m.bodyHtml,
                attachments: Array.isArray(m.attachmentsJson) ? m.attachmentsJson : [],
            }),
        }));
        return res.json({ thread: mapped });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load conversation thread" });
    }
});
exports.userEmailFeaturesRouter.get("/:id/messages/:uid/attachments-zip", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const folder = String(req.query.folder || "INBOX");
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(ctx.acc, ctx.acc.incomingPassCipher, ctx.acc.incomingPassIv, ctx.acc.incomingPassAuthTag);
        const detail = oauth
            ? await mail_oauth_service_1.MailOAuthService.fetchMessageDetailOAuth(ctx.acc, oauth, req.params.uid, folder)
            : await user_mail_client_service_1.UserMailClientService.fetchMessageDetail({
                protocol: ctx.acc.incomingProtocol,
                host: ctx.acc.incomingHost,
                port: ctx.acc.incomingPort,
                security: ctx.acc.incomingSecurity,
                user: ctx.acc.username || ctx.acc.email,
                pass: password,
            }, req.params.uid, folder);
        if (!detail.success || !detail.message) {
            return sendFeatureAdapterFailure(res, detail, "Failed to retrieve message attachments");
        }
        const metas = detail.message.attachments || [];
        if (metas.length === 0) {
            return res.status(404).json({ error: "This message has no attachments." });
        }
        res.setHeader("Content-Type", "application/zip");
        res.setHeader("Content-Disposition", `attachment; filename="attachments-${req.params.uid.replace(/[^a-zA-Z0-9_-]/g, "_")}.zip"`);
        const archiverFactory = (archiver_1.default.default || archiver_1.default);
        const archive = archiverFactory("zip", { zlib: { level: 6 } });
        archive.on("error", () => {
            if (!res.headersSent)
                res.status(500).end();
        });
        archive.pipe(res);
        const inMemoryPayloads = detail.message.attachmentPayloads || [];
        for (const meta of metas) {
            const safeFilename = String(meta.filename || `file-${meta.id}`).replace(/[/\\?%*:|"<>]/g, "_");
            const cachedPayload = inMemoryPayloads.find((p) => p.id === meta.id);
            if (cachedPayload?.content) {
                archive.append(cachedPayload.content, { name: safeFilename });
            }
            else if (oauth) {
                const fetched = await mail_oauth_service_1.MailOAuthService.fetchAttachmentOAuth(ctx.acc, oauth, req.params.uid, meta.id, folder);
                if (fetched.success && fetched.attachment?.content) {
                    archive.append(fetched.attachment.content, { name: safeFilename });
                }
            }
            else {
                const fetched = await user_mail_client_service_1.UserMailClientService.fetchMessageAttachment({
                    protocol: ctx.acc.incomingProtocol,
                    host: ctx.acc.incomingHost,
                    port: ctx.acc.incomingPort,
                    security: ctx.acc.incomingSecurity,
                    user: ctx.acc.username || ctx.acc.email,
                    pass: password,
                }, req.params.uid, meta.id, folder);
                if (fetched.success && fetched.attachment?.content) {
                    archive.append(fetched.attachment.content, { name: safeFilename });
                }
            }
        }
        await archive.finalize();
    }
    catch (err) {
        if (!res.headersSent) {
            return res.status(500).json({ error: err.message || "Failed to generate attachment archive" });
        }
    }
});
exports.userEmailFeaturesRouter.post("/:id/messages/:uid/snooze", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const unsnooze = req.body?.action === "unsnooze";
        if (unsnooze) {
            await prisma_1.rawPrisma.userEmailMessage.updateMany({
                where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId, externalMessageId: req.params.uid },
                data: { folderKey: "INBOX", snoozedUntil: null },
            });
            return res.json({ success: true, snoozedUntil: null });
        }
        const until = new Date(req.body?.snoozedUntil);
        if (Number.isNaN(until.getTime()) || until.getTime() <= Date.now()) {
            return res.status(400).json({ error: "A valid future snoozedUntil timestamp is required." });
        }
        await mail_cache_service_1.MailCacheService.applyLocalMutation({
            accountId: ctx.acc.id,
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            uids: [req.params.uid],
            action: "snooze",
            snoozedUntil: until.toISOString(),
        });
        return res.json({ success: true, snoozedUntil: until.toISOString() });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to snooze message" });
    }
});
exports.userEmailFeaturesRouter.post("/:id/messages/:uid/mute", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const convKey = String(req.body?.conversationId || req.params.uid).trim();
        const mutedList = Array.isArray(ctx.acc.mutedThreadsJson) ? ctx.acc.mutedThreadsJson.map(String) : [];
        const wantMute = req.body?.muted !== false;
        const next = wantMute
            ? Array.from(new Set([...mutedList, convKey]))
            : mutedList.filter((x) => x !== convKey);
        await prisma_1.prisma.userEmailAccount.update({
            where: { id: ctx.acc.id },
            data: { mutedThreadsJson: next },
        });
        if (wantMute) {
            await mail_cache_service_1.MailCacheService.applyLocalMutation({
                accountId: ctx.acc.id,
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                uids: [req.params.uid],
                action: "archive",
            });
        }
        return res.json({ success: true, mutedThreads: next });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update muted thread state" });
    }
});
exports.userEmailFeaturesRouter.post("/:id/messages/:uid/block-sender", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const sender = String(req.body?.senderEmail || "").trim().toLowerCase();
        if (!sender || !sender.includes("@"))
            return res.status(400).json({ error: "Valid senderEmail is required" });
        const existing = Array.isArray(ctx.acc.blockedSendersJson) ? ctx.acc.blockedSendersJson.map(String) : [];
        const wantBlock = req.body?.blocked !== false;
        const next = wantBlock
            ? Array.from(new Set([...existing, sender]))
            : existing.filter((s) => s.toLowerCase() !== sender);
        await prisma_1.prisma.userEmailAccount.update({
            where: { id: ctx.acc.id },
            data: { blockedSendersJson: next },
        });
        if (wantBlock) {
            await mail_cache_service_1.MailCacheService.applyLocalMutation({
                accountId: ctx.acc.id,
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                uids: [req.params.uid],
                action: "report_spam",
            });
        }
        return res.json({ success: true, blockedSenders: next });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update blocked senders" });
    }
});
/* ------------------------- CROSS-MODULE ENTITY LINKS ---------------------- */
exports.userEmailFeaturesRouter.get("/:id/messages/:uid/links", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const links = await prisma_1.prisma.userEmailEntityLink.findMany({
            where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, externalMessageId: req.params.uid },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const hydratedLinks = await hydrateEntityLinksForCaller(req, ctx.tenantId, links);
        return res.json({ links: hydratedLinks });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load linked workspace records" });
    }
});
exports.userEmailFeaturesRouter.post("/:id/messages/:uid/links", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const entityType = String(req.body?.entityType || "").trim().slice(0, 32);
        const entityId = String(req.body?.entityId || "").trim().slice(0, 64);
        if (!entityType || !entityId) {
            return res.status(400).json({ error: "entityType and entityId are required" });
        }
        const existing = await prisma_1.prisma.userEmailEntityLink.findFirst({
            where: {
                accountId: ctx.acc.id,
                tenantId: ctx.tenantId,
                externalMessageId: req.params.uid,
                entityType,
                entityId,
            },
        });
        if (existing) {
            const [hydratedExisting] = await hydrateEntityLinksForCaller(req, ctx.tenantId, [existing]);
            return res.json({ link: hydratedExisting, duplicate: true });
        }
        const link = await prisma_1.prisma.userEmailEntityLink.create({
            data: {
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                accountId: ctx.acc.id,
                externalMessageId: req.params.uid,
                subject: req.body?.subject ? String(req.body.subject).slice(0, 300) : null,
                entityType,
                entityId,
                entityLabel: String(req.body?.entityLabel || entityType).slice(0, 255),
            },
        });
        const [hydratedCreated] = await hydrateEntityLinksForCaller(req, ctx.tenantId, [link]);
        return res.status(201).json({ link: hydratedCreated, duplicate: false });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to link email to module record" });
    }
});
exports.userEmailFeaturesRouter.delete("/:id/messages/:uid/links/:linkId", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const existing = await prisma_1.prisma.userEmailEntityLink.findFirst({
            where: { id: req.params.linkId, accountId: ctx.acc.id, tenantId: ctx.tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Link not found" });
        await prisma_1.prisma.userEmailEntityLink.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to remove link" });
    }
});
/* ------------------------------ DB DRAFTS --------------------------------- */
exports.userEmailFeaturesRouter.get("/:id/drafts", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const drafts = await prisma_1.prisma.userEmailMessage.findMany({
            where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId, isDraft: true, isDeleted: false },
            orderBy: { updatedAt: "desc" },
            take: 50,
        });
        return res.json({ drafts });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load drafts" });
    }
});
exports.userEmailFeaturesRouter.post("/:id/drafts", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const draftId = String(req.body?.draftId || "").trim();
        const extId = draftId || `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const toRecipients = Array.isArray(req.body?.to) ? req.body.to : String(req.body?.to || "").split(",").map((s) => s.trim()).filter(Boolean);
        const ccRecipients = Array.isArray(req.body?.cc) ? req.body.cc : String(req.body?.cc || "").split(",").map((s) => s.trim()).filter(Boolean);
        const bodyHtml = String(req.body?.bodyHtml || "");
        const bodyText = String(req.body?.bodyText || bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
        const draft = await prisma_1.prisma.userEmailMessage.upsert({
            where: { accountId_externalMessageId: { accountId: ctx.acc.id, externalMessageId: extId } },
            create: {
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                accountId: ctx.acc.id,
                folderKey: "Drafts",
                externalMessageId: extId,
                subject: String(req.body?.subject || "(No Subject)").slice(0, 500),
                fromAddress: ctx.acc.email,
                fromFormatted: `${ctx.acc.displayName || ctx.acc.email} <${ctx.acc.email}>`,
                toRecipients,
                ccRecipients,
                receivedAt: new Date(),
                isRead: true,
                isDraft: true,
                snippet: bodyText.slice(0, 220),
                bodyText,
                bodyHtml,
                rawHeadersText: req.body?.inReplyTo ? `In-Reply-To: ${req.body.inReplyTo}` : null,
            },
            update: {
                folderKey: "Drafts",
                subject: String(req.body?.subject || "(No Subject)").slice(0, 500),
                toRecipients,
                ccRecipients,
                snippet: bodyText.slice(0, 220),
                bodyText,
                bodyHtml,
                isDeleted: false,
            },
        });
        return res.json({ draft });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save draft" });
    }
});
exports.userEmailFeaturesRouter.delete("/:id/drafts/:draftId", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        await prisma_1.prisma.userEmailMessage.updateMany({
            where: {
                accountId: ctx.acc.id,
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                isDraft: true,
                OR: [{ id: req.params.draftId }, { externalMessageId: req.params.draftId }],
            },
            data: { isDeleted: true },
        });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to discard draft" });
    }
});
/* ----------------------- UNDO SEND & SCHEDULED SENDS ---------------------- */
exports.userEmailFeaturesRouter.get("/:id/scheduled-sends", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const jobs = await prisma_1.prisma.userEmailScheduledSend.findMany({
            where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
            orderBy: { createdAt: "desc" },
            take: 40,
        });
        return res.json({ jobs });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load scheduled sends" });
    }
});
exports.userEmailFeaturesRouter.post("/:id/scheduled-sends", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const mode = req.body?.mode === "scheduled" ? "scheduled" : "undo_grace";
        const toList = Array.isArray(req.body?.to)
            ? req.body.to
            : String(req.body?.to || "").split(",").map((s) => s.trim()).filter(Boolean);
        if (toList.length === 0) {
            return res.status(400).json({ error: "At least one recipient is required." });
        }
        let scheduledFor;
        if (mode === "scheduled") {
            scheduledFor = new Date(req.body?.scheduledFor);
            if (Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now()) {
                return res.status(400).json({ error: "Valid future scheduledFor date/time is required." });
            }
        }
        else {
            const delaySec = Math.min(30, Math.max(3, Number(ctx.acc.undoSendSeconds ?? 8)));
            scheduledFor = new Date(Date.now() + delaySec * 1000);
        }
        const job = await prisma_1.prisma.userEmailScheduledSend.create({
            data: {
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                accountId: ctx.acc.id,
                mode,
                scheduledFor,
                status: "PENDING",
                payloadJson: {
                    to: toList,
                    cc: req.body?.cc || [],
                    bcc: req.body?.bcc || [],
                    subject: String(req.body?.subject || "(No Subject)"),
                    body: String(req.body?.body || ""),
                    html: req.body?.html ? String(req.body.html) : undefined,
                    inReplyTo: req.body?.inReplyTo ? String(req.body.inReplyTo) : undefined,
                    attachmentsBase64: Array.isArray(req.body?.attachmentsBase64) ? req.body.attachmentsBase64.slice(0, 5) : [],
                    draftId: req.body?.draftId ? String(req.body.draftId) : undefined,
                },
            },
        });
        return res.status(201).json({
            success: true,
            jobId: job.id,
            mode,
            scheduledFor: job.scheduledFor.toISOString(),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to queue scheduled email" });
    }
});
exports.userEmailFeaturesRouter.post("/:id/scheduled-sends/:jobId/cancel", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const updated = await prisma_1.prisma.userEmailScheduledSend.updateMany({
            where: {
                id: req.params.jobId,
                accountId: ctx.acc.id,
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                status: "PENDING",
            },
            data: { status: "CANCELLED" },
        });
        if (updated.count === 0) {
            return res.status(409).json({ error: "Email has already been dispatched or cancelled." });
        }
        return res.json({ success: true, cancelled: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to cancel scheduled send" });
    }
});
/* ------------------------------ FOLDER CRUD ------------------------------- */
exports.userEmailFeaturesRouter.post("/:id/folders", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const displayName = String(req.body?.displayName || req.body?.name || "").trim().slice(0, 120);
        if (!displayName)
            return res.status(400).json({ error: "Folder name is required" });
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(ctx.acc, ctx.acc.incomingPassCipher, ctx.acc.incomingPassIv, ctx.acc.incomingPassAuthTag);
        const r = oauth
            ? await mail_oauth_service_1.MailOAuthService.manageFolderOAuth(ctx.acc, oauth, { action: "create", displayName })
            : await user_mail_client_service_1.UserMailClientService.manageImapFolder({
                protocol: ctx.acc.incomingProtocol,
                host: ctx.acc.incomingHost,
                port: ctx.acc.incomingPort,
                security: ctx.acc.incomingSecurity,
                user: ctx.acc.username || ctx.acc.email,
                pass: password,
            }, { action: "create", folderName: displayName });
        if (!r.success)
            return sendFeatureAdapterFailure(res, r, r.error || "Failed to create folder");
        const remoteId = String(r.folder?.id || r.folder?.folderId || displayName);
        const cached = await prisma_1.prisma.userEmailFolder.upsert({
            where: { accountId_remoteFolderId: { accountId: ctx.acc.id, remoteFolderId: remoteId } },
            create: {
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                accountId: ctx.acc.id,
                remoteFolderId: remoteId,
                folderKey: (0, mail_cache_service_1.normalizeCanonicalFolderKey)(displayName),
                displayName,
            },
            update: { displayName },
        });
        return res.status(201).json({ success: true, folder: cached });
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_"))
            return sendFeatureAdapterFailure(res, err, "Mailbox authentication required");
        return res.status(500).json({ error: err.message || "Failed to create folder" });
    }
});
exports.userEmailFeaturesRouter.patch("/:id/folders/:folderId", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const displayName = String(req.body?.displayName || req.body?.name || "").trim().slice(0, 120);
        if (!displayName)
            return res.status(400).json({ error: "New folder name is required" });
        const existing = await prisma_1.prisma.userEmailFolder.findFirst({
            where: {
                accountId: ctx.acc.id,
                tenantId: ctx.tenantId,
                OR: [{ id: req.params.folderId }, { remoteFolderId: req.params.folderId }],
            },
        });
        const remoteRef = existing?.remoteFolderId || req.params.folderId;
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(ctx.acc, ctx.acc.incomingPassCipher, ctx.acc.incomingPassIv, ctx.acc.incomingPassAuthTag);
        const r = oauth
            ? await mail_oauth_service_1.MailOAuthService.manageFolderOAuth(ctx.acc, oauth, { action: "rename", folderId: remoteRef, displayName })
            : await user_mail_client_service_1.UserMailClientService.manageImapFolder({
                protocol: ctx.acc.incomingProtocol,
                host: ctx.acc.incomingHost,
                port: ctx.acc.incomingPort,
                security: ctx.acc.incomingSecurity,
                user: ctx.acc.username || ctx.acc.email,
                pass: password,
            }, { action: "rename", folderName: remoteRef, newName: displayName });
        if (!r.success)
            return sendFeatureAdapterFailure(res, r, r.error || "Failed to rename folder");
        if (existing) {
            await prisma_1.prisma.userEmailFolder.update({
                where: { id: existing.id },
                data: { displayName, folderKey: (0, mail_cache_service_1.normalizeCanonicalFolderKey)(displayName) },
            });
        }
        return res.json({ success: true });
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_"))
            return sendFeatureAdapterFailure(res, err, "Mailbox authentication required");
        return res.status(500).json({ error: err.message || "Failed to rename folder" });
    }
});
exports.userEmailFeaturesRouter.delete("/:id/folders/:folderId", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const existing = await prisma_1.prisma.userEmailFolder.findFirst({
            where: {
                accountId: ctx.acc.id,
                tenantId: ctx.tenantId,
                OR: [{ id: req.params.folderId }, { remoteFolderId: req.params.folderId }],
            },
        });
        const remoteRef = existing?.remoteFolderId || req.params.folderId;
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(ctx.acc, ctx.acc.incomingPassCipher, ctx.acc.incomingPassIv, ctx.acc.incomingPassAuthTag);
        const r = oauth
            ? await mail_oauth_service_1.MailOAuthService.manageFolderOAuth(ctx.acc, oauth, { action: "delete", folderId: remoteRef, displayName: remoteRef })
            : await user_mail_client_service_1.UserMailClientService.manageImapFolder({
                protocol: ctx.acc.incomingProtocol,
                host: ctx.acc.incomingHost,
                port: ctx.acc.incomingPort,
                security: ctx.acc.incomingSecurity,
                user: ctx.acc.username || ctx.acc.email,
                pass: password,
            }, { action: "delete", folderName: remoteRef });
        if (!r.success)
            return sendFeatureAdapterFailure(res, r, r.error || "Failed to delete folder");
        if (existing) {
            await prisma_1.prisma.userEmailFolder.delete({ where: { id: existing.id } });
        }
        return res.json({ success: true });
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_"))
            return sendFeatureAdapterFailure(res, err, "Mailbox authentication required");
        return res.status(500).json({ error: err.message || "Failed to delete folder" });
    }
});
/* ------------------------------ FILTER RULES ------------------------------ */
exports.userEmailFeaturesRouter.get("/:id/rules", async (req, res) => {
    try {
        const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
        if (!ctx)
            return;
        const rules = await prisma_1.prisma.userEmailRule.findMany({
            where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
            orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ rules });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load email rules" });
    }
});
exports.userEmailFeaturesRouter.post("/:id/rules", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const name = String(req.body?.name || "").trim().slice(0, 120);
        if (!name)
            return res.status(400).json({ error: "Rule name is required" });
        const rule = await prisma_1.prisma.userEmailRule.create({
            data: {
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                accountId: ctx.acc.id,
                name,
                isActive: req.body?.isActive !== false && req.body?.isEnabled !== false,
                priority: Number(req.body?.priority || 100),
                conditions: req.body?.conditions || req.body?.conditionsJson || {},
                actions: req.body?.actions || req.body?.actionsJson || {},
            },
        });
        return res.status(201).json({ rule });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create rule" });
    }
});
exports.userEmailFeaturesRouter.patch("/:id/rules/:ruleId", async (req, res) => {
    try {
        const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
        if (!ctx)
            return;
        const existing = await prisma_1.prisma.userEmailRule.findFirst({
            where: { id: req.params.ruleId, accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
        });
        if (!existing)
            return res.status(404).json({ error: "Rule not found" });
        const rule = await prisma_1.prisma.userEmailRule.update({
            where: { id: existing.id },
            data: {
                ...(req.body?.name ? { name: String(req.body.name).trim().slice(0, 120) } : {}),
                ...(req.body?.isActive !== undefined || req.body?.isEnabled !== undefined
                    ? { isActive: Boolean(req.body?.isActive ?? req.body?.isEnabled) }
                    : {}),
                ...(req.body?.priority !== undefined ? { priority: Number(req.body.priority) } : {}),
                ...(req.body?.conditions || req.body?.conditionsJson ? { conditions: req.body.conditions || req.body.conditionsJson } : {}),
                ...(req.body?.actions || req.body?.actionsJson ? { actions: req.body.actions || req.body.actionsJson } : {}),
            },
        });
        return res.json({ rule });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to update email rule" });
    }
});
exports.userEmailFeaturesRouter.delete("/:id/rules/:ruleId", async (req, res) => {
    try {
        const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
        if (!ctx)
            return;
        const existing = await prisma_1.prisma.userEmailRule.findFirst({
            where: { id: req.params.ruleId, accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
        });
        if (!existing)
            return res.status(404).json({ error: "Rule not found" });
        await prisma_1.prisma.userEmailRule.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to delete email rule" });
    }
});
exports.userEmailFeaturesRouter.post("/:id/rules/apply-existing", async (req, res) => {
    try {
        const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
        if (!ctx)
            return;
        const msgs = await prisma_1.prisma.userEmailMessage.findMany({
            where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId, isDeleted: false, folderKey: "INBOX" },
            select: { externalMessageId: true },
            take: 250,
        });
        const out = await mail_rules_and_search_service_1.MailRulesService.evaluateForAccountMessages({
            accountId: ctx.acc.id,
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            externalMessageIds: msgs.map((m) => m.externalMessageId),
        });
        return res.json({ success: true, ...out });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to execute mailbox rules" });
    }
});
/* ------------------------------ SIGNATURES -------------------------------- */
exports.userEmailFeaturesRouter.get("/:id/signatures", async (req, res) => {
    try {
        const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
        if (!ctx)
            return;
        const signatures = await prisma_1.prisma.userEmailSignature.findMany({
            where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
            orderBy: [{ isDefaultNew: "desc" }, { name: "asc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ signatures });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load email signatures" });
    }
});
exports.userEmailFeaturesRouter.post("/:id/signatures", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const name = String(req.body?.name || "").trim().slice(0, 120);
        if (!name)
            return res.status(400).json({ error: "Signature name is required" });
        if (req.body?.isDefaultNew) {
            await prisma_1.prisma.userEmailSignature.updateMany({
                where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
                data: { isDefaultNew: false },
            });
        }
        if (req.body?.isDefaultReply) {
            await prisma_1.prisma.userEmailSignature.updateMany({
                where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
                data: { isDefaultReply: false },
            });
        }
        const signature = await prisma_1.prisma.userEmailSignature.create({
            data: {
                tenantId: ctx.tenantId,
                userId: ctx.userId,
                accountId: ctx.acc.id,
                name,
                htmlBody: String(req.body?.htmlBody || req.body?.htmlContent || req.body?.html || ""),
                isDefaultNew: Boolean(req.body?.isDefaultNew),
                isDefaultReply: Boolean(req.body?.isDefaultReply),
            },
        });
        return res.status(201).json({ signature });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create signature" });
    }
});
exports.userEmailFeaturesRouter.patch("/:id/signatures/:sigId", async (req, res) => {
    try {
        const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
        if (!ctx)
            return;
        const existing = await prisma_1.prisma.userEmailSignature.findFirst({
            where: { id: req.params.sigId, accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
        });
        if (!existing)
            return res.status(404).json({ error: "Signature not found" });
        if (req.body?.isDefaultNew) {
            await prisma_1.prisma.userEmailSignature.updateMany({
                where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
                data: { isDefaultNew: false },
            });
        }
        if (req.body?.isDefaultReply) {
            await prisma_1.prisma.userEmailSignature.updateMany({
                where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
                data: { isDefaultReply: false },
            });
        }
        const signature = await prisma_1.prisma.userEmailSignature.update({
            where: { id: existing.id },
            data: {
                ...(req.body?.name ? { name: String(req.body.name).trim().slice(0, 120) } : {}),
                ...(req.body?.htmlBody !== undefined || req.body?.htmlContent !== undefined
                    ? { htmlBody: String(req.body?.htmlBody ?? req.body?.htmlContent ?? "") }
                    : {}),
                ...(req.body?.isDefaultNew !== undefined ? { isDefaultNew: Boolean(req.body.isDefaultNew) } : {}),
                ...(req.body?.isDefaultReply !== undefined ? { isDefaultReply: Boolean(req.body.isDefaultReply) } : {}),
            },
        });
        return res.json({ signature });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to update signature" });
    }
});
exports.userEmailFeaturesRouter.delete("/:id/signatures/:sigId", async (req, res) => {
    try {
        const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
        if (!ctx)
            return;
        const existing = await prisma_1.prisma.userEmailSignature.findFirst({
            where: { id: req.params.sigId, accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
        });
        if (!existing)
            return res.status(404).json({ error: "Signature not found" });
        await prisma_1.prisma.userEmailSignature.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to delete signature" });
    }
});
async function resolveOAuthPayloadSafe(acc) {
    if (!acc?.incomingPassCipher || !acc?.incomingPassIv || !acc?.incomingPassAuthTag) {
        return null;
    }
    const dec = (0, user_email_crypto_service_1.tryDecryptEmailSecret)({
        ciphertext: acc.incomingPassCipher,
        iv: acc.incomingPassIv,
        authTag: acc.incomingPassAuthTag,
    });
    if (!dec.ok || !(0, mail_oauth_service_1.parseOAuthMailSecret)(dec.plaintext)) {
        return null;
    }
    try {
        const resolved = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.incomingPassCipher, acc.incomingPassIv, acc.incomingPassAuthTag);
        return resolved.oauth;
    }
    catch {
        return null;
    }
}
exports.userEmailFeaturesRouter.get("/:id/provider-signatures", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const oauth = await resolveOAuthPayloadSafe(ctx.acc);
        const discovery = await mail_oauth_service_1.MailOAuthService.fetchProviderSignatures(ctx.acc, oauth);
        return res.json(discovery);
    }
    catch (err) {
        return res.json({
            supported: false,
            provider: ctx.acc.provider || ctx.acc.incomingProtocol || "unknown",
            reason: err?.message || "Failed to inspect provider signatures",
            signatures: [],
        });
    }
});
exports.userEmailFeaturesRouter.post("/:id/signatures/import-provider", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const oauth = await resolveOAuthPayloadSafe(ctx.acc);
        const discovery = await mail_oauth_service_1.MailOAuthService.fetchProviderSignatures(ctx.acc, oauth);
        if (!discovery.supported || discovery.signatures.length === 0) {
            return res.json({ ...discovery, importedCount: 0, signatures: [] });
        }
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /:id/signatures/import-provider (userEmailSignature) requires complete scoped set for transactional/business integrity
        const existing = await prisma_1.prisma.userEmailSignature.findMany({
            where: { accountId: ctx.acc.id, tenantId: ctx.tenantId, userId: ctx.userId },
        });
        const imported = [];
        for (const remote of discovery.signatures) {
            const targetName = `${remote.name} (${discovery.provider.toUpperCase()})`.slice(0, 120);
            const dup = existing.find((s) => s.name.toLowerCase() === targetName.toLowerCase() ||
                s.htmlBody.trim() === remote.htmlBody.trim());
            if (dup) {
                const updated = await prisma_1.prisma.userEmailSignature.update({
                    where: { id: dup.id },
                    data: { htmlBody: remote.htmlBody },
                });
                imported.push(updated);
            }
            else {
                const created = await prisma_1.prisma.userEmailSignature.create({
                    data: {
                        tenantId: ctx.tenantId,
                        userId: ctx.userId,
                        accountId: ctx.acc.id,
                        name: targetName,
                        htmlBody: remote.htmlBody,
                        isDefaultNew: existing.length === 0 && remote.isDefault,
                        isDefaultReply: false,
                    },
                });
                imported.push(created);
            }
        }
        return res.json({
            ...discovery,
            importedCount: imported.length,
            imported,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to import provider signatures" });
    }
});
/* ------------------------------ PREFERENCES (OOO / UNDO / BLOCKLIST) ----- */
exports.userEmailFeaturesRouter.get("/:id/preferences", async (req, res) => {
    try {
        const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
        if (!ctx)
            return;
        const a = ctx.acc;
        return res.json({
            oooEnabled: a.oooEnabled,
            oooSubject: a.oooSubject || "",
            oooBody: a.oooBody || "",
            oooStartAt: a.oooStartAt,
            oooEndAt: a.oooEndAt,
            undoSendSeconds: a.undoSendSeconds,
            syncIntervalMinutes: a.syncIntervalMinutes,
            blockedSenders: Array.isArray(a.blockedSendersJson) ? a.blockedSendersJson : [],
            mutedThreads: Array.isArray(a.mutedThreadsJson) ? a.mutedThreadsJson : [],
            storageUsedBytes: Number(a.storageUsedBytes || 0),
            storageQuotaBytes: Number(a.storageQuotaBytes || 16106127360),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load email preferences" });
    }
});
exports.userEmailFeaturesRouter.patch("/:id/preferences", async (req, res) => {
    const ctx = await resolveOwnedEntitledAccount(req, res, req.params.id);
    if (!ctx)
        return;
    try {
        const updated = await prisma_1.prisma.userEmailAccount.update({
            where: { id: ctx.acc.id },
            data: {
                ...(req.body?.oooEnabled !== undefined ? { oooEnabled: Boolean(req.body.oooEnabled) } : {}),
                ...(req.body?.oooSubject !== undefined ? { oooSubject: req.body.oooSubject ? String(req.body.oooSubject).slice(0, 300) : null } : {}),
                ...(req.body?.oooBody !== undefined ? { oooBody: req.body.oooBody ? String(req.body.oooBody) : null } : {}),
                ...(req.body?.oooStartAt !== undefined ? { oooStartAt: req.body.oooStartAt ? new Date(req.body.oooStartAt) : null } : {}),
                ...(req.body?.oooEndAt !== undefined ? { oooEndAt: req.body.oooEndAt ? new Date(req.body.oooEndAt) : null } : {}),
                ...(req.body?.undoSendSeconds !== undefined
                    ? { undoSendSeconds: Math.min(30, Math.max(0, Number(req.body.undoSendSeconds) || 8)) }
                    : {}),
                ...(req.body?.syncIntervalMinutes !== undefined
                    ? { syncIntervalMinutes: Math.min(60, Math.max(1, Number(req.body.syncIntervalMinutes) || 5)) }
                    : {}),
                ...(Array.isArray(req.body?.blockedSenders) ? { blockedSendersJson: req.body.blockedSenders.map(String) } : {}),
                ...(Array.isArray(req.body?.mutedThreads) ? { mutedThreadsJson: req.body.mutedThreads.map(String) } : {}),
            },
        });
        return res.json({
            success: true,
            oooEnabled: updated.oooEnabled,
            oooSubject: updated.oooSubject || "",
            oooBody: updated.oooBody || "",
            oooStartAt: updated.oooStartAt,
            oooEndAt: updated.oooEndAt,
            undoSendSeconds: updated.undoSendSeconds,
            syncIntervalMinutes: updated.syncIntervalMinutes,
            blockedSenders: Array.isArray(updated.blockedSendersJson) ? updated.blockedSendersJson : [],
            mutedThreads: Array.isArray(updated.mutedThreadsJson) ? updated.mutedThreadsJson : [],
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update mailbox preferences" });
    }
});
