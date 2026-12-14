"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.teamWorkloadRouter = void 0;
const express_1 = require("express");
const team_workload_service_1 = require("../services/team-workload.service");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const tenant_1 = require("../lib/tenant");
exports.teamWorkloadRouter = (0, express_1.Router)();
function requireWorkloadManager(req, res, next) {
    if ((0, hr_rbac_middleware_1.isHrOrAdminUser)(req, ["project.dashboard.view", "project.projects.manage", "hrm.timesheets.manage"])) {
        return next();
    }
    const wsRole = String(req.user?.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
    const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
    if (roles.some((r) => [
        "manager",
        "projectmanager",
        "operationsmanager",
        "teamlead",
        "departmenthead",
        "reportingmanager",
        "hr",
        "hradmin",
        "hrmanager",
    ].includes(r)) ||
        wsRole.includes("manager") ||
        wsRole.includes("admin") ||
        wsRole.includes("lead") ||
        wsRole.includes("hr")) {
        return next();
    }
    return res.status(403).json({
        error: "Forbidden: Manager, HR, or Admin privileges are required to view team workload.",
        code: "WORKLOAD_MANAGER_REQUIRED",
    });
}
exports.teamWorkloadRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("projects"));
/**
 * GET /api/team-workload/summary
 * Aggregated team workload with task & timesheet utilization
 */
exports.teamWorkloadRouter.get("/summary", requireWorkloadManager, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { departmentId, startDate, endDate } = req.query;
        const summary = await team_workload_service_1.TeamWorkloadService.getWorkloadSummary(tenantId, {
            departmentId: departmentId ? String(departmentId) : undefined,
            startDate: startDate ? new Date(String(startDate)) : undefined,
            endDate: endDate ? new Date(String(endDate)) : undefined,
        });
        return res.json({ summary });
    }
    catch (err) {
        console.error("[team-workload:summary] error:", err);
        return res.status(500).json({ error: err.message || "Failed to load team workload summary." });
    }
});
/**
 * GET /api/team-workload/matrix
 * Leave-adjusted Mon–Sun weekday capacity matrix per employee
 */
exports.teamWorkloadRouter.get("/matrix", requireWorkloadManager, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { weekStartDate, departmentId, standardDailyHours } = req.query;
        let parsedDailyHours;
        if (standardDailyHours !== undefined && String(standardDailyHours).trim() !== "") {
            parsedDailyHours = Number(standardDailyHours);
            if (!Number.isFinite(parsedDailyHours) || parsedDailyHours <= 0 || parsedDailyHours > 24) {
                return res.status(400).json({
                    error: "standardDailyHours must be a number greater than 0 and at most 24.",
                });
            }
        }
        const matrix = await team_workload_service_1.TeamWorkloadService.getWeekdayCapacityMatrix(tenantId, {
            weekStartDate: weekStartDate ? String(weekStartDate) : undefined,
            departmentId: departmentId ? String(departmentId) : undefined,
            standardDailyHours: parsedDailyHours,
        });
        return res.json({ matrix });
    }
    catch (err) {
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
exports.teamWorkloadRouter.get("/rebalance", requireWorkloadManager, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { weekStartDate, departmentId, standardDailyHours } = req.query;
        let parsedDailyHours;
        if (standardDailyHours !== undefined && String(standardDailyHours).trim() !== "") {
            parsedDailyHours = Number(standardDailyHours);
            if (!Number.isFinite(parsedDailyHours) || parsedDailyHours <= 0 || parsedDailyHours > 24) {
                return res.status(400).json({
                    error: "standardDailyHours must be a number greater than 0 and at most 24.",
                });
            }
        }
        const rebalance = await team_workload_service_1.TeamWorkloadService.getRebalancingSuggestions(tenantId, {
            weekStartDate: weekStartDate ? String(weekStartDate) : undefined,
            departmentId: departmentId ? String(departmentId) : undefined,
            standardDailyHours: parsedDailyHours,
        });
        return res.json({ rebalance, suggestions: rebalance.suggestions });
    }
    catch (err) {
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
exports.teamWorkloadRouter.get("/employee/:employeeId", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const workload = await team_workload_service_1.TeamWorkloadService.getEmployeeWorkload(tenantId, req.params.employeeId);
        if (!workload) {
            return res.status(404).json({ error: "Employee workload not found." });
        }
        return res.json({ workload });
    }
    catch (err) {
        console.error("[team-workload:employee] error:", err);
        return res.status(500).json({ error: err.message || "Failed to load employee workload." });
    }
});
