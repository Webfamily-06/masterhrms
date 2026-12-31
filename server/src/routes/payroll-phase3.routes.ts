import { Router, Response } from "express";
import { getTenantDb } from "../context/tenant-context";
import { AuthRequest } from "../middleware/auth";
import { matchesPermissionCode } from "../lib/permission-matcher";
import {
  PayrollPhase3Error,
  getAutoPilotConfigAndState,
  updateAutoPilotConfig,
  evaluateAutoPilotRun,
  cancelAutoPilotWindow,
  deltaRecalcEmployeePayslip,
  listRunDeltas,
  getTenantFbpConfig,
  updateTenantFbpConfig,
  listTenantFbpDeclarationsAndClaims,
  reviewFbpClaim,
  getEmployeeFbpDashboard,
  saveEmployeeFbpDeclaration,
  submitEmployeeFbpClaim,
  getEmployeeBankSplits,
  saveEmployeeBankSplits,
  validateBankSplits,
  computePaycheckSplitPreview,
  toPublicBankSplit,
} from "../services/payroll-phase3.service";

const HR_PAYROLL_ADMIN_ROLES = [
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "owner",
  "admin",
  "company_admin",
  "hr_admin",
  "hr_manager",
  "hr",
  "finance_admin",
  "finance_manager",
  "payroll_admin",
  "payroll_manager",
  "payroll_officer",
  "workspace admin",
  "tenant admin",
  "company admin",
  "hr admin",
  "hr manager",
];

