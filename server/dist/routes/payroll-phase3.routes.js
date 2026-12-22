"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mePayrollPhase3Router = exports.hrPayrollPhase3Router = void 0;
const express_1 = require("express");
const tenant_context_1 = require("../context/tenant-context");
const payroll_phase3_service_1 = require("../services/payroll-phase3.service");
const HR_PAYROLL_ADMIN_ROLES = [
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
    "finance_admin",
    "payroll_admin",
];
function requirePhase3PayrollAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_PAYROLL_ADMIN_ROLES.includes(String(r).toLowerCase())))
        return next();
    return res.status(403).json({ error: "Forbidden: HR or Payroll Admin role required." });
}
function handleError(res, err) {
    if (err instanceof payroll_phase3_service_1.PayrollPhase3Error) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
            ...(err.details ? { details: err.details } : {}),
        });
    }
    const status = Number(err?.statusCode) || 500;
    return res.status(status).json({ error: err?.message || "Internal server error" });
}
async function resolveCurrentEmployeeForMe(req) {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId)
        return null;
    const db = (0, tenant_context_1.getTenantDb)();
    let employee = await db.employee.findFirst({ where: { tenantId, userId } });
    if (!employee) {
        employee = await db.employee.findFirst({ where: { tenantId, id: userId } });
    }
    if (!employee && req.user?.email) {
        employee = await db.employee.findFirst({
            where: { tenantId, email: { equals: req.user.email, mode: "insensitive" } },
        });
    }
    return employee;
}
// =========================================================================
// HR / ADMIN PHASE 3 ROUTER (/api/v1/hr/payroll/phase3/*)
// =========================================================================
exports.hrPayrollPhase3Router = (0, express_1.Router)();
exports.hrPayrollPhase3Router.use(requirePhase3PayrollAdmin);
/**
 * GET /autopilot/config — Read AutoPilot config & 24h safety window state
 */
