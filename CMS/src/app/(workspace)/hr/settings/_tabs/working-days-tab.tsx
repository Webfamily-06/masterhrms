"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { useWorkspaceSettings } from "@/context/workspace-settings-context";
import { resolveEffectiveTimeZone } from "@/lib/calendar-helpers";
import { GLOBAL_TIMEZONES, resolveIanaTimezone } from "@/src/lib/constants/system-locale";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { AlertCircle, CalendarDays, Clock, Globe, Loader2, RotateCcw, Save } from "lucide-react";

const WEEK_DAYS = [
  { key: "mon", fullKey: "monday", label: "Mon" },
  { key: "tue", fullKey: "tuesday", label: "Tue" },
  { key: "wed", fullKey: "wednesday", label: "Wed" },
  { key: "thu", fullKey: "thursday", label: "Thu" },
  { key: "fri", fullKey: "friday", label: "Fri" },
  { key: "sat", fullKey: "saturday", label: "Sat" },
  { key: "sun", fullKey: "sunday", label: "Sun" },
] as const;

type DayStatus = "full" | "half" | "off";

const DEFAULT_WEEK_SCHEDULE: Record<string, DayStatus> = {
  mon: "full",
  tue: "full",
  wed: "full",
  thu: "full",
  fri: "full",
  sat: "off",
  sun: "off",
};

function deriveWeekScheduleFromRecord(wd: Record<string, any>): Record<string, DayStatus> {
  const next: Record<string, DayStatus> = { ...DEFAULT_WEEK_SCHEDULE };
  const hasBooleans = WEEK_DAYS.some((d) => typeof wd[d.fullKey] === "boolean");
  const ws = wd.weekSchedule && typeof wd.weekSchedule === "object" ? wd.weekSchedule : null;

  for (const d of WEEK_DAYS) {
    if (ws && (ws[d.key] === "full" || ws[d.key] === "half" || ws[d.key] === "off")) {
      if (hasBooleans && typeof wd[d.fullKey] === "boolean") {
        // Reconcile if HR Policies toggled a day boolean on/off
        if (wd[d.fullKey] === false) {
          next[d.key] = "off";
        } else if (ws[d.key] === "off") {
          next[d.key] = "full";
        } else {
          next[d.key] = ws[d.key];
        }
      } else {
        next[d.key] = ws[d.key];
      }
    } else if (hasBooleans && typeof wd[d.fullKey] === "boolean") {
      next[d.key] = wd[d.fullKey] ? "full" : "off";
    }
  }
  return next;
}

function toWorkingDayBooleans(schedule: Record<string, DayStatus>): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  for (const d of WEEK_DAYS) {
    result[d.fullKey] = schedule[d.key] !== "off";
  }
  return result;
}

