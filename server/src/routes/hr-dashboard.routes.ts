import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth.js";
import { resolveTenantContext } from "../middleware/tenant-context.middleware.js";
import { requireHrOrAdmin } from "../middleware/hr-rbac.middleware.js";
import { matchesPermissionCode } from "../lib/permission-matcher.js";
import { prisma, rawPrisma } from "../prisma.js";

export const hrDashboardRouter = Router();

// DEFECT-041: Protect company-wide HR dashboard analytics (payroll totals, all-employee attendance/leaves) from standard employee access
hrDashboardRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrOrAdmin({
    allowedPermissions: ["hrm.dashboard", "hrm.analytics", "hrm.view"],
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required to view the company-wide HR dashboard.",
  })
);

hrDashboardRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  const db = rawPrisma || prisma;
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return res.status(400).json({ error: "Tenant context required." });
  }

  try {
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const fiveDaysAgo = new Date(today.getTime() - 4 * 86400000);
    const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));

    const [
      employees,
      departments,
      recentAttendance,
      leaveRequests,
      jobPostings,
      trainingCourses,
      payrollRuns,
      upcomingHolidays,
      upcomingMeetings,
    ] = await Promise.all([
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
      db.department.findMany({
        where: { tenantId },
        select: { id: true, name: true },
      }),
      db.attendance.findMany({
        where: { tenantId, date: { gte: fiveDaysAgo, lte: today } },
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
        where: { tenantId, createdAt: { gte: startOfYear } },
        include: {
          employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
          leaveType: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.jobPosting.findMany({
        where: { tenantId },
        select: { id: true, title: true, status: true, createdAt: true },
      }),
      db.trainingCourse.findMany({
        where: { tenantId },
        select: { id: true, title: true, status: true },
      }),
      db.payrollRun.findMany({
        where: { tenantId },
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
    const deptCounts = new Map<string, number>();
    for (const d of departments) deptCounts.set(d.name, 0);
    for (const e of employees) {
      const name = e.department?.name || "Unassigned";
      deptCounts.set(name, (deptCounts.get(name) || 0) + 1);
    }
    const departmentDistribution = Array.from(deptCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    // Attendance last 5 days trend + late arrivals today
    const dayLabels: string[] = [];
    const presentSeries: number[] = [];
    const absentSeries: number[] = [];
    const dayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short" });

    for (let i = 4; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      const ymd = d.toISOString().slice(0, 10);
      dayLabels.push(dayFormatter.format(d));
      const dayRows = recentAttendance.filter(
        (a) => new Date(a.date).toISOString().slice(0, 10) === ymd
      );
      const presentCnt = dayRows.filter((a) => String(a.status).toLowerCase() !== "absent").length;
      const absentCnt = Math.max(0, activeEmployees - presentCnt);
      presentSeries.push(presentCnt);
      absentSeries.push(absentCnt);
    }

    const todayYmd = today.toISOString().slice(0, 10);
    const todayAttendanceRows = recentAttendance.filter(
      (a) => new Date(a.date).toISOString().slice(0, 10) === todayYmd
    );
    const presentToday = todayAttendanceRows.filter(
      (a) => String(a.status).toLowerCase() !== "absent"
    ).length;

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

    const leaveTypeMap = new Map<string, number>();
    for (const lr of leaveRequests) {
      const name = lr.leaveType?.name || "Other";
      leaveTypeMap.set(name, (leaveTypeMap.get(name) || 0) + 1);
    }
    const leaveDistribution = Array.from(leaveTypeMap.entries()).map(([name, count]) => ({
      name,
      count,
    }));

    // Recruitment stats
    const openJobs = jobPostings.filter((j) =>
      ["published", "open", "active"].includes(String(j.status || "").toLowerCase())
    ).length;

    // Training stats
    const activeCourses = trainingCourses.filter(
      (c) => String(c.status || "active").toLowerCase() === "active"
    ).length;

    // Payroll stats (scoped by role permission mapping)
    const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase());
    const wsRole = String((req.user as any)?.workspaceRole || "").toLowerCase();
    const perms = req.user?.permissions || [];
    const isUnrestrictedAdmin =
      roles.some((r) => ["super_admin", "tenant_admin", "workspace_admin", "admin", "owner"].includes(r)) ||
      ["workspace admin", "tenant admin", "administrator", "super admin", "owner"].includes(wsRole) ||
      (["hr manager", "hr admin", "hr administrator"].includes(wsRole) && perms.length === 0);

    const canViewPayroll =
      isUnrestrictedAdmin ||
      matchesPermissionCode("hrm.payroll.view", perms) ||
      matchesPermissionCode("hrm.payrolls.view", perms) ||
      matchesPermissionCode("hrm.payslip.view", perms);
    const canViewRecruitment =
      isUnrestrictedAdmin || matchesPermissionCode("hrm.recruitment.view", perms);
    const canViewLeave =
      isUnrestrictedAdmin ||
      matchesPermissionCode("hrm.leave.view", perms) ||
      matchesPermissionCode("hrm.leave-applications.view", perms);
    const canViewAttendance =
      isUnrestrictedAdmin ||
      matchesPermissionCode("hrm.attendance.view", perms) ||
      matchesPermissionCode("hrm.attendances.view", perms);

    const latestRun = payrollRuns[0] as any;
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
              history: payrollRuns
                .slice()
                .reverse()
                .map((r: any) => Number(r.totalNet ?? r.totalAmount ?? 0)),
            }
          : { latestNet: 0, latestDeductions: 0, runsCount: 0, history: [] },
        upcomingHolidays,
        upcomingMeetings: upcomingMeetings.map((m: any) => ({
          id: m.id,
          title: m.title,
          startTime: m.startTime,
          roomName: m.room?.name || "Online",
          status: m.status,
        })),
      },
    });
  } catch (err: any) {
    console.error("[GET /api/hr/dashboard] Error:", err);
    return res.status(500).json({ error: "Failed to load HR dashboard telemetry." });
  }
});
