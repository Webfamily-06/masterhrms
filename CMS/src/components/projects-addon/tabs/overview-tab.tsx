"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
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
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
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
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");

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

  const billMilestoneMutation = useMutation({
    mutationFn: async (m: any) =>
      api.post(`/projects/${project.id}/milestones/${m.id}/create-invoice`, {
        amount: Number(m.cost || project.budget || 0),
      }),
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      toast.success(payload.message || "Invoice created in Finance");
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
  const doneTasks = tasks.filter((t) => t.status === "done").length;
  const overdueTasks = tasks.filter(
    (t) => t.status !== "done" && t.dueDate && new Date(t.dueDate).getTime() < Date.now()
  ).length;

  return (
    <div className="space-y-6" data-testid="project-tab-overview">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border/80 rounded-2xl shadow-2xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Tasks</p>
              <p className="text-2xl font-bold mt-1 text-foreground">{totalTasks}</p>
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
              <p className="text-2xl font-bold mt-1 text-amber-600">{inProgressTasks}</p>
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
              <p className="text-2xl font-bold mt-1 text-emerald-600">{doneTasks}</p>
            </div>
            <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="size-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/80 rounded-2xl shadow-2xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Overdue</p>
              <p className="text-2xl font-bold mt-1 text-rose-600">{overdueTasks}</p>
            </div>
            <div className="size-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="size-5" />
            </div>
          </CardContent>
        </Card>
      </div>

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
                  <input
                    type="date"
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
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-xl gap-1.5"
                >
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
              <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                {milestones.map((m: any) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-border/70 bg-muted/20 hover:bg-muted/40 transition-colors"
                  >
                    <div
                      onClick={() => canCreateMilestone && toggleMilestoneMutation.mutate(m)}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="text-xs font-semibold truncate">{m.title}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {m.dueDate ? formatShortDate(m.dueDate) : "No due date"}
                        {Number(m.cost || 0) > 0 ? ` • Cost: ${Number(m.cost).toLocaleString()}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canEditProject && Number(m.cost || project.budget || 0) > 0 && portalMode !== "employee" && (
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
                      )}
                      <Badge
                        onClick={() => canCreateMilestone && toggleMilestoneMutation.mutate(m)}
                        variant={m.status === "completed" ? "success" : "warning"}
                        className="text-[10px] shrink-0 cursor-pointer"
                      >
                        {m.status === "completed" ? "Done" : "Pending"}
                      </Badge>
                    </div>
                  </div>
                ))}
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
                  <Input
                    type="date"
                    value={newMilestoneDate}
                    onChange={(e) => setNewMilestoneDate(e.target.value)}
                    className="h-8 text-xs flex-1"
                  />
                  <Input
                    type="number"
                    min="0"
                    value={newMilestoneCost}
                    onChange={(e) => setNewMilestoneCost(e.target.value)}
                    placeholder="Cost"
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

      {/* Shared Project Notes Card (Synced live with /notes & /me/notes) */}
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
              placeholder="Capture meeting takeaways, decisions, or links (shared with project team & visible in /notes)..."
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

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {projectNotes.length === 0 ? (
              <div className="sm:col-span-2 flex items-center justify-center py-6 text-xs text-muted-foreground border border-dashed border-border/70 rounded-xl">
                No project notes yet. Any note added here syncs directly to your Notes app.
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
                      <button
                        type="button"
                        onClick={() => deleteNoteMutation.mutate(n.id)}
                        className="text-muted-foreground hover:text-rose-600 cursor-pointer shrink-0"
                        title="Delete note"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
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
    </div>
  );
}
