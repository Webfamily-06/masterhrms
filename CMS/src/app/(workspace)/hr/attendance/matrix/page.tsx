'use client';

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/system-states";

interface MatrixCell {
  code: string;
  status: string;
  checkIn?: string | null;
  checkOut?: string | null;
  hours?: number;
}

interface MatrixRow {
  employeeId: string;
  employeeCode: string;
  name: string;
  department: string;
  summary: { present: number; late: number; halfDay: number; onLeave: number; absent: number };
  cells: Record<number, MatrixCell>;
}

interface MatrixResponse {
  month: string;
  year: number;
  monthNumber: number;
  daysInMonth: number;
  departments: Array<{ id: string; name: string }>;
  rows: MatrixRow[];
}

interface BreakItem {
  id: string;
  employeeId: string;
  breakType: string;
  isPaid: boolean;
  startTime: string;
  endTime?: string | null;
  durationMinutes?: number | null;
  notes?: string | null;
}

const CELL_STYLES: Record<string, string> = {
  P: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  L: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  H: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  LV: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  A: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  HO: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  WO: "bg-muted/70 text-muted-foreground border-border/60",
  "-": "bg-background text-muted-foreground/50 border-border/40",
};

const NEXT_STATUS_CYCLE: Record<string, string> = {
  present: "late",
  late: "half_day",
  half_day: "on_leave",
  leave: "absent",
  on_leave: "absent",
  absent: "present",
  weekend: "present",
  holiday: "present",
  upcoming: "present",
};

