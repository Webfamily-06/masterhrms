"use client";

import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { startOfWeek, addDays, format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  HzEmptyState,
  HzSectionCard,
  HzStatusPill,
} from "@/components/humanizen/hz-ui";
import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Moon,
  Plus,
  Sparkles,
  Sun,
  UserPlus,
  Users,
} from "lucide-react";

export interface PlannerShift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes?: number;
  isNightShift?: boolean;
  status?: string;
}

function calcShiftHours(shift?: PlannerShift | null): number {
  if (!shift?.startTime || !shift?.endTime) return 0;
  const [sh, sm] = shift.startTime.split(":").map(Number);
  const [eh, em] = shift.endTime.split(":").map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return 8;
  let diffMins = eh * 60 + em - (sh * 60 + sm);
  if (diffMins <= 0) diffMins += 24 * 60;
  const net = Math.max(0, diffMins - Number(shift.breakMinutes || 0));
  return Math.round((net / 60) * 10) / 10;
}

export function HzShiftRosterPlanner({
  shifts,
  mode = "planner",
}: {
  shifts: PlannerShift[];
  mode?: "planner" | "open_shifts";
}) {
  const queryClient = useQueryClient();
  const [weekOffset, setWeekOffset] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [plannerPage, setPlannerPage] = useState(1);
  const PLANNER_PAGE_SIZE = 15;
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [openShifts, setOpenShifts] = useState<
    Array<{ id: string; dayIndex: number; shiftId: string; role: string; slots: number }>
  >(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = window.sessionStorage.getItem("hz_draft_open_shifts_v1");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [assignModal, setAssignModal] = useState<{
    empId: string;
    empName: string;
    dayIndex: number;
  } | null>(null);
  const [selectedShiftId, setSelectedShiftId] = useState<string>("off");
  const [claimModal, setClaimModal] = useState<string | null>(null);
  const [claimEmpId, setClaimEmpId] = useState<string>("");

  useEffect(() => {
    try {
      window.sessionStorage.setItem("hz_draft_open_shifts_v1", JSON.stringify(openShifts));
    } catch {
      // ignore storage quota errors
    }
  }, [openShifts]);

  // P4-HR04-003: Fetch up to 200 active employees with search & pagination (no silent 15-employee truncation)
  const { data: employees = [], isLoading } = useQuery<any[]>({
    queryKey: ["hz-shift-planner-employees"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/employees", { params: { limit: 200, status: "active" } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((emp: any) => {
      const text = `${emp.firstName || ""} ${emp.lastName || ""} ${emp.employeeCode || ""} ${emp.department?.name || ""} ${emp.position || ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [employees, searchTerm]);

  const totalPlannerPages = Math.max(1, Math.ceil(filteredEmployees.length / PLANNER_PAGE_SIZE));
  const pagedEmployees = useMemo(() => {
    const safePage = Math.min(plannerPage, totalPlannerPages);
    const start = (safePage - 1) * PLANNER_PAGE_SIZE;
    return filteredEmployees.slice(start, start + PLANNER_PAGE_SIZE);
  }, [filteredEmployees, plannerPage, totalPlannerPages]);

  const activeShifts = useMemo(
    () => shifts.filter((s) => String(s.status || "active").toLowerCase() !== "inactive"),
    [shifts]
  );

  const shiftById = useMemo(() => {
    const m = new Map<string, PlannerShift>();
    for (const s of shifts) m.set(s.id, s);
    return m;
  }, [shifts]);

  const weekStart = useMemo(() => {
    const base = startOfWeek(new Date(), { weekStartsOn: 1 });
    return addDays(base, weekOffset * 7);
  }, [weekOffset]);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const weekStartStr = useMemo(() => format(weekStart, "yyyy-MM-dd"), [weekStart]);
  const weekEndStr = useMemo(() => format(addDays(weekStart, 6), "yyyy-MM-dd"), [weekStart]);

  const { data: rosterRows = [] } = useQuery<any[]>({
    queryKey: ["hz-shift-roster", weekStartStr, weekEndStr],
    queryFn: async () => {
      try {
        const res: any = await api.get("/shifts/roster", {
          params: { startDate: weekStartStr, endDate: weekEndStr },
        });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const dbAssignmentMap = useMemo(() => {
    const map = new Map<string, { shift: PlannerShift | null; isWeeklyOff: boolean }>();
    for (const emp of rosterRows) {
      for (const r of emp.shiftRosters || []) {
        const dateKey = String(r.rosterDate || "").slice(0, 10);
        if (!dateKey) continue;
        const sh = r.shift || shiftById.get(r.shiftId) || null;
        const isOff =
          String(r.status || "").toLowerCase() === "weekly_off" ||
          String((sh as any)?.code || "").toUpperCase() === "OFF";
        if (sh || isOff) {
          map.set(`${emp.id}:${dateKey}`, { shift: isOff ? null : sh, isWeeklyOff: isOff });
        }
      }
    }
    return map;
  }, [rosterRows, shiftById]);

  const defaultDayShift = activeShifts.find((s) => !s.isNightShift) || activeShifts[0] || null;

  // P4-HR04-003: Distinguish explicitly persisted DB rosters from unassigned weekdays
  const getCellMeta = (
    empId: string,
    dayIdx: number
  ): { shift: PlannerShift | null; persisted: boolean; isWeeklyOff: boolean } => {
    const key = `${weekOffset}:${empId}:${dayIdx}`;
    if (key in assignments) {
      const sid = assignments[key];
      return sid === "off"
        ? { shift: null, persisted: true, isWeeklyOff: true }
        : { shift: shiftById.get(sid) || null, persisted: true, isWeeklyOff: false };
    }
    const dayDate = format(weekDays[dayIdx], "yyyy-MM-dd");
    const dbEntry = dbAssignmentMap.get(`${empId}:${dayDate}`);
    if (dbEntry) {
      return { shift: dbEntry.shift, persisted: true, isWeeklyOff: dbEntry.isWeeklyOff };
    }
    return { shift: null, persisted: false, isWeeklyOff: false };
  };

  const getCellShift = (empId: string, dayIdx: number): PlannerShift | null => {
    return getCellMeta(empId, dayIdx).shift;
  };

  const getWeeklyHours = (empId: string) => {
    let total = 0;
    for (let d = 0; d < 7; d++) {
      total += calcShiftHours(getCellShift(empId, d));
    }
    return Math.round(total * 10) / 10;
  };

  // HumaniZen 09.7 Rule Conflict Detector (>48h weekly cap OR Night → Day <11h rest)
  const conflictWarning = useMemo(() => {
    if (!assignModal || selectedShiftId === "off") return null;
    const targetShift = shiftById.get(selectedShiftId);
    if (!targetShift) return null;

    const currentShift = getCellShift(assignModal.empId, assignModal.dayIndex);
    const projectedHours =
      getWeeklyHours(assignModal.empId) - calcShiftHours(currentShift) + calcShiftHours(targetShift);

    const prevShift = assignModal.dayIndex > 0 ? getCellShift(assignModal.empId, assignModal.dayIndex - 1) : null;
    const nextShift = assignModal.dayIndex < 6 ? getCellShift(assignModal.empId, assignModal.dayIndex + 1) : null;

    const warnings: string[] = [];
    if (projectedHours > 48) {
      warnings.push(
        `Weekly hours cap exceeded (${projectedHours}h > 48h statutory limit — overtime approval required).`
      );
    }
    if (prevShift?.isNightShift && !targetShift.isNightShift) {
      warnings.push(
        `Rest period conflict (<11h rest between previous day's ${prevShift.name} ending ${prevShift.endTime} and ${targetShift.name} starting ${targetShift.startTime}).`
      );
    }
    if (targetShift.isNightShift && nextShift && !nextShift.isNightShift) {
      warnings.push(
        `Back-to-back turnaround risk before next day's ${nextShift.name} (${nextShift.startTime}).`
      );
    }
    return warnings.length > 0 ? warnings : null;
  }, [assignModal, selectedShiftId, shiftById, assignments, weekOffset]);

  const assignMutation = useMutation({
    mutationFn: async (payload: { employeeId: string; shiftId: string; rosterDate: string }) =>
      api.post("/shifts/roster/assign", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hz-shift-roster"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save shift roster"),
  });

  const bulkAssignMutation = useMutation({
    mutationFn: async (payload: {
      employeeIds: string[];
      shiftId: string;
      startDate: string;
      daysCount: number;
      includeWeekendOff: boolean;
    }) => api.post("/shifts/roster/bulk-assign", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hz-shift-roster"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to bulk assign shifts"),
  });

  const handleSaveCustomTemplate = async () => {
    try {
      const payloadEntries = employees.map((emp) => ({
        employeeId: emp.id,
        days: Array.from({ length: 7 }).map((_, d) => getCellShift(emp.id, d)?.id || "off"),
      }));
      await api.post("/api/v1/figma-suite/shifts/templates", {
        name: `Week ${format(weekDays[0], "dd MMM")} Pattern`,
        sourceWeekStart: weekStartStr,
        entries: payloadEntries,
      });
      toast.success(`Saved roster pattern (${employees.length} employees) as reusable template`);
    } catch (e: any) {
      toast.error(e?.message || "Failed to save roster template");
    }
  };

  const handleApplyMonFriTemplate = () => {
    if (!defaultDayShift) {
      toast.error("Create at least one active shift template first.");
      return;
    }
    const next = { ...assignments };
    const empIds: string[] = [];
    for (const emp of employees) {
      empIds.push(emp.id);
      for (let d = 0; d < 7; d++) {
        next[`${weekOffset}:${emp.id}:${d}`] = d < 5 ? defaultDayShift.id : "off";
      }
    }
    setAssignments(next);
    if (empIds.length > 0) {
      bulkAssignMutation.mutate(
        {
          employeeIds: empIds,
          shiftId: defaultDayShift.id,
          startDate: weekStartStr,
          daysCount: 7,
          includeWeekendOff: true,
        },
        {
          onSuccess: () =>
            toast.success(`Saved "${defaultDayShift.name}" (Mon–Fri) for ${employees.length} employees`),
        }
      );
    }
  };

  const handlePublishOpenShift = () => {
    if (!defaultDayShift) {
      toast.error("Create a shift template first.");
      return;
    }
    setOpenShifts((prev) => [
      ...prev,
      {
        id: `os-${Date.now()}`,
        dayIndex: Math.min(6, prev.length % 7),
        shiftId: defaultDayShift.id,
        role: "General Coverage",
        slots: 1,
      },
    ]);
    toast.success("Open shift slot published for team coverage");
  };

  const handleSaveAssignment = () => {
    if (!assignModal) return;
    const key = `${weekOffset}:${assignModal.empId}:${assignModal.dayIndex}`;
    const rosterDate = format(weekDays[assignModal.dayIndex], "yyyy-MM-dd");
    const targetEmpName = assignModal.empName;
    const chosenShiftId = selectedShiftId;
    setAssignments((prev) => ({ ...prev, [key]: chosenShiftId }));
    assignMutation.mutate(
      { employeeId: assignModal.empId, shiftId: chosenShiftId, rosterDate },
      {
        onSuccess: () =>
          toast.success(
            chosenShiftId === "off"
              ? `Marked ${targetEmpName} as Off (${rosterDate})`
              : `Saved ${shiftById.get(chosenShiftId)?.name} for ${targetEmpName}`
          ),
      }
    );
    setAssignModal(null);
  };

  if (mode === "open_shifts") {
    return (
      <HzSectionCard
        title="Open Shifts Board"
        description="Draft coverage slots stay in your current browser session until assigned to an employee, which saves directly to the live shift roster."
        badge={<HzStatusPill label={`${openShifts.length} Draft Slots`} tone={openShifts.length > 0 ? "warning" : "success"} />}
        actions={
          <Button
            type="button"
            size="xs"
            onClick={handlePublishOpenShift}
            className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
          >
            <Plus className="size-3.5 mr-1" /> Publish Open Shift
          </Button>
        }
      >
        {openShifts.length === 0 ? (
          <HzEmptyState
            icon={<Calendar className="size-5" />}
            title="All shifts covered this week"
            description="Publish an open shift slot when you need extra coverage or replacement staffing."
            action={
              <Button
                type="button"
                size="sm"
                onClick={handlePublishOpenShift}
                className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
              >
                <Plus className="size-3.5 mr-1.5" /> Publish Open Shift
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {openShifts.map((os) => {
              const sh = shiftById.get(os.shiftId) || defaultDayShift;
              const day = weekDays[os.dayIndex] || weekDays[0];
              return (
                <div key={os.id} className="rounded-xl border border-amber-500/30 bg-[#FFFBEB]/60 dark:bg-amber-500/10 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-foreground">{sh?.name || "Shift Slot"}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {format(day, "EEE, dd MMM yyyy")} · {sh ? `${sh.startTime} – ${sh.endTime}` : "Flexible"}
                      </p>
                    </div>
                    <HzStatusPill label="Unassigned" tone="warning" />
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-amber-500/20">
                    <span className="text-[11px] text-muted-foreground">{os.role}</span>
                    <Button
                      type="button"
                      size="xs"
                      onClick={() => {
                        setClaimModal(os.id);
                        setClaimEmpId(employees[0]?.id || "");
                      }}
                      className="bg-primary hover:bg-primary/90 text-primary-foreground text-[11px]"
                    >
                      <UserPlus className="size-3 mr-1" /> Assign Staff
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Dialog open={claimModal !== null} onOpenChange={(o) => !o && setClaimModal(null)}>
          <DialogContent className="sm:max-w-sm rounded-xl">
            <DialogHeader>
              <DialogTitle>Assign Employee to Open Shift</DialogTitle>
              <DialogDescription>Select an available team member to fill this shift slot.</DialogDescription>
            </DialogHeader>
            <Select value={claimEmpId} onValueChange={setClaimEmpId}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Choose employee" /></SelectTrigger>
              <SelectContent>
                {employees.map((e: any) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.firstName} {e.lastName} ({e.employeeCode})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setClaimModal(null)}>Cancel</Button>
              <Button
                size="sm"
                disabled={!claimEmpId}
                onClick={() => {
                  const target = openShifts.find((o) => o.id === claimModal);
                  if (target && claimEmpId) {
                    const rosterDate = format(weekDays[target.dayIndex], "yyyy-MM-dd");
                    setAssignments((prev) => ({
                      ...prev,
                      [`${weekOffset}:${claimEmpId}:${target.dayIndex}`]: target.shiftId,
                    }));
                    setOpenShifts((prev) => prev.filter((o) => o.id !== claimModal));
                    assignMutation.mutate(
                      { employeeId: claimEmpId, shiftId: target.shiftId, rosterDate },
                      { onSuccess: () => toast.success("Open shift assigned and saved to weekly roster") }
                    );
                  }
                  setClaimModal(null);
                }}
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                Confirm Assignment
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </HzSectionCard>
    );
  }

  return (
    <HzSectionCard
      title={`Weekly Roster Planner — ${format(weekDays[0], "dd MMM")} to ${format(weekDays[6], "dd MMM yyyy")}`}
      description="Click any employee day cell to change shifts with automatic 48h cap & 11h rest conflict detection"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center rounded-lg border border-border/80 bg-card p-0.5">
            <Button type="button" variant="ghost" size="xs" onClick={() => setWeekOffset((w) => w - 1)}>
              <ChevronLeft className="size-3.5" />
            </Button>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="px-2.5 text-[11px] font-semibold text-foreground cursor-pointer"
            >
              This Week
            </button>
            <Button type="button" variant="ghost" size="xs" onClick={() => setWeekOffset((w) => w + 1)}>
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handleSaveCustomTemplate}
            className="h-8 text-xs"
          >
            Save Week as Template
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handleApplyMonFriTemplate}
            className="h-8 text-xs"
          >
            <Sparkles className="size-3.5 mr-1.5 text-primary" />
            Apply Mon–Fri Template
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <div className="py-12 text-center text-xs text-muted-foreground">Loading active team roster...</div>
      ) : employees.length === 0 ? (
        <HzEmptyState
          icon={<Users className="size-5" />}
          title="No active employees found"
          description="Add active employees to populate the visual weekly shift schedule grid."
        />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Input
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPlannerPage(1);
              }}
              placeholder="Search team member by name, code, or department..."
              className="h-8 text-xs max-w-xs"
            />
            <span className="text-[11px] text-muted-foreground">
              Showing {pagedEmployees.length} of {filteredEmployees.length} active employees (dashed cells are unassigned in DB)
            </span>
          </div>
          <div className="overflow-x-auto border border-border/80 rounded-xl">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/80 bg-muted/50">
                  <th className="p-3 text-left text-[11px] uppercase tracking-wider text-muted-foreground min-w-[180px]">
                    Employee ({filteredEmployees.length})
                  </th>
                  {weekDays.map((day, idx) => (
                    <th key={idx} className="p-2.5 text-center text-[11px] uppercase tracking-wider text-muted-foreground min-w-[104px]">
                      <div>{format(day, "EEE")}</div>
                      <div className="text-foreground font-bold text-xs">{format(day, "dd")}</div>
                    </th>
                  ))}
                  <th className="p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {pagedEmployees.map((emp: any) => {
                  const empName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email;
                  const weeklyHrs = getWeeklyHours(emp.id);
                  const overLimit = weeklyHrs > 48;
                  return (
                    <tr key={emp.id} className="hover:bg-muted/25 transition-colors">
                      <td className="p-3">
                        <div className="font-semibold text-foreground truncate max-w-[180px]">{empName}</div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {emp.department?.name || emp.position || emp.employeeCode}
                        </div>
                      </td>
                      {weekDays.map((_, dayIdx) => {
                        const meta = getCellMeta(emp.id, dayIdx);
                        const sh = meta.shift;
                        return (
                          <td key={dayIdx} className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setAssignModal({ empId: emp.id, empName, dayIndex: dayIdx });
                                setSelectedShiftId(sh?.id || "off");
                              }}
                              className={`w-full rounded-lg border px-2 py-1.5 text-left transition-all cursor-pointer ${
                                sh
                                  ? sh.isNightShift
                                    ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:border-sky-500"
                                    : "border-primary/25 bg-primary/10 text-primary dark:bg-primary/15 hover:border-primary"
                                  : meta.isWeeklyOff
                                  ? "border-border bg-muted/40 text-muted-foreground hover:bg-muted/60"
                                  : "border-dashed border-border/80 bg-muted/15 text-muted-foreground hover:bg-muted/40"
                              }`}
                            >
                              {sh ? (
                                <>
                                  <div className="flex items-center gap-1 text-[10px] font-bold truncate">
                                    {sh.isNightShift ? <Moon className="size-2.5 shrink-0" /> : <Sun className="size-2.5 shrink-0" />}
                                    <span className="truncate">{sh.name}</span>
                                  </div>
                                  <div className="text-[9px] opacity-80 tabular-nums">
                                    {sh.startTime}–{sh.endTime}
                                  </div>
                                </>
                              ) : meta.isWeeklyOff ? (
                                <div className="text-[10px] font-medium text-center py-1">Weekly Off</div>
                              ) : (
                                <div className="text-[10px] text-center py-1 opacity-75">Unassigned</div>
                              )}
                            </button>
                          </td>
                        );
                      })}
                      <td className="p-3 text-right whitespace-nowrap">
                      <HzStatusPill
                        label={`${weeklyHrs}h`}
                        tone={overLimit ? "danger" : weeklyHrs >= 40 ? "success" : "neutral"}
                        showDot={false}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border/80 bg-muted/30 text-[11px] font-semibold">
                <td className="p-3 text-muted-foreground">Daily Coverage</td>
                {weekDays.map((_, dayIdx) => {
                  const covered = filteredEmployees.filter((e: any) => Boolean(getCellShift(e.id, dayIdx))).length;
                  return (
                    <td key={dayIdx} className="p-2 text-center text-foreground tabular-nums">
                      {covered} / {filteredEmployees.length}
                    </td>
                  );
                })}
                <td className="p-3 text-right text-muted-foreground">48h cap</td>
              </tr>
            </tfoot>
          </table>
          </div>
          {totalPlannerPages > 1 && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-muted-foreground">
                Page {Math.min(plannerPage, totalPlannerPages)} of {totalPlannerPages} ({filteredEmployees.length} employees)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 px-3 text-xs"
                  disabled={plannerPage <= 1}
                  onClick={() => setPlannerPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 px-3 text-xs"
                  disabled={plannerPage >= totalPlannerPages}
                  onClick={() => setPlannerPage((p) => Math.min(totalPlannerPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Assign Shift + Conflict Warning Modal (HumaniZen 09.6 – 09.7) */}
      <Dialog open={assignModal !== null} onOpenChange={(o) => !o && setAssignModal(null)}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Assign Shift — {assignModal?.empName}</DialogTitle>
            <DialogDescription>
              {assignModal ? format(weekDays[assignModal.dayIndex], "EEEE, dd MMM yyyy") : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <Select value={selectedShiftId} onValueChange={setSelectedShiftId}>
              <SelectTrigger className="h-10 text-xs">
                <SelectValue placeholder="Choose shift template" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="off">Day Off / Unscheduled</SelectItem>
                {activeShifts.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} ({s.startTime} – {s.endTime}) {s.isNightShift ? "· Night" : "· Day"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {conflictWarning && (
              <div className="rounded-xl border border-amber-500/40 bg-[#FFFBEB] dark:bg-amber-500/15 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>Shift Rule Conflict Detected</span>
                </div>
                <ul className="list-disc pl-5 text-[11px] text-amber-900/90 dark:text-amber-200/90 space-y-1">
                  {conflictWarning.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAssignModal(null)}>Cancel</Button>
            <Button
              size="sm"
              onClick={handleSaveAssignment}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Clock className="size-3.5 mr-1.5" />
              {conflictWarning ? "Override & Save Shift" : "Save Shift"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </HzSectionCard>
  );
}
