import { Router, Response } from "express";
import { prisma, rawPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { resolveTenantId } from "../lib/tenant";
import { requireHrAdminGuard, requireWorkspaceAdminRoleGuard } from "../middleware/domain-rbac.middleware";
import { AttendanceService } from "../services/attendance.service";
import {
  getFinanceMasterHrmsWidgets,
  getSalesCrmMasterHrmsWidgets,
} from "../services/masterhrms-business-widgets.service";
import { broadcastToTenant } from "../socket";

export const dashboardRouter = Router();

// Enforce Request-Scoped Tenant Context on all dashboard routes
dashboardRouter.use(requireAuth, resolveTenantContext);

/**
 * Helper to strictly extract authenticated tenantId (P1-TENANT-008: zero trust in x-tenant-id header)
 */
function getTenant(req: AuthRequest, res: Response): string | null {
  return resolveTenantId(req, res);
}

const RECRUITMENT_DASHBOARD_ROLES = [
  "superadmin",
  "admin",
  "tenantadmin",
  "workspaceadmin",
  "organizationadmin",
  "owner",
  "hradmin",
  "hr",
  "hrmanager",
  "manager",
  "recruiter",
  "talentacquisition",
  "recruitmentmanager",
];

const PAYROLL_DASHBOARD_ROLES = [
  "superadmin",
  "admin",
  "tenantadmin",
  "workspaceadmin",
  "organizationadmin",
  "owner",
  "hradmin",
  "hr",
  "hrmanager",
  "payroll",
  "payrolladmin",
  "payrollmanager",
  "finance",
  "financepayroll",
  "accountant",
];

function hasAuthorizedRole(req: AuthRequest, allowedNormalized: string[]): boolean {
  const rawRoles = [
    ...(Array.isArray(req.user?.roles) ? req.user.roles : []),
    ...((req.user as any)?.role ? [(req.user as any).role] : []),
  ];
  if (rawRoles.length === 0) return false;
  const normalized = rawRoles.map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  return normalized.some((r) => allowedNormalized.includes(r));
}

function toNum(v: any): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function pctDelta(curr: number, prev: number | null): number | null {
  if (prev === null || prev <= 0) return null;
  return Math.round(((curr - prev) / prev) * 1000) / 10;
}

function extractBreakdownSum(
  breakdown: any,
  keywords: string[],
  targetType?: "earning" | "deduction"
): number {
  if (!breakdown) return 0;
  let total = 0;

  if (Array.isArray(breakdown)) {
    for (const item of breakdown) {
      if (!item || typeof item !== "object") continue;
      const itemType = String(item.type || "").toLowerCase();
      if (targetType && itemType && itemType !== targetType) continue;
      const label = `${item.code || ""} ${item.name || ""} ${item.label || ""}`.toLowerCase();
      if (keywords.length === 0 || keywords.some((k) => label.includes(k))) {
        total += Math.abs(toNum(item.amount ?? item.value ?? item.monthlyAmount));
      }
    }
    return total;
  }

  if (typeof breakdown === "object") {
    const nestedLists = [
      { key: "earnings", type: "earning" },
      { key: "allowances", type: "earning" },
      { key: "deductions", type: "deduction" },
      { key: "components", type: undefined },
      { key: "items", type: undefined },
    ] as const;

    let handledNested = false;
    for (const { key, type } of nestedLists) {
      if (Array.isArray((breakdown as any)[key])) {
        handledNested = true;
        if (!targetType || !type || targetType === type) {
          total += extractBreakdownSum((breakdown as any)[key], keywords, targetType);
        }
      } else if ((breakdown as any)[key] && typeof (breakdown as any)[key] === "object") {
        handledNested = true;
        if (!targetType || !type || targetType === type) {
          for (const [k, val] of Object.entries((breakdown as any)[key])) {
            const lk = k.toLowerCase();
            if (keywords.length === 0 || keywords.some((kw) => lk.includes(kw))) {
              total += Math.abs(toNum(val));
            }
          }
        }
      }
    }

    if (!handledNested) {
      for (const [k, val] of Object.entries(breakdown)) {
        if (typeof val === "number" || typeof val === "string") {
          const lk = k.toLowerCase();
          if (keywords.length === 0 || keywords.some((kw) => lk.includes(kw))) {
            total += Math.abs(toNum(val));
          }
        }
      }
    }
  }

  return total;
}

/**
 * Helper to retry transient database pool connection drops (e.g. Supabase PgBouncer P1001)
 */
async function withRetry<T>(fn: () => Promise<T>, retries = 2, delayMs = 150): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    if (retries > 0 && (err?.code === "P1001" || err?.message?.includes("Can't reach database") || err?.message?.includes("connection"))) {
      await new Promise((r) => setTimeout(r, delayMs));
      return withRetry(fn, retries - 1, delayMs * 2);
    }
    throw err;
  }
}

// -----------------------------------------------------------------------------
// -----------------------------------------------------------------------------
// -----------------------------------------------------------------------------
const requireHrmDashboardGuard = requireHrAdminGuard({
  allowedPermissions: ["hrm.dashboard.manage"],
  deniedMessage: "Forbidden: HR or Workspace Administrator privileges are required to view HRM dashboard metrics.",
});

const requireTenantDashboardGuard = requireWorkspaceAdminRoleGuard({
  allowedPermissions: ["tenant.dashboard.view", "tenant.dashboard.manage", "tenant.settings.manage"],
  deniedMessage: "Forbidden: Workspace Administrator privileges are required to view tenant command center metrics.",
});

