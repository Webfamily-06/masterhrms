'use client';

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { usePermissions } from "@/lib/permissions";
import { OrganizationAnnouncementsWidget } from "@/components/dashboard/organization-announcements-widget";
import { HrMasterHrmsWidgetsDeck } from "@/components/masterhrms-widgets/hr-widgets-deck";
import { Link } from "@/src/lib/router-compat";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { AnimatedApexChart, useLiveChartTheme } from "@/components/ui/animated-chart";
import { LiveDataTransition, TableSkeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HZ_COLORS,
  HzDateRangeFilter,
  type HzDateRangeValue,
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzProgressBar,
  HzSectionCard,
  HzStatusPill,
  HzStepTimeline,
  HzTabBar,
  useRootPrimaryHex,
} from "@/components/humanizen/hz-ui";
import {
  Users,
  UserPlus,
  Clock,
  CalendarDays,
  Briefcase,
  Wallet,
  RefreshCw,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Building2,
  FileSpreadsheet,
  UploadCloud,
  Sparkles,
  Calendar,
} from "lucide-react";

function formatCurrency(val: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(val) || 0);
}

function resolveDateRangeWindow(range: HzDateRangeValue): { from: string; to: string; label: string } {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const start = new Date(now);
  switch (range) {
    case "today":
      return { from: to, to, label: "Today" };
    case "this_week": {
      const day = start.getDay();
      const diff = day === 0 ? 6 : day - 1;
      start.setDate(start.getDate() - diff);
      return { from: start.toISOString().slice(0, 10), to, label: "This Week" };
    }
    case "this_quarter": {
      start.setDate(start.getDate() - 89);
      return { from: start.toISOString().slice(0, 10), to, label: "This Quarter" };
    }
    case "ytd": {
      const ytdStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      return { from: ytdStart.toISOString().slice(0, 10), to, label: "Year to Date" };
    }
    case "this_month":
    default: {
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      return { from: monthStart.toISOString().slice(0, 10), to, label: format(now, "MMMM yyyy") };
    }
  }
}

type DashboardTab = "overview" | "employees" | "attendance" | "payroll";