function requirePhase3PayrollAdmin(req: AuthRequest, res: Response, next: any) {
  const user = req.user;
  if (!user) return res.status(401).json({ error: "Authentication required." });
  const isGet = req.method.toUpperCase() === "GET" || req.method.toUpperCase() === "HEAD";
  const denied = (user.deniedPermissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
  const granted = (user.permissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
  const requiredCodes = isGet
    ? ["hrm.payroll.view", "hrm.payroll.manage", "hrm.payroll", "payroll.manage"]
    : ["hrm.payroll.manage", "hrm.payroll.run", "hrm.payroll.approve", "hrm.payroll", "payroll.manage"];

  if (
    denied.length > 0 &&
    (denied.includes("*") ||
      denied.includes("hrm.*") ||
      denied.includes("hrm.payroll") ||
      denied.includes("hrm.payroll.*") ||
      requiredCodes.some((c) => matchesPermissionCode(c, denied)))
  ) {
    return res.status(403).json({ error: "Forbidden: Payroll permission is explicitly denied." });
  }

  if (granted.length > 0 && requiredCodes.some((c) => matchesPermissionCode(c, granted))) {
    return next();
  }

  const roles = [
    ...(user.roles || []),
    String((user as any).workspaceRole || ""),
  ].map((r) => String(r).toLowerCase().trim());
  if (roles.some((r) => HR_PAYROLL_ADMIN_ROLES.includes(r))) return next();
  return res.status(403).json({ error: "Forbidden: HR or Payroll Admin role required." });
}

function handleError(res: Response, err: any) {
  if (err instanceof PayrollPhase3Error) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  const status = Number(err?.statusCode) || 500;
  return res.status(status).json({ error: err?.message || "Internal server error" });
}

async function resolveCurrentEmployeeForMe(req: AuthRequest) {
  const tenantId = req.user?.tenantId;
  const userId = req.user?.userId;
  if (!tenantId || !userId) return null;

  const db = getTenantDb();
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

export const hrPayrollPhase3Router = Router();
hrPayrollPhase3Router.use(requirePhase3PayrollAdmin);

/**
 * GET /autopilot/config — Read AutoPilot config & 24h safety window state
 */
hrPayrollPhase3Router.get("/autopilot/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const data = await getAutoPilotConfigAndState(tenantId);
    return res.json(data);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * PUT /autopilot/config — Update AutoPilot configuration
 */
hrPayrollPhase3Router.put("/autopilot/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const data = await updateAutoPilotConfig(tenantId, req.body || {}, {
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
    });
    return res.json(data);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * POST /autopilot/evaluate — Evaluate variance + liquidity & schedule 24h safety window
 */
hrPayrollPhase3Router.post("/autopilot/evaluate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const { runId, periodMonth, periodYear, dryRun } = req.body || {};
    const result = await evaluateAutoPilotRun(
      tenantId,
      {
        runId: runId ? String(runId) : undefined,
        periodMonth: periodMonth !== undefined ? Number(periodMonth) : undefined,
        periodYear: periodYear !== undefined ? Number(periodYear) : undefined,
        dryRun: Boolean(dryRun),
      },
      { actorId: req.user?.userId, actorEmail: req.user?.email }
    );
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * POST /autopilot/cancel — Immediate 1-click halt during the 24-hour safety window
 */
hrPayrollPhase3Router.post("/autopilot/cancel", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const { runId, reason } = req.body || {};
    const result = await cancelAutoPilotWindow(
      tenantId,
      {
        runId: runId ? String(runId) : undefined,
        reason: reason ? String(reason) : undefined,
      },
      { actorId: req.user?.userId, actorEmail: req.user?.email }
    );
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * POST /runs/:runId/delta-recalc — Single-employee post-cutoff delta recalculation
 */
hrPayrollPhase3Router.post("/runs/:runId/delta-recalc", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const { employeeId, reason, overrides } = req.body || {};
    const result = await deltaRecalcEmployeePayslip(
      tenantId,
      req.params.runId,
      {
        employeeId: String(employeeId || ""),
        reason: reason ? String(reason) : undefined,
        overrides: overrides || req.body?.adjustments || {},
      },
      { actorId: req.user?.userId, actorEmail: req.user?.email }
    );
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * GET /runs/:runId/deltas — Audit trail of all post-cutoff delta recalculations for a run
 */
hrPayrollPhase3Router.get("/runs/:runId/deltas", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const data = await listRunDeltas(tenantId, req.params.runId);
    return res.json(data);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * GET /fbp/config — Read tenant FBP components & envelope configuration
 */
hrPayrollPhase3Router.get("/fbp/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const fy = req.query.financialYear ? String(req.query.financialYear) : undefined;
    const data = await listTenantFbpDeclarationsAndClaims(tenantId, { financialYear: fy });
    return res.json({
      financialYear: data.financialYear,
      config: data.config,
      summary: data.summary,
    });
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * PUT /fbp/config — Configure tenant FBP components, annual caps, and tax-exempt ceilings
 */
hrPayrollPhase3Router.put("/fbp/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const config = await updateTenantFbpConfig(tenantId, req.body || {}, {
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
    });
    return res.json({ config });
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * GET /fbp/declarations — List tenant employee FBP declarations
 */
hrPayrollPhase3Router.get("/fbp/declarations", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const fy = req.query.financialYear ? String(req.query.financialYear) : undefined;
    const data = await listTenantFbpDeclarationsAndClaims(tenantId, { financialYear: fy });
    return res.json({
      financialYear: data.financialYear,
      declarations: data.declarations,
      summary: data.summary,
    });
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * GET /fbp/claims — List employee FBP claims for HR review
 */
hrPayrollPhase3Router.get("/fbp/claims", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const fy = req.query.financialYear ? String(req.query.financialYear) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;
    const employeeId = req.query.employeeId ? String(req.query.employeeId) : undefined;
    const data = await listTenantFbpDeclarationsAndClaims(tenantId, {
      financialYear: fy,
      status,
      employeeId,
    });
    return res.json({
      financialYear: data.financialYear,
      claims: data.claims,
      summary: data.summary,
    });
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * PATCH /fbp/claims/:id — Approve or reject an employee FBP claim
 */
hrPayrollPhase3Router.patch("/fbp/claims/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const { status, approvedAmount, reviewNotes, financialYear } = req.body || {};
    const result = await reviewFbpClaim(
      tenantId,
      req.params.id,
      {
        status,
        approvedAmount: approvedAmount !== undefined ? Number(approvedAmount) : undefined,
        reviewNotes: reviewNotes ? String(reviewNotes) : undefined,
        financialYear: financialYear ? String(financialYear) : undefined,
      },
      { actorId: req.user?.userId, actorEmail: req.user?.email }
    );
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * GET /bank-splits/:employeeId — HR read view of employee multi-bank paycheck splits (masked account numbers!)
 */
hrPayrollPhase3Router.get("/bank-splits/:employeeId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const db = getTenantDb();
    const employee = await db.employee.findFirst({
      where: { id: req.params.employeeId, tenantId },
    });
    if (!employee) return res.status(404).json({ error: "Employee not found" });

    const data = await getEmployeeBankSplits(tenantId, employee);
    return res.json(data);
  } catch (err) {
    return handleError(res, err);
  }
});

// =========================================================================
// EMPLOYEE SELF-SERVICE PHASE 3 ROUTER (/api/v1/me/payroll/phase3/*)
// =========================================================================

export const mePayrollPhase3Router = Router();

/**
 * GET /fbp — Employee FBP envelope, active declaration, remaining balance & claims (strictly self-scoped)
 */
mePayrollPhase3Router.get("/fbp", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const employee = await resolveCurrentEmployeeForMe(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const fy = req.query.financialYear ? String(req.query.financialYear) : undefined;
    const data = await getEmployeeFbpDashboard(tenantId, employee, fy);
    return res.json(data);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * PUT /fbp/declaration — Save/update employee annual FBP declaration (strict cap & envelope validation)
 */
mePayrollPhase3Router.put("/fbp/declaration", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const employee = await resolveCurrentEmployeeForMe(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const data = await saveEmployeeFbpDeclaration(
      tenantId,
      employee,
      {
        financialYear: req.body?.financialYear ? String(req.body.financialYear) : undefined,
        allocations: Array.isArray(req.body?.allocations) ? req.body.allocations : [],
      },
      { actorId: req.user?.userId, actorEmail: req.user?.email }
    );
    return res.json(data);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * POST /fbp/claims — Submit monthly FBP reimbursement claim against declared balance
 */
mePayrollPhase3Router.post("/fbp/claims", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const employee = await resolveCurrentEmployeeForMe(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const result = await submitEmployeeFbpClaim(
      tenantId,
      employee,
      req.body || {},
      { actorId: req.user?.userId, actorEmail: req.user?.email }
    );
    return res.status(201).json(result);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * GET /bank-splits — Read own multi-bank paycheck split configuration (masked account numbers!)
 */
mePayrollPhase3Router.get("/bank-splits", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const employee = await resolveCurrentEmployeeForMe(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const data = await getEmployeeBankSplits(tenantId, employee);
    return res.json(data);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * PUT /bank-splits — Save/update own multi-bank paycheck split (max 3 accounts, strict IFSC & split validation)
 */
mePayrollPhase3Router.put("/bank-splits", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const employee = await resolveCurrentEmployeeForMe(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const splits = Array.isArray(req.body?.splits) ? req.body.splits : [];
    const data = await saveEmployeeBankSplits(tenantId, employee, splits, {
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
    });
    return res.json(data);
  } catch (err) {
    return handleError(res, err);
  }
});

/**
 * POST /bank-splits/preview — Live paycheck split payout calculation preview
 */
mePayrollPhase3Router.post("/bank-splits/preview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const netPay = Number(req.body?.netPay);
    if (!Number.isFinite(netPay) || netPay < 0) {
      return res.status(400).json({ error: "netPay must be a non-negative number." });
    }
    const splits = Array.isArray(req.body?.splits) ? req.body.splits : [];
    const validated = validateBankSplits(splits, undefined, { allowMasked: true });
    const preview = computePaycheckSplitPreview(netPay, validated.map(toPublicBankSplit));
    return res.json({ preview });
  } catch (err) {
    return handleError(res, err);
  }
});
