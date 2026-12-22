"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { toast } from "sonner";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { getDateKeyInTimeZone } from "@/lib/calendar-helpers";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import {
  PayRunStageBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PaydeskStatusDot,
  formatCurrency,
} from "@/components/payroll-ui";

interface OffCycleEvent {
  id: string;
  runType: string;
  status: string;
  totalNet: number;
  employeeCount: number;
  notes?: string | null;
}

interface MonthScheduleItem {
  month: number;
  year: number;
  label: string;
  cutoffDate: string;
  approvalDate: string;
  scheduledPayDate: string;
  adjustedPayDate: string;
  shiftedForHolidayOrWeekend: boolean;
  runStatus: string;
  runId?: string | null;
  totalNet: number;
  employeeCount: number;
  offCycleEvents: OffCycleEvent[];
}

const WEEKDAY_HEADERS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const YEAR_OPTIONS = [2025, 2026, 2027];

function parseDayFromIso(iso?: string | null): number {
  if (!iso) return 0;
  const parts = iso.split("-");
  return Number(parts[2] || 0);
}

function formatShortDay(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function normalizeStatus(rawStatus: string, year: number, month: number): {
  label: "Paid" | "In Review" | "Scheduled";
  variant: "success" | "warning" | "soft";
  dot: "ready" | "warning" | "hold";
} {
  const s = String(rawStatus || "scheduled").toLowerCase();
  if (["paid", "completed", "disbursed", "published", "closed"].includes(s)) {
    return { label: "Paid", variant: "success", dot: "ready" };
  }
  if (["in_review", "review", "pending_approval", "pending", "processing", "draft", "approved"].includes(s)) {
    return { label: "In Review", variant: "warning", dot: "warning" };
  }
  const now = new Date();
  const isCurrent = year === now.getUTCFullYear() && month === now.getUTCMonth() + 1;
  if (isCurrent) {
    return { label: "In Review", variant: "warning", dot: "warning" };
  }
  return { label: "Scheduled", variant: "soft", dot: "ready" };
}

function buildMiniCalendarCells(year: number, month: number): Array<number | null> {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDow; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(d);
  }
  return cells;
}

