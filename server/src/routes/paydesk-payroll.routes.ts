import { Router, Response, NextFunction } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { matchesPermissionCode } from "../lib/permission-matcher";
import { prisma } from "../prisma";
import { PaydeskPayrollService } from "../services/paydesk-payroll.service";

const PAYROLL_RBAC_PERMISSIONS = [
  "hrm.payroll",
  "hrm.payroll.manage",
  "hrm.payroll.run",
  "hrm.payroll.approve",
  "payroll.manage",
  "hrm.manage",
];
const PAYROLL_RBAC_ROLES = [
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "company_admin",
  "owner",
  "admin",
  "hr_admin",
  "hr_manager",
  "hr",
  "payroll_admin",
  "payroll_manager",
  "payroll_officer",
  "finance_admin",
  "finance_manager",
  "finance_director",
  "workspace admin",
  "tenant admin",
  "company admin",
  "hr admin",
  "hr manager",
];

const WORKSPACE_SECURITY_ADMIN_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "company_admin",
  "owner",
  "admin",
  "workspace admin",
  "tenant admin",
  "company admin",
  "super admin",
]);

const GUARDRAIL_SECURITY_FIELDS = [
  "require2faSignIn",
  "allowGoogleSso",
  "idleLogoutMinutes",
  "allowApiKeys",
] as const;

const SELF_SERVICE_ALLOWLIST = [
  { method: "GET", pattern: /^\/payslips\/[^/]+\/detail$/ },
  { method: "POST", pattern: /^\/payslips\/[^/]+\/track-open$/ },
  { method: "GET", pattern: /^\/notifications\/preferences$/ },
  { method: "PUT", pattern: /^\/notifications\/preferences$/ },
];

function isWorkspaceSecurityAdmin(req: AuthRequest): boolean {
  const roles = [
    ...(req.user?.roles || []),
    String((req.user as any)?.role || ""),
    String((req.user as any)?.workspaceRole || ""),
  ]
    .map((r) => String(r || "").toLowerCase().trim())
    .filter(Boolean);
  return roles.some((r) => WORKSPACE_SECURITY_ADMIN_ROLES.has(r));
}