export default function HrDashboardPage() {
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [dateRange, setDateRange] = useState<HzDateRangeValue>("this_month");
  const [selectedDept, setSelectedDept] = useState<string>("all");
  const primaryHex = useRootPrimaryHex();
  const { isDark } = useLiveChartTheme();
  const { can, canAny, isWorkspaceAdmin, isSuperAdmin } = usePermissions();

  const canViewEmployees = isWorkspaceAdmin || isSuperAdmin || canAny("hrm.employees.view", "hrm.departments.view");
  const canCreateEmployees = isWorkspaceAdmin || isSuperAdmin || can("hrm.employees.create");
  const canViewAttendance =
    isWorkspaceAdmin || isSuperAdmin || canAny("hrm.attendance.view", "hrm.attendances.view", "hrm.timesheets.view", "hrm.shifts.view");
  const canViewLeave =
    isWorkspaceAdmin || isSuperAdmin || canAny("hrm.leave.view", "hrm.leave-applications.view", "hrm.leave-balance.view", "hrm.approvals.view");
  const canViewRecruitment = isWorkspaceAdmin || isSuperAdmin || can("hrm.recruitment.view");
  const canViewPayroll =
    isWorkspaceAdmin || isSuperAdmin || canAny("hrm.payroll.view", "hrm.payrolls.view", "hrm.payslip.view", "hrm.set-salary.view");

  const dateWindow = useMemo(() => resolveDateRangeWindow(dateRange), [dateRange]);

  // M-P2-05: Wire HzDateRangeFilter into queryKey and GET /hr/dashboard query params so selecting any date range refetches live data
  const { data: dash, isLoading, isFetching, refetch } = useQuery<any>({
    queryKey: ["hr-dashboard-realtime", dateRange, dateWindow.from, dateWindow.to],
    queryFn: async () => {
      const res = await api.get<any>("/hr/dashboard", {
        params: {
          dateRange,
          from: dateWindow.from,
          to: dateWindow.to,
        },
      });
      return res?.data || res || {};
    },
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const headcount = dash?.headcount || {
    total: 0,
    active: 0,
    onLeave: 0,
    terminated: 0,
    presentToday: 0,
    byEmploymentType: { full_time: 0, part_time: 0, contract: 0, intern: 0 },
  };
  const deptDist: Array<{ name: string; count: number }> = Array.isArray(dash?.departmentDistribution)
    ? dash.departmentDistribution
    : [];
  const filteredDeptDist = useMemo(
    () => (selectedDept === "all" ? deptDist : deptDist.filter((d) => d.name === selectedDept)),
    [deptDist, selectedDept]
  );

  const attendanceTrend = dash?.attendanceTrend || {
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    present: [0, 0, 0, 0, 0],
    absent: [0, 0, 0, 0, 0],
  };
  const lateArrivals: any[] = Array.isArray(dash?.lateArrivalsToday) ? dash.lateArrivalsToday : [];
  const filteredLateArrivals = useMemo(
    () =>
      selectedDept === "all"
        ? lateArrivals
        : lateArrivals.filter((la) => (la.department || "") === selectedDept),
    [lateArrivals, selectedDept]
  );
  const leaveSummary = dash?.leaveSummary || {
    totalRequests: 0,
    pendingCount: 0,
    approvedCount: 0,
    distribution: [],
  };
  const pendingApprovals: any[] = Array.isArray(dash?.pendingApprovals) ? dash.pendingApprovals : [];
  const recruitment = dash?.recruitment || { totalJobs: 0, openJobs: 0 };
  const training = dash?.training || { totalCourses: 0, activeCourses: 0 };
  const payroll = dash?.payroll || { latestNet: 0, latestDeductions: 0, runsCount: 0, history: [] };
  const upcomingHolidays: any[] = Array.isArray(dash?.upcomingHolidays) ? dash.upcomingHolidays : [];
  const upcomingMeetings: any[] = Array.isArray(dash?.upcomingMeetings) ? dash.upcomingMeetings : [];

  const activePct = headcount.total > 0 ? Math.round((headcount.active / headcount.total) * 100) : 0;
  const presentPct = headcount.active > 0 ? Math.round((headcount.presentToday / headcount.active) * 100) : 0;
  const onTimeCount = Math.max(0, Number(headcount.presentToday || 0) - lateArrivals.length);
  const absentToday = Math.max(
    0,
    Number(headcount.active || 0) - Number(headcount.presentToday || 0) - Number(headcount.onLeave || 0)
  );

  const empTypes = headcount.byEmploymentType || { full_time: 0, part_time: 0, contract: 0, intern: 0 };
  const empTypeTotal =
    Number(empTypes.full_time || 0) +
    Number(empTypes.contract || 0) +
    Number(empTypes.part_time || 0) +
    Number(empTypes.intern || 0) ||
    Number(headcount.total || 0);

  const attendanceBarOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: {
        height: 270,
        type: "bar",
        stacked: true,
        background: "transparent",
        toolbar: { show: false },
        fontFamily: "inherit",
      },
      plotOptions: { bar: { columnWidth: "42%", borderRadius: 6, borderRadiusApplication: "end" } },
      colors: [primaryHex, isDark ? "#334155" : "#E2E8F0"],
      xaxis: {
        categories: attendanceTrend.labels,
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { fontSize: "12px" } },
      },
      yaxis: {
        labels: { style: { fontSize: "11px" } },
      },
      dataLabels: { enabled: false },
      legend: { position: "top", horizontalAlign: "right", fontSize: "12px" },
    }),
    [attendanceTrend.labels, primaryHex, isDark]
  );

  const attendanceBarSeries = useMemo(
    () => [
      { name: "Present", data: attendanceTrend.present },
      { name: "Absent / Off", data: attendanceTrend.absent },
    ],
    [attendanceTrend.present, attendanceTrend.absent]
  );

  const deptBarOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: {
        height: 270,
        type: "bar",
        background: "transparent",
        toolbar: { show: false },
        fontFamily: "inherit",
      },
      colors: [primaryHex],
      fill: {
        type: "solid",
        opacity: 0.9,
      },
      plotOptions: { bar: { borderRadius: 6, columnWidth: "44%" } },
      dataLabels: { enabled: false },
      xaxis: {
        categories: filteredDeptDist.length > 0 ? filteredDeptDist.map((d) => d.name) : ["General"],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: {
          rotate: -25,
          rotateAlways: false,
          trim: true,
          maxHeight: 75,
          style: { colors: HZ_COLORS.slate500, fontSize: "11px" },
        },
      },
      yaxis: {
        labels: { style: { colors: HZ_COLORS.slate500, fontSize: "11px" } },
      },
      grid: { borderColor: "rgba(148,163,184,0.18)", strokeDashArray: 4, padding: { left: 16, right: 16 } },
    }),
    [filteredDeptDist, primaryHex]
  );

  const deptBarSeries = useMemo(
    () => [
      {
        name: "Employees",
        data: filteredDeptDist.length > 0 ? filteredDeptDist.map((d) => d.count) : [0],
      },
    ],
    [filteredDeptDist]
  );

  const leaveDonutOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: {
        height: 220,
        type: "donut",
        background: "transparent",
        toolbar: { show: false },
        fontFamily: "inherit",
      },
      colors: [primaryHex, HZ_COLORS.cyan, HZ_COLORS.emeraldBright, HZ_COLORS.amber, HZ_COLORS.roseBright],
      labels:
        leaveSummary.distribution?.length > 0
          ? leaveSummary.distribution.map((d: any) => d.name)
          : ["No Leave Activity"],
      legend: { position: "bottom", fontSize: "12px" },
      dataLabels: { enabled: false },
      plotOptions: {
        pie: {
          donut: {
            size: "68%",
            labels: {
              show: true,
              total: {
                show: true,
                label: "Requests",
                formatter: () => String(leaveSummary.totalRequests || 0),
              },
            },
          },
        },
      },
    }),
    [leaveSummary.distribution, leaveSummary.totalRequests, primaryHex]
  );

  const leaveDonutSeries = useMemo(
    () =>
      leaveSummary.distribution?.length > 0
        ? leaveSummary.distribution.map((d: any) => d.count)
        : [1],
    [leaveSummary.distribution]
  );

  const payrollHistory: any[] = Array.isArray(payroll.history) ? payroll.history : [];
  const payrollAreaOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: {
        height: 270,
        type: "area",
        background: "transparent",
        toolbar: { show: false },
        fontFamily: "inherit",
      },
      colors: [primaryHex],
      stroke: { curve: "smooth", width: 2.5 },
      fill: {
        type: "solid",
        opacity: 0.14,
      },
      dataLabels: { enabled: false },
      xaxis: {
        categories:
          payrollHistory.length > 0
            ? payrollHistory.map((h: any) => h.label || h.month || "Run")
            : ["Current Cycle"],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: HZ_COLORS.slate500, fontSize: "12px" } },
      },
      yaxis: {
        labels: {
          style: { colors: HZ_COLORS.slate500, fontSize: "11px" },
          formatter: (val: number) => `₹${Math.round(val / 1000)}k`,
        },
      },
      grid: { borderColor: "rgba(148,163,184,0.18)", strokeDashArray: 4 },
    }),
    [payrollHistory, primaryHex]
  );

  const payrollAreaSeries = useMemo(
    () => [
      {
        name: "Net Disbursement",
        data:
          payrollHistory.length > 0
            ? payrollHistory.map((h: any) => Number(h.net || h.totalNet || h.amount || 0))
            : [Number(payroll.latestNet || 0)],
      },
    ],
    [payrollHistory, payroll.latestNet]
  );

  const payrollRunSteps = useMemo(() => {
    const hasRuns = Number(payroll.runsCount || 0) > 0;
    const hasPending = Number(leaveSummary.pendingCount || 0) > 0;
    return [
      {
        id: "timesheets",
        title: "Timesheets & Attendance Synced",
        description: `${headcount.active} active employees tracked across shifts and attendance rules.`,
        meta: `${presentPct}% today`,
        status: headcount.active > 0 ? ("done" as const) : ("active" as const),
      },
      {
        id: "calculate",
        title: "Salary & Statutory Calculated",
        description: `Latest deductions computed at ${formatCurrency(payroll.latestDeductions)}.`,
        meta: hasRuns ? "Computed" : "Ready",
        status: hasRuns ? ("done" as const) : ("active" as const),
      },
      {
        id: "approvals",
        title: "Manager & Leave Approvals",
        description: hasPending
          ? `${leaveSummary.pendingCount} leave request(s) awaiting review prior to cutoff.`
          : "All leave & regularization approvals clear for this cycle.",
        meta: hasPending ? `${leaveSummary.pendingCount} pending` : "Clear",
        status: hasPending ? ("active" as const) : ("done" as const),
      },
      {
        id: "transfer",
        title: "Bank Disbursement & Batch Run",
        description: `Latest net disbursement ${formatCurrency(payroll.latestNet)} across ${payroll.runsCount} completed runs.`,
        meta: hasRuns ? "Verified" : "Scheduled",
        status: hasRuns ? ("done" as const) : ("upcoming" as const),
      },
      {
        id: "payslips",
        title: "Employee Payslips Published",
        description: "Automatic delivery to Employee Self-Service portal and email notifications.",
        meta: "ESS Sync",
        status: hasRuns ? ("done" as const) : ("upcoming" as const),
      },
    ];
  }, [headcount.active, presentPct, payroll, leaveSummary.pendingCount]);

  const visibleTabs = useMemo(() => {
    const t: Array<{ id: DashboardTab; label: string; count?: number }> = [
      { id: "overview", label: "Overview" },
    ];
    if (canViewEmployees) t.push({ id: "employees", label: "Employees", count: headcount.total });
    if (canViewAttendance) t.push({ id: "attendance", label: "Attendance", count: headcount.presentToday });
    if (canViewPayroll) t.push({ id: "payroll", label: "Payroll", count: payroll.runsCount });
    return t;
  }, [canViewEmployees, canViewAttendance, canViewPayroll, headcount.total, headcount.presentToday, payroll.runsCount]);

  const effectiveActiveTab: DashboardTab = visibleTabs.some((t) => t.id === activeTab)
    ? activeTab
    : "overview";

  return (
    <HzPageShell>
      <HzPageHeader
        title="HR Dashboard"
        description={`Workforce attendance, approvals, and payroll cycle overview (${dateWindow.label}: ${dateWindow.from} – ${dateWindow.to}).`}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="min-h-11 rounded-lg border-border/80 text-sm font-medium"
            >
              <RefreshCw className={`size-4 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {canCreateEmployees && (
              <Button
                asChild
                size="sm"
                className="min-h-11 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold shadow-xs"
              >
                <Link to="/hr/employees/new">
                  <UserPlus className="size-4 mr-1.5" />
                  Add Employee
                </Link>
              </Button>
            )}
          </>
        }
      />

      <HzTabBar
        activeTab={effectiveActiveTab}
        onChange={(id) => setActiveTab(id as DashboardTab)}
        tabs={visibleTabs}
        rightSlot={
          <>
            <Select value={selectedDept} onValueChange={setSelectedDept}>
              <SelectTrigger className="min-h-11 w-52 rounded-lg border-border/80 bg-card text-sm">
                <Building2 className="size-4 mr-1.5 text-muted-foreground" />
                <SelectValue placeholder="All Departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {deptDist.map((d) => (
                  <SelectItem key={d.name} value={d.name}>
                    {d.name} ({d.count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <HzDateRangeFilter value={dateRange} onChange={setDateRange} />
          </>
        }
      />

      {effectiveActiveTab === "overview" && (
        <div className="space-y-8">
          <HrMasterHrmsWidgetsDeck
            presentToday={headcount.presentToday}
            activeEmployees={headcount.active}
          />

          <div className="space-y-4">
            <HzKpiStrip>
              {canViewEmployees && (
                <HzKpiCard
                  label="Total Workforce"
                  value={headcount.total}
                  delta={`${activePct}% Active`}
                  deltaTone="success"
                  subtitle={`${headcount.active} active · ${headcount.onLeave} on leave`}
                  tone="brand"
                  icon={<Users className="size-5" />}
                  href="/hr/employees"
                  isLoading={isLoading}
                />
              )}
              {canViewAttendance && (
                <HzKpiCard
                  label="Present Today"
                  value={headcount.presentToday}
                  delta={`${presentPct}% Rate`}
                  deltaTone={presentPct >= 80 ? "success" : "warning"}
                  subtitle={`${lateArrivals.length} late arrival(s) today`}
                  tone="success"
                  icon={<Clock className="size-5" />}
                  href="/hr/attendance?tab=records"
                  isLoading={isLoading}
                />
              )}
              {canViewLeave && (
                <HzKpiCard
                  label="Pending Approvals"
                  value={leaveSummary.pendingCount}
                  delta={leaveSummary.pendingCount > 0 ? "Action Needed" : "All Clear"}
                  deltaTone={leaveSummary.pendingCount > 0 ? "warning" : "success"}
                  subtitle={`${leaveSummary.approvedCount} approved this year`}
                  tone="warning"
                  icon={<CalendarDays className="size-5" />}
                  href="/hr/leave?tab=applications"
                  isLoading={isLoading}
                />
              )}
              {canViewRecruitment && (
                <HzKpiCard
                  label="Open Job Postings"
                  value={recruitment.openJobs}
                  delta={`${recruitment.totalJobs} Total`}
                  deltaTone="info"
                  subtitle={`${training.activeCourses} active training programs`}
                  tone="info"
                  icon={<Briefcase className="size-5" />}
                  href="/hr/recruitment?tab=jobs"
                  isLoading={isLoading}
                />
              )}
            </HzKpiStrip>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {canViewEmployees && (
                <HzSectionCard
                  className={canViewAttendance ? "lg:col-span-7" : "lg:col-span-12"}
                  title="Department Headcount Distribution"
                  description="Active workforce spread across organizational departments"
                  actions={
                    <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                      <Link to="/hr/organization?tab=departments">
                        Manage <ArrowUpRight className="size-3.5 ml-1" />
                      </Link>
                    </Button>
                  }
                >
                  <AnimatedApexChart
                    options={deptBarOptions}
                    series={deptBarSeries}
                    type="bar"
                    height={270}
                    isLoading={isLoading}
                  />
                </HzSectionCard>
              )}

              {canViewAttendance && (
                <HzSectionCard
                  className={canViewEmployees ? "lg:col-span-5" : "lg:col-span-12"}
                  title="5-Day Attendance Trend"
                  description="Daily present vs absent/off workforce velocity"
                  actions={
                    <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                      <Link to="/hr/attendance?tab=timesheets">
                        Timesheet <ArrowUpRight className="size-3.5 ml-1" />
                      </Link>
                    </Button>
                  }
                >
                  <AnimatedApexChart
                    options={attendanceBarOptions}
                    series={attendanceBarSeries}
                    type="bar"
                    height={270}
                    isLoading={isLoading}
                  />
                </HzSectionCard>
              )}
            </div>
          </div>

          {(canViewLeave || canViewAttendance) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {canViewLeave && (
                <HzSectionCard
                  className="lg:col-span-4"
                  title="Pending Leave Approvals"
                  badge={
                    <HzStatusPill
                      label={`${pendingApprovals.length}`}
                      tone={pendingApprovals.length > 0 ? "warning" : "success"}
                      showDot={false}
                    />
                  }
                  actions={
                    <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                      <Link to="/hr/leave?tab=applications">Review all</Link>
                    </Button>
                  }
                >
                  <LiveDataTransition
                    isLoading={isLoading}
                    skeleton={<TableSkeleton rows={4} cols={2} className="border-0 shadow-none" />}
                  >
                    {pendingApprovals.length === 0 ? (
                      <HzEmptyState
                        icon={<CheckCircle2 className="size-5" />}
                        title="All caught up"
                        description="No pending leave approvals right now."
                      />
                    ) : (
                      <div className="divide-y divide-border/60">
                        {pendingApprovals.slice(0, 5).map((item: any) => (
                          <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-foreground truncate">{item.employeeName}</p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {item.leaveType} · {item.days}d ({item.startDate ? format(new Date(item.startDate), "dd MMM") : "—"})
                              </p>
                            </div>
                            <HzStatusPill label="Pending" tone="warning" />
                          </div>
                        ))}
                      </div>
                    )}
                  </LiveDataTransition>
                </HzSectionCard>
              )}

              {canViewAttendance && (
                <HzSectionCard
                  className="lg:col-span-4"
                  title="Late Arrivals Today"
                  badge={
                    <HzStatusPill
                      label={`${filteredLateArrivals.length}`}
                      tone={filteredLateArrivals.length > 0 ? "danger" : "success"}
                      showDot={false}
                    />
                  }
                  actions={
                    <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                      <Link to="/hr/attendance?tab=regularizations">Regularize</Link>
                    </Button>
                  }
                >
                  <LiveDataTransition
                    isLoading={isLoading}
                    skeleton={<TableSkeleton rows={4} cols={2} className="border-0 shadow-none" />}
                  >
                    {filteredLateArrivals.length === 0 ? (
                      <HzEmptyState
                        icon={<Clock className="size-5" />}
                        title="Zero late marks"
                        description="Everyone who clocked in today arrived within shift grace."
                      />
                    ) : (
                      <div className="divide-y divide-border/60">
                        {filteredLateArrivals.slice(0, 5).map((la: any) => (
                          <div key={la.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-foreground truncate">{la.employeeName}</p>
                              <p className="text-[11px] text-muted-foreground truncate">{la.department || "General"}</p>
                            </div>
                            <HzStatusPill label={`+${la.lateMinutes}m`} tone="danger" showDot={false} />
                          </div>
                        ))}
                      </div>
                    )}
                  </LiveDataTransition>
                </HzSectionCard>
              )}

              {canViewLeave && (
                <HzSectionCard
                  className="lg:col-span-4"
                  title="Leave Type Distribution"
                  badge={<HzStatusPill label={`${leaveSummary.totalRequests} total`} tone="neutral" showDot={false} />}
                >
                  <AnimatedApexChart
                    options={leaveDonutOptions}
                    series={leaveDonutSeries}
                    type="donut"
                    height={220}
                    isLoading={isLoading}
                  />
                </HzSectionCard>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {canViewPayroll && (
              <HzSectionCard
                className="lg:col-span-4"
                title="Payroll Snapshot"
                actions={
                  <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                    <Link to="/hr/payroll">Open Payroll</Link>
                  </Button>
                }
              >
                <div className="pb-3 border-b border-border/60 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Latest Net Payroll
                  </p>
                  <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                    {formatCurrency(payroll.latestNet)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Deductions: {formatCurrency(payroll.latestDeductions)} · {payroll.runsCount} completed runs
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
                    <Link to="/hr/payroll/people?tab=payslips-billing">Payslips</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
                    <Link to="/hr/payroll">Run Payroll</Link>
                  </Button>
                </div>
              </HzSectionCard>
            )}

            <HzSectionCard
              className={canViewPayroll ? "lg:col-span-4" : "lg:col-span-6"}
              title="Upcoming Holidays & Meetings"
              actions={
                <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                  <Link to="/hr/organization?tab=holidays">Holidays</Link>
                </Button>
              }
            >
              <div className="space-y-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    Upcoming Holidays
                  </p>
                  {upcomingHolidays.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No upcoming holidays scheduled.</p>
                  ) : (
                    <div className="divide-y divide-border/60">
                      {upcomingHolidays.slice(0, 3).map((h: any) => (
                        <div key={h.id} className="flex items-center justify-between text-xs py-2 first:pt-0 last:pb-0">
                          <span className="font-medium text-foreground truncate">{h.name}</span>
                          <span className="text-muted-foreground shrink-0 ml-2">
                            {h.date ? format(new Date(h.date), "dd MMM") : "—"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    Scheduled Meetings
                  </p>
                  {upcomingMeetings.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No scheduled meetings today.</p>
                  ) : (
                    <div className="divide-y divide-border/60">
                      {upcomingMeetings.slice(0, 2).map((m: any) => (
                        <div key={m.id} className="flex items-center justify-between text-xs py-2 first:pt-0 last:pb-0">
                          <span className="font-medium text-foreground truncate">{m.title}</span>
                          <span className="text-muted-foreground shrink-0 ml-2">
                            {m.startTime ? format(new Date(m.startTime), "dd MMM") : "—"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </HzSectionCard>

            <div className={canViewPayroll ? "lg:col-span-4" : "lg:col-span-6"}>
              <OrganizationAnnouncementsWidget compact className="h-full mb-0" />
            </div>
          </div>
        </div>
      )}

      {effectiveActiveTab === "employees" && (
        <div className="space-y-6">
          <HzKpiStrip>
            <HzKpiCard
              label="Total Employees"
              value={headcount.total}
              delta={`${activePct}% Active`}
              deltaTone="success"
              subtitle="All directory profiles"
              tone="brand"
              icon={<Users className="size-5" />}
              href="/hr/employees"
            />
            <HzKpiCard
              label="Active Staff"
              value={headcount.active}
              delta="In Payroll"
              deltaTone="brand"
              subtitle="Currently active"
              tone="success"
              icon={<CheckCircle2 className="size-5" />}
            />
            <HzKpiCard
              label="On Approved Leave"
              value={headcount.onLeave}
              delta="Today"
              deltaTone="info"
              subtitle="Away from desk"
              tone="info"
              icon={<Calendar className="size-5" />}
              href="/hr/leave?tab=applications"
            />
            <HzKpiCard
              label="Exited / Inactive"
              value={headcount.terminated}
              delta="Archived"
              deltaTone="neutral"
              subtitle="Historical exits"
              tone="neutral"
              icon={<AlertTriangle className="size-5" />}
              href="/hr/lifecycle?tab=exits"
            />
          </HzKpiStrip>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <HzSectionCard
              className="lg:col-span-7"
              title="Headcount by Department"
              description="Distribution across departments"
              actions={
                <Button asChild variant="outline" size="xs" className="text-xs">
                  <Link to="/hr/employees">Open Directory</Link>
                </Button>
              }
            >
              <AnimatedApexChart
                options={deptBarOptions}
                series={deptBarSeries}
                type="bar"
                height={270}
                isLoading={isLoading}
              />
            </HzSectionCard>

            <HzSectionCard
              className="lg:col-span-5"
              title="Employment Type Mix"
              description={`${empTypeTotal} categorized employees`}
            >
              <div className="space-y-4">
                <HzProgressBar
                  label="Full-Time"
                  valueLabel={`${empTypes.full_time || 0} (${empTypeTotal ? Math.round(((empTypes.full_time || 0) / empTypeTotal) * 100) : 0}%)`}
                  percentage={empTypeTotal ? ((empTypes.full_time || 0) / empTypeTotal) * 100 : 0}
                  color={HZ_COLORS.brand}
                />
                <HzProgressBar
                  label="Contract"
                  valueLabel={`${empTypes.contract || 0} (${empTypeTotal ? Math.round(((empTypes.contract || 0) / empTypeTotal) * 100) : 0}%)`}
                  percentage={empTypeTotal ? ((empTypes.contract || 0) / empTypeTotal) * 100 : 0}
                  color={HZ_COLORS.cyan}
                />
                <HzProgressBar
                  label="Part-Time"
                  valueLabel={`${empTypes.part_time || 0} (${empTypeTotal ? Math.round(((empTypes.part_time || 0) / empTypeTotal) * 100) : 0}%)`}
                  percentage={empTypeTotal ? ((empTypes.part_time || 0) / empTypeTotal) * 100 : 0}
                  color={HZ_COLORS.emeraldBright}
                />
                <HzProgressBar
                  label="Intern"
                  valueLabel={`${empTypes.intern || 0} (${empTypeTotal ? Math.round(((empTypes.intern || 0) / empTypeTotal) * 100) : 0}%)`}
                  percentage={empTypeTotal ? ((empTypes.intern || 0) / empTypeTotal) * 100 : 0}
                  color={HZ_COLORS.amber}
                />
              </div>

              <div className="mt-6 grid grid-cols-2 gap-2 pt-4 border-t border-border/60">
                <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                  <Link to="/hr/employees/new">
                    <UserPlus className="size-3.5 mr-1.5" /> Add Employee
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="text-xs">
                  <Link to="/hr/employees/import">
                    <UploadCloud className="size-3.5 mr-1.5" /> Bulk Import
                  </Link>
                </Button>
              </div>
            </HzSectionCard>
          </div>
        </div>
      )}

      {effectiveActiveTab === "attendance" && (
        <div className="space-y-6">
          <HzKpiStrip>
            <HzKpiCard
              label="Present Today"
              value={headcount.presentToday}
              delta={`${presentPct}%`}
              deltaTone="success"
              subtitle={`Out of ${headcount.active} active`}
              tone="brand"
              icon={<Clock className="size-5" />}
              href="/hr/attendance?tab=records"
            />
            <HzKpiCard
              label="On-Time Check-Ins"
              value={onTimeCount}
              delta="Within Grace"
              deltaTone="success"
              subtitle="Punctual arrivals"
              tone="success"
              icon={<CheckCircle2 className="size-5" />}
            />
            <HzKpiCard
              label="Late Arrivals"
              value={lateArrivals.length}
              delta={lateArrivals.length > 0 ? "Review" : "Clean"}
              deltaTone={lateArrivals.length > 0 ? "warning" : "success"}
              subtitle="After shift cutoff"
              tone="warning"
              icon={<AlertTriangle className="size-5" />}
              href="/hr/attendance?tab=regularizations"
            />
            <HzKpiCard
              label="On Leave / Absent"
              value={`${headcount.onLeave} / ${absentToday}`}
              delta="Away"
              deltaTone="info"
              subtitle="Approved leave vs unlogged"
              tone="info"
              icon={<CalendarDays className="size-5" />}
              href="/hr/attendance?tab=timesheets"
            />
          </HzKpiStrip>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <HzSectionCard
              className="lg:col-span-7"
              title="Daily Attendance Trend"
              description="Stacked present vs absent/off headcount across recent working days"
              actions={
                <div className="flex gap-2">
                  <Button asChild variant="outline" size="xs" className="text-xs">
                    <Link to="/hr/attendance?tab=timesheets">
                      <FileSpreadsheet className="size-3.5 mr-1" /> Timesheet
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="xs" className="text-xs">
                    <Link to="/hr/attendance/setup?tab=shifts">Shift Roster</Link>
                  </Button>
                </div>
              }
            >
              <AnimatedApexChart
                options={attendanceBarOptions}
                series={attendanceBarSeries}
                type="bar"
                height={270}
                isLoading={isLoading}
              />
            </HzSectionCard>

            <HzSectionCard
              className="lg:col-span-5"
              title="Today's Presence Breakdown"
              description={`${headcount.active} active workforce status`}
            >
              <div className="space-y-4">
                <HzProgressBar
                  label="On Time"
                  valueLabel={`${onTimeCount}`}
                  percentage={headcount.active ? (onTimeCount / headcount.active) * 100 : 0}
                  color={HZ_COLORS.emerald}
                />
                <HzProgressBar
                  label="Late"
                  valueLabel={`${lateArrivals.length}`}
                  percentage={headcount.active ? (lateArrivals.length / headcount.active) * 100 : 0}
                  color={HZ_COLORS.amber}
                />
                <HzProgressBar
                  label="On Leave"
                  valueLabel={`${headcount.onLeave}`}
                  percentage={headcount.active ? (headcount.onLeave / headcount.active) * 100 : 0}
                  color={HZ_COLORS.sky}
                />
                <HzProgressBar
                  label="Not Clocked In"
                  valueLabel={`${absentToday}`}
                  percentage={headcount.active ? (absentToday / headcount.active) * 100 : 0}
                  color={HZ_COLORS.rose}
                />
              </div>
              <div className="mt-6 pt-4 border-t border-border/60 flex items-center justify-between gap-2">
                <Button asChild variant="outline" size="sm" className="flex-1 text-xs">
                  <Link to="/hr/attendance?tab=matrix">Attendance Matrix</Link>
                </Button>
                <Button asChild size="sm" className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                  <Link to="/hr/attendance?tab=live">Live Attendance</Link>
                </Button>
              </div>
            </HzSectionCard>
          </div>
        </div>
      )}

      {effectiveActiveTab === "payroll" && (
        <div className="space-y-6">
          <HzKpiStrip>
            <HzKpiCard
              label="Latest Net Payroll"
              value={formatCurrency(payroll.latestNet)}
              delta="Disbursed"
              deltaTone="success"
              subtitle="Most recent cycle net"
              tone="brand"
              icon={<Wallet className="size-5" />}
              href="/hr/payroll"
            />
            <HzKpiCard
              label="Total Deductions"
              value={formatCurrency(payroll.latestDeductions)}
              delta="PF · ESI · TDS"
              deltaTone="info"
              subtitle="Statutory & tax withholdings"
              tone="info"
              icon={<FileSpreadsheet className="size-5" />}
              href="/hr/payroll/compliance?tab=registers"
            />
            <HzKpiCard
              label="Completed Pay Runs"
              value={payroll.runsCount}
              delta="Audited"
              deltaTone="brand"
              subtitle="Closed fiscal cycles"
              tone="success"
              icon={<CheckCircle2 className="size-5" />}
              href="/hr/payroll?tab=history"
            />
            <HzKpiCard
              label="Active Employees on Payroll"
              value={headcount.active}
              delta={`${activePct}%`}
              deltaTone="success"
              subtitle="Eligible for next cycle"
              tone="warning"
              icon={<Users className="size-5" />}
              href="/hr/payroll/people?tab=salaries"
            />
          </HzKpiStrip>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <HzSectionCard
              className="lg:col-span-7"
              title="Payroll Cost Trajectory"
              description="Net disbursement trend across completed pay cycles"
              actions={
                <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                  <Link to="/hr/payroll">Run Payroll</Link>
                </Button>
              }
            >
              <AnimatedApexChart
                options={payrollAreaOptions}
                series={payrollAreaSeries}
                type="area"
                height={270}
                isLoading={isLoading}
              />
              <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-border/60">
                <Button asChild variant="outline" size="xs" className="text-xs">
                  <Link to="/hr/payroll">
                    <Sparkles className="size-3.5 mr-1 text-primary" /> Run Monthly Payroll
                  </Link>
                </Button>
                <Button asChild variant="outline" size="xs" className="text-xs">
                  <Link to="/hr/payroll/people?tab=payslips-billing">Generate Payslips</Link>
                </Button>
                <Button asChild variant="outline" size="xs" className="text-xs">
                  <Link to="/hr/payroll/settings?tab=structures">Salary Components</Link>
                </Button>
              </div>
            </HzSectionCard>

            <HzSectionCard
              className="lg:col-span-5"
              title="Pay Run Readiness Checklist"
              description="5-stage cycle verification flow"
            >
              <HzStepTimeline steps={payrollRunSteps} />
            </HzSectionCard>
          </div>
        </div>
      )}
    </HzPageShell>
  );
}