function computeGraceEndHm(startHm: string, graceMins: number): string {
  const parts = String(startHm || "09:30").split(":").map(Number);
  const h = Number.isFinite(parts[0]) ? parts[0] : 9;
  const m = Number.isFinite(parts[1]) ? parts[1] : 30;
  const total = (h * 60 + m + graceMins) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export default function HrSettingsWorkingDaysTab() {
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const { tenant: wsTenant, system: wsSystem } = useWorkspaceSettings();

  const tenantId = profile?.tenant_id || profile?.tenant?.id || "default";
  const defaultTz = resolveEffectiveTimeZone(
    wsTenant?.timezone || profile?.tenant?.timezone || wsSystem?.defaultTimezone,
    "Asia/Kolkata"
  );

  const {
    data: shifts = [],
    isError: shiftsError,
    error: shiftsErrorObj,
    refetch: refetchShifts,
  } = useQuery<any[]>({
    queryKey: ["hr-settings-shifts"],
    queryFn: async () => {
      const res: any = await api.get("/shifts");
      return Array.isArray(res) ? res : res?.data || [];
    },
  });

  const {
    data: savedWorkingDays,
    isError: workingDaysError,
    error: workingDaysErrorObj,
    refetch: refetchWorkingDays,
  } = useQuery<any>({
    queryKey: ["hr-settings-working-days", tenantId],
    queryFn: async () => {
      const res: any = await api.get("/workspace/system-settings");
      const wd = res?.data?.settings?.working_days;
      return wd && typeof wd === "object" ? wd : null;
    },
  });

  const activeShift = shifts[0] || null;
  const [shiftStartTime, setShiftStartTime] = useState("09:30");
  const [shiftEndTime, setShiftEndTime] = useState("18:30");
  const [shiftBreakMinutes, setShiftBreakMinutes] = useState(60);
  const [graceMinutes, setGraceMinutes] = useState(15);
  const [timezone, setTimezone] = useState(defaultTz);
  const [weekSchedule, setWeekSchedule] = useState<Record<string, DayStatus>>(DEFAULT_WEEK_SCHEDULE);

  useEffect(() => {
    if (activeShift) {
      if (activeShift.startTime) setShiftStartTime(String(activeShift.startTime).slice(0, 5));
      if (activeShift.endTime) setShiftEndTime(String(activeShift.endTime).slice(0, 5));
      if (Number.isFinite(Number(activeShift.breakMinutes))) {
        setShiftBreakMinutes(Number(activeShift.breakMinutes));
      }
    }
  }, [activeShift]);

  useEffect(() => {
    if (savedWorkingDays) {
      setWeekSchedule(deriveWeekScheduleFromRecord(savedWorkingDays));
      if (Number.isFinite(Number(savedWorkingDays.graceMinutes))) {
        setGraceMinutes(Number(savedWorkingDays.graceMinutes));
      }
      if (savedWorkingDays.timezone) {
        setTimezone(String(savedWorkingDays.timezone));
      }
    }
  }, [savedWorkingDays]);

  const cycleDayStatus = (key: string) => {
    setWeekSchedule((prev) => {
      const cur = prev[key] || "off";
      const next: DayStatus = cur === "full" ? "half" : cur === "half" ? "off" : "full";
      return { ...prev, [key]: next };
    });
  };

  const saveWorkingDaysMut = useMutation({
    mutationFn: async () => {
      if (activeShift?.id) {
        await api.put(`/shifts/${activeShift.id}`, {
          startTime: shiftStartTime,
          endTime: shiftEndTime,
          breakMinutes: shiftBreakMinutes,
        });
      } else {
        await api.post("/shifts", {
          name: "General Shift",
          code: "GEN",
          startTime: shiftStartTime,
          endTime: shiftEndTime,
          breakMinutes: shiftBreakMinutes,
        });
      }

      // P4-HR09-002: Persist converged dual schema (both weekSchedule AND monday..sunday booleans)
      await api.put("/workspace/system-settings/working_days", {
        ...(savedWorkingDays && typeof savedWorkingDays === "object" ? savedWorkingDays : {}),
        ...toWorkingDayBooleans(weekSchedule),
        weekSchedule,
        graceMinutes,
        shiftStartTime,
        shiftEndTime,
        shiftBreakMinutes,
        timezone: resolveIanaTimezone(timezone),
        updatedAt: new Date().toISOString(),
      });

      await api.put("/auth/tenant", {
        timezone: resolveIanaTimezone(timezone),
      });
    },
    onSuccess: () => {
      toast.success("Working days, office timings & timezone saved.");
      qc.invalidateQueries({ queryKey: ["hr-settings-shifts"] });
      qc.invalidateQueries({ queryKey: ["hr-settings-working-days", tenantId] });
      qc.invalidateQueries({ queryKey: ["tenant-system-settings"] });
      qc.invalidateQueries({ queryKey: ["workspace-settings"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save working days configuration"),
  });

  const workingDaysPerWeek = Object.values(weekSchedule).reduce(
    (acc, st) => acc + (st === "full" ? 1 : st === "half" ? 0.5 : 0),
    0
  );

  return (
    <div className="space-y-6">
      {(shiftsError || workingDaysError) && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>
              {(workingDaysErrorObj as any)?.message ||
                (shiftsErrorObj as any)?.message ||
                "Failed to load saved working days or shift configuration."}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 gap-1.5"
            onClick={() => {
              refetchShifts();
              refetchWorkingDays();
            }}
          >
            <RotateCcw className="size-4" /> Retry
          </Button>
        </div>
      )}
      <Card className="border-border/80 rounded-xl shadow-xs">
        <CardHeader className="pb-4 border-b border-border/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <CalendarDays className="size-4 text-primary" />
                Weekly Work Schedule
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Click any day to cycle between Full Day, Half Day, and Weekly Off. Used for attendance &amp; leave calculations.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs font-semibold">
              {workingDaysPerWeek} Working Days / Week
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-5 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
            {WEEK_DAYS.map((d) => {
              const status = weekSchedule[d.key] || "off";
              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => cycleDayStatus(d.key)}
                  className={`rounded-xl border p-3 text-center transition-colors cursor-pointer ${
                    status === "full"
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : status === "half"
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                        : "border-border bg-muted/40 text-muted-foreground"
                  }`}
                >
                  <div className="text-xs font-bold">{d.label}</div>
                  <div className="text-[11px] font-medium mt-1 capitalize">
                    {status === "full" ? "Full Day" : status === "half" ? "Half Day" : "Week Off"}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground font-medium">Quick Presets:</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() =>
                setWeekSchedule({ mon: "full", tue: "full", wed: "full", thu: "full", fri: "full", sat: "off", sun: "off" })
              }
            >
              Mon – Fri (5 Days)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() =>
                setWeekSchedule({ mon: "full", tue: "full", wed: "full", thu: "full", fri: "full", sat: "half", sun: "off" })
              }
            >
              Mon – Sat Half (5.5 Days)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() =>
                setWeekSchedule({ mon: "full", tue: "full", wed: "full", thu: "full", fri: "full", sat: "full", sun: "off" })
              }
            >
              Mon – Sat (6 Days)
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/80 rounded-xl shadow-xs">
        <CardHeader className="pb-4 border-b border-border/60">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Clock className="size-4 text-primary" />
            Default Office Timings &amp; Timezone
          </CardTitle>
          <CardDescription className="text-xs mt-1">
            Configure standard shift hours, break duration, late-mark grace threshold, and HR attendance timezone.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Office Start Time</Label>
              <TimeSelect12h value={shiftStartTime} onChange={setShiftStartTime} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Office End Time</Label>
              <TimeSelect12h value={shiftEndTime} onChange={setShiftEndTime} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Break Duration (mins)</Label>
              <Input
                type="number"
                min={0}
                max={180}
                value={shiftBreakMinutes}
                onChange={(e) => setShiftBreakMinutes(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Late Grace Period (mins)</Label>
              <Input
                type="number"
                min={0}
                max={120}
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(Math.max(0, Number(e.target.value) || 0))}
              />
              <p className="text-[11px] text-muted-foreground">
                Late after {computeGraceEndHm(shiftStartTime, graceMinutes)}
              </p>
            </div>
          </div>

          <div className="max-w-md space-y-1.5">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <Globe className="size-3.5 text-muted-foreground" />
              Workspace Attendance Timezone
            </Label>
            <Select value={timezone} onValueChange={setTimezone}>
              <SelectTrigger>
                <SelectValue placeholder="Select timezone" />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                {GLOBAL_TIMEZONES.map((tz) => (
                  <SelectItem key={`${tz.value}-${tz.iana}`} value={tz.iana}>
                    {tz.text} ({tz.iana})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="pt-2 flex justify-end">
            <Button
              type="button"
              onClick={() => saveWorkingDaysMut.mutate()}
              disabled={saveWorkingDaysMut.isPending}
              className="gap-2"
            >
              {saveWorkingDaysMut.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save Working Days &amp; Timings
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
