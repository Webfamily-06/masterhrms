'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useMemo, useState } from "react";
import { Link } from "@/src/lib/router-compat";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { differenceInCalendarDays, format } from "date-fns";
import { EmptyState } from "@/components/system-states/empty-state";
import { AlertTriangle, ArrowUpRight, Laptop, ShieldCheck } from "lucide-react";

function groupByDepartment(checklists: any[]) {
  const map = new Map<string, any[]>();
  for (const c of checklists || []) {
    const dept = String(c.department || "General");
    const list = map.get(dept) || [];
    list.push(c);
    map.set(dept, list);
  }
  return Array.from(map.entries()).map(([department, items]) => ({
    department,
    items,
    total: items.length,
    completed: items.filter((i: any) => i.isCompleted).length,
  }));
}

export default function HrNoticePeriodTrackerPage() {
  const qc = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedExitId, setSelectedExitId] = useState<string | null>(null);

  // Form State
  const [employeeId, setEmployeeId] = useState("");
  const [resignationDate, setResignationDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [noticePeriodDays, setNoticePeriodDays] = useState(60);
  const [reason, setReason] = useState("");

  const calculatedLastWorkingDay = (() => {
    try {
      const d = new Date(resignationDate);
      d.setDate(d.getDate() + Number(noticePeriodDays));
      return d.toISOString().split("T")[0];
    } catch {
      return "";
    }
  })();

  // M-P1-19: Unified onto canonical /api/v1/hr/lifecycle/exits (backed by EmployeeExit)
  const { data: exitsResponse = [], isLoading: exitsLoading } = useQuery({
    queryKey: ["hr-lifecycle-exits", "notice-tracker", statusFilter],
    queryFn: async () => {
      try {
        const qs = statusFilter !== "all" ? `?status=${encodeURIComponent(statusFilter)}` : "";
        const res: any = await api.get(`/hr/lifecycle/exits${qs}`);
        const list = res?.data ?? res;
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
  });

  const exits: any[] = Array.isArray(exitsResponse) ? exitsResponse : [];

  const selectedExit = useMemo(
    () => (selectedExitId ? exits.find((e: any) => e.id === selectedExitId) ?? null : null),
    [exits, selectedExitId]
  );

  const selectedDeptGroups = useMemo(
    () => groupByDepartment(selectedExit?.checklists || []),
    [selectedExit]
  );

  const { data: employeesData = [] } = useQuery({
    queryKey: ["employees-list-mini-notice"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/employees?limit=150");
        return res?.data || res?.employees || (Array.isArray(res) ? res : []);
      } catch {
        return [];
      }
    },
  });
  const employees: any[] = Array.isArray(employeesData) ? employeesData : [];

  // Register Notice directly onto canonical EmployeeExit via /hr/lifecycle/resignations (auto-seeds clearances!)
  const createExitMut = useMutation({
    mutationFn: async (payload: any) => api.post("/hr/lifecycle/resignations", payload),
    onSuccess: () => {
      toast.success("Notice period registered on canonical Exit Hub with No-Dues clearances seeded!");
      qc.invalidateQueries({ queryKey: ["hr-lifecycle-exits"] });
      setIsAddModalOpen(false);
      setReason("");
      setEmployeeId("");
    },
    onError: (err: any) => toast.error(err?.message || "Failed to register notice period."),
  });

  // Canonical No-Dues Checklist Toggle (syncs to Employee Portal & sends Notification)
  const toggleChecklistMut = useMutation({
    mutationFn: async ({ exitId, itemId, isCompleted }: { exitId: string; itemId: string; isCompleted: boolean }) =>
      api.put(`/hr/lifecycle/exits/${exitId}/checklist/${itemId}`, { isCompleted }),
    onSuccess: () => {
      toast.success("Department clearance updated & synced.");
      qc.invalidateQueries({ queryKey: ["hr-lifecycle-exits"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update clearance item."),
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || !resignationDate || !reason.trim()) {
      toast.error("Please fill in all required fields.");
      return;
    }
    createExitMut.mutate({
      employeeId,
      resignationDate,
      lastWorkingDay: calculatedLastWorkingDay,
      noticePeriodDays: Number(noticePeriodDays),
      noticePeriodLabel: `${noticePeriodDays} days`,
      reason: reason.trim(),
      status: "serving_notice",
    });
  };

  const filteredExits = exits.filter((exit: any) => {
    if (!searchTerm.trim()) return true;
    const s = searchTerm.toLowerCase();
    const name = `${exit.employee?.firstName || ""} ${exit.employee?.lastName || ""}`.toLowerCase();
    return (
      name.includes(s) ||
      String(exit.exitCode || "").toLowerCase().includes(s) ||
      String(exit.employee?.employeeCode || "").toLowerCase().includes(s)
    );
  });

  const activeNoticeCount = exits.filter((e) => e.status === "serving_notice" || e.status === "pending").length;
  const unreturnedAssetsTotal = exits.reduce((sum, e) => sum + Number(e.unreturnedAssetsCount || 0), 0);
  const completedCount = exits.filter((e) => e.status === "completed" || e.status === "fnf_settled").length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Notice Period & Offboarding Tracker"
        description="Unified with canonical EmployeeExit records — monitor served vs remaining notice days, department No-Dues progress, unreturned assets, and 1-click F&F settlement."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/hr/lifecycle/exits">
              <Button variant="outline" size="sm" className="gap-1.5 h-8 font-semibold text-xs">
                <ShieldCheck className="size-3.5" />
                Exit Hub
              </Button>
            </Link>
            <Link href="/hr/payroll/people?tab=increments-fnf">
              <Button variant="outline" size="sm" className="gap-1.5 h-8 font-semibold text-xs">
                Launch F&amp;F Settlement
                <ArrowUpRight className="size-3.5" />
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsAddModalOpen(true)}
              className="gap-1.5 h-8 font-semibold text-xs"
            >
              Register Notice
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 space-y-2">
            <span className="text-xs text-muted-foreground font-semibold">Serving Notice</span>
            <h3 className="text-2xl font-bold text-amber-600">{activeNoticeCount} Staff</h3>
            <p className="text-[11px] text-muted-foreground">Active contractual notice period</p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 space-y-2">
            <span className="text-xs text-muted-foreground font-semibold flex items-center gap-1.5">
              <Laptop className="size-3.5 text-sky-600" /> Unreturned Assets
            </span>
            <h3 className="text-2xl font-bold text-sky-600">{unreturnedAssetsTotal} Item(s)</h3>
            <p className="text-[11px] text-muted-foreground">Live asset custody across exiting employees</p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 space-y-2">
            <span className="text-xs text-muted-foreground font-semibold">Finalized Exits</span>
            <h3 className="text-2xl font-bold text-emerald-600">{completedCount} Exited</h3>
            <p className="text-[11px] text-muted-foreground">Completed clearance &amp; offboarding</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border/80">
        <Input
          placeholder="Search employee, ID, or exit code..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="h-9 text-xs sm:w-80"
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 text-xs w-44">
            <SelectValue placeholder="All Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="serving_notice">Serving Notice</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="clearance_pending">Clearance Pending</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="text-xs">Exit ID &amp; Employee</TableHead>
                <TableHead className="text-xs">Notice Timeline</TableHead>
                <TableHead className="text-xs">No-Dues Clearance</TableHead>
                <TableHead className="text-xs">Unreturned Assets</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {exitsLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-xs text-muted-foreground">
                    Loading canonical notice period records...
                  </TableCell>
                </TableRow>
              ) : filteredExits.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-xs text-muted-foreground">
                    <EmptyState compact title="No notice period records found." description="" className="my-0 border-0 rounded-none bg-transparent" />
                  </TableCell>
                </TableRow>
              ) : (
                filteredExits.map((exit: any) => {
                  const emp = exit.employee || {};
                  const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || "Staff Member";
                  const resDate = new Date(exit.resignationDate || Date.now());
                  const lwd = new Date(exit.lastWorkingDay || Date.now());
                  const totalDays = Math.max(1, Number(exit.noticePeriodDays) || 60);
                  const elapsedDays = Math.max(0, differenceInCalendarDays(new Date(), resDate));
                  const progressPct = Math.min(100, Math.round((elapsedDays / totalDays) * 100));
                  const remainingDays = Math.max(0, differenceInCalendarDays(lwd, new Date()));

                  const summary = exit.clearanceSummary || {
                    total: (exit.checklists || []).length,
                    completed: (exit.checklists || []).filter((c: any) => c.isCompleted).length,
                    progressPct: 0,
                  };
                  const unreturned = Number(exit.unreturnedAssetsCount || 0);

                  return (
                    <TableRow key={exit.id} className="hover:bg-muted/40 text-xs">
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Avatar className="size-8 border">
                            <AvatarFallback className="text-[10px] font-bold bg-primary/10 text-primary">
                              {emp.firstName?.[0] || "E"}{emp.lastName?.[0] || "M"}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <span className="font-bold text-primary block tabular-nums">{exit.exitCode}</span>
                            <span className="font-semibold text-foreground block">{fullName}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {emp.employeeCode || "EMP"} · {emp.department?.name || "General"}
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="min-w-[175px]">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] font-medium">
                            <span>LWD: {exit.lastWorkingDay ? format(lwd, "dd MMM yyyy") : "—"}</span>
                            <span className="text-muted-foreground">{remainingDays}d left</span>
                          </div>
                          <Progress value={progressPct} className="h-1.5" />
                          <span className="text-[10px] text-muted-foreground block">
                            {elapsedDays} of {totalDays} days served
                          </span>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="font-semibold tabular-nums">
                          {summary.completed}/{summary.total} cleared ({summary.progressPct}%)
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {(summary.byDepartment || []).map((d: any) => (
                            <Badge key={d.department} variant="outline" className="text-[10px]">
                              {d.department}: {d.completed}/{d.total}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>

                      <TableCell>
                        {unreturned > 0 ? (
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/30 gap-1 text-[10px]">
                            <AlertTriangle className="size-3" /> {unreturned} Pending
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 border-emerald-500/30 text-[10px]">
                            0 Clear
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-bold capitalize",
                            exit.status === "completed" && "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
                            exit.status === "serving_notice" && "bg-amber-500/10 text-amber-600 border-amber-500/30"
                          )}
                        >
                          {String(exit.status || "serving_notice").replace(/_/g, " ")}
                        </Badge>
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="xs" variant="outline" onClick={() => setSelectedExitId(exit.id)}>
                            Clearances
                          </Button>
                          <Link href={`/hr/payroll/people?tab=increments-fnf&employeeId=${encodeURIComponent(exit.employeeId || "")}&exitId=${encodeURIComponent(exit.id)}`}>
                            <Button size="xs" variant="outline" className="gap-1 text-primary border-primary/30">
                              F&amp;F <ArrowUpRight className="size-3" />
                            </Button>
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Dialog: Register Notice Period */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Register Employee Notice Period</DialogTitle>
            <DialogDescription className="text-xs">
              Creates a canonical EmployeeExit record and automatically seeds departmental No-Dues clearances.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Employee *</Label>
              <Select value={employeeId} onValueChange={setEmployeeId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select Resigning Employee" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((emp: any) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.firstName} {emp.lastName} ({emp.employeeCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Resignation Date *</Label>
                <DatePickerInput
                  value={resignationDate}
                  onChange={(e) => setResignationDate(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Notice Duration (Days)</Label>
                <Input
                  type="number"
                  min={0}
                  max={180}
                  value={noticePeriodDays}
                  onChange={(e) => setNoticePeriodDays(Number(e.target.value))}
                  className="h-9 text-xs"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Calculated Last Working Day</Label>
              <DatePickerInput value={calculatedLastWorkingDay} disabled className="h-9 text-xs bg-muted/50" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Reason *</Label>
              <Textarea
                placeholder="Career growth, relocation, higher education..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="text-xs min-h-[80px]"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAddModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={createExitMut.isPending}>
                {createExitMut.isPending ? "Saving..." : "Register Notice"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Live Department-Grouped Clearances */}
      <Dialog open={!!selectedExit} onOpenChange={(open) => !open && setSelectedExitId(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Department No-Dues Clearance — {selectedExit?.exitCode}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {selectedExit?.employee?.firstName} {selectedExit?.employee?.lastName} ({selectedExit?.employee?.employeeCode})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 max-h-[60vh] overflow-y-auto">
            {Number(selectedExit?.unreturnedAssetsCount || 0) > 0 && (
              <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">
                <strong>{selectedExit.unreturnedAssetsCount} unreturned asset(s):</strong>{" "}
                {(selectedExit.unreturnedAssets || []).map((a: any) => a.assetTag).join(", ")}
              </div>
            )}
            {selectedDeptGroups.length === 0 ? (
              <p className="text-xs text-muted-foreground">No clearance items configured for this exit.</p>
            ) : (
              selectedDeptGroups.map((group) => (
                <div key={group.department} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase">{group.department}</span>
                    <Badge variant={group.completed === group.total ? "default" : "secondary"} className="text-[10px]">
                      {group.completed}/{group.total}
                    </Badge>
                  </div>
                  {group.items.map((item: any) => (
                    <div key={item.id} className="flex items-start gap-2.5 text-xs">
                      <Checkbox
                        checked={item.isCompleted}
                        onCheckedChange={(checked) =>
                          toggleChecklistMut.mutate({
                            exitId: selectedExit.id,
                            itemId: item.id,
                            isCompleted: !!checked,
                          })
                        }
                      />
                      <span className={item.isCompleted ? "line-through text-muted-foreground" : "text-foreground"}>
                        {item.title}
                      </span>
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
          <DialogFooter className="flex justify-between sm:justify-between">
            <Link href={`/hr/payroll/people?tab=increments-fnf&employeeId=${encodeURIComponent(selectedExit?.employeeId || "")}&exitId=${encodeURIComponent(selectedExit?.id || "")}`}>
              <Button size="sm" variant="primary" className="gap-1">
                Launch F&amp;F Settlement <ArrowUpRight className="size-3.5" />
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={() => setSelectedExitId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