export default function PayrollCalendarPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currentYear = new Date().getUTCFullYear();
  const initialYear = YEAR_OPTIONS.includes(currentYear) ? currentYear : 2026;

  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [configOpen, setConfigOpen] = useState(false);

  const [formState, setFormState] = useState({
    name: "Monthly Salaried Payroll",
    frequency: "monthly",
    cutoffDay: "22",
    approvalDay: "25",
    payDay: "28",
    holidayShiftRule: "previous_business_day",
    countryCode: "IN",
  });

  const calendarQuery = useQuery<any>({
    queryKey: ["paydesk-calendar", selectedYear],
    queryFn: () => paydeskApi.getCalendars(selectedYear),
    refetchOnWindowFocus: false,
  });

  const activeCalendar = calendarQuery.data?.activeCalendar || null;
  const schedule: MonthScheduleItem[] = Array.isArray(calendarQuery.data?.schedule)
    ? calendarQuery.data.schedule
    : [];
  const holidays: Array<{ id: string; name: string; date: string; type?: string }> = Array.isArray(
    calendarQuery.data?.holidays,
  )
    ? calendarQuery.data.holidays
    : [];

  const currencyCode = String(
    activeCalendar?.currencyCode || workspaceCurrency?.defaultCurrency || "INR",
  ).toUpperCase();

  useEffect(() => {
    if (activeCalendar) {
      setFormState({
        name: String(activeCalendar.name || "Monthly Salaried Payroll"),
        frequency: String(activeCalendar.frequency || "monthly"),
        cutoffDay: String(activeCalendar.cutoffDay ?? 22),
        approvalDay: String(activeCalendar.approvalDay ?? 25),
        payDay: String(activeCalendar.payDay ?? 28),
        holidayShiftRule: String(activeCalendar.holidayShiftRule || "previous_business_day"),
        countryCode: String(activeCalendar.countryCode || "IN"),
      });
    }
  }, [activeCalendar]);

  const saveCalendarMut = useMutation({
    mutationFn: async () => {
      const cutoff = Math.max(1, Math.min(28, Number(formState.cutoffDay) || 22));
      const approval = Math.max(1, Math.min(30, Number(formState.approvalDay) || 25));
      const pay = Math.max(1, Math.min(31, Number(formState.payDay) || 28));
      const saved = await paydeskApi.saveCalendar({
        name: formState.name.trim() || "Monthly Salaried Payroll",
        frequency: formState.frequency,
        cutoffDay: cutoff,
        approvalDay: approval,
        payDay: pay,
        holidayShiftRule: formState.holidayShiftRule,
        countryCode: formState.countryCode,
        currencyCode,
        isDefault: true,
      });
      // M-P2-08: Unify PayrollSettings.cutoffDay with PayCalendar.cutoffDay cleanly
      await api.post("/api/hr/payroll/settings", { cutoffDay: cutoff }).catch(() => null);
      return saved;
    },
    onSuccess: () => {
      toast.success("Pay calendar schedule saved");
      setConfigOpen(false);
      queryClient.invalidateQueries({ queryKey: ["paydesk-calendar"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-home"] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-settings"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save pay schedule");
    },
  });

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of holidays) {
      const iso = getDateKeyInTimeZone(h.date, undefined, true);
      if (iso) map.set(iso, h.name);
    }
    return map;
  }, [holidays]);

  const stats = useMemo(() => {
    const offCycleTotal = schedule.reduce(
      (sum, m) => sum + (Array.isArray(m.offCycleEvents) ? m.offCycleEvents.length : 0),
      0,
    );
    const shiftedCount = schedule.filter((m) => m.shiftedForHolidayOrWeekend).length;
    const paidCount = schedule.filter(
      (m) => normalizeStatus(m.runStatus, m.year, m.month).label === "Paid",
    ).length;

    const todayIso = getDateKeyInTimeZone(new Date(), undefined, false);
    const nextRun =
      schedule.find((m) => m.adjustedPayDate >= todayIso) || schedule[schedule.length - 1] || null;

    return {
      totalRuns: schedule.length || 12,
      offCycleTotal,
      shiftedCount,
      paidCount,
      nextRun,
    };
  }, [schedule]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Pay Calendar"
        description="Annual payroll schedule with attendance cut-offs, approval deadlines, automated weekend/holiday shifts, and off-cycle bonus milestones."
        badge={
          <Badge variant="soft" className="gap-1.5 tabular-nums">
            <i className="ph ph-calendar-dots text-xs" />
            <span>
              {stats.totalRuns} runs ·{" "}
              {stats.offCycleTotal > 0
                ? `${stats.offCycleTotal} off-cycle & bonus milestone${stats.offCycleTotal === 1 ? "" : "s"}`
                : "off-cycle & bonus milestones"}
            </span>
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Select payroll year"
              className="inline-flex items-center rounded-lg border border-border/80 bg-card p-0.5 shadow-2xs"
            >
              {YEAR_OPTIONS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedYear(yr)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                    selectedYear === yr
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => setConfigOpen(true)}
            >
              <i className="ph ph-sliders-horizontal text-sm" />
              <span>Configure Schedule</span>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="prepare"
        periodLabel={`${selectedYear} Pay Schedule`}
        statusText={
          activeCalendar
            ? `Cut-off Day ${activeCalendar.cutoffDay} · Pay Day ${activeCalendar.payDay}`
            : "Monthly payroll calendar"
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <PaydeskKpiTile
          label="Scheduled Pay Runs"
          icon="ph-duotone ph-calendar-blank"
          value={stats.totalRuns}
          delta={{ value: `${stats.paidCount} paid`, tone: stats.paidCount > 0 ? "success" : "neutral" }}
          benchmark={`${activeCalendar?.name || "Monthly Salaried Payroll"}`}
          isLoading={calendarQuery.isLoading}
        />
        <PaydeskKpiTile
          label="Next Pay Day"
          icon="ph-duotone ph-calendar-check"
          value={stats.nextRun ? formatShortDay(stats.nextRun.adjustedPayDate) : "—"}
          delta={
            stats.nextRun?.shiftedForHolidayOrWeekend
              ? { value: "Shifted", tone: "warning" }
              : { value: "On schedule", tone: "info" }
          }
          benchmark={
            stats.nextRun
              ? `Cut-off ${formatShortDay(stats.nextRun.cutoffDate)}`
              : "No upcoming date"
          }
          isLoading={calendarQuery.isLoading}
        />
        <PaydeskKpiTile
          label="Weekend / Holiday Shifts"
          icon="ph-duotone ph-arrows-left-right"
          value={stats.shiftedCount}
          delta={{
            value:
              activeCalendar?.holidayShiftRule === "next_business_day"
                ? "Next biz day"
                : "Prev biz day",
            tone: "info",
          }}
          benchmark={`${holidays.length} active company holiday${holidays.length === 1 ? "" : "s"} in ${selectedYear}`}
          isLoading={calendarQuery.isLoading}
        />
        <PaydeskKpiTile
          label="Off-Cycle & Bonus Runs"
          icon="ph-duotone ph-sparkle"
          value={stats.offCycleTotal}
          benchmark="Supplemental bonus, F&F, or arrear cycles"
          href="/hr/payroll/runs"
          isLoading={calendarQuery.isLoading}
        />
      </div>

      {/* Legend + Policy Explainability */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="inline-block size-3 rounded-sm border border-amber-500/40 bg-amber-500/20" />
            <span>Cutoff Day (Day {activeCalendar?.cutoffDay ?? 22})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="inline-block size-3 rounded-sm border border-sky-500/40 bg-sky-500/20" />
            <span>Approval Day (Day {activeCalendar?.approvalDay ?? 25})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="inline-block size-3 rounded-sm bg-primary" />
            <span>Pay Day (Day {activeCalendar?.payDay ?? 28})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
            <span className="inline-block size-2 rounded-full bg-purple-500" />
            <span>Public Holiday</span>
          </span>
        </div>
        <Button asChild size="xs" variant="ghost">
          <Link href="/hr/payroll/autopilot">
            <i className="ph ph-robot text-xs" />
            <span>Sync with Autopilot</span>
          </Link>
        </Button>
      </div>

      {stats.shiftedCount > 0 && (
        <ExplainabilityStrip
          tone="info"
          title={`${stats.shiftedCount} pay date${stats.shiftedCount === 1 ? "" : "s"} automatically adjusted in ${selectedYear}`}
          description={`Whenever Day ${activeCalendar?.payDay ?? 28} lands on a Saturday, Sunday, or active holiday, Paydesk shifts bank disbursement to the ${
            activeCalendar?.holidayShiftRule === "next_business_day"
              ? "next business day"
              : "previous business day"
          } to keep salary credits on time.`}
          action={{
            label: "Change shift rule",
            onClick: () => setConfigOpen(true),
          }}
        />
      )}

      {/* 12-Month Responsive Grid */}
      {calendarQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="h-72 animate-pulse border border-border/80 bg-card/60" />
          ))}
        </div>
      ) : schedule.length === 0 ? (
        <EmptyState
          illustration="appointments"
          appearance="filled"
          accent="primary"
          backdrop="floor"
          title="No pay calendar schedule configured"
          description="Configure your monthly pay day, attendance cut-off, and approval schedule to generate the 12-month payroll calendar."
          actionLabel="Configure Schedule"
          onAction={() => setConfigOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {schedule.map((item) => {
            const cells = buildMiniCalendarCells(item.year, item.month);
            const cutoffDayNum = parseDayFromIso(item.cutoffDate);
            const approvalDayNum = parseDayFromIso(item.approvalDate);
            const scheduledPayDayNum = parseDayFromIso(item.scheduledPayDate);
            const adjustedPayDayNum = parseDayFromIso(item.adjustedPayDate);
            const statusMeta = normalizeStatus(item.runStatus, item.year, item.month);

            return (
              <Card
                key={`${item.year}-${item.month}`}
                className="flex flex-col overflow-hidden border border-border/80 bg-card shadow-xs transition-shadow hover:shadow-sm"
              >
                {/* Month Card Header */}
                <div className="flex items-start justify-between gap-2 border-b border-border/70 px-4 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-foreground">{item.label}</h3>
                      <Badge variant={statusMeta.variant} className="text-[10px]">
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      {item.totalNet > 0
                        ? `Net ${formatCurrency(item.totalNet, currencyCode)} · ${item.employeeCount} emp`
                        : `Pay day ${formatShortDay(item.adjustedPayDate)}`}
                    </p>
                  </div>

                  {item.runId ? (
                    <Button asChild size="xs" variant="ghost">
                      <Link href={`/hr/payroll/runs/${item.runId}`}>
                        <span>Open</span>
                        <i className="ph ph-arrow-up-right text-xs" />
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild size="xs" variant="ghost">
                      <Link href={`/hr/payroll/variable-inputs?month=${item.month}&year=${item.year}`}>
                        <span>Inputs</span>
                        <i className="ph ph-caret-right text-xs" />
                      </Link>
                    </Button>
                  )}
                </div>

                {/* Mini Calendar Grid */}
                <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div>
                    <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
                      {WEEKDAY_HEADERS.map((wd) => (
                        <div
                          key={wd}
                          className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80"
                        >
                          {wd}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center">
                      {cells.map((dayNum, idx) => {
                        if (dayNum === null) {
                          return <div key={`empty-${idx}`} className="h-7" />;
                        }
                        const iso = `${item.year}-${String(item.month).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
                        const dow = idx % 7;
                        const isWeekend = dow === 0 || dow === 6;
                        const holidayName = holidayMap.get(iso);
                        const isPay = dayNum === adjustedPayDayNum;
                        const isOriginalShiftedPay =
                          item.shiftedForHolidayOrWeekend &&
                          dayNum === scheduledPayDayNum &&
                          dayNum !== adjustedPayDayNum;
                        const isApproval = dayNum === approvalDayNum && !isPay;
                        const isCutoff = dayNum === cutoffDayNum && !isPay && !isApproval;

                        let cellStyle =
                          isWeekend
                            ? "text-muted-foreground/55 bg-muted/25"
                            : "text-foreground/85 hover:bg-muted/50";
                        let titleText = `${item.label.split(" ")[0]} ${dayNum}`;

                        if (isPay) {
                          cellStyle =
                            "bg-primary text-primary-foreground font-bold shadow-2xs ring-1 ring-primary";
                          titleText = `Pay Day · ${formatShortDay(item.adjustedPayDate)}`;
                        } else if (isApproval) {
                          cellStyle =
                            "border border-sky-500/45 bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300";
                          titleText = `Approval Day · ${formatShortDay(item.approvalDate)}`;
                        } else if (isCutoff) {
                          cellStyle =
                            "border border-amber-500/45 bg-amber-500/15 font-semibold text-amber-800 dark:text-amber-300";
                          titleText = `Cut-off Day · ${formatShortDay(item.cutoffDate)}`;
                        } else if (isOriginalShiftedPay) {
                          cellStyle =
                            "border border-dashed border-amber-500/50 text-muted-foreground line-through";
                          titleText = `Original Pay Day (shifted from ${formatShortDay(item.scheduledPayDate)})`;
                        }

                        if (holidayName) {
                          titleText += ` · Holiday: ${holidayName}`;
                        }

                        return (
                          <div
                            key={dayNum}
                            title={titleText}
                            className={`relative flex h-7 items-center justify-center rounded-md text-[11px] tabular-nums transition-colors ${cellStyle}`}
                          >
                            <span>{dayNum}</span>
                            {holidayName && (
                              <span
                                aria-hidden="true"
                                className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-purple-500"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Key Date Chips + Holiday Shift Notice */}
                  <div className="space-y-2 border-t border-border/60 pt-2.5">
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <div className="rounded-lg bg-amber-500/10 px-2 py-1 text-center">
                        <div className="text-[9.5px] font-semibold uppercase text-amber-700 dark:text-amber-400">
                          Cutoff
                        </div>
                        <div className="font-semibold text-foreground tabular-nums">
                          {item.label.split(" ")[0]} {cutoffDayNum}
                        </div>
                      </div>
                      <div className="rounded-lg bg-sky-500/10 px-2 py-1 text-center">
                        <div className="text-[9.5px] font-semibold uppercase text-sky-700 dark:text-sky-400">
                          Approve
                        </div>
                        <div className="font-semibold text-foreground tabular-nums">
                          {item.label.split(" ")[0]} {approvalDayNum}
                        </div>
                      </div>
                      <div className="rounded-lg bg-primary/10 px-2 py-1 text-center">
                        <div className="text-[9.5px] font-semibold uppercase text-primary">
                          Pay Day
                        </div>
                        <div className="font-semibold text-foreground tabular-nums">
                          {item.label.split(" ")[0]} {adjustedPayDayNum}
                        </div>
                      </div>
                    </div>

                    {item.shiftedForHolidayOrWeekend && (
                      <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                        <i className="ph ph-info mt-0.5 shrink-0 text-xs" />
                        <span>
                          Shifted from <strong>{formatShortDay(item.scheduledPayDate)}</strong>{" "}
                          (weekend/holiday) to <strong>{formatShortDay(item.adjustedPayDate)}</strong>.
                        </span>
                      </div>
                    )}

                    {item.offCycleEvents && item.offCycleEvents.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {item.offCycleEvents.map((ev) => (
                          <Badge key={ev.id} variant="purple" className="gap-1 text-[10px] capitalize">
                            <PaydeskStatusDot status="hold" ring={false} />
                            <span>
                              {ev.runType.replace(/_/g, " ")} · {formatCurrency(ev.totalNet, currencyCode)}
                            </span>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Configure Schedule Modal */}
      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Configure Pay Calendar Schedule</DialogTitle>
            <DialogDescription>
              Set recurring attendance cut-off, approval deadline, pay day, and weekend/holiday adjustment policy.
            </DialogDescription>
          </DialogHeader>

          <form
            id="pay-calendar-config-form"
            onSubmit={(e) => {
              e.preventDefault();
              saveCalendarMut.mutate();
            }}
            className="space-y-4 py-1"
          >
            <div className="space-y-1.5">
              <Label htmlFor="cal-name">Schedule Name</Label>
              <Input
                id="cal-name"
                value={formState.name}
                onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                placeholder="Monthly Salaried Payroll"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cal-freq">Frequency</Label>
                <select
                  id="cal-freq"
                  value={formState.frequency}
                  onChange={(e) => setFormState((s) => ({ ...s, frequency: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="monthly">Monthly</option>
                  <option value="semi_monthly">Semi-Monthly</option>
                  <option value="biweekly">Bi-Weekly</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cal-country">Statutory Country</Label>
                <select
                  id="cal-country"
                  value={formState.countryCode}
                  onChange={(e) => setFormState((s) => ({ ...s, countryCode: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="IN">India (IN)</option>
                  <option value="US">United States (US)</option>
                  <option value="GB">United Kingdom (GB)</option>
                  <option value="AE">United Arab Emirates (AE)</option>
                  <option value="ID">Indonesia (ID)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cal-cutoff">Cutoff Day</Label>
                <Input
                  id="cal-cutoff"
                  type="number"
                  min={1}
                  max={28}
                  value={formState.cutoffDay}
                  onChange={(e) => setFormState((s) => ({ ...s, cutoffDay: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cal-approval">Approval Day</Label>
                <Input
                  id="cal-approval"
                  type="number"
                  min={1}
                  max={30}
                  value={formState.approvalDay}
                  onChange={(e) => setFormState((s) => ({ ...s, approvalDay: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cal-payday">Pay Day</Label>
                <Input
                  id="cal-payday"
                  type="number"
                  min={1}
                  max={31}
                  value={formState.payDay}
                  onChange={(e) => setFormState((s) => ({ ...s, payDay: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cal-shift">Weekend / Holiday Shift Rule</Label>
              <select
                id="cal-shift"
                value={formState.holidayShiftRule}
                onChange={(e) => setFormState((s) => ({ ...s, holidayShiftRule: e.target.value }))}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="previous_business_day">Shift to Previous Business Day (Recommended)</option>
                <option value="next_business_day">Shift to Next Business Day</option>
              </select>
            </div>
          </form>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setConfigOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="pay-calendar-config-form"
              variant="primary"
              disabled={saveCalendarMut.isPending}
            >
              {saveCalendarMut.isPending ? "Saving..." : "Save Schedule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
