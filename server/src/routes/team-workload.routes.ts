import { Router, Response, NextFunction } from "express";
import { TeamWorkloadService } from "../services/team-workload.service";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireCoreModule } from "../middleware/entitlements";
import { isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";

export const teamWorkloadRouter = Router();

function requireWorkloadManager(req: AuthRequest, res: Response, next: NextFunction) {
  if (isHrOrAdminUser(req, ["project.dashboard.view", "project.projects.manage", "hrm.timesheets.manage"])) {
    return next();
  }
  const wsRole = String(req.user?.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
  const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  if (
    roles.some((r) =>
      [
        "manager",
        "projectmanager",
        "operationsmanager",
        "teamlead",
        "departmenthead",
        "reportingmanager",
        "hr",
        "hradmin",
        "hrmanager",
      ].includes(r)
    ) ||
    wsRole.includes("manager") ||
    wsRole.includes("admin") ||
    wsRole.includes("lead") ||
    wsRole.includes("hr")
  ) {
    return next();
  }
  return res.status(403).json({
    error: "Forbidden: Manager, HR, or Admin privileges are required to view team workload.",
    code: "WORKLOAD_MANAGER_REQUIRED",
  });
}

teamWorkloadRouter.use(requireAuth, resolveTenantContext as any, requireCoreModule("projects") as any);

/**
 * GET /api/team-workload/summary
 * Aggregated team workload with task & timesheet utilization
 */
teamWorkloadRouter.get("/summary", requireWorkloadManager, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { departmentId, startDate, endDate } = req.query;

    const summary = await TeamWorkloadService.getWorkloadSummary(tenantId, {
      departmentId: departmentId ? String(departmentId) : undefined,
      startDate: startDate ? new Date(String(startDate)) : undefined,
      endDate: endDate ? new Date(String(endDate)) : undefined,
    });

    return res.json({ summary });
  } catch (err: any) {
    console.error("[team-workload:summary] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load team workload summary." });
  }
});

/**
 * GET /api/team-workload/matrix
 * Leave-adjusted Mon–Sun weekday capacity matrix per employee
 */
teamWorkloadRouter.get("/matrix", requireWorkloadManager, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { weekStartDate, departmentId, standardDailyHours } = req.query;

    let parsedDailyHours: number | undefined;
    if (standardDailyHours !== undefined && String(standardDailyHours).trim() !== "") {
      parsedDailyHours = Number(standardDailyHours);
      if (!Number.isFinite(parsedDailyHours) || parsedDailyHours <= 0 || parsedDailyHours > 24) {
        return res.status(400).json({
          error: "standardDailyHours must be a number greater than 0 and at most 24.",
        });
      }
    }

    const matrix = await TeamWorkloadService.getWeekdayCapacityMatrix(tenantId, {
      weekStartDate: weekStartDate ? String(weekStartDate) : undefined,
      departmentId: departmentId ? String(departmentId) : undefined,
      standardDailyHours: parsedDailyHours,
    });

    return res.json({ matrix });
  } catch (err: any) {
    if (err?.message === "Invalid weekStartDate parameter.") {
      return res.status(400).json({ error: err.message });
    }
    console.error("[team-workload:matrix] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load weekday capacity matrix." });
  }
});

/**
 * GET /api/team-workload/rebalance
 * Automated rebalancing suggestions pairing overloaded (>100%) and underutilized (<75%) same-department peers
 */
teamWorkloadRouter.get("/rebalance", requireWorkloadManager, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { weekStartDate, departmentId, standardDailyHours } = req.query;

    let parsedDailyHours: number | undefined;
    if (standardDailyHours !== undefined && String(standardDailyHours).trim() !== "") {
      parsedDailyHours = Number(standardDailyHours);
      if (!Number.isFinite(parsedDailyHours) || parsedDailyHours <= 0 || parsedDailyHours > 24) {
        return res.status(400).json({
          error: "standardDailyHours must be a number greater than 0 and at most 24.",
        });
      }
    }

    const rebalance = await TeamWorkloadService.getRebalancingSuggestions(tenantId, {
      weekStartDate: weekStartDate ? String(weekStartDate) : undefined,
      departmentId: departmentId ? String(departmentId) : undefined,
      standardDailyHours: parsedDailyHours,
    });

    return res.json({ rebalance, suggestions: rebalance.suggestions });
  } catch (err: any) {
    if (err?.message === "Invalid weekStartDate parameter.") {
      return res.status(400).json({ error: err.message });
    }
    console.error("[team-workload:rebalance] error:", err);
    return res.status(500).json({ error: err.message || "Failed to compute rebalancing suggestions." });
  }
});

/**
 * GET /api/team-workload/employee/:employeeId
 * Specific employee workload details
 */
teamWorkloadRouter.get("/employee/:employeeId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const workload = await TeamWorkloadService.getEmployeeWorkload(tenantId, req.params.employeeId);

    if (!workload) {
      return res.status(404).json({ error: "Employee workload not found." });
    }

    return res.json({ workload });
  } catch (err: any) {
    console.error("[team-workload:employee] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load employee workload." });
  }
});
