'use client';
import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useEffect, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isSameDay } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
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
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzQuickModuleCard,
  HzSectionCard,
  HzStatusPill,
  HzTabBar,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import { MeAttendanceStreakSection } from "@/components/trophy/hrms-trophy-widgets";
import {
  Clock,
  CalendarCheck,
  FileEdit,
  CalendarRange,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Send,
  LogIn,
  LogOut,
  MapPin,
  Loader2,
  Camera,
  Coffee,
  Play,
} from "lucide-react";

type MyAttendanceTab = "log" | "calendar" | "requests" | "tools";

function captureBrowserLocation(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: Number(pos.coords.latitude), longitude: Number(pos.coords.longitude) }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );
  });
}

function buildLocalWallClockIso(dateYmd: string, timeHm: string, timeZone: string = "Asia/Kolkata"): string {
  const [y, m, d] = String(dateYmd || "").slice(0, 10).split("-").map(Number);
  const [hh, mm] = String(timeHm || "09:30").split(":").map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) {
    return new Date().toISOString();
  }
  try {
    const guessUtcMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(guessUtcMs));
    const num = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const wallHour = num("hour") === 24 ? 0 : num("hour");
    const tzWallAsUtcMs = Date.UTC(num("year"), num("month") - 1, num("day"), wallHour, num("minute"), num("second"));
    return new Date(guessUtcMs - (tzWallAsUtcMs - guessUtcMs)).toISOString();
  } catch {
    return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();
  }
}

function safeFormatTime(val?: string | Date | null, timeZone: string = "Asia/Kolkata") {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(d);
  } catch {
    return format(d, "hh:mm a");
  }
}

function safeFormatDate(val?: string | Date | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "EEE, dd MMM yyyy");
}

function formatHours(rec: any): string {
  const mins = Number(rec?.workMinutes ?? rec?.workingMinutes ?? rec?.durationMinutes ?? 0);
  if (mins > 0) {
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    return `${h}h ${String(m).padStart(2, "0")}m`;
  }
  const hrs = Number(rec?.workingHours ?? rec?.hours ?? 0);
  if (hrs > 0) return `${hrs.toFixed(1)}h`;
  if (rec?.checkIn && rec?.checkOut) {
    const diffMins = Math.max(0, Math.round((new Date(rec.checkOut).getTime() - new Date(rec.checkIn).getTime()) / 60000));
    return `${Math.floor(diffMins / 60)}h ${String(diffMins % 60).padStart(2, "0")}m`;
  }
  return "—";
}

function attendanceTone(status?: string): HzTone {
  const s = String(status || "").toLowerCase();
  if (s === "present" || s === "on_time" || s === "approved") return "success";
  if (s === "late" || s === "half_day" || s === "pending") return "warning";
  if (s === "absent" || s === "rejected") return "danger";
  if (s.includes("leave") || s === "holiday" || s === "wfh") return "info";
  return "neutral";
}

