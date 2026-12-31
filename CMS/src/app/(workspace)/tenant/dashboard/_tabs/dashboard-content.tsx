"use client";

import { useState, useEffect, Suspense, useMemo } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { format, startOfDay, startOfWeek, startOfMonth, startOfQuarter, startOfYear, endOfDay } from "date-fns";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { useCurrentProfile } from "@/lib/session";
import { useWorkspaceSubscription } from "@/hooks/use-workspace-subscription";
import { usePermissions } from "@/lib/permissions";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { OrganizationAnnouncementsWidget } from "@/components/dashboard/organization-announcements-widget";
import { Button } from "@/components/ui/button";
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
  HzQuickModuleCard,
  HzSectionCard,
  HzStatusPill,
  HzTabBar,
  useRootPrimaryHex,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import {
  Users,
  UserPlus,
  Clock,
  CalendarCheck,
  Wallet,
  RefreshCw,
  Crown,
  CheckCircle2,
  Blocks,
  Plug,
  ShieldCheck,
  Settings,
  FileSearch,
  Globe,
  ArrowUpRight,
  AlertTriangle,
} from "lucide-react";
import { useTenantHubTab } from "../../_shared/use-tenant-tab";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

const DASHBOARD_TABS = ["overview", "workforce", "workspace"] as const;
type TenantDashTab = (typeof DASHBOARD_TABS)[number];

const DASHBOARD_TAB_ALIASES: Record<string, TenantDashTab> = {
  approvals: "workforce",
  "modules-health": "workspace",
  plan: "workspace",
};

function resolveDateRangeWindow(range: HzDateRangeValue): {
  from: string;
  to: string;
  label: string;
} {
  const now = new Date();
  const toDate = endOfDay(now);
  let fromDate: Date;
  let label: string;

  switch (range) {
    case "today":
      fromDate = startOfDay(now);
      label = `Today (${format(now, "dd MMM")})`;
      break;
    case "this_week":
      fromDate = startOfWeek(now, { weekStartsOn: 1 });
      label = `${format(fromDate, "dd MMM")} – ${format(toDate, "dd MMM")}`;
      break;
    case "this_quarter":
      fromDate = startOfQuarter(now);
      label = `Quarter (${format(fromDate, "dd MMM")} – ${format(toDate, "dd MMM")})`;
      break;
    case "ytd":
      fromDate = startOfYear(now);
      label = `YTD (${format(fromDate, "dd MMM yyyy")} – Today)`;
      break;
    case "this_month":
    default:
      fromDate = startOfMonth(now);
      label = format(now, "MMMM yyyy");
      break;
  }

  return {
    from: format(fromDate, "yyyy-MM-dd"),
    to: format(toDate, "yyyy-MM-dd"),
    label,
  };
}

