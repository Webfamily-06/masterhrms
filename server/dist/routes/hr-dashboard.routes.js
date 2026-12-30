"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrDashboardRouter = void 0;
exports.resolveHrDashboardDateWindow = resolveHrDashboardDateWindow;
const express_1 = require("express");
const auth_js_1 = require("../middleware/auth.js");
const tenant_context_middleware_js_1 = require("../middleware/tenant-context.middleware.js");
const hr_rbac_middleware_js_1 = require("../middleware/hr-rbac.middleware.js");
const domain_rbac_middleware_js_1 = require("../middleware/domain-rbac.middleware.js");
const permission_matcher_js_1 = require("../lib/permission-matcher.js");
const prisma_js_1 = require("../prisma.js");
const masterhrms_widgets_service_js_1 = require("../services/masterhrms-widgets.service.js");
const leave_service_js_1 = require("../services/leave.service.js");
const socket_js_1 = require("../socket.js");
exports.hrDashboardRouter = (0, express_1.Router)();
// DEFECT-041: Protect company-wide HR dashboard analytics (payroll totals, all-employee attendance/leaves) from standard employee access
exports.hrDashboardRouter.use(auth_js_1.requireAuth, tenant_context_middleware_js_1.resolveTenantContext, (0, hr_rbac_middleware_js_1.requireHrOrAdmin)({
    allowedPermissions: ["hrm.dashboard", "hrm.analytics", "hrm.view"],
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required to view the company-wide HR dashboard.",
}));
/**
 * FIX-045: Authoritative date-range parser for GET /api/hr/dashboard.
 * Honors `from` / `to` (YYYY-MM-DD) and `dateRange` presets instead of hardcoding 5 days / YTD.
 */