exports.hrPayrollPhase3Router.get("/autopilot/config", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const data = await (0, payroll_phase3_service_1.getAutoPilotConfigAndState)(tenantId);
        return res.json(data);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * PUT /autopilot/config — Update AutoPilot configuration
 */
exports.hrPayrollPhase3Router.put("/autopilot/config", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const data = await (0, payroll_phase3_service_1.updateAutoPilotConfig)(tenantId, req.body || {}, {
            actorId: req.user?.userId,
            actorEmail: req.user?.email,
        });
        return res.json(data);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * POST /autopilot/evaluate — Evaluate variance + liquidity & schedule 24h safety window
 */
exports.hrPayrollPhase3Router.post("/autopilot/evaluate", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { runId, periodMonth, periodYear, dryRun } = req.body || {};
        const result = await (0, payroll_phase3_service_1.evaluateAutoPilotRun)(tenantId, {
            runId: runId ? String(runId) : undefined,
            periodMonth: periodMonth !== undefined ? Number(periodMonth) : undefined,
            periodYear: periodYear !== undefined ? Number(periodYear) : undefined,
            dryRun: Boolean(dryRun),
        }, { actorId: req.user?.userId, actorEmail: req.user?.email });
        return res.json(result);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * POST /autopilot/cancel — Immediate 1-click halt during the 24-hour safety window
 */
exports.hrPayrollPhase3Router.post("/autopilot/cancel", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { runId, reason } = req.body || {};
        const result = await (0, payroll_phase3_service_1.cancelAutoPilotWindow)(tenantId, {
            runId: runId ? String(runId) : undefined,
            reason: reason ? String(reason) : undefined,
        }, { actorId: req.user?.userId, actorEmail: req.user?.email });
        return res.json(result);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * POST /runs/:runId/delta-recalc — Single-employee post-cutoff delta recalculation
 */
exports.hrPayrollPhase3Router.post("/runs/:runId/delta-recalc", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { employeeId, reason, overrides } = req.body || {};
        const result = await (0, payroll_phase3_service_1.deltaRecalcEmployeePayslip)(tenantId, req.params.runId, {
            employeeId: String(employeeId || ""),
            reason: reason ? String(reason) : undefined,
            overrides: overrides || req.body?.adjustments || {},
        }, { actorId: req.user?.userId, actorEmail: req.user?.email });
        return res.json(result);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * GET /runs/:runId/deltas — Audit trail of all post-cutoff delta recalculations for a run
 */
exports.hrPayrollPhase3Router.get("/runs/:runId/deltas", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const data = await (0, payroll_phase3_service_1.listRunDeltas)(tenantId, req.params.runId);
        return res.json(data);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * GET /fbp/config — Read tenant FBP components & envelope configuration
 */
exports.hrPayrollPhase3Router.get("/fbp/config", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const fy = req.query.financialYear ? String(req.query.financialYear) : undefined;
        const data = await (0, payroll_phase3_service_1.listTenantFbpDeclarationsAndClaims)(tenantId, { financialYear: fy });
        return res.json({
            financialYear: data.financialYear,
            config: data.config,
            summary: data.summary,
        });
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * PUT /fbp/config — Configure tenant FBP components, annual caps, and tax-exempt ceilings
 */
exports.hrPayrollPhase3Router.put("/fbp/config", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const config = await (0, payroll_phase3_service_1.updateTenantFbpConfig)(tenantId, req.body || {}, {
            actorId: req.user?.userId,
            actorEmail: req.user?.email,
        });
        return res.json({ config });
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * GET /fbp/declarations — List tenant employee FBP declarations
 */
exports.hrPayrollPhase3Router.get("/fbp/declarations", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const fy = req.query.financialYear ? String(req.query.financialYear) : undefined;
        const data = await (0, payroll_phase3_service_1.listTenantFbpDeclarationsAndClaims)(tenantId, { financialYear: fy });
        return res.json({
            financialYear: data.financialYear,
            declarations: data.declarations,
            summary: data.summary,
        });
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * GET /fbp/claims — List employee FBP claims for HR review
 */
exports.hrPayrollPhase3Router.get("/fbp/claims", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const fy = req.query.financialYear ? String(req.query.financialYear) : undefined;
        const status = req.query.status ? String(req.query.status) : undefined;
        const employeeId = req.query.employeeId ? String(req.query.employeeId) : undefined;
        const data = await (0, payroll_phase3_service_1.listTenantFbpDeclarationsAndClaims)(tenantId, {
            financialYear: fy,
            status,
            employeeId,
        });
        return res.json({
            financialYear: data.financialYear,
            claims: data.claims,
            summary: data.summary,
        });
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * PATCH /fbp/claims/:id — Approve or reject an employee FBP claim
 */
exports.hrPayrollPhase3Router.patch("/fbp/claims/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { status, approvedAmount, reviewNotes, financialYear } = req.body || {};
        const result = await (0, payroll_phase3_service_1.reviewFbpClaim)(tenantId, req.params.id, {
            status,
            approvedAmount: approvedAmount !== undefined ? Number(approvedAmount) : undefined,
            reviewNotes: reviewNotes ? String(reviewNotes) : undefined,
            financialYear: financialYear ? String(financialYear) : undefined,
        }, { actorId: req.user?.userId, actorEmail: req.user?.email });
        return res.json(result);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * GET /bank-splits/:employeeId — HR read view of employee multi-bank paycheck splits (masked account numbers!)
 */
exports.hrPayrollPhase3Router.get("/bank-splits/:employeeId", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const employee = await db.employee.findFirst({
            where: { id: req.params.employeeId, tenantId },
        });
        if (!employee)
            return res.status(404).json({ error: "Employee not found" });
        const data = await (0, payroll_phase3_service_1.getEmployeeBankSplits)(tenantId, employee);
        return res.json(data);
    }
    catch (err) {
        return handleError(res, err);
    }
});
// =========================================================================
// EMPLOYEE SELF-SERVICE PHASE 3 ROUTER (/api/v1/me/payroll/phase3/*)
// =========================================================================
exports.mePayrollPhase3Router = (0, express_1.Router)();
/**
 * GET /fbp — Employee FBP envelope, active declaration, remaining balance & claims (strictly self-scoped)
 */
exports.mePayrollPhase3Router.get("/fbp", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployeeForMe(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const fy = req.query.financialYear ? String(req.query.financialYear) : undefined;
        const data = await (0, payroll_phase3_service_1.getEmployeeFbpDashboard)(tenantId, employee, fy);
        return res.json(data);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * PUT /fbp/declaration — Save/update employee annual FBP declaration (strict cap & envelope validation)
 */
exports.mePayrollPhase3Router.put("/fbp/declaration", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployeeForMe(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const data = await (0, payroll_phase3_service_1.saveEmployeeFbpDeclaration)(tenantId, employee, {
            financialYear: req.body?.financialYear ? String(req.body.financialYear) : undefined,
            allocations: Array.isArray(req.body?.allocations) ? req.body.allocations : [],
        }, { actorId: req.user?.userId, actorEmail: req.user?.email });
        return res.json(data);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * POST /fbp/claims — Submit monthly FBP reimbursement claim against declared balance
 */
exports.mePayrollPhase3Router.post("/fbp/claims", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployeeForMe(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const result = await (0, payroll_phase3_service_1.submitEmployeeFbpClaim)(tenantId, employee, req.body || {}, { actorId: req.user?.userId, actorEmail: req.user?.email });
        return res.status(201).json(result);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * GET /bank-splits — Read own multi-bank paycheck split configuration (masked account numbers!)
 */
exports.mePayrollPhase3Router.get("/bank-splits", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployeeForMe(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const data = await (0, payroll_phase3_service_1.getEmployeeBankSplits)(tenantId, employee);
        return res.json(data);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * PUT /bank-splits — Save/update own multi-bank paycheck split (max 3 accounts, strict IFSC & split validation)
 */
exports.mePayrollPhase3Router.put("/bank-splits", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployeeForMe(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const splits = Array.isArray(req.body?.splits) ? req.body.splits : [];
        const data = await (0, payroll_phase3_service_1.saveEmployeeBankSplits)(tenantId, employee, splits, {
            actorId: req.user?.userId,
            actorEmail: req.user?.email,
        });
        return res.json(data);
    }
    catch (err) {
        return handleError(res, err);
    }
});
/**
 * POST /bank-splits/preview — Live paycheck split payout calculation preview
 */
exports.mePayrollPhase3Router.post("/bank-splits/preview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const netPay = Number(req.body?.netPay);
        if (!Number.isFinite(netPay) || netPay < 0) {
            return res.status(400).json({ error: "netPay must be a non-negative number." });
        }
        const splits = Array.isArray(req.body?.splits) ? req.body.splits : [];
        const validated = (0, payroll_phase3_service_1.validateBankSplits)(splits, undefined, { allowMasked: true });
        const preview = (0, payroll_phase3_service_1.computePaycheckSplitPreview)(netPay, validated.map(payroll_phase3_service_1.toPublicBankSplit));
        return res.json({ preview });
    }
    catch (err) {
        return handleError(res, err);
    }
});
