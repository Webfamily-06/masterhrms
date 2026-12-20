"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fbpRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const fbp_service_1 = require("../services/fbp.service");
const financial_year_1 = require("../utils/financial-year");
exports.fbpRouter = (0, express_1.Router)();
exports.fbpRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
const fbpService = new fbp_service_1.FbpService(prisma_1.prisma);
async function resolveAuthorizedFbpEmployeeId(req, res, requestedEmployeeId) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
        res.status(400).json({ error: "Tenant context is required." });
        return null;
    }
    const actorEmp = await (0, domain_rbac_middleware_1.resolveActorEmployee)(tenantId, req.user?.userId);
    const actorEmployeeId = actorEmp?.id || req.user?.employeeId || null;
    const isHrPayroll = (0, domain_rbac_middleware_1.isPayrollOrFinanceActor)(req, ["hrm.payroll", "hrm.fbp"]);
    const requested = requestedEmployeeId ? String(requestedEmployeeId).trim() : "";
    if (requested && actorEmployeeId && requested !== actorEmployeeId && !isHrPayroll) {
        res.status(403).json({
            error: "Forbidden: You can only view or modify your own FBP declarations.",
            code: "FBP_IDOR_FORBIDDEN",
        });
        return null;
    }
    if (requested && !actorEmployeeId && !isHrPayroll) {
        res.status(403).json({
            error: "Forbidden: You can only view or modify your own FBP declarations.",
            code: "FBP_IDOR_FORBIDDEN",
        });
        return null;
    }
    const effectiveId = isHrPayroll ? requested || actorEmployeeId : actorEmployeeId;
    if (!effectiveId) {
        res.status(400).json({ error: "Employee ID is required." });
        return null;
    }
    return effectiveId;
}
// GET /api/fbp/window-status (Check corporate FBP windows and mid-year joiner grace period - PO-DEC-04)
exports.fbpRouter.get("/window-status", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const requested = req.query.employeeId ? String(req.query.employeeId) : undefined;
        const isHrPayroll = (0, domain_rbac_middleware_1.isPayrollOrFinanceActor)(req, ["hrm.payroll", "hrm.fbp"]);
        const actorEmp = await (0, domain_rbac_middleware_1.resolveActorEmployee)(tenantId, req.user?.userId);
        const actorEmployeeId = actorEmp?.id || req.user?.employeeId || undefined;
        if (requested && requested !== actorEmployeeId && !isHrPayroll) {
            return res.status(403).json({
                error: "Forbidden: You can only check your own FBP window status.",
                code: "FBP_IDOR_FORBIDDEN",
            });
        }
        const employeeId = isHrPayroll ? requested || actorEmployeeId : actorEmployeeId;
        const status = await fbpService.checkWindowStatus(tenantId, employeeId);
        return res.json(status);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to check window status." });
    }
});
// GET /api/fbp/components (List standard flexible benefit plan components and caps)
exports.fbpRouter.get("/components", auth_1.requireAuth, async (req, res) => {
    try {
        return res.json({
            success: true,
            components: fbp_service_1.STANDARD_FBP_COMPONENTS,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to get FBP components." });
    }
});
// GET /api/fbp/pool (Get employee's allocated annual FBP pool)
exports.fbpRouter.get("/pool", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const employeeId = await resolveAuthorizedFbpEmployeeId(req, res, req.query.employeeId);
        if (!employeeId)
            return;
        const pool = await fbpService.getEmployeeFbpAllowancePool(tenantId, employeeId);
        return res.json({
            success: true,
            employeeId,
            allocatedFbpAnnualPool: pool,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch FBP pool." });
    }
});
// GET /api/fbp/my-declaration (Get current employee declaration for financial year)
exports.fbpRouter.get("/my-declaration", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const employeeId = await resolveAuthorizedFbpEmployeeId(req, res, req.query.employeeId);
        if (!employeeId)
            return;
        const financialYear = (0, financial_year_1.normalizeFinancialYear)(req.query.financialYear);
        const declaration = await fbpService.getDeclaration(tenantId, employeeId, financialYear);
        const pool = await fbpService.getEmployeeFbpAllowancePool(tenantId, employeeId);
        const windowStatus = await fbpService.checkWindowStatus(tenantId, employeeId);
        return res.json({
            success: true,
            declaration,
            allocatedFbpAnnualPool: pool,
            windowStatus,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to retrieve FBP declaration." });
    }
});
// POST /api/fbp/declarations (Save draft or submit FBP declaration)
exports.fbpRouter.post("/declarations", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const employeeId = await resolveAuthorizedFbpEmployeeId(req, res, req.body?.employeeId);
        if (!employeeId)
            return;
        const { financialYear: rawFY, items = [], submitImmediately = false } = req.body;
        const financialYear = (0, financial_year_1.normalizeFinancialYear)(rawFY);
        const declaration = await fbpService.saveDeclaration(tenantId, employeeId, financialYear, items, submitImmediately);
        return res.status(201).json({
            success: true,
            message: submitImmediately
                ? "FBP declaration submitted successfully for HR approval!"
                : "FBP declaration draft saved successfully.",
            declaration,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to save FBP declaration." });
    }
});
// GET /api/fbp/admin/declarations (List all employee declarations for HR/Payroll Admin only)
exports.fbpRouter.get("/admin/declarations", auth_1.requireAuth, (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowedPermissions: ["hrm.payroll", "hrm.fbp"],
    deniedMessage: "Forbidden: HR or Payroll Administrator privileges are required to view all FBP declarations.",
}), async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { financialYear, status } = req.query;
        const declarations = await fbpService.listDeclarations(tenantId, financialYear ? String(financialYear) : undefined, status ? String(status) : undefined);
        return res.json({
            success: true,
            count: declarations.length,
            declarations,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list FBP declarations." });
    }
});
// PATCH /api/fbp/admin/declarations/:id/approve (HR/Payroll Admin approves declaration; blocks self-approval)
exports.fbpRouter.patch("/admin/declarations/:id/approve", auth_1.requireAuth, (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowedPermissions: ["hrm.payroll", "hrm.fbp"],
    deniedMessage: "Forbidden: HR or Payroll Administrator privileges are required to approve FBP declarations.",
}), async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { id } = req.params;
        const actorEmp = await (0, domain_rbac_middleware_1.resolveActorEmployee)(tenantId, req.user?.userId);
        if (actorEmp) {
            const existingDecl = await prisma_1.prisma.fbpDeclaration?.findFirst?.({
                where: { id, tenantId },
                select: { employeeId: true },
            });
            if (existingDecl && existingDecl.employeeId === actorEmp.id) {
                return res.status(403).json({
                    error: "Forbidden: You cannot approve your own FBP declaration.",
                    code: "SELF_APPROVAL_FORBIDDEN",
                });
            }
        }
        const approverName = req.user?.email || "HR Admin";
        const updated = await fbpService.approveDeclaration(tenantId, id, approverName);
        return res.json({
            success: true,
            message: "FBP declaration approved.",
            declaration: updated,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to approve FBP declaration." });
    }
});