function resolveHrDashboardDateWindow(query, now = new Date()) {
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const parseYmd = (raw) => {
        const s = String(raw || "").trim();
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
        if (!m)
            return null;
        const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
        return Number.isNaN(dt.getTime()) ? null : dt;
    };
    let endDate = parseYmd(query.to) || todayUtc;
    let startDate = parseYmd(query.from);
    if (!startDate) {
        const preset = String(query.dateRange || "this_month").toLowerCase();
        if (preset === "today") {
            startDate = new Date(endDate.getTime() - 4 * 86400000);
        }
        else if (preset === "7d" || preset === "last_7_days" || preset === "this_week") {
            startDate = new Date(endDate.getTime() - 6 * 86400000);
        }
        else if (preset === "30d" || preset === "last_30_days") {
            startDate = new Date(endDate.getTime() - 29 * 86400000);
        }
        else if (preset === "this_quarter" || preset === "90d") {
            startDate = new Date(endDate.getTime() - 89 * 86400000);
        }
        else if (preset === "this_year" || preset === "ytd") {
            startDate = new Date(Date.UTC(endDate.getUTCFullYear(), 0, 1));
        }
        else {
            // Default: this_month
            startDate = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), 1));
        }
    }
    if (startDate.getTime() > endDate.getTime()) {
        const swap = startDate;
        startDate = endDate;
        endDate = swap;
    }
    const spanDays = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1);
    const trendDays = Math.min(14, Math.max(5, spanDays));
    return { startDate, endDate, trendDays };
}
exports.hrDashboardRouter.get("/", auth_js_1.requireAuth, async (req, res) => {
    const db = prisma_js_1.rawPrisma || prisma_js_1.prisma;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required." });
    }
    try {
        const now = new Date();
        const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        const { startDate, endDate, trendDays } = resolveHrDashboardDateWindow(req.query, now);
        const trendStart = new Date(endDate.getTime() - (trendDays - 1) * 86400000);
        const attendanceQueryStart = startDate.getTime() < trendStart.getTime() ? startDate : trendStart;
        const endOfWindow = new Date(endDate.getTime() + 86400000 - 1);
        const [employees, departments, recentAttendance, leaveRequests, jobPostings, trainingCourses, payrollRuns, upcomingHolidays, upcomingMeetings,] = await Promise.all([
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (employee) totals
            db.employee.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    employeeCode: true,
                    status: true,
                    employmentType: true,
                    departmentId: true,
                    joinedAt: true,
                    position: true,
                    department: { select: { id: true, name: true } },
                    designation: { select: { id: true, name: true } },
                },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (department) totals
            db.department.findMany({
                where: { tenantId },
                select: { id: true, name: true },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (attendance) totals
            db.attendance.findMany({
                where: { tenantId, date: { gte: attendanceQueryStart, lte: endOfWindow } },
                include: {
                    employee: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            employeeCode: true,
                            department: { select: { name: true } },
                        },
                    },
                },
                orderBy: { date: "desc" },
            }),
            db.leaveRequest.findMany({
                where: { tenantId, createdAt: { gte: startDate, lte: endOfWindow } },
                include: {
                    employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
                    leaveType: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (jobPosting) totals
            db.jobPosting.findMany({
                where: { tenantId },
                select: { id: true, title: true, status: true, createdAt: true },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (trainingCourse) totals
            db.trainingCourse.findMany({
                where: { tenantId },
                select: { id: true, title: true, status: true },
            }),
            db.payrollRun.findMany({
                where: { tenantId, createdAt: { lte: endOfWindow } },
                orderBy: { createdAt: "desc" },
                take: 6,
            }),
            db.holiday.findMany({
                where: { tenantId, status: "active", date: { gte: today } },
                orderBy: { date: "asc" },
                take: 5,
            }),
            db.meeting.findMany({
                where: { tenantId, startTime: { gte: today } },
                include: { room: { select: { name: true } } },
                orderBy: { startTime: "asc" },
                take: 5,
            }),
        ]);
        const totalEmployees = employees.length;
        const activeEmployees = employees.filter((e) => String(e.status) === "active").length;
        const onLeaveEmployees = employees.filter((e) => String(e.status) === "on_leave").length;
        const terminatedEmployees = employees.filter((e) => String(e.status) === "terminated").length;
        const byEmploymentType = {
            full_time: employees.filter((e) => String(e.employmentType) === "full_time").length,
            part_time: employees.filter((e) => String(e.employmentType) === "part_time").length,
            contract: employees.filter((e) => String(e.employmentType) === "contract").length,
            intern: employees.filter((e) => String(e.employmentType) === "intern").length,
        };
        // Department distribution
        const deptCounts = new Map();
        for (const d of departments)
            deptCounts.set(d.name, 0);
        for (const e of employees) {
            const name = e.department?.name || "Unassigned";
            deptCounts.set(name, (deptCounts.get(name) || 0) + 1);
        }
        const departmentDistribution = Array.from(deptCounts.entries())
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 8);
        // Attendance trend across requested date window (capped at 14 points for clean chart display)
        const dayLabels = [];
        const presentSeries = [];
        const absentSeries = [];
        const dayFormatter = trendDays > 7
            ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
            : new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
        for (let i = trendDays - 1; i >= 0; i--) {
            const d = new Date(endDate.getTime() - i * 86400000);
            const ymd = d.toISOString().slice(0, 10);
            dayLabels.push(dayFormatter.format(d));
            const dayRows = recentAttendance.filter((a) => new Date(a.date).toISOString().slice(0, 10) === ymd);
            const presentCnt = dayRows.filter((a) => String(a.status).toLowerCase() !== "absent").length;
            const absentCnt = Math.max(0, activeEmployees - presentCnt);
            presentSeries.push(presentCnt);
            absentSeries.push(absentCnt);
        }
        const todayYmd = today.toISOString().slice(0, 10);
        const todayAttendanceRows = recentAttendance.filter((a) => new Date(a.date).toISOString().slice(0, 10) === todayYmd);
        const presentToday = todayAttendanceRows.filter((a) => String(a.status).toLowerCase() !== "absent").length;
        const lateArrivalsToday = todayAttendanceRows
            .filter((a) => String(a.status).toLowerCase() === "late" || Number(a.lateMinutes || 0) > 0)
            .slice(0, 6)
            .map((a) => ({
            id: a.id,
            employeeName: `${a.employee.firstName} ${a.employee.lastName}`.trim(),
            employeeCode: a.employee.employeeCode,
            department: a.employee.department?.name || "General",
            checkIn: a.checkIn,
            lateMinutes: Number(a.lateMinutes || 0),
        }));
        // Leave stats & pending approvals
        const pendingLeaveApprovals = leaveRequests
            .filter((lr) => String(lr.status).toLowerCase() === "pending")
            .slice(0, 6)
            .map((lr) => ({
            id: lr.id,
            employeeName: `${lr.employee.firstName} ${lr.employee.lastName}`.trim(),
            employeeCode: lr.employee.employeeCode,
            leaveType: lr.leaveType?.name || "Leave",
            startDate: lr.startDate,
            endDate: lr.endDate,
            days: Number(lr.days || 1),
            status: lr.status,
        }));
        const leaveTypeMap = new Map();
        for (const lr of leaveRequests) {
            const name = lr.leaveType?.name || "Other";
            leaveTypeMap.set(name, (leaveTypeMap.get(name) || 0) + 1);
        }
        const leaveDistribution = Array.from(leaveTypeMap.entries()).map(([name, count]) => ({
            name,
            count,
        }));
        // Recruitment stats
        const openJobs = jobPostings.filter((j) => ["published", "open", "active"].includes(String(j.status || "").toLowerCase())).length;
        // Training stats
        const activeCourses = trainingCourses.filter((c) => String(c.status || "active").toLowerCase() === "active").length;
        // Payroll stats (scoped by role permission mapping)
        const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase());
        const wsRole = String(req.user?.workspaceRole || "").toLowerCase();
        const perms = req.user?.permissions || [];
        const isUnrestrictedAdmin = roles.some((r) => ["super_admin", "tenant_admin", "workspace_admin", "admin", "owner"].includes(r)) ||
            ["workspace admin", "tenant admin", "administrator", "super admin", "owner"].includes(wsRole) ||
            (["hr manager", "hr admin", "hr administrator"].includes(wsRole) && perms.length === 0);
        const canViewPayroll = isUnrestrictedAdmin ||
            (0, permission_matcher_js_1.matchesPermissionCode)("hrm.payroll.view", perms) ||
            (0, permission_matcher_js_1.matchesPermissionCode)("hrm.payrolls.view", perms) ||
            (0, permission_matcher_js_1.matchesPermissionCode)("hrm.payslip.view", perms);
        const canViewRecruitment = isUnrestrictedAdmin || (0, permission_matcher_js_1.matchesPermissionCode)("hrm.recruitment.view", perms);
        const canViewLeave = isUnrestrictedAdmin ||
            (0, permission_matcher_js_1.matchesPermissionCode)("hrm.leave.view", perms) ||
            (0, permission_matcher_js_1.matchesPermissionCode)("hrm.leave-applications.view", perms);
        const canViewAttendance = isUnrestrictedAdmin ||
            (0, permission_matcher_js_1.matchesPermissionCode)("hrm.attendance.view", perms) ||
            (0, permission_matcher_js_1.matchesPermissionCode)("hrm.attendances.view", perms);
        const latestRun = payrollRuns[0];
        const totalNetPayroll = canViewPayroll
            ? Number(latestRun?.totalNet ?? latestRun?.totalAmount ?? 0)
            : 0;
        const totalDeductions = canViewPayroll ? Number(latestRun?.totalDeductions ?? 0) : 0;
        return res.json({
            success: true,
            data: {
                scopes: {
                    payroll: canViewPayroll,
                    recruitment: canViewRecruitment,
                    leave: canViewLeave,
                    attendance: canViewAttendance,
                },
                headcount: {
                    total: totalEmployees,
                    active: activeEmployees,
                    onLeave: onLeaveEmployees,
                    terminated: terminatedEmployees,
                    presentToday: canViewAttendance ? presentToday : 0,
                    byEmploymentType,
                },
                departmentDistribution,
                attendanceTrend: canViewAttendance
                    ? {
                        labels: dayLabels,
                        present: presentSeries,
                        absent: absentSeries,
                    }
                    : { labels: [], present: [], absent: [] },
                lateArrivalsToday: canViewAttendance ? lateArrivalsToday : [],
                leaveSummary: canViewLeave
                    ? {
                        totalRequests: leaveRequests.length,
                        pendingCount: pendingLeaveApprovals.length,
                        approvedCount: leaveRequests.filter((l) => String(l.status).toLowerCase() === "approved").length,
                        distribution: leaveDistribution,
                    }
                    : { totalRequests: 0, pendingCount: 0, approvedCount: 0, distribution: [] },
                pendingApprovals: canViewLeave ? pendingLeaveApprovals : [],
                recruitment: canViewRecruitment
                    ? {
                        totalJobs: jobPostings.length,
                        openJobs,
                    }
                    : { totalJobs: 0, openJobs: 0 },
                training: {
                    totalCourses: trainingCourses.length,
                    activeCourses,
                },
                payroll: canViewPayroll
                    ? {
                        latestNet: totalNetPayroll,
                        latestDeductions: totalDeductions,
                        runsCount: payrollRuns.length,
                        // FIX-045: Return structured { label, month, net, totalNet, deductions, status } matching CMS area chart
                        history: payrollRuns
                            .slice()
                            .reverse()
                            .map((r) => {
                            const net = Number(r.totalNet ?? r.totalAmount ?? 0);
                            const monthNum = Number(r.month || 0);
                            const yearNum = Number(r.year || 0);
                            const label = r.periodLabel ||
                                (monthNum >= 1 && monthNum <= 12 && yearNum
                                    ? `${new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(yearNum, monthNum - 1, 1)))} ${yearNum}`
                                    : r.createdAt
                                        ? new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(r.createdAt))
                                        : "Cycle");
                            return {
                                id: r.id,
                                label,
                                month: label,
                                net,
                                totalNet: net,
                                deductions: Number(r.totalDeductions ?? 0),
                                status: r.status || "draft",
                            };
                        }),
                    }
                    : { latestNet: 0, latestDeductions: 0, runsCount: 0, history: [] },
                dateWindow: {
                    from: startDate.toISOString().slice(0, 10),
                    to: endDate.toISOString().slice(0, 10),
                    dateRange: String(req.query.dateRange || "this_month"),
                },
                upcomingHolidays,
                upcomingMeetings: upcomingMeetings.map((m) => ({
                    id: m.id,
                    title: m.title,
                    startTime: m.startTime,
                    roomName: m.room?.name || "Online",
                    status: m.status,
                })),
            },
        });
    }
    catch (err) {
        console.error("[GET /api/hr/dashboard] Error:", err);
        return res.status(500).json({ error: "Failed to load HR dashboard telemetry." });
    }
});
/**
 * GET /api/hr/dashboard/masterhrms-widgets
 * Real-time data payload powering all MasterHRMS HR dashboard widgets (Web + Mobile).
 */
