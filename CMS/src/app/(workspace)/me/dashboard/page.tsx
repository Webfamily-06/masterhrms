'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useEffect, Suspense, useMemo, memo } from "react";
import dynamic from "next/dynamic";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { toast } from "sonner";
import { Link } from "@/src/lib/router-compat";
import { OrganizationAnnouncementsWidget } from "@/components/dashboard/organization-announcements-widget";
import { MeMasterHrmsWidgetsDeck } from "@/components/masterhrms-widgets/me-widgets-deck";
import { format, formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  HZ_COLORS,
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzProgressBar,
  HzSectionCard,
  HzStatusPill,
  HzTabBar,
  useRootPrimaryHex,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import {
  Clock,
  CalendarPlus,
  RefreshCw,
  LogIn,
  LogOut,
  CheckCircle2,
  Briefcase,
  Users,
  Bell,
  Calendar,
  Sparkles,
  Award,
  MapPin,
  Loader2,
  ExternalLink,
  Cake,
  Edit3,
  FolderKanban,
  ListTodo,
} from "lucide-react";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

type MeDashTab = "overview" | "work" | "team";

function getInitials(name?: string | null) {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function safeFormatDate(val?: string | Date | null, fmt = "dd MMM yyyy") {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "—";
  return format(d, fmt);
}

function formatDurationMinutes(totalMinutes: number | string | null | undefined): string {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = String(Math.floor(mins / 60)).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return `${h}h : ${m}m`;
}

function captureBrowserLocation(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: Number(pos.coords.latitude),
          longitude: Number(pos.coords.longitude),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );
  });
}

