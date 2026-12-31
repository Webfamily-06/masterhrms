import { Router, Response, NextFunction } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireEntitlement } from "../middleware/entitlements";
import { AiBusinessAdvisorService } from "../services/ai-business-advisor.service";
import { isSuperAdminUser, isTenantAdminRole, isWorkspaceAdminUser } from "../lib/super-audit";

export const aiBusinessAdvisorRouter = Router();

const ADVISOR_WORKSPACE_ADMIN_ROLES = new Set([
  "super_admin",
  "platform_admin",
  "tenant_admin",
  "workspace_admin",
  "company_admin",
  "owner",
  "admin",
]);

const ADVISOR_EXECUTIVE_ROLES = new Set([
  ...ADVISOR_WORKSPACE_ADMIN_ROLES,
  "executive",
  "ceo",
  "cfo",
  "coo",
  "cto",
  "director",
  "finance_admin",
  "finance_director",
  "finance_manager",
  "hr_admin",
  "hr_director",
]);

const ADVISOR_EXECUTIVE_PERMISSIONS = new Set([
  "*",
  "admin",
  "admin.*",
  "analytics.view",
  "analytics.manage",
  "ai.advisor.view",
  "ai.advisor.manage",
  "smart_dashboard.view",
  "dashboard.executive",
]);

function collectNormalizedRoles(req: AuthRequest): string[] {
  const raw: string[] = [];
  if (Array.isArray(req.user?.roles)) raw.push(...req.user.roles);
  if ((req.user as any)?.role) raw.push(String((req.user as any).role));
  if (req.user?.workspaceRole) {
    const ws = String(req.user.workspaceRole).trim().toLowerCase();
    raw.push(ws, ws.replace(/[\s-]+/g, "_"));
  }
  return Array.from(new Set(raw.map((r) => String(r).trim().toLowerCase()).filter(Boolean)));
}

function isAdvisorWorkspaceAdmin(req: AuthRequest): boolean {
  if (!req.user) return false;
  if (isSuperAdminUser(req) || isWorkspaceAdminUser(req) || isTenantAdminRole(req.user.roles)) {
    return true;
  }
  const roles = collectNormalizedRoles(req);
  return roles.some((r) => ADVISOR_WORKSPACE_ADMIN_ROLES.has(r));
}

function requireAdvisorExecutiveAccess(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }
  if (isSuperAdminUser(req)) {
    return next();
  }
  const denied = Array.isArray(req.user.deniedPermissions)
    ? req.user.deniedPermissions.map((p) => String(p).trim().toLowerCase())
    : [];
  if (denied.includes("*") || denied.includes("ai.advisor.view") || denied.includes("ai.advisor.*")) {
    return res.status(403).json({
      success: false,
      error: "Forbidden: Access to AI Business Advisor is explicitly denied for this account.",
      code: "ADVISOR_ACCESS_DENIED",
    });
  }
  if (isAdvisorWorkspaceAdmin(req)) {
    return next();
  }
  const roles = collectNormalizedRoles(req);
  const perms = Array.isArray(req.user.permissions)
    ? req.user.permissions.map((p) => String(p).trim().toLowerCase())
    : [];
  const hasRoleAccess = roles.some((r) => ADVISOR_EXECUTIVE_ROLES.has(r));
  const hasPermAccess = perms.some((p) => ADVISOR_EXECUTIVE_PERMISSIONS.has(p));
  if (!hasRoleAccess && !hasPermAccess) {
    return res.status(403).json({
      success: false,
      error: "Forbidden: Workspace Admin or Executive Analytics role required to access AI Business Advisor.",
      code: "ADVISOR_EXECUTIVE_REQUIRED",
    });
  }
  return next();
}

