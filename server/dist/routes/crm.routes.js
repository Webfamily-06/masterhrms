"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.crmRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const jwt_1 = require("../lib/jwt");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_1 = require("../lib/tenant");
const socket_1 = require("../socket");
const pagination_1 = require("../lib/pagination");
const audit_service_1 = require("../services/audit.service");
const outbox_service_1 = require("../services/outbox.service");
const ledger_posting_service_1 = require("../services/ledger-posting.service");
const calendar_sync_service_1 = require("../services/ecosystem/calendar-sync.service");
const ecosystem_dispatch_service_1 = require("../services/ecosystem/ecosystem-dispatch.service");
const sales_proposal_service_1 = require("../services/sales-proposal.service");
const proposal_pdf_service_1 = require("../services/proposal-pdf.service");
const conferencing_orchestrator_service_1 = require("../services/video-conferencing/conferencing-orchestrator.service");
const conferencing_rbac_service_1 = require("../services/video-conferencing/conferencing-rbac.service");
const types_1 = require("../services/video-conferencing/types");
exports.crmRouter = (0, express_1.Router)();
// Enforce Product CRM Entitlement on all authenticated workspace CRM operations
exports.crmRouter.use((req, res, next) => {
    const p = req.path || req.url || "";
    if (p.startsWith("/proposals/public") || p.startsWith("/quotations/public")) {
        return next();
    }
    return (0, auth_1.requireAuth)(req, res, (err) => {
        if (err)
            return next(err);
        return (0, tenant_context_middleware_1.resolveTenantContext)(req, res, (ctxErr) => {
            if (ctxErr)
                return next(ctxErr);
            return (0, entitlements_1.requireCoreModule)("crm")(req, res, next);
        });
    });
});
// ==========================================
// CRM LEADS (Relational MySQL backed)
// ==========================================
// GET /api/crm/leads - List all leads for tenant
exports.crmRouter.get("/leads", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, auth_1.requirePermission)("crm.leads.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pagination = (0, pagination_1.parsePaginationParams)(req, "createdAt", 20);
        const [total, dbLeads] = await Promise.all([
            prisma_1.prisma.crmLead.count({ where: { tenantId } }),
            prisma_1.prisma.crmLead.findMany({
                where: { tenantId },
                orderBy: { createdAt: "desc" },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        const formatted = dbLeads.map((l) => ({
            id: l.id,
            name: l.contactName || l.title,
            title: l.title,
            contactName: l.contactName,
            company: l.company || "",
            email: l.email || "",
            phone: l.phone || "",
            value: Number(l.value),
            stage: l.stage,
            priority: l.priority,
            source: l.source || "Direct",
            notes: l.notes || "",
            assignedTo: l.assignedTo || "",
            createdAt: l.createdAt.toISOString(),
        }));
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(formatted, total, pagination));
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json(formatted);
    }
    catch (err) {
        console.error("CRM Leads GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch CRM leads" });
    }
});
// GET /api/crm/leads/:id - Fetch single lead by id with owner/scope verification
exports.crmRouter.get("/leads/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, auth_1.requirePermission)("crm.leads.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const l = await prisma_1.prisma.crmLead.findFirst({
            where: { id, tenantId },
        });
        if (!l) {
            return res.status(404).json({ error: "CRM lead not found" });
        }
        const crmRoles = [
            ...(req.user?.roles || []),
            String(req.user?.workspaceRole || ""),
        ].map((r) => String(r).toLowerCase().trim());
        const isCrmAdmin = crmRoles.some((r) => ["super_admin", "tenant_admin", "workspace_admin", "admin", "owner", "sales_manager", "crm_admin", "workspace admin", "tenant admin"].includes(r));
        const crmScope = String(req.user?.permissionScopes?.crm || "").toLowerCase();
        const callerUserId = req.user?.userId || req.user?.id || "";
        const callerEmail = String(req.user?.email || "").toLowerCase().trim();
        const leadAssignee = String(l.assignedTo || "").toLowerCase().trim();
        const isOwner = Boolean(leadAssignee) &&
            (leadAssignee === String(callerUserId).toLowerCase() || (Boolean(callerEmail) && leadAssignee === callerEmail));
        if (!isCrmAdmin && crmScope !== "tenant" && !isOwner) {
            return res.status(403).json({
                error: "Forbidden: You can only view CRM leads assigned to you.",
                code: "CRM_OWNER_REQUIRED",
            });
        }
        return res.json({
            id: l.id,
            name: l.contactName || l.title,
            title: l.title,
            contactName: l.contactName,
            company: l.company || "",
            email: l.email || "",
            phone: l.phone || "",
            value: Number(l.value),
            stage: l.stage,
            priority: l.priority,
            source: l.source || "Direct",
            notes: l.notes || "",
            assignedTo: l.assignedTo || "",
            createdAt: l.createdAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Lead GET :id error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch CRM lead" });
    }
});
// POST /api/crm/leads - Create new lead
exports.crmRouter.post("/leads", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, auth_1.requirePermission)("crm.leads.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body;
        const name = body.name || body.contactName || body.title || "New Prospect";
        const lead = await prisma_1.prisma.crmLead.create({
            data: {
                tenantId,
                title: body.title || name,
                contactName: name,
                company: body.company || null,
                email: body.email || null,
                phone: body.phone || null,
                stage: body.stage || "lead",
                value: Number(body.value || 0),
                priority: body.priority || "medium",
                source: body.source || "Inbound",
                notes: body.notes || null,
                assignedTo: body.assignedTo || null,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.lead.created",
            entityType: "CrmLead",
            entityId: lead.id,
            newState: { title: lead.title, value: Number(lead.value), stage: lead.stage },
        }).catch(() => { });
        return res.status(201).json({
            id: lead.id,
            name: lead.contactName,
            title: lead.title,
            company: lead.company || "",
            email: lead.email || "",
            phone: lead.phone || "",
            value: Number(lead.value),
            stage: lead.stage,
            priority: lead.priority,
            source: lead.source || "",
            notes: lead.notes || "",
            createdAt: lead.createdAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Leads POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create CRM lead" });
    }
});
// PUT /api/crm/leads/:id - Update lead details or drag-and-drop stage
exports.crmRouter.put("/leads/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, auth_1.requirePermission)("crm.leads.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const body = req.body;
        const existing = await prisma_1.prisma.crmLead.findFirst({ where: { id, tenantId } });
        if (!existing) {
            return res.status(404).json({ error: "CRM lead not found" });
        }
        const dataToUpdate = {};
        if (body.name !== undefined) {
            dataToUpdate.contactName = body.name;
            dataToUpdate.title = body.title || body.name;
        }
        if (body.title !== undefined)
            dataToUpdate.title = body.title;
        if (body.company !== undefined)
            dataToUpdate.company = body.company;
        if (body.email !== undefined)
            dataToUpdate.email = body.email;
        if (body.phone !== undefined)
            dataToUpdate.phone = body.phone;
        if (body.stage !== undefined)
            dataToUpdate.stage = body.stage;
        if (body.value !== undefined)
            dataToUpdate.value = Number(body.value);
        if (body.priority !== undefined)
            dataToUpdate.priority = body.priority;
        if (body.source !== undefined)
            dataToUpdate.source = body.source;
        if (body.notes !== undefined)
            dataToUpdate.notes = body.notes;
        if (body.assignedTo !== undefined)
            dataToUpdate.assignedTo = body.assignedTo;
        const updated = await prisma_1.prisma.crmLead.update({
            where: { id: existing.id },
            data: dataToUpdate,
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.lead.updated",
            entityType: "CrmLead",
            entityId: id,
            oldState: { stage: existing.stage, value: Number(existing.value) },
            newState: dataToUpdate,
        }).catch(() => { });
        if (body.stage && body.stage !== existing.stage) {
            await outbox_service_1.OutboxService.createOutboxEvent({
                tenantId,
                eventType: "crm.lead.stage_changed",
                entityType: "CrmLead",
                entityId: id,
                actorId: req.user?.userId || req.user?.id,
                payload: { id, fromStage: existing.stage, toStage: body.stage },
            }).catch(() => { });
        }
        return res.json({ success: true, id, lead: updated });
    }
    catch (err) {
        console.error("CRM Leads PUT error:", err);
        return res.status(500).json({ error: err.message || "Failed to update CRM lead" });
    }
});
// DELETE /api/crm/leads/:id - Remove lead
exports.crmRouter.delete("/leads/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, auth_1.requirePermission)("crm.leads.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const existing = await prisma_1.prisma.crmLead.findFirst({ where: { id, tenantId } });
        if (!existing) {
            return res.status(404).json({ error: "CRM lead not found" });
        }
        await prisma_1.prisma.crmLead.delete({
            where: { id: existing.id },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.lead.deleted",
            entityType: "CrmLead",
            entityId: id,
            oldState: { title: existing.title, contactName: existing.contactName },
        }).catch(() => { });
        return res.json({ success: true, message: "Lead removed" });
    }
    catch (err) {
        console.error("CRM Leads DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete CRM lead" });
    }
});
// POST /api/crm/leads/:id/convert - Convert qualified lead into active CrmDeal (FN-041)
exports.crmRouter.post("/leads/:id/convert", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, auth_1.requirePermission)("crm.leads.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { dealName, customerName, stage = "Proposal", value, closeDate, owner, notes } = req.body;
        const lead = await prisma_1.prisma.crmLead.findFirst({
            where: { id, tenantId },
        });
        if (!lead) {
            return res.status(404).json({ error: "CRM lead not found" });
        }
        if (lead.stage === "converted") {
            return res.status(400).json({ error: "Lead is already converted." });
        }
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            // 1. Create active CrmDeal linked to lead
            const deal = await tx.crmDeal.create({
                data: {
                    tenantId,
                    leadId: lead.id,
                    name: dealName || lead.title || `Deal - ${lead.contactName}`,
                    customer: customerName || lead.company || lead.contactName || "Client Account",
                    stage: stage || "Proposal",
                    value: value !== undefined ? Number(value) : (lead.value ? Number(lead.value) : 0),
                    closeDate: closeDate ? new Date(closeDate) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                    owner: owner || lead.assignedTo || req.user?.email || "Sales Team",
                    status: "Open",
                    notes: notes ? `${notes}\n[Converted from Lead]: ${lead.title}` : (lead.notes || `Converted from Lead ${lead.title}`),
                },
            });
            // 2. Transition lead stage to converted
            const updatedLead = await tx.crmLead.update({
                where: { id: lead.id },
                data: {
                    stage: "converted",
                    notes: lead.notes ? `${lead.notes}\n[System]: Converted to Deal ID ${deal.id} on ${new Date().toISOString()}` : `Converted to Deal ID ${deal.id}`,
                },
            });
            return { deal, lead: updatedLead };
        });
        (0, socket_1.broadcastToTenant)(tenantId, "lead:converted", {
            leadId: lead.id,
            dealId: result.deal.id,
            dealName: result.deal.name,
        });
        if (result.deal.closeDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: result.deal.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "crm_deal",
                sourceId: result.deal.id,
                sourceUrl: "/deals",
                title: `Deal Close Target: ${result.deal.name}`,
                description: `Customer: ${result.deal.customer} | Value: ${Number(result.deal.value || 0)}`,
                startDate: result.deal.closeDate,
                dueDate: result.deal.closeDate,
                category: "crm",
            }).catch((syncErr) => {
                console.warn("[CRM] Calendar sync failed on lead convert:", syncErr?.message || syncErr);
            });
        }
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.lead.converted",
            entityType: "CrmLead",
            entityId: id,
            newState: { dealId: result.deal.id, dealName: result.deal.name },
        }).catch(() => { });
        return res.status(201).json({
            success: true,
            message: `Lead successfully converted to Deal '${result.deal.name}'`,
            deal: result.deal,
            lead: result.lead,
        });
    }
    catch (err) {
        console.error("CRM Lead Convert error:", err);
        return res.status(500).json({ error: err.message || "Failed to convert CRM lead" });
    }
});
// ==========================================
// CRM DEALS (Relational DB backed)
// ==========================================
// GET /api/crm/deals - List deals with pagination, stage/status filter, search
exports.crmRouter.get("/deals", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pagination = (0, pagination_1.parsePagination)(req.query, ["createdAt", "value", "stage", "name", "closeDate"]);
        const { stage, status } = req.query;
        const search = pagination.search;
        const where = { tenantId };
        if (stage && stage !== "all")
            where.stage = String(stage);
        if (status && status !== "all")
            where.status = String(status);
        if (search) {
            where.OR = [
                { name: { contains: search, mode: "insensitive" } },
                { customer: { contains: search, mode: "insensitive" } },
                { owner: { contains: search, mode: "insensitive" } },
            ];
        }
        const [total, deals] = await Promise.all([
            prisma_1.prisma.crmDeal.count({ where }),
            prisma_1.prisma.crmDeal.findMany({
                where,
                orderBy: pagination.orderBy,
                skip: pagination.skip,
                take: pagination.take,
            }),
        ]);
        const items = deals.map((d) => ({
            id: d.id,
            name: d.name,
            customer: d.customer,
            stage: d.stage,
            value: Number(d.value),
            closeDate: d.closeDate ? d.closeDate.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "",
            closeDateRaw: d.closeDate ? d.closeDate.toISOString() : null,
            probability: d.probability,
            owner: d.owner || "Deal Specialist",
            ownerAvatar: d.ownerAvatar || "/ui-assets/avatar-01.jpg",
            status: d.status,
            notes: d.notes || "",
            pipelineId: d.pipelineId || null,
            leadId: d.leadId || null,
            createdAt: d.createdAt.toISOString(),
        }));
        res.setHeader("X-Total-Count", String(total));
        return res.json({
            items,
            total,
            page: pagination.page,
            limit: pagination.limit,
        });
    }
    catch (err) {
        console.error("CRM Deals GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch CRM deals" });
    }
});
// GET /api/crm/deals/:id - Single deal with permission & owner/scope verification
exports.crmRouter.get("/deals/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, auth_1.requirePermission)("crm.deals.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const deal = await prisma_1.prisma.crmDeal.findFirst({
            where: { id, tenantId },
        });
        if (!deal) {
            return res.status(404).json({ error: "Deal not found" });
        }
        const crmRoles = [
            ...(req.user?.roles || []),
            String(req.user?.workspaceRole || ""),
        ].map((r) => String(r).toLowerCase().trim());
        const isCrmAdmin = crmRoles.some((r) => ["super_admin", "tenant_admin", "workspace_admin", "admin", "owner", "sales_manager", "crm_admin", "workspace admin", "tenant admin"].includes(r));
        const crmScope = String(req.user?.permissionScopes?.crm || "").toLowerCase();
        const callerUserId = req.user?.userId || req.user?.id || "";
        const callerEmail = String(req.user?.email || "").toLowerCase().trim();
        const dealOwner = String(deal.owner || "").toLowerCase().trim();
        const isOwner = Boolean(dealOwner) &&
            (dealOwner === String(callerUserId).toLowerCase() || (Boolean(callerEmail) && dealOwner === callerEmail));
        if (!isCrmAdmin && crmScope !== "tenant" && !isOwner) {
            return res.status(403).json({
                error: "Forbidden: You can only view CRM deals assigned to you.",
                code: "CRM_OWNER_REQUIRED",
            });
        }
        return res.json({
            id: deal.id,
            name: deal.name,
            customer: deal.customer,
            stage: deal.stage,
            value: Number(deal.value),
            closeDate: deal.closeDate ? deal.closeDate.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "",
            closeDateRaw: deal.closeDate ? deal.closeDate.toISOString() : null,
            probability: deal.probability,
            owner: deal.owner || "Deal Specialist",
            ownerAvatar: deal.ownerAvatar || "/ui-assets/avatar-01.jpg",
            status: deal.status,
            notes: deal.notes || "",
            pipelineId: deal.pipelineId || null,
            leadId: deal.leadId || null,
            createdAt: deal.createdAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Deal GET :id error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch CRM deal" });
    }
});
// POST /api/crm/deals - Create deal
exports.crmRouter.post("/deals", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body;
        if (!body.name || !body.customer) {
            return res.status(400).json({ error: "Deal name and customer are required" });
        }
        const stage = body.stage || "Proposal";
        const status = stage === "Won" ? "Won" : stage === "Lost" ? "Lost" : (body.status || "Open");
        const closeDate = body.closeDate ? new Date(body.closeDate) : null;
        const deal = await prisma_1.prisma.crmDeal.create({
            data: {
                tenantId,
                name: body.name,
                customer: body.customer,
                stage,
                value: Number(body.value || 0),
                closeDate: isNaN(closeDate?.getTime() || NaN) ? null : closeDate,
                probability: Number(body.probability || 50),
                owner: body.owner || "Deal Specialist",
                ownerAvatar: body.ownerAvatar || "/ui-assets/avatar-01.jpg",
                status,
                notes: body.notes || null,
                pipelineId: body.pipelineId || null,
                leadId: body.leadId || null,
            },
        });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:deal:created", {
            id: deal.id,
            name: deal.name,
            customer: deal.customer,
            stage: deal.stage,
            value: Number(deal.value),
            status: deal.status,
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.deal.created",
            entityType: "CrmDeal",
            entityId: deal.id,
            newState: { name: deal.name, value: Number(deal.value), stage: deal.stage, customer: deal.customer },
        }).catch(() => { });
        if (deal.closeDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "crm_deal",
                sourceId: deal.id,
                sourceUrl: "/deals",
                title: `Deal Close Target: ${deal.name}`,
                description: `Customer: ${deal.customer} | Value: ${Number(deal.value)}`,
                startDate: deal.closeDate,
                dueDate: deal.closeDate,
                category: "crm",
            }).catch(() => { });
        }
        return res.status(201).json({
            id: deal.id,
            name: deal.name,
            customer: deal.customer,
            stage: deal.stage,
            value: Number(deal.value),
            closeDate: deal.closeDate ? deal.closeDate.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "",
            probability: deal.probability,
            owner: deal.owner,
            status: deal.status,
            createdAt: deal.createdAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Deals POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create CRM deal" });
    }
});
// PUT /api/crm/deals/:id - Update deal
exports.crmRouter.put("/deals/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const body = req.body;
        const existing = await prisma_1.prisma.crmDeal.findFirst({
            where: { id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Deal not found" });
        }
        const dataToUpdate = {};
        if (body.name !== undefined)
            dataToUpdate.name = body.name;
        if (body.customer !== undefined)
            dataToUpdate.customer = body.customer;
        if (body.stage !== undefined) {
            dataToUpdate.stage = body.stage;
            if (body.stage === "Won")
                dataToUpdate.status = "Won";
            else if (body.stage === "Lost")
                dataToUpdate.status = "Lost";
            else if (!body.status)
                dataToUpdate.status = "Open";
        }
        if (body.status !== undefined)
            dataToUpdate.status = body.status;
        if (body.value !== undefined)
            dataToUpdate.value = Number(body.value);
        if (body.probability !== undefined)
            dataToUpdate.probability = Number(body.probability);
        if (body.owner !== undefined)
            dataToUpdate.owner = body.owner;
        if (body.notes !== undefined)
            dataToUpdate.notes = body.notes;
        if (body.closeDate !== undefined) {
            const parsed = new Date(body.closeDate);
            dataToUpdate.closeDate = isNaN(parsed.getTime()) ? null : parsed;
        }
        const updated = await prisma_1.prisma.crmDeal.update({
            where: { id },
            data: dataToUpdate,
        });
        const updatedIsClosed = updated.stage === "Won" ||
            updated.stage === "Lost" ||
            updated.status === "Won" ||
            updated.status === "Lost";
        if (updatedIsClosed) {
            await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: updated.tenantId,
                sourceModule: "crm_deal",
                sourceId: updated.id,
            }).catch((syncErr) => {
                console.warn("[CRM] Calendar cleanup failed on closed deal:", syncErr?.message || syncErr);
            });
        }
        else if (body.closeDate !== undefined ||
            body.name !== undefined ||
            body.customer !== undefined ||
            body.stage !== undefined ||
            body.status !== undefined ||
            body.value !== undefined) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: updated.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "crm_deal",
                sourceId: updated.id,
                sourceUrl: "/deals",
                title: `Deal Close Target: ${updated.name}`,
                description: `Customer: ${updated.customer} | Stage: ${updated.stage} | Value: ${Number(updated.value || 0)}`,
                startDate: updated.closeDate,
                dueDate: updated.closeDate,
                category: "crm",
            }).catch((syncErr) => {
                console.warn("[CRM] Calendar sync failed on deal update:", syncErr?.message || syncErr);
            });
        }
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.deal.updated",
            entityType: "CrmDeal",
            entityId: id,
            oldState: { name: existing.name, stage: existing.stage, value: Number(existing.value) },
            newState: dataToUpdate,
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:deal:updated", {
            id: updated.id,
            name: updated.name,
            stage: updated.stage,
            value: Number(updated.value),
            status: updated.status,
        });
        return res.json({ success: true, deal: updated });
    }
    catch (err) {
        console.error("CRM Deals PUT error:", err);
        return res.status(500).json({ error: err.message || "Failed to update CRM deal" });
    }
});
// PATCH /api/crm/deals/:id/stage - Update stage
exports.crmRouter.patch("/deals/:id/stage", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { stage } = req.body;
        if (!stage) {
            return res.status(400).json({ error: "Stage is required" });
        }
        const existing = await prisma_1.prisma.crmDeal.findFirst({
            where: { id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Deal not found" });
        }
        const status = stage === "Won" ? "Won" : stage === "Lost" ? "Lost" : "Open";
        const updated = await prisma_1.prisma.crmDeal.update({
            where: { id },
            data: { stage, status },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.deal.stage_updated",
            entityType: "CrmDeal",
            entityId: id,
            oldState: { stage: existing.stage, status: existing.status },
            newState: { stage: updated.stage, status: updated.status },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: updated.stage === "Won" ? "crm.deal.won" : "crm.deal.stage_changed",
            entityType: "CrmDeal",
            entityId: id,
            actorId: req.user?.userId || req.user?.id,
            payload: { id, stage: updated.stage, status: updated.status, value: Number(existing.value) },
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:deal:stageChanged", {
            id: updated.id,
            stage: updated.stage,
            status: updated.status,
        });
        if (updated.stage === "Won" || updated.stage === "Lost") {
            await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: updated.tenantId,
                sourceModule: "crm_deal",
                sourceId: updated.id,
            }).catch((syncErr) => {
                console.warn("[CRM] Calendar cleanup failed on deal stage change:", syncErr?.message || syncErr);
            });
        }
        else if (updated.closeDate) {
            await calendar_sync_service_1.CalendarSyncService.upsertLinkedCalendarEvent({
                tenantId,
                expectedSourceTenantId: updated.tenantId,
                userId: req.user?.userId || req.user?.id || null,
                sourceModule: "crm_deal",
                sourceId: updated.id,
                sourceUrl: "/deals",
                title: `Deal Close Target: ${updated.name}`,
                description: `Customer: ${updated.customer} | Stage: ${updated.stage}`,
                startDate: updated.closeDate,
                dueDate: updated.closeDate,
                category: "crm",
            }).catch((syncErr) => {
                console.warn("[CRM] Calendar sync failed on deal stage reopen:", syncErr?.message || syncErr);
            });
        }
        if (updated.stage === "Won" && existing.stage !== "Won") {
            const actorUid = String(req.user?.userId || req.user?.id || "");
            if (actorUid) {
                await ecosystem_dispatch_service_1.EcosystemDispatchService.dispatch({
                    tenantId,
                    userIds: [actorUid],
                    eventKey: "crm.deal_won",
                    title: `Deal Won: ${existing.name}`,
                    message: `CRM Deal with ${existing.customer} closed Won (${Number(existing.value || 0)}).`,
                    module: "CRM",
                    actionUrl: "/deals",
                    entityTitle: existing.name,
                    emailTemplateId: "crm-deal-won",
                    whatsappEventKey: "crm.deal_won",
                }).catch(() => { });
            }
        }
        return res.json({ success: true, stage: updated.stage, status: updated.status });
    }
    catch (err) {
        console.error("CRM Deals PATCH stage error:", err);
        return res.status(500).json({ error: err.message || "Failed to update deal stage" });
    }
});
// DELETE /api/crm/deals/:id - Delete deal
exports.crmRouter.delete("/deals/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const existing = await prisma_1.prisma.crmDeal.findFirst({
            where: { id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Deal not found" });
        }
        await prisma_1.prisma.crmDeal.delete({
            where: { id },
        });
        await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
            tenantId,
            expectedSourceTenantId: existing.tenantId,
            sourceModule: "crm_deal",
            sourceId: id,
        }).catch((syncErr) => {
            console.warn("[CRM] Calendar cleanup failed on deal delete:", syncErr?.message || syncErr);
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.deal.deleted",
            entityType: "CrmDeal",
            entityId: id,
            oldState: { name: existing.name, customer: existing.customer, value: Number(existing.value) },
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:deal:deleted", { id });
        return res.json({ success: true, message: "Deal deleted" });
    }
    catch (err) {
        console.error("CRM Deals DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete CRM deal" });
    }
});
// ==========================================
// CRM PROPOSALS & QUOTATIONS
// ==========================================
// GET /api/crm/proposals/lookups - Live customers, warehouses, products & tax rates for proposal builder
exports.crmRouter.get(["/proposals/lookups", "/quotations/lookups"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        let [customers, contacts, warehouses, products, taxRates, tenant] = await Promise.all([
            // @bounded-exception: internal-service-helper — Internal OTHER module (customer) requires complete scoped set for transactional/business integrity
            prisma_1.prisma.customer.findMany({
                where: { tenantId },
                orderBy: { name: "asc" },
                select: { id: true, name: true, email: true, phone: true, gstin: true, city: true },
            }),
            // @bounded-exception: internal-service-helper — Internal OTHER module (crmContact) requires complete scoped set for transactional/business integrity
            prisma_1.prisma.crmContact.findMany({
                where: { tenantId },
                orderBy: { name: "asc" },
                select: { id: true, name: true, email: true, phone: true, company: true, city: true },
            }),
            // @bounded-exception: internal-service-helper — Internal OTHER module (warehouse) requires complete scoped set for transactional/business integrity
            prisma_1.prisma.warehouse.findMany({
                where: { tenantId },
                orderBy: [{ isDefault: "desc" }, { name: "asc" }],
                select: { id: true, name: true, location: true, city: true, isDefault: true },
            }),
            // @bounded-exception: internal-service-helper — Internal OTHER module (product) requires complete scoped set for transactional/business integrity
            prisma_1.prisma.product.findMany({
                where: { tenantId, isActive: true },
                orderBy: { name: "asc" },
                include: { taxRate: true },
            }),
            // @bounded-exception: internal-service-helper — Internal OTHER module (taxRate) requires complete scoped set for transactional/business integrity
            prisma_1.prisma.taxRate.findMany({
                where: { tenantId },
                orderBy: [{ isDefault: "desc" }, { name: "asc" }],
                select: { id: true, name: true, rate: true, isDefault: true },
            }),
            prisma_1.prisma.tenant.findUnique({
                where: { id: tenantId },
                select: { id: true, name: true, logoUrl: true },
            }),
        ]);
        if (warehouses.length === 0) {
            const defaultWh = await prisma_1.prisma.warehouse.create({
                data: {
                    tenantId,
                    name: "Main Fulfillment Center",
                    location: "Primary Operations Hub",
                    isDefault: true,
                },
                select: { id: true, name: true, location: true, city: true, isDefault: true },
            });
            warehouses = [defaultWh];
        }
        const seenKeys = new Set();
        const mergedCustomers = [];
        for (const c of customers) {
            const key = (c.email || c.name).trim().toLowerCase();
            seenKeys.add(key);
            mergedCustomers.push({
                id: c.id,
                name: c.name,
                email: c.email || "",
                phone: c.phone || "",
                gstin: c.gstin || "",
                source: "customer",
            });
        }
        for (const ct of contacts) {
            const key = (ct.email || ct.name).trim().toLowerCase();
            if (seenKeys.has(key))
                continue;
            seenKeys.add(key);
            mergedCustomers.push({
                id: ct.id,
                name: ct.name,
                email: ct.email || "",
                phone: ct.phone || "",
                gstin: "",
                source: "contact",
            });
        }
        return res.json({
            customers: mergedCustomers,
            warehouses,
            products: products.map((p) => ({
                id: p.id,
                name: p.name,
                sku: p.sku,
                shortDescription: p.shortDescription || "",
                description: p.description || "",
                salePrice: Number(p.salePrice || 0),
                image: p.image || null,
                taxRateId: p.taxRateId || null,
                taxRate: p.taxRate ? Number(p.taxRate.rate || 0) : 0,
                taxName: p.taxRate ? p.taxRate.name : "",
            })),
            taxRates: taxRates.map((t) => ({
                id: t.id,
                name: t.name,
                rate: Number(t.rate || 0),
                isDefault: t.isDefault,
            })),
            organization: {
                name: tenant?.name || "Master HRMS",
                logoUrl: tenant?.logoUrl || null,
            },
        });
    }
    catch (err) {
        console.error("Proposals lookups GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to load proposal lookup data" });
    }
});
// GET /api/crm/proposals or /api/crm/quotations - List proposals / quotations with search, filter, sort & pagination
exports.crmRouter.get(["/proposals", "/quotations"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pagination = (0, pagination_1.parsePaginationParams)(req, "createdAt", 10);
        const search = String(req.query.search || "").trim().toLowerCase();
        const statusFilter = String(req.query.status || "").trim().toLowerCase();
        const customerFilter = String(req.query.customer || req.query.customerId || "").trim().toLowerCase();
        const dateFrom = String(req.query.dateFrom || "").trim();
        const dateTo = String(req.query.dateTo || "").trim();
        const sortBy = String(req.query.sortBy || "createdAt").trim();
        const sortDir = String(req.query.sortDir || "desc").trim().toLowerCase() === "asc" ? "asc" : "desc";
        const where = { tenantId };
        if (statusFilter && statusFilter !== "all") {
            where.status = statusFilter;
        }
        // @bounded-exception: internal-service-helper — Internal OTHER module (crmProposal) requires complete scoped set for transactional/business integrity
        const rawProposals = await prisma_1.prisma.crmProposal.findMany({
            where,
            orderBy: { createdAt: "desc" },
        });
        let formatted = rawProposals.map((p) => attachProposalShareMeta((0, sales_proposal_service_1.unpackProposalRecord)(p), tenantId, req));
        if (search) {
            formatted = formatted.filter((p) => p.proposalNo.toLowerCase().includes(search) ||
                p.title.toLowerCase().includes(search) ||
                p.clientName.toLowerCase().includes(search) ||
                p.clientEmail.toLowerCase().includes(search) ||
                p.warehouseName.toLowerCase().includes(search));
        }
        if (customerFilter && customerFilter !== "all") {
            formatted = formatted.filter((p) => (p.customerId && p.customerId.toLowerCase() === customerFilter) ||
                p.clientName.toLowerCase() === customerFilter ||
                p.clientEmail.toLowerCase() === customerFilter);
        }
        if (dateFrom) {
            formatted = formatted.filter((p) => p.proposalDate >= dateFrom);
        }
        if (dateTo) {
            formatted = formatted.filter((p) => p.proposalDate <= dateTo);
        }
        formatted.sort((a, b) => {
            let cmp = 0;
            switch (sortBy) {
                case "proposalNo":
                    cmp = a.proposalNo.localeCompare(b.proposalNo);
                    break;
                case "clientName":
                case "customer":
                    cmp = a.clientName.localeCompare(b.clientName);
                    break;
                case "proposalDate":
                    cmp = a.proposalDate.localeCompare(b.proposalDate);
                    break;
                case "dueDate":
                    cmp = (a.dueDate || "").localeCompare(b.dueDate || "");
                    break;
                case "subtotal":
                    cmp = a.subtotal - b.subtotal;
                    break;
                case "taxTotal":
                case "tax":
                    cmp = a.taxTotal - b.taxTotal;
                    break;
                case "totalAmount":
                case "amount":
                    cmp = a.totalAmount - b.totalAmount;
                    break;
                case "balance":
                    cmp = a.balance - b.balance;
                    break;
                case "status":
                    cmp = a.status.localeCompare(b.status);
                    break;
                default:
                    cmp = a.createdAt.localeCompare(b.createdAt);
                    break;
            }
            return sortDir === "asc" ? cmp : -cmp;
        });
        const total = formatted.length;
        if (pagination.isPaginated) {
            const sliced = formatted.slice(pagination.skip, pagination.skip + pagination.limit);
            return res.json((0, pagination_1.formatPaginatedResponse)(sliced, total, pagination));
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json(formatted);
    }
    catch (err) {
        console.error("Proposals GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch proposals" });
    }
});
// GET /api/crm/proposals/:id/pdf or /api/crm/quotations/:id/pdf - Download formatted A4 Sales Proposal PDF
exports.crmRouter.get(["/proposals/:id/pdf", "/quotations/:id/pdf"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const proposal = await prisma_1.prisma.crmProposal.findFirst({
            where: { id, tenantId },
            include: {
                tenant: {
                    select: { name: true, logoUrl: true, address: true, phone: true, currency: true },
                },
            },
        });
        if (!proposal) {
            return res.status(404).json({ error: "Sales proposal not found" });
        }
        const unpacked = (0, sales_proposal_service_1.unpackProposalRecord)(proposal);
        const primaryColor = typeof req.query.primaryColor === "string" ? req.query.primaryColor : undefined;
        const currencyCode = typeof req.query.currency === "string" && req.query.currency.trim()
            ? req.query.currency.trim()
            : proposal.tenant?.currency || "INR";
        const currencySymbol = typeof req.query.currencySymbol === "string" ? req.query.currencySymbol : undefined;
        const pdfBuffer = await (0, proposal_pdf_service_1.generateSalesProposalPdf)({
            proposal: unpacked,
            organization: {
                name: proposal.tenant?.name || "Master HRMS",
                address: proposal.tenant?.address || null,
                phone: proposal.tenant?.phone || null,
                logoUrl: proposal.tenant?.logoUrl || null,
                primaryColor: primaryColor || null,
            },
            currencyCode,
            currencySymbol,
        });
        const safeFileName = `Sales-Proposal-${unpacked.proposalNo.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;
        const disposition = req.query.inline === "1" ? "inline" : "attachment";
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `${disposition}; filename="${safeFileName}"`);
        res.setHeader("Content-Length", String(pdfBuffer.length));
        res.setHeader("Cache-Control", "no-store");
        return res.send(pdfBuffer);
    }
    catch (err) {
        console.error("Proposal PDF GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to generate proposal PDF" });
    }
});
// GET /api/crm/proposals/:id or /api/crm/quotations/:id - Single proposal detail
exports.crmRouter.get(["/proposals/:id", "/quotations/:id"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const proposal = await prisma_1.prisma.crmProposal.findFirst({
            where: { id, tenantId },
            include: {
                tenant: { select: { name: true, logoUrl: true } },
            },
        });
        if (!proposal) {
            return res.status(404).json({ error: "Sales proposal not found" });
        }
        const formatted = attachProposalShareMeta((0, sales_proposal_service_1.unpackProposalRecord)(proposal), tenantId, req);
        return res.json({
            success: true,
            proposal: formatted,
            shareToken: formatted.shareToken,
            publicUrl: formatted.publicUrl,
            organization: {
                name: proposal.tenant?.name || "Master HRMS",
                logoUrl: proposal.tenant?.logoUrl || null,
            },
        });
    }
    catch (err) {
        console.error("Proposal detail GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to load sales proposal" });
    }
});
// POST /api/crm/proposals or /api/crm/quotations - Create proposal / quotation
exports.crmRouter.post(["/proposals", "/quotations"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body || {};
        const clientName = String(body.clientName || body.client || "").trim();
        if (!clientName) {
            return res.status(400).json({ error: "Customer name is required" });
        }
        const proposalDate = typeof body.proposalDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.proposalDate.trim())
            ? body.proposalDate.trim()
            : new Date().toISOString().slice(0, 10);
        const dueDateStr = typeof body.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate.trim())
            ? body.dueDate.trim()
            : typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())
                ? body.date.trim()
                : null;
        const hasItems = Array.isArray(body.items) && body.items.length > 0;
        const computed = hasItems
            ? (0, sales_proposal_service_1.normalizeLineItems)(body.items)
            : {
                lines: [],
                subtotal: Number(body.subtotal ?? body.amount ?? 0),
                discountTotal: Number(body.discountTotal ?? 0),
                taxTotal: Number(body.taxTotal ?? 0),
                totalAmount: Number(body.totalAmount ?? body.amount ?? 0),
            };
        const proposalNo = typeof body.proposalNo === "string" && body.proposalNo.trim()
            ? body.proposalNo.trim()
            : await (0, sales_proposal_service_1.generateNextProposalNumber)(tenantId, proposalDate);
        const allowedStatuses = new Set(["draft", "sent", "accepted", "rejected", "converted"]);
        const initialStatus = allowedStatuses.has(String(body.status || "").toLowerCase())
            ? String(body.status).toLowerCase()
            : "draft";
        const packedItems = (0, sales_proposal_service_1.packProposalItems)(computed.lines, {
            proposalDate,
            dueDate: dueDateStr,
            customerId: body.customerId || null,
            customerAvatar: body.customerAvatar || null,
            warehouseId: body.warehouseId || null,
            warehouseName: body.warehouseName || "Main Fulfillment Center",
            subtotal: computed.subtotal,
            discountTotal: computed.discountTotal,
            taxTotal: computed.taxTotal,
            totalAmount: computed.totalAmount,
            balance: computed.totalAmount,
            sentAt: null,
            sentToEmail: null,
        });
        const created = await prisma_1.prisma.crmProposal.create({
            data: {
                tenantId,
                proposalNo,
                title: String(body.title || `Sales Proposal for ${clientName}`).trim(),
                clientName,
                clientEmail: body.clientEmail ? String(body.clientEmail).trim() : null,
                clientGstin: body.clientGstin ? String(body.clientGstin).trim() : null,
                amount: computed.totalAmount,
                status: initialStatus,
                validUntil: dueDateStr ? new Date(`${dueDateStr}T00:00:00.000Z`) : null,
                items: packedItems,
                terms: body.terms !== undefined ? String(body.terms).trim() : "Net 30",
                notes: body.notes !== undefined ? String(body.notes).trim() : null,
            },
        });
        const formatted = attachProposalShareMeta((0, sales_proposal_service_1.unpackProposalRecord)(created), tenantId, req);
        (0, socket_1.broadcastToTenant)(tenantId, "proposal:created", {
            id: formatted.id,
            proposalNo: formatted.proposalNo,
            title: formatted.title,
            client: formatted.clientName,
            amount: formatted.totalAmount,
            status: formatted.status,
        });
        return res.status(201).json(formatted);
    }
    catch (err) {
        console.error("Proposals POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create proposal" });
    }
});
// PUT / PATCH /api/crm/proposals/:id or /api/crm/quotations/:id - Update proposal details, line items, or status
const handleUpdateProposal = async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const body = req.body || {};
        const existing = await prisma_1.prisma.crmProposal.findFirst({
            where: { id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Proposal not found" });
        }
        const prev = (0, sales_proposal_service_1.unpackProposalRecord)(existing);
        const nextClientName = body.clientName !== undefined
            ? String(body.clientName).trim()
            : body.client !== undefined
                ? String(body.client).trim()
                : prev.clientName;
        const nextProposalDate = typeof body.proposalDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.proposalDate.trim())
            ? body.proposalDate.trim()
            : prev.proposalDate;
        const nextDueDate = body.dueDate !== undefined
            ? (typeof body.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate.trim()) ? body.dueDate.trim() : null)
            : body.validUntil !== undefined
                ? (body.validUntil ? new Date(body.validUntil).toISOString().slice(0, 10) : null)
                : body.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(body.date).trim())
                    ? String(body.date).trim()
                    : prev.dueDate;
        let lines = prev.items;
        let subtotal = prev.subtotal;
        let discountTotal = prev.discountTotal;
        let taxTotal = prev.taxTotal;
        let totalAmount = prev.totalAmount;
        if (Array.isArray(body.items)) {
            const computed = (0, sales_proposal_service_1.normalizeLineItems)(body.items);
            lines = computed.lines;
            subtotal = computed.subtotal;
            discountTotal = computed.discountTotal;
            taxTotal = computed.taxTotal;
            totalAmount = computed.totalAmount;
        }
        else if (body.amount !== undefined) {
            totalAmount = Number(body.amount);
            subtotal = body.subtotal !== undefined ? Number(body.subtotal) : totalAmount;
            discountTotal = body.discountTotal !== undefined ? Number(body.discountTotal) : prev.discountTotal;
            taxTotal = body.taxTotal !== undefined ? Number(body.taxTotal) : prev.taxTotal;
        }
        const nextStatus = body.status !== undefined ? String(body.status).toLowerCase() : prev.status;
        const nextBalance = nextStatus === "converted" ? 0 : totalAmount;
        const packedItems = (0, sales_proposal_service_1.packProposalItems)(lines, {
            proposalDate: nextProposalDate,
            dueDate: nextDueDate,
            customerId: body.customerId !== undefined ? body.customerId : prev.customerId,
            customerAvatar: body.customerAvatar !== undefined ? body.customerAvatar : prev.customerAvatar,
            warehouseId: body.warehouseId !== undefined ? body.warehouseId : prev.warehouseId,
            warehouseName: body.warehouseName !== undefined ? body.warehouseName : prev.warehouseName,
            subtotal,
            discountTotal,
            taxTotal,
            totalAmount,
            balance: nextBalance,
            sentAt: prev.sentAt,
            sentToEmail: prev.sentToEmail,
            convertedInvoiceNo: prev.convertedInvoiceNo,
            convertedSaleId: prev.convertedSaleId,
        });
        const updated = await prisma_1.prisma.crmProposal.update({
            where: { id: existing.id },
            data: {
                title: body.title !== undefined ? String(body.title).trim() : existing.title,
                clientName: nextClientName || existing.clientName,
                clientEmail: body.clientEmail !== undefined ? (String(body.clientEmail).trim() || null) : existing.clientEmail,
                clientGstin: body.clientGstin !== undefined ? (String(body.clientGstin).trim() || null) : existing.clientGstin,
                amount: totalAmount,
                status: nextStatus,
                validUntil: nextDueDate ? new Date(`${nextDueDate}T00:00:00.000Z`) : null,
                terms: body.terms !== undefined ? String(body.terms).trim() : existing.terms,
                notes: body.notes !== undefined ? String(body.notes).trim() : existing.notes,
                items: packedItems,
            },
        });
        const formatted = attachProposalShareMeta((0, sales_proposal_service_1.unpackProposalRecord)(updated), tenantId, req);
        (0, socket_1.broadcastToTenant)(tenantId, "proposal:updated", {
            id: formatted.id,
            proposalNo: formatted.proposalNo,
            status: formatted.status,
            title: formatted.title,
        });
        return res.json({
            success: true,
            proposal: formatted,
            shareToken: formatted.shareToken,
            publicUrl: formatted.publicUrl,
        });
    }
    catch (err) {
        console.error("Proposals UPDATE error:", err);
        return res.status(500).json({ error: err.message || "Failed to update proposal" });
    }
};
exports.crmRouter.patch(["/proposals/:id", "/quotations/:id"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, handleUpdateProposal);
exports.crmRouter.put(["/proposals/:id", "/quotations/:id"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, handleUpdateProposal);
// POST /api/crm/proposals/:id/send - Email proposal directly to customer email & mark as Sent
exports.crmRouter.post(["/proposals/:id/send", "/quotations/:id/send"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { email, subject, message, currencySymbol, requestedSenderId, senderId } = req.body || {};
        const existing = await prisma_1.prisma.crmProposal.findFirst({
            where: { id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Proposal not found" });
        }
        const prev = (0, sales_proposal_service_1.unpackProposalRecord)(existing);
        const recipientEmail = String(email || prev.clientEmail || "").trim();
        if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
            return res.status(400).json({
                error: "A valid customer email address is required to send this proposal.",
            });
        }
        const originHeader = (typeof req.headers.origin === "string" && req.headers.origin) ||
            (typeof req.body?.originUrl === "string" && req.body.originUrl) ||
            undefined;
        const mailResult = await (0, sales_proposal_service_1.dispatchProposalEmail)({
            tenantId,
            proposal: { ...prev, clientEmail: recipientEmail },
            recipientEmail,
            originUrl: originHeader,
            customSubject: typeof subject === "string" ? subject : undefined,
            customMessage: typeof message === "string" ? message : undefined,
            currencySymbol: typeof currencySymbol === "string" ? currencySymbol : "$",
            requestedSenderId: (requestedSenderId || senderId || null),
            userId: req.user?.id || req.user?.userId || null,
            actorEmail: req.user?.email || null,
            roles: req.user?.roles || [],
            isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
        });
        if (!mailResult.success) {
            return res.status(mailResult.status || 502).json({
                success: false,
                emailSent: false,
                error: mailResult.error || "Failed to deliver proposal email. Check email configuration.",
                code: mailResult.code || "MAIL_DELIVERY_FAILED",
            });
        }
        const nowIso = new Date().toISOString();
        const nextStatus = prev.status === "draft" ? "sent" : prev.status;
        const packedItems = (0, sales_proposal_service_1.packProposalItems)(prev.items, {
            proposalDate: prev.proposalDate,
            dueDate: prev.dueDate,
            customerId: prev.customerId,
            customerAvatar: prev.customerAvatar,
            warehouseId: prev.warehouseId,
            warehouseName: prev.warehouseName,
            subtotal: prev.subtotal,
            discountTotal: prev.discountTotal,
            taxTotal: prev.taxTotal,
            totalAmount: prev.totalAmount,
            balance: prev.balance,
            sentAt: nowIso,
            sentToEmail: recipientEmail,
            convertedInvoiceNo: prev.convertedInvoiceNo,
            convertedSaleId: prev.convertedSaleId,
        });
        const updated = await prisma_1.prisma.crmProposal.update({
            where: { id: existing.id },
            data: {
                clientEmail: recipientEmail,
                status: nextStatus,
                items: packedItems,
            },
        });
        const formatted = attachProposalShareMeta((0, sales_proposal_service_1.unpackProposalRecord)(updated), tenantId, req);
        (0, socket_1.broadcastToTenant)(tenantId, "proposal:sent", {
            id: formatted.id,
            proposalNo: formatted.proposalNo,
            sentTo: recipientEmail,
            status: formatted.status,
        });
        return res.json({
            success: true,
            emailSent: true,
            sentTo: recipientEmail,
            messageId: mailResult.messageId || null,
            portalUrl: mailResult.portalUrl,
            publicUrl: mailResult.portalUrl,
            shareToken: mailResult.shareToken || formatted.shareToken,
            message: `Proposal ${formatted.proposalNo} sent to ${recipientEmail}`,
            proposal: {
                ...formatted,
                publicUrl: mailResult.portalUrl,
                shareToken: mailResult.shareToken || formatted.shareToken,
            },
        });
    }
    catch (err) {
        console.error("Proposal Send Email error:", err);
        return res.status(500).json({ error: err.message || "Failed to send proposal email" });
    }
});
// POST /api/crm/proposals/:id/accept - Accept proposal
exports.crmRouter.post(["/proposals/:id/accept", "/quotations/:id/accept"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const existing = await prisma_1.prisma.crmProposal.findFirst({ where: { id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Proposal not found" });
        const updated = await prisma_1.prisma.crmProposal.update({
            where: { id: existing.id },
            data: { status: "accepted" },
        });
        const formatted = (0, sales_proposal_service_1.unpackProposalRecord)(updated);
        (0, socket_1.broadcastToTenant)(tenantId, "proposal:updated", {
            id: formatted.id,
            proposalNo: formatted.proposalNo,
            status: "accepted",
        });
        return res.json({ success: true, message: `Proposal ${formatted.proposalNo} accepted`, proposal: formatted });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to accept proposal" });
    }
});
// POST /api/crm/proposals/:id/reject - Reject proposal
exports.crmRouter.post(["/proposals/:id/reject", "/quotations/:id/reject"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const existing = await prisma_1.prisma.crmProposal.findFirst({ where: { id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Proposal not found" });
        const updated = await prisma_1.prisma.crmProposal.update({
            where: { id: existing.id },
            data: { status: "rejected" },
        });
        const formatted = (0, sales_proposal_service_1.unpackProposalRecord)(updated);
        (0, socket_1.broadcastToTenant)(tenantId, "proposal:updated", {
            id: formatted.id,
            proposalNo: formatted.proposalNo,
            status: "rejected",
        });
        return res.json({ success: true, message: `Proposal ${formatted.proposalNo} rejected`, proposal: formatted });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to reject proposal" });
    }
});
// POST /api/crm/proposals/:id/convert or /api/crm/quotations/:id/convert - One-click convert proposal to formal Sale Invoice
exports.crmRouter.post(["/proposals/:id/convert", "/quotations/:id/convert"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const proposal = await prisma_1.prisma.crmProposal.findFirst({
            where: { id, tenantId },
        });
        if (!proposal) {
            return res.status(404).json({ error: "Proposal not found" });
        }
        const unpacked = (0, sales_proposal_service_1.unpackProposalRecord)(proposal);
        const count = await prisma_1.prisma.sale.count({ where: { tenantId } });
        const invoiceNo = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            // 1. Create Sale record
            const sale = await tx.sale.create({
                data: {
                    tenantId,
                    invoiceNo,
                    type: "invoice",
                    customerName: proposal.clientName,
                    customerGstin: proposal.clientGstin || "",
                    subtotal: unpacked.subtotal,
                    cgst: 0,
                    sgst: 0,
                    igst: 0,
                    totalTax: unpacked.taxTotal,
                    total: unpacked.totalAmount,
                    paidAmount: 0,
                    paymentStatus: "unpaid",
                    notes: `Converted from Proposal ${proposal.proposalNo}: ${proposal.title}`,
                },
            });
            const packedItems = (0, sales_proposal_service_1.packProposalItems)(unpacked.items, {
                proposalDate: unpacked.proposalDate,
                dueDate: unpacked.dueDate,
                customerId: unpacked.customerId,
                customerAvatar: unpacked.customerAvatar,
                warehouseId: unpacked.warehouseId,
                warehouseName: unpacked.warehouseName,
                subtotal: unpacked.subtotal,
                discountTotal: unpacked.discountTotal,
                taxTotal: unpacked.taxTotal,
                totalAmount: unpacked.totalAmount,
                balance: 0,
                sentAt: unpacked.sentAt,
                sentToEmail: unpacked.sentToEmail,
                convertedInvoiceNo: invoiceNo,
                convertedSaleId: sale.id,
            });
            // 2. Mark proposal as converted
            await tx.crmProposal.update({
                where: { id: proposal.id },
                data: { status: "converted", items: packedItems },
            });
            return sale;
        });
        await (0, ledger_posting_service_1.autoPostSaleToLedger)({
            tenantId,
            saleId: result.id,
            invoiceNo: result.invoiceNo,
            total: Number(result.total || 0),
            subtotal: Number(result.subtotal || 0),
            totalTax: Number(result.totalTax || 0),
            paymentMode: "Credit",
            isPaid: false,
        }).catch((glErr) => {
            console.warn(`[crm:proposal:convert] Auto-post to GL deferred for sale ${result.id}:`, glErr?.message);
        });
        (0, socket_1.broadcastToTenant)(tenantId, "proposal:converted", {
            proposalId: proposal.id,
            invoiceNo: result.invoiceNo,
            saleId: result.id,
        });
        return res.json({
            success: true,
            message: `Proposal converted to Invoice ${result.invoiceNo}`,
            saleId: result.id,
            invoiceNo: result.invoiceNo,
        });
    }
    catch (err) {
        console.error("Proposal Convert error:", err);
        return res.status(500).json({ error: err.message || "Failed to convert proposal" });
    }
});
// POST /api/crm/proposals/:id/convert-to-project - Convert Proposal into active Project with tasks
exports.crmRouter.post("/proposals/:id/convert-to-project", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const proposal = await prisma_1.prisma.crmProposal.findFirst({
            where: { id, tenantId },
        });
        if (!proposal) {
            return res.status(404).json({ error: "Proposal not found" });
        }
        const items = Array.isArray(proposal.items) ? proposal.items : [];
        const creatorId = req.user?.userId || req.user?.id || null;
        const creatorEmail = String(req.user?.email || "owner@workspace.local").trim().toLowerCase();
        const creatorName = String(req.user?.profile?.fullName || req.user?.name || creatorEmail);
        const project = await prisma_1.prisma.$transaction(async (tx) => {
            const createdProject = await tx.project.create({
                data: {
                    tenantId,
                    name: `${proposal.title} — ${proposal.clientName}`,
                    description: `Client Project generated from Proposal #${proposal.proposalNo}`,
                    status: "active",
                    budget: Number(proposal.amount || 0),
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
            if (items.length > 0) {
                for (const item of items) {
                    await tx.projectTask.create({
                        data: {
                            tenantId,
                            projectId: createdProject.id,
                            title: item.name || item.description || "Project Deliverable Item",
                            description: `Deliverable scope item from proposal quotation (Qty: ${item.qty || 1}, Rate: ${item.rate || 0})`,
                            status: "todo",
                            priority: "medium",
                        },
                    });
                }
            }
            else {
                await tx.projectTask.create({
                    data: {
                        tenantId,
                        projectId: createdProject.id,
                        title: `Deliverable Scope: ${proposal.title}`,
                        description: `Deliverable scope item for ${proposal.clientName}`,
                        status: "todo",
                        priority: "medium",
                    },
                });
            }
            await tx.crmProposal.update({
                where: { id: proposal.id },
                data: { status: "accepted" },
            });
            return createdProject;
        });
        (0, socket_1.broadcastToTenant)(tenantId, "proposal:converted_to_project", {
            proposalId: proposal.id,
            projectId: project.id,
            projectName: project.name,
        });
        return res.status(201).json({
            success: true,
            message: `Proposal #${proposal.proposalNo} converted to Project: ${project.name}`,
            projectId: project.id,
            project,
        });
    }
    catch (err) {
        console.error("Proposal to Project convert error:", err);
        return res.status(500).json({ error: err.message || "Failed to convert proposal to project" });
    }
});
// POST /api/crm/deals/:id/convert-to-project - Hand off CRM Deal into an active Project Workspace project
exports.crmRouter.post("/deals/:id/convert-to-project", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const deal = await prisma_1.prisma.crmDeal.findFirst({
            where: { id, tenantId },
        });
        if (!deal) {
            return res.status(404).json({ error: "CRM Deal not found." });
        }
        const creatorId = req.user?.userId || req.user?.id || null;
        const creatorEmail = String(req.user?.email || "owner@workspace.local").trim().toLowerCase();
        const creatorName = String(req.user?.profile?.fullName || req.user?.name || creatorEmail);
        const project = await prisma_1.prisma.$transaction(async (tx) => {
            const createdProject = await tx.project.create({
                data: {
                    tenantId,
                    name: String(req.body?.projectName || deal.name || "CRM Deal Delivery").trim(),
                    clientName: deal.customer || null,
                    description: `Delivery project handed off from CRM Deal (${deal.stage})`,
                    status: "active",
                    priority: "high",
                    budget: Number(deal.value || 0),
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
            await tx.projectTask.create({
                data: {
                    tenantId,
                    projectId: createdProject.id,
                    title: `Onboarding & Kickoff: ${deal.name}`,
                    description: `Initial kickoff milestone generated from CRM Deal ID ${deal.id}.`,
                    status: "todo",
                    priority: "high",
                },
            });
            if (deal.stage !== "Won") {
                await tx.crmDeal.update({
                    where: { id: deal.id },
                    data: { stage: "Won", status: "Won" },
                });
            }
            return createdProject;
        });
        await calendar_sync_service_1.CalendarSyncService.deleteLinkedCalendarEvent({
            tenantId,
            expectedSourceTenantId: deal.tenantId,
            sourceModule: "crm_deal",
            sourceId: deal.id,
        }).catch((syncErr) => {
            console.warn("[CRM] Calendar cleanup failed on deal convert-to-project:", syncErr?.message || syncErr);
        });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: "crm.deal.converted_to_project",
            entityType: "CrmDeal",
            entityId: deal.id,
            actorId: req.user?.userId || req.user?.id,
            payload: { dealId: deal.id, projectId: project.id, projectName: project.name },
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "deal:converted_to_project", {
            dealId: deal.id,
            projectId: project.id,
            projectName: project.name,
        });
        return res.status(201).json({
            success: true,
            message: `Deal "${deal.name}" converted to Project: ${project.name}`,
            projectId: project.id,
            project,
        });
    }
    catch (err) {
        console.error("CRM Deal Convert to Project error:", err);
        return res.status(500).json({ error: err.message || "Failed to convert CRM deal to project." });
    }
});
// DELETE /api/crm/proposals/:id or /api/crm/quotations/:id - Delete proposal
exports.crmRouter.delete(["/proposals/:id", "/quotations/:id"], auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        await prisma_1.prisma.crmProposal.deleteMany({
            where: { id, tenantId },
        });
        return res.json({ success: true, message: "Proposal deleted" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete proposal" });
    }
});
// ==========================================
// PUBLIC CLIENT QUOTATION SELF-SERVICE PORTAL (Wave 2.3 Hardened)
// ==========================================
function resolveProposalOriginForRequest(req) {
    const originHeader = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
    if (originHeader && /^https?:\/\//i.test(originHeader)) {
        return originHeader.replace(/\/+$/, "");
    }
    const forwardedHost = typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"].trim() : "";
    const host = forwardedHost || (typeof req.headers.host === "string" ? req.headers.host.trim() : "");
    if (host) {
        const protoHeader = typeof req.headers["x-forwarded-proto"] === "string" ? req.headers["x-forwarded-proto"].split(",")[0].trim() : "";
        const proto = protoHeader || req.protocol || "https";
        return `${proto}://${host}`.replace(/\/+$/, "");
    }
    return "";
}
function attachProposalShareMeta(proposal, tenantId, req) {
    const shareToken = (0, sales_proposal_service_1.generateProposalShareToken)(tenantId, proposal.id);
    const publicUrl = (0, sales_proposal_service_1.buildProposalPublicUrl)(resolveProposalOriginForRequest(req), proposal.id, shareToken);
    return {
        ...proposal,
        shareToken,
        publicUrl,
    };
}
async function resolveOptionalProposalSession(req, proposalTenantId) {
    let rawJwt;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
        rawJwt = authHeader.slice(7).trim();
    }
    else if (req.cookies?.hrms_auth_token) {
        rawJwt = String(req.cookies.hrms_auth_token).trim();
    }
    else if (req.cookies?.auth_token) {
        rawJwt = String(req.cookies.auth_token).trim();
    }
    else if (req.cookies?.token) {
        rawJwt = String(req.cookies.token).trim();
    }
    if (!rawJwt) {
        return { isSameTenantSession: false };
    }
    try {
        const decoded = (0, jwt_1.verifyToken)(rawJwt);
        if (!decoded ||
            decoded.mfaPending ||
            decoded.purpose === "2fa-login" ||
            !decoded.sessionId ||
            typeof decoded.sessionId !== "string") {
            return { isSameTenantSession: false };
        }
        const userId = decoded.userId || decoded.id;
        if (!userId) {
            return { isSameTenantSession: false };
        }
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const session = db.deviceSession?.findUnique
            ? await db.deviceSession
                .findUnique({
                where: { id: decoded.sessionId },
                select: { id: true, userId: true, revoked: true, expiresAt: true },
            })
                .catch(() => null)
            : null;
        if (!session ||
            session.revoked ||
            (session.expiresAt && session.expiresAt < new Date()) ||
            session.userId !== userId) {
            return { isSameTenantSession: false };
        }
        const roles = Array.isArray(decoded.roles) ? decoded.roles.map((r) => String(r).toLowerCase()) : [];
        const isSuper = roles.includes("super_admin");
        const isSameTenant = Boolean(decoded.tenantId && decoded.tenantId === proposalTenantId);
        return { isSameTenantSession: isSameTenant || isSuper };
    }
    catch {
        return { isSameTenantSession: false };
    }
}
async function authorizePublicProposalAccess(req, proposal) {
    const hostTenantId = req.resolvedTenant?.id || null;
    if (hostTenantId && hostTenantId !== proposal.tenantId) {
        return {
            ok: false,
            status: 404,
            code: "PROPOSAL_NOT_FOUND",
            error: "Quotation proposal not found or link has expired.",
        };
    }
    const { isSameTenantSession } = await resolveOptionalProposalSession(req, proposal.tenantId);
    const rawHeaderToken = req.headers["x-proposal-token"];
    const headerToken = Array.isArray(rawHeaderToken) ? rawHeaderToken[0] : rawHeaderToken;
    const queryToken = typeof req.query?.token === "string" ? req.query.token : "";
    const bodyToken = req.body && typeof req.body === "object"
        ? String(req.body.token || req.body.shareToken || "")
        : "";
    const candidateToken = String(queryToken || headerToken || bodyToken || "").trim();
    const hasValidShareToken = Boolean(candidateToken && (0, sales_proposal_service_1.verifyProposalShareToken)(proposal.tenantId, proposal.id, candidateToken));
    // Block unauthenticated access to draft proposals (even if a share token was pre-computed)
    const normalizedStatus = String(proposal.status || "").toLowerCase().trim();
    if (normalizedStatus === "draft" && !isSameTenantSession) {
        return {
            ok: false,
            status: 403,
            code: "PROPOSAL_DRAFT_RESTRICTED",
            error: "Draft proposals are not publicly accessible until shared/sent.",
        };
    }
    // Require either a valid HMAC-SHA256 share token OR an authenticated same-tenant session
    if (!hasValidShareToken && !isSameTenantSession) {
        return {
            ok: false,
            status: 403,
            code: "PROPOSAL_TOKEN_REQUIRED",
            error: "A valid proposal share token (?token= or x-proposal-token) or authenticated workspace session is required.",
        };
    }
    return { ok: true, isSameTenantSession };
}
// GET /api/crm/proposals/public/:id/pdf - Public Customer Portal PDF Download
exports.crmRouter.get(["/proposals/public/:id/pdf", "/quotations/public/:id/pdf"], async (req, res) => {
    try {
        const { id } = req.params;
        const proposal = await prisma_1.prisma.crmProposal.findUnique({
            where: { id },
            include: {
                tenant: {
                    select: { name: true, logoUrl: true, address: true, phone: true, currency: true },
                },
            },
        });
        if (!proposal) {
            return res.status(404).json({ error: "Sales proposal not found" });
        }
        const authz = await authorizePublicProposalAccess(req, proposal);
        if (!authz.ok && "status" in authz) {
            return res.status(authz.status).json({ error: authz.error, code: authz.code });
        }
        const unpacked = (0, sales_proposal_service_1.unpackProposalRecord)(proposal);
        const pdfBuffer = await (0, proposal_pdf_service_1.generateSalesProposalPdf)({
            proposal: unpacked,
            organization: {
                name: proposal.tenant?.name || "Master HRMS",
                address: proposal.tenant?.address || null,
                phone: proposal.tenant?.phone || null,
                logoUrl: proposal.tenant?.logoUrl || null,
            },
            currencyCode: proposal.tenant?.currency || "INR",
        });
        const safeFileName = `Sales-Proposal-${unpacked.proposalNo.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
        res.setHeader("Content-Length", String(pdfBuffer.length));
        res.setHeader("Cache-Control", "no-store");
        return res.send(pdfBuffer);
    }
    catch (err) {
        console.error("Public Proposal PDF GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to generate proposal PDF" });
    }
});
// GET /api/crm/proposals/public/:id or /api/crm/quotations/public/:id - Public Client view of quotation
exports.crmRouter.get(["/proposals/public/:id", "/quotations/public/:id"], async (req, res) => {
    try {
        const { id } = req.params;
        const proposal = await prisma_1.prisma.crmProposal.findUnique({
            where: { id },
            include: {
                tenant: {
                    select: {
                        id: true,
                        name: true,
                        logoUrl: true,
                        timezone: true,
                    },
                },
            },
        });
        if (!proposal) {
            return res.status(404).json({ error: "Quotation proposal not found or link has expired." });
        }
        const authz = await authorizePublicProposalAccess(req, proposal);
        if (!authz.ok && "status" in authz) {
            return res.status(authz.status).json({ error: authz.error, code: authz.code });
        }
        const unpacked = (0, sales_proposal_service_1.unpackProposalRecord)(proposal);
        return res.json({
            success: true,
            proposal: {
                ...unpacked,
                items: unpacked.items.length > 0
                    ? unpacked.items
                    : [
                        {
                            description: proposal.title,
                            name: proposal.title,
                            qty: 1,
                            quantity: 1,
                            rate: Number(proposal.amount),
                            unitPrice: Number(proposal.amount),
                            amount: Number(proposal.amount),
                            lineTotal: Number(proposal.amount),
                        },
                    ],
                terms: proposal.terms || "Quotation valid for 30 days. Standard payment terms: Net 15 days upon milestone completion.",
                organization: {
                    name: proposal.tenant?.name || "Corporate Enterprise",
                    logoUrl: proposal.tenant?.logoUrl || null,
                },
            },
        });
    }
    catch (err) {
        console.error("Public Proposal GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to load quotation proposal." });
    }
});
// POST /api/crm/proposals/public/:id/respond or /api/crm/quotations/public/:id/respond - Client Accept or Decline quotation
exports.crmRouter.post(["/proposals/public/:id/respond", "/quotations/public/:id/respond"], async (req, res) => {
    try {
        const { id } = req.params;
        const { action, signatureName, notes } = req.body || {};
        if (!action || !["accept", "decline"].includes(action)) {
            return res.status(400).json({ error: "Invalid response action. Expected 'accept' or 'decline'." });
        }
        const proposal = await prisma_1.prisma.crmProposal.findUnique({ where: { id } });
        if (!proposal) {
            return res.status(404).json({ error: "Quotation proposal not found." });
        }
        const authz = await authorizePublicProposalAccess(req, proposal);
        if (!authz.ok && "status" in authz) {
            return res.status(authz.status).json({ error: authz.error, code: authz.code });
        }
        if (proposal.status === "accepted" || proposal.status === "converted") {
            return res.status(400).json({ error: `Quotation is already ${proposal.status.toUpperCase()}.` });
        }
        const newStatus = action === "accept" ? "accepted" : "rejected";
        const timestamp = new Date().toLocaleString();
        const signatureNote = action === "accept"
            ? `\n[Digitally Accepted by ${signatureName || proposal.clientName} on ${timestamp}]`
            : `\n[Declined by Client on ${timestamp}: ${notes || "No reason provided"}]`;
        const updated = await prisma_1.prisma.crmProposal.update({
            where: { id },
            data: {
                status: newStatus,
                notes: `${proposal.notes || ""}${signatureNote}`.trim(),
            },
        });
        (0, socket_1.broadcastToTenant)(proposal.tenantId, "proposal:responded", {
            id: updated.id,
            proposalNo: updated.proposalNo,
            clientName: updated.clientName,
            status: updated.status,
            action,
            signatureName,
        });
        return res.json({
            success: true,
            message: action === "accept"
                ? `Quotation #${updated.proposalNo} accepted successfully! Our team has been notified.`
                : `Quotation #${updated.proposalNo} marked as declined.`,
            status: updated.status,
        });
    }
    catch (err) {
        console.error("Public Proposal Respond error:", err);
        return res.status(500).json({ error: err.message || "Failed to submit proposal response." });
    }
});
// ==========================================
// CRM CONTACTS (Enterprise Directory & Passport)
// ==========================================
// GET /api/crm/contacts - List contacts for tenant
exports.crmRouter.get("/contacts", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const statusParam = typeof req.query.status === "string" ? req.query.status : undefined;
        const sortParam = req.query.sort === "asc" ? "asc" : "desc";
        const searchParam = typeof req.query.search === "string" ? req.query.search.trim() : undefined;
        const where = { tenantId };
        if (statusParam && statusParam !== "all") {
            where.status = statusParam;
        }
        if (searchParam) {
            where.OR = [
                { name: { contains: searchParam } },
                { email: { contains: searchParam } },
                { phone: { contains: searchParam } },
                { company: { contains: searchParam } },
                { role: { contains: searchParam } },
                { city: { contains: searchParam } },
            ];
        }
        const contacts = await prisma_1.prisma.crmContact.findMany({
            where,
            orderBy: { createdAt: sortParam },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const formatted = contacts.map((c) => ({
            id: c.id,
            name: c.name,
            email: c.email || "",
            phone: c.phone || "",
            role: c.role || "",
            company: c.company || "",
            city: c.city || "",
            country: c.country || "India",
            location: [c.city, c.country].filter(Boolean).join(", ") || "Global",
            rating: Number(c.rating),
            owner: c.owner || "Admin",
            status: c.status,
            social: c.social || {},
            activities: c.activities || [],
            notes: c.notes || "",
            createdAt: c.createdAt.toISOString(),
            updatedAt: c.updatedAt.toISOString(),
        }));
        return res.json(formatted);
    }
    catch (err) {
        console.error("CRM Contacts GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch CRM contacts" });
    }
});
// GET /api/crm/contacts/:id - Get single contact
exports.crmRouter.get("/contacts/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const c = await prisma_1.prisma.crmContact.findFirst({
            where: { id, tenantId },
        });
        if (!c) {
            return res.status(404).json({ error: "Contact not found." });
        }
        return res.json({
            id: c.id,
            name: c.name,
            email: c.email || "",
            phone: c.phone || "",
            role: c.role || "",
            company: c.company || "",
            city: c.city || "",
            country: c.country || "India",
            location: [c.city, c.country].filter(Boolean).join(", ") || "Global",
            rating: Number(c.rating),
            owner: c.owner || "Admin",
            status: c.status,
            social: c.social || {},
            activities: c.activities || [],
            notes: c.notes || "",
            createdAt: c.createdAt.toISOString(),
            updatedAt: c.updatedAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Contact GET :id error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch CRM contact" });
    }
});
// POST /api/crm/contacts - Create contact
exports.crmRouter.post("/contacts", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body;
        if (!body.name || !body.name.trim()) {
            return res.status(400).json({ error: "Contact name is required." });
        }
        const created = await prisma_1.prisma.crmContact.create({
            data: {
                tenantId,
                name: body.name.trim(),
                email: body.email?.trim() || null,
                phone: body.phone?.trim() || null,
                role: body.role?.trim() || null,
                company: body.company?.trim() || null,
                city: body.city?.trim() || null,
                country: body.country?.trim() || "India",
                rating: body.rating !== undefined ? Number(body.rating) : 4.5,
                owner: body.owner || req.user?.fullName || "Admin",
                status: body.status === "inactive" ? "inactive" : "active",
                social: body.social || {},
                activities: body.activities || [],
                notes: body.notes || null,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.contact.created",
            entityType: "CrmContact",
            entityId: created.id,
            newState: { name: created.name, email: created.email, company: created.company },
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:contact:created", { id: created.id, name: created.name });
        return res.status(201).json({
            id: created.id,
            name: created.name,
            email: created.email || "",
            phone: created.phone || "",
            role: created.role || "",
            company: created.company || "",
            city: created.city || "",
            country: created.country || "India",
            location: [created.city, created.country].filter(Boolean).join(", ") || "Global",
            rating: Number(created.rating),
            owner: created.owner || "Admin",
            status: created.status,
            social: created.social || {},
            activities: created.activities || [],
            notes: created.notes || "",
            createdAt: created.createdAt.toISOString(),
            updatedAt: created.updatedAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Contact POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create CRM contact" });
    }
});
// PUT /api/crm/contacts/:id - Update contact
exports.crmRouter.put("/contacts/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const body = req.body;
        const existing = await prisma_1.prisma.crmContact.findFirst({
            where: { id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Contact not found." });
        }
        const dataToUpdate = {};
        if (body.name !== undefined)
            dataToUpdate.name = body.name.trim();
        if (body.email !== undefined)
            dataToUpdate.email = body.email ? body.email.trim() : null;
        if (body.phone !== undefined)
            dataToUpdate.phone = body.phone ? body.phone.trim() : null;
        if (body.role !== undefined)
            dataToUpdate.role = body.role ? body.role.trim() : null;
        if (body.company !== undefined)
            dataToUpdate.company = body.company ? body.company.trim() : null;
        if (body.city !== undefined)
            dataToUpdate.city = body.city ? body.city.trim() : null;
        if (body.country !== undefined)
            dataToUpdate.country = body.country ? body.country.trim() : "India";
        if (body.rating !== undefined)
            dataToUpdate.rating = Number(body.rating);
        if (body.owner !== undefined)
            dataToUpdate.owner = body.owner;
        if (body.status !== undefined)
            dataToUpdate.status = body.status;
        if (body.social !== undefined)
            dataToUpdate.social = body.social;
        if (body.activities !== undefined)
            dataToUpdate.activities = body.activities;
        if (body.notes !== undefined)
            dataToUpdate.notes = body.notes;
        const updated = await prisma_1.prisma.crmContact.update({
            where: { id: existing.id },
            data: dataToUpdate,
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.contact.updated",
            entityType: "CrmContact",
            entityId: id,
            oldState: { name: existing.name, email: existing.email },
            newState: dataToUpdate,
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:contact:updated", { id: updated.id, name: updated.name });
        return res.json({
            id: updated.id,
            name: updated.name,
            email: updated.email || "",
            phone: updated.phone || "",
            role: updated.role || "",
            company: updated.company || "",
            city: updated.city || "",
            country: updated.country || "India",
            location: [updated.city, updated.country].filter(Boolean).join(", ") || "Global",
            rating: Number(updated.rating),
            owner: updated.owner || "Admin",
            status: updated.status,
            social: updated.social || {},
            activities: updated.activities || [],
            notes: updated.notes || "",
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Contact PUT error:", err);
        return res.status(500).json({ error: err.message || "Failed to update CRM contact" });
    }
});
// DELETE /api/crm/contacts/:id - Delete contact
exports.crmRouter.delete("/contacts/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const existing = await prisma_1.prisma.crmContact.findFirst({
            where: { id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Contact not found." });
        }
        await prisma_1.prisma.crmContact.delete({
            where: { id: existing.id },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.contact.deleted",
            entityType: "CrmContact",
            entityId: id,
            oldState: { name: existing.name, email: existing.email },
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:contact:deleted", { id });
        return res.json({ success: true, message: "Contact deleted successfully." });
    }
    catch (err) {
        console.error("CRM Contact DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete CRM contact" });
    }
});
// ==========================================
// CRM COMPANIES (Relational MySQL backed)
// ==========================================
// GET /api/crm/companies - List companies for tenant
exports.crmRouter.get("/companies", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const searchParam = req.query.search?.trim() || "";
        const where = { tenantId };
        if (searchParam) {
            where.OR = [
                { name: { contains: searchParam } },
                { industry: { contains: searchParam } },
                { location: { contains: searchParam } },
            ];
        }
        const companies = await prisma_1.prisma.crmCompany.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const formatted = companies.map((c) => ({
            id: c.id,
            name: c.name,
            industry: c.industry || "",
            employeesCount: c.employeesCount || "1-50",
            annualRevenue: Number(c.annualRevenue),
            website: c.website || "",
            location: c.location || "",
            dealsCount: c.dealsCount,
            notes: c.notes || "",
            createdAt: c.createdAt.toISOString(),
            updatedAt: c.updatedAt.toISOString(),
        }));
        return res.json(formatted);
    }
    catch (err) {
        console.error("CRM Companies GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch CRM companies" });
    }
});
// GET /api/crm/companies/:id - Get single company
exports.crmRouter.get("/companies/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const c = await prisma_1.prisma.crmCompany.findFirst({
            where: { id, tenantId },
        });
        if (!c) {
            return res.status(404).json({ error: "Company not found." });
        }
        return res.json({
            id: c.id,
            name: c.name,
            industry: c.industry || "",
            employeesCount: c.employeesCount || "1-50",
            annualRevenue: Number(c.annualRevenue),
            website: c.website || "",
            location: c.location || "",
            dealsCount: c.dealsCount,
            notes: c.notes || "",
            createdAt: c.createdAt.toISOString(),
            updatedAt: c.updatedAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Company GET :id error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch CRM company" });
    }
});
// POST /api/crm/companies - Create company
exports.crmRouter.post("/companies", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body;
        if (!body.name || !body.name.trim()) {
            return res.status(400).json({ error: "Company name is required." });
        }
        const created = await prisma_1.prisma.crmCompany.create({
            data: {
                tenantId,
                name: body.name.trim(),
                industry: body.industry?.trim() || null,
                employeesCount: body.employeesCount || null,
                annualRevenue: body.annualRevenue !== undefined ? Number(body.annualRevenue) : 0,
                website: body.website?.trim() || null,
                location: body.location?.trim() || null,
                dealsCount: 0,
                notes: body.notes || null,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.company.created",
            entityType: "CrmCompany",
            entityId: created.id,
            newState: { name: created.name, industry: created.industry },
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:company:created", { id: created.id, name: created.name });
        return res.status(201).json({
            id: created.id,
            name: created.name,
            industry: created.industry || "",
            employeesCount: created.employeesCount || "1-50",
            annualRevenue: Number(created.annualRevenue),
            website: created.website || "",
            location: created.location || "",
            dealsCount: created.dealsCount,
            notes: created.notes || "",
            createdAt: created.createdAt.toISOString(),
            updatedAt: created.updatedAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Company POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to create CRM company" });
    }
});
// PUT /api/crm/companies/:id - Update company
exports.crmRouter.put("/companies/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const body = req.body;
        const existing = await prisma_1.prisma.crmCompany.findFirst({ where: { id, tenantId } });
        if (!existing) {
            return res.status(404).json({ error: "Company not found." });
        }
        const dataToUpdate = {};
        if (body.name !== undefined)
            dataToUpdate.name = body.name.trim();
        if (body.industry !== undefined)
            dataToUpdate.industry = body.industry?.trim() || null;
        if (body.employeesCount !== undefined)
            dataToUpdate.employeesCount = body.employeesCount;
        if (body.annualRevenue !== undefined)
            dataToUpdate.annualRevenue = Number(body.annualRevenue);
        if (body.website !== undefined)
            dataToUpdate.website = body.website?.trim() || null;
        if (body.location !== undefined)
            dataToUpdate.location = body.location?.trim() || null;
        if (body.dealsCount !== undefined)
            dataToUpdate.dealsCount = Number(body.dealsCount);
        if (body.notes !== undefined)
            dataToUpdate.notes = body.notes;
        const updated = await prisma_1.prisma.crmCompany.update({ where: { id: existing.id }, data: dataToUpdate });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.company.updated",
            entityType: "CrmCompany",
            entityId: id,
            oldState: { name: existing.name },
            newState: dataToUpdate,
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:company:updated", { id: updated.id, name: updated.name });
        return res.json({
            id: updated.id,
            name: updated.name,
            industry: updated.industry || "",
            employeesCount: updated.employeesCount || "1-50",
            annualRevenue: Number(updated.annualRevenue),
            website: updated.website || "",
            location: updated.location || "",
            dealsCount: updated.dealsCount,
            notes: updated.notes || "",
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
        });
    }
    catch (err) {
        console.error("CRM Company PUT error:", err);
        return res.status(500).json({ error: err.message || "Failed to update CRM company" });
    }
});
// DELETE /api/crm/companies/:id - Delete company
exports.crmRouter.delete("/companies/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const existing = await prisma_1.prisma.crmCompany.findFirst({ where: { id, tenantId } });
        if (!existing) {
            return res.status(404).json({ error: "Company not found." });
        }
        await prisma_1.prisma.crmCompany.delete({ where: { id: existing.id } });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "crm.company.deleted",
            entityType: "CrmCompany",
            entityId: id,
            oldState: { name: existing.name },
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "crm:company:deleted", { id });
        return res.json({ success: true, message: "Company deleted successfully." });
    }
    catch (err) {
        console.error("CRM Company DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete CRM company" });
    }
});
// ==========================================
// CALL HISTORY (Relational MySQL backed)
// ==========================================
// GET /api/crm/calls - List external CRM call history records (strictly isolated from private internal employee WebRTC calls)
exports.crmRouter.get("/calls", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { search, callType, sort = "desc" } = req.query;
        const where = {
            tenantId,
            callSessionId: null,
            callerId: null,
            receiverId: null,
            groupId: null,
            callerPhone: { notIn: ["Internal Call", "Group Meeting"] },
        };
        if (callType && callType !== "all") {
            where.callType = String(callType);
        }
        if (search) {
            const q = String(search).trim();
            where.OR = [
                { callerName: { contains: q, mode: "insensitive" } },
                { callerEmail: { contains: q, mode: "insensitive" } },
                { callerPhone: { contains: q, mode: "insensitive" } },
            ];
        }
        const calls = await prisma_1.prisma.callHistoryRecord.findMany({
            where,
            orderBy: { callTime: sort === "asc" ? "asc" : "desc" },
            take: 200,
        });
        return res.json(calls);
    }
    catch (err) {
        console.error("CRM Calls GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch call history" });
    }
});
// POST /api/crm/calls - Log an external CRM phone call
exports.crmRouter.post("/calls", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { callerName, callerEmail, callerPhone, callerAvatarUrl, callType = "outgoing", durationSeconds = 0, notes, } = req.body;
        if (!callerName || !callerPhone) {
            return res.status(400).json({ error: "Caller name and phone number are required." });
        }
        const cleanPhone = String(callerPhone).trim();
        if (cleanPhone === "Internal Call" || cleanPhone === "Group Meeting") {
            return res.status(400).json({ error: "Invalid external phone number." });
        }
        const record = await prisma_1.prisma.callHistoryRecord.create({
            data: {
                tenantId,
                callerName: String(callerName).trim(),
                callerEmail: callerEmail ? String(callerEmail).trim() : null,
                callerPhone: cleanPhone,
                callerAvatarUrl: callerAvatarUrl || null,
                callType,
                durationSeconds: Number(durationSeconds) || 0,
                callTime: new Date(),
                status: callType === "missed" ? "missed" : "completed",
                notes: notes || null,
            },
        });
        return res.status(201).json(record);
    }
    catch (err) {
        console.error("CRM Calls POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to log call" });
    }
});
// DELETE /api/crm/calls/:id - Soft-hide or delete ONLY external CRM call logs (never internal chat/WebRTC call history)
exports.crmRouter.delete("/calls/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const isAdminOrHr = req.user?.roles?.some((r) => ["super_admin", "tenant_admin", "hr_admin", "manager"].includes(r));
        if (!isAdminOrHr) {
            return res.status(403).json({ error: "Only managers or administrators can delete CRM call logs." });
        }
        const { id } = req.params;
        const existing = await prisma_1.prisma.callHistoryRecord.findFirst({
            where: {
                id,
                tenantId,
                callSessionId: null,
                callerId: null,
                receiverId: null,
                groupId: null,
            },
        });
        if (!existing) {
            return res.status(404).json({ error: "External CRM call record not found or protected." });
        }
        const currentUserId = req.user?.userId || "system";
        const hidden = Array.from(new Set([...(existing.hiddenByUserIds || []), currentUserId]));
        await prisma_1.prisma.callHistoryRecord.update({
            where: { id },
            data: { hiddenByUserIds: hidden },
        });
        return res.json({ success: true, message: "CRM call record archived." });
    }
    catch (err) {
        console.error("CRM Calls DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to archive call record" });
    }
});
// POST /api/crm/calls/bulk-delete - Soft-hide external CRM call logs only
exports.crmRouter.post("/calls/bulk-delete", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const isAdminOrHr = req.user?.roles?.some((r) => ["super_admin", "tenant_admin", "hr_admin", "manager"].includes(r));
        if (!isAdminOrHr) {
            return res.status(403).json({ error: "Only managers or administrators can delete CRM call logs." });
        }
        const { ids } = req.body;
        if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ error: "Array of IDs required." });
        }
        const currentUserId = req.user?.userId || "system";
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /calls/bulk-delete (callHistoryRecord) requires complete scoped set for transactional/business integrity
        const externalRecords = await prisma_1.prisma.callHistoryRecord.findMany({
            where: {
                id: { in: ids },
                tenantId,
                callSessionId: null,
                callerId: null,
                receiverId: null,
                groupId: null,
            },
            select: { id: true, hiddenByUserIds: true },
        });
        for (const rec of externalRecords) {
            const hidden = Array.from(new Set([...(rec.hiddenByUserIds || []), currentUserId]));
            await prisma_1.prisma.callHistoryRecord.update({
                where: { id: rec.id },
                data: { hiddenByUserIds: hidden },
            });
        }
        return res.json({ success: true, count: externalRecords.length });
    }
    catch (err) {
        console.error("CRM Calls Bulk DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to archive call records" });
    }
});
// =========================================================================
// PIPELINES CRUD (/api/crm/pipelines)
// =========================================================================
const DEFAULT_CRM_PIPELINES = [
    { id: "pip-1", name: "Enterprise B2B Direct", source: "Direct", status: "active", stages: ["New Lead", "Contacted", "Qualified", "Proposal Sent", "Contract Won", "Closed Lost"], createdAt: "2026-01-15T00:00:00.000Z" },
    { id: "pip-2", name: "Inbound Marketing & Web", source: "Website", status: "active", stages: ["New Lead", "Contacted", "Qualified", "Proposal Sent", "Contract Won", "Closed Lost"], createdAt: "2026-02-01T00:00:00.000Z" },
    { id: "pip-3", name: "Partner Referrals & Channel", source: "Referral", status: "active", stages: ["New Lead", "Contacted", "Qualified", "Proposal Sent", "Contract Won", "Closed Lost"], createdAt: "2026-02-14T00:00:00.000Z" },
    { id: "pip-4", name: "Cold Outbound & Campaigns", source: "Outbound", status: "active", stages: ["New Lead", "Contacted", "Qualified", "Proposal Sent", "Contract Won", "Closed Lost"], createdAt: "2026-03-01T00:00:00.000Z" },
];
async function getTenantPipelines(tenantId) {
    const row = await prisma_1.prisma.setting.findFirst({
        where: { scope: "TENANT", scopeId: tenantId, key: "crm.pipelines" },
    });
    if (row?.valueJson && Array.isArray(row.valueJson)) {
        return row.valueJson;
    }
    await prisma_1.prisma.setting.upsert({
        where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key: "crm.pipelines" } },
        create: {
            scope: "TENANT",
            scopeId: tenantId,
            group: "crm",
            key: "crm.pipelines",
            valueJson: DEFAULT_CRM_PIPELINES,
            valueType: "json",
        },
        update: {},
    });
    return DEFAULT_CRM_PIPELINES;
}
// GET /api/crm/pipelines
exports.crmRouter.get("/pipelines", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pipelines = await getTenantPipelines(tenantId);
        const deals = await prisma_1.prisma.crmDeal.findMany({
            where: { tenantId },
            select: { id: true, pipelineId: true, value: true, stage: true },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const enriched = pipelines.map((p) => {
            const matchingDeals = deals.filter((d) => d.pipelineId === p.id || (!d.pipelineId && p.id === "pip-1"));
            const totalVal = matchingDeals.reduce((sum, d) => sum + Number(d.value || 0), 0);
            return {
                ...p,
                totalValue: totalVal,
                dealCount: matchingDeals.length,
            };
        });
        return res.json({ success: true, data: enriched });
    }
    catch (err) {
        console.error("GET /api/crm/pipelines error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch pipelines" });
    }
});
// POST /api/crm/pipelines
exports.crmRouter.post("/pipelines", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, source, stages, status } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ error: "Pipeline name is required." });
        }
        const current = await getTenantPipelines(tenantId);
        const newPipeline = {
            id: "pip-" + Date.now(),
            name: name.trim(),
            source: source || "Direct Sales",
            stages: Array.isArray(stages) && stages.length > 0 ? stages : ["New Lead", "Contacted", "Qualified", "Proposal Sent", "Contract Won", "Closed Lost"],
            status: status || "active",
            createdAt: new Date().toISOString(),
        };
        const updated = [newPipeline, ...current];
        await prisma_1.prisma.setting.upsert({
            where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key: "crm.pipelines" } },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "crm",
                key: "crm.pipelines",
                valueJson: updated,
                valueType: "json",
            },
            update: { valueJson: updated },
        });
        return res.status(201).json({ success: true, pipeline: newPipeline });
    }
    catch (err) {
        console.error("POST /api/crm/pipelines error:", err);
        return res.status(500).json({ error: err.message || "Failed to create pipeline" });
    }
});
// PUT /api/crm/pipelines/:id
exports.crmRouter.put("/pipelines/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { name, source, stages, status } = req.body;
        const current = await getTenantPipelines(tenantId);
        const existingIndex = current.findIndex((p) => p.id === id);
        if (existingIndex === -1) {
            return res.status(404).json({ error: "Pipeline not found" });
        }
        const target = current[existingIndex];
        const updatedPipeline = {
            ...target,
            name: name !== undefined ? name.trim() : target.name,
            source: source !== undefined ? source : target.source,
            stages: stages !== undefined ? stages : target.stages,
            status: status !== undefined ? status : target.status,
            updatedAt: new Date().toISOString(),
        };
        current[existingIndex] = updatedPipeline;
        await prisma_1.prisma.setting.upsert({
            where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key: "crm.pipelines" } },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "crm",
                key: "crm.pipelines",
                valueJson: current,
                valueType: "json",
            },
            update: { valueJson: current },
        });
        return res.json({ success: true, pipeline: updatedPipeline });
    }
    catch (err) {
        console.error("PUT /api/crm/pipelines/:id error:", err);
        return res.status(500).json({ error: err.message || "Failed to update pipeline" });
    }
});
// DELETE /api/crm/pipelines/:id
exports.crmRouter.delete("/pipelines/:id", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const current = await getTenantPipelines(tenantId);
        const updated = current.filter((p) => p.id !== id);
        await prisma_1.prisma.setting.upsert({
            where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key: "crm.pipelines" } },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "crm",
                key: "crm.pipelines",
                valueJson: updated,
                valueType: "json",
            },
            update: { valueJson: updated },
        });
        return res.json({ success: true, message: "Pipeline deleted successfully" });
    }
    catch (err) {
        console.error("DELETE /api/crm/pipelines/:id error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete pipeline" });
    }
});
// GET /api/crm/check-duplicate?email=... - Tenant-scoped duplicate email pre-check for Leads, Contacts, and Customers
exports.crmRouter.get("/check-duplicate", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const rawEmail = String(req.query.email || "").trim().toLowerCase();
        if (!rawEmail || !rawEmail.includes("@")) {
            return res.json({ hasDuplicates: false, leads: [], contacts: [], customers: [] });
        }
        const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
        const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase());
        const isAdmin = perms.includes("*") ||
            roles.some((r) => ["super_admin", "tenant_admin", "workspace_admin", "admin", "owner", "hr_admin"].includes(r));
        const canViewLeads = isAdmin || perms.some((p) => p === "crm.leads.view" || p === "crm.leads.create" || p === "crm.deals.create");
        const canViewContacts = isAdmin || perms.some((p) => p === "crm.contacts.view" || p === "crm.contacts.create");
        const canViewCustomers = isAdmin || perms.some((p) => p === "crm.customers.view" || p === "crm.deals.view" || p === "crm.deals.create");
        if (!canViewLeads && !canViewContacts && !canViewCustomers) {
            return res.status(403).json({ error: "CRM view permission required" });
        }
        const [leads, contacts, customers] = await Promise.all([
            canViewLeads
                ? prisma_1.prisma.crmLead.findMany({
                    where: { tenantId, email: { equals: rawEmail, mode: "insensitive" } },
                    select: { id: true, title: true, contactName: true, email: true, company: true, stage: true, assignedTo: true },
                    take: 10,
                })
                : Promise.resolve([]),
            canViewContacts
                ? prisma_1.prisma.crmContact.findMany({
                    where: { tenantId, email: { equals: rawEmail, mode: "insensitive" } },
                    select: { id: true, name: true, email: true, company: true, status: true, owner: true },
                    take: 10,
                })
                : Promise.resolve([]),
            canViewCustomers
                ? prisma_1.prisma.customer.findMany({
                    where: { tenantId, email: { equals: rawEmail, mode: "insensitive" } },
                    select: { id: true, name: true, email: true },
                    take: 10,
                })
                : Promise.resolve([]),
        ]);
        return res.json({
            hasDuplicates: leads.length > 0 || contacts.length > 0 || customers.length > 0,
            leads,
            contacts,
            customers,
        });
    }
    catch (err) {
        console.error("GET /api/crm/check-duplicate error:", err);
        return res.status(500).json({ error: err.message || "Failed to check CRM duplicates" });
    }
});
// ==========================================
// CRM CUSTOMER / LEAD / DEAL VIDEO MEETINGS
// ==========================================
exports.crmRouter.get("/meetings", async (req, res) => {
    try {
        const actor = conferencing_rbac_service_1.ConferencingRbacService.extractActor(req);
        const crmEntityId = req.query.entityId ? String(req.query.entityId) : undefined;
        const meetings = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.listMeetings(actor, {
            sourceModule: "crm",
            crmEntityId,
        });
        return res.json({ success: true, data: meetings });
    }
    catch (err) {
        if (err instanceof types_1.VideoConferenceError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code, providerId: err.providerId });
        }
        return res.status(500).json({ error: err.message || "Failed to list CRM meetings." });
    }
});
exports.crmRouter.post("/meetings", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const entityType = (String(req.body?.entityType || "lead").toLowerCase());
        const entityId = String(req.body?.entityId || "").trim();
        if (!entityId) {
            return res.status(400).json({ error: "entityId is required for a CRM meeting." });
        }
        let entityEmail = null;
        let entityName = null;
        if (entityType === "lead") {
            const row = await prisma_1.prisma.crmLead.findFirst({ where: { id: entityId, tenantId } });
            if (!row)
                return res.status(404).json({ error: "CRM Lead not found." });
            entityEmail = row.email || null;
            entityName = row.contactName || row.title || null;
        }
        else if (entityType === "deal") {
            const row = await prisma_1.prisma.crmDeal.findFirst({ where: { id: entityId, tenantId } });
            if (!row)
                return res.status(404).json({ error: "CRM Deal not found." });
            entityName = row.name || row.customer || null;
        }
        else if (entityType === "contact") {
            const row = await prisma_1.prisma.crmContact.findFirst({ where: { id: entityId, tenantId } });
            if (!row)
                return res.status(404).json({ error: "CRM Contact not found." });
            entityEmail = row.email || null;
            entityName = row.name || null;
        }
        else if (entityType === "customer") {
            const row = await prisma_1.prisma.customer.findFirst({ where: { id: entityId, tenantId } });
            if (!row)
                return res.status(404).json({ error: "Customer not found." });
            entityEmail = row.email || null;
            entityName = row.name || null;
        }
        const actor = conferencing_rbac_service_1.ConferencingRbacService.extractActor(req);
        const externalAttendees = Array.isArray(req.body?.externalAttendees)
            ? [...req.body.externalAttendees]
            : [];
        if (entityEmail && !externalAttendees.some((e) => String(e?.email || "").toLowerCase() === entityEmail.toLowerCase())) {
            externalAttendees.push({ email: entityEmail, name: entityName || "Client", role: "client" });
        }
        // Security invariant: never forward internal CRM deal amount/internalNotes into guest-visible description
        const publicAgenda = String(req.body?.publicAgenda || req.body?.title || `Meeting with ${entityName || "Customer"}`).trim();
        const created = await conferencing_orchestrator_service_1.VideoConferenceOrchestrator.scheduleMeeting(actor, {
            title: String(req.body?.title || `CRM Call — ${entityName || entityType}`),
            description: publicAgenda,
            mode: req.body?.mode || (req.body?.providerId ? "online" : "in_person"),
            providerId: req.body?.providerId,
            startIso: req.body?.startIso,
            durationMinutes: Number(req.body?.durationMinutes) || 30,
            timezone: req.body?.timezone || "UTC",
            sourceModule: "crm",
            sourceRecordId: entityId,
            sourceSubType: req.body?.callType || "customer_demo",
            crmEntityType: entityType,
            crmEntityId: entityId,
            hostEmail: req.body?.hostEmail,
            internalEmployeeIds: req.body?.internalEmployeeIds || [],
            externalAttendees,
            options: req.body?.options,
            idempotencyKey: req.body?.idempotencyKey,
            additionalModulePermissions: ["crm.manage", "crm.edit", "crm.leads.manage"],
        });
        return res.status(201).json({ success: true, data: created });
    }
    catch (err) {
        if (err instanceof types_1.VideoConferenceError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code, providerId: err.providerId });
        }
        return res.status(500).json({ error: err.message || "Failed to schedule CRM meeting." });
    }
});