const LivePunchClock = memo(function LivePunchClock({
  checkIn,
  checkOut,
  timerColorKey,
}: {
  checkIn?: string | null;
  checkOut?: string | null;
  timerColorKey: "green" | "yellow" | "red" | "neutral";
}) {
  const [nowTick, setNowTick] = useState(() => Date.now());
  const isRunning = Boolean(checkIn && !checkOut);

  useEffect(() => {
    if (!isRunning) return;
    setNowTick(Date.now());
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isRunning]);

  const liveTimer = useMemo(() => {
    if (!checkIn) return "00:00:00";
    const startMs = new Date(checkIn).getTime();
    if (Number.isNaN(startMs)) return "00:00:00";
    const endMs = checkOut ? new Date(checkOut).getTime() : nowTick;
    const diffSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
    const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
    const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
    const s = String(diffSec % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }, [checkIn, checkOut, nowTick]);

  return (
    <span
      className={`text-3xl sm:text-4xl font-black tracking-tight tabular-nums ${
        timerColorKey === "green"
          ? "text-emerald-600 dark:text-emerald-400"
          : timerColorKey === "yellow"
            ? "text-amber-600 dark:text-amber-400"
            : timerColorKey === "red"
              ? "text-rose-600 dark:text-rose-400"
              : "text-foreground"
      }`}
    >
      {liveTimer}
    </span>
  );
});

export default function EmployeeDashboardPage() {
  const queryClient = useQueryClient();
  const { data: profile } = useCurrentProfile();
  const [isMounted, setIsMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<MeDashTab>("overview");
  const [applyLeaveOpen, setApplyLeaveOpen] = useState(false);
  const primaryHex = useRootPrimaryHex();

  // Apply Leave Form State
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [leaveFrom, setLeaveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveTo, setLeaveTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState("");

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const { data: dashData, isLoading, isFetching, refetch } = useQuery<any>({
    queryKey: ["me-dashboard-realtime"],
    queryFn: async () => {
      const res = await api.get<any>("/me/dashboard");
      return res?.data || res || {};
    },
    refetchInterval: 30000,
  });

  const employee = dashData?.employee || {};
  const attendanceToday = dashData?.attendanceToday || {};
  const attendanceSummary = dashData?.attendanceSummary || {};
  const leaveSummary = dashData?.leaveSummary || {};
  const shiftToday = dashData?.shiftToday || null;
  const projects: any[] = Array.isArray(dashData?.projects) ? dashData.projects : [];
  const tasks: any[] = Array.isArray(dashData?.tasks) ? dashData.tasks : [];
  const performanceTrend = dashData?.performanceTrend || {
    labels: [],
    values: [],
    totalHours: 0,
    deltaPct: 0,
  };
  const skills: any[] = Array.isArray(dashData?.skills) ? dashData.skills : [];
  const teamBirthday = dashData?.teamBirthday || null;
  const nextHoliday = dashData?.nextHoliday || null;
  const teamMembers: any[] = Array.isArray(dashData?.teamMembers) ? dashData.teamMembers : [];
  const notifications: any[] = Array.isArray(dashData?.notifications) ? dashData.notifications : [];
  const meetings: any[] = Array.isArray(dashData?.meetings) ? dashData.meetings : [];

  const isClockedIn = Boolean(attendanceToday?.checkIn && !attendanceToday?.checkOut);
  const isClockedOut = Boolean(attendanceToday?.checkIn && attendanceToday?.checkOut);

  const checkInMutation = useMutation({
    mutationFn: async () => {
      const coords = await captureBrowserLocation();
      const res: any = await api.post("/me/attendance/check-in", {
        ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
        clientTimestamp: new Date().toISOString(),
      });
      return { res, coords };
    },
    onSuccess: ({ coords }) => {
      toast.success(
        coords
          ? `Punched in at ${format(new Date(), "hh:mm a")} with GPS location saved.`
          : `Punched in at ${format(new Date(), "hh:mm a")} (GPS location unavailable).`
      );
      queryClient.invalidateQueries({ queryKey: ["me-dashboard-realtime"] });
      queryClient.invalidateQueries({ queryKey: ["me-masterhrms-widgets-realtime"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to punch in.");
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: async () => {
      const coords = await captureBrowserLocation();
      const res: any = await api.post("/me/attendance/check-out", {
        ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
        clientTimestamp: new Date().toISOString(),
      });
      return { res, coords };
    },
    onSuccess: ({ coords }) => {
      toast.success(
        coords
          ? `Punched out at ${format(new Date(), "hh:mm a")} with GPS location saved.`
          : `Punched out at ${format(new Date(), "hh:mm a")}.`
      );
      queryClient.invalidateQueries({ queryKey: ["me-dashboard-realtime"] });
      queryClient.invalidateQueries({ queryKey: ["me-masterhrms-widgets-realtime"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to punch out.");
    },
  });

  const applyLeaveMutation = useMutation({
    mutationFn: async () => {
      if (!leaveTypeId) throw new Error("Please select a leave type.");
      if (!leaveFrom || !leaveTo) throw new Error("Please select start and end dates.");
      return api.post("/me/leave/applications", {
        leaveTypeId,
        startDate: leaveFrom,
        endDate: leaveTo,
        reason: leaveReason.trim() || "Personal leave request",
      });
    },
    onSuccess: () => {
      toast.success("Leave request submitted successfully.");
      setApplyLeaveOpen(false);
      setLeaveReason("");
      queryClient.invalidateQueries({ queryKey: ["me-dashboard-realtime"] });
      queryClient.invalidateQueries({ queryKey: ["me-masterhrms-widgets-realtime"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to submit leave request.");
    },
  });

  const dist = attendanceSummary?.distribution || { onTime: 0, late: 0, wfh: 0, absent: 0, onLeave: 0 };
  const leavesChartSeries = useMemo(() => {
    const arr = [
      Number(dist.onTime || 0),
      Number(dist.late || 0),
      Number(dist.wfh || 0),
      Number(dist.absent || 0),
      Number(dist.onLeave || 0),
    ];
    return arr.some((v) => v > 0) ? arr : [1, 0, 0, 0, 0];
  }, [dist.onTime, dist.late, dist.wfh, dist.absent, dist.onLeave]);

  const leavesChartOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { height: 220, type: "donut", background: "transparent", toolbar: { show: false }, fontFamily: "inherit" },
      dataLabels: { enabled: false },
      colors: [primaryHex, HZ_COLORS.amber, HZ_COLORS.cyan, HZ_COLORS.roseBright, HZ_COLORS.emeraldBright],
      labels: ["On Time", "Late", "Work From Home", "Absent", "On Leave"],
      legend: { position: "bottom", fontSize: "11px" },
      plotOptions: {
        pie: {
          donut: {
            size: "68%",
            labels: {
              show: true,
              total: {
                show: true,
                label: "On Time",
                formatter: () => String(dist.onTime || 0),
              },
            },
          },
        },
      },
    }),
    [dist.onTime, primaryHex]
  );

  const performanceChartOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: {
        height: 250,
        type: "area",
        background: "transparent",
        toolbar: { show: false },
        zoom: { enabled: false },
        fontFamily: "inherit",
      },
      colors: [primaryHex],
      dataLabels: { enabled: false },
      stroke: { curve: "smooth", width: 2.5 },
      fill: {
        type: "solid",
        opacity: 0.12,
      },
      xaxis: {
        categories:
          performanceTrend?.labels?.length > 0
            ? performanceTrend.labels
            : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul"],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: HZ_COLORS.slate500, fontSize: "11px" } },
      },
      yaxis: {
        labels: {
          style: { colors: HZ_COLORS.slate500, fontSize: "11px" },
          formatter: (val: number) => `${Math.round(val)}h`,
        },
      },
      grid: { borderColor: "rgba(148,163,184,0.18)", strokeDashArray: 4 },
      legend: { show: false },
    }),
    [performanceTrend?.labels, primaryHex]
  );

  const performanceChartSeries = useMemo(
    () => [
      {
        name: "Logged Hours",
        data:
          performanceTrend?.values?.length > 0
            ? performanceTrend.values
            : [0, 0, 0, 0, 0, 0, 0],
      },
    ],
    [performanceTrend?.values]
  );

  const fullName = employee?.fullName || profile?.full_name || "Employee";
  const designation = employee?.designationName || employee?.position || "Team Member";
  const department = employee?.departmentName || "General";
  const todayHours = Number(attendanceSummary?.todayHours || 0);
  const weekHours = Number(attendanceSummary?.weekHours || 0);
  const monthHours = Number(attendanceSummary?.monthHours || 0);
  const overtimeHours = Number(attendanceSummary?.overtimeMonthHours || 0);
  const todayPct = Math.min(100, Math.round((todayHours / 9) * 100));
  const weekPct = Math.min(100, Math.round((weekHours / 40) * 100));
  const monthPct = Math.min(100, Math.round((monthHours / 160) * 100));
  const overtimePct = Math.min(100, Math.round((overtimeHours / 20) * 100));

  const timerColorKey: "green" | "yellow" | "red" | "neutral" =
    attendanceToday?.timerColor ||
    (attendanceToday?.checkIn
      ? Number(attendanceToday?.lateMinutes || 0) > 0 || attendanceToday?.status === "late"
        ? "red"
        : "green"
      : "neutral");

  const timerTone: HzTone =
    timerColorKey === "green"
      ? "success"
      : timerColorKey === "yellow"
        ? "warning"
        : timerColorKey === "red"
          ? "danger"
          : "brand";

  const timerLabel =
    timerColorKey === "green"
      ? attendanceToday?.approvedLeaveToday?.halfDay
        ? "On Time (Approved Half-Day)"
        : "On Time"
      : timerColorKey === "yellow"
        ? `Grace Period (${formatDurationMinutes(attendanceToday?.graceUsedMinutes || 0)})`
        : timerColorKey === "red"
          ? `Late (${formatDurationMinutes(attendanceToday?.lateMinutes || 0)})`
          : "Ready to Punch In";

  const pendingLeaves = Number(
    leaveSummary?.pendingRequests ??
      leaveSummary?.pending ??
      dashData?.metrics?.pendingLeavesCount ??
      0
  );
  const remainingLeaves = Number(
    leaveSummary?.remaining ??
      leaveSummary?.remainingDays ??
      leaveSummary?.availableDays ??
      0
  );
  const totalTakenLeaves = Number(
    leaveSummary?.taken ??
      leaveSummary?.takenDays ??
      leaveSummary?.usedDays ??
      0
  );

  return (
    <HzPageShell>
      {/* Page Header */}
      <HzPageHeader
        title={`Good ${new Date().getHours() < 12 ? "Morning" : new Date().getHours() < 17 ? "Afternoon" : "Evening"}, ${fullName.split(" ")[0]}`}
        description={`${designation} · ${department}${employee?.employeeCode ? ` · ID ${employee.employeeCode}` : ""}`}
        badge={<HzStatusPill label={timerLabel} tone={timerTone} />}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 rounded-lg border-border/80 text-xs"
            >
              <RefreshCw className={`size-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setApplyLeaveOpen(true)}
              className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              <CalendarPlus className="size-3.5 mr-1.5" />
              Apply Leave
            </Button>
          </>
        }
      />

      {/* Pending Leaves Banner */}
      {pendingLeaves > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-[#FFFBEB] dark:bg-amber-500/10 px-4 py-3 text-xs">
          <span className="text-amber-900 dark:text-amber-200">
            You have <strong>{pendingLeaves}</strong> pending leave request(s) awaiting manager approval.
          </span>
          <Link to="/me/leave/applications" className="font-semibold text-primary hover:underline">
            View Leave Requests →
          </Link>
        </div>
      )}

      {/* Hero Punch-In & Profile Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Shift & Clock-In Card */}
        <div
          className={`lg:col-span-8 rounded-[20px] border bg-card p-3 flex flex-col justify-between gap-4 border-l-4 ${
            timerColorKey === "green"
              ? "border-border border-l-emerald-600"
              : timerColorKey === "yellow"
                ? "border-border border-l-amber-500"
                : timerColorKey === "red"
                  ? "border-border border-l-rose-600"
                  : "border-border border-l-primary"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {format(new Date(), "EEEE, dd MMMM yyyy")}
                </span>
                {shiftToday?.name && (
                  <HzStatusPill
                    label={`${shiftToday.name}${shiftToday.startTime ? ` (${shiftToday.startTime}–${shiftToday.endTime})` : ""}`}
                    tone="neutral"
                    showDot={false}
                  />
                )}
              </div>
              <div className="flex items-baseline gap-3 flex-wrap pt-1">
                <LivePunchClock
                  checkIn={attendanceToday?.checkIn}
                  checkOut={attendanceToday?.checkOut}
                  timerColorKey={timerColorKey}
                />
                <HzStatusPill label={timerLabel} tone={timerTone} />
              </div>
              <p className="text-xs text-muted-foreground">
                {attendanceToday?.checkIn
                  ? `Punched in at ${safeFormatDate(attendanceToday.checkIn, "hh:mm a")}${
                      attendanceToday?.checkOut ? ` · Punched out at ${safeFormatDate(attendanceToday.checkOut, "hh:mm a")}` : " · Live shift in progress"
                    }`
                  : "Clock in to start logging today's attendance and shift hours."}
              </p>
              {(attendanceToday?.checkInLocation?.googleMapsUrl || attendanceToday?.checkOutLocation?.googleMapsUrl) ? (
                <div className="flex items-center gap-3 flex-wrap pt-1 text-xs">
                  {attendanceToday?.checkInLocation?.googleMapsUrl && (
                    <a
                      href={attendanceToday.checkInLocation.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-medium inline-flex items-center gap-1 hover:underline"
                    >
                      <MapPin className="size-3.5" />
                      Check-In Location ({Number(attendanceToday.checkInLocation.latitude).toFixed(4)}, {Number(attendanceToday.checkInLocation.longitude).toFixed(4)})
                    </a>
                  )}
                  {attendanceToday?.checkOutLocation?.googleMapsUrl && (
                    <a
                      href={attendanceToday.checkOutLocation.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1 hover:underline"
                    >
                      <MapPin className="size-3.5" />
                      Check-Out Location ({Number(attendanceToday.checkOutLocation.latitude).toFixed(4)}, {Number(attendanceToday.checkOutLocation.longitude).toFixed(4)})
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground flex items-center gap-1 pt-0.5">
                  <MapPin className="size-3 text-muted-foreground/80" />
                  GPS location link captured on punch
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {!isClockedIn && !isClockedOut && (
                <Button
                  type="button"
                  size="sm"
                  disabled={checkInMutation.isPending}
                  onClick={() => checkInMutation.mutate()}
                  className="h-10 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs"
                >
                  {checkInMutation.isPending ? (
                    <Loader2 className="size-4 mr-1.5 animate-spin" />
                  ) : (
                    <LogIn className="size-4 mr-1.5" />
                  )}
                  Punch In
                </Button>
              )}
              {isClockedIn && (
                <Button
                  type="button"
                  size="sm"
                  disabled={checkOutMutation.isPending}
                  onClick={() => checkOutMutation.mutate()}
                  className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs"
                >
                  {checkOutMutation.isPending ? (
                    <Loader2 className="size-4 mr-1.5 animate-spin" />
                  ) : (
                    <LogOut className="size-4 mr-1.5" />
                  )}
                  Punch Out
                </Button>
              )}
              {isClockedOut && <HzStatusPill label="Shift Completed" tone="success" />}
              <Button asChild variant="outline" size="sm" className="h-10 rounded-xl text-xs">
                <Link to="/me/attendance">
                  <MapPin className="size-3.5 mr-1.5 text-primary" /> Attendance Hub
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border/60">
            <HzProgressBar label="Today" valueLabel={`${todayHours.toFixed(1)}h / 9h`} percentage={todayPct} color={HZ_COLORS.brand} />
            <HzProgressBar label="This Week" valueLabel={`${weekHours.toFixed(1)}h / 40h`} percentage={weekPct} color={HZ_COLORS.cyan} />
            <HzProgressBar label="This Month" valueLabel={`${monthHours.toFixed(1)}h / 160h`} percentage={monthPct} color={HZ_COLORS.emeraldBright} />
            <HzProgressBar label="Overtime" valueLabel={`${overtimeHours.toFixed(1)}h`} percentage={overtimePct} color={HZ_COLORS.amber} />
          </div>
        </div>

        {/* Employee Identity Card */}
        <div className="lg:col-span-4 rounded-[20px] border border-border bg-card p-3 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-11 rounded-lg bg-primary text-primary-foreground font-bold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                {employee?.avatarUrl ? (
                  <img src={employee.avatarUrl} alt={fullName} className="size-full object-cover" />
                ) : (
                  getInitials(fullName)
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-foreground truncate">{isLoading ? "Loading..." : fullName}</h3>
                <p className="text-xs text-muted-foreground truncate">{designation}</p>
                <p className="text-[11px] text-primary font-medium truncate">{department}</p>
              </div>
            </div>
            <Button aria-label="Edit Profile" asChild variant="ghost" size="icon" className="size-8" title="Edit Profile">
              <Link to="/me/profile">
                <Edit3 className="size-3.5" />
              </Link>
            </Button>
          </div>

          <div className="mt-4 space-y-2 border-t border-border/60 pt-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Employee ID</span>
              <span className="font-semibold text-foreground">{employee?.employeeCode || "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Manager</span>
              <span className="font-medium text-foreground truncate">{employee?.managerName || "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium text-foreground truncate">{employee?.email || profile?.email || "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Joined</span>
              <span className="font-medium text-foreground">{safeFormatDate(employee?.joinedAt)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live MasterHRMS Animated Workspace Pulse Widgets */}
      <MeMasterHrmsWidgetsDeck
        remainingLeaves={remainingLeaves}
        totalTakenLeaves={totalTakenLeaves}
        pendingLeaves={pendingLeaves}
      />

      {/* KPI Strip */}
      <HzKpiStrip>
        <HzKpiCard
          label="Remaining Leave"
          value={`${remainingLeaves}d`}
          delta={`${totalTakenLeaves}d Used`}
          deltaTone="brand"
          subtitle="Available paid balance"
          tone="brand"
          icon={<Calendar className="size-5" />}
          href="/me/leave"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Month Logged Hours"
          value={`${monthHours.toFixed(1)}h`}
          delta={`${monthPct}% Target`}
          deltaTone="success"
          subtitle={`${overtimeHours.toFixed(1)}h overtime logged`}
          tone="success"
          icon={<Clock className="size-5" />}
          href="/me/attendance/timesheet"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Active Projects & Tasks"
          value={`${projects.length} / ${tasks.length}`}
          delta="Assigned"
          deltaTone="info"
          subtitle="Active deliverables"
          tone="info"
          icon={<Briefcase className="size-5" />}
          href="/me/todo"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Upcoming Meetings"
          value={meetings.length}
          delta={nextHoliday?.name ? nextHoliday.name : "Schedule"}
          deltaTone="warning"
          subtitle={nextHoliday?.date ? `Next holiday ${safeFormatDate(nextHoliday.date, "dd MMM")}` : "Calendar synced"}
          tone="warning"
          icon={<Bell className="size-5" />}
          href="/me/meetings"
          isLoading={isLoading}
        />
      </HzKpiStrip>

      {/* HumaniZen ESS Segmented Tabs */}
      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as MeDashTab)}
        tabs={[
          { id: "overview", label: "Overview & Attendance" },
          { id: "work", label: "Projects, Tasks & Skills", count: projects.length + tasks.length },
          { id: "team", label: "Team, Meetings & News", count: teamMembers.length },
        ]}
      />

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <HzSectionCard
              className="lg:col-span-7"
              title="Logged Hours Velocity"
              description={`Total ${Number(performanceTrend?.totalHours || 0).toFixed(0)}h logged across recent periods`}
              badge={
                <HzStatusPill
                  label={`${Number(performanceTrend?.deltaPct || 0) >= 0 ? "+" : ""}${performanceTrend?.deltaPct || 0}%`}
                  tone={Number(performanceTrend?.deltaPct || 0) >= 0 ? "success" : "warning"}
                  showDot={false}
                />
              }
            >
              {isMounted && (
                <Suspense fallback={<div className="h-[250px] animate-pulse rounded-lg bg-muted/40" />}>
                  <Chart options={performanceChartOptions} series={performanceChartSeries} type="area" height={250} width="100%" />
                </Suspense>
              )}
            </HzSectionCard>

            <HzSectionCard
              className="lg:col-span-5"
              title="Attendance & Leave Mix"
              description={`Year ${new Date().getFullYear()} punctuality summary`}
              actions={
                <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                  <Link to="/me/attendance/records">Details</Link>
                </Button>
              }
            >
              {isMounted && (
                <Suspense fallback={<div className="h-[220px] animate-pulse rounded-lg bg-muted/40" />}>
                  <Chart options={leavesChartOptions} series={leavesChartSeries} type="donut" height={220} width="100%" />
                </Suspense>
              )}
            </HzSectionCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <HzSectionCard
              className="lg:col-span-4"
              title="Recent Notifications"
              badge={<HzStatusPill label={`${notifications.length}`} tone="brand" showDot={false} />}
              actions={
                <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                  <Link to="/me/notifications">View all</Link>
                </Button>
              }
            >
              {notifications.length === 0 ? (
                <HzEmptyState icon={<Bell className="size-5" />} title="All caught up" description="No recent notifications." />
              ) : (
                <div className="divide-y divide-border/60">
                  {notifications.slice(0, 5).map((n: any) => (
                    <div key={n.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                      <p className="text-xs font-semibold text-foreground truncate">{n.title}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{n.body}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {n.createdAt ? formatDistanceToNow(new Date(n.createdAt), { addSuffix: true }) : "Just now"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </HzSectionCard>

            <HzSectionCard
              className="lg:col-span-4"
              title="Upcoming Meetings"
              actions={
                <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                  <Link to="/me/meetings">Schedule</Link>
                </Button>
              }
            >
              {meetings.length === 0 ? (
                <HzEmptyState icon={<Calendar className="size-5" />} title="Clear calendar" description="No upcoming meetings scheduled." />
              ) : (
                <div className="divide-y divide-border/60">
                  {meetings.slice(0, 4).map((m: any) => (
                    <div key={m.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">{m.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {safeFormatDate(m.startTime, "dd MMM")} · {m.timeLabel || safeFormatDate(m.startTime, "hh:mm a")}
                        </p>
                      </div>
                      {m.meetingUrl && (
                        <a
                          href={m.meetingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-primary/90 shrink-0"
                        >
                          Join <ExternalLink className="size-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </HzSectionCard>

            <div className="lg:col-span-4">
              <OrganizationAnnouncementsWidget compact className="h-full mb-0" />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROJECTS, TASKS & SKILLS */}
      {activeTab === "work" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <HzSectionCard
            className="lg:col-span-5"
            title="My Projects"
            badge={<HzStatusPill label={`${projects.length}`} tone="brand" showDot={false} />}
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                <Link to="/me/projects">All Projects</Link>
              </Button>
            }
          >
            {projects.length === 0 ? (
              <HzEmptyState icon={<FolderKanban className="size-5" />} title="No assigned projects" description="Assigned projects and milestones will show here." />
            ) : (
              <div className="divide-y divide-border/60">
                {projects.slice(0, 5).map((p: any) => (
                  <div key={p.id} className="py-2.5 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground truncate">{p.name || p.title}</p>
                      <HzStatusPill label={String(p.status || "active")} tone="brand" />
                    </div>
                    <HzProgressBar
                      label="Progress"
                      valueLabel={`${Number(p.progress || 0)}%`}
                      percentage={Number(p.progress || 0)}
                      color={HZ_COLORS.brand}
                    />
                  </div>
                ))}
              </div>
            )}
          </HzSectionCard>

          <HzSectionCard
            className="lg:col-span-4"
            title="My Tasks"
            badge={<HzStatusPill label={`${tasks.length}`} tone="info" showDot={false} />}
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                <Link to="/me/todo">Open Todo</Link>
              </Button>
            }
          >
            {tasks.length === 0 ? (
              <HzEmptyState icon={<ListTodo className="size-5" />} title="No open tasks" description="Your assigned tasks and check-ins will appear here." />
            ) : (
              <div className="divide-y divide-border/60">
                {tasks.slice(0, 6).map((t: any) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{t.title || t.name}</p>
                      <p className="text-[11px] text-muted-foreground">{t.dueDate ? `Due ${safeFormatDate(t.dueDate, "dd MMM")}` : "Active task"}</p>
                    </div>
                    <HzStatusPill label={String(t.priority || t.status || "open")} tone="neutral" showDot={false} />
                  </div>
                ))}
              </div>
            )}
          </HzSectionCard>

          <HzSectionCard
            className="lg:col-span-3"
            title="My Skills"
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                <Link to="/me/career-skills">Career</Link>
              </Button>
            }
          >
            {skills.length === 0 ? (
              <HzEmptyState icon={<Award className="size-5" />} title="No skills tracked" description="Add skills in your Career & Skills hub." />
            ) : (
              <div className="space-y-3">
                {skills.slice(0, 6).map((sk: any, idx: number) => (
                  <HzProgressBar
                    key={sk.id || idx}
                    label={sk.name || sk.skill}
                    valueLabel={`${Number(sk.proficiency || sk.level || 0)}%`}
                    percentage={Number(sk.proficiency || sk.level || 0)}
                    color={HZ_COLORS.cyan}
                  />
                ))}
              </div>
            )}
          </HzSectionCard>
        </div>
      )}

      {/* TAB 3: TEAM & CELEBRATIONS */}
      {activeTab === "team" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <HzSectionCard
            className="lg:col-span-8"
            title="My Team Directory"
            description={`Colleagues in ${department}`}
            badge={<HzStatusPill label={`${teamMembers.length} Members`} tone="brand" showDot={false} />}
          >
            {teamMembers.length === 0 ? (
              <HzEmptyState icon={<Users className="size-5" />} title="No team members listed" description="Colleagues in your department will appear here." />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {teamMembers.slice(0, 8).map((tm: any) => (
                  <div key={tm.id} className="flex items-center gap-2.5 rounded-lg bg-muted/30 p-2.5">
                    <div className="size-9 rounded-lg bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary font-bold text-xs flex items-center justify-center shrink-0">
                      {getInitials(tm.name || tm.fullName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{tm.name || tm.fullName}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{tm.designation || tm.role || "Team Member"}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </HzSectionCard>

          <div className="lg:col-span-4 space-y-6">
            {teamBirthday && (
              <HzSectionCard title="Team Celebration" badge={<Cake className="size-4 text-primary" />}>
                <div className="py-2 text-center space-y-1">
                  <Sparkles className="size-5 text-primary mx-auto" />
                  <p className="text-sm font-bold text-foreground">{teamBirthday.name || teamBirthday.fullName}</p>
                  <p className="text-xs text-muted-foreground">{teamBirthday.designation || "Birthday celebration"}</p>
                </div>
              </HzSectionCard>
            )}
            <HzSectionCard title="Next Company Holiday">
              {nextHoliday ? (
                <div className="space-y-1">
                  <p className="text-sm font-bold text-foreground">{nextHoliday.name}</p>
                  <p className="text-xs text-muted-foreground">{safeFormatDate(nextHoliday.date, "EEEE, dd MMM yyyy")}</p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No upcoming public holidays scheduled.</p>
              )}
            </HzSectionCard>
          </div>
        </div>
      )}

      {/* Apply Leave Modal */}
      <Dialog open={applyLeaveOpen} onOpenChange={setApplyLeaveOpen}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Apply for Leave</DialogTitle>
            <DialogDescription>Submit a time-off request directly to your reporting manager.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyLeaveMutation.mutate();
            }}
            className="space-y-3 py-1"
          >
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Leave Type</Label>
              <select
                value={leaveTypeId}
                onChange={(e) => setLeaveTypeId(e.target.value)}
                required
                className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs"
              >
                <option value="">Select Leave Type</option>
                {(leaveSummary.leaveTypes || []).map((lt: any) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name} ({lt.daysPerYear ?? 0} days/yr)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">From Date</Label>
                <DatePickerInput value={leaveFrom} onChange={(e) => setLeaveFrom(e.target.value)} required className="h-9 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">To Date</Label>
                <DatePickerInput value={leaveTo} onChange={(e) => setLeaveTo(e.target.value)} required className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Reason</Label>
              <Textarea
                rows={3}
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Enter reason for leave..."
                className="text-xs"
              />
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setApplyLeaveOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={applyLeaveMutation.isPending}
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                {applyLeaveMutation.isPending ? "Submitting..." : "Submit Application"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </HzPageShell>
  );
}
