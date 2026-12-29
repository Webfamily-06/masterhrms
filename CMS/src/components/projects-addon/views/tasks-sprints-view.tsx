"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Plus, Play, CheckCircle2, ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AnimatedApexChart } from "@/components/ui/animated-chart";
import type { ProjectSprintItem, ProjectTaskItem } from "../types";

interface TasksSprintsViewProps {
  projectId: string;
  tasks: ProjectTaskItem[];
  canEditTask: boolean;
  onOpenTask: (task: ProjectTaskItem) => void;
  onAssignSprint: (taskId: string, sprintId: string | null) => Promise<void>;
}

export function TasksSprintsView({
  projectId,
  tasks,
  canEditTask,
  onOpenTask,
  onAssignSprint,
}: TasksSprintsViewProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [velocityTarget, setVelocityTarget] = useState("20");

  const [selectedSprintId, setSelectedSprintId] = useState<string | null>(null);

  const { data: sprints = [], isLoading: sprintsLoading } = useQuery<ProjectSprintItem[]>({
    queryKey: ["project-sprints", projectId],
    queryFn: async () => {
      const res: any = await api.get(`/projects/${projectId}/sprints`);
      const payload = res?.data || res || {};
      return Array.isArray(payload?.sprints) ? payload.sprints : [];
    },
  });

  const invalidateSprints = () => {
    queryClient.invalidateQueries({ queryKey: ["project-sprints", projectId] });
    queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", projectId] });
  };

  const createSprintMutation = useMutation({
    mutationFn: async () =>
      api.post(`/projects/${projectId}/sprints`, {
        name: name.trim(),
        goal: goal.trim(),
        startDate,
        endDate,
        velocityTarget: Number(velocityTarget || 0),
      }),
    onSuccess: () => {
      setName("");
      setGoal("");
      toast.success("Sprint created and synced to Calendar");
      invalidateSprints();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to create sprint"),
  });

  const startSprintMutation = useMutation({
    mutationFn: async (sid: string) => api.post(`/projects/${projectId}/sprints/${sid}/start`, {}),
    onSuccess: () => {
      toast.success("Sprint started");
      invalidateSprints();
    },
  });

  const completeSprintMutation = useMutation({
    mutationFn: async (sid: string) => api.post(`/projects/${projectId}/sprints/${sid}/complete`, {}),
    onSuccess: () => {
      toast.success("Sprint completed; unfinished tasks moved to Backlog");
      invalidateSprints();
    },
  });

  const activeSprint = useMemo(() => {
    if (selectedSprintId) {
      const picked = sprints.find((s) => s.id === selectedSprintId);
      if (picked) return picked;
    }
    return sprints.find((s) => s.status === "active") || sprints.find((s) => s.status === "planning") || sprints[0] || null;
  }, [selectedSprintId, sprints]);

  const backlogTasks = useMemo(() => tasks.filter((t) => !t.sprintId), [tasks]);

  const burndownOptions = useMemo(() => {
    const sprintTasks = activeSprint ? tasks.filter((t) => t.sprintId === activeSprint.id) : [];
    const totalPts = Math.max(
      1,
      sprintTasks.reduce((s, t) => s + Number(t.storyPoints || 1), 0) || activeSprint?.totalPoints || 10
    );
    const startMs = activeSprint?.startDate ? new Date(activeSprint.startDate).getTime() : Date.now() - 7 * 86_400_000;
    const endMs = activeSprint?.endDate ? new Date(activeSprint.endDate).getTime() : startMs + 14 * 86_400_000;
    const checkpoints = 5;
    const categories: string[] = [];
    const ideal: number[] = [];
    const actual: number[] = [];

    for (let i = 0; i < checkpoints; i++) {
      const ratio = i / (checkpoints - 1);
      const dt = new Date(startMs + ratio * Math.max(86_400_000, endMs - startMs));
      categories.push(dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" }));
      ideal.push(Math.round(totalPts * (1 - ratio)));
      const burnedByCheckpoint = sprintTasks
        .filter((t) => (t.status === "done" || t.status === "completed") && t.closedAt && new Date(t.closedAt).getTime() <= dt.getTime())
        .reduce((s, t) => s + Number(t.storyPoints || 1), 0);
      if (dt.getTime() <= Date.now() || i === 0) {
        actual.push(Math.max(0, totalPts - burnedByCheckpoint));
      }
    }

    return {
      series: [
        { name: "Ideal Burndown (Pts)", data: ideal },
        { name: "Actual Remaining (Pts)", data: actual },
      ],
      options: {
        chart: { toolbar: { show: false }, fontFamily: "inherit" },
        colors: ["#94a3b8", "#0d6efd"],
        stroke: { curve: "smooth" as const, width: [2, 3], dashArray: [4, 0] },
        xaxis: { categories },
        yaxis: { title: { text: "Story Points" }, min: 0 },
        legend: { position: "top" as const },
      },
    };
  }, [activeSprint, tasks]);

  return (
    <div className="space-y-6" data-testid="tasks-sprints-view">
      {/* Create Sprint + Active Burndown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <i className="ph ph-kanban text-primary" />
              Sprint Planning & Cycles
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {canEditTask && (
              <div className="space-y-2 p-3 rounded-xl border border-border/70 bg-muted/20">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Sprint name (e.g. Sprint 14 - API Hardening)..."
                  className="h-9 text-xs bg-card"
                />
                <Input
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Sprint goal..."
                  className="h-8 text-xs bg-card"
                />
                <div className="grid grid-cols-3 gap-2">
                  <DatePickerInput
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-8 text-xs bg-card"
                  />
                  <DatePickerInput
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-8 text-xs bg-card"
                  />
                  <Input
                    type="number"
                    min="0"
                    value={velocityTarget}
                    onChange={(e) => setVelocityTarget(e.target.value)}
                    placeholder="Pts"
                    className="h-8 text-xs bg-card"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={!name.trim() || createSprintMutation.isPending}
                  onClick={() => createSprintMutation.mutate()}
                  className="w-full h-8 text-xs gap-1.5"
                >
                  <Plus className="size-3.5" />
                  Create Sprint Cycle
                </Button>
              </div>
            )}

            <div className="space-y-2 max-h-[220px] overflow-y-auto">
              {sprints.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3 text-center">
                  No sprints created yet. Plan a 2-week sprint above to groom backlog items.
                </p>
              ) : (
                sprints.map((sp) => (
                  <div
                    key={sp.id}
                    onClick={() => setSelectedSprintId(sp.id)}
                    className={`p-2.5 rounded-xl border bg-card flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      activeSprint?.id === sp.id ? "border-primary/60 bg-primary/5" : "border-border/70"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold truncate">{sp.name}</span>
                        <Badge
                          variant="outline"
                          className={
                            sp.status === "active"
                              ? "text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                              : sp.status === "completed"
                                ? "text-[10px] bg-slate-500/10 text-slate-600 border-slate-500/20"
                                : "text-[10px] bg-amber-500/10 text-amber-600 border-amber-500/20"
                          }
                        >
                          {sp.status}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {sp.doneCount}/{sp.taskCount} tasks &bull; {sp.completedPoints}/{sp.totalPoints} pts
                      </div>
                    </div>
                    {canEditTask && sp.status !== "completed" && (
                      <div className="flex items-center gap-1 shrink-0">
                        {sp.status === "planning" && (
                          <Button
                            type="button"
                            size="xs"
                            variant="primary"
                            onClick={() => startSprintMutation.mutate(sp.id)}
                            className="h-7 text-[11px] gap-1"
                          >
                            <Play className="size-3" />
                            Start
                          </Button>
                        )}
                        {sp.status === "active" && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => completeSprintMutation.mutate(sp.id)}
                            className="h-7 text-[11px] gap-1 border-emerald-500/30 text-emerald-700"
                          >
                            <CheckCircle2 className="size-3" />
                            Complete
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <i className="ph ph-chart-line-down text-primary" />
                Sprint Burndown Telemetry
              </span>
              {activeSprint && (
                <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
                  {activeSprint.name} ({activeSprint.completedPoints}/{activeSprint.totalPoints} pts)
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AnimatedApexChart
              isLoading={sprintsLoading}
              options={burndownOptions.options}
              series={burndownOptions.series}
              type="line"
              height={230}
            />
          </CardContent>
        </Card>
      </div>

      {/* Sprint Columns vs Backlog Grooming */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              {activeSprint ? `Active Sprint: ${activeSprint.name}` : "Current Sprint Queue"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[340px] overflow-y-auto">
            {activeSprint ? (
              tasks
                .filter((t) => t.sprintId === activeSprint.id)
                .map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-xl border border-border/70 bg-muted/20 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenTask(t)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono text-primary font-semibold">{t.taskKey}</span>
                        <span className="text-xs font-medium truncate">{t.title}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {t.status} &bull; {t.storyPoints || 0} pts &bull; {t.assignee}
                      </div>
                    </button>
                    {canEditTask && (
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => onAssignSprint(t.id, null)}
                        className="h-7 text-[11px] text-muted-foreground"
                      >
                        To Backlog
                      </Button>
                    )}
                  </div>
                ))
            ) : (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Create or activate a sprint to pull tasks from Backlog.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              Project Backlog ({backlogTasks.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[340px] overflow-y-auto">
            {backlogTasks.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">Backlog is empty.</p>
            ) : (
              backlogTasks.map((t) => (
                <div
                  key={t.id}
                  className="p-2.5 rounded-xl border border-border/70 bg-card flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onOpenTask(t)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-muted-foreground">{t.taskKey}</span>
                      <span className="text-xs font-medium truncate">{t.title}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {t.priority} &bull; {t.storyPoints || 0} pts
                    </div>
                  </button>
                  {canEditTask && activeSprint && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => onAssignSprint(t.id, activeSprint.id)}
                      className="h-7 text-[11px] gap-1 shrink-0"
                    >
                      Add to Sprint
                      <ArrowRight className="size-3" />
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
