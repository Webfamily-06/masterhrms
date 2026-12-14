"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.timeTrackerRouter = void 0;
const express_1 = require("express");
const time_tracker_service_1 = require("../services/time-tracker.service");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const prisma_1 = require("../prisma");
exports.timeTrackerRouter = (0, express_1.Router)();
exports.timeTrackerRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function canTargetOtherEmployeeTimer(req) {
    if ((0, hr_rbac_middleware_1.isHrOrAdminUser)(req, ["hrm.timesheets.manage", "timesheets.approve"]))
        return true;
    const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
    const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase());
    return (wsRole.includes("admin") ||
        wsRole.includes("manager") ||
        roles.some((r) => ["admin", "tenant_admin", "super_admin", "hr_admin", "hr_manager", "manager"].includes(r)));
}
async function resolveScopedTimerEmployeeId(req, res, requestedEmployeeId) {
    const tenantId = req.user?.tenantId || "default";
    let selfEmpId = req.user?.employeeId ? String(req.user.employeeId) : null;
    if (!selfEmpId && req.user?.userId) {
        const emp = await prisma_1.prisma.employee.findFirst({
            where: { tenantId, userId: req.user.userId },
            select: { id: true },
        });
        if (emp)
            selfEmpId = emp.id;
    }
    const trimmedReq = typeof requestedEmployeeId === "string" ? requestedEmployeeId.trim() : "";
    if (trimmedReq && trimmedReq !== selfEmpId && !canTargetOtherEmployeeTimer(req)) {
        res.status(403).json({
            error: "Forbidden: You can only view or control your own active timer.",
            code: "TIMER_SELF_ONLY",
        });
        return { employeeId: null, forbidden: true };
    }
    return { employeeId: trimmedReq || selfEmpId, forbidden: false };
}
/**
 * GET /api/time-tracker/active
 * Get current active timer for logged-in user / employee
 */
exports.timeTrackerRouter.get("/active", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId || "default";
        const { employeeId, forbidden } = await resolveScopedTimerEmployeeId(req, res, req.query.employeeId);
        if (forbidden)
            return;
        if (!employeeId) {
            return res.json({ timer: null });
        }
        const timer = await time_tracker_service_1.TimeTrackerService.getActiveTimer(tenantId, employeeId);
        return res.json({ timer });
    }
    catch (err) {
        console.error("[time-tracker:active] error:", err);
        return res.status(500).json({ error: err.message || "Failed to load active timer." });
    }
});
/**
 * POST /api/time-tracker/start
 * Start active timer
 */
exports.timeTrackerRouter.post("/start", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId || "default";
        const userId = req.user?.userId || req.user?.id || "system";
        const { employeeId, forbidden } = await resolveScopedTimerEmployeeId(req, res, req.body?.employeeId);
        if (forbidden)
            return;
        if (!employeeId) {
            return res.status(400).json({ error: "Employee ID is required to start a timer." });
        }
        const timer = await time_tracker_service_1.TimeTrackerService.startTimer(tenantId, userId, employeeId, {
            projectId: req.body.projectId,
            taskId: req.body.taskId,
            description: req.body.description,
        });
        return res.status(201).json({ timer });
    }
    catch (err) {
        console.error("[time-tracker:start] error:", err);
        return res.status(500).json({ error: err.message || "Failed to start timer." });
    }
});
/**
 * POST /api/time-tracker/stop
 * Stop timer and automatically commit formal Timesheet entry
 */
exports.timeTrackerRouter.post("/stop", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId || "default";
        const { employeeId, forbidden } = await resolveScopedTimerEmployeeId(req, res, req.body?.employeeId);
        if (forbidden)
            return;
        if (!employeeId) {
            return res.status(400).json({ error: "Employee ID is required to stop timer." });
        }
        const result = await time_tracker_service_1.TimeTrackerService.stopTimer(tenantId, employeeId, {
            description: req.body.description,
            reviewNotes: req.body.reviewNotes,
        });
        return res.json(result);
    }
    catch (err) {
        console.error("[time-tracker:stop] error:", err);
        const status = err.message.includes("No active timer") ? 404 : 500;
        return res.status(status).json({ error: err.message || "Failed to stop timer." });
    }
});
/**
 * POST /api/time-tracker/discard
 * Discard active timer without saving timesheet
 */
exports.timeTrackerRouter.post("/discard", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId || "default";
        const { employeeId, forbidden } = await resolveScopedTimerEmployeeId(req, res, req.body?.employeeId);
        if (forbidden)
            return;
        if (!employeeId) {
            return res.status(400).json({ error: "Employee ID is required to discard timer." });
        }
        await time_tracker_service_1.TimeTrackerService.discardTimer(tenantId, employeeId);
        return res.json({ success: true, message: "Timer discarded." });
    }
    catch (err) {
        console.error("[time-tracker:discard] error:", err);
        const status = err.message.includes("No active timer") ? 404 : 500;
        return res.status(status).json({ error: err.message || "Failed to discard timer." });
    }
});
