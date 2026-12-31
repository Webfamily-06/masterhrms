import { Router, Response, NextFunction } from "express";
import { TeamWorkloadService } from "../services/team-workload.service";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireCoreModule } from "../middleware/entitlements";
import { isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";
import { prisma } from "../prisma";

export const teamWorkloadRouter = Router();

const WORKLOAD_HR_PERMS = ["project.dashboard.view", "project.projects.manage", "hrm.timesheets.manage"];

async function resolveWorkloadAllowedEmployeeIds(
  req: AuthRequest,
  tenantId: string
): Promise<string[] | null> {
  if (isHrOrAdminUser(req, WORKLOAD_HR_PERMS)) {
    return null; // Tenant-wide HR/Admin visibility
  }
  const userId = req.user?.userId || (req.user as any)?.id;
  if (!userId) return [];
  const callerEmp = await prisma.employee.findFirst({
    where: { tenantId, userId },
    select: { id: true },
  });
  if (!callerEmp) return [];
  const reports = await prisma.employee.findMany({
    where: { tenantId, managerId: callerEmp.id },
    select: { id: true },
    take: 500,
  });
  return Array.from(new Set([callerEmp.id, ...reports.map((r: any) => r.id)]));
}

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

    const allowedIds = await resolveWorkloadAllowedEmployeeIds(req, tenantId);
    if (allowedIds !== null) {
      const allowedSet = new Set(allowedIds);
      const filtered = (summary.workloads || []).filter((w: any) => allowedSet.has(w.employeeId));
      const totalAssignedTasks = filtered.reduce((s: number, w: any) => s + Number(w.assignedTasksCount || 0), 0);
      const totalLoggedHours = Number(filtered.reduce((s: number, w: any) => s + Number(w.loggedHours || 0), 0).toFixed(1));
      const overAllocatedCount = filtered.filter((w: any) => w.isOverAllocated).length;
      const averageUtilizationRate =
        filtered.length > 0
          ? Number((filtered.reduce((s: number, w: any) => s + Number(w.utilizationRate || 0), 0) / filtered.length).toFixed(1))
          : 0;
      return res.json({
        summary: {
          ...summary,
          totalEmployees: filtered.length,
          totalAssignedTasks,
          totalLoggedHours,
          overAllocatedCount,
          averageUtilizationRate,
          workloads: filtered,
        },
      });
    }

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

    const allowedIds = await resolveWorkloadAllowedEmployeeIds(req, tenantId);
    if (allowedIds !== null) {
      const allowedSet = new Set(allowedIds);
      const filtered = (matrix.employees || []).filter((e: any) => allowedSet.has(e.employeeId));
      const totalAllocatedHours = Number(filtered.reduce((s: number, e: any) => s + Number(e.totalAllocatedHours || 0), 0).toFixed(1));
      const totalAvailableHours = Number(filtered.reduce((s: number, e: any) => s + Number(e.totalAvailableHours || 0), 0).toFixed(1));
      return res.json({
        matrix: {
          ...matrix,
          totalEmployees: filtered.length,
          overAllocatedCount: filtered.filter((e: any) => e.overAllocated).length,
          totalAllocatedHours,
          totalAvailableHours,
          averageUtilizationRate:
            filtered.length > 0
              ? Number((filtered.reduce((s: number, e: any) => s + Number(e.utilizationRate || 0), 0) / filtered.length).toFixed(1))
              : 0,
          employees: filtered,
        },
      });
    }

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

    const allowedIds = await resolveWorkloadAllowedEmployeeIds(req, tenantId);
    if (allowedIds !== null) {
      const allowedSet = new Set(allowedIds);
      const filteredSuggestions = (rebalance.suggestions || []).filter(
        (s: any) => allowedSet.has(s.fromEmployeeId) && allowedSet.has(s.toEmployeeId)
      );
      return res.json({
        rebalance: { ...rebalance, suggestions: filteredSuggestions },
        suggestions: filteredSuggestions,
      });
    }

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
 * Specific employee workload details (P5-MGR08-001: HR/Admin, self, or direct manager only)
 */
teamWorkloadRouter.get("/employee/:employeeId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const targetEmployeeId = String(req.params.employeeId);

    const allowedIds = await resolveWorkloadAllowedEmployeeIds(req, tenantId);
    if (allowedIds !== null && !allowedIds.includes(targetEmployeeId)) {
      return res.status(403).json({
        error: "Forbidden: You can only view workload details for yourself or your direct reports.",
        code: "WORKLOAD_SCOPE_FORBIDDEN",
      });
    }

    const workload = await TeamWorkloadService.getEmployeeWorkload(tenantId, targetEmployeeId);

    if (!workload) {
      return res.status(404).json({ error: "Employee workload not found." });
    }

    return res.json({ workload });
  } catch (err: any) {
    console.error("[team-workload:employee] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load employee workload." });
  }
});