exports.hrDashboardRouter.get("/masterhrms-widgets", auth_js_1.requireAuth, async (req, res) => {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required." });
    }
    try {
        const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase());
        const wsRole = String(req.user?.workspaceRole || "").toLowerCase();
        const perms = req.user?.permissions || [];
        const isUnrestrictedAdmin = roles.some((r) => ["super_admin", "tenant_admin", "workspace_admin", "admin", "owner"].includes(r)) ||
            ["workspace admin", "tenant admin", "administrator", "super admin", "owner"].includes(wsRole) ||
            (["hr manager", "hr admin", "hr administrator"].includes(wsRole) && perms.length === 0);
        const scopes = {
            payroll: isUnrestrictedAdmin ||
                (0, permission_matcher_js_1.matchesPermissionCode)("hrm.payroll.view", perms) ||
                (0, permission_matcher_js_1.matchesPermissionCode)("hrm.payrolls.view", perms) ||
                (0, permission_matcher_js_1.matchesPermissionCode)("hrm.payslip.view", perms),
            recruitment: isUnrestrictedAdmin || (0, permission_matcher_js_1.matchesPermissionCode)("hrm.recruitment.view", perms),
            leave: isUnrestrictedAdmin ||
                (0, permission_matcher_js_1.matchesPermissionCode)("hrm.leave.view", perms) ||
                (0, permission_matcher_js_1.matchesPermissionCode)("hrm.leave-applications.view", perms),
            attendance: isUnrestrictedAdmin ||
                (0, permission_matcher_js_1.matchesPermissionCode)("hrm.attendance.view", perms) ||
                (0, permission_matcher_js_1.matchesPermissionCode)("hrm.attendances.view", perms),
        };
        const data = await (0, masterhrms_widgets_service_js_1.getHrMasterHrmsWidgets)(tenantId, scopes);
        return res.json({ success: true, data });
    }
    catch (err) {
        console.error("[GET /api/hr/dashboard/masterhrms-widgets] Error:", err);
        return res.status(500).json({ error: "Failed to load live MasterHRMS HR widgets." });
    }
});
/**
 * POST /api/hr/dashboard/masterhrms-widgets/leave/:id/decision
 * Approves or declines a pending leave request directly from the Leave Requests widget.
 */