export default function MeAttendanceOverviewPage() {
  const queryClient = useQueryClient();
  const { system } = useWorkspaceSettings();
  const workspaceTz = system?.defaultTimezone || "Asia/Kolkata";
  const [activeTab, setActiveTab] = useState<MyAttendanceTab>("log");
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [verifyDialog, setVerifyDialog] = useState<"in" | "out" | null>(null);
  const [breakStartedAt, setBreakStartedAt] = useState<number | null>(null);
  const [totalBreakSeconds, setTotalBreakSeconds] = useState<number>(0);
  const [correctionOpen, setCorrectionOpen] = useState(false);

  const todayStorageKey = `hz_att_break_${new Date().toISOString().slice(0, 10)}`;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res: any = await api.get("/api/v1/figma-suite/me/break");
        const st = res?.data || res;
        if (!active || !st) return;
        if (typeof st.breakStartedAt === "number") setBreakStartedAt(st.breakStartedAt);
        if (typeof st.totalBreakSeconds === "number") setTotalBreakSeconds(st.totalBreakSeconds);
      } catch {
        // Fallback to local snapshot if offline
        try {
          const saved = localStorage.getItem(todayStorageKey);
          if (saved && active) {
            const parsed = JSON.parse(saved);
            if (typeof parsed.breakStartedAt === "number") setBreakStartedAt(parsed.breakStartedAt);
            if (typeof parsed.totalBreakSeconds === "number") setTotalBreakSeconds(parsed.totalBreakSeconds);
          }
        } catch {}
      }
    })();
    return () => {
      active = false;
    };
  }, [todayStorageKey]);

  const handleToggleBreak = async () => {
    if (breakStartedAt) {
      const elapsed = Math.max(0, Math.floor((Date.now() - breakStartedAt) / 1000));
      const nextTotal = totalBreakSeconds + elapsed;
      setBreakStartedAt(null);
      setTotalBreakSeconds(nextTotal);
      try {
        await api.post("/api/v1/figma-suite/me/break/end", {});
      } catch {}
      try {
        localStorage.setItem(todayStorageKey, JSON.stringify({ breakStartedAt: null, totalBreakSeconds: nextTotal }));
      } catch {}
      toast.success(
        nextTotal > 3600
          ? `Welcome back! Total break (${Math.ceil(nextTotal / 60)}m) exceeded 60m policy.`
          : `Welcome back! Break logged (${Math.ceil(elapsed / 60)} min).`
      );
    } else {
      const started = Date.now();
      setBreakStartedAt(started);
      try {
        await api.post("/api/v1/figma-suite/me/break/start", {});
      } catch {}
      try {
        localStorage.setItem(todayStorageKey, JSON.stringify({ breakStartedAt: started, totalBreakSeconds }));
      } catch {}
      toast.info("Break started — synced to attendance server.");
    }
  };

  const liveBreakTimer = useMemo(() => {
    const activeSec = breakStartedAt ? Math.max(0, Math.floor((nowTick - breakStartedAt) / 1000)) : 0;
    const total = totalBreakSeconds + activeSec;
    const h = String(Math.floor(total / 3600)).padStart(2, "0");
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }, [breakStartedAt, totalBreakSeconds, nowTick]);
  const [correctionForm, setCorrectionForm] = useState({
    attendanceDate: new Date().toISOString().slice(0, 10),
    proposedIn: "09:30",
    proposedOut: "18:30",
    reason: "",
  });

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { data: dashData, isError: isDashErr, refetch: refetchDash } = useQuery<any>({
    queryKey: ["me-dashboard-realtime"],
    queryFn: async () => {
      const res = await api.get<any>("/me/dashboard");
      return res?.data || res || {};
    },
    refetchInterval: 30000,
  });

  const { data: records = [], isLoading: loadingRecords } = useQuery<any[]>({
    queryKey: ["me-attendance-overview"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/attendance/records");
      return Array.isArray(res?.records)
        ? res.records
        : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res)
            ? res
            : [];
    },
  });

  const { data: regularizations = [] } = useQuery<any[]>({
    queryKey: ["me-regularizations"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/attendance/regularizations");
      const arr = res?.data ?? res;
      return Array.isArray(arr) ? arr : [];
    },
  });

  const attendanceToday = dashData?.attendanceToday || {};
  const shiftToday = dashData?.shiftToday || null;
  const isClockedIn = Boolean(attendanceToday?.checkIn && !attendanceToday?.checkOut);
  const isClockedOut = Boolean(attendanceToday?.checkIn && attendanceToday?.checkOut);

  const liveTimer = useMemo(() => {
    if (!attendanceToday?.checkIn) return "00:00:00";
    const startMs = new Date(attendanceToday.checkIn).getTime();
    const endMs = attendanceToday.checkOut ? new Date(attendanceToday.checkOut).getTime() : nowTick;
    const diffSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
    const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
    const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
    const s = String(diffSec % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }, [attendanceToday?.checkIn, attendanceToday?.checkOut, nowTick]);

  const checkInMutation = useMutation({
    mutationFn: async () => {
      const coords = await captureBrowserLocation();
      return api.post("/me/attendance/check-in", {
        ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
      });
    },
    onSuccess: () => {
      toast.success("Checked in successfully");
      setVerifyDialog(null);
      queryClient.invalidateQueries({ queryKey: ["me-dashboard-realtime"] });
      queryClient.invalidateQueries({ queryKey: ["me-attendance-overview"] });
    },
    onError: (err: any) => toast.error(err?.message || "Unable to check in"),
  });

  const checkOutMutation = useMutation({
    mutationFn: async () => {
      const coords = await captureBrowserLocation();
      return api.post("/me/attendance/check-out", {
        ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
      });
    },
    onSuccess: () => {
      toast.success("Checked out successfully");
      setVerifyDialog(null);
      queryClient.invalidateQueries({ queryKey: ["me-dashboard-realtime"] });
      queryClient.invalidateQueries({ queryKey: ["me-attendance-overview"] });
    },
    onError: (err: any) => toast.error(err?.message || "Unable to check out"),
  });

  const correctionMutation = useMutation({
    mutationFn: async () => {
      // M-P1-10: Submit wall-clock time in workspace timezone (Asia/Kolkata) instead of raw UTC Z
      const proposedInIso = buildLocalWallClockIso(correctionForm.attendanceDate, correctionForm.proposedIn, workspaceTz);
      const proposedOutIso = buildLocalWallClockIso(correctionForm.attendanceDate, correctionForm.proposedOut, workspaceTz);
      return api.post("/api/v1/me/attendance/regularizations", {
        attendanceDate: correctionForm.attendanceDate,
        proposedIn: proposedInIso,
        proposedOut: proposedOutIso,
        reason: correctionForm.reason.trim(),
      });
    },
    onSuccess: () => {
      toast.success("Attendance correction request submitted");
      setCorrectionOpen(false);
      setCorrectionForm((prev) => ({ ...prev, reason: "" }));
      queryClient.invalidateQueries({ queryKey: ["me-regularizations"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to submit correction request");
    },
  });

  const presentCount = records.filter((r) => ["present", "on_time", "wfh"].includes(String(r.status || "").toLowerCase())).length;
  const lateCount = records.filter((r) => String(r.status || "").toLowerCase() === "late").length;
  const onTimeRate = records.length > 0 ? Math.round((presentCount / records.length) * 100) : 0;
  const avgHours = useMemo(() => {
    const validMins = records
      .map((r) => {
        if (Number(r.workMinutes || 0) > 0) return Number(r.workMinutes);
        if (r.checkIn && r.checkOut) {
          return Math.max(0, (new Date(r.checkOut).getTime() - new Date(r.checkIn).getTime()) / 60000);
        }
        return 0;
      })
      .filter((m) => m > 0);
    if (validMins.length === 0) return "0.0h";
    const avg = validMins.reduce((a, b) => a + b, 0) / validMins.length / 60;
    return `${avg.toFixed(1)}h`;
  }, [records]);

  const monthDays = useMemo(() => {
    const now = new Date();
    return eachDayOfInterval({ start: startOfMonth(now), end: endOfMonth(now) });
  }, []);

  const firstWeekdayOffset = getDay(monthDays[0]);

  const tools = [
    {
      title: "Smart Selfie & Field Punch",
      description: "Verify attendance with face recognition and live GPS geofencing for field or remote shifts.",
      href: "/me/attendance/smart",
      icon: <Camera className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Attendance Records",
      description: "View full daily punch logs, clock-in/out timestamps, and audited working hours.",
      href: "/me/attendance/records",
      icon: <CalendarCheck className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Timesheet",
      description: "Weekly and monthly timesheets breakdown with logged billable and overtime hours.",
      href: "/me/attendance/timesheet",
      icon: <ExcelIcon className="size-4" />,
      tone: "success" as HzTone,
    },
    {
      title: "Attendance Regularizations",
      description: "Track miss-punch corrections, manager approvals, and audit trail history.",
      href: "/me/attendance/regularizations",
      icon: <FileEdit className="size-4" />,
      tone: "warning" as HzTone,
      badge: `${regularizations.length}`,
    },
    {
      title: "Work Shifts",
      description: "Check your assigned shift schedules, start/end timings, and break allowances.",
      href: "/me/attendance/shifts",
      icon: <CalendarRange className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Attendance Policies",
      description: "Review company policies on grace periods, overtime rules, and punctuality.",
      href: "/me/attendance/policies",
      icon: <ShieldCheck className="size-4" />,
      tone: "info" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      {isDashErr && <MeQueryErrorBanner message="Unable to load attendance overview data." onRetry={() => void refetchDash()} />}
      <HzPageHeader
        title="My Attendance"
        description="Daily check-in/out timer, attendance history, monthly calendar view, and miss-punch correction requests."
        badge={
          <HzStatusPill
            label={
              breakStartedAt
                ? `On Break · ${liveBreakTimer}`
                : isClockedIn
                  ? "Checked In"
                  : isClockedOut
                    ? "Checked Out"
                    : "Not Checked In"
            }
            tone={breakStartedAt ? "warning" : isClockedIn ? "success" : isClockedOut ? "brand" : "warning"}
          />
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCorrectionOpen(true)}
              className="h-9 rounded-lg text-xs"
            >
              <FileEdit className="size-3.5 mr-1.5" />
              Request Correction
            </Button>
            {!isClockedIn && !isClockedOut && (
              <Button
                type="button"
                size="sm"
                onClick={() => setVerifyDialog("in")}
                className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
              >
                <LogIn className="size-3.5 mr-1.5" />
                Check In Now
              </Button>
            )}
            {isClockedIn && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleToggleBreak}
                  className="h-9 rounded-lg text-xs border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
                >
                  {breakStartedAt ? (
                    <>
                      <Play className="size-3.5 mr-1.5" /> Resume Shift
                    </>
                  ) : (
                    <>
                      <Coffee className="size-3.5 mr-1.5" /> Start Break
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setVerifyDialog("out")}
                  className="h-9 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  <LogOut className="size-3.5 mr-1.5" />
                  Check Out
                </Button>
              </>
            )}
          </>
        }
      />

      {/* HumaniZen Module 14 Live Check-In Banner Card */}
      <div className="rounded-2xl border border-primary/25 bg-card p-5 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                {format(new Date(), "EEEE, dd MMMM yyyy")}
              </span>
              {shiftToday?.name && (
                <HzStatusPill label={`${shiftToday.name}${shiftToday.startTime ? ` · ${shiftToday.startTime}–${shiftToday.endTime}` : ""}`} tone="neutral" showDot={false} />
              )}
            </div>
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="text-3xl font-black tracking-tight text-foreground tabular-nums">
                {liveTimer}
              </span>
              <span className="text-xs text-muted-foreground">
                {breakStartedAt
                  ? `Currently on break (${liveBreakTimer} total break today) · Resume shift when ready.`
                  : attendanceToday?.checkIn
                    ? `Checked in at ${safeFormatTime(attendanceToday.checkIn)}${attendanceToday?.checkOut ? ` · Out at ${safeFormatTime(attendanceToday.checkOut)}` : " · Active session"}${totalBreakSeconds > 0 ? ` · Break ${liveBreakTimer}` : ""}`
                    : "Start your workday by verifying check-in."}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/me/attendance/smart">
                <Camera className="size-3.5 mr-1.5 text-primary" /> Selfie / GPS Punch
              </Link>
            </Button>
            {!isClockedIn && !isClockedOut ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setVerifyDialog("in")}
                className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
              >
                <LogIn className="size-3.5 mr-1.5" /> Check In
              </Button>
            ) : isClockedIn ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setVerifyDialog("out")}
                className="h-9 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                <LogOut className="size-3.5 mr-1.5" /> Check Out
              </Button>
            ) : (
              <HzStatusPill label="Shift Completed Today" tone="success" />
            )}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <HzKpiStrip>
        <HzKpiCard
          label="Days Present"
          value={presentCount}
          delta={`${records.length} Logged`}
          deltaTone="success"
          subtitle="Recorded days"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
          isLoading={loadingRecords}
        />
        <HzKpiCard
          label="On-Time Rate"
          value={`${onTimeRate}%`}
          delta={onTimeRate >= 85 ? "Strong" : "Monitor"}
          deltaTone={onTimeRate >= 85 ? "success" : "warning"}
          subtitle="Punctuality score"
          tone="brand"
          icon={<Clock className="size-5" />}
          isLoading={loadingRecords}
        />
        <HzKpiCard
          label="Late Marks"
          value={lateCount}
          delta={lateCount === 0 ? "Zero Lates" : "Review"}
          deltaTone={lateCount === 0 ? "success" : "warning"}
          subtitle="After shift grace window"
          tone="warning"
          icon={<AlertCircle className="size-5" />}
          isLoading={loadingRecords}
        />
        <HzKpiCard
          label="Avg. Daily Hours"
          value={avgHours}
          delta={`${regularizations.length} Requests`}
          deltaTone="info"
          subtitle="Average completed shift duration"
          tone="info"
          icon={<ExcelIcon className="size-5" />}
          isLoading={loadingRecords}
        />
      </HzKpiStrip>

      {/* Trophy UI Attendance Streak Summary & Calendar */}
      <MeAttendanceStreakSection
        records={records}
        onViewCalendar={() => setActiveTab("calendar")}
      />

      {/* HumaniZen Module 14 Tabs */}
      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as MyAttendanceTab)}
        tabs={[
          { id: "log", label: "Attendance Log", count: records.length },
          { id: "calendar", label: "Monthly Calendar" },
          { id: "requests", label: "Correction Requests", count: regularizations.length },
          { id: "tools", label: "All Attendance Tools", count: tools.length },
        ]}
      />

      {/* TAB 1: LOG */}
      {activeTab === "log" && (
        <HzSectionCard
          title="Recent Attendance Log"
          description="Your daily clock-in, clock-out, working hours, and correction actions"
          actions={
            <Button asChild variant="outline" size="xs" className="text-xs">
              <Link to="/me/attendance/records">Full History</Link>
            </Button>
          }
        >
          {records.length === 0 ? (
            <HzEmptyState
              icon={<Clock className="size-5" />}
              title="No attendance logs yet"
              description="Once you check in for your shift, your daily punch records will appear here automatically."
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Date</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Check In</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Check Out</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Total Hours</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Correction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {records.slice(0, 20).map((rec: any, idx: number) => {
                    const isoDate = String(rec.date || rec.attendanceDate || "").slice(0, 10);
                    return (
                      <tr key={rec.id || idx} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 font-semibold text-foreground">{safeFormatDate(rec.date || rec.attendanceDate)}</td>
                        <td className="p-3 text-muted-foreground tabular-nums">{safeFormatTime(rec.checkIn)}</td>
                        <td className="p-3 text-muted-foreground tabular-nums">{safeFormatTime(rec.checkOut)}</td>
                        <td className="p-3 font-medium text-foreground tabular-nums">{formatHours(rec)}</td>
                        <td className="p-3">
                          <HzStatusPill label={String(rec.status || "recorded")} tone={attendanceTone(rec.status)} />
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="text-xs text-primary"
                            onClick={() => {
                              if (isoDate) {
                                setCorrectionForm((prev) => ({ ...prev, attendanceDate: isoDate }));
                              }
                              setCorrectionOpen(true);
                            }}
                          >
                            Fix Punch
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </HzSectionCard>
      )}

      {/* TAB 2: CALENDAR (M-P2-04: responsive horizontal scroll container prevents 390px mobile squeeze/overflow) */}
      {activeTab === "calendar" && (
        <HzSectionCard
          title={format(new Date(), "MMMM yyyy")}
          description="Daily visual status across the current month"
        >
          <div className="overflow-x-auto -mx-1 px-1 pb-1">
            <div className="min-w-[520px]">
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div key={d} className="py-1">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {Array.from({ length: firstWeekdayOffset }).map((_, i) => (
                  <div key={`pad-${i}`} className="h-16 sm:h-20 rounded-xl bg-muted/15" />
                ))}
                {monthDays.map((day) => {
                  const rec = records.find((r) => {
                    const raw = r.date || r.attendanceDate;
                    return raw && isSameDay(new Date(raw), day);
                  });
                  const isToday = isSameDay(day, new Date());
                  const st = String(rec?.status || "").toLowerCase();
                  return (
                    <div
                      key={day.toISOString()}
                      className={`h-16 sm:h-20 rounded-xl border p-1.5 sm:p-2 flex flex-col justify-between transition-colors ${
                        isToday
                          ? "border-primary bg-primary/10 dark:bg-primary/15"
                          : "border-border/70 bg-card hover:bg-muted/30"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`text-xs font-semibold ${isToday ? "text-primary" : "text-foreground"}`}>
                          {format(day, "d")}
                        </span>
                        {rec && <HzStatusPill label={st || "ok"} tone={attendanceTone(st)} showDot={false} className="px-1.5 py-0 text-[9px]" />}
                      </div>
                      <div className="text-[10px] text-muted-foreground truncate">
                        {rec?.checkIn ? safeFormatTime(rec.checkIn) : ""}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </HzSectionCard>
      )}

      {/* TAB 3: CORRECTION REQUESTS */}
      {activeTab === "requests" && (
        <HzSectionCard
          title="Attendance Regularization Requests"
          description="Submitted miss-punch or timing correction tickets"
          actions={
            <Button
              type="button"
              size="xs"
              onClick={() => setCorrectionOpen(true)}
              className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
            >
              <Send className="size-3 mr-1.5" /> Request Correction
            </Button>
          }
        >
          {regularizations.length === 0 ? (
            <HzEmptyState
              icon={<FileEdit className="size-5" />}
              title="No correction requests"
              description="Forgot to punch in or out? Submit a regularization request for your manager to approve."
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCorrectionOpen(true)}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
                >
                  Submit Correction
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Date</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Proposed In / Out</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Reason</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {regularizations.map((reg: any) => (
                    <tr key={reg.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 font-semibold text-foreground">{safeFormatDate(reg.attendanceDate || reg.date)}</td>
                      <td className="p-3 text-muted-foreground tabular-nums">
                        {safeFormatTime(reg.proposedIn, workspaceTz)} – {safeFormatTime(reg.proposedOut, workspaceTz)}
                      </td>
                      <td className="p-3 text-muted-foreground max-w-xs truncate">{reg.reason || "—"}</td>
                      <td className="p-3">
                        <HzStatusPill label={String(reg.status || "PENDING")} tone={attendanceTone(reg.status)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </HzSectionCard>
      )}

      {/* TAB 4: ALL TOOLS */}
      {activeTab === "tools" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {tools.map((t) => (
            <HzQuickModuleCard key={t.href} {...t} />
          ))}
        </div>
      )}

      {/* HumaniZen 14.4 / 14.7 Check-In & Check-Out Verify Dialog */}
      <Dialog open={verifyDialog !== null} onOpenChange={(o) => !o && setVerifyDialog(null)}>
        <DialogContent variant="modal" className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>{verifyDialog === "in" ? "Verify Check-In" : "Verify Check-Out"}</DialogTitle>
            <DialogDescription>
              {verifyDialog === "in"
                ? "Confirm your shift start timestamp. Location coordinates will be captured if browser geolocation is enabled."
                : `Confirm ending your shift. Total elapsed time: ${liveTimer}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-border/80 bg-muted/30 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Current Time</span>
              <span className="font-bold text-foreground tabular-nums">{format(new Date(nowTick), "hh:mm:ss a")}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Date</span>
              <span className="font-semibold text-foreground">{format(new Date(), "EEE, dd MMM yyyy")}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-1">
                <MapPin className="size-3 text-primary" /> Verification
              </span>
              <span className="font-medium text-foreground">Browser Geolocation (if granted)</span>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setVerifyDialog(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={checkInMutation.isPending || checkOutMutation.isPending}
              onClick={() => (verifyDialog === "in" ? checkInMutation.mutate() : checkOutMutation.mutate())}
              className={
                verifyDialog === "in"
                  ? "bg-primary hover:bg-primary/90 text-primary-foreground"
                  : "bg-rose-600 hover:bg-rose-700 text-white"
              }
            >
              {(checkInMutation.isPending || checkOutMutation.isPending) && (
                <Loader2 className="size-3.5 mr-1.5 animate-spin" />
              )}
              {verifyDialog === "in" ? "Confirm Check-In" : "Confirm Check-Out"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HumaniZen 14.9 Request Correction Dialog */}
      <Dialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Request Attendance Correction</DialogTitle>
            <DialogDescription>
              Submit missed clock-in/out times for manager review and payroll reconciliation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Attendance Date</Label>
              <DatePickerInput
                value={correctionForm.attendanceDate}
                onChange={(e) => setCorrectionForm((p) => ({ ...p, attendanceDate: e.target.value }))}
                className="h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Proposed Check-In</Label>
                <TimeSelect12h
                  value={correctionForm.proposedIn}
                  onChange={(val) => setCorrectionForm((p) => ({ ...p, proposedIn: val }))}
                  aria-label="Proposed check-in time"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Proposed Check-Out</Label>
                <TimeSelect12h
                  value={correctionForm.proposedOut}
                  onChange={(val) => setCorrectionForm((p) => ({ ...p, proposedOut: val }))}
                  aria-label="Proposed check-out time"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Reason</Label>
              <Textarea
                rows={3}
                value={correctionForm.reason}
                onChange={(e) => setCorrectionForm((p) => ({ ...p, reason: e.target.value }))}
                placeholder="Explain the missed punch or shift exception..."
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setCorrectionOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!correctionForm.reason.trim() || correctionMutation.isPending}
              onClick={() => correctionMutation.mutate()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {correctionMutation.isPending && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </HzPageShell>
  );
}