// HRM HUB REALTIME DATABASE METRICS (/api/dashboard/hrm-hub)
// -----------------------------------------------------------------------------
dashboardRouter.get("/hrm-hub", requireHrmDashboardGuard, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;

  try {
    const now = new Date();
    const timeZone = await AttendanceService.resolveTenantTimezone(tenantId);
    const zoned = AttendanceService.getZonedParts(now, timeZone);
    const todayUtc = AttendanceService.toPrismaDate(zoned.year, zoned.month, zoned.day);
    const startOfMonth = AttendanceService.toPrismaDate(zoned.year, zoned.month, 1);

    const [
      totalEmployees,
      activeEmployees,
      totalHeadcount,
      newEmployeesThisMonth,
      todayAttendanceList,
      onLeaveToday,
      pendingLeaves,
      pendingExpenses,
      salaryAgg,
      recentEmps,
      latestPayroll,
    ] = await Promise.all([
      // Operational workforce: current staff (active + on_leave, excluding terminated)
      prisma.employee.count({ where: { tenantId, status: { not: "terminated" } } }),
      // Active staff
      prisma.employee.count({ where: { tenantId, status: "active" } }),
      // Total registered records in directory
      prisma.employee.count({ where: { tenantId } }),
      // New this month
      prisma.employee.count({ where: { tenantId, status: { not: "terminated" }, createdAt: { gte: startOfMonth } } }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm-hub (attendance) totals
      prisma.attendance.findMany({
        where: { tenantId, date: todayUtc },
        include: {
          employee: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true },
          },
        },
        orderBy: { checkIn: "desc" },
      }),
      prisma.leaveRequest.count({
        where: {
          tenantId,
          status: "approved",
          startDate: { lte: todayUtc },
          endDate: { gte: todayUtc },
        },
      }),
      prisma.leaveRequest.count({ where: { tenantId, status: "pending" } }),
      prisma.expenseClaim.count({ where: { tenantId, status: "pending" } }),
      prisma.employee.aggregate({
        where: { tenantId, status: { not: "terminated" } },
        _sum: { salary: true },
        _count: { id: true },
      }),
      prisma.employee.findMany({
        where: { tenantId, status: { not: "terminated" } },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true, createdAt: true },
      }),
      prisma.payrollRun.findFirst({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const presentToday = todayAttendanceList.filter((a) => a.checkIn !== null || a.status === "present" || a.status === "late" || a.status === "half_day").length;
    const lateToday = todayAttendanceList.filter((a) => {
      return a.status === "late" || (a.lateMinutes !== null && a.lateMinutes !== undefined && a.lateMinutes > 0);
    }).length;
    const absentToday = Math.max(0, totalEmployees - presentToday - onLeaveToday);

    const grossPayroll = Number(salaryAgg._sum.salary || 0);
    const netPayroll = Math.round(grossPayroll * 0.9);
    const payrollEmployees = salaryAgg._count.id || totalEmployees;
    const totalPendingApprovals = pendingLeaves + pendingExpenses;

    const todayRoster = todayAttendanceList.map((a) => ({
      id: a.id,
      name: `${a.employee?.firstName || ""} ${a.employee?.lastName || ""}`.trim() || "Employee",
      employeeCode: a.employee?.employeeCode || "EMP",
      time: a.checkIn ? new Date(a.checkIn).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "--:--",
      status: a.status || "present",
    }));

    const activities = recentEmps.map((e) => {
      const d = new Date(e.createdAt);
      const timeStr = d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return {
        time: timeStr,
        user: `${e.firstName} ${e.lastName || ""}`.trim(),
        action: `Joined as ${e.position || "Staff"}`,
        status: "Completed",
      };
    });

    return res.json({
      totalEmployees,
      totalWorkforce: totalEmployees,
      activeEmployees,
      totalHeadcount,
      newEmployeesThisMonth,
      presentToday,
      lateToday,
      absentToday,
      onLeaveToday,
      pendingLeaves,
      pendingExpenses,
      pendingAttendance: 0,
      pendingDocs: 0,
      totalPendingApprovals,
      payrollEmployees,
      grossPayroll,
      netPayroll,
      payrollStatus: latestPayroll ? latestPayroll.status : (grossPayroll > 0 ? "Processed" : "No Run"),
      activities,
      todayRoster,
    });
  } catch (err: any) {
    console.error("[/dashboard/hrm-hub] error:", err);
    return res.status(500).json({ error: "Failed to load HRM Hub metrics." });
  }
});

// 1. HRM DASHBOARD AGGREGATION (REALTIME DATABASE METRICS)
// -----------------------------------------------------------------------------
dashboardRouter.get("/hrm", requireHrmDashboardGuard, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;

  try {
    const now = new Date();
    const timeZone = await AttendanceService.resolveTenantTimezone(tenantId);
    const zoned = AttendanceService.getZonedParts(now, timeZone);
    const todayUtc = AttendanceService.toPrismaDate(zoned.year, zoned.month, zoned.day);
    const endOfToday = new Date(Date.UTC(zoned.year, zoned.month - 1, zoned.day, 23, 59, 59, 999));
    const startOfMonth = AttendanceService.toPrismaDate(zoned.year, zoned.month, 1);
    const sevenDaysAgo = new Date(todayUtc);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

    const [
      totalWorkforce,
      activeEmployees,
      totalHeadcount,
      newEmployeesThisMonth,
      todayAttendanceList,
      onLeaveCount,
      pendingLeaveCount,
      allJobPostings,
      payrollRuns,
      departments,
      recentCandidates,
      candidateStages,
      topEmployees,
      weekAttendances,
      avgSalaryAgg,
      monthAttendances,
      probationCount,
      noticeCount,
    ] = await Promise.all([
      // 1. Current active workforce (active + on_leave, excluding terminated)
      rawPrisma.employee.count({ where: { tenantId, status: { not: "terminated" } } }).catch(() => 0),
      // 2. Active employees on duty
      rawPrisma.employee.count({ where: { tenantId, status: "active" } }).catch(() => 0),
      // 3. Total registered employee headcount
      rawPrisma.employee.count({ where: { tenantId } }).catch(() => 0),
      // 4. New this month
      rawPrisma.employee.count({ where: { tenantId, status: { not: "terminated" }, createdAt: { gte: startOfMonth } } }).catch(() => 0),
      // 3. Today's real attendance
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (attendance) totals
      rawPrisma.attendance.findMany({
        where: { tenantId, date: { gte: todayUtc, lte: endOfToday } },
        include: {
          employee: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true },
          },
        },
        orderBy: { checkIn: "desc" },
      }).catch(() => []),
      // 4. On leave today
      rawPrisma.leaveRequest.count({
        where: {
          tenantId,
          status: "approved",
          startDate: { lte: todayUtc },
          endDate: { gte: todayUtc },
        },
      }).catch(() => 0),
      // 5. Pending leaves
      rawPrisma.leaveRequest.count({ where: { tenantId, status: "pending" } }).catch(() => 0),
      // 6. Job postings
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (jobPosting) totals
      rawPrisma.jobPosting.findMany({
        where: { tenantId, status: "published" },
        include: { department: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      }).catch(() => []),
      // 7. Last 6 months payroll runs
      rawPrisma.payrollRun.findMany({
        where: { tenantId },
        orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
        take: 6,
        include: { payslips: { select: { grossSalary: true } } },
      }).catch(() => []),
      // 8. Department distribution
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (department) totals
      rawPrisma.department.findMany({
        where: { tenantId },
        include: { _count: { select: { employees: true } } },
      }).catch(() => []),
      // 9. Recent Candidates
      rawPrisma.jobCandidate.findMany({
        where: { jobPosting: { tenantId } },
        orderBy: { createdAt: "desc" },
        take: 4,
        include: { jobPosting: { select: { title: true } } },
      }).catch(() => []),
      // 10. Candidate stages count
      rawPrisma.jobCandidate.groupBy({
        by: ["stage"],
        where: { jobPosting: { tenantId } },
        _count: { id: true },
      }).catch(() => []),
      // 11. Top performers for leaderboard
      rawPrisma.employee.findMany({
        where: { tenantId, status: "active" },
        take: 3,
        include: { department: { select: { name: true } } },
        orderBy: { createdAt: "asc" },
      }).catch(() => []),
      // 12. Last 7 days attendance records
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (attendance) totals
      rawPrisma.attendance.findMany({
        where: {
          tenantId,
          date: { gte: sevenDaysAgo, lte: endOfToday },
        },
        select: { date: true, checkIn: true, status: true },
      }).catch(() => []),
      // 13. Average salary
      rawPrisma.employee.aggregate({
        where: { tenantId, status: "active" },
        _avg: { salary: true },
      }).catch(() => ({ _avg: { salary: null } })),
      // 14. Month-to-date attendance records
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (attendance) totals
      rawPrisma.attendance.findMany({
        where: {
          tenantId,
          date: { gte: startOfMonth, lte: endOfToday },
        },
        select: { date: true, checkIn: true, status: true },
      }).catch(() => []),
      // 15. Probation employees count
      rawPrisma.probationRecord.count({
        where: { tenantId, status: { in: ["active", "extended"] } },
      }).catch(() => 0),
      // 16. Serving notice count
      rawPrisma.employeeExit.count({
        where: { tenantId, status: "serving_notice" },
      }).catch(() => 0),
    ]);

    // Punch detection helpers
    const isPresentPunch = (a: { checkIn: Date | null; status: string }) => {
      return a.checkIn !== null || a.status === "present" || a.status === "late";
    };
    const isLatePunch = (a: { checkIn: Date | null; status: string; lateMinutes?: number | null }) => {
      return a.status === "late" || (a.lateMinutes !== null && a.lateMinutes !== undefined && a.lateMinutes > 0);
    };

    // Calculate attendance metrics
    const presentToday = todayAttendanceList.filter((a) => isPresentPunch(a)).length;
    // Late threshold: checked in after 9:30 AM local (UTC+5:30 -> 04:00 UTC)
    const lateToday = todayAttendanceList.filter((a) => isLatePunch(a)).length;
    const absentToday = Math.max(0, totalWorkforce - presentToday - onLeaveCount);
    const remoteToday = 0; // In-office biometric synced

    const attendanceRate = totalWorkforce > 0 ? ((presentToday / totalWorkforce) * 100).toFixed(1) : "0.0";

    // 7-day attendance trend grouping
    const weeklyCategories: string[] = [];
    const weeklyData: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayUtc);
      d.setUTCDate(d.getUTCDate() - i);
      const dStr = d.toISOString().split("T")[0];
      const dayName = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
      const count = weekAttendances.filter(
        (a) => a.date && a.date.toISOString().split("T")[0] === dStr && isPresentPunch(a)
      ).length;
      weeklyCategories.push(dayName);
      weeklyData.push(count);
    }
    const weeklyTotalPresent = weeklyData.reduce((sum, n) => sum + n, 0);
    const weeklyAvgPresent = weeklyData.length > 0 ? Math.round(weeklyTotalPresent / weeklyData.length) : 0;
    const weeklyAvgRate = totalWorkforce > 0 && weeklyData.length > 0
      ? ((weeklyAvgPresent / totalWorkforce) * 100).toFixed(1)
      : "0.0";

    // Month-to-date attendance metrics
    const monthTotalPresent = (monthAttendances || []).filter((a) => isPresentPunch(a)).length;
    const monthTotalLate = (monthAttendances || []).filter((a) => isLatePunch(a)).length;
    const daysPassedInMonth = Math.max(1, now.getUTCDate());
    const expectedMonthPunches = totalWorkforce * daysPassedInMonth;
    const monthlyRate = expectedMonthPunches > 0
      ? Math.min(100, Number(((monthTotalPresent / expectedMonthPunches) * 100).toFixed(1)))
      : 0;

    // Payroll calculations - 100% dynamic from DB
    const sortedPayroll = [...payrollRuns].reverse(); // chronologically ascending
    const latestRun = payrollRuns[0];
    const prevRun = payrollRuns[1];
    const currentGross = latestRun ? Number(latestRun.totalAmount || 0) : 0;
    const prevGross = prevRun ? Number(prevRun.totalAmount || 0) : 0;
    const momGrowth = prevGross > 0 ? (((currentGross - prevGross) / prevGross) * 100).toFixed(1) : "0.0";
    const avgSalary = avgSalaryAgg._avg.salary ? Math.round(Number(avgSalaryAgg._avg.salary)) : 0;

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const payrollTrendCategories = sortedPayroll.map((p) => monthNames[p.periodMonth - 1] || "M");
    const payrollTrendSeries = sortedPayroll.map((p) => Math.round(Number(p.totalAmount || 0) / 1000));

    // Recruitment stage mapping
    const stageMap: Record<string, number> = {};
    candidateStages.forEach((s) => {
      stageMap[s.stage] = s._count.id;
    });

    // Total open positions sum - dynamic
    const totalOpenings = (allJobPostings as any[]).reduce((acc: number, j: any) => acc + (j.openingsCount || 1), 0);

    return res.json({
      totalWorkforce,
      totalEmployees: totalWorkforce,
      totalHeadcount,
      activeEmployees,
      probationEmployees: probationCount,
      noticeEmployees: noticeCount,
      newThisMonth: newEmployeesThisMonth,
      onLeaveToday: onLeaveCount,
      attendanceRate: Number(attendanceRate),
      openPositions: totalOpenings,
      totalPayroll: currentGross,
      avgSalary,
      lastMonthPayroll: prevGross,
      momGrowth: Number(momGrowth),
      departments: departments.map((d) => ({
        id: d.id,
        name: d.name,
        count: d._count.employees,
      })),
      attendanceSummary: {
        present: presentToday,
        late: lateToday,
        absent: absentToday,
        remote: remoteToday,
      },
      weeklyTrend: {
        categories: weeklyCategories,
        series: weeklyData,
        totalPresent: weeklyTotalPresent,
        avgPresent: weeklyAvgPresent,
        avgRate: Number(weeklyAvgRate),
      },
      monthlySummary: {
        totalPresent: monthTotalPresent,
        totalLate: monthTotalLate,
        rate: monthlyRate,
        daysPassed: daysPassedInMonth,
      },
      payrollTrend: {
        categories: payrollTrendCategories,
        series: payrollTrendSeries,
      },
      recruitment: {
        newApplicants: stageMap["applied"] || 0,
        screening: stageMap["screening"] || 0,
        interviews: stageMap["interview"] || 0,
        recentCandidates: recentCandidates.map((c) => ({
          id: c.id,
          name: c.fullName,
          position: c.jobPosting?.title || "Candidate",
          stage: c.stage,
          avatarUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(c.fullName)}&background=0F766E&color=fff`,
        })),
      },
      // FIX-083: Never fabricate synthetic scores (98 - idx*2) or fake growth percentages
      leaderboard: topEmployees.map((e, idx) => ({
        id: e.id,
        name: `${e.firstName} ${e.lastName}`.trim(),
        position: e.position || e.department?.name || "Staff",
        rank: idx + 1,
        score: null,
        growth: null,
        avatarUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(e.firstName + ' ' + e.lastName)}&background=0F766E&color=fff`,
      })),
      jobOpenings: allJobPostings.map((j) => ({
        id: j.id,
        title: j.title,
        category: j.department?.name || "General",
        location: j.location,
        openings: j.openingsCount,
        status: j.status === "published" ? "Active" : "Closed",
      })),
      pendingLeavesCount: pendingLeaveCount,
    });
  } catch (err: any) {
    console.error("[/dashboard/hrm] error:", err);
    return res.json({
      totalEmployees: 0,
      activeEmployees: 0,
      totalHeadcount: 0,
      newEmployeesThisMonth: 0,
      openPositions: 0,
      totalPayroll: 0,
      todayPresent: 0,
      todayAbsent: 0,
      attendancePercentage: 0,
      onLeaveToday: 0,
      avgSalary: 0,
      weeklyTrend: { categories: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], series: [{ name: "Present", data: [0, 0, 0, 0, 0, 0, 0] }, { name: "Absent", data: [0, 0, 0, 0, 0, 0, 0] }] },
      payrollTrend: { categories: [], series: [{ name: "Gross Payroll", data: [] }] },
      departments: [],
      recruitment: {
        newApplicants: 0,
        screening: 0,
        interviews: 0,
        recentCandidates: [],
      },
      leaderboard: [],
      jobOpenings: [],
      pendingLeavesCount: 0,
    });
  }
});

// -----------------------------------------------------------------------------
// 2. POS DASHBOARD AGGREGATION
// -----------------------------------------------------------------------------
function getProductPhosphorIcon(name: string = "", category: string = ""): string {
  const text = (name + " " + category).toLowerCase();
  if (text.includes("apple") || text.includes("iphone") || text.includes("mobile") || text.includes("phone")) return "ph-device-mobile";
  if (text.includes("laptop") || text.includes("dell") || text.includes("macbook") || text.includes("computer")) return "ph-laptop";
  if (text.includes("audio") || text.includes("headphone") || text.includes("bose") || text.includes("earphone")) return "ph-headphones";
  if (text.includes("shoe") || text.includes("sneaker") || text.includes("adidas") || text.includes("nike")) return "ph-sneaker";
  if (text.includes("printer") || text.includes("thermal") || text.includes("receipt")) return "ph-printer";
  if (text.includes("scanner") || text.includes("barcode") || text.includes("laser")) return "ph-barcode";
  if (text.includes("server") || text.includes("appliance") || text.includes("hardware") || text.includes("cpu")) return "ph-hard-drives";
  if (text.includes("terminal") || text.includes("biometric") || text.includes("fingerprint")) return "ph-fingerprint";
  if (text.includes("service") || text.includes("setup") || text.includes("implementation") || text.includes("consulting")) return "ph-briefcase";
  if (text.includes("watch") || text.includes("wearable")) return "ph-watch";
  return "ph-package";
}

