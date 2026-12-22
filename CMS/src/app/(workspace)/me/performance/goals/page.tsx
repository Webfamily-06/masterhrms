"use client";

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { format } from "date-fns";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Target, Search, TrendingUp, Eye, RefreshCw, User } from "lucide-react";

function formatCleanDate(val?: string | null): string {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy");
}

function formatGoalStatus(status?: string): string {
  return String(status || "in_progress")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function MePerformanceGoalsPage() {
  const queryClient = useQueryClient();
  const { data: profile } = useCurrentProfile();
  const [search, setSearch] = useState("");
  const [selectedGoal, setSelectedGoal] = useState<any | null>(null);
  const [progressInput, setProgressInput] = useState<string>("0");

  const { data: goals = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-performance-goals"],
    queryFn: async () => {
      const res: any = await api.get("/api/me/performance/goals");
      return unwrapArray<any>(res);
    },
  });

  const updateProgressMutation = useMutation({
    mutationFn: async ({ goalId, progress }: { goalId: string; progress: number }) =>
      api.patch(`/api/hr/performance/goals/${goalId}/progress`, { progress }),
    onSuccess: () => {
      toast.success("Goal progress updated");
      setSelectedGoal(null);
      queryClient.invalidateQueries({ queryKey: ["me-performance-goals"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update goal progress");
    },
  });

  const selfOwnerName =
    (profile as any)?.fullName ||
    `${(profile as any)?.firstName || ""} ${(profile as any)?.lastName || ""}`.trim() ||
    (profile as any)?.name ||
    "Me";

  const enrichedGoals = useMemo(() => {
    return goals.map((g: any) => {
      const ownerName =
        g.ownerName ||
        (g.owner
          ? `${g.owner.firstName || ""} ${g.owner.lastName || ""}`.trim() || g.owner.fullName
          : null) ||
        (g.employee
          ? `${g.employee.firstName || ""} ${g.employee.lastName || ""}`.trim()
          : null) ||
        selfOwnerName;

      const goalTypeLabel =
        g.goalType?.name ||
        (typeof g.goalType === "string" && g.goalType.trim() ? g.goalType : null) ||
        g.category ||
        g.cycle?.name ||
        "OKR Objective";

      const progressPct = Math.max(
        0,
        Math.min(100, Math.round(Number(g.progress ?? g.progressPercent ?? g.completionRate ?? 0)))
      );

      return {
        ...g,
        resolvedOwner: ownerName,
        resolvedGoalType: goalTypeLabel,
        resolvedProgress: progressPct,
        resolvedStartDate: formatCleanDate(g.startDate || g.cycle?.startDate),
        resolvedEndDate: formatCleanDate(g.endDate || g.dueDate || g.cycle?.endDate),
      };
    });
  }, [goals, selfOwnerName]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return enrichedGoals;
    return enrichedGoals.filter(
      (g: any) =>
        String(g.title || "").toLowerCase().includes(q) ||
        String(g.resolvedGoalType || "").toLowerCase().includes(q) ||
        String(g.resolvedOwner || "").toLowerCase().includes(q)
    );
  }, [enrichedGoals, search]);

  const avgProgress =
    enrichedGoals.length > 0
      ? Math.round(
          enrichedGoals.reduce((sum: number, g: any) => sum + g.resolvedProgress, 0) / enrichedGoals.length
        )
      : 0;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Goals & OKRs"
        description="Track your assigned objectives, key results, deadlines, and update progress checkpoints."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 text-xs gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Active Goals</p>
              <p className="text-2xl font-bold mt-0.5">{enrichedGoals.length}</p>
            </div>
            <Target className="size-6 text-primary/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Average Progress</p>
              <p className="text-2xl font-bold mt-0.5 text-emerald-600">{avgProgress}%</p>
            </div>
            <TrendingUp className="size-6 text-emerald-500/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Completed Goals</p>
              <p className="text-2xl font-bold mt-0.5">
                {enrichedGoals.filter((g: any) => g.resolvedProgress >= 100 || String(g.status).toLowerCase() === "completed").length}
              </p>
            </div>
            <User className="size-6 text-sky-500/80" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
          <div>
            <CardTitle className="text-base">Assigned Objectives ({filtered.length})</CardTitle>
            <CardDescription className="text-xs">
              Click &quot;Update&quot; on any goal to record your latest completion percentage.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search goals or type..."
              className="pl-9 h-9 text-xs"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading your goals...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No performance goals assigned yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Goal Title</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Goal Type</TableHead>
                    <TableHead>Timeline</TableHead>
                    <TableHead>Progress</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((g: any) => (
                    <TableRow key={g.id}>
                      <TableCell>
                        <div className="font-semibold text-sm text-foreground">{g.title}</div>
                        {g.description && (
                          <p className="text-xs text-muted-foreground max-w-xs truncate">{g.description}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-medium text-foreground">
                        {g.resolvedOwner}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {g.resolvedGoalType}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs tabular-nums text-muted-foreground">
                        {g.resolvedStartDate} – {g.resolvedEndDate}
                      </TableCell>
                      <TableCell className="min-w-[140px]">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                            <span>{g.resolvedProgress}%</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${g.resolvedProgress}%` }}
                            />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-xs">
                          {formatGoalStatus(g.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedGoal(g);
                            setProgressInput(String(g.resolvedProgress));
                          }}
                          className="h-8 text-xs gap-1"
                        >
                          <Eye className="size-3.5" />
                          Update
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selectedGoal)} onOpenChange={(o) => !o && setSelectedGoal(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle>{selectedGoal?.title}</DialogTitle>
            <DialogDescription>
              Owner: {selectedGoal?.resolvedOwner} · Type: {selectedGoal?.resolvedGoalType} ·{" "}
              {selectedGoal?.resolvedStartDate} – {selectedGoal?.resolvedEndDate}
            </DialogDescription>
          </DialogHeader>
          {selectedGoal && (
            <div className="space-y-4 py-2 text-xs">
              {selectedGoal.description && (
                <p className="text-muted-foreground leading-relaxed bg-muted/30 p-3 rounded-lg">
                  {selectedGoal.description}
                </p>
              )}

              {Array.isArray(selectedGoal.keyResults) && selectedGoal.keyResults.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-semibold text-foreground">Key Results ({selectedGoal.keyResults.length})</p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {selectedGoal.keyResults.map((kr: any) => (
                      <div key={kr.id} className="p-2.5 rounded-lg border border-border/70 flex items-center justify-between gap-2">
                        <span className="font-medium text-foreground">{kr.title}</span>
                        <Badge variant="outline" className="tabular-nums">
                          {Number(kr.currentValue || 0)} / {Number(kr.targetValue || 100)} {kr.unit || "%"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5 pt-2 border-t border-border/60">
                <Label className="text-xs font-semibold">Completion Progress (%)</Label>
                <div className="flex items-center gap-3">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={progressInput}
                    onChange={(e) => setProgressInput(e.target.value)}
                    className="h-9 text-xs w-28"
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Number(progressInput) || 0}
                    onChange={(e) => setProgressInput(e.target.value)}
                    className="flex-1 accent-primary"
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSelectedGoal(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={updateProgressMutation.isPending}
              onClick={() =>
                selectedGoal &&
                updateProgressMutation.mutate({
                  goalId: selectedGoal.id,
                  progress: Math.max(0, Math.min(100, Number(progressInput) || 0)),
                })
              }
            >
              {updateProgressMutation.isPending ? "Saving..." : "Save Progress"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
