"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
} from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Users,
  Sparkles,
  Search,
  CheckCircle2,
  Loader2,
} from "lucide-react";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function HrLeaveCalendarTab() {
  const [cursorDate, setCursorDate] = useState(() => startOfMonth(new Date()));
  const [search, setSearch] = useState("");
  const [includePending, setIncludePending] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const activeYear = cursorDate.getFullYear();
  const todayIso = format(new Date(), "yyyy-MM-dd");

  const { data: applications = [], isLoading: loadingLeaves } = useQuery({
    queryKey: ["hr-leave-calendar-applications"],
    queryFn: async () => {
      try {
        const res = await api.get("/api/v1/hr/leave/applications", { params: { limit: 500 } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: holidays = [], isLoading: loadingHolidays } = useQuery({
    queryKey: ["hr-leave-calendar-holidays", activeYear],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/organization/holidays", {
          params: { year: activeYear, limit: 200 },
        });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const visibleLeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((req: any) => {
      const status = String(req.status || "").toLowerCase();
      if (status !== "approved" && !(includePending && status === "pending")) return false;
      if (!q) return true;
      const empName = `${req.employee?.firstName || ""} ${req.employee?.lastName || ""} ${req.employeeName || ""}`.toLowerCase();
      const typeName = String(req.leaveType?.name || req.leaveTypeName || "").toLowerCase();
      return empName.includes(q) || typeName.includes(q);
    });
  }, [applications, search, includePending]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(cursorDate);
    const monthEnd = endOfMonth(cursorDate);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    const days: Date[] = [];
    let d = gridStart;
    while (d <= gridEnd) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [cursorDate]);

  const holidaysByDate = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const h of holidays) {
      const ymd = String(h.date || "").slice(0, 10);
      if (!ymd) continue;
      const list = map.get(ymd) || [];
      list.push(h);
      map.set(ymd, list);
    }
    return map;
  }, [holidays]);

  const leavesByDate = useMemo(() => {
    const map = new Map<string, any[]>();
    const gridStartIso = format(calendarDays[0], "yyyy-MM-dd");
    const gridEndIso = format(calendarDays[calendarDays.length - 1], "yyyy-MM-dd");

    for (const req of visibleLeaves) {
      const startIso = String(req.startDate || "").slice(0, 10);
      const endIso = String(req.endDate || req.startDate || "").slice(0, 10);
      if (!startIso || endIso < gridStartIso || startIso > gridEndIso) continue;

      for (const day of calendarDays) {
        const ymd = format(day, "yyyy-MM-dd");
        if (ymd >= startIso && ymd <= endIso) {
          const list = map.get(ymd) || [];
          list.push(req);
          map.set(ymd, list);
        }
      }
    }
    return map;
  }, [visibleLeaves, calendarDays]);

  const monthStartIso = format(startOfMonth(cursorDate), "yyyy-MM-dd");
  const monthEndIso = format(endOfMonth(cursorDate), "yyyy-MM-dd");

  const awayToday = (leavesByDate.get(todayIso) || []).filter(
    (l) => String(l.status).toLowerCase() === "approved"
  ).length;
  const approvedInMonth = visibleLeaves.filter((l: any) => {
    const s = String(l.startDate || "").slice(0, 10);
    const e = String(l.endDate || l.startDate || "").slice(0, 10);
    return String(l.status).toLowerCase() === "approved" && s <= monthEndIso && e >= monthStartIso;
  }).length;
  const holidaysInMonth = holidays.filter((h: any) => {
    const d = String(h.date || "").slice(0, 10);
    return d >= monthStartIso && d <= monthEndIso;
  }).length;

  const selectedDayLeaves = selectedDay ? leavesByDate.get(selectedDay) || [] : [];
  const selectedDayHolidays = selectedDay ? holidaysByDate.get(selectedDay) || [] : [];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Away Today" value={awayToday} icon={<Users className="h-5 w-5 text-blue-500" />} />
        <StatCard label="Approved Leaves (Month)" value={approvedInMonth} icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />} />
        <StatCard label="Public Holidays (Month)" value={holidaysInMonth} icon={<Sparkles className="h-5 w-5 text-amber-500" />} />
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              <CardTitle className="text-base font-semibold">
                {format(cursorDate, "MMMM yyyy")} Leave Calendar
              </CardTitle>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Filter employee or leave type..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 h-8 w-52 text-xs"
                />
              </div>
              <Button
                size="sm"
                variant={includePending ? "default" : "outline"}
                className="h-8 text-xs"
                onClick={() => setIncludePending((p) => !p)}
              >
                {includePending ? "Showing Pending" : "+ Show Pending"}
              </Button>
              <div className="inline-flex items-center rounded-lg border border-border overflow-hidden">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-none px-2"
                  onClick={() => setCursorDate((d) => subMonths(d, 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-none px-3 text-xs border-x"
                  onClick={() => setCursorDate(startOfMonth(new Date()))}
                >
                  Today
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-none px-2"
                  onClick={() => setCursorDate((d) => addMonths(d, 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-3 sm:p-4">
          {loadingLeaves || loadingHolidays ? (
            <div className="p-14 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading leave calendar...
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-px rounded-xl overflow-hidden border border-border bg-border">
              {WEEKDAYS.map((wd) => (
                <div
                  key={wd}
                  className="bg-muted/60 py-2 px-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  {wd}
                </div>
              ))}
              {calendarDays.map((day) => {
                const ymd = format(day, "yyyy-MM-dd");
                const inMonth = isSameMonth(day, cursorDate);
                const isToday = ymd === todayIso;
                const dayHolidays = holidaysByDate.get(ymd) || [];
                const dayLeaves = leavesByDate.get(ymd) || [];

                return (
                  <div
                    key={ymd}
                    onClick={() => (dayLeaves.length > 0 || dayHolidays.length > 0) && setSelectedDay(ymd)}
                    className={`min-h-[106px] p-1.5 flex flex-col gap-1 transition-colors ${
                      inMonth ? "bg-card" : "bg-muted/25 opacity-60"
                    } ${dayLeaves.length > 0 || dayHolidays.length > 0 ? "cursor-pointer hover:bg-muted/30" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                          isToday
                            ? "bg-primary text-primary-foreground"
                            : "text-foreground"
                        }`}
                      >
                        {format(day, "d")}
                      </span>
                      {dayLeaves.length > 0 && (
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {dayLeaves.length} away
                        </span>
                      )}
                    </div>

                    {dayHolidays.map((h: any, idx: number) => (
                      <div
                        key={h.id || idx}
                        className="truncate rounded px-1.5 py-0.5 text-[10px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30"
                        title={h.name}
                      >
                        ★ {h.name}
                      </div>
                    ))}

                    {dayLeaves.slice(0, 3).map((lv: any) => {
                      const empName =
                        `${lv.employee?.firstName || ""} ${lv.employee?.lastName || ""}`.trim() ||
                        lv.employeeName ||
                        "Employee";
                      const isPending = String(lv.status).toLowerCase() === "pending";
                      return (
                        <div
                          key={lv.id}
                          className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium border ${
                            isPending
                              ? "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30 border-dashed"
                              : "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                          }`}
                          title={`${empName} — ${lv.leaveType?.name || lv.leaveTypeName || "Leave"} (${lv.status})`}
                        >
                          {empName}
                        </div>
                      );
                    })}

                    {dayLeaves.length > 3 && (
                      <span className="text-[10px] font-semibold text-primary px-1">
                        +{dayLeaves.length - 3} more
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selectedDay} onOpenChange={(open) => !open && setSelectedDay(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {selectedDay ? format(new Date(`${selectedDay}T00:00:00`), "EEEE, dd MMMM yyyy") : ""}
            </DialogTitle>
            <DialogDescription>
              Company holidays and scheduled staff leave for this date.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 max-h-80 overflow-y-auto">
            {selectedDayHolidays.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Holidays
                </p>
                {selectedDayHolidays.map((h: any, idx: number) => (
                  <div
                    key={h.id || idx}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-200"
                  >
                    ★ {h.name} {h.type ? `(${h.type})` : ""}
                  </div>
                ))}
              </div>
            )}

            {selectedDayLeaves.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Staff on Leave ({selectedDayLeaves.length})
                </p>
                {selectedDayLeaves.map((lv: any) => (
                  <div
                    key={lv.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/20 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        {lv.employee?.firstName} {lv.employee?.lastName || lv.employeeName}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {lv.leaveType?.name || lv.leaveTypeName || "Leave"} • {lv.days || 1} day(s)
                      </p>
                    </div>
                    <Badge
                      variant={String(lv.status).toLowerCase() === "approved" ? "default" : "secondary"}
                      className="capitalize text-[10px]"
                    >
                      {lv.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
