"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrOrgEntitiesRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const tenant_context_1 = require("../context/tenant-context");
const pagination_1 = require("../lib/pagination");
/**
 * FIX-025 (GAP-022): Tenant-scoped CRUD for Legal Entities (Establishment),
 * Workforce Positions & Headcount (WorkforcePosition), and Cost Centers (CostCenter).
 */
exports.hrOrgEntitiesRouter = (0, express_1.Router)();
exports.hrOrgEntitiesRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: ["hrm.organization.manage", "hrm.employees.manage", "settings.manage"],
    deniedMessage: "Forbidden: HR or Workspace Admin privileges required to manage organization structure.",
}));
// --- Legal Entities / Establishments ---
exports.hrOrgEntitiesRouter.get("/establishments", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const items = await db.establishment.findMany({
            where: { tenantId },
            include: { _count: { select: { employees: true, contractorAgencies: true } } },
            orderBy: { name: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ data: items });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load legal entities." });
    }
});
exports.hrOrgEntitiesRouter.post("/establishments", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const name = String(req.body?.name || "").trim();
        const stateCode = String(req.body?.stateCode || "TN").trim().toUpperCase().slice(0, 10);
        if (!name)
            return res.status(400).json({ error: "Establishment name is required." });
        const created = await db.establishment.create({
            data: {
                tenantId,
                name,
                code: req.body?.code ? String(req.body.code).trim().toUpperCase() : null,
                stateCode,
                address: req.body?.address ? String(req.body.address).trim() : null,
                epfCode: req.body?.epfCode ? String(req.body.epfCode).trim() : null,
                esicCode: req.body?.esicCode ? String(req.body.esicCode).trim() : null,
                ptRegistrationNo: req.body?.ptRegistrationNo ? String(req.body.ptRegistrationNo).trim() : null,
                lwfRegistrationNo: req.body?.lwfRegistrationNo ? String(req.body.lwfRegistrationNo).trim() : null,
                clraLicenceNo: req.body?.clraLicenceNo ? String(req.body.clraLicenceNo).trim() : null,
                status: req.body?.status === "inactive" ? "inactive" : "active",
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create legal entity." });
    }
});
exports.hrOrgEntitiesRouter.put("/establishments/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.establishment.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
        if (!existing)
            return res.status(404).json({ error: "Legal entity not found." });
        const updated = await db.establishment.update({
            where: { id: existing.id },
            data: {
                ...(req.body?.name !== undefined ? { name: String(req.body.name).trim() } : {}),
                ...(req.body?.code !== undefined ? { code: req.body.code ? String(req.body.code).trim().toUpperCase() : null } : {}),
                ...(req.body?.stateCode !== undefined ? { stateCode: String(req.body.stateCode).trim().toUpperCase().slice(0, 10) } : {}),
                ...(req.body?.address !== undefined ? { address: req.body.address ? String(req.body.address).trim() : null } : {}),
                ...(req.body?.epfCode !== undefined ? { epfCode: req.body.epfCode ? String(req.body.epfCode).trim() : null } : {}),
                ...(req.body?.esicCode !== undefined ? { esicCode: req.body.esicCode ? String(req.body.esicCode).trim() : null } : {}),
                ...(req.body?.ptRegistrationNo !== undefined ? { ptRegistrationNo: req.body.ptRegistrationNo ? String(req.body.ptRegistrationNo).trim() : null } : {}),
                ...(req.body?.clraLicenceNo !== undefined ? { clraLicenceNo: req.body.clraLicenceNo ? String(req.body.clraLicenceNo).trim() : null } : {}),
                ...(req.body?.status !== undefined ? { status: req.body.status === "inactive" ? "inactive" : "active" } : {}),
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update legal entity." });
    }
});
exports.hrOrgEntitiesRouter.delete("/establishments/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.establishment.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
        if (!existing)
            return res.status(404).json({ error: "Legal entity not found." });
        await db.establishment.delete({ where: { id: existing.id } });
        return res.json({ deleted: true, id: existing.id });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete legal entity." });
    }
});
// --- Workforce Positions & Headcount ---
exports.hrOrgEntitiesRouter.get("/positions", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const items = await db.workforcePosition.findMany({
            where: { tenantId },
            include: {
                department: { select: { id: true, name: true } },
                branch: { select: { id: true, name: true } },
                designation: { select: { id: true, name: true } },
            },
            orderBy: { positionCode: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ data: items });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load workforce positions." });
    }
});
exports.hrOrgEntitiesRouter.post("/positions", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const title = String(req.body?.title || "").trim();
        const positionCode = String(req.body?.positionCode || `POS-${Date.now().toString().slice(-5)}`).trim().toUpperCase();
        const sanctionedHeadcount = Math.max(1, Math.round(Number(req.body?.sanctionedHeadcount ?? 1)));
        const budgetedAnnualCtcPerSeat = Math.max(0, Number(req.body?.budgetedAnnualCtcPerSeat ?? 0));
        if (!title)
            return res.status(400).json({ error: "Position title is required." });
        const created = await db.workforcePosition.create({
            data: {
                tenantId,
                positionCode,
                title,
                departmentId: req.body?.departmentId || null,
                branchId: req.body?.branchId || null,
                designationId: req.body?.designationId || null,
                fiscalYear: String(req.body?.fiscalYear || "2026-27").trim(),
                sanctionedHeadcount,
                filledHeadcount: Math.max(0, Math.round(Number(req.body?.filledHeadcount ?? 0))),
                budgetedAnnualCtcPerSeat,
                totalBudgetAmount: Math.round(sanctionedHeadcount * budgetedAnnualCtcPerSeat * 100) / 100,
                status: req.body?.status === "frozen" ? "frozen" : "active",
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create workforce position." });
    }
});
exports.hrOrgEntitiesRouter.put("/positions/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.workforcePosition.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Workforce position not found." });
        const sanctioned = req.body?.sanctionedHeadcount !== undefined
            ? Math.max(1, Math.round(Number(req.body.sanctionedHeadcount)))
            : existing.sanctionedHeadcount;
        const ctcPerSeat = req.body?.budgetedAnnualCtcPerSeat !== undefined
            ? Math.max(0, Number(req.body.budgetedAnnualCtcPerSeat))
            : Number(existing.budgetedAnnualCtcPerSeat);
        const updated = await db.workforcePosition.update({
            where: { id: existing.id },
            data: {
                ...(req.body?.title !== undefined ? { title: String(req.body.title).trim() } : {}),
                ...(req.body?.fiscalYear !== undefined ? { fiscalYear: String(req.body.fiscalYear).trim() } : {}),
                sanctionedHeadcount: sanctioned,
                ...(req.body?.filledHeadcount !== undefined ? { filledHeadcount: Math.max(0, Math.round(Number(req.body.filledHeadcount))) } : {}),
                budgetedAnnualCtcPerSeat: ctcPerSeat,
                totalBudgetAmount: Math.round(sanctioned * ctcPerSeat * 100) / 100,
                ...(req.body?.status !== undefined ? { status: String(req.body.status).trim() } : {}),
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update workforce position." });
    }
});
exports.hrOrgEntitiesRouter.delete("/positions/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.workforcePosition.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
        if (!existing)
            return res.status(404).json({ error: "Workforce position not found." });
        await db.workforcePosition.delete({ where: { id: existing.id } });
        return res.json({ deleted: true, id: existing.id });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete workforce position." });
    }
});
// --- Cost Centers ---
exports.hrOrgEntitiesRouter.get("/cost-centers", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const items = await db.costCenter.findMany({
            where: { tenantId },
            include: { _count: { select: { allocations: true } } },
            orderBy: { code: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ data: items });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load cost centers." });
    }
});
exports.hrOrgEntitiesRouter.post("/cost-centers", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const name = String(req.body?.name || "").trim();
        const code = String(req.body?.code || `CC-${Date.now().toString().slice(-4)}`).trim().toUpperCase();
        if (!name)
            return res.status(400).json({ error: "Cost center name is required." });
        const created = await db.costCenter.create({
            data: {
                tenantId,
                code,
                name,
                departmentId: req.body?.departmentId || null,
                glPrefix: req.body?.glPrefix ? String(req.body.glPrefix).trim() : null,
                budgetMonthly: Math.max(0, Number(req.body?.budgetMonthly ?? 0)),
                isActive: req.body?.isActive !== false,
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create cost center." });
    }
});
exports.hrOrgEntitiesRouter.put("/cost-centers/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.costCenter.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
        if (!existing)
            return res.status(404).json({ error: "Cost center not found." });
        const updated = await db.costCenter.update({
            where: { id: existing.id },
            data: {
                ...(req.body?.name !== undefined ? { name: String(req.body.name).trim() } : {}),
                ...(req.body?.glPrefix !== undefined ? { glPrefix: req.body.glPrefix ? String(req.body.glPrefix).trim() : null } : {}),
                ...(req.body?.budgetMonthly !== undefined ? { budgetMonthly: Math.max(0, Number(req.body.budgetMonthly)) } : {}),
                ...(req.body?.isActive !== undefined ? { isActive: Boolean(req.body.isActive) } : {}),
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update cost center." });
    }
});
exports.hrOrgEntitiesRouter.delete("/cost-centers/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.costCenter.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
        if (!existing)
            return res.status(404).json({ error: "Cost center not found." });
        await db.costCenter.delete({ where: { id: existing.id } });
        return res.json({ deleted: true, id: existing.id });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete cost center." });
    }
});
