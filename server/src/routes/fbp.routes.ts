import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import {
  isPayrollOrFinanceActor,
  requirePayrollFinanceGuard,
  resolveActorEmployee,
} from "../middleware/domain-rbac.middleware";
import { FbpService, STANDARD_FBP_COMPONENTS } from "../services/fbp.service";
import { normalizeFinancialYear } from "../utils/financial-year";

export const fbpRouter = Router();
fbpRouter.use(requireAuth, resolveTenantContext);
const fbpService = new FbpService(prisma as any);

async function resolveAuthorizedFbpEmployeeId(
  req: AuthRequest,
  res: Response,
  requestedEmployeeId?: string
): Promise<string | null> {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    res.status(400).json({ error: "Tenant context is required." });
    return null;
  }
  const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
  const actorEmployeeId = actorEmp?.id || (req.user as any)?.employeeId || null;
  const isHrPayroll = isPayrollOrFinanceActor(req, ["hrm.payroll", "hrm.fbp"]);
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
fbpRouter.get("/window-status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const requested = req.query.employeeId ? String(req.query.employeeId) : undefined;
    const isHrPayroll = isPayrollOrFinanceActor(req, ["hrm.payroll", "hrm.fbp"]);
    const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
    const actorEmployeeId = actorEmp?.id || (req.user as any)?.employeeId || undefined;

    if (requested && requested !== actorEmployeeId && !isHrPayroll) {
      return res.status(403).json({
        error: "Forbidden: You can only check your own FBP window status.",
        code: "FBP_IDOR_FORBIDDEN",
      });
    }

    const employeeId = isHrPayroll ? requested || actorEmployeeId : actorEmployeeId;
    const status = await fbpService.checkWindowStatus(tenantId, employeeId);
    return res.json(status);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to check window status." });
  }
});

// GET /api/fbp/components (List standard flexible benefit plan components and caps)
fbpRouter.get("/components", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    return res.json({
      success: true,
      components: STANDARD_FBP_COMPONENTS,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to get FBP components." });
  }
});

// GET /api/fbp/pool (Get employee's allocated annual FBP pool)
fbpRouter.get("/pool", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const employeeId = await resolveAuthorizedFbpEmployeeId(req, res, req.query.employeeId as string | undefined);
    if (!employeeId) return;

    const pool = await fbpService.getEmployeeFbpAllowancePool(tenantId, employeeId);
    return res.json({
      success: true,
      employeeId,
      allocatedFbpAnnualPool: pool,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch FBP pool." });
  }
});

// GET /api/fbp/my-declaration (Get current employee declaration for financial year)
fbpRouter.get("/my-declaration", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const employeeId = await resolveAuthorizedFbpEmployeeId(req, res, req.query.employeeId as string | undefined);
    if (!employeeId) return;
    const financialYear = normalizeFinancialYear(req.query.financialYear as string);

    const declaration = await fbpService.getDeclaration(tenantId, employeeId, financialYear);
    const pool = await fbpService.getEmployeeFbpAllowancePool(tenantId, employeeId);
    const windowStatus = await fbpService.checkWindowStatus(tenantId, employeeId);

    return res.json({
      success: true,
      declaration,
      allocatedFbpAnnualPool: pool,
      windowStatus,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to retrieve FBP declaration." });
  }
});

// POST /api/fbp/declarations (Save draft or submit FBP declaration)
fbpRouter.post("/declarations", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const employeeId = await resolveAuthorizedFbpEmployeeId(req, res, req.body?.employeeId);
    if (!employeeId) return;
    const { financialYear: rawFY, items = [], submitImmediately = false } = req.body;
    const financialYear = normalizeFinancialYear(rawFY);

    const declaration = await fbpService.saveDeclaration(
      tenantId,
      employeeId,
      financialYear,
      items,
      submitImmediately
    );

    return res.status(201).json({
      success: true,
      message: submitImmediately
        ? "FBP declaration submitted successfully for HR approval!"
        : "FBP declaration draft saved successfully.",
      declaration,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to save FBP declaration." });
  }
});

// GET /api/fbp/admin/declarations (List all employee declarations for HR/Payroll Admin only)
fbpRouter.get(
  "/admin/declarations",
  requireAuth,
  requirePayrollFinanceGuard({
    allowedPermissions: ["hrm.payroll", "hrm.fbp"],
    deniedMessage: "Forbidden: HR or Payroll Administrator privileges are required to view all FBP declarations.",
  }),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

      const { financialYear, status } = req.query;

      const declarations = await fbpService.listDeclarations(
        tenantId,
        financialYear ? String(financialYear) : undefined,
        status ? String(status) : undefined
      );

      return res.json({
        success: true,
        count: declarations.length,
        declarations,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to list FBP declarations." });
    }
  }
);

// PATCH /api/fbp/admin/declarations/:id/approve (HR/Payroll Admin approves declaration; blocks self-approval)
fbpRouter.patch(
  "/admin/declarations/:id/approve",
  requireAuth,
  requirePayrollFinanceGuard({
    allowedPermissions: ["hrm.payroll", "hrm.fbp"],
    deniedMessage: "Forbidden: HR or Payroll Administrator privileges are required to approve FBP declarations.",
  }),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

      const { id } = req.params;
      const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      if (actorEmp) {
        const existingDecl = await (prisma as any).fbpDeclaration?.findFirst?.({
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

      const approverName = (req.user as any)?.email || "HR Admin";
      const updated = await fbpService.approveDeclaration(tenantId, id, approverName);

      return res.json({
        success: true,
        message: "FBP declaration approved.",
        declaration: updated,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to approve FBP declaration." });
    }
  }
);
