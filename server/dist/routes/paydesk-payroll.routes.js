"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paydeskNotificationPreferencesRouter = exports.paydeskSearchRouter = exports.paydeskPayrollRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const prisma_1 = require("../prisma");
const paydesk_payroll_service_1 = require("../services/paydesk-payroll.service");
const PAYROLL_RBAC_PERMISSIONS = ["hrm.payroll", "payroll.manage", "hrm.manage"];
const PAYROLL_RBAC_ROLES = ["payroll_admin", "payroll_manager", "payroll_officer"];
exports.paydeskPayrollRouter = (0, express_1.Router)();
exports.paydeskPayrollRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: PAYROLL_RBAC_PERMISSIONS,
    allowedRoles: PAYROLL_RBAC_ROLES,
    deniedMessage: "Forbidden: Payroll administration access is required.",
    allowSelfService: [
        { method: "GET", pattern: /^\/payslips\/[^/]+\/detail$/ },
        { method: "POST", pattern: /^\/payslips\/[^/]+\/track-open$/ },
        { method: "GET", pattern: /^\/notifications\/preferences$/ },
        { method: "PUT", pattern: /^\/notifications\/preferences$/ },
    ],
}));
async function assertPayslipAccess(req, tenantId, payslipId) {
    if ((0, hr_rbac_middleware_1.isHrOrAdminUser)(req, PAYROLL_RBAC_PERMISSIONS, PAYROLL_RBAC_ROLES))
        return;
    const actorUserId = req.user?.userId || req.user?.id;
    if (!actorUserId) {
        throw Object.assign(new Error("Forbidden: Valid user context required"), { status: 403 });
    }
    const slip = await prisma_1.prisma.payslip.findFirst({
        where: { id: payslipId, tenantId },
        select: { isPublished: true, employee: { select: { userId: true } } },
    });
    if (!slip || slip.employee?.userId !== actorUserId) {
        throw Object.assign(new Error("Forbidden: You may only access your own payslips."), { status: 403 });
    }
    if (!slip.isPublished) {
        throw Object.assign(new Error("Payslip not found or not published yet."), { status: 404 });
    }
}
function getTenantId(req) {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
        throw Object.assign(new Error("Tenant context is required"), { status: 403 });
    }
    return tenantId;
}
function getActor(req) {
    return {
        id: req.user?.userId || req.user?.id || "system",
        email: req.user?.email || "payroll@workspace.local",
        name: req.user?.profile?.fullName || req.user?.email || "Payroll Admin",
        role: req.user?.workspaceRole || req.user?.roles?.[0] || "hr",
    };
}
function handle(fn) {
    return async (req, res) => {
        try {
            const data = await fn(req, res);
            if (res.headersSent)
                return;
            return res.json({ success: true, data });
        }
        catch (err) {
            const status = err?.status || err?.statusCode || 500;
            console.error(`[PaydeskPayrollRoutes] ${req.method} ${req.originalUrl}:`, err?.message || err);
            return res.status(status).json({
                success: false,
                error: err?.message || "Paydesk Payroll request failed",
            });
        }
    };
}
// ---------------------------------------------------------------------------
// Global Search
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/search/global", handle(async (req) => {
    const tenantId = getTenantId(req);
    return paydesk_payroll_service_1.PaydeskPayrollService.globalSearch(tenantId, String(req.query.q || ""), req.query.category ? String(req.query.category) : undefined);
}));
// ---------------------------------------------------------------------------
// Company Setup Checklist
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/onboarding-checklist", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getOnboardingChecklist(getTenantId(req))));
exports.paydeskPayrollRouter.put("/onboarding-checklist", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updateOnboardingChecklist(getTenantId(req), getActor(req).id, req.body || {})));
// ---------------------------------------------------------------------------
// Paydesk Home (01)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/home", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getPaydeskHome(getTenantId(req), req.query.month ? Number(req.query.month) : undefined, req.query.year ? Number(req.query.year) : undefined)));
// ---------------------------------------------------------------------------
// Pay Calendar (01d)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/calendars", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getPayCalendars(getTenantId(req), req.query.year ? Number(req.query.year) : undefined)));
exports.paydeskPayrollRouter.post("/calendars", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createPayCalendar(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.put("/calendars/:id", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updatePayCalendar(getTenantId(req), req.params.id, req.body || {})));
exports.paydeskPayrollRouter.put("/calendars", handle(async (req) => {
    const id = String(req.body?.id || "");
    if (!id)
        throw Object.assign(new Error("Calendar id is required"), { status: 400 });
    return paydesk_payroll_service_1.PaydeskPayrollService.updatePayCalendar(getTenantId(req), id, req.body || {});
}));
// ---------------------------------------------------------------------------
// Autopilot (01e)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/autopilot", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getAutopilot(getTenantId(req))));
exports.paydeskPayrollRouter.put("/autopilot", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updateAutopilot(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.post("/autopilot/run-now", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.runAutopilotNow(getTenantId(req), req.body?.payrollRunId || null)));
exports.paydeskPayrollRouter.get("/autopilot/logs", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getAutopilotLogs(getTenantId(req), req.query.payrollRunId ? String(req.query.payrollRunId) : undefined, req.query.limit ? Number(req.query.limit) : 50)));
// ---------------------------------------------------------------------------
// Variable Inputs (02)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/variable-inputs", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.listVariableInputs(getTenantId(req), {
    month: req.query.month ? Number(req.query.month) : undefined,
    year: req.query.year ? Number(req.query.year) : undefined,
    payrollRunId: req.query.payrollRunId ? String(req.query.payrollRunId) : undefined,
    inputType: req.query.inputType ? String(req.query.inputType) : undefined,
    status: req.query.status ? String(req.query.status) : undefined,
    search: req.query.search ? String(req.query.search) : undefined,
})));
exports.paydeskPayrollRouter.post("/variable-inputs/import", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.importVariableInputs(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.post("/variable-inputs/lock", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.lockVariableInputs(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.post("/variable-inputs", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createVariableInput(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.patch("/variable-inputs/:id", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updateVariableInput(getTenantId(req), req.params.id, req.body || {})));
exports.paydeskPayrollRouter.delete("/variable-inputs/:id", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.deleteVariableInput(getTenantId(req), req.params.id)));
// ---------------------------------------------------------------------------
// Attendance Heatmap (02b)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/attendance-heatmap", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getAttendanceHeatmap(getTenantId(req), req.query.month ? Number(req.query.month) : undefined, req.query.year ? Number(req.query.year) : undefined, req.query.departmentId ? String(req.query.departmentId) : undefined)));
// ---------------------------------------------------------------------------
// Batch What-If Simulator (03c)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.post("/simulator/batch", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.simulateBatchWhatIf(getTenantId(req), req.body || {})));
// ---------------------------------------------------------------------------
// Runs: YTD Summary, Bridge, Comments, Approvals, Overrides, Delivery, Cost Allocation, GL
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/runs/ytd-summary", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getRunsYtdSummary(getTenantId(req), req.query.year ? Number(req.query.year) : undefined)));
exports.paydeskPayrollRouter.get("/runs/:id/bridge", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getRunBridge(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.get("/runs/:id/comments", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getRunComments(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.post("/runs/:id/comments", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.addRunComment(getTenantId(req), req.params.id, getActor(req), req.body || {})));
exports.paydeskPayrollRouter.get("/runs/:id/approval-chain", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getRunApprovalChain(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.post("/runs/:id/employee-override", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.applyEmployeeOverride(getTenantId(req), req.params.id, req.body || {})));
exports.paydeskPayrollRouter.get("/runs/:id/pre-approval-summary", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getPreApprovalSummary(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.get("/runs/:id/delivery-insights", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getRunDeliveryInsights(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.post("/runs/:id/dispatch-payslips", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.dispatchRunPayslips(getTenantId(req), req.params.id, req.body || {})));
exports.paydeskPayrollRouter.get("/runs/:id/cost-allocation", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getRunCostAllocation(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.get("/runs/:id/gl-preview", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.previewRunGl(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.post("/runs/:id/post-gl", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.postRunGl(getTenantId(req), req.params.id, getActor(req).id)));
// ---------------------------------------------------------------------------
// Disbursement, Routing & Live Tracking (05, 05b, 05c)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/disbursement/routing-rules", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getPayoutRoutingRules(getTenantId(req))));
exports.paydeskPayrollRouter.put("/disbursement/routing-rules", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updatePayoutRoutingRules(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.post("/disbursement/route-preview", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.previewPayoutRouting(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.get("/disbursement/batches/:id/tracking", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getBatchTracking(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.post("/disbursement/batches/:id/items/:itemId/retry", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.retryDisbursementItem(getTenantId(req), req.params.id, req.params.itemId)));
exports.paydeskPayrollRouter.get("/disbursement/overview", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getDisbursementOverview(getTenantId(req))));
// ---------------------------------------------------------------------------
// Contractor Payments (05d)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/contractors", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.listContractors(getTenantId(req))));
exports.paydeskPayrollRouter.post("/contractors", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createContractor(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.get("/contractor-batches", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.listContractorBatches(getTenantId(req))));
exports.paydeskPayrollRouter.post("/contractor-batches", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createContractorBatch(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.post("/contractor-batches/:id/approve", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.approveContractorBatch(getTenantId(req), req.params.id, getActor(req).email)));
exports.paydeskPayrollRouter.post("/contractor-batches/:id/pay", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.payContractorBatch(getTenantId(req), req.params.id)));
// ---------------------------------------------------------------------------
// Payslips, Templates & Tracking (06 - 06d)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/payslip-templates", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getPayslipTemplate(getTenantId(req))));
exports.paydeskPayrollRouter.put("/payslip-templates", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updatePayslipTemplate(getTenantId(req), req.body || {}, getActor(req).name)));
exports.paydeskPayrollRouter.get("/payslips/:id/detail", handle(async (req) => {
    const tenantId = getTenantId(req);
    await assertPayslipAccess(req, tenantId, req.params.id);
    return paydesk_payroll_service_1.PaydeskPayrollService.getPayslipDetail(tenantId, req.params.id);
}));
exports.paydeskPayrollRouter.post("/payslips/:id/track-open", handle(async (req) => {
    const tenantId = getTenantId(req);
    await assertPayslipAccess(req, tenantId, req.params.id);
    return paydesk_payroll_service_1.PaydeskPayrollService.trackPayslipOpen(tenantId, req.params.id, String(req.body?.action || "open"));
}));
exports.paydeskPayrollRouter.post(["/payslips/:id/remind", "/payslips/:id/send"], handle(async (req) => {
    const actor = getActor(req);
    return paydesk_payroll_service_1.PaydeskPayrollService.remindPayslip(getTenantId(req), req.params.id, String(req.body?.channel || "email"), {
        userId: actor.id,
        actorEmail: actor.email,
        roles: req.user?.roles || [],
        isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
        requestedSenderId: req.body?.requestedSenderId || req.body?.senderId || null,
        recipientEmail: req.body?.email || req.body?.to || null,
        subject: req.body?.subject || null,
        message: req.body?.message || req.body?.text || null,
    });
}));
// Bulk remind all unopened payslips in a payroll run (HR/Payroll RBAC enforced by router middleware)
exports.paydeskPayrollRouter.post("/runs/:runId/remind-unopened", handle(async (req) => {
    const tenantId = getTenantId(req);
    const runId = String(req.params.runId || "").trim();
    if (!runId) {
        throw Object.assign(new Error("Payroll run ID is required."), { status: 400 });
    }
    const run = await prisma_1.prisma.payrollRun.findFirst({
        where: { id: runId, tenantId },
        select: { id: true, periodMonth: true, periodYear: true },
    });
    if (!run) {
        throw Object.assign(new Error("Payroll run not found in this workspace."), { status: 404 });
    }
    const rawEmpIds = Array.isArray(req.body?.employeeIds)
        ? req.body.employeeIds.map((id) => String(id || "").trim()).filter(Boolean)
        : [];
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /runs/:runId/remind-unopened (payslip) requires complete scoped set for transactional/business integrity
    const unopenedSlips = await prisma_1.prisma.payslip.findMany({
        where: {
            tenantId,
            payrollRunId: run.id,
            openedAt: null,
            ...(rawEmpIds.length > 0 ? { employeeId: { in: rawEmpIds } } : {}),
        },
        select: { id: true, employeeId: true },
    });
    const channel = String(req.body?.channel || "email");
    const actor = getActor(req);
    const failures = [];
    let remindedCount = 0;
    for (const slip of unopenedSlips) {
        try {
            await paydesk_payroll_service_1.PaydeskPayrollService.remindPayslip(tenantId, slip.id, channel, {
                userId: actor.id,
                actorEmail: actor.email,
                roles: req.user?.roles || [],
                isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
                requestedSenderId: req.body?.requestedSenderId || req.body?.senderId || null,
                subject: req.body?.subject || null,
                message: req.body?.message || req.body?.text || null,
            });
            remindedCount += 1;
        }
        catch (err) {
            failures.push({
                payslipId: slip.id,
                employeeId: slip.employeeId,
                error: err?.message || "Reminder dispatch failed",
            });
        }
    }
    return {
        runId: run.id,
        periodMonth: run.periodMonth,
        periodYear: run.periodYear,
        totalUnopened: unopenedSlips.length,
        remindedCount,
        failedCount: failures.length,
        failures,
    };
}));
// ---------------------------------------------------------------------------
// People Payroll Extensions & Final Pay (08 - 10b)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.get("/people/summary-metrics", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getPeopleSummaryMetrics(getTenantId(req))));
exports.paydeskPayrollRouter.get("/people/org-chart-metrics", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getOrgChartMetrics(getTenantId(req))));
exports.paydeskPayrollRouter.get("/people/leave-payroll-impact", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getLeavePayrollImpact(getTenantId(req), req.query.month ? Number(req.query.month) : undefined, req.query.year ? Number(req.query.year) : undefined)));
exports.paydeskPayrollRouter.get("/employees/:id/payroll-profile", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getEmployeePayrollProfile(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.get("/employees/:id/compensation-history", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getEmployeeCompensationHistory(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.post("/employees/:id/simulate-raise", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.simulateEmployeeRaise(getTenantId(req), req.params.id, req.body || {})));
exports.paydeskPayrollRouter.post("/preview-first-payslip", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.previewFirstPayslip(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.get("/final-pay", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.listFinalPay(getTenantId(req))));
exports.paydeskPayrollRouter.post("/final-pay", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createOrCalculateFinalPay(getTenantId(req), req.body?.exitId || null, req.body || {})));
exports.paydeskPayrollRouter.post("/final-pay/:exitId/calculate", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createOrCalculateFinalPay(getTenantId(req), req.params.exitId, req.body || {})));
exports.paydeskPayrollRouter.post("/final-pay/:exitId/approve", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.approveFinalPay(getTenantId(req), req.params.exitId, getActor(req).email)));
// ---------------------------------------------------------------------------
// Pay Setup, Shift Rules, Tax True-Up & Treasury (11 - 13b)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.post("/components/reorder", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.reorderSalaryComponents(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.get("/shift-rules", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.listShiftRules(getTenantId(req))));
exports.paydeskPayrollRouter.post("/shift-rules/preview", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.previewShiftRule(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.post("/shift-rules", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createShiftRule(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.put("/shift-rules/:id", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updateShiftRule(getTenantId(req), req.params.id, req.body || {})));
exports.paydeskPayrollRouter.delete("/shift-rules/:id", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.deleteShiftRule(getTenantId(req), req.params.id)));
exports.paydeskPayrollRouter.get("/tax/year-end-true-up", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getYearEndTaxTrueUp(getTenantId(req), req.query.financialYear ? String(req.query.financialYear) : undefined)));
exports.paydeskPayrollRouter.post("/tax/year-end-true-up/apply", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.applyYearEndTaxTrueUp(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.get("/statutory/programs-summary", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getStatutoryProgramsSummary(getTenantId(req))));
exports.paydeskPayrollRouter.get("/treasury/accounts", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.listTreasuryAccounts(getTenantId(req))));
exports.paydeskPayrollRouter.post("/treasury/accounts", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createTreasuryAccount(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.put("/treasury/accounts/:id", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updateTreasuryAccount(getTenantId(req), req.params.id, req.body || {})));
exports.paydeskPayrollRouter.get("/treasury/liquidity", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getTreasuryLiquidity(getTenantId(req))));
exports.paydeskPayrollRouter.get("/treasury/top-up", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.listTopUpTransfers(getTenantId(req))));
exports.paydeskPayrollRouter.post("/treasury/top-up", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createTopUpTransfer(getTenantId(req), req.body || {})));
// ---------------------------------------------------------------------------
// Off-Cycle, Reports, Cost Centers, GL Mapping, Guardrails & Notifications (14 - 16c)
// ---------------------------------------------------------------------------
exports.paydeskPayrollRouter.post("/off-cycle", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createOffCycleRun(getTenantId(req), req.body || {}, getActor(req).email)));
exports.paydeskPayrollRouter.get("/reports/labor-cost", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getLaborCostReport(getTenantId(req), req.query.year ? Number(req.query.year) : undefined)));
exports.paydeskPayrollRouter.get("/cost-centers", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.listCostCenters(getTenantId(req))));
exports.paydeskPayrollRouter.post("/cost-centers", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.createCostCenter(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.get("/gl-mapping", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getGlMappings(getTenantId(req))));
exports.paydeskPayrollRouter.put("/gl-mapping", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updateGlMappings(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.get("/guardrails", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getGuardrails(getTenantId(req))));
exports.paydeskPayrollRouter.put("/guardrails", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updateGuardrails(getTenantId(req), req.body || {})));
exports.paydeskPayrollRouter.get("/notifications/preferences", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getNotificationPreferences(getTenantId(req), getActor(req).id)));
exports.paydeskPayrollRouter.put("/notifications/preferences", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updateNotificationPreferences(getTenantId(req), getActor(req).id, req.body || {})));
// ---------------------------------------------------------------------------
// Mounted Aliases: /api/v1/search & /api/search
// ---------------------------------------------------------------------------
exports.paydeskSearchRouter = (0, express_1.Router)();
exports.paydeskSearchRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
exports.paydeskSearchRouter.get(["/global", "/"], handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.globalSearch(getTenantId(req), String(req.query.q || ""), req.query.category ? String(req.query.category) : undefined)));
// ---------------------------------------------------------------------------
// Mounted Aliases: /api/v1/me/notifications/preferences & /api/me/notifications/preferences
// ---------------------------------------------------------------------------
exports.paydeskNotificationPreferencesRouter = (0, express_1.Router)();
exports.paydeskNotificationPreferencesRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
exports.paydeskNotificationPreferencesRouter.get("/", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.getNotificationPreferences(getTenantId(req), getActor(req).id)));
exports.paydeskNotificationPreferencesRouter.put("/", handle(async (req) => paydesk_payroll_service_1.PaydeskPayrollService.updateNotificationPreferences(getTenantId(req), getActor(req).id, req.body || {})));
