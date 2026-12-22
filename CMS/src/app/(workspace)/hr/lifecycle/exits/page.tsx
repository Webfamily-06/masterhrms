'use client';

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Laptop,
  Plus,
  Trash2,
  UserCheck,
} from "lucide-react";
import { EmptyState } from "@/components/system-states/empty-state";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


const PostFnfDrawer = dynamic(() => import("../_tabs/post-fnf-drawer"), { ssr: false });

const DELETABLE_STATUSES = new Set(["draft", "pending", "withdrawn", "rejected", "cancelled"]);

function groupChecklistsByDepartment(checklists: any[]) {
  const map = new Map<string, any[]>();
  for (const item of checklists || []) {
    const dept = String(item.department || "General");
    const list = map.get(dept) || [];
    list.push(item);
    map.set(dept, list);
  }
  return Array.from(map.entries()).map(([department, items]) => ({
    department,
    items,
    total: items.length,
    completed: items.filter((i: any) => i.isCompleted).length,
  }));
}

export default function HrExitsPage() {
  const queryClient = useQueryClient();
  const [activeExitId, setActiveExitId] = useState<string | null>(null);
  const [postFnfTarget, setPostFnfTarget] = useState<{
    exitId: string;
    exitCode: string;
    employeeName: string;
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [newTaskDept, setNewTaskDept] = useState("IT");
  const [newTaskTitle, setNewTaskTitle] = useState("");

  const { data: exitsRaw = [], isLoading } = useQuery({
    queryKey: ["hr-lifecycle-exits", statusFilter],
    queryFn: async () => {
      const qs = statusFilter !== "all" ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res: any = await api.get(`/hr/lifecycle/exits${qs}`);
      const list = res?.data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const exits: any[] = Array.isArray(exitsRaw) ? exitsRaw : [];

  const filteredExits = useMemo(() => {
    if (!searchQuery.trim()) return exits;
    const q = searchQuery.toLowerCase();
    return exits.filter((e: any) => {
      const name = `${e.employee?.firstName || ""} ${e.employee?.lastName || ""}`.toLowerCase();
      return (
        name.includes(q) ||
        String(e.exitCode || "").toLowerCase().includes(q) ||
        String(e.employee?.employeeCode || "").toLowerCase().includes(q) ||
        String(e.employee?.department?.name || "").toLowerCase().includes(q)
      );
    });
  }, [exits, searchQuery]);

  const activeExit = useMemo(
    () => (activeExitId ? exits.find((e: any) => e.id === activeExitId) ?? null : null),
    [exits, activeExitId]
  );

  const groupedActiveChecklists = useMemo(
    () => groupChecklistsByDepartment(activeExit?.checklists || []),
    [activeExit]
  );

  const { data: fnfPreview, isLoading: isFnfLoading } = useQuery<any>({
    queryKey: ["hr-lifecycle-exit-fnf-preview", activeExit?.id],
    enabled: Boolean(activeExit?.id),
    queryFn: async () => {
      const res: any = await api.get(`/hr/lifecycle/exits/${activeExit.id}/fnf-preview`);
      return res?.data || res || null;
    },
  });

  const toggleChecklistMutation = useMutation({
    mutationFn: async ({ exitId, itemId, isCompleted }: { exitId: string; itemId: string; isCompleted: boolean }) =>
      api.put(`/hr/lifecycle/exits/${exitId}/checklist/${itemId}`, { isCompleted }),
    onMutate: async ({ exitId, itemId, isCompleted }) => {
      await queryClient.cancelQueries({ queryKey: ["hr-lifecycle-exits"] });
      const previous = queryClient.getQueryData<any[]>(["hr-lifecycle-exits", statusFilter]);
      queryClient.setQueryData<any[]>(["hr-lifecycle-exits", statusFilter], (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((exit) =>
          exit.id !== exitId
            ? exit
            : {
                ...exit,
                checklists: (exit.checklists || []).map((item: any) =>
                  item.id === itemId
                    ? { ...item, isCompleted, completedAt: isCompleted ? new Date().toISOString() : null }
                    : item
                ),
              }
        );
      });
      return { previous };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-lifecycle-exits"] });
      toast.success("Clearance sign-off saved & employee notified.");
    },
    onError: (err: any, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["hr-lifecycle-exits", statusFilter], context.previous);
      }
      toast.error(err?.response?.data?.error || err?.message || "Failed to update clearance item.");
    },
  });

  const addChecklistMutation = useMutation({
    mutationFn: async ({ exitId, department, title }: { exitId: string; department: string; title: string }) =>
      api.post(`/hr/lifecycle/exits/${exitId}/checklist`, { department, title }),
    onSuccess: () => {
      setNewTaskTitle("");
      queryClient.invalidateQueries({ queryKey: ["hr-lifecycle-exits"] });
      toast.success("Clearance task added.");
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add clearance task."),
  });

  const finalizeMutation = useMutation({
    mutationFn: async (id: string) => api.put(`/hr/lifecycle/exits/${id}/finalize`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-lifecycle-exits"] });
      toast.success("Employee exit finalized. Access deactivated.");
      setActiveExitId(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to finalize exit.");
    },
  });

  const deleteExitMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/lifecycle/exits/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-lifecycle-exits"] });
      toast.success("Unfinalized exit record deleted.");
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete exit record."),
  });

  const totalUnreturnedAssets = exits.reduce((acc, e) => acc + Number(e.unreturnedAssetsCount || 0), 0);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Unified Exit Hub & Department Clearances"
        description="Canonical EmployeeExit workbench with department-grouped No-Dues clearances, live asset return gating, statutory gratuity preview, and 1-click F&F handoff."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/hr/lifecycle/notice-period">
              <Button variant="outline" size="sm">Notice Tracker</Button>
            </Link>
            <Link href="/hr/payroll/people?tab=increments-fnf">
              <Button variant="primary" size="sm" className="gap-1.5">
                Launch F&amp;F Settlement
                <ArrowUpRight className="size-3.5" />
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Exit Cases" value={String(exits.length)} icon={UserCheck} description="Canonical EmployeeExit records" />
        <StatCard
          title="Clearances In Progress"
          value={String(exits.filter((e: any) => !["completed", "withdrawn", "cancelled"].includes(String(e.status))).length)}
          icon={Clock}
          description="Pending department sign-offs"
        />
        <StatCard
          title="Unreturned Assets"
          value={String(totalUnreturnedAssets)}
          icon={Laptop}
          description="Live active custody blockers"
        />
        <StatCard
          title="Finalized & Deactivated"
          value={String(exits.filter((e: any) => e.status === "completed").length)}
          icon={CheckCircle2}
          description="Closed employee offboardings"
        />
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border/80">
        <Input
          placeholder="Search employee, exit code, or department..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-9 text-xs sm:w-80"
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 text-xs w-48">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="serving_notice">Serving Notice</SelectItem>
            <SelectItem value="clearance_pending">Clearance Pending</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="withdrawn">Withdrawn</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Exit Case &amp; No-Dues Clearance Matrix</CardTitle>
          <CardDescription className="text-xs">
            Department sign-offs sync live to the employee portal (`/me/lifecycle/exit`) and gate final deactivation.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Case &amp; Employee</TableHead>
                <TableHead>Exit Type &amp; LWD</TableHead>
                <TableHead>Department No-Dues Progress</TableHead>
                <TableHead>Unreturned Assets</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground text-xs">
                    Loading canonical exit cases...
                  </TableCell>
                </TableRow>
              ) : filteredExits.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    <EmptyState compact title="No exit cases match your filters." description="" className="my-0 border-0 rounded-none bg-transparent" />
                  </TableCell>
                </TableRow>
              ) : (
                filteredExits.map((e: any) => {
                  const checklists = Array.isArray(e.checklists) ? e.checklists : [];
                  const totalTasks = checklists.length;
                  const completedTasks = checklists.filter((c: any) => c.isCompleted).length;
                  const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
                  const byDept: any[] = e.clearanceSummary?.byDepartment || groupChecklistsByDepartment(checklists);
                  const unreturnedCount = Number(e.unreturnedAssetsCount || 0);
                  const canDelete = DELETABLE_STATUSES.has(String(e.status || "").toLowerCase());

                  return (
                    <TableRow key={e.id}>
                      <TableCell>
                        <div className="font-semibold text-xs text-primary tabular-nums">{e.exitCode}</div>
                        <div className="font-medium text-sm">
                          {e.employee?.firstName} {e.employee?.lastName}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {e.employee?.employeeCode} · {e.employee?.department?.name || "General"}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="capitalize mb-1">
                          {e.exitType}
                        </Badge>
                        <div className="font-medium tabular-nums">
                          LWD: {e.lastWorkingDay ? new Date(e.lastWorkingDay).toLocaleDateString() : "—"}
                        </div>
                      </TableCell>
                      <TableCell>
                        {totalTasks === 0 ? (
                          <span className="text-xs text-amber-600 font-medium">0 tasks (blocked)</span>
                        ) : (
                          <div className="space-y-1.5 min-w-[200px]">
                            <div className="flex items-center gap-2">
                              <div className="w-24 bg-muted rounded-full h-2 overflow-hidden">
                                <div className="bg-primary h-full rounded-full transition-all" style={{ width: `${progressPct}%` }} />
                              </div>
                              <span className="text-xs font-semibold tabular-nums">
                                {completedTasks}/{totalTasks} ({progressPct}%)
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {byDept.map((d: any) => (
                                <Badge
                                  key={d.department}
                                  variant="outline"
                                  className={
                                    d.completed === d.total && d.total > 0
                                      ? "text-[10px] bg-emerald-500/10 text-emerald-700 border-emerald-500/30"
                                      : "text-[10px] text-muted-foreground"
                                  }
                                >
                                  {d.department}: {d.completed}/{d.total}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {unreturnedCount > 0 ? (
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/30 gap-1 text-xs">
                            <AlertTriangle className="size-3" />
                            {unreturnedCount} Pending Return
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 border-emerald-500/30 text-xs">
                            0 Assets Clear
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={e.status === "completed" ? "default" : "secondary"} className="capitalize text-xs">
                          {String(e.status || "").replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <Button variant="outline" size="sm" onClick={() => setActiveExitId(e.id)}>
                            No-Dues
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setPostFnfTarget({
                                exitId: e.id,
                                exitCode: e.exitCode,
                                employeeName: `${e.employee?.firstName || ""} ${e.employee?.lastName || ""}`.trim(),
                              })
                            }
                          >
                            Post-F&amp;F
                          </Button>
                          <Link href={`/hr/payroll/people?tab=increments-fnf&employeeId=${encodeURIComponent(e.employeeId || "")}&exitId=${encodeURIComponent(e.id)}`}>
                            <Button variant="outline" size="sm" className="gap-1 text-primary border-primary/30">
                              F&amp;F
                              <ArrowUpRight className="size-3" />
                            </Button>
                          </Link>
                          {canDelete && (
                            <Button aria-label="Delete draft/withdrawn exit"
                              variant="ghost"
                              size="icon"
                              className="size-8 text-rose-600"
                              title="Delete draft/withdrawn exit"
                              onClick={async () => {
                                if (await confirmAction(`Delete unfinalized exit ${e.exitCode}?`)) {
                                  deleteExitMutation.mutate(e.id);
                                }
                              }}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Department-Grouped Clearance Checklist Modal */}
      <Dialog open={!!activeExit} onOpenChange={(open) => !open && setActiveExitId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Department No-Dues Clearance — {activeExit?.exitCode}</DialogTitle>
            <DialogDescription>
              {activeExit?.employee?.firstName} {activeExit?.employee?.lastName} ({activeExit?.employee?.employeeCode}) · LWD:{" "}
              {activeExit?.lastWorkingDay ? new Date(activeExit.lastWorkingDay).toLocaleDateString() : "—"}
            </DialogDescription>
          </DialogHeader>
          {activeExit && (
            <div className="space-y-4 py-2 max-h-[65vh] overflow-y-auto pr-1">
              {/* Live Unreturned Assets Gate Banner */}
              {Number(activeExit.unreturnedAssetsCount || 0) > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs space-y-1">
                  <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="size-4" />
                    {activeExit.unreturnedAssetsCount} Unreturned Asset(s) Blocking Finalization
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(activeExit.unreturnedAssets || []).map((a: any) => (
                      <Badge key={a.id} variant="outline" className="text-[10px] bg-background">
                        {a.assetTag} — {a.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Statutory Gratuity & F&F Preview */}
              <div className="rounded-lg border border-border/80 bg-muted/30 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    Statutory Gratuity &amp; 50% Wage Base Preview
                  </span>
                  <Link href={`/hr/payroll/people?tab=increments-fnf&employeeId=${encodeURIComponent(activeExit.employeeId || "")}&exitId=${encodeURIComponent(activeExit.id)}`}>
                    <Button size="xs" variant="outline" className="gap-1">
                      Launch F&amp;F Settlement <ArrowUpRight className="size-3" />
                    </Button>
                  </Link>
                </div>
                {isFnfLoading ? (
                  <p className="text-xs text-muted-foreground">Computing statutory wage base and gratuity...</p>
                ) : fnfPreview?.gratuity ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground block">Tenure</span>
                      <span className="font-semibold">{fnfPreview.gratuity.proRataYears} yr(s)</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">50% Wage Base</span>
                      <span className="font-semibold tabular-nums">
                        ₹{Number(fnfPreview.wageCompliance?.computedStatutoryWages || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Gratuity</span>
                      <span className="font-semibold text-emerald-600 tabular-nums">
                        ₹{Number(fnfPreview.gratuity.payableGratuityAmount || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Monthly CTC</span>
                      <span className="font-semibold tabular-nums">
                        ₹{Number(activeExit.currentMonthlySalary || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Statutory preview unavailable.</p>
                )}
              </div>

              {/* Department-Grouped Checklists */}
              {groupedActiveChecklists.length === 0 ? (
                <p className="text-xs text-muted-foreground">No clearance items configured yet. Add one below.</p>
              ) : (
                <div className="space-y-3">
                  {groupedActiveChecklists.map((group) => (
                    <div key={group.department} className="rounded-lg border border-border/80 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                          {group.department} Department
                        </span>
                        <Badge
                          variant={group.completed === group.total ? "default" : "secondary"}
                          className="text-[10px]"
                        >
                          {group.completed}/{group.total} Cleared
                        </Badge>
                      </div>
                      <div className="space-y-2">
                        {group.items.map((item: any) => (
                          <div
                            key={item.id}
                            className="flex items-start gap-3 p-2.5 rounded-md bg-muted/30 hover:bg-muted/50 transition-colors"
                          >
                            <Checkbox
                              checked={item.isCompleted}
                              onCheckedChange={(checked) =>
                                toggleChecklistMutation.mutate({
                                  exitId: activeExit.id,
                                  itemId: item.id,
                                  isCompleted: !!checked,
                                })
                              }
                            />
                            <div className="flex-1">
                              <span className="text-xs font-medium block">{item.title}</span>
                              {item.completedAt && (
                                <span className="text-[10px] text-muted-foreground">
                                  Signed off by {item.completedBy || "HR Admin"} on {new Date(item.completedAt).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add custom checklist item */}
              {activeExit.status !== "completed" && (
                <div className="flex items-center gap-2 pt-2 border-t">
                  <Select value={newTaskDept} onValueChange={setNewTaskDept}>
                    <SelectTrigger className="h-8 text-xs w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="IT">IT</SelectItem>
                      <SelectItem value="Finance">Finance</SelectItem>
                      <SelectItem value="HR">HR</SelectItem>
                      <SelectItem value="Admin">Admin</SelectItem>
                      <SelectItem value="Assets">Assets</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add custom No-Dues clearance task..."
                    className="h-8 text-xs flex-1"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={addChecklistMutation.isPending || !newTaskTitle.trim()}
                    onClick={() =>
                      addChecklistMutation.mutate({
                        exitId: activeExit.id,
                        department: newTaskDept,
                        title: newTaskTitle.trim(),
                      })
                    }
                    className="h-8 gap-1 text-xs"
                  >
                    <Plus className="size-3.5" /> Add
                  </Button>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="flex justify-between items-center sm:justify-between">
            {activeExit && activeExit.status !== "completed" && (
              <Button
                variant="destructive"
                size="sm"
                onClick={async () => {
                  if (await confirmAction(`Finalize exit ${activeExit.exitCode} and deactivate user access?`)) {
                    finalizeMutation.mutate(activeExit.id);
                  }
                }}
                disabled={finalizeMutation.isPending}
              >
                {finalizeMutation.isPending ? "Finalizing..." : "Finalize & Deactivate"}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setActiveExitId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {postFnfTarget && (
        <PostFnfDrawer
          exitId={postFnfTarget.exitId}
          exitCode={postFnfTarget.exitCode}
          employeeName={postFnfTarget.employeeName}
          open={Boolean(postFnfTarget)}
          onOpenChange={(open) => !open && setPostFnfTarget(null)}
        />
      )}
    </div>
  );
}
