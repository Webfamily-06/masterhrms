'use client';

import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapData } from "@/lib/api";
import { formatLeaveDays } from "@/lib/leave-helpers";
import { getDateKeyInTimeZone } from "@/lib/calendar-helpers";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Users,
  CalendarCheck,
  Loader2,
  AlertTriangle,
} from "lucide-react";

export default function MeLeaveTeamCalendarPage() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [scope, setScope] = useState<"direct_reports" | "team">("team");
  const [scopeInitialized, setScopeInitialized] = useState(false);

  const month = selectedDate.getUTCMonth() + 1;
  const year = selectedDate.getUTCFullYear();

  const {
    data: calendarPayload,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["me-leave-team-calendar", month, year, scope],
    queryFn: async () => {
      const res = await api.get("/api/v1/me/leave/team-calendar", {
        params: { month, year, includeMeta: "true", scope },
      });
      return unwrapData<any>(res);
    },
  });

  const isManager = Boolean(calendarPayload?.isManager);

  // Default reporting managers to Direct Reports view on first load if desired, while allowing instant toggle
  useEffect(() => {
    if (!scopeInitialized && calendarPayload && typeof calendarPayload.isManager === "boolean") {
      setScopeInitialized(true);
      if (calendarPayload.isManager) {
        setScope("direct_reports");
      }
    }
  }, [calendarPayload, scopeInitialized]);

  const teamLeaves: any[] = Array.isArray(calendarPayload?.leaves)
    ? calendarPayload.leaves
    : Array.isArray(calendarPayload)
    ? calendarPayload
    : [];
  const holidays: any[] = Array.isArray(calendarPayload?.holidays)
    ? calendarPayload.holidays
    : [];

  const prevMonth = () => setSelectedDate(new Date(Date.UTC(year, month - 2, 1)));
  const nextMonth = () => setSelectedDate(new Date(Date.UTC(year, month, 1)));

  const todayIso = getDateKeyInTimeZone(new Date(), undefined, false);
  const activeTodayCount = teamLeaves.filter((l: any) => {
    const s = String(l.startDate).slice(0, 10);
    const e = String(l.endDate).slice(0, 10);
    return s <= todayIso && e >= todayIso;
  }).length;

  const monthName = selectedDate.toLocaleString("default", {
    month: "long",
    timeZone: "UTC",
  });

  return (
    <div className="w-full min-w-0 space-y-6 overflow-x-hidden page-enter">
      <PageHeader
        title="Team Absence Calendar"
        description="Review approved absences across your direct reports or full team alongside branch-applicable holidays."
      >
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-1 gap-1"
            role="group"
            aria-label="Absence calendar scope"
          >
            <Button
              type="button"
              variant={scope === "direct_reports" ? "primary" : "ghost"}
              size="sm"
              className="min-h-11 px-4 text-sm font-semibold"
              onClick={() => {
                setScopeInitialized(true);
                setScope("direct_reports");
              }}
            >
              Direct Reports
            </Button>
            <Button
              type="button"
              variant={scope === "team" ? "primary" : "ghost"}
              size="sm"
              className="min-h-11 px-4 text-sm font-semibold"
              onClick={() => {
                setScopeInitialized(true);
                setScope("team");
              }}
            >
              Full Team
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 px-4 text-sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </PageHeader>

      {isError && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertTriangle className="size-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Failed to load team absence calendar</p>
                <p className="text-xs opacity-90">
                  {error instanceof Error ? error.message : "Please retry in a moment."}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 px-4 gap-1.5 shrink-0"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`size-4 ${isFetching ? "animate-spin" : ""}`} />
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label={scope === "direct_reports" ? "Direct Report Leaves" : "Team Leaves This Month"}
          value={teamLeaves.length}
          icon={<CalendarDays className="w-5 h-5 text-blue-500" />}
        />
        <StatCard
          label="Teammates Out Today"
          value={activeTodayCount}
          icon={<Users className="w-5 h-5 text-amber-500" />}
          className="border-amber-200 bg-amber-50/20 dark:border-amber-900/40 dark:bg-amber-950/10"
        />
        <StatCard
          label="Current Period"
          value={`${monthName} ${year}`}
          icon={<CalendarCheck className="w-5 h-5 text-emerald-500" />}
        />
      </div>

      {holidays.length > 0 && (
        <Card>
          <CardContent className="p-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-foreground/80 mr-1">
              Holidays in {monthName}:
            </span>
            {holidays.map((h: any) => (
              <Badge key={h.id} variant="secondary" className="font-normal text-xs">
                {String(h.date).slice(0, 10)} — {h.name}
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base font-semibold">
              {scope === "direct_reports" ? "Direct Reports Schedule" : "Department Schedule"} — {monthName} {year}
              {isManager && scope === "direct_reports" ? " (Manager Scope)" : ""}
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="min-h-11 px-4 text-sm" onClick={prevMonth}>
                <ChevronLeft className="w-4 h-4 mr-1" />
                Previous
              </Button>
              <Button variant="outline" size="sm" className="min-h-11 px-4 text-sm" onClick={nextMonth}>
                Next
                <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-base text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading team schedule...
            </div>
          ) : !isError && teamLeaves.length === 0 ? (
            <div className="py-12 px-4 text-center text-base text-muted-foreground">
              No {scope === "direct_reports" ? "direct reports" : "team members"} scheduled on leave for {monthName} {year}.
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs font-semibold text-foreground/80 border-b">
                    <tr>
                      <th className="py-3 px-4 text-left">Colleague</th>
                      <th className="py-3 px-4 text-left">Department</th>
                      <th className="py-3 px-4 text-left">Leave Type</th>
                      <th className="py-3 px-4 text-left">Dates</th>
                      <th className="py-3 px-4 text-left">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {teamLeaves.map((l: any) => (
                      <tr key={l.id} className="hover:bg-muted/30">
                        <td className="py-3 px-4 font-medium text-foreground">
                          {l.employee?.firstName} {l.employee?.lastName}
                        </td>
                        <td className="py-3 px-4 text-sm text-foreground/80">
                          {l.employee?.department?.name || "Team"}
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline">{l.leaveType?.name || "Leave"}</Badge>
                        </td>
                        <td className="py-3 px-4 tabular-nums text-sm whitespace-nowrap">
                          {String(l.startDate).slice(0, 10)} → {String(l.endDate).slice(0, 10)}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-sm font-semibold">
                          {formatLeaveDays(l.days)} day(s)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y divide-border">
                {teamLeaves.map((l: any) => (
                  <div key={l.id} className="p-4 space-y-1.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-base">
                        {l.employee?.firstName} {l.employee?.lastName}
                      </span>
                      <Badge variant="outline">{l.leaveType?.name || "Leave"}</Badge>
                    </div>
                    <div className="flex items-center justify-between text-foreground/80 tabular-nums">
                      <span>
                        {String(l.startDate).slice(0, 10)} → {String(l.endDate).slice(0, 10)}
                      </span>
                      <span className="font-semibold text-foreground">
                        {formatLeaveDays(l.days)}d
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