function requireAdvisorAdminConfig(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }
  const denied = Array.isArray(req.user.deniedPermissions)
    ? req.user.deniedPermissions.map((p) => String(p).trim().toLowerCase())
    : [];
  if (!isSuperAdminUser(req) && (denied.includes("*") || denied.includes("ai.advisor.manage") || denied.includes("ai.settings.manage"))) {
    return res.status(403).json({
      success: false,
      error: "Forbidden: Modifying AI Business Advisor settings is denied for this account.",
      code: "WORKSPACE_ADMIN_REQUIRED",
    });
  }
  if (!isAdvisorWorkspaceAdmin(req)) {
    return res.status(403).json({
      success: false,
      error: "Forbidden: Only Workspace Administrators or Owners may modify AI Business Advisor configuration.",
      code: "WORKSPACE_ADMIN_REQUIRED",
    });
  }
  return next();
}

// Guard with Authentication, Tenant Context, Add-on Entitlement & Executive RBAC
aiBusinessAdvisorRouter.use(
  requireAuth,
  resolveTenantContext,
  requireEntitlement("ai-business-advisor"),
  requireAdvisorExecutiveAccess
);

// GET /api/ai-business-advisor/dashboard
aiBusinessAdvisorRouter.get("/dashboard", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const date = req.query.date as string | undefined;
    const data = await AiBusinessAdvisorService.getOrGenerateDailyAnalysis(tenantId, date, false);
    return res.json({ success: true, data });
  } catch (error: any) {
    console.error("AI Advisor Dashboard Error:", error);
    return res.status(500).json({ error: error.message || "Failed to load advisor dashboard" });
  }
});

// POST /api/ai-business-advisor/generate - "Generate Now" action
aiBusinessAdvisorRouter.post("/generate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const force = req.body?.force === true;
    const date = req.body?.date as string | undefined;
    const data = await AiBusinessAdvisorService.getOrGenerateDailyAnalysis(tenantId, date, force || true);
    return res.json({ success: true, data, message: "Fresh AI Business Analysis generated successfully." });
  } catch (error: any) {
    console.error("AI Advisor Generate Error:", error);
    return res.status(500).json({ error: error.message || "Failed to generate AI analysis" });
  }
});

// POST /api/ai-business-advisor/insights/:id/dismiss
aiBusinessAdvisorRouter.post("/insights/:id/dismiss", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const { id } = req.params;
    const date = req.body?.date as string | undefined;
    const data = await AiBusinessAdvisorService.dismissInsight(tenantId, id, date);
    return res.json({ success: true, data, message: "Insight dismissed." });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to dismiss insight" });
  }
});

// POST /api/ai-business-advisor/recommendations/:id/status
aiBusinessAdvisorRouter.post("/recommendations/:id/status", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const { id } = req.params;
    const status = req.body?.status as "completed" | "dismissed";
    const date = req.body?.date as string | undefined;
    if (!status || !["completed", "dismissed"].includes(status)) {
      return res.status(400).json({ error: "Invalid status: must be 'completed' or 'dismissed'" });
    }
    const data = await AiBusinessAdvisorService.updateRecommendationStatus(tenantId, id, status, date);
    return res.json({ success: true, data, message: `Recommendation marked as ${status}.` });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to update recommendation" });
  }
});

// POST /api/ai-business-advisor/alerts/:id/resolve
aiBusinessAdvisorRouter.post("/alerts/:id/resolve", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const { id } = req.params;
    const date = req.body?.date as string | undefined;
    const data = await AiBusinessAdvisorService.resolveAlert(tenantId, id, date);
    return res.json({ success: true, data, message: "Alert resolved." });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to resolve alert" });
  }
});

// GET /api/ai-business-advisor/config
aiBusinessAdvisorRouter.get("/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const config = await AiBusinessAdvisorService.getConfig(tenantId);
    return res.json({ success: true, config });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to fetch AI configuration" });
  }
});

// POST /api/ai-business-advisor/config — restricted strictly to Workspace Admin / Owner
aiBusinessAdvisorRouter.post("/config", requireAdvisorAdminConfig, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req as any).tenantId || "default";
    const { provider, model, apiKey, retentionDays } = req.body;
    await AiBusinessAdvisorService.saveConfig(tenantId, { provider, model, apiKey, retentionDays });
    return res.json({ success: true, message: "AI Business Advisor settings updated." });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to save AI configuration" });
  }
});