function hasPaydeskPayrollAccess(req: AuthRequest): boolean {
  const user = req.user;
  if (!user) return false;
  const method = req.method.toUpperCase();
  const isGet = method === "GET" || method === "HEAD";
  const denied = (user.deniedPermissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
  const granted = (user.permissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
  const requiredPerms = isGet
    ? ["hrm.payroll.view", "hrm.payroll.manage", "hrm.payroll", "payroll.manage"]
    : ["hrm.payroll.manage", "hrm.payroll.run", "hrm.payroll.approve", "hrm.payroll", "payroll.manage"];

  if (
    denied.length > 0 &&
    (denied.includes("*") ||
      denied.includes("hrm.*") ||
      denied.includes("hrm.payroll") ||
      denied.includes("hrm.payroll.*") ||
      requiredPerms.some((c) => matchesPermissionCode(c, denied)))
  ) {
    return false;
  }

  if (granted.length > 0 && requiredPerms.some((c) => matchesPermissionCode(c, granted))) {
    return true;
  }

  return isHrOrAdminUser(req, PAYROLL_RBAC_PERMISSIONS, PAYROLL_RBAC_ROLES);
}

function requirePaydeskPayrollAccess(req: AuthRequest, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === "OPTIONS") return next();
  if (hasPaydeskPayrollAccess(req)) return next();

  const reqPath = req.path || "";
  if (
    SELF_SERVICE_ALLOWLIST.some(
      (rule) => rule.method.toUpperCase() === method && rule.pattern.test(reqPath)
    )
  ) {
    return next();
  }

  return res.status(403).json({
    error: "Forbidden: Payroll administration access is required.",
    code: "HR_ROLE_REQUIRED",
  });
}

export const paydeskPayrollRouter = Router();
paydeskPayrollRouter.use(requireAuth, resolveTenantContext, requirePaydeskPayrollAccess);

async function assertPayslipAccess(req: AuthRequest, tenantId: string, payslipId: string) {
  if (hasPaydeskPayrollAccess(req)) return;
  const actorUserId = req.user?.userId || req.user?.id;
  if (!actorUserId) {
    throw Object.assign(new Error("Forbidden: Valid user context required"), { status: 403 });
  }
  const slip = await prisma.payslip.findFirst({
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

function getTenantId(req: AuthRequest): string {
  const tenantId = req.tenantId || req.user?.tenantId;
  if (!tenantId) {
    throw Object.assign(new Error("Tenant context is required"), { status: 403 });
  }
  return tenantId;
}

function getActor(req: AuthRequest) {
  return {
    id: req.user?.userId || req.user?.id || "system",
    email: req.user?.email || "payroll@workspace.local",
    name: req.user?.profile?.fullName || req.user?.email || "Payroll Admin",
    role: req.user?.workspaceRole || req.user?.roles?.[0] || "hr",
  };
}

function handle(
  fn: (req: AuthRequest, res: Response) => Promise<any>
) {
  return async (req: AuthRequest, res: Response) => {
    try {
      const data = await fn(req, res);
      if (res.headersSent) return;
      return res.json({ success: true, data });
    } catch (err: any) {
      const status = err?.status || err?.statusCode || 500;
      console.error(`[PaydeskPayrollRoutes] ${req.method} ${req.originalUrl}:`, err?.message || err);
      return res.status(status).json({
        success: false,
        error: err?.message || "Paydesk Payroll request failed",
      });
    }
  };
}

async function resolveGlobalSearchActor(req: AuthRequest, tenantId: string) {
  const userId = req.user?.userId || req.user?.id || null;
  let callerEmployeeId: string | null = null;
  if (userId) {
    const emp = await prisma.employee
      .findFirst({
        where: { tenantId, userId },
        select: { id: true },
      })
      .catch(() => null);
    callerEmployeeId = emp?.id || null;
  }
  return {
    userId,
    employeeId: callerEmployeeId,
    roles: req.user?.roles || [],
    workspaceRole: req.user?.workspaceRole || null,
    permissions: req.user?.permissions || [],
    deniedPermissions: req.user?.deniedPermissions || [],
  };
}

// ---------------------------------------------------------------------------
// Global Search
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/search/global",
  handle(async (req) => {
    const tenantId = getTenantId(req);
    const actor = await resolveGlobalSearchActor(req, tenantId);
    return PaydeskPayrollService.globalSearch(
      tenantId,
      String(req.query.q || ""),
      req.query.category ? String(req.query.category) : undefined,
      actor
    );
  })
);

// ---------------------------------------------------------------------------
// Company Setup Checklist
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/onboarding-checklist",
  handle(async (req) => PaydeskPayrollService.getOnboardingChecklist(getTenantId(req)))
);
paydeskPayrollRouter.put(
  "/onboarding-checklist",
  handle(async (req) =>
    PaydeskPayrollService.updateOnboardingChecklist(getTenantId(req), getActor(req).id, req.body || {})
  )
);

// ---------------------------------------------------------------------------
// Paydesk Home (01)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/home",
  handle(async (req) =>
    PaydeskPayrollService.getPaydeskHome(
      getTenantId(req),
      req.query.month ? Number(req.query.month) : undefined,
      req.query.year ? Number(req.query.year) : undefined
    )
  )
);

// ---------------------------------------------------------------------------
// Pay Calendar (01d)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/calendars",
  handle(async (req) =>
    PaydeskPayrollService.getPayCalendars(
      getTenantId(req),
      req.query.year ? Number(req.query.year) : undefined
    )
  )
);
paydeskPayrollRouter.post(
  "/calendars",
  handle(async (req) => PaydeskPayrollService.createPayCalendar(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.put(
  "/calendars/:id",
  handle(async (req) =>
    PaydeskPayrollService.updatePayCalendar(getTenantId(req), req.params.id, req.body || {})
  )
);
paydeskPayrollRouter.put(
  "/calendars",
  handle(async (req) => {
    const id = String(req.body?.id || "");
    if (!id) throw Object.assign(new Error("Calendar id is required"), { status: 400 });
    return PaydeskPayrollService.updatePayCalendar(getTenantId(req), id, req.body || {});
  })
);

// ---------------------------------------------------------------------------
// Autopilot (01e)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/autopilot",
  handle(async (req) => PaydeskPayrollService.getAutopilot(getTenantId(req)))
);
paydeskPayrollRouter.put(
  "/autopilot",
  handle(async (req) => PaydeskPayrollService.updateAutopilot(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.post(
  "/autopilot/run-now",
  handle(async (req) =>
    PaydeskPayrollService.runAutopilotNow(getTenantId(req), req.body?.payrollRunId || null)
  )
);
paydeskPayrollRouter.get(
  "/autopilot/logs",
  handle(async (req) =>
    PaydeskPayrollService.getAutopilotLogs(
      getTenantId(req),
      req.query.payrollRunId ? String(req.query.payrollRunId) : undefined,
      req.query.limit ? Number(req.query.limit) : 50
    )
  )
);

// ---------------------------------------------------------------------------
// Variable Inputs (02)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/variable-inputs",
  handle(async (req) => {
    const rawRunId = req.query.payrollRunId ?? req.query.runId;
    const rawInputType = req.query.inputType ?? req.query.type;
    return PaydeskPayrollService.listVariableInputs(getTenantId(req), {
      month: req.query.month ? Number(req.query.month) : undefined,
      year: req.query.year ? Number(req.query.year) : undefined,
      payrollRunId: rawRunId ? String(rawRunId) : undefined,
      inputType: rawInputType ? String(rawInputType) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
  })
);
paydeskPayrollRouter.post(
  "/variable-inputs/import",
  handle(async (req) => PaydeskPayrollService.importVariableInputs(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.post(
  "/variable-inputs/lock",
  handle(async (req) => PaydeskPayrollService.lockVariableInputs(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.post(
  "/variable-inputs",
  handle(async (req) => PaydeskPayrollService.createVariableInput(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.patch(
  "/variable-inputs/:id",
  handle(async (req) =>
    PaydeskPayrollService.updateVariableInput(getTenantId(req), req.params.id, req.body || {})
  )
);
paydeskPayrollRouter.delete(
  "/variable-inputs/:id",
  handle(async (req) => PaydeskPayrollService.deleteVariableInput(getTenantId(req), req.params.id))
);

// ---------------------------------------------------------------------------
// Attendance Heatmap (02b)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/attendance-heatmap",
  handle(async (req) =>
    PaydeskPayrollService.getAttendanceHeatmap(
      getTenantId(req),
      req.query.month ? Number(req.query.month) : undefined,
      req.query.year ? Number(req.query.year) : undefined,
      req.query.departmentId ? String(req.query.departmentId) : undefined
    )
  )
);

// ---------------------------------------------------------------------------
// Batch What-If Simulator (03c)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.post(
  "/simulator/batch",
  handle(async (req) => PaydeskPayrollService.simulateBatchWhatIf(getTenantId(req), req.body || {}))
);

// ---------------------------------------------------------------------------
// Runs: YTD Summary, Bridge, Comments, Approvals, Overrides, Delivery, Cost Allocation, GL
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/runs/ytd-summary",
  handle(async (req) =>
    PaydeskPayrollService.getRunsYtdSummary(
      getTenantId(req),
      req.query.year ? Number(req.query.year) : undefined
    )
  )
);
paydeskPayrollRouter.get(
  "/runs/:id/bridge",
  handle(async (req) => PaydeskPayrollService.getRunBridge(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.get(
  "/runs/:id/comments",
  handle(async (req) => PaydeskPayrollService.getRunComments(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.post(
  "/runs/:id/comments",
  handle(async (req) =>
    PaydeskPayrollService.addRunComment(getTenantId(req), req.params.id, getActor(req), req.body || {})
  )
);
paydeskPayrollRouter.get(
  "/runs/:id/approval-chain",
  handle(async (req) => PaydeskPayrollService.getRunApprovalChain(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.post(
  "/runs/:id/employee-override",
  handle(async (req) =>
    PaydeskPayrollService.applyEmployeeOverride(getTenantId(req), req.params.id, req.body || {})
  )
);
paydeskPayrollRouter.get(
  "/runs/:id/pre-approval-summary",
  handle(async (req) => PaydeskPayrollService.getPreApprovalSummary(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.get(
  "/runs/:id/delivery-insights",
  handle(async (req) => PaydeskPayrollService.getRunDeliveryInsights(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.post(
  "/runs/:id/dispatch-payslips",
  handle(async (req) =>
    PaydeskPayrollService.dispatchRunPayslips(getTenantId(req), req.params.id, req.body || {})
  )
);
paydeskPayrollRouter.get(
  "/runs/:id/cost-allocation",
  handle(async (req) => PaydeskPayrollService.getRunCostAllocation(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.get(
  "/runs/:id/gl-preview",
  handle(async (req) => PaydeskPayrollService.previewRunGl(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.post(
  "/runs/:id/post-gl",
  handle(async (req) => PaydeskPayrollService.postRunGl(getTenantId(req), req.params.id, getActor(req).id))
);

// ---------------------------------------------------------------------------
// Disbursement, Routing & Live Tracking (05, 05b, 05c)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/disbursement/routing-rules",
  handle(async (req) => PaydeskPayrollService.getPayoutRoutingRules(getTenantId(req)))
);
paydeskPayrollRouter.put(
  "/disbursement/routing-rules",
  handle(async (req) => PaydeskPayrollService.updatePayoutRoutingRules(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.post(
  "/disbursement/route-preview",
  handle(async (req) => PaydeskPayrollService.previewPayoutRouting(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.get(
  "/disbursement/batches/:id/tracking",
  handle(async (req) => PaydeskPayrollService.getBatchTracking(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.post(
  "/disbursement/batches/:id/items/:itemId/retry",
  handle(async (req) =>
    PaydeskPayrollService.retryDisbursementItem(getTenantId(req), req.params.id, req.params.itemId)
  )
);
paydeskPayrollRouter.get(
  "/disbursement/overview",
  handle(async (req) => PaydeskPayrollService.getDisbursementOverview(getTenantId(req)))
);

// ---------------------------------------------------------------------------
// Contractor Payments (05d)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/contractors",
  handle(async (req) => PaydeskPayrollService.listContractors(getTenantId(req)))
);
paydeskPayrollRouter.post(
  "/contractors",
  handle(async (req) => PaydeskPayrollService.createContractor(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.get(
  "/contractor-batches",
  handle(async (req) => PaydeskPayrollService.listContractorBatches(getTenantId(req)))
);
paydeskPayrollRouter.post(
  "/contractor-batches",
  handle(async (req) => PaydeskPayrollService.createContractorBatch(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.post(
  "/contractor-batches/:id/approve",
  handle(async (req) =>
    PaydeskPayrollService.approveContractorBatch(getTenantId(req), req.params.id, getActor(req).email)
  )
);
paydeskPayrollRouter.post(
  "/contractor-batches/:id/pay",
  handle(async (req) => PaydeskPayrollService.payContractorBatch(getTenantId(req), req.params.id))
);

// ---------------------------------------------------------------------------
// Payslips, Templates & Tracking (06 - 06d)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/payslip-templates",
  handle(async (req) => PaydeskPayrollService.getPayslipTemplate(getTenantId(req)))
);
paydeskPayrollRouter.put(
  "/payslip-templates",
  handle(async (req) =>
    PaydeskPayrollService.updatePayslipTemplate(getTenantId(req), req.body || {}, getActor(req).name)
  )
);
paydeskPayrollRouter.get(
  "/payslips/:id/detail",
  handle(async (req) => {
    const tenantId = getTenantId(req);
    await assertPayslipAccess(req, tenantId, req.params.id);
    return PaydeskPayrollService.getPayslipDetail(tenantId, req.params.id);
  })
);
paydeskPayrollRouter.post(
  "/payslips/:id/track-open",
  handle(async (req) => {
    const tenantId = getTenantId(req);
    await assertPayslipAccess(req, tenantId, req.params.id);
    return PaydeskPayrollService.trackPayslipOpen(
      tenantId,
      req.params.id,
      String(req.body?.action || "open")
    );
  })
);
paydeskPayrollRouter.post(
  ["/payslips/:id/remind", "/payslips/:id/send"],
  handle(async (req) => {
    const actor = getActor(req);
    return PaydeskPayrollService.remindPayslip(
      getTenantId(req),
      req.params.id,
      String(req.body?.channel || "email"),
      {
        userId: actor.id,
        actorEmail: actor.email,
        roles: req.user?.roles || [],
        isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
        requestedSenderId: req.body?.requestedSenderId || req.body?.senderId || null,
        recipientEmail: req.body?.email || req.body?.to || null,
        subject: req.body?.subject || null,
        message: req.body?.message || req.body?.text || null,
      }
    );
  })
);

// Bulk remind all unopened payslips in a payroll run (HR/Payroll RBAC enforced by router middleware)
paydeskPayrollRouter.post(
  "/runs/:runId/remind-unopened",
  handle(async (req) => {
    const tenantId = getTenantId(req);
    const runId = String(req.params.runId || "").trim();
    if (!runId) {
      throw Object.assign(new Error("Payroll run ID is required."), { status: 400 });
    }

    const run = await prisma.payrollRun.findFirst({
      where: { id: runId, tenantId },
      select: { id: true, periodMonth: true, periodYear: true },
    });
    if (!run) {
      throw Object.assign(new Error("Payroll run not found in this workspace."), { status: 404 });
    }

    const rawEmpIds = Array.isArray(req.body?.employeeIds)
      ? req.body.employeeIds.map((id: unknown) => String(id || "").trim()).filter(Boolean)
      : [];

    // @bounded-exception: mutation-batch-or-cascade — Internal POST /runs/:runId/remind-unopened (payslip) requires complete scoped set for transactional/business integrity
    const unopenedSlips = await prisma.payslip.findMany({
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
    const failures: Array<{ payslipId: string; employeeId: string; error: string }> = [];
    let remindedCount = 0;

    for (const slip of unopenedSlips) {
      try {
        await PaydeskPayrollService.remindPayslip(tenantId, slip.id, channel, {
          userId: actor.id,
          actorEmail: actor.email,
          roles: req.user?.roles || [],
          isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
          requestedSenderId: req.body?.requestedSenderId || req.body?.senderId || null,
          subject: req.body?.subject || null,
          message: req.body?.message || req.body?.text || null,
        });
        remindedCount += 1;
      } catch (err: any) {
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
  })
);

// ---------------------------------------------------------------------------
// People Payroll Extensions & Final Pay (08 - 10b)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.get(
  "/people/summary-metrics",
  handle(async (req) => PaydeskPayrollService.getPeopleSummaryMetrics(getTenantId(req)))
);
paydeskPayrollRouter.get(
  "/people/org-chart-metrics",
  handle(async (req) => PaydeskPayrollService.getOrgChartMetrics(getTenantId(req)))
);
paydeskPayrollRouter.get(
  "/people/leave-payroll-impact",
  handle(async (req) =>
    PaydeskPayrollService.getLeavePayrollImpact(
      getTenantId(req),
      req.query.month ? Number(req.query.month) : undefined,
      req.query.year ? Number(req.query.year) : undefined
    )
  )
);
paydeskPayrollRouter.get(
  "/employees/:id/payroll-profile",
  handle(async (req) => PaydeskPayrollService.getEmployeePayrollProfile(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.get(
  "/employees/:id/compensation-history",
  handle(async (req) =>
    PaydeskPayrollService.getEmployeeCompensationHistory(getTenantId(req), req.params.id)
  )
);
paydeskPayrollRouter.post(
  "/employees/:id/simulate-raise",
  handle(async (req) =>
    PaydeskPayrollService.simulateEmployeeRaise(getTenantId(req), req.params.id, req.body || {})
  )
);
paydeskPayrollRouter.post(
  "/preview-first-payslip",
  handle(async (req) => PaydeskPayrollService.previewFirstPayslip(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.get(
  "/final-pay",
  handle(async (req) => PaydeskPayrollService.listFinalPay(getTenantId(req)))
);
paydeskPayrollRouter.post(
  "/final-pay",
  handle(async (req) =>
    PaydeskPayrollService.createOrCalculateFinalPay(getTenantId(req), req.body?.exitId || null, req.body || {})
  )
);
paydeskPayrollRouter.post(
  "/final-pay/:exitId/calculate",
  handle(async (req) =>
    PaydeskPayrollService.createOrCalculateFinalPay(getTenantId(req), req.params.exitId, req.body || {})
  )
);
paydeskPayrollRouter.post(
  "/final-pay/:exitId/approve",
  handle(async (req) =>
    PaydeskPayrollService.approveFinalPay(getTenantId(req), req.params.exitId, getActor(req).email)
  )
);

// ---------------------------------------------------------------------------
// Pay Setup, Shift Rules, Tax True-Up & Treasury (11 - 13b)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.post(
  "/components/reorder",
  handle(async (req) => PaydeskPayrollService.reorderSalaryComponents(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.get(
  "/shift-rules",
  handle(async (req) => PaydeskPayrollService.listShiftRules(getTenantId(req)))
);
paydeskPayrollRouter.post(
  "/shift-rules/preview",
  handle(async (req) => PaydeskPayrollService.previewShiftRule(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.post(
  "/shift-rules",
  handle(async (req) => PaydeskPayrollService.createShiftRule(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.put(
  "/shift-rules/:id",
  handle(async (req) => PaydeskPayrollService.updateShiftRule(getTenantId(req), req.params.id, req.body || {}))
);
paydeskPayrollRouter.delete(
  "/shift-rules/:id",
  handle(async (req) => PaydeskPayrollService.deleteShiftRule(getTenantId(req), req.params.id))
);
paydeskPayrollRouter.get(
  ["/tax/year-end-true-up", "/tax-true-up"],
  handle(async (req) => {
    const rawFy = req.query.financialYear ?? req.query.fy;
    return PaydeskPayrollService.getYearEndTaxTrueUp(
      getTenantId(req),
      rawFy ? String(rawFy) : undefined
    );
  })
);
paydeskPayrollRouter.post(
  "/tax/year-end-true-up/apply",
  handle(async (req) => PaydeskPayrollService.applyYearEndTaxTrueUp(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.get(
  "/statutory/programs-summary",
  handle(async (req) => PaydeskPayrollService.getStatutoryProgramsSummary(getTenantId(req)))
);
paydeskPayrollRouter.get(
  "/treasury/accounts",
  handle(async (req) => PaydeskPayrollService.listTreasuryAccounts(getTenantId(req)))
);
paydeskPayrollRouter.post(
  "/treasury/accounts",
  handle(async (req) => PaydeskPayrollService.createTreasuryAccount(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.put(
  "/treasury/accounts/:id",
  handle(async (req) =>
    PaydeskPayrollService.updateTreasuryAccount(getTenantId(req), req.params.id, req.body || {})
  )
);
paydeskPayrollRouter.get(
  "/treasury/liquidity",
  handle(async (req) => PaydeskPayrollService.getTreasuryLiquidity(getTenantId(req)))
);
paydeskPayrollRouter.get(
  "/treasury/top-up",
  handle(async (req) => PaydeskPayrollService.listTopUpTransfers(getTenantId(req)))
);
paydeskPayrollRouter.post(
  "/treasury/top-up",
  handle(async (req) => PaydeskPayrollService.createTopUpTransfer(getTenantId(req), req.body || {}))
);

// ---------------------------------------------------------------------------
// Off-Cycle, Reports, Cost Centers, GL Mapping, Guardrails & Notifications (14 - 16c)
// ---------------------------------------------------------------------------
paydeskPayrollRouter.post(
  "/off-cycle",
  handle(async (req) =>
    PaydeskPayrollService.createOffCycleRun(getTenantId(req), req.body || {}, getActor(req).email)
  )
);
paydeskPayrollRouter.get(
  "/reports/labor-cost",
  handle(async (req) =>
    PaydeskPayrollService.getLaborCostReport(
      getTenantId(req),
      req.query.year ? Number(req.query.year) : undefined,
      req.query.months ? Number(req.query.months) : undefined
    )
  )
);
paydeskPayrollRouter.get(
  "/cost-centers",
  handle(async (req) => PaydeskPayrollService.listCostCenters(getTenantId(req)))
);
paydeskPayrollRouter.post(
  "/cost-centers",
  handle(async (req) => PaydeskPayrollService.createCostCenter(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.get(
  "/gl-mapping",
  handle(async (req) => PaydeskPayrollService.getGlMappings(getTenantId(req)))
);
paydeskPayrollRouter.put(
  "/gl-mapping",
  handle(async (req) => PaydeskPayrollService.updateGlMappings(getTenantId(req), req.body || {}))
);
paydeskPayrollRouter.get(
  "/guardrails",
  handle(async (req) => PaydeskPayrollService.getGuardrails(getTenantId(req)))
);
paydeskPayrollRouter.put(
  "/guardrails",
  handle(async (req) => {
    const body = req.body || {};
    const touchesTenantSecurity = GUARDRAIL_SECURITY_FIELDS.some(
      (field) => Object.prototype.hasOwnProperty.call(body, field) && body[field] !== undefined
    );
    if (touchesTenantSecurity && !isWorkspaceSecurityAdmin(req)) {
      throw Object.assign(
        new Error(
          "Forbidden: Only Workspace Administrators or Owners can modify tenant-wide security settings (2FA, SSO, idle logout, API keys)."
        ),
        { status: 403 }
      );
    }
    const actor = getActor(req);
    return PaydeskPayrollService.updateGuardrails(getTenantId(req), body, {
      id: actor.id,
      email: actor.email,
    });
  })
);
paydeskPayrollRouter.get(
  "/notifications/preferences",
  handle(async (req) =>
    PaydeskPayrollService.getNotificationPreferences(getTenantId(req), getActor(req).id)
  )
);
paydeskPayrollRouter.put(
  "/notifications/preferences",
  handle(async (req) =>
    PaydeskPayrollService.updateNotificationPreferences(getTenantId(req), getActor(req).id, req.body || {})
  )
);

// ---------------------------------------------------------------------------
// Mounted Aliases: /api/v1/search & /api/search
// ---------------------------------------------------------------------------
export const paydeskSearchRouter = Router();
paydeskSearchRouter.use(requireAuth, resolveTenantContext);
paydeskSearchRouter.get(
  ["/global", "/"],
  handle(async (req) => {
    const tenantId = getTenantId(req);
    const actor = await resolveGlobalSearchActor(req, tenantId);
    return PaydeskPayrollService.globalSearch(
      tenantId,
      String(req.query.q || ""),
      req.query.category ? String(req.query.category) : undefined,
      actor
    );
  })
);

// ---------------------------------------------------------------------------
// Mounted Aliases: /api/v1/me/notifications/preferences & /api/me/notifications/preferences
// ---------------------------------------------------------------------------
export const paydeskNotificationPreferencesRouter = Router();
paydeskNotificationPreferencesRouter.use(requireAuth, resolveTenantContext);
paydeskNotificationPreferencesRouter.get(
  "/",
  handle(async (req) =>
    PaydeskPayrollService.getNotificationPreferences(getTenantId(req), getActor(req).id)
  )
);
paydeskNotificationPreferencesRouter.put(
  "/",
  handle(async (req) =>
    PaydeskPayrollService.updateNotificationPreferences(getTenantId(req), getActor(req).id, req.body || {})
  )
);
