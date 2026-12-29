"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  KpiGridSkeleton,
  LiveDataTransition,
  Skeleton,
  TableSkeleton,
} from "@/components/ui/skeleton";
import { EmptyState } from "@/components/system-states/empty-state";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  FolderKanban,
  Loader2,
  MessageSquareWarning,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

interface ClientProject {
  id: string;
  name: string;
  description?: string | null;
  status: string;
  priority?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  progress: number;
  clientName?: string | null;
  totalTasks: number;
  completedTasks: number;
  budget?: number | null;
  createdAt?: string | null;
}

interface ClientMilestone {
  id: string;
  title: string;
  description?: string | null;
  cost: number;
  status: string;
  dueDate?: string | null;
  completedAt?: string | null;
  clientApprovalStatus?: string | null;
  approvalStatus?: string | null;
  clientFeedback?: string | null;
  invoicedAt?: string | null;
}

const INR_FMT = {
  defaultCurrency: "INR",
  currencySymbol: "₹",
  showDecimals: false,
} as const;

function formatDateLabel(raw?: string | null): string {
  if (!raw) return "TBD";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function resolveApprovalState(m: ClientMilestone): "approved" | "changes_requested" | "pending" {
  const explicit = String(m.clientApprovalStatus || m.approvalStatus || "")
    .toLowerCase()
    .trim();
  if (explicit === "approved" || explicit === "signed_off") return "approved";
  if (explicit === "changes_requested" || explicit === "rejected" || explicit === "revision_requested") {
    return "changes_requested";
  }
  const st = String(m.status || "").toLowerCase();
  if (st === "completed" || st === "approved") return "approved";
  if (st === "changes_requested") return "changes_requested";
  return "pending";
}

function statusBadgeProps(status?: string | null): {
  label: string;
  className: string;
} {
  const s = String(status || "in_progress").toLowerCase();
  if (s === "completed" || s === "done") {
    return {
      label: "Completed",
      className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    };
  }
  if (s === "on_hold" || s === "paused") {
    return {
      label: "On Hold",
      className: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    };
  }
  if (s === "planning") {
    return {
      label: "Planning",
      className: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20",
    };
  }
  return {
    label: "In Progress",
    className: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
  };
}

export default function CustomerProjectsPortalPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  // Sign-off / Request Changes Dialog state
  const [signOffTarget, setSignOffTarget] = useState<{
    milestone: ClientMilestone;
    mode: "approve" | "request_changes";
  } | null>(null);
  const [feedbackText, setFeedbackText] = useState("");

  const {
    data: projects = [],
    isLoading: projectsLoading,
    isFetching: projectsFetching,
    refetch: refetchProjects,
  } = useQuery<ClientProject[]>({
    queryKey: ["client-my-projects"],
    queryFn: async () => {
      const res: any = await api.get("/api/client/my-projects");
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.projects)
          ? res.projects
          : Array.isArray(res?.data)
            ? res.data
            : [];
      return list.map((p: any) => ({
        id: String(p.id),
        name: String(p.name || "Untitled Project"),
        description: p.description || "",
        status: String(p.status || "in_progress"),
        priority: p.priority || "medium",
        startDate: p.startDate || null,
        dueDate: p.dueDate || p.endDate || null,
        progress: Number(p.progress ?? 0),
        clientName: p.clientName || null,
        totalTasks: Number(p.totalTasks ?? 0),
        completedTasks: Number(p.completedTasks ?? 0),
        budget: p.budget !== undefined && p.budget !== null ? Number(p.budget) : null,
        createdAt: p.createdAt || null,
      }));
    },
  });

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        String(p.description || "").toLowerCase().includes(q);
      const normStatus = String(p.status || "").toLowerCase();
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "completed" && (normStatus === "completed" || normStatus === "done")) ||
        (statusFilter === "active" && normStatus !== "completed" && normStatus !== "done" && normStatus !== "on_hold") ||
        (statusFilter === "on_hold" && normStatus === "on_hold");
      return matchesSearch && matchesStatus;
    });
  }, [projects, search, statusFilter]);

  useEffect(() => {
    if (filteredProjects.length === 0) {
      setSelectedProjectId(null);
      return;
    }
    if (!selectedProjectId || !filteredProjects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(filteredProjects[0].id);
    }
  }, [filteredProjects, selectedProjectId]);

  const activeProject = useMemo(
    () => filteredProjects.find((p) => p.id === selectedProjectId) || null,
    [filteredProjects, selectedProjectId]
  );

  const {
    data: milestones = [],
    isLoading: milestonesLoading,
    refetch: refetchMilestones,
  } = useQuery<ClientMilestone[]>({
    queryKey: ["client-project-milestones", activeProject?.id],
    enabled: Boolean(activeProject?.id),
    queryFn: async () => {
      if (!activeProject?.id) return [];
      const res: any = await api.get(`/api/client/my-projects/${activeProject.id}/milestones`);
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.milestones)
          ? res.milestones
          : Array.isArray(res?.data)
            ? res.data
            : [];
      return list.map((m: any) => ({
        id: String(m.id),
        title: String(m.title || "Milestone"),
        description: m.description || "",
        cost: Number(m.cost ?? 0),
        status: String(m.status || "pending"),
        dueDate: m.dueDate || null,
        completedAt: m.completedAt || null,
        clientApprovalStatus: m.clientApprovalStatus || m.approvalStatus || null,
        approvalStatus: m.approvalStatus || m.clientApprovalStatus || null,
        clientFeedback: m.clientFeedback || m.feedback || null,
        invoicedAt: m.invoicedAt || null,
      }));
    },
  });

  const signOffMutation = useMutation({
    mutationFn: async ({
      projectId,
      milestoneId,
      mode,
      comments,
    }: {
      projectId: string;
      milestoneId: string;
      mode: "approve" | "request_changes";
      comments: string;
    }) => {
      const payload = {
        action: mode,
        decision: mode === "approve" ? "approved" : "changes_requested",
        approvalStatus: mode === "approve" ? "approved" : "changes_requested",
        comments:
          mode === "request_changes"
            ? `[Changes Requested] ${comments.trim()}`
            : comments.trim() || undefined,
      };
      return api.post(
        `/api/client/my-projects/${projectId}/milestones/${milestoneId}/sign-off`,
        payload
      );
    },
    onSuccess: (_res, vars) => {
      toast.success(
        vars.mode === "approve"
          ? "Milestone approved and signed off."
          : "Change request submitted to the delivery team."
      );
      setSignOffTarget(null);
      setFeedbackText("");
      queryClient.invalidateQueries({ queryKey: ["client-my-projects"] });
      queryClient.invalidateQueries({
        queryKey: ["client-project-milestones", vars.projectId],
      });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.error || err?.message || "Could not submit milestone sign-off."
      );
    },
  });

  const stats = useMemo(() => {
    const total = projects.length;
    const completed = projects.filter((p) =>
      ["completed", "done"].includes(String(p.status || "").toLowerCase())
    ).length;
    const active = total - completed;
    const avgProgress =
      total > 0
        ? Math.round(projects.reduce((acc, p) => acc + Number(p.progress || 0), 0) / total)
        : 0;
    const totalTasks = projects.reduce((acc, p) => acc + Number(p.totalTasks || 0), 0);
    const doneTasks = projects.reduce((acc, p) => acc + Number(p.completedTasks || 0), 0);
    return { total, active, completed, avgProgress, totalTasks, doneTasks };
  }, [projects]);

  const activeMilestonesSummary = useMemo(() => {
    const totalValue = milestones.reduce((acc, m) => acc + Number(m.cost || 0), 0);
    const approvedCount = milestones.filter((m) => resolveApprovalState(m) === "approved").length;
    const pendingCount = milestones.filter((m) => resolveApprovalState(m) === "pending").length;
    return { totalValue, approvedCount, pendingCount };
  }, [milestones]);

  const openSignOffDialog = (milestone: ClientMilestone, mode: "approve" | "request_changes") => {
    setFeedbackText("");
    setSignOffTarget({ milestone, mode });
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Project Delivery Portal"
        description="Track your contracted projects, review deliverable progress, and sign off on completed milestones."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refetchProjects();
              if (activeProject?.id) refetchMilestones();
            }}
            className="gap-1.5"
          >
            <RefreshCw className={cn("size-3.5", projectsFetching && "animate-spin")} />
            Refresh
          </Button>
        }
      />

      {/* Portfolio Summary KPIs */}
      <LiveDataTransition isLoading={projectsLoading} skeleton={<KpiGridSkeleton count={4} />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Contracted Projects"
            value={stats.total}
            description={`${stats.active} active · ${stats.completed} completed`}
            icon={<FolderKanban className="size-5" />}
            variant="primary"
          />
          <StatCard
            label="Average Progress"
            value={`${stats.avgProgress}%`}
            description="Weighted across your engagements"
            icon={<TrendingUp className="size-5" />}
            variant="info"
          />
          <StatCard
            label="Tasks Delivered"
            value={`${stats.doneTasks} / ${stats.totalTasks}`}
            description="Completed project deliverables"
            icon={<CheckCircle2 className="size-5" />}
            variant="success"
          />
          <StatCard
            label="Selected Project Value"
            value={formatSystemAmount(activeMilestonesSummary.totalValue, INR_FMT)}
            description={
              activeProject
                ? `${activeMilestonesSummary.approvedCount} signed off · ${activeMilestonesSummary.pendingCount} pending`
                : "Select a project to inspect milestones"
            }
            icon={<ShieldCheck className="size-5" />}
            variant="warning"
          />
        </div>
      </LiveDataTransition>

      {/* Search & Status Filters */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your projects..."
              className="pl-9 h-9 text-xs"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-[180px] h-9 text-xs">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="active">Active &amp; In Progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="on_hold">On Hold</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Main Master-Detail Delivery Portal */}
      <LiveDataTransition
        isLoading={projectsLoading}
        skeleton={
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="rounded-xl border border-border/80 bg-card p-4 space-y-3"
                >
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              ))}
            </div>
            <div className="lg:col-span-7">
              <TableSkeleton rows={4} cols={4} />
            </div>
          </div>
        }
      >
        {filteredProjects.length === 0 ? (
          <EmptyState
            appearance="filled"
            accent="primary"
            backdrop="floor"
            illustration="pipelines"
            title="No Contracted Projects Found"
            description={
              search || statusFilter !== "all"
                ? "Try clearing your search or status filter to view all assigned projects."
                : "Your account does not have any active project deliveries linked yet."
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Contracted Projects List */}
            <div className="lg:col-span-5 space-y-3">
              {filteredProjects.map((project) => {
                const isSelected = project.id === activeProject?.id;
                const badge = statusBadgeProps(project.status);
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => setSelectedProjectId(project.id)}
                    className={cn(
                      "w-full text-left rounded-xl border p-4 transition-all cursor-pointer bg-card shadow-xs",
                      isSelected
                        ? "border-primary ring-2 ring-primary/15"
                        : "border-border/80 hover:border-primary/40 hover:bg-muted/25"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <Briefcase className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-foreground truncate">
                            {project.name}
                          </h3>
                          <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                            <Calendar className="size-3" />
                            Due {formatDateLabel(project.dueDate)}
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className={cn("text-[10px] shrink-0", badge.className)}>
                        {badge.label}
                      </Badge>
                    </div>

                    {project.description && (
                      <p className="text-xs text-muted-foreground mt-2.5 line-clamp-2">
                        {project.description}
                      </p>
                    )}

                    <div className="mt-3 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground font-medium">
                          Delivery Progress ({project.completedTasks}/{project.totalTasks} tasks)
                        </span>
                        <span className="font-mono font-bold text-foreground">
                          {project.progress}%
                        </span>
                      </div>
                      <Progress value={project.progress} className="h-2" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Column: Selected Project Milestones & Sign-Off */}
            <div className="lg:col-span-7 space-y-4">
              {activeProject && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardHeader className="pb-3 border-b border-border/60">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <CardTitle className="text-base font-bold text-foreground">
                          {activeProject.name}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          {activeProject.description ||
                            "Review phase deliverables and provide milestone approval or feedback."}
                        </CardDescription>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn("text-[11px]", statusBadgeProps(activeProject.status).className)}
                      >
                        {statusBadgeProps(activeProject.status).label}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 text-xs">
                      <div className="rounded-lg bg-muted/40 border border-border/60 px-3 py-2">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                          Kickoff Date
                        </span>
                        <span className="font-semibold text-foreground">
                          {formatDateLabel(activeProject.startDate)}
                        </span>
                      </div>
                      <div className="rounded-lg bg-muted/40 border border-border/60 px-3 py-2">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                          Target Delivery
                        </span>
                        <span className="font-semibold text-foreground">
                          {formatDateLabel(activeProject.dueDate)}
                        </span>
                      </div>
                      <div className="rounded-lg bg-muted/40 border border-border/60 px-3 py-2 col-span-2 sm:col-span-1">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                          Milestone Total
                        </span>
                        <span className="font-mono font-bold text-primary">
                          {formatSystemAmount(activeMilestonesSummary.totalValue, INR_FMT)}
                        </span>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Flag className="size-3.5 text-primary" />
                        Project Milestones ({milestones.length})
                      </h4>
                      <span className="text-[11px] text-muted-foreground">
                        {activeMilestonesSummary.approvedCount} of {milestones.length} signed off
                      </span>
                    </div>

                    <LiveDataTransition
                      isLoading={milestonesLoading}
                      skeleton={<TableSkeleton rows={3} cols={3} />}
                      contentKey={activeProject.id}
                    >
                      {milestones.length === 0 ? (
                        <EmptyState
                          compact
                          appearance="filled"
                          accent="primary"
                          backdrop="floor"
                          illustration="assignments"
                          title="No Milestones Published Yet"
                          description="Once your delivery team defines milestone gates for this project, they will appear here for review and sign-off."
                        />
                      ) : (
                        <div className="space-y-3">
                          {milestones.map((m) => {
                            const approval = resolveApprovalState(m);
                            const isApproved = approval === "approved";
                            const isChangesRequested = approval === "changes_requested";

                            return (
                              <div
                                key={m.id}
                                className="rounded-xl border border-border/80 bg-background/60 p-4 space-y-3 hover:border-border transition-colors"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h5 className="text-sm font-semibold text-foreground">
                                        {m.title}
                                      </h5>
                                      {isApproved ? (
                                        <Badge
                                          variant="outline"
                                          className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 gap-1"
                                        >
                                          <CheckCircle2 className="size-3" />
                                          Signed Off
                                        </Badge>
                                      ) : isChangesRequested ? (
                                        <Badge
                                          variant="outline"
                                          className="text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 gap-1"
                                        >
                                          <MessageSquareWarning className="size-3" />
                                          Changes Requested
                                        </Badge>
                                      ) : (
                                        <Badge
                                          variant="outline"
                                          className="text-[10px] bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20 gap-1"
                                        >
                                          <Clock className="size-3" />
                                          Pending Sign-Off
                                        </Badge>
                                      )}
                                    </div>
                                    {m.description && (
                                      <p className="text-xs text-muted-foreground whitespace-pre-line leading-relaxed">
                                        {m.description}
                                      </p>
                                    )}
                                    {m.clientFeedback && (
                                      <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5 mt-1">
                                        Client note: {m.clientFeedback}
                                      </p>
                                    )}
                                  </div>

                                  <div className="text-right shrink-0">
                                    <p className="text-sm font-mono font-bold text-foreground">
                                      {formatSystemAmount(m.cost || 0, INR_FMT)}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground">
                                      Target: {formatDateLabel(m.dueDate)}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
                                  <span className="text-[11px] text-muted-foreground">
                                    {m.completedAt
                                      ? `Signed off on ${formatDateLabel(m.completedAt)}`
                                      : `Delivery status: ${String(m.status || "pending").replace(/_/g, " ")}`}
                                  </span>

                                  {!isApproved && (
                                    <div className="flex items-center gap-2">
                                      <Button
                                        size="xs"
                                        variant="outline"
                                        className="gap-1.5 border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
                                        onClick={() => openSignOffDialog(m, "request_changes")}
                                      >
                                        <MessageSquareWarning className="size-3.5" />
                                        Request Changes
                                      </Button>
                                      <Button
                                        size="xs"
                                        variant="success"
                                        className="gap-1.5"
                                        onClick={() => openSignOffDialog(m, "approve")}
                                      >
                                        <CheckCircle2 className="size-3.5" />
                                        Approve &amp; Sign Off
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </LiveDataTransition>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
      </LiveDataTransition>

      {/* Milestone Sign-Off / Request Changes Dialog */}
      <Dialog
        open={Boolean(signOffTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setSignOffTarget(null);
            setFeedbackText("");
          }
        }}
      >
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              {signOffTarget?.mode === "approve" ? (
                <>
                  <ShieldCheck className="size-4 text-emerald-600" />
                  Approve &amp; Sign Off Milestone
                </>
              ) : (
                <>
                  <MessageSquareWarning className="size-4 text-amber-600" />
                  Request Milestone Changes
                </>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {signOffTarget?.milestone.title} ·{" "}
              {formatSystemAmount(signOffTarget?.milestone.cost || 0, INR_FMT)}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeProject || !signOffTarget) return;
              if (signOffTarget.mode === "request_changes" && !feedbackText.trim()) {
                toast.error("Please specify the changes you need before submitting.");
                return;
              }
              signOffMutation.mutate({
                projectId: activeProject.id,
                milestoneId: signOffTarget.milestone.id,
                mode: signOffTarget.mode,
                comments: feedbackText,
              });
            }}
            className="space-y-4 pt-1"
          >
            <div className="space-y-1.5">
              <Label htmlFor="client-signoff-notes" className="text-xs font-semibold">
                {signOffTarget?.mode === "approve"
                  ? "Sign-Off Remarks (Optional)"
                  : "Requested Changes & Feedback *"}
              </Label>
              <Textarea
                id="client-signoff-notes"
                rows={4}
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder={
                  signOffTarget?.mode === "approve"
                    ? "e.g. Verified UAT deliverables and approved for release."
                    : "Describe the revisions, fixes, or acceptance criteria needed..."
                }
                required={signOffTarget?.mode === "request_changes"}
                className="text-xs"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSignOffTarget(null)}
                disabled={signOffMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant={signOffTarget?.mode === "approve" ? "success" : "warning"}
                disabled={signOffMutation.isPending}
                className="gap-1.5"
              >
                {signOffMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                {signOffTarget?.mode === "approve" ? "Confirm Sign-Off" : "Submit Change Request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
