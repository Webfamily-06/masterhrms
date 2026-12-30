"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Layers,
  AlertTriangle,
  Archive,
  Trash2,
  Flag,
  Plus,
  ArrowRight,
  StickyNote,
  Calendar,
  Receipt,
  ExternalLink,
  Pencil,
  FileText,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  COLOR_PALETTE,
  formatShortDate,
  type WorkspaceProject,
  type ProjectTaskItem,
  type ProjectTabKey,
} from "../types";

interface OverviewTabProps {
  project: WorkspaceProject;
  tasks: ProjectTaskItem[];
  milestones: any[];
  portalMode?: "tenant" | "hr" | "employee";
  canEditProject: boolean;
  canDeleteProject: boolean;
  canCreateMilestone: boolean;
  onNavigateTab: (tab: ProjectTabKey) => void;
  onUpdateDueDate?: (dueDate: string) => void;
  onArchiveProject: () => void;
  onMoveToTrash: () => void;
}

export function OverviewTab({
  project,
  tasks,
  milestones,
  portalMode = "tenant",
  canEditProject,
  canDeleteProject,
  canCreateMilestone,
  onNavigateTab,
  onUpdateDueDate,
  onArchiveProject,
  onMoveToTrash,
}: OverviewTabProps) {
  const queryClient = useQueryClient();
  const [newMilestone, setNewMilestone] = useState("");
  const [newMilestoneDate, setNewMilestoneDate] = useState("");
  const [newMilestoneCost, setNewMilestoneCost] = useState("");
  const [editingMilestone, setEditingMilestone] = useState<any | null>(null);
  const [milestoneEditForm, setMilestoneEditForm] = useState({ title: "", dueDate: "", cost: "", status: "pending" });
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");

  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [projectForm, setProjectForm] = useState({
    name: project.name || "",
    description: project.description || "",
    clientName: project.clientName || "",
    status: project.status || "in_progress",
    priority: project.priority || "medium",
    healthStatus: project.healthStatus || "on_track",
    budget: String(project.budget ?? 0),
    hourlyRate: String(project.hourlyRate ?? 0),
    startDate: project.startDate || "",
    dueDate: project.dueDate || "",
    color: project.color || "#0d6efd",
  });

  const openEditProjectModal = () => {
    setProjectForm({
      name: project.name || "",
      description: project.description || "",
      clientName: project.clientName || "",
      status: project.status || "in_progress",
      priority: project.priority || "medium",
      healthStatus: project.healthStatus || "on_track",
      budget: String(project.budget ?? 0),
      hourlyRate: String(project.hourlyRate ?? 0),
      startDate: project.startDate ? String(project.startDate).slice(0, 10) : "",
      dueDate: project.dueDate ? String(project.dueDate).slice(0, 10) : "",
      color: project.color || "#0d6efd",
    });
    setEditProjectOpen(true);
  };

  const { data: projectNotes = [] } = useQuery<any[]>({
    queryKey: ["project-linked-notes", project.id],
    queryFn: async () => {
      const res: any = await api.get(
        `/notes?sourceModule=project&sourceId=${encodeURIComponent(project.id)}`
      );
      const raw = res?.data?.data || res?.data || res || [];
      return Array.isArray(raw) ? raw : [];
    },
    enabled: Boolean(project.id),
  });

  // Wave FS-5: Deterministic real-data Project Health Score, 7-day sparkline & workload hints
  const { data: healthMetrics } = useQuery<any>({
    queryKey: ["project-health-metrics", project.id],
    queryFn: async () => {
      try {
        const res: any = await api.get(`/projects/${project.id}/health`);
        return res?.data ?? res ?? null;
      } catch {
        return null;
      }
    },
    enabled: Boolean(project.id),
    staleTime: 30_000,
  });

  const updateProjectMutation = useMutation({
    mutationFn: async () => {
      await api.patch(`/projects/${project.id}/meta`, {
        name: projectForm.name.trim(),
        description: projectForm.description,
        color: projectForm.color,
        clientName: projectForm.clientName || null,
        status: projectForm.status,
        startDate: projectForm.startDate || null,
        dueDate: projectForm.dueDate || null,
      });
      await api.patch(`/projects/${project.id}/health`, {
        healthStatus: projectForm.healthStatus,
        priority: projectForm.priority,
        budget: Number(projectForm.budget || 0),
        hourlyRate: Number(projectForm.hourlyRate || 0),
        clientName: projectForm.clientName || null,
      });
    },
    onSuccess: () => {
      toast.success("Project settings updated");
      setEditProjectOpen(false);
      queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", project.id] });
      queryClient.invalidateQueries({ queryKey: ["projects-workspace-directory"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to update project"),
  });

  const generateTimesheetInvoiceMutation = useMutation({
    mutationFn: async () => api.post(`/projects/${project.id}/generate-invoice`, {}),
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      toast.success(payload.message || "Generated invoice from approved timesheets");
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to generate invoice"),
  });

  const addNoteMutation = useMutation({
    mutationFn: async () =>
      api.post("/notes", {
        title: noteTitle.trim(),
        content: noteContent.trim(),
        tag: "project",
        sourceModule: "project",
        sourceId: project.id,
        sourceTitle: project.name,
        visibility: "project_team",
      }),
    onSuccess: () => {
      toast.success("Note saved & synced to Notes workspace");
      setNoteTitle("");
      setNoteContent("");
      queryClient.invalidateQueries({ queryKey: ["project-linked-notes", project.id] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save note");
    },
  });

  const deleteNoteMutation = useMutation({
    mutationFn: async (noteId: string) => api.delete(`/notes/${noteId}`),
    onSuccess: () => {
      toast.success("Note removed");
      queryClient.invalidateQueries({ queryKey: ["project-linked-notes", project.id] });
    },
  });

  const addMilestoneMutation = useMutation({
    mutationFn: async () =>
      api.post(`/projects/${project.id}/milestones`, {
        title: newMilestone.trim(),
        dueDate: newMilestoneDate || undefined,
        cost: newMilestoneCost ? Number(newMilestoneCost) : 0,
      }),
    onSuccess: () => {
      toast.success("Milestone added & synced to Calendar");
      setNewMilestone("");
      setNewMilestoneDate("");
      setNewMilestoneCost("");
      queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", project.id] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to add milestone");
    },
  });

  const updateMilestoneMutation = useMutation({
    mutationFn: async () =>
      api.patch(`/projects/${project.id}/milestones/${editingMilestone.id}`, {
        title: milestoneEditForm.title.trim(),
        dueDate: milestoneEditForm.dueDate || null,
        cost: Number(milestoneEditForm.cost || 0),
        status: milestoneEditForm.status,
      }),
    onSuccess: () => {
      toast.success("Milestone updated");
      setEditingMilestone(null);
      queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", project.id] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to update milestone"),
  });

  const deleteMilestoneMutation = useMutation({
    mutationFn: async (mid: string) => api.delete(`/projects/${project.id}/milestones/${mid}`),
    onSuccess: () => {
      toast.success("Milestone deleted");
      queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", project.id] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to delete milestone"),
  });

  const billMilestoneMutation = useMutation({
    mutationFn: async (m: any) =>
      api.post(`/projects/${project.id}/milestones/${m.id}/create-invoice`, {
        amount: Number(m.cost || project.budget || 0),
      }),
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      toast.success(payload.message || "Invoice created in Finance");
      queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", project.id] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create invoice");
    },
  });

  const toggleMilestoneMutation = useMutation({
    mutationFn: async (m: any) =>
      api.patch(`/projects/${project.id}/milestones/${m.id}`, {
        status: m.status === "completed" ? "pending" : "completed",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", project.id] });
    },
  });

  const totalTasks = tasks.length;
  const todoTasks = tasks.filter((t) => t.status === "todo").length;
  const inProgressTasks = tasks.filter((t) => t.status === "in_progress").length;
  const doneTasks = tasks.filter((t) => t.status === "done" || t.status === "completed").length;
  const overdueTasks = tasks.filter(
    (t) => t.status !== "done" && t.status !== "completed" && t.dueDate && new Date(t.dueDate).getTime() < Date.now()
  ).length;

  return (
    <div className="space-y-6" data-testid="project-tab-overview">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border/80 rounded-2xl shadow-2xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Tasks</p>
              <p className="text-2xl font-bold mt-1 text-foreground tabular-nums">{totalTasks}</p>
            </div>
            <div className="size-10 rounded-xl bg-slate-500/10 text-slate-600 flex items-center justify-center">
              <Layers className="size-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/80 rounded-2xl shadow-2xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">In Progress</p>
              <p className="text-2xl font-bold mt-1 text-amber-600 tabular-nums">{inProgressTasks}</p>
            </div>
            <div className="size-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <Clock className="size-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/80 rounded-2xl shadow-2xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Completed</p>
              <p className="text-2xl font-bold mt-1 text-emerald-600 tabular-nums">{doneTasks}</p>
            </div>
            <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="size-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/80 rounded-2xl shadow-2xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Budget ({project.hourlyRate ? `${formatSystemAmount(project.hourlyRate)}/hr` : "INR"})</p>
              <p className="text-xl font-bold mt-1 text-primary tabular-nums">
                {formatSystemAmount(Number(project.budget || 0))}
              </p>
              {overdueTasks > 0 && (
                <p className="text-[11px] font-medium text-rose-600 mt-0.5 flex items-center gap-1">
                  <AlertTriangle className="size-3" /> {overdueTasks} overdue
                </p>
              )}
            </div>
            <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Receipt className="size-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Wave FS-5: Deterministic Project Health & 7-Bar Delivery Pulse */}
      {healthMetrics && typeof healthMetrics.score === "number" && (
        <Card className="border-border/80 rounded-2xl shadow-2xs" data-testid="project-health-score-card">
          <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className={`size-14 rounded-2xl flex flex-col items-center justify-center font-bold tabular-nums border ${
                  healthMetrics.status === "off_track"
                    ? "bg-rose-500/10 text-rose-600 border-rose-500/30"
                    : healthMetrics.status === "at_risk"
                      ? "bg-amber-500/10 text-amber-600 border-amber-500/30"
                      : "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                }`}
              >
                <span className="text-lg leading-none">{healthMetrics.score}</span>
                <span className="text-[10px] font-medium opacity-75">/100</span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">Live Project Health Score</p>
                  <Badge variant="outline" className="text-[10px] uppercase">
                    {String(healthMetrics.status || "on_track").replace("_", " ")}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Overdue: <strong className="tabular-nums">{healthMetrics.kpis?.overdueTasks ?? 0}</strong> ·
                  Blocked: <strong className="tabular-nums">{healthMetrics.kpis?.blockedTasks ?? 0}</strong> ·
                  Overloaded: <strong className="tabular-nums">{healthMetrics.kpis?.overloadedMembers ?? 0}</strong> ·
                  Open Risks: <strong className="tabular-nums">{healthMetrics.kpis?.openRisks ?? 0}</strong>
                </p>
              </div>
            </div>

            {Array.isArray(healthMetrics.dailyVelocity) && healthMetrics.dailyVelocity.length > 0 && (
              <div className="flex items-end gap-2 h-14 px-2">
                {(() => {
                  const maxVal = Math.max(
                    1,
                    ...healthMetrics.dailyVelocity.map((d: any) => Math.max(d.completed || 0, d.updated || 0))
                  );
                  return healthMetrics.dailyVelocity.map((d: any) => {
                    const count = Math.max(d.completed || 0, d.updated || 0);
                    const pct = Math.max(16, Math.round((count / maxVal) * 100));
                    return (
                      <div key={d.date} className="flex flex-col items-center gap-1 w-7" title={`${d.date}: ${d.completed} completed, ${d.updated} updated`}>
                        <div className="w-4 h-9 bg-muted/60 rounded-sm flex items-end overflow-hidden">
                          <div
                            className={`w-full rounded-sm ${d.completed > 0 ? "bg-emerald-600" : "bg-primary/50"}`}
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground">{d.label}</span>
                      </div>
                    );
                  });
                })()}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main Split: Summary & Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 border-border/80 rounded-2xl shadow-2xs">
          <CardHeader className="pb-3 flex flex-row items-center justify-between flex-wrap gap-2">
            <CardTitle className="text-base font-semibold">Project Brief &amp; Delivery Health</CardTitle>
            <div className="flex items-center gap-2 flex-wrap">
              {canEditProject && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid="btn-edit-project"
                  onClick={openEditProjectModal}
                  className="h-8 text-xs gap-1.5 rounded-lg"
                >
                  <Pencil className="size-3.5" />
                  Edit Project
                </Button>
              )}
              {canEditProject && portalMode !== "employee" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={generateTimesheetInvoiceMutation.isPending}
                  onClick={() => generateTimesheetInvoiceMutation.mutate()}
                  className="h-8 text-xs gap-1.5 rounded-lg"
                >
                  <FileText className="size-3.5 text-primary" />
                  {generateTimesheetInvoiceMutation.isPending ? "Billing..." : "Bill Timesheets"}
                </Button>
              )}
              {canEditProject && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    api
                      .post(`/projects/${project.id}/save-as-template`, { name: `${project.name} Blueprint` })
                      .then(() => toast.success("Saved as reusable Blueprint Template (/projects/templates)"))
                      .catch(() => toast.error("Failed to save template"));
                  }}
                  className="h-8 text-xs gap-1.5 rounded-lg"
                >
                  <i className="ph ph-copy text-sm" />
                  Save Blueprint
                </Button>
              )}
              {canEditProject && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onArchiveProject}
                  className="h-8 text-xs gap-1.5 rounded-lg"
                >
                  <Archive className="size-3.5" />
                  Archive
                </Button>
              )}
              {canDeleteProject && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onMoveToTrash}
                  className="h-8 text-xs gap-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10"
                >
                  <Trash2 className="size-3.5" />
                  Delete
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              {project.description ||
                "Coordinate sprints, client deliverables, discussions, files, and team access permissions inside this project workspace."}
            </p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-muted-foreground">Overall Completion ({todoTasks} To Do)</span>
                <span className="font-semibold text-foreground">{project.progress}%</span>
              </div>
              <Progress value={project.progress} className="h-2" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-border/60 text-xs">
              <div>
                <p className="text-muted-foreground">Client / Owner</p>
                <p className="font-semibold mt-0.5">{project.clientName || "Internal Team"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Start Date</p>
                <p className="font-semibold mt-0.5">{formatShortDate(project.startDate)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Target Due Date (Calendar Sync)</p>
                {canEditProject && onUpdateDueDate ? (
                  <DatePickerInput
                    value={project.dueDate || ""}
                    onChange={(e) => onUpdateDueDate(e.target.value)}
                    className="mt-0.5 h-7 rounded-md border border-border/70 bg-background px-2 text-xs font-semibold text-foreground"
                  />
                ) : (
                  <p className="font-semibold mt-0.5">{formatShortDate(project.dueDate)}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                type="button"
                size="sm"
                onClick={() => onNavigateTab("tasks")}
                className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl gap-1.5"
              >
                Open Tasks Board
                <ArrowRight className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onNavigateTab("discussions")}
                className="rounded-xl"
              >
                View Discussions
              </Button>
              <Link href={portalMode === "employee" ? "/me/calendar" : "/calendar"}>
                <Button type="button" size="sm" variant="outline" className="rounded-xl gap-1.5">
                  <Calendar className="size-3.5 text-primary" />
                  Calendar Deadlines
                </Button>
              </Link>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onNavigateTab("files")}
                className="rounded-xl"
              >
                Browse Files
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onNavigateTab("risks")}
                className="rounded-xl"
              >
                RAID Log
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Milestones Card */}
        <Card className="border-border/80 rounded-2xl shadow-2xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Flag className="size-4 text-primary" />
              Milestones
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {milestones.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3">No milestones defined yet.</p>
            ) : (
              <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                {milestones.map((m: any) => {
                  const isInvoiced = Boolean(m.invoicedAt || m.saleId);
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-border/70 bg-muted/20 hover:bg-muted/40 transition-colors"
                    >
                      <div
                        onClick={() => canCreateMilestone && toggleMilestoneMutation.mutate(m)}
                        className="min-w-0 flex-1 cursor-pointer"
                      >
                        <p className="text-xs font-semibold truncate">{m.title}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                          {m.dueDate ? formatShortDate(m.dueDate) : "No due date"}
                          {Number(m.cost || 0) > 0 ? ` • ${formatSystemAmount(Number(m.cost))}` : ""}
                        </p>
                        {m.clientApprovalStatus && m.clientApprovalStatus !== "pending" && (
                          <span className="inline-block text-[10px] font-semibold text-primary capitalize mt-0.5">
                            Client: {String(m.clientApprovalStatus).replace(/_/g, " ")}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {canEditProject && Number(m.cost || project.budget || 0) > 0 && portalMode !== "employee" && (
                          isInvoiced ? (
                            <Badge variant="soft" className="text-[9px]">Invoiced</Badge>
                          ) : (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              disabled={billMilestoneMutation.isPending}
                              onClick={() => billMilestoneMutation.mutate(m)}
                              title="Generate Finance Invoice from Milestone"
                              className="h-6 px-2 text-[10px] gap-1"
                            >
                              <Receipt className="size-3" />
                              Bill
                            </Button>
                          )
                        )}
                        <Badge
                          onClick={() => canCreateMilestone && toggleMilestoneMutation.mutate(m)}
                          variant={m.status === "completed" ? "success" : "warning"}
                          className="text-[10px] shrink-0 cursor-pointer"
                        >
                          {m.status === "completed" ? "Done" : "Pending"}
                        </Badge>
                        {canEditProject && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMilestone(m);
                                setMilestoneEditForm({
                                  title: m.title || "",
                                  dueDate: m.dueDate ? String(m.dueDate).slice(0, 10) : "",
                                  cost: String(m.cost ?? 0),
                                  status: m.status || "pending",
                                });
                              }}
                              className="size-6 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                              title="Edit milestone"
                            >
                              <Pencil className="size-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMilestoneMutation.mutate(m.id)}
                              className="size-6 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                              title="Delete milestone"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {canCreateMilestone && (
              <div className="pt-2 border-t border-border/60 space-y-2">
                <Input
                  value={newMilestone}
                  onChange={(e) => setNewMilestone(e.target.value)}
                  placeholder="New milestone title..."
                  className="h-8 text-xs"
                />
                <div className="flex gap-2">
                  <DatePickerInput
                    value={newMilestoneDate}
                    onChange={(e) => setNewMilestoneDate(e.target.value)}
                    className="h-8 text-xs flex-1"
                  />
                  <Input
                    type="number"
                    min="0"
                    value={newMilestoneCost}
                    onChange={(e) => setNewMilestoneCost(e.target.value)}
                    placeholder="Cost (₹)"
                    className="h-8 text-xs w-24"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!newMilestone.trim() || addMilestoneMutation.isPending}
                    onClick={() => addMilestoneMutation.mutate()}
                    className="h-8 px-2.5"
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Shared Project Notes Card (RBAC-guarded mutations) */}
      <Card className="border-border/80 rounded-2xl shadow-2xs" data-testid="project-linked-notes-card">
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <StickyNote className="size-4 text-primary" />
              Project Notes
              <Badge variant="soft" className="text-[10px]">
                Synced to Notes Workspace
              </Badge>
            </CardTitle>
          </div>
          <Link href={portalMode === "employee" ? "/me/notes" : "/notes"}>
            <Button type="button" variant="outline" size="xs" className="gap-1 text-xs">
              Open My Notes
              <ExternalLink className="size-3" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {canEditProject && (
            <div className="space-y-2 border border-border/70 rounded-xl p-3 bg-muted/20">
              <Input
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title..."
                className="h-8 text-xs bg-card"
              />
              <Textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Capture meeting takeaways, decisions, or links..."
                rows={3}
                className="text-xs bg-card resize-none"
              />
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!noteTitle.trim() || addNoteMutation.isPending}
                onClick={() => addNoteMutation.mutate()}
                className="w-full h-8 text-xs gap-1.5"
              >
                <Plus className="size-3.5" />
                Add Project Note
              </Button>
            </div>
          )}

          <div className={`${canEditProject ? "lg:col-span-2" : "lg:col-span-3"} grid grid-cols-1 sm:grid-cols-2 gap-3`}>
            {projectNotes.length === 0 ? (
              <div className="sm:col-span-2 flex items-center justify-center py-6 text-xs text-muted-foreground border border-dashed border-border/70 rounded-xl">
                No project notes yet.
              </div>
            ) : (
              projectNotes.map((n: any) => (
                <div
                  key={n.id}
                  className="border border-border/70 rounded-xl p-3 bg-card flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground line-clamp-1">{n.title}</p>
                      {canEditProject && (
                        <button
                          type="button"
                          onClick={() => deleteNoteMutation.mutate(n.id)}
                          className="text-muted-foreground hover:text-rose-600 cursor-pointer shrink-0"
                          title="Delete note"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground whitespace-pre-line line-clamp-3">
                      {n.content || "No details"}
                    </p>
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {formatShortDate(n.updatedAt || n.createdAt)}
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Edit Project Modal */}
      <Dialog open={editProjectOpen} onOpenChange={setEditProjectOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Edit Project Settings</DialogTitle>
            <DialogDescription>Update budget, hourly rate, client, delivery health, and dates.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <label className="font-medium text-muted-foreground block mb-1">Project Name *</label>
              <Input
                value={projectForm.name}
                onChange={(e) => setProjectForm((s) => ({ ...s, name: e.target.value }))}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <label className="font-medium text-muted-foreground block mb-1">Description</label>
              <Textarea
                value={projectForm.description}
                onChange={(e) => setProjectForm((s) => ({ ...s, description: e.target.value }))}
                rows={3}
                className="text-xs resize-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Client Name</label>
                <Input
                  value={projectForm.clientName}
                  onChange={(e) => setProjectForm((s) => ({ ...s, clientName: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Health Status</label>
                <select
                  value={projectForm.healthStatus}
                  onChange={(e) => setProjectForm((s) => ({ ...s, healthStatus: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-xs"
                >
                  <option value="on_track">On Track</option>
                  <option value="at_risk">At Risk</option>
                  <option value="off_track">Off Track</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Budget (₹ INR)</label>
                <Input
                  type="number"
                  min="0"
                  value={projectForm.budget}
                  onChange={(e) => setProjectForm((s) => ({ ...s, budget: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Hourly Rate (₹/hr)</label>
                <Input
                  type="number"
                  min="0"
                  value={projectForm.hourlyRate}
                  onChange={(e) => setProjectForm((s) => ({ ...s, hourlyRate: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Start Date</label>
                <DatePickerInput
                  value={projectForm.startDate}
                  onChange={(e) => setProjectForm((s) => ({ ...s, startDate: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Target Due Date</label>
                <DatePickerInput
                  value={projectForm.dueDate}
                  onChange={(e) => setProjectForm((s) => ({ ...s, dueDate: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="font-medium text-muted-foreground block mb-1.5">Color Marker</label>
              <div className="flex items-center gap-2">
                {COLOR_PALETTE.map((clr) => (
                  <button
                    key={clr}
                    type="button"
                    onClick={() => setProjectForm((s) => ({ ...s, color: clr }))}
                    className={`size-6 rounded-full border-2 cursor-pointer ${
                      projectForm.color === clr ? "border-foreground scale-110" : "border-transparent"
                    }`}
                    style={{ backgroundColor: clr }}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditProjectOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!projectForm.name.trim() || updateProjectMutation.isPending}
              onClick={() => updateProjectMutation.mutate()}
            >
              {updateProjectMutation.isPending ? "Saving..." : "Save Project"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Milestone Modal */}
      <Dialog open={Boolean(editingMilestone)} onOpenChange={(o) => !o && setEditingMilestone(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Edit Milestone</DialogTitle>
            <DialogDescription>Update deliverable title, target date, cost, or status.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <label className="font-medium text-muted-foreground block mb-1">Title *</label>
              <Input
                value={milestoneEditForm.title}
                onChange={(e) => setMilestoneEditForm((s) => ({ ...s, title: e.target.value }))}
                className="h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Due Date</label>
                <DatePickerInput
                  value={milestoneEditForm.dueDate}
                  onChange={(e) => setMilestoneEditForm((s) => ({ ...s, dueDate: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Billing Value (₹)</label>
                <Input
                  type="number"
                  min="0"
                  value={milestoneEditForm.cost}
                  onChange={(e) => setMilestoneEditForm((s) => ({ ...s, cost: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditingMilestone(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!milestoneEditForm.title.trim() || updateMilestoneMutation.isPending}
              onClick={() => updateMilestoneMutation.mutate()}
            >
              Save Milestone
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