exports.hrDashboardRouter.post("/masterhrms-widgets/leave/:id/decision", auth_js_1.requireAuth, async (req, res) => {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId || req.user?.id;
    if (!tenantId || !userId) {
        return res.status(400).json({ error: "Authenticated tenant context required." });
    }
    const action = String(req.body?.action || "").toLowerCase() === "reject" ? "reject" : "approve";
    const reason = typeof req.body?.reason === "string" ? req.body.reason : undefined;
    try {
        const updated = await leave_service_js_1.LeaveService.decideApplication(tenantId, req.params.id, action, userId, reason, req.user?.roles);
        (0, socket_js_1.broadcastToTenant)(tenantId, "leave:updated", { id: req.params.id, action });
        return res.json({ success: true, data: updated });
    }
    catch (err) {
        return res.status(err?.statusCode || 400).json({ error: err?.message || "Failed to update leave request." });
    }
});
/**
 * POST /api/hr/dashboard/masterhrms-widgets/payroll/:id/approve
 * Approves or reopens the latest payroll run from the hold-to-approve widget.
 */
exports.hrDashboardRouter.post("/masterhrms-widgets/payroll/:id/approve", auth_js_1.requireAuth, (0, domain_rbac_middleware_js_1.requireHrAdminGuard)({
    allowedPermissions: ["hrm.payroll", "hrm.payroll.approve"],
    deniedMessage: "Forbidden: Payroll approval privileges are required.",
}), async (req, res) => {
    const db = prisma_js_1.rawPrisma || prisma_js_1.prisma;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required." });
    }
    const reopen = Boolean(req.body?.reopen);
    try {
        const existing = await db.payrollRun.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Payroll run not found." });
        }
        const currentStatus = String(existing.status || "draft").toLowerCase();
        // FIX-013: Prevent reopening finalized/paid payroll runs from dashboard widget
        if (reopen && ["paid", "completed", "processing"].includes(currentStatus)) {
            return res.status(409).json({
                error: `Cannot reopen a payroll run in '${currentStatus}' status from the dashboard widget. Use a formal reversal workflow.`,
                code: "PAYROLL_RUN_IMMUTABLE",
            });
        }
        const actor = req.user?.email || req.user?.userId || "HR Admin";
        // FIX-013: Prevent self-approval if the run carries a recorded creator/publisher identity in varianceSummary or publishedBy
        const runMeta = existing.varianceSummary || {};
        const recordedCreator = runMeta?.createdBy || runMeta?.computedBy || existing.publishedBy || null;
        if (!reopen &&
            recordedCreator &&
            (recordedCreator === req.user?.userId || recordedCreator === req.user?.email)) {
            return res.status(403).json({
                error: "Forbidden: Maker-checker policy prevents approving a payroll run you created or published.",
                code: "PAYROLL_SOD_VIOLATION",
            });
        }
        const updated = await db.payrollRun.update({
            where: { id: existing.id },
            data: reopen
                ? { approvalStatus: "draft", approvedAt: null, approvedBy: null }
                : { approvalStatus: "approved", approvedAt: new Date(), approvedBy: actor },
        });
        (0, socket_js_1.broadcastToTenant)(tenantId, "payroll:updated", { id: existing.id, approvalStatus: updated.approvalStatus });
        return res.json({ success: true, data: updated });
    }
    catch (err) {
        console.error("[POST /masterhrms-widgets/payroll/:id/approve] Error:", err);
        return res.status(500).json({ error: "Failed to update payroll approval." });
    }
});
/**
 * POST /api/hr/dashboard/masterhrms-widgets/nudge
 * Sends a real-time in-app reminder notification for a blocked onboarding task.
 */