dashboardRouter.get("/pos", requireAuth, async (req: AuthRequest, res: Response) => {
  const tenantId = await getTenant(req, res);
  if (!tenantId) return;

  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      todaySales,
      allTimeSalesCount,
      topSaleDetails,
      recentTransactions,
      categories,
      activeCatalogProducts,
      allSalesRecent,
      salesReturnsAgg,
      purchasesAgg,
      purchaseReturnsAgg,
      expensesAgg,
      customersCount,
      suppliersCount,
      recentPurchases,
      recentExpenses,
      recentQuotations,
    ] = await Promise.all([
      // 1. Today sales aggregate
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /pos (sale) totals
      prisma.sale.findMany({
        where: { tenantId, type: "pos", createdAt: { gte: today } },
        select: { total: true, paymentMethod: true },
      }),
      // 2. Total orders
      prisma.sale.count({ where: { tenantId } }),
      // 3. Top products sold (scoped strictly to tenant!)
      prisma.saleDetail.groupBy({
        by: ["productId", "productName"],
        where: { sale: { tenantId } },
        _sum: { quantity: true, subtotal: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 8,
      }),
      // 4. Recent POS transactions
      prisma.sale.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          customer: { select: { name: true, phone: true } },
        },
      }),
      // 5. Categories
      prisma.productCategory.findMany({
        where: { tenantId },
        include: { _count: { select: { products: true } } },
        take: 8,
      }),
      // 6. Active products for catalogue enrichment & out-of-stock / low-stock alerts
      prisma.product.findMany({
        where: { tenantId, isActive: true },
        take: 200,
        include: {
          category: { select: { name: true } },
          warehouseStocks: { select: { quantity: true } },
        },
        orderBy: { updatedAt: "desc" },
      }),
      // 7. Full-year sales for charts, heatmap & KPIs
      prisma.sale.findMany({
        where: { tenantId, paymentStatus: { not: "cancelled" } },
        select: { id: true, total: true, paidAmount: true, date: true, createdAt: true, customerId: true, paymentMethod: true, paymentStatus: true },
        orderBy: { date: "desc" },
        take: 2000,
      }),
      // 8. Sales returns aggregate
      prisma.salesReturn.aggregate({ where: { tenantId }, _sum: { totalAmount: true }, _count: true }),
      // 9. Purchases aggregate
      prisma.purchase.aggregate({ where: { tenantId, status: { not: "cancelled" } }, _sum: { total: true, paidAmount: true }, _count: true }),
      // 10. Purchase returns aggregate
      prisma.purchaseReturn.aggregate({ where: { tenantId }, _sum: { totalAmount: true }, _count: true }),
      // 11. Expenses aggregate
      prisma.expenseClaim.aggregate({ where: { tenantId }, _sum: { amount: true }, _count: true }).catch(() => ({ _sum: { amount: 0 }, _count: 0 })),
      // 12. Customers & Suppliers counts
      prisma.customer.count({ where: { tenantId } }),
      prisma.supplier.count({ where: { tenantId } }),
      // 13. Recent Purchases, Expenses & Quotations for 5-tab Recent Transactions
      prisma.purchase.findMany({ where: { tenantId }, include: { supplier: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 8 }),
      prisma.expenseClaim.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 8 }).catch(() => []),
      (prisma as any).salesQuotation.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 8 }).catch(() => []),
    ]);

    const todayTotal = todaySales.reduce((acc, s) => acc + Number(s.total || 0), 0);
    const todayOrdersCount = todaySales.length;
    const avgTicket = todayOrdersCount > 0 ? (todayTotal / todayOrdersCount).toFixed(2) : "0.00";

    // Executive 8 KPIs
    const totalSalesVal = allSalesRecent.reduce((acc, s) => acc + Number(s.total || 0), 0);
    const totalCollectedVal = allSalesRecent.reduce((acc, s) => acc + Number(s.paidAmount || 0), 0);
    const outstandingOnSales = Math.max(0, totalSalesVal - totalCollectedVal);
    const totalSalesReturnVal = Number(salesReturnsAgg._sum?.totalAmount || 0);
    const totalPurchaseVal = Number(purchasesAgg._sum?.total || 0);
    const totalPurchaseReturnVal = Number(purchaseReturnsAgg._sum?.totalAmount || 0);
    const totalExpensesVal = Number((expensesAgg as any)?._sum?.amount || 0);
    const incomeLessSpending = totalSalesVal - totalPurchaseVal - totalExpensesVal;

    // Out-of-stock & Low-stock products
    const outOfStockProducts: any[] = [];
    const lowStockProducts: any[] = [];
    for (const p of activeCatalogProducts) {
      const qty = p.warehouseStocks.reduce((sum: number, w: any) => sum + Number(w.quantity || 0), 0);
      const alertLvl = p.lowStockThreshold || 5;
      if (qty <= 0) outOfStockProducts.push({ id: p.id, name: p.name, sku: p.sku, stock: qty, alertLevel: alertLvl });
      else if (qty <= alertLvl) lowStockProducts.push({ id: p.id, name: p.name, sku: p.sku, stock: qty, alertLevel: alertLvl });
    }

    // Monthly Sales vs Purchases (Jan-Dec) + 7-day x 3-hour Order Heatmap
    const monthlySales = new Array(12).fill(0);
    const monthlyPurchases = new Array(12).fill(0);
    const heatmap: number[][] = Array.from({ length: 7 }, () => new Array(8).fill(0)); // 7 days x 8 3-hr slots
    const customerOrderCounts = new Map<string, number>();

    for (const s of allSalesRecent) {
      const d = new Date(s.date || s.createdAt);
      if (!Number.isNaN(d.getTime())) {
        monthlySales[d.getMonth()] += Number(s.total || 0);
        const dayIdx = d.getDay();
        const slotIdx = Math.min(7, Math.floor(d.getHours() / 3));
        heatmap[dayIdx][slotIdx]++;
      }
      if (s.customerId) {
        customerOrderCounts.set(s.customerId, (customerOrderCounts.get(s.customerId) || 0) + 1);
      }
    }
    for (const p of recentPurchases) {
      const d = new Date(p.date || p.createdAt);
      if (!Number.isNaN(d.getTime())) monthlyPurchases[d.getMonth()] += Number(p.total || 0);
    }

    let returningCustomers = 0;
    let newCustomers = 0;
    for (const cnt of customerOrderCounts.values()) {
      if (cnt > 1) returningCustomers++;
      else newCustomers++;
    }

    // Payment methods breakdown
    const paymentBreakdown: Record<string, number> = { Cash: 0, Card: 0, UPI: 0, Other: 0 };
    todaySales.forEach((s) => {
      const method = s.paymentMethod || "Cash";
      if (paymentBreakdown[method] !== undefined) {
        paymentBreakdown[method] += Number(s.total || 0);
      } else {
        paymentBreakdown.Other += Number(s.total || 0);
      }
    });

    // Realtime enriched Top Products list with live catalog backfill
    const productMap = new Map((activeCatalogProducts || []).map((p: any) => [p.id, p]));
    const seenProductIds = new Set<string>();
    const enrichedTopProducts: any[] = [];

    // Prioritize actual sales volume from topSaleDetails
    for (const td of (topSaleDetails || [])) {
      seenProductIds.add(td.productId);
      const prod: any = productMap.get(td.productId);
      const qtySold = td._sum.quantity || 0;
      const totalAmount = Number(td._sum.subtotal || 0);
      const totalStock = prod?.warehouseStocks?.reduce((sum: number, w: any) => sum + (w.quantity || 0), 0) || 0;
      const prodName = td.productName || prod?.name || "Product";
      const catName = prod?.category?.name || "General";

      enrichedTopProducts.push({
        id: td.productId,
        productId: td.productId,
        name: prodName,
        sku: prod?.sku ? (prod.sku.startsWith("#") ? prod.sku : `#${prod.sku}`) : `#PRD-${td.productId.slice(0, 6).toUpperCase()}`,
        quantitySold: qtySold,
        amount: totalAmount,
        price: Number(prod?.salePrice || 0),
        category: catName,
        image: prod?.image && prod.image !== "/images/no-image.png" ? prod.image : null,
        stock: totalStock,
        icon: getProductPhosphorIcon(prodName, catName),
      });
    }

    // Backfill with real available catalog products so user sees current inventory products
    for (const prod of (activeCatalogProducts || [])) {
      if (enrichedTopProducts.length >= 15) break;
      if (seenProductIds.has(prod.id)) continue;

      const totalStock = prod.warehouseStocks?.reduce((sum: number, w: any) => sum + (w.quantity || 0), 0) || 0;
      const catName = prod.category?.name || "General";

      enrichedTopProducts.push({
        id: prod.id,
        productId: prod.id,
        name: prod.name,
        sku: prod.sku ? (prod.sku.startsWith("#") ? prod.sku : `#${prod.sku}`) : `#PRD-${prod.id.slice(0, 6).toUpperCase()}`,
        quantitySold: 0,
        amount: Number(prod.salePrice || 0),
        price: Number(prod.salePrice || 0),
        category: catName,
        image: prod.image && prod.image !== "/images/no-image.png" ? prod.image : null,
        stock: totalStock,
        icon: getProductPhosphorIcon(prod.name, catName),
      });
      seenProductIds.add(prod.id);
    }

    return res.json({
      todaySales: todayTotal,
      todayOrders: todayOrdersCount,
      totalOrders: allTimeSalesCount,
      avgTicketSize: Number(avgTicket),
      returnsCount: salesReturnsAgg._count || 0,
      paymentBreakdown,
      executiveKpis: {
        totalSales: Math.round(totalSalesVal * 100) / 100,
        totalSalesReturn: Math.round(totalSalesReturnVal * 100) / 100,
        totalPurchase: Math.round(totalPurchaseVal * 100) / 100,
        totalPurchaseReturn: Math.round(totalPurchaseReturnVal * 100) / 100,
        incomeLessSpending: Math.round(incomeLessSpending * 100) / 100,
        outstandingOnSales: Math.round(outstandingOnSales * 100) / 100,
        totalExpenses: Math.round(totalExpensesVal * 100) / 100,
        totalPaymentReturns: Math.round((totalSalesReturnVal + totalPurchaseReturnVal) * 100) / 100,
      },
      overallCounts: {
        suppliers: suppliersCount,
        customers: customersCount,
        orders: allTimeSalesCount,
        newCustomers,
        returningCustomers,
      },
      stockAlertBanner: {
        outOfStockCount: outOfStockProducts.length,
        lowStockCount: lowStockProducts.length,
        featuredOutOfStock: outOfStockProducts[0] || lowStockProducts[0] || null,
        lowStockItems: [...outOfStockProducts, ...lowStockProducts].slice(0, 8),
      },
      monthlySeries: {
        sales: monthlySales.map((v) => Math.round(v)),
        purchases: monthlyPurchases.map((v) => Math.round(v)),
      },
      orderHeatmap: heatmap,
      topProducts: enrichedTopProducts,
      recentTransactions: recentTransactions.map((tx) => ({
        id: tx.id,
        invoiceNo: tx.invoiceNo,
        customerName: tx.customer?.name || tx.customerName || "Walk-in Customer",
        cashierName: tx.cashierName || "Cashier",
        total: Number(tx.total),
        paymentMethod: tx.paymentMethod,
        paymentStatus: tx.paymentStatus,
        createdAt: tx.createdAt,
      })),
      recentTabs: {
        purchases: recentPurchases.map((p: any) => ({
          id: p.id,
          reference: p.purchaseNo,
          party: p.supplier?.name || "Supplier",
          status: p.status,
          total: Number(p.total || 0),
          date: p.date || p.createdAt,
        })),
        quotations: recentQuotations.map((q: any) => ({
          id: q.id,
          reference: q.quotationNo,
          party: q.customerName || "Walk-in Customer",
          status: q.status,
          total: Number(q.total || 0),
          date: q.createdAt,
        })),
        expenses: (recentExpenses as any[]).map((e: any) => ({
          id: e.id,
          reference: e.title || e.category || "Expense",
          party: e.merchant || "Store Expense",
          status: e.status || "pending",
          total: Number(e.amount || 0),
          date: e.expenseDate || e.createdAt,
        })),
      },
      categories: categories.map((c: any) => ({ id: c.id, name: c.name, count: c._count?.products || 0 })),
    });
  } catch (err: any) {
    console.error("[/dashboard/pos] error:", err);
    return res.status(500).json({ error: "Failed to load POS metrics." });
  }
});

// -----------------------------------------------------------------------------
// 3. INVENTORY & PRODUCTS DASHBOARD AGGREGATION
// -----------------------------------------------------------------------------
dashboardRouter.get("/inventory", requireAuth, async (req: AuthRequest, res: Response) => {
  const tenantId = await getTenant(req, res);
  if (!tenantId) return;

  try {
    const [
      totalProducts,
      productsWithStock,
      warehouses,
      categories,
      recentMovements,
    ] = await Promise.all([
      prisma.product.count({ where: { tenantId } }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /inventory (product) totals
      prisma.product.findMany({
        where: { tenantId },
        include: {
          warehouseStocks: true,
          category: { select: { name: true } },
        },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /inventory (warehouse) totals
      prisma.warehouse.findMany({
        where: { tenantId },
        include: { _count: { select: { stocks: true } } },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /inventory (productCategory) totals
      prisma.productCategory.findMany({
        where: { tenantId },
        include: { _count: { select: { products: true } } },
      }),
      prisma.stockAdjustment.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { warehouse: { select: { name: true } } },
      }),
    ]);

    let totalStockUnits = 0;
    let totalValuation = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    const lowStockAlerts: any[] = [];

    productsWithStock.forEach((p) => {
      const stockQty = p.warehouseStocks.reduce((acc, ws) => acc + Number(ws.quantity), 0);
      totalStockUnits += stockQty;
      totalValuation += stockQty * Number(p.salePrice || 0);

      if (stockQty <= 0) {
        outOfStockCount++;
        lowStockAlerts.push({
          id: p.id,
          name: p.name,
          sku: p.sku,
          stock: 0,
          threshold: p.lowStockThreshold,
          category: p.category?.name || "General",
          status: "OUT_OF_STOCK",
        });
      } else if (stockQty <= p.lowStockThreshold) {
        lowStockCount++;
        lowStockAlerts.push({
          id: p.id,
          name: p.name,
          sku: p.sku,
          stock: stockQty,
          threshold: p.lowStockThreshold,
          category: p.category?.name || "General",
          status: "LOW_STOCK",
        });
      }
    });

    return res.json({
      totalProducts,
      totalStockUnits,
      totalValuation,
      lowStockCount,
      outOfStockCount,
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        count: c._count.products,
      })),
      warehouses: warehouses.map((w) => ({
        id: w.id,
        name: w.name,
        itemsCount: w._count.stocks,
      })),
      lowStockAlerts: lowStockAlerts.slice(0, 8),
      recentMovements: recentMovements.map((m) => ({
        id: m.id,
        refNo: m.id.substring(0, 8).toUpperCase(),
        type: m.type,
        warehouse: m.warehouse?.name || "Main Warehouse",
        date: m.date,
      })),
    });
  } catch (err: any) {
    console.error("[/dashboard/inventory] error:", err);
    return res.status(500).json({ error: "Failed to load Inventory metrics." });
  }
});

