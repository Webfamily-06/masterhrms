"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { format, addDays, startOfWeek } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/system-states/empty-state";
import { toast } from "sonner";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Users,
  Clock,
  RefreshCw,
  Search,
  ArrowLeftRight,
  Loader2,
} from "lucide-react";

const SHIFT_COLOR_MAP: Record<string, string> = {
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  purple: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
  indigo: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  emerald: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  rose: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  slate: "bg-muted text-muted-foreground border-border",
};

export default function AttendanceRostersTab() {
  const queryClient = useQueryClient();
  const [weekOffset, setWeekOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [assignModal, setAssignModal] = useState<{
    employeeId: string;
    employeeName: string;
    rosterDate: string;
    currentShiftId: string;
  } | null>(null);
  const [selectedShiftId, setSelectedShiftId] = useState("");

  const weekDays = useMemo(() => {
    const base = startOfWeek(addDays(new Date(), weekOffset * 7), { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(base, i);
      return {
        date: d,
        ymd: format(d, "yyyy-MM-dd"),
        dayLabel: format(d, "EEE"),
        dateLabel: format(d, "dd MMM"),
      };
    });
  }, [weekOffset]);

  const startDate = weekDays[0].ymd;
  const endDate = weekDays[6].ymd;

  const { data: shifts = [] } = useQuery({
    queryKey: ["hr-shifts-definitions"],
    queryFn: async () => {
      const res = await api.get("/api/shifts");
      return unwrapArray<any>(res);
    },
  });

  const {
    data: rosterEmployees = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["hr-shifts-roster", startDate, endDate],
    queryFn: async () => {
      const res = await api.get("/api/shifts/roster", {
        params: { startDate, endDate },
      });
      return unwrapArray<any>(res);
    },
  });

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!assignModal || !selectedShiftId) throw new Error("Select a shift to assign.");
      return api.post("/api/shifts/roster/assign", {
        employeeId: assignModal.employeeId,
        shiftId: selectedShiftId,
        rosterDate: assignModal.rosterDate,
      });
    },
    onSuccess: () => {
      toast.success("Shift roster assignment updated");
      setAssignModal(null);
      queryClient.invalidateQueries({ queryKey: ["hr-shifts-roster"] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to update roster assignment"),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rosterEmployees;
    return rosterEmployees.filter((emp: any) => {
      const full = `${emp.firstName || ""} ${emp.lastName || ""} ${emp.employeeCode || ""} ${emp.department?.name || ""}`.toLowerCase();
      return full.includes(q);
    });
  }, [rosterEmployees, search]);

  const totalAssignments = rosterEmployees.reduce(
    (sum: number, emp: any) => sum + (Array.isArray(emp.shiftRosters) ? emp.shiftRosters.length : 0),
    0
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Active Staff on Roster" value={rosterEmployees.length} icon={<Users className="h-5 w-5 text-primary" />} />
        <StatCard label="Shift Definitions" value={shifts.length} icon={<Clock className="h-5 w-5 text-blue-500" />} />
        <StatCard label="Assigned Shifts (Week)" value={totalAssignments} icon={<CalendarRange className="h-5 w-5 text-emerald-500" />} />
      </div>

      {/* Shift Legend & Quick Links */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/75 bg-card p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground mr-1">Shifts:</span>
          {shifts.length === 0 ? (
            <span className="text-xs text-muted-foreground">No shifts configured yet</span>
          ) : (
            shifts.map((s: any) => (
              <span
                key={s.id}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  SHIFT_COLOR_MAP[s.color || "blue"] || SHIFT_COLOR_MAP.blue
                }`}
              >
                <span className="font-bold">{s.code || s.name?.slice(0, 3).toUpperCase()}</span>
                <span>
                  {s.name} ({s.startTime}–{s.endTime})
                </span>
              </span>
            ))
          )}
        </div>
        <Button asChild variant="outline" size="sm" className="h-8 text-xs">
          <Link href="/hr/attendance?tab=shift-swaps">
            <ArrowLeftRight className="h-3.5 w-3.5 mr-1.5" />
            Manage Shift Swaps
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold">Weekly Shift Roster Matrix</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                {weekDays[0].dateLabel} – {weekDays[6].dateLabel} · Click any cell to assign or clear a shift.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search employee or dept..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 h-9 w-52 text-xs"
                />
              </div>
              <div className="inline-flex items-center rounded-lg border border-border overflow-hidden">
                <Button variant="ghost" size="sm" className="h-9 rounded-none px-2.5" onClick={() => setWeekOffset((w) => w - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" className="h-9 rounded-none px-3 text-xs border-x" onClick={() => setWeekOffset(0)}>
                  This Week
                </Button>
                <Button variant="ghost" size="sm" className="h-9 rounded-none px-2.5" onClick={() => setWeekOffset((w) => w + 1)}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <Button variant="outline" size="sm" className="h-9" onClick={() => refetch()} disabled={isLoading}>
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading shift roster...
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              compact
              title="No employees found for this roster"
              description="Adjust your search filter or add employees to begin scheduling shifts."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 text-muted-foreground border-b">
                  <tr>
                    <th className="py-3 px-4 text-left min-w-[200px]">Employee</th>
                    {weekDays.map((day) => (
                      <th key={day.ymd} className="py-3 px-2 text-center min-w-[104px]">
                        <div className="font-semibold text-foreground">{day.dayLabel}</div>
                        <div className="text-[11px] font-normal">{day.dateLabel}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((emp: any) => {
                    const rosterByDate = new Map<string, any>();
                    for (const r of emp.shiftRosters || []) {
                      const key = String(r.rosterDate || "").slice(0, 10);
                      if (key) rosterByDate.set(key, r);
                    }
                    const empName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim();
                    return (
                      <tr key={emp.id} className="hover:bg-muted/20">
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-foreground">{empName}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {emp.employeeCode || "—"} • {emp.department?.name || "General"}
                          </div>
                        </td>
                        {weekDays.map((day) => {
                          const entry = rosterByDate.get(day.ymd);
                          const shift = entry?.shift;
                          const isWeeklyOff =
                            String(entry?.status || "").toLowerCase() === "weekly_off" ||
                            String(shift?.code || "").toUpperCase() === "OFF";
                          const colorClass = isWeeklyOff
                            ? "bg-muted/60 text-muted-foreground border-border hover:border-primary/50"
                            : shift
                            ? SHIFT_COLOR_MAP[shift.color || "blue"] || SHIFT_COLOR_MAP.blue
                            : "bg-muted/30 text-muted-foreground border-dashed border-border/70 hover:border-primary/50";
                          return (
                            <td key={day.ymd} className="py-2 px-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setAssignModal({
                                    employeeId: emp.id,
                                    employeeName: empName,
                                    rosterDate: day.ymd,
                                    currentShiftId: isWeeklyOff ? "off" : entry?.shiftId || "",
                                  });
                                  setSelectedShiftId(isWeeklyOff ? "off" : entry?.shiftId || shifts[0]?.id || "");
                                }}
                                className={`w-full rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${colorClass}`}
                              >
                                {isWeeklyOff ? (
                                  <div className="font-semibold text-[10px]">Weekly Off</div>
                                ) : shift ? (
                                  <div>
                                    <div className="font-bold truncate">{shift.code || shift.name}</div>
                                    <div className="text-[10px] opacity-80">
                                      {shift.startTime}–{shift.endTime}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-[10px]">+ Assign</span>
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!assignModal} onOpenChange={(open) => !open && setAssignModal(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Assign Shift</DialogTitle>
            <DialogDescription>
              {assignModal ? `${assignModal.employeeName} • ${assignModal.rosterDate}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label>Shift Schedule</Label>
            <Select value={selectedShiftId} onValueChange={setSelectedShiftId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose shift..." />
              </SelectTrigger>
              <SelectContent>
                {shifts.map((s: any) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} ({s.startTime} – {s.endTime})
                  </SelectItem>
                ))}
                <SelectItem value="off">Unassign / Weekly Off</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignModal(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => assignMutation.mutate()}
              disabled={!selectedShiftId || assignMutation.isPending}
            >
              {assignMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Saving...
                </>
              ) : (
                "Save Assignment"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