exports.hrDashboardRouter.post("/masterhrms-widgets/nudge", auth_js_1.requireAuth, (0, domain_rbac_middleware_js_1.requireHrAdminGuard)({
    allowedPermissions: ["hrm.onboarding", "hrm.dashboard"],
    deniedMessage: "Forbidden: HR or Workspace Administrator privileges are required to send onboarding nudges.",
}), async (req, res) => {
    const db = prisma_js_1.rawPrisma || prisma_js_1.prisma;
    const tenantId = req.user?.tenantId;
    const actorUserId = req.user?.userId || req.user?.id;
    if (!tenantId || !actorUserId) {
        return res.status(400).json({ error: "Tenant context required." });
    }
    const taskName = String(req.body?.taskName || "Onboarding task").slice(0, 160);
    const owner = String(req.body?.owner || "HR Ops").slice(0, 100);
    const hireName = String(req.body?.hireName || "New Hire").slice(0, 120);
    const requestedOwnerUserId = typeof req.body?.ownerUserId === "string" && req.body.ownerUserId.trim()
        ? req.body.ownerUserId.trim()
        : null;
    let targetUserId = actorUserId;
    try {
        if (requestedOwnerUserId && requestedOwnerUserId !== actorUserId) {
            const [memberProfile, memberRole, memberEmp] = await Promise.all([
                db.profile.findFirst({ where: { userId: requestedOwnerUserId, tenantId }, select: { userId: true } }),
                db.userRole.findFirst({ where: { userId: requestedOwnerUserId, tenantId }, select: { userId: true } }),
                db.employee.findFirst({ where: { userId: requestedOwnerUserId, tenantId }, select: { userId: true } }),
            ]);
            if (!memberProfile && !memberRole && !memberEmp) {
                return res.status(403).json({
                    error: "Forbidden: Target ownerUserId does not belong to the authenticated workspace.",
                    code: "CROSS_TENANT_USER_FORBIDDEN",
                });
            }
            targetUserId = requestedOwnerUserId;
        }
        const notif = await db.notification.create({
            data: {
                tenantId,
                userId: targetUserId,
                title: `Onboarding nudge: ${taskName}`,
                body: `Reminder sent to ${owner} for ${hireName}'s blocked onboarding item.`,
                module: "onboarding",
                channel: "IN_APP",
                linkTo: "/hr/dashboard",
                metadataJson: { taskId: req.body?.taskId || null, owner, hireName },
            },
        });
        (0, socket_js_1.broadcastToTenant)(tenantId, "notification:new", { id: notif.id, title: notif.title });
        return res.json({ success: true, data: { id: notif.id, sentAt: notif.createdAt } });
    }
    catch (err) {
        console.error("[POST /masterhrms-widgets/nudge] Error:", err);
        return res.status(500).json({ error: "Failed to send onboarding nudge." });
    }
});