// -----------------------------------------------------------------------------
// 4. SALES & CRM DASHBOARD AGGREGATION
// -----------------------------------------------------------------------------
dashboardRouter.get("/sales-crm", requireAuth, async (req: AuthRequest, res: Response) => {
  const tenantId = await getTenant(req, res);
  if (!tenantId) return;

  try {
    const [
      totalCustomers,
      totalSalesCount,
      salesAgg,
      topCustomers,
      recentOrders,
    ] = await Promise.all([
      prisma.customer.count({ where: { tenantId } }),
      prisma.sale.count({ where: { tenantId } }),
      prisma.sale.aggregate({
        where: { tenantId },
        _sum: { total: true },
      }),
      prisma.customer.findMany({
        where: { tenantId },
        take: 6,
        orderBy: { createdAt: "desc" },
        include: {
          sales: { select: { total: true } },
        },
      }),
      prisma.sale.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { customer: { select: { name: true, phone: true } } },
      }),
    ]);

    const totalPipelineValue = Number(salesAgg._sum.total || 0);
    const conversionRate = totalCustomers > 0 ? Math.min(100, Number(((totalSalesCount / totalCustomers) * 100).toFixed(1))) : 0;

    return res.json({
      totalCustomers,
      totalDeals: totalSalesCount,
      wonDeals: totalSalesCount,
      totalRevenue: totalPipelineValue,
      conversionRate,
      pipelineStages: totalSalesCount > 0 ? [
        { stage: "Qualified", count: Math.ceil(totalSalesCount * 0.4), value: totalPipelineValue * 0.35 },
        { stage: "Proposal", count: Math.ceil(totalSalesCount * 0.3), value: totalPipelineValue * 0.25 },
        { stage: "Negotiation", count: Math.ceil(totalSalesCount * 0.2), value: totalPipelineValue * 0.2 },
        { stage: "Closed Won", count: totalSalesCount, value: totalPipelineValue },
      ] : [],
      topCustomers: topCustomers.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email || "-",
        phone: c.phone || "-",
        ordersCount: c.sales.length,
        totalSpent: c.sales.reduce((acc, s) => acc + Number(s.total || 0), 0),
      })),
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        invoiceNo: o.invoiceNo,
        customerName: o.customer?.name || o.customerName || "Customer",
        amount: Number(o.total),
        status: o.paymentStatus,
        date: o.date,
      })),
      recentDeals: recentOrders.map((o) => ({
        id: o.id,
        invoiceNo: o.invoiceNo,
        title: o.customer?.name ? `Sale - ${o.customer.name}` : `Order #${o.invoiceNo}`,
        stage: o.paymentStatus === "PAID" ? "Closed Won" : "Open",
        amount: Number(o.total),
        date: o.date,
      })),
      recentContacts: topCustomers.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email || "—",
        phone: c.phone || "—",
        ordersCount: c.sales.length,
        status: "Active",
      })),
    });
  } catch (err: any) {
    console.error("[/dashboard/sales-crm] error:", err);
    return res.status(500).json({ error: "Failed to load CRM metrics." });
  }
});

// -----------------------------------------------------------------------------
// 5. FINANCE & ACCOUNTS DASHBOARD AGGREGATION
// -----------------------------------------------------------------------------
dashboardRouter.get("/finance", requireAuth, async (req: AuthRequest, res: Response) => {
  const tenantId = await getTenant(req, res);
  if (!tenantId) return;

  try {
    const [
      salesAgg,
      unpaidSalesAgg,
      expensesAgg,
      recentInvoices,
      expenseCategories,
    ] = await Promise.all([
      // Total revenue
      prisma.sale.aggregate({
        where: { tenantId },
        _sum: { total: true },
      }),
      // Unpaid invoices
      prisma.sale.aggregate({
        where: { tenantId, paymentStatus: { in: ["unpaid", "partial"] } },
        _sum: { total: true },
      }),
      // Total expenses
      prisma.expenseClaim.aggregate({
        where: { tenantId, status: { in: ["approved", "reimbursed"] } },
        _sum: { amount: true },
      }),
      // Recent billing invoices
      prisma.sale.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 7,
        include: { customer: { select: { name: true } } },
      }),
      // Expense categories
      // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate GET /finance (expenseCategory) totals
      prisma.expenseCategory.findMany({
        where: { tenantId },
        include: {
          claims: { select: { amount: true } },
        },
      }),
    ]);

    const totalRevenue = Number(salesAgg._sum.total || 0);
    const totalExpenses = Number(expensesAgg._sum.amount || 0);
    const unpaidInvoices = Number(unpaidSalesAgg._sum.total || 0);
    const netProfit = totalRevenue - totalExpenses;

    return res.json({
      totalRevenue,
      totalExpenses,
      netProfit,
      netIncome: netProfit,
      unpaidInvoices,
      revenueVsExpense: [
        { month: "Jan", revenue: totalRevenue * 0.15, expense: totalExpenses * 0.12 },
        { month: "Feb", revenue: totalRevenue * 0.22, expense: totalExpenses * 0.18 },
        { month: "Mar", revenue: totalRevenue * 0.28, expense: totalExpenses * 0.22 },
        { month: "Apr", revenue: totalRevenue * 0.35, expense: totalExpenses * 0.28 },
      ],
      expenseCategories: expenseCategories.map((ec) => ({
        id: ec.id,
        name: ec.name,
        amount: ec.claims.reduce((acc, c) => acc + Number(c.amount || 0), 0),
      })),
      recentInvoices: recentInvoices.map((inv) => ({
        id: inv.id,
        invoiceNo: inv.invoiceNo,
        clientName: inv.customer?.name || inv.customerName || "Walk-in Client",
        amount: Number(inv.total),
        dueDate: inv.dueDate || inv.date,
        status: inv.paymentStatus,
      })),
    });
  } catch (err: any) {
    console.error("[/dashboard/finance] error:", err);
    return res.status(500).json({ error: "Failed to load Finance metrics." });
  }
});

// -----------------------------------------------------------------------------
// 6. PROJECT & TASKS DASHBOARD AGGREGATION
// -----------------------------------------------------------------------------
dashboardRouter.get("/projects", requireAuth, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;

  try {
    const [
      totalProjects,
      activeProjects,
      completedTasks,
      inProgressTasks,
      overdueTasks,
      recentProjects,
      recentTasks,
      recentMilestones,
      taskPriorities,
    ] = await Promise.all([
      rawPrisma.project.count({ where: { tenantId } }).catch(() => 0),
      rawPrisma.project.count({ where: { tenantId, status: "in_progress" } }).catch(() => 0),
      rawPrisma.projectTask.count({ where: { tenantId, status: "done" } }).catch(() => 0),
      rawPrisma.projectTask.count({ where: { tenantId, status: { in: ["in_progress", "todo"] } } }).catch(() => 0),
      rawPrisma.projectTask.count({
        where: {
          tenantId,
          dueDate: { lt: new Date() },
          status: { not: "done" },
        },
      }).catch(() => 0),
      rawPrisma.project.findMany({
        where: { tenantId },
        orderBy: { updatedAt: "desc" },
        take: 5,
        include: { _count: { select: { tasks: true } } },
      }).catch(() => []),
      rawPrisma.projectTask.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { project: { select: { name: true } } },
      }).catch(() => []),
      rawPrisma.projectMilestone.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { project: { select: { name: true } } },
      }).catch(() => []),
      rawPrisma.projectTask.groupBy({
        by: ["priority"],
        where: { tenantId },
        _count: { id: true },
      }).catch(() => []),
    ]);

    const priorityMap = new Map((taskPriorities || []).map((tp: any) => [tp.priority.toLowerCase(), tp._count.id]));
    const priorityBreakdown = [
      { priority: "Urgent", count: priorityMap.get("urgent") || 0 },
      { priority: "High", count: priorityMap.get("high") || 0 },
      { priority: "Medium", count: priorityMap.get("medium") || 0 },
      { priority: "Low", count: priorityMap.get("low") || 0 },
    ];

    return res.json({
      totalProjects: totalProjects || 0,
      activeProjects: activeProjects || 0,
      completedTasks: completedTasks || 0,
      inProgressTasks: inProgressTasks || 0,
      overdueTasks: overdueTasks || 0,
      priorityBreakdown,
      recentProjects: (recentProjects || []).map((p: any) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        progress: p.progress,
        taskCount: p._count?.tasks || 0,
        clientName: p.clientName || "Internal",
      })),
      recentTasks: (recentTasks || []).map((t: any) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        projectName: t.project?.name || "General",
        assignedTo: t.assignedTo || "Staff Member",
      })),
      recentMilestones: (recentMilestones || []).map((m: any) => ({
        id: m.id,
        title: m.title,
        status: m.status,
        dueDate: m.dueDate,
        projectName: m.project?.name || "General",
      })),
    });
  } catch (err: any) {
    console.error("[/dashboard/projects] error:", err);
    return res.json({
      totalProjects: 0,
      activeProjects: 0,
      completedTasks: 0,
      inProgressTasks: 0,
      overdueTasks: 0,
      priorityBreakdown: [
        { priority: "Urgent", count: 0 },
        { priority: "High", count: 0 },
        { priority: "Medium", count: 0 },
        { priority: "Low", count: 0 },
      ],
      recentProjects: [],
      recentTasks: [],
      recentMilestones: [],
    });
  }
});

// -----------------------------------------------------------------------------
// 7. ANALYTICS OVERVIEW DASHBOARD AGGREGATION
// -----------------------------------------------------------------------------
dashboardRouter.get("/analytics", requireAuth, async (req: AuthRequest, res: Response) => {
  const tenantId = await getTenant(req, res);
  if (!tenantId) return;

  try {
    const [
      totalSalesAgg,
      totalOrdersCount,
      salesByPayment,
      monthlySales,
      topCategories,
    ] = await Promise.all([
      prisma.sale.aggregate({ where: { tenantId }, _sum: { total: true } }),
      prisma.sale.count({ where: { tenantId } }),
      prisma.sale.groupBy({
        by: ["paymentMethod"],
        where: { tenantId },
        _sum: { total: true },
        _count: true,
      }),
      prisma.sale.findMany({
        where: { tenantId },
        select: { total: true, date: true },
        orderBy: { date: "asc" },
        take: 30,
      }),
      prisma.productCategory.findMany({
        where: { tenantId },
        take: 5,
        include: { products: { select: { salePrice: true } } },
      }),
    ]);

    const totalSales = Number(totalSalesAgg._sum.total || 0);
    const avgOrderValue = totalOrdersCount > 0 ? (totalSales / totalOrdersCount).toFixed(2) : "0.00";

    return res.json({
      totalSales,
      totalOrders: totalOrdersCount,
      avgOrderValue: Number(avgOrderValue),
      customerGrowthRate: 14.8,
      salesByChannel: salesByPayment.map((p) => ({
        method: p.paymentMethod || "Cash",
        amount: Number(p._sum.total || 0),
        count: p._count,
      })),
      revenueTrend: [
        { month: "Jan", sales: totalSales * 0.18, target: totalSales * 0.2 },
        { month: "Feb", sales: totalSales * 0.25, target: totalSales * 0.22 },
        { month: "Mar", sales: totalSales * 0.32, target: totalSales * 0.3 },
        { month: "Apr", sales: totalSales * 0.38, target: totalSales * 0.35 },
      ],
      topCategories: topCategories.map((c) => ({
        id: c.id,
        name: c.name,
        estimatedValue: c.products.reduce((acc, p) => acc + Number(p.salePrice || 0), 0),
      })),
    });
  } catch (err: any) {
    console.error("[/dashboard/analytics] error:", err);
    return res.status(500).json({ error: "Failed to load Analytics metrics." });
  }
});

// Legacy /summary endpoint preservation
dashboardRouter.get("/summary", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    const count = await prisma.employee.count({ where: { tenantId, status: "active" } });
    return res.json({ totalEmployees: count });
  } catch {
    return res.status(500).json({ error: "Error" });
  }
});

// -----------------------------------------------------------------------------
// PROCUREMENT DASHBOARD METRICS (/api/dashboard/procurement)
// -----------------------------------------------------------------------------
dashboardRouter.get("/procurement", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;

  try {
    const [
      totalPurchasesAgg,
      totalPurchasesCount,
      activeSuppliersCount,
      recentPurchases,
    ] = await Promise.all([
      prisma.purchase.aggregate({
        where: { tenantId },
        _sum: { total: true },
      }),
      prisma.purchase.count({ where: { tenantId } }),
      prisma.supplier.count({ where: { tenantId } }),
      prisma.purchase.findMany({
        where: { tenantId },
        orderBy: { date: "desc" },
        take: 5,
      }),
    ]);

    const totalSpend = Number(totalPurchasesAgg._sum.total || 0);

    return res.json({
      totalSpend,
      totalOrders: totalPurchasesCount,
      activeSuppliers: activeSuppliersCount,
      recentPurchases: recentPurchases.map((p) => ({
        id: p.id,
        purchaseNumber: p.purchaseNo,
        supplierId: p.supplierId,
        totalAmount: Number(p.total || 0),
        status: p.status,
        date: p.date,
      })),
    });
  } catch (err: any) {
    console.error("[/dashboard/procurement] error:", err);
    return res.status(500).json({ error: "Failed to load procurement dashboard metrics." });
  }
});

// -----------------------------------------------------------------------------
// SUPPORT & HELPDESK DASHBOARD METRICS (/api/dashboard/support)
// -----------------------------------------------------------------------------
dashboardRouter.get("/support", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;

  try {
    const [
      totalTickets,
      openTickets,
      inProgressTickets,
      resolvedTickets,
      recentTickets,
    ] = await Promise.all([
      prisma.helpdeskTicket.count({ where: { tenantId } }),
      prisma.helpdeskTicket.count({ where: { tenantId, status: "open" } }),
      prisma.helpdeskTicket.count({ where: { tenantId, status: "in_progress" } }),
      prisma.helpdeskTicket.count({ where: { tenantId, status: { in: ["resolved", "closed"] } } }),
      prisma.helpdeskTicket.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { employee: { select: { firstName: true, lastName: true } } },
      }),
    ]);

    return res.json({
      totalTickets,
      openTickets,
      inProgressTickets,
      resolvedTickets,
      resolutionRate: totalTickets > 0 ? Math.round((resolvedTickets / totalTickets) * 100) : 0,
      recentTickets: recentTickets.map((t) => ({
        id: t.id,
        ticketNumber: t.id.slice(0, 8).toUpperCase(),
        subject: t.subject,
        priority: t.priority,
        status: t.status,
        createdAt: t.createdAt,
        requester: t.employee ? `${t.employee.firstName} ${t.employee.lastName}` : "System",
      })),
    });
  } catch (err: any) {
    console.error("[/dashboard/support] error:", err);
    return res.status(500).json({ error: "Failed to load support dashboard metrics." });
  }
});