export default function AttendanceMatrixAndStationPage() {
  const queryClient = useQueryClient();
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const [month, setMonth] = useState(defaultMonth);
  const [departmentId, setDepartmentId] = useState("all");
  const [search, setSearch] = useState("");
  const [breakType, setBreakType] = useState("lunch");
  const [feedback, setFeedback] = useState<{ type: "success" | "danger"; text: string } | null>(null);

  const matrixQuery = useQuery<MatrixResponse>({
    queryKey: ["masterhrms-attendance-matrix", month, departmentId],
    queryFn: async () => {
      const qs = new URLSearchParams({ month });
      if (departmentId !== "all") qs.set("departmentId", departmentId);
      const res: any = await api.get(`/v1/masterhrms-suite/attendance/matrix?${qs.toString()}`);
      const data = res?.data || res || {};
      return {
        month: data.month || month,
        year: Number(data.year || now.getFullYear()),
        monthNumber: Number(data.monthNumber || now.getMonth() + 1),
        daysInMonth: Number(data.daysInMonth || 30),
        departments: Array.isArray(data.departments) ? data.departments : [],
        rows: Array.isArray(data.rows) ? data.rows : [],
      };
    },
    staleTime: 20_000,
  });

  const breaksQuery = useQuery<{ breaks: BreakItem[]; activeBreak: BreakItem | null }>({
    queryKey: ["masterhrms-attendance-breaks"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/v1/masterhrms-suite/attendance/breaks");
        const data = res?.data || res || {};
        return {
          breaks: Array.isArray(data.breaks) ? data.breaks : [],
          activeBreak: data.activeBreak || null,
        };
      } catch {
        return { breaks: [], activeBreak: null };
      }
    },
    refetchInterval: 30_000,
  });

  const checkInMutation = useMutation({
    mutationFn: async () => api.post("/v1/me/attendance/check-in", { source: "web_station" }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Checked in successfully from Web Attendance Station." });
      queryClient.invalidateQueries({ queryKey: ["masterhrms-attendance-matrix"] });
    },
    onError: (err: any) => {
      setFeedback({ type: "danger", text: err?.response?.data?.error || err?.message || "Check-in failed." });
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: async () => api.post("/v1/me/attendance/check-out", { source: "web_station" }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Checked out successfully." });
      queryClient.invalidateQueries({ queryKey: ["masterhrms-attendance-matrix"] });
    },
    onError: (err: any) => {
      setFeedback({ type: "danger", text: err?.response?.data?.error || err?.message || "Check-out failed." });
    },
  });

  const startBreakMutation = useMutation({
    mutationFn: async () => api.post("/v1/masterhrms-suite/attendance/breaks/start", { breakType, isPaid: breakType === "tea" }),
    onSuccess: () => {
      setFeedback({ type: "success", text: `Started ${breakType} break timer.` });
      queryClient.invalidateQueries({ queryKey: ["masterhrms-attendance-breaks"] });
    },
    onError: (err: any) => {
      setFeedback({ type: "danger", text: err?.response?.data?.error || err?.message || "Could not start break." });
    },
  });

  const stopBreakMutation = useMutation({
    mutationFn: async (breakId?: string) => api.post("/v1/masterhrms-suite/attendance/breaks/stop", { breakId }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Break ended and duration logged." });
      queryClient.invalidateQueries({ queryKey: ["masterhrms-attendance-breaks"] });
    },
    onError: (err: any) => {
      setFeedback({ type: "danger", text: err?.response?.data?.error || err?.message || "Could not stop break." });
    },
  });

  const cellMutation = useMutation({
    mutationFn: async (payload: { employeeId: string; date: string; status: string }) =>
      api.post("/v1/masterhrms-suite/attendance/matrix/cell", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["masterhrms-attendance-matrix"] });
    },
    onError: (err: any) => {
      setFeedback({ type: "danger", text: err?.response?.data?.error || err?.message || "Cell update failed." });
    },
  });

  const matrix = matrixQuery.data;
  const days = useMemo(() => {
    const count = matrix?.daysInMonth || 30;
    return Array.from({ length: count }, (_, idx) => idx + 1);
  }, [matrix?.daysInMonth]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = matrix?.rows || [];
    if (!q) return list;
    return list.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q)
    );
  }, [matrix?.rows, search]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        acc.present += r.summary.present;
        acc.late += r.summary.late;
        acc.leave += r.summary.onLeave;
        acc.absent += r.summary.absent;
        return acc;
      },
      { present: 0, late: 0, leave: 0, absent: 0 }
    );
  }, [filteredRows]);

  const exportCsv = () => {
    if (!filteredRows.length) return;
    const header = ["Employee Code", "Employee", "Department", ...days.map((d) => String(d)), "Present", "Late", "Leave", "Absent"];
    const lines = filteredRows.map((r) => [
      r.employeeCode,
      `"${r.name.replace(/"/g, '""')}"`,
      `"${r.department.replace(/"/g, '""')}"`,
      ...days.map((d) => r.cells[d]?.code || "-"),
      r.summary.present,
      r.summary.late,
      r.summary.onLeave,
      r.summary.absent,
    ]);
    const csv = [header.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-matrix-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeBreak = breaksQuery.data?.activeBreak || null;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Monthly Attendance Matrix & Web Check-In"
        description="Interactive employee-by-day attendance calendar with inline status overrides, live Web Check-in station, and Break Tracker timers."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => matrixQuery.refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={exportCsv} disabled={filteredRows.length === 0}>
              <i className="ph ph-download-simple mr-1.5" />
              Export CSV
            </Button>
          </div>
        }
      />

      {feedback && (
        <Alert variant={feedback.type} dismissible onDismiss={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      {/* Web Check-In & BreakSystem Station */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-clock-countdown text-xl" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">Web Attendance &amp; Break Station</h2>
              <p className="text-xs text-muted-foreground">
                {activeBreak
                  ? `Active ${activeBreak.breakType} break started at ${new Date(activeBreak.startTime).toLocaleTimeString()}`
                  : "Record your live web shift punch or start a tracked break session."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="success"
              onClick={() => checkInMutation.mutate()}
              disabled={checkInMutation.isPending}
            >
              <i className="ph ph-sign-in mr-1.5" />
              Check In
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => checkOutMutation.mutate()}
              disabled={checkOutMutation.isPending}
            >
              <i className="ph ph-sign-out mr-1.5" />
              Check Out
            </Button>
            <div className="h-5 w-px bg-border mx-1 hidden sm:block" />
            {activeBreak ? (
              <Button
                type="button"
                size="sm"
                variant="warning"
                onClick={() => stopBreakMutation.mutate(activeBreak.id)}
                disabled={stopBreakMutation.isPending}
              >
                <i className="ph ph-stop-circle mr-1.5" />
                End {activeBreak.breakType} Break
              </Button>
            ) : (
              <>
                <select
                  aria-label="Break type"
                  value={breakType}
                  onChange={(e) => setBreakType(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  <option value="lunch">Lunch Break</option>
                  <option value="tea">Tea / Coffee</option>
                  <option value="personal">Personal Break</option>
                  <option value="prayer">Prayer Break</option>
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="soft"
                  onClick={() => startBreakMutation.mutate()}
                  disabled={startBreakMutation.isPending}
                >
                  <i className="ph ph-coffee mr-1.5" />
                  Start Break
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Present Man-Days</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{totals.present}</p>
            </div>
            <div className="size-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <i className="ph-duotone ph-check-circle text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Late Arrivals</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{totals.late}</p>
            </div>
            <div className="size-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <i className="ph-duotone ph-clock-afternoon text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Approved Leaves</p>
              <p className="text-2xl font-bold text-violet-600 mt-1">{totals.leave}</p>
            </div>
            <div className="size-10 rounded-lg bg-violet-500/10 text-violet-600 flex items-center justify-center">
              <i className="ph-duotone ph-calendar-x text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Absences</p>
              <p className="text-2xl font-bold text-rose-600 mt-1">{totals.absent}</p>
            </div>
            <div className="size-10 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <i className="ph-duotone ph-warning-circle text-xl" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Legend */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
            <input
              type="month"
              aria-label="Attendance month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
            />
            <select
              aria-label="Filter by department"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="all">All Departments</option>
              {(matrix?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter employee..."
                className="pl-9 h-9 text-sm"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {[
              ["P", "Present"],
              ["L", "Late"],
              ["H", "Half Day"],
              ["LV", "Leave"],
              ["A", "Absent"],
              ["HO", "Holiday"],
              ["WO", "Weekend"],
            ].map(([code, label]) => (
              <span key={code} className={`px-2 py-0.5 rounded border font-medium ${CELL_STYLES[code]}`}>
                {code}: {label}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Matrix Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base font-semibold">
            Attendance Matrix ({matrix?.month || month}) — Click any day cell to cycle status
          </CardTitle>
          <Badge variant="soft">{filteredRows.length} Employees</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {matrixQuery.isLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading monthly attendance matrix...</div>
          ) : filteredRows.length === 0 ? (
            <div className="p-6">
              <EmptyState
                illustration="shifts"
                title="No employees found for this month"
                description="Adjust the department filter or add active employees to view and manage the monthly attendance matrix."
              />
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-border/80">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10 bg-muted/90 backdrop-blur text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3 min-w-[190px] border-b border-r border-border/80">
                      Employee
                    </th>
                    {days.map((d) => (
                      <th
                        key={d}
                        className="bg-muted/50 text-center text-[11px] font-semibold text-muted-foreground px-1.5 py-2.5 min-w-[34px] border-b border-border/60"
                      >
                        {d}
                      </th>
                    ))}
                    <th className="bg-muted/50 text-center text-[11px] uppercase text-muted-foreground px-2.5 py-2.5 border-b border-l border-border/80">
                      P / L / A
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredRows.map((row) => (
                    <tr key={row.employeeId} className="hover:bg-muted/30 transition-colors">
                      <td className="sticky left-0 z-10 bg-card px-3 py-2 border-r border-border/80">
                        <div className="font-medium text-foreground truncate max-w-[175px]">{row.name}</div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[175px]">
                          {row.employeeCode} · {row.department}
                        </div>
                      </td>
                      {days.map((d) => {
                        const cell = row.cells[d] || { code: "-", status: "upcoming" };
                        const isoDate = `${matrix?.year || now.getFullYear()}-${String(matrix?.monthNumber || now.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                        const nextStatus = NEXT_STATUS_CYCLE[cell.status] || "present";
                        return (
                          <td key={d} className="p-1 text-center">
                            <button
                              type="button"
                              title={`${row.name} · ${isoDate} (${cell.status}${cell.hours ? ` · ${cell.hours}h` : ""}) — Click to mark ${nextStatus}`}
                              onClick={() => cellMutation.mutate({ employeeId: row.employeeId, date: isoDate, status: nextStatus })}
                              className={`w-7 h-7 rounded-md border text-[10px] font-semibold transition-transform hover:scale-105 ${CELL_STYLES[cell.code] || CELL_STYLES["-"]}`}
                            >
                              {cell.code}
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-2.5 py-2 text-center whitespace-nowrap border-l border-border/80 font-medium">
                        <span className="text-emerald-600">{row.summary.present}</span>
                        {" / "}
                        <span className="text-amber-600">{row.summary.late}</span>
                        {" / "}
                        <span className="text-rose-600">{row.summary.absent}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Break Logs */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base font-semibold">Recent Break Logs (Break Tracker)</CardTitle>
          <Badge variant="soft">{breaksQuery.data?.breaks.length || 0} Sessions</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {(breaksQuery.data?.breaks || []).length === 0 ? (
            <div className="p-6">
              <EmptyState
                compact
                illustration="hours-logged"
                title="No break sessions logged yet"
                description="Start a lunch, tea, or personal break from the station above to track paid and unpaid break durations."
              />
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-border/80">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Type</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Started</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Ended</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Duration</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Pay Policy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {(breaksQuery.data?.breaks || []).slice(0, 15).map((b) => (
                    <tr key={b.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 capitalize font-medium text-foreground">{b.breakType}</td>
                      <td className="p-3 text-muted-foreground">{new Date(b.startTime).toLocaleString()}</td>
                      <td className="p-3 text-muted-foreground">
                        {b.endTime ? new Date(b.endTime).toLocaleString() : <Badge variant="warning">Running</Badge>}
                      </td>
                      <td className="p-3 font-medium text-foreground">
                        {b.durationMinutes ? `${b.durationMinutes} min` : "In progress"}
                      </td>
                      <td className="p-3">
                        <Badge variant={b.isPaid ? "success" : "soft"}>{b.isPaid ? "Paid" : "Unpaid"}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