export default function TenantDashboardContent() {
  const [isMounted, setIsMounted] = useState(false);
  const [activeTab, setActiveTab] = useTenantHubTab(
    DASHBOARD_TABS,
    "overview",
    DASHBOARD_TAB_ALIASES
  );
  const [dateRange, setDateRange] = useState<HzDateRangeValue>("this_month");
  const primaryHex = useRootPrimaryHex();
  const { data: profile } = useCurrentProfile();
  const { can, canAny, isWorkspaceAdmin, isSuperAdmin } = usePermissions();
  const { formatCurrency, tenant: settingsTenant } = useWorkspaceSettings();

  const dateWindow = useMemo(() => resolveDateRangeWindow(dateRange), [dateRange]);

  const canViewEmployees = isWorkspaceAdmin || isSuperAdmin || canAny("hrm.employees.view", "hrm.departments.view");
  const canCreateEmployees = isWorkspaceAdmin || isSuperAdmin || can("hrm.employees.create");
  const canViewAttendance =
    isWorkspaceAdmin || isSuperAdmin || canAny("hrm.attendance.view", "hrm.attendances.view", "hrm.timesheets.view", "hrm.shifts.view");
  const canViewLeave =
    isWorkspaceAdmin || isSuperAdmin || canAny("hrm.leave.view", "hrm.leave-applications.view", "hrm.leave-balance.view", "hrm.approvals.view");
  const canViewRecruitment = isWorkspaceAdmin || isSuperAdmin || can("hrm.recruitment.view");
  const canViewPayroll =
    isWorkspaceAdmin || isSuperAdmin || canAny("hrm.payroll.view", "hrm.payrolls.view", "hrm.payslip.view", "hrm.set-salary.view");
  const canAccessHrTelemetry =
    isWorkspaceAdmin ||
    isSuperAdmin ||
    canAny("hrm.dashboard.view", "hrm.employees.view", "hrm.attendance.view", "hrm.leave.view", "hrm.payroll.view");

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // M-P2-05 & P3-CA01-002: Wire YYYY-MM-DD date window into queryKey & query params; surface genuine errors instead of silent {}
  const {
    data: dash,
    isLoading: isDashLoading,
    isFetching: isDashFetching,
    isError: isDashError,
    error: dashError,
    refetch: refetchDash,
  } = useQuery<any>({
    queryKey: ["tenant-admin-dashboard-live", dateRange, dateWindow.from, dateWindow.to],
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
    enabled: canAccessHrTelemetry,
    staleTime: 30 * 1000,
    retry: 1,
  });

  const { data: subscription } = useWorkspaceSubscription({
    tenantId: profile?.tenant_id,
    enabled: !!profile?.tenant_id && !isSuperAdmin,
  });

  const { data: todos = [] } = useQuery<any[]>({
    queryKey: ["tenant-admin-dashboard-todos"],
    queryFn: async () => {
      try {
        const res = await api.get<any>("/todos");
        const list = res?.data || res || [];
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
    staleTime: 30 * 1000,
  });

  const tenantName = profile?.tenant?.name || settingsTenant?.name || "Workspace";
  const firstName =
    profile?.full_name?.trim()?.split(/\s+/)[0] ||
    profile?.email?.split("@")[0] ||
    "Administrator";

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
  const attendanceTrend = dash?.attendanceTrend || {
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    present: [0, 0, 0, 0, 0],
    absent: [0, 0, 0, 0, 0],
  };
  const lateArrivals: any[] = Array.isArray(dash?.lateArrivalsToday) ? dash.lateArrivalsToday : [];
  const leaveSummary = dash?.leaveSummary || {
    totalRequests: 0,
    pendingCount: 0,
    approvedCount: 0,
    distribution: [],
  };
  const pendingApprovals: any[] = Array.isArray(dash?.pendingApprovals) ? dash.pendingApprovals : [];
  const recruitment = dash?.recruitment || { totalJobs: 0, openJobs: 0 };
  const payroll = dash?.payroll || { latestNet: 0, latestDeductions: 0, runsCount: 0 };
  const upcomingHolidays: any[] = Array.isArray(dash?.upcomingHolidays) ? dash.upcomingHolidays : [];

  const totalTodos = todos.length;
  const completedTodos = todos.filter((t) => Boolean(t?.completed)).length;
  const openTodos = totalTodos - completedTodos;

  const activePct = headcount.total > 0 ? Math.round((headcount.active / headcount.total) * 100) : 0;
  const presentPct = headcount.active > 0 ? Math.round((headcount.presentToday / headcount.active) * 100) : 0;
  const empTypes = headcount.byEmploymentType || { full_time: 0, part_time: 0, contract: 0, intern: 0 };
  const empTypeTotal =
    Number(empTypes.full_time || 0) +
    Number(empTypes.part_time || 0) +
    Number(empTypes.contract || 0) +
    Number(empTypes.intern || 0) ||
    Number(headcount.total || 0);

  const maxEmployeesLimit = Number(subscription?.maxEmployees || 0);
  const seatSummary =
    maxEmployeesLimit > 0 ? `${headcount.active} / ${maxEmployeesLimit} seats` : `${headcount.active} active`;
  const seatPct = maxEmployeesLimit > 0 ? Math.min(100, Math.round((headcount.active / maxEmployeesLimit) * 100)) : 0;

  const deptChartOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { type: "bar", background: "transparent", toolbar: { show: false }, fontFamily: "inherit" },
      colors: [primaryHex],
      plotOptions: { bar: { borderRadius: 6, horizontal: true, barHeight: "48%" } },
      dataLabels: { enabled: false },
      xaxis: {
        categories: deptDist.length > 0 ? deptDist.map((d) => d.name) : ["No Departments"],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: HZ_COLORS.slate500, fontSize: "11px" } },
      },
      yaxis: { labels: { style: { colors: HZ_COLORS.slate500, fontSize: "11px" } } },
      grid: { borderColor: "rgba(148,163,184,0.18)", strokeDashArray: 4 },
    }),
    [deptDist, primaryHex]
  );

  const deptChartSeries = useMemo(
    () => [{ name: "Employees", data: deptDist.length > 0 ? deptDist.map((d) => d.count) : [0] }],
    [deptDist]
  );

  const attendanceChartOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { type: "bar", stacked: true, background: "transparent", toolbar: { show: false }, fontFamily: "inherit" },
      colors: [primaryHex, "#E2E8F0"],
      plotOptions: { bar: { columnWidth: "44%", borderRadius: 6, borderRadiusApplication: "end" } },
      xaxis: {
        categories: attendanceTrend.labels || [],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: HZ_COLORS.slate500, fontSize: "11px" } },
      },
      yaxis: {
        min: 0,
        forceNiceScale: true,
        labels: {
          style: { colors: HZ_COLORS.slate500, fontSize: "11px" },
          formatter: (val: number) => String(Math.round(val)),
        },
      },
      grid: { borderColor: "rgba(148,163,184,0.18)", strokeDashArray: 4 },
      dataLabels: { enabled: false },
      legend: { position: "top", horizontalAlign: "right", fontSize: "12px" },
    }),
    [attendanceTrend.labels, primaryHex]
  );

  const attendanceChartSeries = useMemo(
    () => [
      { name: "Present", data: attendanceTrend.present || [] },
      { name: "Absent / Off", data: attendanceTrend.absent || [] },
    ],
    [attendanceTrend.present, attendanceTrend.absent]
  );

  const leaveDist: Array<{ name: string; count: number }> = Array.isArray(leaveSummary.distribution)
    ? leaveSummary.distribution
    : [];

  const leaveDonutOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { type: "donut", background: "transparent", toolbar: { show: false }, fontFamily: "inherit" },
      colors: [primaryHex, HZ_COLORS.cyan, HZ_COLORS.emeraldBright, HZ_COLORS.amber, HZ_COLORS.roseBright],
      labels: leaveDist.length > 0 ? leaveDist.map((d) => d.name) : ["No Leave Requests"],
      legend: { position: "bottom", fontSize: "11px" },
      stroke: { width: 0 },
      dataLabels: { enabled: false },
      plotOptions: {
        pie: {
          donut: {
            size: "68%",
            labels: {
              show: true,
              total: { show: true, label: "Requests", formatter: () => String(leaveSummary.totalRequests || 0) },
            },
          },
        },
      },
    }),
    [leaveDist, leaveSummary.totalRequests, primaryHex]
  );

  const leaveDonutSeries = useMemo(
    () => (leaveDist.length > 0 ? leaveDist.map((d) => d.count) : [1]),
    [leaveDist]
  );

  const allWorkspaceShortcuts = [
    {
      title: "App Marketplace & Add-ons",
      description: "Activate enterprise add-ons including AI Analytics, Biometric Sync, WhatsApp Bot, and Agile PM.",
      href: "/tenant/billing?tab=addons",
      icon: <Blocks className="size-4" />,
      tone: "brand" as HzTone,
      perm: "tenant.modules.manage",
    },
    {
      title: "Integrations & Storage Hub",
      description: "Configure organization-scoped OAuth/API connectors, Storage Quotas, Cloud Drives, and Webhooks.",
      href: "/tenant/integrations",
      icon: <Plug className="size-4" />,
      tone: "info" as HzTone,
      perm: "tenant.integrations.manage",
    },
    {
      title: "Users & Roles (RBAC)",
      description: "Manage admin accounts, role templates, module access matrices, and user overrides.",
      href: "/tenant/roles",
      icon: <ShieldCheck className="size-4" />,
      tone: "success" as HzTone,
      perm: "tenant.roles.manage",
    },
    {
      title: "Subscription & Billing",
      description: "Review active plan tier, employee seat utilization, invoices, UTR payments, and add-on renewals.",
      href: "/tenant/billing?tab=subscription",
      icon: <Crown className="size-4" />,
      tone: "warning" as HzTone,
      badge: subscription?.planName || "Active",
      perm: "tenant.billing.manage",
    },
    {
      title: "Custom Domain & Branding",
      description: "Configure your white-label portal domain, SSL verification, and company logo.",
      href: "/tenant/settings?tab=domain",
      icon: <Globe className="size-4" />,
      tone: "brand" as HzTone,
      perm: "tenant.settings.manage",
    },
    {
      title: "Audit Logs & Security",
      description: "Inspect administrative actions, login trails, and multi-tenant compliance records.",
      href: "/tenant/audit-logs",
      icon: <FileSearch className="size-4" />,
      tone: "neutral" as HzTone,
      perm: "tenant.audit-logs.view",
    },
  ];
  const workspaceShortcuts = allWorkspaceShortcuts.filter(
    (item) => isWorkspaceAdmin || isSuperAdmin || can(item.perm)
  );

  return (
    <HzPageShell>
      <HzPageHeader
        title={`Welcome back, ${firstName}`}
        description={`Real-time workforce, attendance, payroll, and workspace administration for ${tenantName}.`}
        badge={<HzStatusPill label={subscription?.planName || "Active Workspace"} tone="brand" />}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetchDash()}
              disabled={isDashFetching}
              className="h-9 rounded-lg border-border/80 text-xs"
            >
              <RefreshCw className={`size-3.5 mr-1.5 ${isDashFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {(isWorkspaceAdmin || isSuperAdmin || can("tenant.integrations.manage")) && (
              <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
                <Link to="/tenant/integrations">
                  <Plug className="size-3.5 mr-1.5 text-primary" /> Integrations
                </Link>
              </Button>
            )}
            {canCreateEmployees && (
              <Button
                asChild
                size="sm"
                className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
              >
                <Link to="/hr/employees">
                  <UserPlus className="size-3.5 mr-1.5" /> Add Employee
                </Link>
              </Button>
            )}
          </>
        }
      />

      {/* Honest API Error Alert Banner with Retry (P3-CA01-002) */}
      {isDashError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-destructive"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="size-4 shrink-0" />
            <span className="font-medium">
              {(dashError as any)?.response?.data?.error ||
                (dashError as any)?.message ||
                "Unable to load live dashboard metrics. Displayed values may be incomplete."}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetchDash()}
            disabled={isDashFetching}
            className="min-h-11 px-4 border-destructive/40 text-destructive hover:bg-destructive/10 text-xs font-semibold shrink-0"
          >
            <RefreshCw className={`size-3.5 mr-1.5 ${isDashFetching ? "animate-spin" : ""}`} />
            Retry
          </Button>
        </div>
      )}

      {/* Tenant Action Summary Banner */}
      <div className="rounded-[20px] border border-border bg-card text-foreground p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center rounded-lg bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                {tenantName}
              </span>
              <span className="text-[11px] text-muted-foreground">{seatSummary}</span>
              <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                Window: {dateWindow.label}
              </span>
            </div>
            <p className="text-sm text-muted-foreground pt-1">
              {isDashLoading ? (
                "Syncing live workspace metrics..."
              ) : (
                <>
                  You have{" "}
                  <Link to="/hr/leave?tab=applications" className="font-semibold text-foreground underline underline-offset-2">
                    {leaveSummary.pendingCount} pending leave {leaveSummary.pendingCount === 1 ? "request" : "requests"}
                  </Link>
                  ,{" "}
                  <Link to="/tenant/todo" className="font-semibold text-foreground underline underline-offset-2">
                    {openTodos} open {openTodos === 1 ? "task" : "tasks"}
                  </Link>
                  , and{" "}
                  <Link to="/hr/recruitment?tab=jobs" className="font-semibold text-foreground underline underline-offset-2">
                    {recruitment.openJobs} open {recruitment.openJobs === 1 ? "role" : "roles"}
                  </Link>
                  .
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <Button asChild size="sm" className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold">
              <Link to="/hr/employees">
                <Users className="size-3.5 mr-1.5" /> Directory ({headcount.total})
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-lg border-border text-xs"
            >
              <Link to="/tenant/billing?tab=subscription">
                <Crown className="size-3.5 mr-1.5 text-primary" /> Plan &amp; Seats
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* HumaniZen Tabs + Date Range (wired to refetch!) */}
      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as TenantDashTab)}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "workforce", label: "Workforce & Approvals", count: pendingApprovals.length },
          { id: "workspace", label: "Workspace & Plan", count: workspaceShortcuts.length },
        ]}
        rightSlot={
          <div className="flex items-center gap-2">
            {isDashFetching && !isDashLoading && (
              <span className="text-[11px] text-muted-foreground animate-pulse">Updating...</span>
            )}
            <HzDateRangeFilter value={dateRange} onChange={setDateRange} />
          </div>
        }
      />

      {/* Primary KPI Strip */}
      <HzKpiStrip>
        {canViewEmployees && (
          <HzKpiCard
            label="Total Workforce"
            value={headcount.total}
            delta={`${activePct}% Active`}
            deltaTone="success"
            subtitle={`${seatSummary} · ${headcount.onLeave} on leave`}
            tone="brand"
            icon={<Users className="size-5" />}
            href="/hr/employees"
            isLoading={isDashLoading}
          />
        )}
        {canViewAttendance && (
          <HzKpiCard
            label="Attendance Today"
            value={`${headcount.presentToday} / ${headcount.active}`}
            delta={`${presentPct}% Present`}
            deltaTone={presentPct >= 80 ? "success" : "warning"}
            subtitle={`${lateArrivals.length} late arrival(s) logged`}
            tone="success"
            icon={<Clock className="size-5" />}
            href="/hr/attendance"
            isLoading={isDashLoading}
          />
        )}
        {canViewLeave && (
          <HzKpiCard
            label="Pending Leaves"
            value={leaveSummary.pendingCount}
            delta={leaveSummary.pendingCount > 0 ? "Review" : "All Clear"}
            deltaTone={leaveSummary.pendingCount > 0 ? "warning" : "success"}
            subtitle={`${leaveSummary.approvedCount} approved · ${leaveSummary.totalRequests} total`}
            tone="warning"
            icon={<CalendarCheck className="size-5" />}
            href="/hr/leave"
            isLoading={isDashLoading}
          />
        )}
        {canViewPayroll && (
          <HzKpiCard
            label="Latest Net Payroll"
            value={formatCurrency(payroll.latestNet || 0)}
            delta={`${payroll.runsCount || 0} Runs`}
            deltaTone="info"
            subtitle={canViewRecruitment ? `${recruitment.openJobs} open job postings` : `${payroll.runsCount || 0} completed runs`}
            tone="info"
            icon={<Wallet className="size-5" />}
            href="/hr/payroll"
            isLoading={isDashLoading}
          />
        )}
      </HzKpiStrip>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <HzSectionCard
              className="lg:col-span-5"
              title="Employees by Department"
              actions={
                <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                  <Link to="/hr/organization?tab=departments">Manage</Link>
                </Button>
              }
            >
              {isMounted && deptDist.length > 0 ? (
                <Suspense fallback={<div className="h-[220px] animate-pulse rounded-lg bg-muted/40" />}>
                  <Chart options={deptChartOptions} series={deptChartSeries} type="bar" height={220} width="100%" />
                </Suspense>
              ) : (
                <HzEmptyState icon={<Users className="size-5" />} title="No departments yet" description="Assign employees to departments to view headcount distribution." />
              )}
            </HzSectionCard>

            <HzSectionCard
              className="lg:col-span-4"
              title="Attendance Trend"
              actions={
                <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                  <Link to="/hr/attendance">Records</Link>
                </Button>
              }
            >
              {isMounted && (
                <Suspense fallback={<div className="h-[220px] animate-pulse rounded-lg bg-muted/40" />}>
                  <Chart options={attendanceChartOptions} series={attendanceChartSeries} type="bar" height={220} width="100%" />
                </Suspense>
              )}
            </HzSectionCard>

            <HzSectionCard
              className="lg:col-span-3"
              title="Leave Mix"
              badge={<HzStatusPill label={`${leaveSummary.totalRequests}`} tone="neutral" showDot={false} />}
            >
              {isMounted && leaveDist.length > 0 ? (
                <Suspense fallback={<div className="h-[210px] animate-pulse rounded-lg bg-muted/40" />}>
                  <Chart options={leaveDonutOptions} series={leaveDonutSeries} type="donut" height={210} width="100%" />
                </Suspense>
              ) : (
                <HzEmptyState icon={<CalendarCheck className="size-5" />} title="No leave data" description="Logged leave activity will appear here." />
              )}
            </HzSectionCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <HzSectionCard
              className="lg:col-span-4"
              title="Pending Leave Approvals"
              actions={
                <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                  <Link to="/hr/approvals">Open Queue</Link>
                </Button>
              }
            >
              {pendingApprovals.length === 0 ? (
                <HzEmptyState icon={<CheckCircle2 className="size-5" />} title="All caught up" description="All leave applications are up to date." />
              ) : (
                <div className="divide-y divide-border/60">
                  {pendingApprovals.slice(0, 5).map((item: any) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">{item.employeeName}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {item.leaveType} · {item.days}d {item.startDate ? `(${format(new Date(item.startDate), "dd MMM")})` : ""}
                        </p>
                      </div>
                      <HzStatusPill label="Pending" tone="warning" />
                    </div>
                  ))}
                </div>
              )}
            </HzSectionCard>

            <HzSectionCard
              className="lg:col-span-4"
              title="Tasks & Upcoming Holidays"
              actions={
                <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                  <Link to="/hr/organization?tab=holidays">Holidays</Link>
                </Button>
              }
            >
              <div className="grid grid-cols-2 divide-x divide-border/60 pb-3 border-b border-border/60 mb-3">
                <Link to="/tenant/todo" className="pr-3 hover:text-primary transition-colors no-underline">
                  <span className="text-[11px] text-muted-foreground block">Open Tasks</span>
                  <span className="text-xl font-bold text-foreground tabular-nums">{openTodos}</span>
                </Link>
                <Link to="/tenant/todo" className="pl-3 hover:text-primary transition-colors no-underline">
                  <span className="text-[11px] text-muted-foreground block">Completed</span>
                  <span className="text-xl font-bold text-emerald-600 tabular-nums">{completedTodos}</span>
                </Link>
              </div>
              {upcomingHolidays.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-2">No upcoming holidays scheduled.</p>
              ) : (
                <div className="divide-y divide-border/60">
                  {upcomingHolidays.slice(0, 4).map((h: any) => (
                    <div key={h.id} className="flex items-center justify-between text-xs py-2 first:pt-0 last:pb-0">
                      <span className="font-medium text-foreground truncate">{h.name}</span>
                      <span className="text-[11px] text-muted-foreground shrink-0 ml-2">
                        {h.date ? format(new Date(h.date), "dd MMM") : "—"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </HzSectionCard>

            <div className="lg:col-span-4">
              <OrganizationAnnouncementsWidget compact />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WORKFORCE & APPROVALS */}
      {activeTab === "workforce" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <HzSectionCard
            className="lg:col-span-6"
            title="Employment Type Mix"
            description={`${empTypeTotal} categorized personnel`}
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                <Link to="/hr/employees">Directory <ArrowUpRight className="size-3.5 ml-1" /></Link>
              </Button>
            }
          >
            <div className="space-y-4">
              <HzProgressBar label="Full Time" valueLabel={String(empTypes.full_time || 0)} percentage={empTypeTotal ? ((empTypes.full_time || 0) / empTypeTotal) * 100 : 0} color={HZ_COLORS.brand} />
              <HzProgressBar label="Contract" valueLabel={String(empTypes.contract || 0)} percentage={empTypeTotal ? ((empTypes.contract || 0) / empTypeTotal) * 100 : 0} color={HZ_COLORS.cyan} />
              <HzProgressBar label="Part Time" valueLabel={String(empTypes.part_time || 0)} percentage={empTypeTotal ? ((empTypes.part_time || 0) / empTypeTotal) * 100 : 0} color={HZ_COLORS.emeraldBright} />
              <HzProgressBar label="Intern" valueLabel={String(empTypes.intern || 0)} percentage={empTypeTotal ? ((empTypes.intern || 0) / empTypeTotal) * 100 : 0} color={HZ_COLORS.amber} />
            </div>
          </HzSectionCard>

          <HzSectionCard
            className="lg:col-span-6"
            title="Seat Utilization & License Health"
            description={subscription?.planName ? `Active Plan: ${subscription.planName}` : "Workspace subscription capacity"}
            actions={
              <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                <Link to="/tenant/billing?tab=subscription">Manage Plan</Link>
              </Button>
            }
          >
            <div className="space-y-4">
              <HzProgressBar
                label="Employee Seat Allocation"
                valueLabel={seatSummary}
                percentage={maxEmployeesLimit > 0 ? seatPct : activePct}
                color={seatPct >= 90 ? HZ_COLORS.amber : HZ_COLORS.brand}
              />
              <div className="grid grid-cols-2 gap-3 pt-2">
                <Button asChild variant="outline" size="sm" className="text-xs rounded-lg">
                  <Link to="/tenant/users">Manage Users</Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="text-xs rounded-lg">
                  <Link to="/tenant/settings">
                    <Settings className="size-3.5 mr-1.5" /> Settings
                  </Link>
                </Button>
              </div>
            </div>
          </HzSectionCard>
        </div>
      )}

      {/* TAB 3: WORKSPACE & PLAN */}
      {activeTab === "workspace" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {workspaceShortcuts.map((s) => (
            <HzQuickModuleCard key={s.href} {...s} />
          ))}
        </div>
      )}
    </HzPageShell>
  );
}