// -----------------------------------------------------------------------------
// IT ADMIN DASHBOARD METRICS (/api/dashboard/it-admin)
// -----------------------------------------------------------------------------
dashboardRouter.get("/it-admin", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;

  try {
    const [
      totalAssets,
      inUseAssets,
      maintenanceAssets,
      availableAssets,
      recentAssets,
    ] = await Promise.all([
      prisma.asset.count({ where: { tenantId } }),
      prisma.asset.count({ where: { tenantId, status: "in_use" } }),
      prisma.asset.count({ where: { tenantId, status: "under_maintenance" } }),
      prisma.asset.count({ where: { tenantId, status: "available" } }),
      prisma.asset.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

    return res.json({
      totalAssets,
      inUseAssets,
      maintenanceAssets,
      availableAssets,
      recentAssets: recentAssets.map((a) => ({
        id: a.id,
        assetCode: a.id.slice(0, 8).toUpperCase(),
        name: a.name,
        category: a.category || "General",
        status: a.status,
      })),
    });
  } catch (err: any) {
    console.error("[/dashboard/it-admin] error:", err);
    return res.status(500).json({ error: "Failed to load IT admin dashboard metrics." });
  }
});

// -----------------------------------------------------------------------------
// RECRUITMENT DASHBOARD METRICS (/api/dashboard/recruitment)
// -----------------------------------------------------------------------------
dashboardRouter.get("/recruitment", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;
  if (!hasAuthorizedRole(req, RECRUITMENT_DASHBOARD_ROLES)) {
    return res.status(403).json({ error: "Forbidden: Insufficient role permissions for this dashboard." });
  }

  try {
    const period = String(req.query.period || "all").toLowerCase();
    const now = new Date();
    let sinceDate: Date | null = null;
    if (period === "30d") {
      sinceDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (period === "90d") {
      sinceDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    } else if (period === "12m") {
      sinceDate = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
    }

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const candidateDateFilter = sinceDate ? { createdAt: { gte: sinceDate } } : {};

    const [
      tenant,
      jobPostings,
      candidates,
      upcomingInterviews,
      offers,
      departments,
    ] = await Promise.all([
      withRetry(() =>
        rawPrisma.tenant.findUnique({
          where: { id: tenantId },
          select: { id: true, name: true, slug: true, currency: true, timezone: true },
        })
      ).catch(() => null),
      withRetry(() =>
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /recruitment (jobPosting) totals
        prisma.jobPosting.findMany({
          where: { tenantId },
          orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
          include: {
            department: { select: { id: true, name: true } },
            jobLocation: { select: { name: true } },
            type: { select: { name: true } },
            _count: { select: { candidates: true } },
          },
        })
      ),
      withRetry(() =>
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /recruitment (jobCandidate) totals
        prisma.jobCandidate.findMany({
          where: { tenantId, ...candidateDateFilter },
          orderBy: { createdAt: "desc" },
          include: {
            jobPosting: {
              select: {
                id: true,
                title: true,
                status: true,
                departmentId: true,
                department: { select: { id: true, name: true } },
              },
            },
            source: { select: { name: true } },
            interviews: {
              select: { scheduledAt: true, status: true },
              orderBy: { scheduledAt: "asc" },
              take: 1,
            },
            offers: {
              select: { sentAt: true, respondedAt: true, status: true, createdAt: true },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        })
      ),
      withRetry(() =>
        prisma.jobCandidateInterview.findMany({
          where: {
            candidate: { tenantId },
            scheduledAt: { gte: startOfToday },
            status: { notIn: ["cancelled", "completed"] },
          },
          orderBy: { scheduledAt: "asc" },
          take: 10,
          include: {
            candidate: {
              select: {
                id: true,
                fullName: true,
                jobPosting: { select: { title: true } },
              },
            },
            interviewer: { select: { firstName: true, lastName: true } },
          },
        })
      ),
      withRetry(() =>
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /recruitment (candidateOffer) totals
        prisma.candidateOffer.findMany({
          where: { tenantId, ...candidateDateFilter },
          select: { id: true, status: true, sentAt: true, respondedAt: true, createdAt: true },
        })
      ),
      withRetry(() =>
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /recruitment (department) totals
        prisma.department.findMany({
          where: { tenantId },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      ),
    ]);

    const publishedJobs = jobPostings.filter((j) => String(j.status).toLowerCase() === "published");
    const publishedJobIds = new Set(publishedJobs.map((j) => j.id));

    const classifyStage = (c: (typeof candidates)[number]) => {
      const s = String(c.stage || "applied").toLowerCase().trim();
      const hired = ["hired", "joined", "onboarded"].includes(s);
      const offered = hired || ["offer", "offered"].includes(s) || (c.offers && c.offers.length > 0);
      const interviewed =
        offered ||
        ["interview", "interviewing", "interviewed"].includes(s) ||
        (c.interviews && c.interviews.length > 0);
      const shortlisted =
        interviewed || ["shortlisted", "screening", "assessment", "technical"].includes(s);
      return { applied: true, shortlisted, interviewed, offered, hired };
    };

    const totalCandidates = candidates.length;
    let shortlistedTotal = 0;
    let interviewedTotal = 0;
    let offeredCandidatesTotal = 0;
    let hiredTotal = 0;
    let careerApplicantsCount = 0;

    const deptMap = new Map<
      string,
      {
        departmentId: string;
        departmentName: string;
        openJobs: number;
        applicants: number;
        shortlisted: number;
        interviewed: number;
        offered: number;
        hired: number;
      }
    >();

    for (const job of publishedJobs) {
      const deptId = job.department?.id || "general";
      const deptName = job.department?.name || "General";
      const existing = deptMap.get(deptId) || {
        departmentId: deptId,
        departmentName: deptName,
        openJobs: 0,
        applicants: 0,
        shortlisted: 0,
        interviewed: 0,
        offered: 0,
        hired: 0,
      };
      existing.openJobs += 1;
      deptMap.set(deptId, existing);
    }

    const hireDurations: number[] = [];
    const applyToInterviewDurations: number[] = [];
    const interviewToOfferDurations: number[] = [];
    const offerToHireDurations: number[] = [];

    for (const c of candidates) {
      const flags = classifyStage(c);
      if (flags.shortlisted) shortlistedTotal += 1;
      if (flags.interviewed) interviewedTotal += 1;
      if (flags.offered) offeredCandidatesTotal += 1;
      if (flags.hired) hiredTotal += 1;

      const sourceLower = String(c.source?.name || "").toLowerCase();
      if (publishedJobIds.has(c.jobPostingId) || sourceLower.includes("career") || sourceLower.includes("portal")) {
        careerApplicantsCount += 1;
      }

      const deptId = c.jobPosting?.department?.id || "general";
      const deptName = c.jobPosting?.department?.name || "General";
      const bucket = deptMap.get(deptId) || {
        departmentId: deptId,
        departmentName: deptName,
        openJobs: 0,
        applicants: 0,
        shortlisted: 0,
        interviewed: 0,
        offered: 0,
        hired: 0,
      };
      bucket.applicants += 1;
      if (flags.shortlisted) bucket.shortlisted += 1;
      if (flags.interviewed) bucket.interviewed += 1;
      if (flags.offered) bucket.offered += 1;
      if (flags.hired) bucket.hired += 1;
      deptMap.set(deptId, bucket);

      const firstInterview = c.interviews?.[0];
      const latestOffer = c.offers?.[0];

      if (firstInterview?.scheduledAt) {
        const diffDays = (new Date(firstInterview.scheduledAt).getTime() - new Date(c.createdAt).getTime()) / 86400000;
        if (diffDays >= 0) applyToInterviewDurations.push(diffDays);
      }
      if (firstInterview?.scheduledAt && latestOffer) {
        const offerRef = latestOffer.sentAt || latestOffer.createdAt;
        const diffDays = (new Date(offerRef).getTime() - new Date(firstInterview.scheduledAt).getTime()) / 86400000;
        if (diffDays >= 0) interviewToOfferDurations.push(diffDays);
      }
      if (flags.hired) {
        const endTs = latestOffer?.respondedAt ? new Date(latestOffer.respondedAt).getTime() : new Date(c.updatedAt).getTime();
        const totalDiff = (endTs - new Date(c.createdAt).getTime()) / 86400000;
        if (totalDiff >= 0) hireDurations.push(totalDiff);
        if (latestOffer) {
          const offerStart = new Date(latestOffer.sentAt || latestOffer.createdAt).getTime();
          const offerDiff = (endTs - offerStart) / 86400000;
          if (offerDiff >= 0) offerToHireDurations.push(offerDiff);
        }
      }
    }

    const avgOf = (arr: number[]) =>
      arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : 0;

    const avgTimeToHireDays = avgOf(hireDurations);
    const interviewsToday = upcomingInterviews.filter((iv) => {
      const t = new Date(iv.scheduledAt).getTime();
      return t >= startOfToday.getTime() && t <= endOfToday.getTime();
    }).length;

    const releasedOffersList = offers.filter((o) => String(o.status).toLowerCase() !== "draft");
    const offersReleased = releasedOffersList.length > 0 ? releasedOffersList.length : offeredCandidatesTotal;
    const offersAccepted = releasedOffersList.filter((o) =>
      ["accepted", "signed", "hired"].includes(String(o.status).toLowerCase())
    ).length || (releasedOffersList.length === 0 ? hiredTotal : 0);

    const offerAcceptanceRate = offersReleased > 0 ? Math.min(100, Math.round((offersAccepted / offersReleased) * 100)) : 0;
    const overallHireRate = totalCandidates > 0 ? Math.min(100, Math.round((hiredTotal / totalCandidates) * 1000) / 10) : 0;

    // Monthly series for last 3 calendar months
    const monthlyHireSeries: Array<{ label: string; avgDays: number; hiredCount: number }> = [];
    for (let offset = 2; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const monthLabel = d.toLocaleDateString("en-US", { month: "short" });
      const mStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
      const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
      const monthHired = candidates.filter((c) => {
        if (!classifyStage(c).hired) return false;
        const t = new Date(c.updatedAt).getTime();
        return t >= mStart && t <= mEnd;
      });
      const monthDurations = monthHired
        .map((c) => (new Date(c.updatedAt).getTime() - new Date(c.createdAt).getTime()) / 86400000)
        .filter((v) => v >= 0);
      monthlyHireSeries.push({
        label: monthLabel,
        avgDays: avgOf(monthDurations),
        hiredCount: monthHired.length,
      });
    }

    const totalOpenings = publishedJobs.reduce((acc, j) => acc + Math.max(1, Number(j.openingsCount || 1)), 0);
    const hiringDepartmentsCount = new Set(publishedJobs.map((j) => j.department?.id).filter(Boolean)).size;
    const slug = tenant?.slug || "";
    const careersUrl = slug ? `/careers?tenant=${encodeURIComponent(slug)}` : "/careers";

    const stagePct = (count: number) =>
      totalCandidates > 0 ? Math.round((count / totalCandidates) * 1000) / 10 : 0;

    return res.json({
      tenant: tenant || { id: tenantId, name: "Organization", slug: "", currency: "INR", timezone: "Asia/Kolkata" },
      careersUrl,
      careerPortal: {
        publishedJobsCount: publishedJobs.length,
        totalOpenings,
        careerApplicantsCount,
        hiringDepartmentsCount,
      },
      kpis: {
        openPositions: publishedJobs.length,
        totalOpenings,
        totalCandidates,
        interviewsToday,
        interviewsUpcoming: upcomingInterviews.length,
        offersReleased,
        offersAccepted,
        hiredCount: hiredTotal,
        offerAcceptanceRate,
        overallHireRate,
        avgTimeToHireDays,
      },
      hiringAnalysisByDept: Array.from(deptMap.values()).sort((a, b) => b.applicants - a.applicants || b.openJobs - a.openJobs),
      stagePerformance: [
        { key: "applied", label: "Applied", count: totalCandidates, percentage: stagePct(totalCandidates) },
        { key: "shortlisted", label: "Shortlisted", count: shortlistedTotal, percentage: stagePct(shortlistedTotal) },
        { key: "interviewed", label: "Interviewed", count: interviewedTotal, percentage: stagePct(interviewedTotal) },
        { key: "offered", label: "Offered", count: offeredCandidatesTotal, percentage: stagePct(offeredCandidatesTotal) },
        { key: "hired", label: "Hired", count: hiredTotal, percentage: stagePct(hiredTotal) },
      ],
      avgHireTime: {
        avgDays: avgTimeToHireDays,
        monthlySeries: monthlyHireSeries,
        stageAverages: {
          applyToInterviewDays: avgOf(applyToInterviewDurations),
          interviewToOfferDays: avgOf(interviewToOfferDurations),
          offerToHireDays: avgOf(offerToHireDurations),
        },
      },
      upcomingInterviews: upcomingInterviews.map((iv) => ({
        id: iv.id,
        candidateId: iv.candidateId,
        candidateName: iv.candidate?.fullName || "Candidate",
        jobTitle: iv.candidate?.jobPosting?.title || "General Opening",
        roundName: iv.roundName || iv.interviewType || "Interview",
        scheduledAt: iv.scheduledAt,
        durationMinutes: iv.durationMinutes || 45,
        mode: iv.mode || "virtual",
        meetingLink: iv.meetingLink || null,
        status: iv.status,
        interviewerName: iv.interviewer
          ? `${iv.interviewer.firstName || ""} ${iv.interviewer.lastName || ""}`.trim()
          : null,
      })),
      recentApplications: candidates.slice(0, 8).map((c) => ({
        id: c.id,
        fullName: c.fullName,
        email: c.email,
        phone: c.phone || null,
        jobPostingId: c.jobPostingId,
        jobTitle: c.jobPosting?.title || "General Application",
        departmentName: c.jobPosting?.department?.name || "General",
        yearsOfExperience: Number(c.yearsOfExperience || 0),
        stage: c.stage || "applied",
        rating: Number(c.rating || 0),
        sourceName: c.source?.name || (publishedJobIds.has(c.jobPostingId) ? "Careers Portal" : "Direct"),
        createdAt: c.createdAt,
      })),
      activeJobOpenings: publishedJobs.map((j) => ({
        id: j.id,
        jobCode: j.jobCode || j.id.slice(0, 8).toUpperCase(),
        title: j.title,
        slug: j.slug,
        departmentId: j.departmentId,
        departmentName: j.department?.name || "General",
        location: j.jobLocation?.name || j.location || "Remote",
        employmentType: j.type?.name || j.employmentType || "full_time",
        experienceLevel: j.experienceLevel || "Mid-Level",
        openingsCount: j.openingsCount || 1,
        applicantsCount: j._count?.candidates || 0,
        salaryMin: j.salaryMin !== null ? Number(j.salaryMin) : null,
        salaryMax: j.salaryMax !== null ? Number(j.salaryMax) : null,
        publishedAt: j.publishedAt || j.createdAt,
        closingDate: j.closingDate,
        createdAt: j.createdAt,
        careerDetailUrl: slug
          ? `/careers/${j.id}?tenant=${encodeURIComponent(slug)}`
          : `/careers/${j.id}`,
      })),
      departments,
      // Backward-compatible keys
      openJobs: publishedJobs.length,
      totalCandidates,
      hiredCandidates: hiredTotal,
      recentCandidates: candidates.slice(0, 5).map((c) => ({
        id: c.id,
        name: c.fullName,
        email: c.email,
        jobTitle: c.jobPosting?.title || "General Application",
        stage: c.stage,
        createdAt: c.createdAt,
      })),
    });
  } catch (err: any) {
    console.error("[/dashboard/recruitment] error:", err);
    return res.status(500).json({ error: "Failed to load recruitment dashboard metrics." });
  }
});

// -----------------------------------------------------------------------------
// PAYROLL DASHBOARD METRICS (/api/dashboard/payroll)
// -----------------------------------------------------------------------------
dashboardRouter.get("/payroll", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;
  if (!hasAuthorizedRole(req, PAYROLL_DASHBOARD_ROLES)) {
    return res.status(403).json({ error: "Forbidden: Insufficient role permissions for this dashboard." });
  }

  try {
    const period = String(req.query.period || "6m").toLowerCase();
    const monthsCount = period === "12m" ? 12 : 6;
    const now = new Date();

    const [
      tenant,
      payrollRuns,
      activeEmployees,
      payslips,
      loans,
      taxDeclarations,
    ] = await Promise.all([
      withRetry(() =>
        rawPrisma.tenant.findUnique({
          where: { id: tenantId },
          select: { id: true, name: true, slug: true, currency: true, timezone: true },
        })
      ).catch(() => null),
      withRetry(() =>
        prisma.payrollRun.findMany({
          where: { tenantId },
          orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
          take: 12,
          include: {
            _count: { select: { payslips: true, bankDisbursementBatches: true } },
            bankDisbursementBatches: {
              select: { id: true, status: true, totalDisbursementAmount: true, totalBeneficiaries: true },
            },
          },
        })
      ),
      withRetry(() =>
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate GET /payroll (employee) totals
        prisma.employee.findMany({
          where: { tenantId, status: { not: "terminated" } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            position: true,
            employmentType: true,
            salary: true,
            bankAccount: true,
            bankIfsc: true,
            pfEligible: true,
            esiEligible: true,
            tdsEligible: true,
            department: { select: { name: true } },
          },
        })
      ),
      withRetry(() =>
        prisma.payslip.findMany({
          where: { tenantId },
          orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
          take: 500,
          select: {
            id: true,
            payrollRunId: true,
            employeeId: true,
            periodMonth: true,
            periodYear: true,
            grossSalary: true,
            deductions: true,
            netSalary: true,
            breakdown: true,
            status: true,
            isPublished: true,
          },
        })
      ),
      withRetry(() =>
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate GET /payroll (employeeLoan) totals
        prisma.employeeLoan.findMany({
          where: { tenantId },
          select: {
            id: true,
            employeeId: true,
            principal: true,
            monthlyEmi: true,
            outstandingBalance: true,
            status: true,
            createdAt: true,
          },
        })
      ),
      withRetry(() =>
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate GET /payroll (employeeTaxDeclaration) totals
        prisma.employeeTaxDeclaration.findMany({
          where: { tenantId },
          select: {
            id: true,
            employeeId: true,
            status: true,
            section80C: true,
            section80D: true,
            totalDeductionClaimed: true,
            totalDeductionApproved: true,
            createdAt: true,
          },
        })
      ),
    ]);

    const latestRun = payrollRuns[0] || null;
    const priorRun = payrollRuns[1] || null;

    const executionTraceCount = latestRun
      ? await withRetry(() =>
          prisma.payrollExecutionTrace.count({
            where: { tenantId, payrollRunId: latestRun.id },
          })
        ).catch(() => 0)
      : 0;

    const latestRunPayslips = latestRun
      ? payslips.filter((p) =>
          p.payrollRunId
            ? p.payrollRunId === latestRun.id
            : p.periodYear === latestRun.periodYear && p.periodMonth === latestRun.periodMonth
        )
      : [];

    const empById = new Map(activeEmployees.map((e) => [e.id, e]));
    const activeEmployeeBaseline = activeEmployees.reduce((sum, e) => sum + toNum(e.salary), 0);
    const isEstimateFromSalaries = !latestRun;

    const sumSlips = (slips: typeof payslips) => ({
      gross: slips.reduce((s, p) => s + toNum(p.grossSalary), 0),
      net: slips.reduce((s, p) => s + toNum(p.netSalary), 0),
      deductions: slips.reduce((s, p) => s + toNum(p.deductions), 0),
    });

    const latestSlipTotals = sumSlips(latestRunPayslips);
    const totalGrossPayroll = latestRun
      ? toNum(latestRun.totalAmount) || latestSlipTotals.gross
      : activeEmployeeBaseline;
    const totalNetPayable = latestRun
      ? toNum(latestRun.totalNet) || latestSlipTotals.net
      : activeEmployeeBaseline;
    const totalDeductions = latestRun
      ? toNum(latestRun.totalDeductions) || latestSlipTotals.deductions
      : 0;

    const priorRunPayslips = priorRun
      ? payslips.filter((p) =>
          p.payrollRunId
            ? p.payrollRunId === priorRun.id
            : p.periodYear === priorRun.periodYear && p.periodMonth === priorRun.periodMonth
        )
      : [];
    const priorSlipTotals = sumSlips(priorRunPayslips);
    const priorGross = priorRun ? toNum(priorRun.totalAmount) || priorSlipTotals.gross : null;
    const priorNet = priorRun ? toNum(priorRun.totalNet) || priorSlipTotals.net : null;
    const priorDeductions = priorRun ? toNum(priorRun.totalDeductions) || priorSlipTotals.deductions : null;

    const missingSalaryCount = activeEmployees.filter((e) => toNum(e.salary) <= 0).length;
    const missingBankDetailsCount = activeEmployees.filter((e) => !e.bankAccount || !e.bankIfsc).length;
    const employeesWithIssuesSet = new Set(
      activeEmployees
        .filter((e) => toNum(e.salary) <= 0 || !e.bankAccount || !e.bankIfsc)
        .map((e) => e.id)
    );
    const payrollIssues = employeesWithIssuesSet.size;

    const pendingPayrollRuns = payrollRuns.filter(
      (r) =>
        ["draft", "pending", "pending_approval"].includes(String(r.approvalStatus).toLowerCase()) ||
        String(r.status).toLowerCase() === "draft"
    ).length;
    const pendingTaxDeclarations = taxDeclarations.filter((t) =>
      ["submitted", "pending"].includes(String(t.status).toLowerCase())
    ).length;
    const pendingLoans = loans.filter((l) => String(l.status).toLowerCase() === "pending").length;
    const pendingApprovals = pendingPayrollRuns + pendingTaxDeclarations + pendingLoans;

    // Salary sample (latest run payslips when available, otherwise active employee salaries)
    const salarySamples =
      latestRunPayslips.length > 0
        ? latestRunPayslips
            .map((p) => {
              const emp = empById.get(p.employeeId);
              return {
                amount: toNum(p.grossSalary),
                net: toNum(p.netSalary),
                name: emp ? `${emp.firstName} ${emp.lastName}`.trim() : "Employee",
                role: emp?.position || emp?.department?.name || "Staff",
              };
            })
            .filter((s) => s.amount > 0)
        : activeEmployees
            .map((e) => ({
              amount: toNum(e.salary),
              net: toNum(e.salary),
              name: `${e.firstName} ${e.lastName}`.trim(),
              role: e.position || e.department?.name || "Staff",
            }))
            .filter((s) => s.amount > 0);

    const sortedSamples = [...salarySamples].sort((a, b) => b.amount - a.amount);
    const topSample = sortedSamples[0] || null;
    const highestSalary = topSample ? topSample.amount : 0;
    const highestSalaryLabel = topSample ? `${topSample.name} • ${topSample.role}` : "No salaries configured";

    const averageSalary =
      sortedSamples.length > 0
        ? Math.round(sortedSamples.reduce((s, x) => s + x.amount, 0) / sortedSamples.length)
        : 0;
    const medianSalary =
      sortedSamples.length > 0
        ? sortedSamples.length % 2 === 1
          ? Math.round(sortedSamples[Math.floor(sortedSamples.length / 2)].amount)
          : Math.round(
              (sortedSamples[sortedSamples.length / 2 - 1].amount +
                sortedSamples[sortedSamples.length / 2].amount) /
                2
            )
        : 0;

    const headcountForAvg = latestRunPayslips.length || sortedSamples.length;
    const afterDeductionAvg = headcountForAvg > 0 ? Math.round(totalNetPayable / headcountForAvg) : 0;
    const variablePay = latestRunPayslips.reduce(
      (sum, p) =>
        sum + extractBreakdownSum(p.breakdown, ["allowance", "bonus", "hra", "variable", "incentive", "overtime"], "earning"),
      0
    );

    const priorHeadcount = priorRunPayslips.length || (priorRun ? priorRun.employeeCount : 0);
    const priorAvgSalary = priorGross && priorHeadcount > 0 ? priorGross / priorHeadcount : null;
    const priorAfterDedAvg = priorNet !== null && priorHeadcount > 0 ? priorNet / priorHeadcount : null;

    // Monthly series (for Salary Range Distribution stacked bar & 6m deduction trend)
    const monthBuckets: Array<{
      year: number;
      month: number;
      label: string;
      baseSalary: number;
      allowances: number;
      totalDeductions: number;
      taxTotal: number;
    }> = [];

    for (let offset = monthsCount - 1; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      const label = d.toLocaleDateString("en-US", { month: "short" });

      const run = payrollRuns.find((r) => r.periodYear === y && r.periodMonth === m);
      const monthSlips = payslips.filter((p) => p.periodYear === y && p.periodMonth === m);
      const slipTotals = sumSlips(monthSlips);

      const gross = run ? toNum(run.totalAmount) || slipTotals.gross : slipTotals.gross;
      const deductions = run ? toNum(run.totalDeductions) || slipTotals.deductions : slipTotals.deductions;
      const allowancesFromSlips = monthSlips.reduce(
        (s, p) => s + extractBreakdownSum(p.breakdown, ["allowance", "bonus", "hra", "variable", "incentive"], "earning"),
        0
      );
      const allowances = allowancesFromSlips > 0 ? allowancesFromSlips : 0;
      const baseSalary = Math.max(0, gross - allowances);
      const taxTotal = monthSlips.reduce(
        (s, p) => s + extractBreakdownSum(p.breakdown, ["tds", "tax", "pt", "professional"], "deduction"),
        0
      );

      monthBuckets.push({
        year: y,
        month: m,
        label,
        baseSalary: Math.round(baseSalary),
        allowances: Math.round(allowances),
        totalDeductions: Math.round(deductions),
        taxTotal: Math.round(taxTotal),
      });
    }

    // Dynamic salary brackets computed from actual tenant salary range
    const brackets: Array<{ label: string; count: number; percentage: number }> = [];
    if (sortedSamples.length > 0) {
      const minSal = sortedSamples[sortedSamples.length - 1].amount;
      const maxSal = sortedSamples[0].amount;
      const currencyCode = tenant?.currency || "INR";
      const fmtCompact = (val: number) => {
        if (val >= 100000) return `${(val / 100000).toFixed(1).replace(/\.0$/, "")}L`;
        if (val >= 1000) return `${Math.round(val / 1000)}k`;
        return `${Math.round(val)}`;
      };
      const span = Math.max(1000, maxSal - minSal);
      const rawStep = span / 5;
      const step = rawStep >= 50000 ? Math.ceil(rawStep / 10000) * 10000 : rawStep >= 5000 ? Math.ceil(rawStep / 1000) * 1000 : Math.ceil(rawStep / 500) * 500;
      const start = Math.max(0, Math.floor(minSal / step) * step);

      for (let i = 0; i < 5; i++) {
        const low = start + i * step;
        const high = low + step;
        const isLast = i === 4;
        const count = sortedSamples.filter((s) =>
          isLast ? s.amount >= low : s.amount >= low && s.amount < high
        ).length;
        const percentage = Math.round((count / sortedSamples.length) * 1000) / 10;
        const prefix = currencyCode === "USD" ? "$" : currencyCode === "EUR" ? "€" : "";
        brackets.push({
          label: isLast ? `${prefix}${fmtCompact(low)}+` : `${prefix}${fmtCompact(low)}–${prefix}${fmtCompact(high)}`,
          count,
          percentage,
        });
      }
    }

    // Employment type breakdown
    const empBreakdown = {
      fullTime: { count: 0, total: 0 },
      partTime: { count: 0, total: 0 },
      contractAndIntern: { count: 0, total: 0 },
    };
    const slipByEmp = new Map(latestRunPayslips.map((p) => [p.employeeId, toNum(p.grossSalary)]));
    for (const emp of activeEmployees) {
      const amt = slipByEmp.has(emp.id) ? slipByEmp.get(emp.id)! : toNum(emp.salary);
      if (emp.employmentType === "full_time") {
        empBreakdown.fullTime.count += 1;
        empBreakdown.fullTime.total += amt;
      } else if (emp.employmentType === "part_time") {
        empBreakdown.partTime.count += 1;
        empBreakdown.partTime.total += amt;
      } else {
        empBreakdown.contractAndIntern.count += 1;
        empBreakdown.contractAndIntern.total += amt;
      }
    }

    const totalRunsCount = payrollRuns.length;
    const completedRunsCount = payrollRuns.filter((r) =>
      ["completed", "paid"].includes(String(r.status).toLowerCase())
    ).length;
    const processedPercent = latestRun
      ? ["completed", "paid"].includes(String(latestRun.status).toLowerCase())
        ? 100
        : activeEmployees.length > 0
        ? Math.min(100, Math.round(((latestRun._count?.payslips || 0) / activeEmployees.length) * 100))
        : 0
      : 0;

    // 3 Real Statutory / Deduction Cards (replacing mock US benefits)
    const pfEligibleCount = activeEmployees.filter((e) => e.pfEligible).length;
    const totalPfCurrent = latestRunPayslips.reduce(
      (s, p) => s + extractBreakdownSum(p.breakdown, ["pf", "epf", "provident", "esi", "statutory"], "deduction"),
      0
    );
    const pfMonthlySpark = monthBuckets.slice(-6).map((b) => {
      const mSlips = payslips.filter((p) => p.periodYear === b.year && p.periodMonth === b.month);
      return Math.round(
        mSlips.reduce(
          (s, p) => s + extractBreakdownSum(p.breakdown, ["pf", "epf", "provident", "esi", "statutory"], "deduction"),
          0
        )
      );
    });

    const totalTaxDeclared = taxDeclarations.reduce(
      (s, t) => s + (toNum(t.totalDeductionApproved) || toNum(t.totalDeductionClaimed)),
      0
    );
    const taxMonthlySpark = monthBuckets.slice(-6).map((b) => {
      return taxDeclarations.filter((t) => {
        const d = new Date(t.createdAt);
        return d.getFullYear() === b.year && d.getMonth() + 1 === b.month;
      }).length;
    });

    const activeLoans = loans.filter((l) => !["rejected", "cancelled", "closed"].includes(String(l.status).toLowerCase()));
    const totalLoanEmi = activeLoans.reduce((s, l) => s + toNum(l.monthlyEmi), 0);
    const totalLoanOutstanding = activeLoans.reduce((s, l) => s + toNum(l.outstandingBalance), 0);
    const loanMonthlySpark = monthBuckets.slice(-6).map((b) => {
      return activeLoans.filter((l) => {
        const d = new Date(l.createdAt);
        return d.getFullYear() === b.year && d.getMonth() + 1 === b.month;
      }).length;
    });

    // 6-Step Real Pipeline derived from latestRun
    const runStatus = latestRun ? String(latestRun.status).toLowerCase() : null;
    const approvalStatus = latestRun ? String(latestRun.approvalStatus).toLowerCase() : null;
    const batchCount = latestRun?._count?.bankDisbursementBatches || 0;
    const payslipCount = latestRun?._count?.payslips || 0;
    const hasPaidBatch =
      latestRun?.bankDisbursementBatches?.some((b) => ["paid", "reconciled", "processed"].includes(String(b.status).toLowerCase())) || false;

    const pipeline = [
      {
        id: "data-validation",
        title: "Data Validation & Readiness",
        description:
          activeEmployees.length === 0
            ? "No active employees found"
            : payrollIssues === 0
            ? `All ${activeEmployees.length} employee profiles verified`
            : `${payrollIssues} employee record(s) missing salary or bank details`,
        status: activeEmployees.length === 0 ? "pending" : payrollIssues === 0 ? "completed" : "in_progress",
      },
      {
        id: "salary-computation",
        title: "Salary & Statutory Calculation",
        description: latestRun
          ? `${payslipCount} payslips computed (${executionTraceCount} trace logs)`
          : "No payroll run initialized yet",
        status: latestRun && payslipCount > 0 ? "completed" : runStatus === "processing" ? "in_progress" : "pending",
      },
      {
        id: "tax-compliance",
        title: "Tax & Compliance Verification",
        description:
          pendingTaxDeclarations > 0
            ? `${pendingTaxDeclarations} tax declaration(s) awaiting review`
            : `${taxDeclarations.length} declaration(s) verified`,
        status:
          !latestRun
            ? "pending"
            : pendingTaxDeclarations === 0 && runStatus !== "draft"
            ? "completed"
            : "in_progress",
      },
      {
        id: "hr-approval",
        title: "Payroll Approval Gate",
        description:
          approvalStatus === "approved" || runStatus === "completed" || runStatus === "paid"
            ? `Approved${latestRun?.approvedBy ? ` by ${latestRun.approvedBy}` : ""}`
            : latestRun
            ? "Awaiting HR / Finance sign-off"
            : "Waiting for payroll run",
        status:
          approvalStatus === "approved" || runStatus === "completed" || runStatus === "paid"
            ? "completed"
            : latestRun
            ? "in_progress"
            : "pending",
      },
      {
        id: "bank-disbursement",
        title: "Bank Disbursement Batch",
        description:
          batchCount > 0
            ? `${batchCount} bank batch(es) generated`
            : "No bank disbursement batch generated",
        status:
          hasPaidBatch || runStatus === "paid"
            ? "completed"
            : batchCount > 0
            ? "in_progress"
            : "pending",
      },
      {
        id: "payslip-publish",
        title: "Payslip Publication",
        description: latestRun?.isPublished
          ? `Published (${payslipCount} payslips visible to staff)`
          : payslipCount > 0
          ? `${payslipCount} payslips ready to publish`
          : "Payslips not generated",
        status: latestRun?.isPublished ? "completed" : payslipCount > 0 ? "in_progress" : "pending",
      },
    ];

    const completedSteps = pipeline.filter((s) => s.status === "completed").length;
    const cycleLabel = latestRun
      ? new Date(latestRun.periodYear, latestRun.periodMonth - 1, 1).toLocaleDateString("en-US", {
          month: "long",
          year: "numeric",
        })
      : now.toLocaleDateString("en-US", { month: "long", year: "numeric" });

    return res.json({
      tenant: tenant || { id: tenantId, name: "Organization", slug: "", currency: "INR", timezone: "Asia/Kolkata" },
      cycle: latestRun
        ? {
            id: latestRun.id,
            periodLabel: cycleLabel,
            periodMonth: latestRun.periodMonth,
            periodYear: latestRun.periodYear,
            status: latestRun.status,
            approvalStatus: latestRun.approvalStatus,
            isPublished: latestRun.isPublished,
            employeeCount: latestRun.employeeCount || payslipCount,
            payslipCount,
            processedAt: latestRun.processedAt,
            publishedAt: latestRun.publishedAt,
            createdAt: latestRun.createdAt,
          }
        : null,
      overview: {
        totalGrossPayroll: Math.round(totalGrossPayroll),
        totalNetPayable: Math.round(totalNetPayable),
        totalDeductions: Math.round(totalDeductions),
        grossDeltaPct: pctDelta(totalGrossPayroll, priorGross),
        netDeltaPct: pctDelta(totalNetPayable, priorNet),
        deductionsDeltaPct: pctDelta(totalDeductions, priorDeductions),
        hasPriorRun: Boolean(priorRun),
        isEstimateFromSalaries,
        activeEmployeesCount: activeEmployees.length,
        pendingApprovals,
        pendingBreakdown: {
          payrollRuns: pendingPayrollRuns,
          taxDeclarations: pendingTaxDeclarations,
          loans: pendingLoans,
        },
        payrollIssues,
        issueBreakdown: {
          missingSalaryCount,
          missingBankDetailsCount,
        },
      },
      salaryMetrics: {
        highestSalary: Math.round(highestSalary),
        highestSalaryLabel,
        variablePay: Math.round(variablePay),
        afterDeduction: afterDeductionAvg,
        afterDeductionDeltaPct: pctDelta(afterDeductionAvg, priorAfterDedAvg),
        averageSalary,
        averageSalaryDeltaPct: pctDelta(averageSalary, priorAvgSalary),
        medianSalary,
      },
      salaryDistribution: {
        labels: monthBuckets.map((b) => b.label),
        baseSalarySeries: monthBuckets.map((b) => b.baseSalary),
        allowancesSeries: monthBuckets.map((b) => b.allowances),
        brackets,
      },
      batchProcessing: {
        combinedTotal: Math.round(totalGrossPayroll),
        totalRunsCount,
        completedRunsCount,
        processedPercent,
        breakdown: empBreakdown,
      },
      deductionTrend: {
        labels: monthBuckets.slice(-6).map((b) => b.label),
        totalDeductionsSeries: monthBuckets.slice(-6).map((b) => b.totalDeductions),
        taxSeries: monthBuckets.slice(-6).map((b) => b.taxTotal),
        sixMonthTotalDeductions: monthBuckets.slice(-6).reduce((s, b) => s + b.totalDeductions, 0),
        sixMonthTotalTax: monthBuckets.slice(-6).reduce((s, b) => s + b.taxTotal, 0),
      },
      statutoryCards: [
        {
          key: "pf_statutory",
          title: "PF & Statutory Compliance",
          subtitle: `${pfEligibleCount} PF-eligible employee(s)`,
          perEmployeeAvg: pfEligibleCount > 0 ? Math.round(totalPfCurrent / pfEligibleCount) : 0,
          totalAmount: Math.round(totalPfCurrent),
          count: pfEligibleCount,
          sparkline: pfMonthlySpark,
          href: "/hr/payroll/statutory-registers",
        },
        {
          key: "tax_declarations",
          title: "Tax Declarations (TDS / 80C)",
          subtitle: `${pendingTaxDeclarations} pending review • ${taxDeclarations.length} total`,
          perEmployeeAvg: taxDeclarations.length > 0 ? Math.round(totalTaxDeclared / taxDeclarations.length) : 0,
          totalAmount: Math.round(totalTaxDeclared),
          count: taxDeclarations.length,
          sparkline: taxMonthlySpark,
          href: "/hr/payroll/tax",
        },
        {
          key: "loans_emi",
          title: "Employee Loans & EMIs",
          subtitle: `${activeLoans.length} active loan(s) • Outstanding ${Math.round(totalLoanOutstanding).toLocaleString()}`,
          perEmployeeAvg: activeLoans.length > 0 ? Math.round(totalLoanEmi / activeLoans.length) : 0,
          totalAmount: Math.round(totalLoanEmi),
          count: activeLoans.length,
          sparkline: loanMonthlySpark,
          href: "/hr/payroll/reimbursements-loans",
        },
      ],
      pipeline: {
        completedSteps,
        totalSteps: pipeline.length,
        progressPercent: Math.round((completedSteps / pipeline.length) * 100),
        steps: pipeline,
      },
    });
  } catch (err: any) {
    console.error("[/dashboard/payroll] error:", err);
    return res.status(500).json({ error: "Failed to load payroll dashboard metrics." });
  }
});

// -----------------------------------------------------------------------------
// TENANT COMMAND CENTER DASHBOARD METRICS (/api/dashboard/tenant)
// -----------------------------------------------------------------------------
dashboardRouter.get("/tenant", requireTenantDashboardGuard, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;

  try {
    const { resolveBranding } = await import("../services/branding/branding-resolver.service");
    const [
      tenant,
      branding,
      userCount,
      employeeCount,
      activeEmployeeCount,
      salaryAgg,
      departmentCount,
      subscription,
      tenantAddons,
      rolesCount,
      tenantMods,
      recentAudits,
      recentAuditLogs,
      storageAgg,
      tenantUsageRow,
      storedDocAgg,
    ] = await Promise.all([
      withRetry(() =>
        rawPrisma.tenant.findUnique({
          where: { id: tenantId },
          select: { id: true, name: true, slug: true, timezone: true, currency: true, createdAt: true },
        })
      ),
      resolveBranding({ scope: "TENANT", tenantId }).catch(() => null),
      withRetry(() => rawPrisma.userRole.count({ where: { tenantId } })),
      withRetry(() => rawPrisma.employee.count({ where: { tenantId } })),
      withRetry(() => rawPrisma.employee.count({ where: { tenantId, status: "active" } })),
      withRetry(() =>
        rawPrisma.employee.aggregate({
          where: { tenantId, status: { not: "terminated" } },
          _sum: { salary: true },
        })
      ),
      withRetry(() => rawPrisma.department.count({ where: { tenantId } })),
      withRetry(() =>
        rawPrisma.tenantSubscription.findFirst({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
        })
      ),
      withRetry(() =>
        rawPrisma.tenantAddon.findMany({
          where: { tenantId, status: "active" },
          orderBy: { createdAt: "desc" },
          take: 12,
        })
      ),
      withRetry(() => rawPrisma.workspaceRole.count({ where: { tenantId, isActive: true } })),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /tenant (tenantModule) totals
      withRetry(() => rawPrisma.tenantModule.findMany({ where: { tenantId } })),
      withRetry(() =>
        rawPrisma.settingAudit.findMany({
          where: { scope: "TENANT", scopeId: tenantId },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { id: true, key: true, changedBy: true, createdAt: true },
        })
      ).catch(() => []),
      withRetry(() =>
        rawPrisma.auditLog.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { id: true, action: true, entityType: true, actorEmail: true, createdAt: true },
        })
      ).catch(() => []),
      typeof (rawPrisma as any)?.storageUsage?.aggregate === "function"
        ? withRetry(() =>
            (rawPrisma as any).storageUsage.aggregate({
              where: { tenantId },
              _sum: { usedBytes: true },
              _count: { id: true },
            })
          ).catch(() => null)
        : Promise.resolve(null),
      typeof (rawPrisma as any)?.tenantUsage?.findUnique === "function"
        ? withRetry(() =>
            (rawPrisma as any).tenantUsage.findUnique({
              where: { tenantId },
              select: { storageBytes: true, storageMb: true },
            })
          ).catch(() => null)
        : Promise.resolve(null),
      typeof (rawPrisma as any)?.storedDocument?.aggregate === "function"
        ? withRetry(() =>
            (rawPrisma as any).storedDocument.aggregate({
              where: { tenantId },
              _sum: { sizeBytes: true },
              _count: { id: true },
            })
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    const addonSlugs = tenantAddons.map((a) => a.addonSlug);
    const superAddons = addonSlugs.length > 0
      ? await withRetry(() =>
          // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /tenant (addon) totals
          rawPrisma.addon.findMany({
            where: { slug: { in: addonSlugs } },
            select: { slug: true, name: true, category: true, icon: true, priceMonthly: true },
          })
        ).catch(() => [])
      : [];

    const superAddonMap = new Map((superAddons as any[]).map((s) => [s.slug, s]));
    const enrichedAddons = tenantAddons.map((ta) => {
      const sa: any = superAddonMap.get(ta.addonSlug);
      return {
        id: ta.id,
        addonSlug: ta.addonSlug,
        name: sa?.name || ta.addonSlug.replace(/-/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()),
        category: sa?.category || "General",
        icon: sa?.icon || null,
        status: ta.status,
        plan: ta.plan,
        isFree: Number(sa?.priceMonthly || 0) === 0,
        price: sa?.priceMonthly ? Number(sa.priceMonthly) : 0,
        trialEndsAt: ta.trialEndsAt,
        renewsAt: ta.renewsAt,
        createdAt: ta.createdAt,
      };
    });

    const combinedAudits = [
      ...recentAudits.map((a) => ({
        id: a.id,
        key: a.key,
        action: `Updated ${a.key} configuration`,
        changedBy: a.changedBy || "Tenant Admin",
        user: a.changedBy || "Tenant Admin",
        createdAt: a.createdAt,
        timestamp: a.createdAt,
        type: "setting",
      })),
      ...recentAuditLogs.map((l) => ({
        id: l.id,
        key: l.entityType,
        action: `${l.action.toUpperCase()} on ${l.entityType}`,
        changedBy: l.actorEmail || "System",
        user: l.actorEmail || "System",
        createdAt: l.createdAt,
        timestamp: l.createdAt,
        type: "entity",
      })),
    ]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6);

    const totalStorageGb = subscription?.storageLimitGb ? Number(subscription.storageLimitGb) : 10;
    let usedGb: number | null = null;
    if (storageAgg && storageAgg._sum?.usedBytes !== undefined && storageAgg._sum?.usedBytes !== null) {
      usedGb = Number((Number(storageAgg._sum.usedBytes) / (1024 ** 3)).toFixed(3));
    } else if (tenantUsageRow && (tenantUsageRow.storageBytes !== undefined || tenantUsageRow.storageMb !== undefined)) {
      const bytes = Number(tenantUsageRow.storageBytes ?? 0);
      const mb = Number(tenantUsageRow.storageMb ?? 0);
      usedGb = bytes > 0 ? Number((bytes / (1024 ** 3)).toFixed(3)) : Number((mb / 1024).toFixed(3));
    } else if (storedDocAgg && storedDocAgg._sum?.sizeBytes !== undefined && storedDocAgg._sum?.sizeBytes !== null) {
      usedGb = Number((Number(storedDocAgg._sum.sizeBytes) / (1024 ** 3)).toFixed(3));
    }
    const storagePct =
      usedGb !== null && totalStorageGb > 0
        ? Number(((usedGb / totalStorageGb) * 100).toFixed(1))
        : null;
    const disabledModsCount = Array.isArray(tenantMods)
      ? tenantMods.filter((m: any) => m.isEnabled === false).length
      : 0;
    const resolvedTenantName = branding?.appName || tenant?.name || "Enterprise Workspace";
    const resolvedTimezone = branding?.locale?.timezone || tenant?.timezone || "Asia/Kolkata";
    const resolvedCurrency = branding?.locale?.defaultCurrency || tenant?.currency || "INR";
    const resolvedCurrencySymbol = branding?.locale?.currencySymbol || "₹";
    const subAny = subscription as any;
    const rawMaxEmps = subAny?.maxEmployees ?? subAny?.employeeLimit;
    const maxEmps = rawMaxEmps ? Number(rawMaxEmps) : 50;
    const quotaPercentage = maxEmps > 0 ? Math.min(100, Math.round((employeeCount / maxEmps) * 100)) : 0;
    const grossPayroll = Number(salaryAgg._sum?.salary || 0);

    return res.json({
      workspace: tenant
        ? {
            ...tenant,
            name: resolvedTenantName,
            timezone: resolvedTimezone,
            currency: resolvedCurrency,
            currencySymbol: resolvedCurrencySymbol,
          }
        : null,
      tenantName: resolvedTenantName,
      timezone: resolvedTimezone,
      currency: resolvedCurrency,
      currencySymbol: resolvedCurrencySymbol,
      primaryColor: branding?.primaryColor || "#2563EB",
      planName: subscription?.planType || "Starter",
      subscriptionStatus: subscription?.status || "active",
      planType: subscription?.planType || "Starter",
      billingCycle: subscription?.billingCycle || "monthly",
      userCount,
      activeUsers: userCount,
      employeeCount,
      totalEmployees: employeeCount,
      activeEmployees: activeEmployeeCount,
      maxEmployees: maxEmps,
      quotaPercentage,
      grossPayroll,
      departmentCount,
      activeAddonsCount: tenantAddons.length,
      rolesCount,
      disabledModulesCount: disabledModsCount,
      addons: enrichedAddons,
      storageUsage: {
        usedGB: usedGb,
        totalGB: totalStorageGb,
        percentage: storagePct,
      },
      storageUsageFormatted: usedGb !== null ? `${usedGb} GB / ${totalStorageGb} GB` : null,
      systemHealth: null,
      recentAudits: combinedAudits,
    });
  } catch (err: any) {
    console.error("[/dashboard/tenant] error:", err);
    return res.status(500).json({
      error: "Failed to load tenant command center dashboard metrics.",
      code: "TENANT_DASHBOARD_LOAD_FAILED",
    });
  }
});

/**
 * GET /api/dashboard/masterhrms-widgets/sales-crm
 * Real-time Sales & CRM MasterHRMS Widgets payload (Web + Mobile).
 */
dashboardRouter.get("/masterhrms-widgets/sales-crm", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;
  try {
    const data = await getSalesCrmMasterHrmsWidgets(tenantId);
    return res.json({ success: true, data });
  } catch (err: any) {
    console.error("[GET /dashboard/masterhrms-widgets/sales-crm] Error:", err);
    return res.status(500).json({ error: "Failed to load Sales & CRM MasterHRMS widgets." });
  }
});

/**
 * GET /api/dashboard/masterhrms-widgets/finance
 * Real-time Finance MasterHRMS Widgets payload (Web + Mobile).
 */
dashboardRouter.get("/masterhrms-widgets/finance", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenant(req, res);
  if (!tenantId) return;
  try {
    const data = await getFinanceMasterHrmsWidgets(tenantId);
    return res.json({ success: true, data });
  } catch (err: any) {
    console.error("[GET /dashboard/masterhrms-widgets/finance] Error:", err);
    return res.status(500).json({ error: "Failed to load Finance MasterHRMS widgets." });
  }
});

/**
 * POST /api/dashboard/masterhrms-widgets/finance/bills/:id/pay
 * Settles an upcoming bill (expense claim reimbursement or billing invoice) live in DB.
 */
dashboardRouter.post("/masterhrms-widgets/finance/bills/:id/pay", async (req: AuthRequest, res: Response) => {
  const db = rawPrisma || prisma;
  const tenantId = getTenant(req, res);
  if (!tenantId) return;
  const kind = String(req.body?.kind || "expense").toLowerCase();
  const id = req.params.id;
  const actor = req.user?.email || req.user?.userId || "Finance";

  try {
    if (kind === "expense") {
      const existing = await db.expenseClaim.findFirst({ where: { id, tenantId } });
      if (!existing) return res.status(404).json({ error: "Expense claim not found." });
      const updated = await db.expenseClaim.update({
        where: { id },
        data: { status: "reimbursed", reimbursedAt: new Date(), financeApprovedBy: actor, financeApprovedAt: new Date() },
      });
      broadcastToTenant(tenantId, "finance:updated", { id, kind });
      return res.json({ success: true, data: updated });
    }
    if (kind === "invoice") {
      const existing = await db.billingInvoice.findFirst({ where: { id, tenantId } });
      if (!existing) return res.status(404).json({ error: "Invoice not found." });
      const updated = await db.billingInvoice.update({
        where: { id },
        data: { status: "paid", paidAt: new Date() },
      });
      broadcastToTenant(tenantId, "finance:updated", { id, kind });
      return res.json({ success: true, data: updated });
    }
    if (kind === "payroll") {
      const existing = await db.payrollRun.findFirst({ where: { id, tenantId } });
      if (!existing) return res.status(404).json({ error: "Payroll run not found." });
      const updated = await db.payrollRun.update({
        where: { id },
        data: { approvalStatus: "approved", approvedAt: new Date(), approvedBy: actor },
      });
      broadcastToTenant(tenantId, "payroll:updated", { id });
      return res.json({ success: true, data: updated });
    }
    return res.status(400).json({ error: "Unsupported payable kind." });
  } catch (err: any) {
    console.error("[POST /masterhrms-widgets/finance/bills/:id/pay] Error:", err);
    return res.status(500).json({ error: "Failed to settle payable." });
  }
});

/**
 * POST /api/dashboard/masterhrms-widgets/finance/goal/:id/contribute
 * Records a live reserve/savings contribution toward a FinancialGoal.
 */
dashboardRouter.post("/masterhrms-widgets/finance/goal/:id/contribute", async (req: AuthRequest, res: Response) => {
  const db = rawPrisma || prisma;
  const tenantId = getTenant(req, res);
  if (!tenantId) return;
  const amount = Math.max(0, Number(req.body?.amount || 0));
  if (amount <= 0) return res.status(400).json({ error: "Positive contribution amount required." });

  try {
    const existing = await db.financialGoal.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Financial goal not found." });
    const nextCurrent = Number(existing.currentAmount || 0) + amount;
    const reached = nextCurrent >= Number(existing.targetAmount || 0);
    const updated = await db.financialGoal.update({
      where: { id: existing.id },
      data: {
        currentAmount: nextCurrent,
        status: reached ? "completed" : existing.status,
      },
    });
    broadcastToTenant(tenantId, "finance:updated", { id: existing.id, currentAmount: nextCurrent });
    return res.json({ success: true, data: updated });
  } catch (err: any) {
    console.error("[POST /masterhrms-widgets/finance/goal/:id/contribute] Error:", err);
    return res.status(500).json({ error: "Failed to update financial goal." });
  }
});

