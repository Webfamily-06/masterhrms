"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { usePermissions } from "@/lib/permissions";
import { isCoreModuleEnabled, type ResolvedCoreModuleState } from "@/lib/core-modules";
import { CoreModuleLockedView } from "@/components/core-module-guard";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/system-states/empty-state";
import { LiveDataTransition, TableSkeleton, WorkspacePageSkeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  ChevronRight,
  Link2,
  Mail,
  MessageSquare,
  ExternalLink,
  UserPlus,
  X,
  Sparkles,
  Bell,
  CheckCircle2,
} from "lucide-react";
import { ModuleEmailSendDialog } from "@/components/email/module-email-send-dialog";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  getInitials,
  type ProjectOrgUser,
  type ProjectTabKey,
  type TasksViewMode,
  type WorkspaceProject,
  type ProjectTaskItem,
} from "./types";
import { ProjectsLeftSidebar } from "./projects-left-sidebar";
import { OverviewTab } from "./tabs/overview-tab";
import { TasksTab } from "./tabs/tasks-tab";
import { DiscussionsTab } from "./tabs/discussions-tab";
import { TeamMembersTab } from "./tabs/team-members-tab";
import { NotificationsTab } from "./tabs/notifications-tab";
import { FilesTab } from "./tabs/files-tab";
import { RisksTab } from "./tabs/risks-tab";
import { IntegrationsTab } from "./tabs/integrations-tab";
import { VideoConferencingSchedulerPanel } from "@/components/meetings/VideoConferencingSchedulerPanel";

const VALID_PROJECT_TABS: readonly ProjectTabKey[] = [
  "overview",
  "tasks",
  "discussions",
  "meetings",
  "members",
  "notifications",
  "files",
  "risks",
  "integrations",
];

const VALID_TASKS_VIEWS: readonly TasksViewMode[] = [
  "kanban",
  "table",
  "timeline",
  "calendar",
  "sprints",
];

interface ProjectsAddonWorkspaceProps {
  portalMode?: "tenant" | "hr" | "employee";
  initialTab?: ProjectTabKey;
  initialTasksView?: TasksViewMode;
  initialProjectId?: string | null;
}

export function ProjectsAddonWorkspace({
  portalMode = "tenant",
  initialTab = "overview",
  initialTasksView = "kanban",
  initialProjectId = null,
}: ProjectsAddonWorkspaceProps) {
  const queryClient = useQueryClient();
  const urlSearchParams = useSearchParams();
  const { user } = useSession();
  const { data: profile, isLoading: profileLoading } = useCurrentProfile(user);
  const { can: hasPermission, isWorkspaceAdmin, isSuperAdmin, loading: permLoading } = usePermissions();

  const isEntitled = isSuperAdmin || isCoreModuleEnabled(profile, "projects");
  const projectsCoreState = useMemo(() => {
    const list: ResolvedCoreModuleState[] = Array.isArray((profile as any)?.coreModules)
      ? (profile as any).coreModules
      : [];
    return list.find((m) => m.key === "projects");
  }, [profile]);

  const qProjParam = urlSearchParams?.get("project") || urlSearchParams?.get("projectId") || null;
  const qTabParam = urlSearchParams?.get("tab") || null;
  const qViewParam = urlSearchParams?.get("view") || null;
  const qTaskParam = urlSearchParams?.get("taskId") || null;
  const qInviteParam = urlSearchParams?.get("invite") || null;

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    qProjParam || initialProjectId
  );
  const [activeTab, setActiveTab] = useState<ProjectTabKey>(() => {
    if (qTabParam && VALID_PROJECT_TABS.includes(qTabParam as ProjectTabKey)) {
      return qTabParam as ProjectTabKey;
    }
    if (qInviteParam) return "members";
    return initialTab;
  });
  const [tasksView, setTasksView] = useState<TasksViewMode>(() => {
    if (qViewParam && VALID_TASKS_VIEWS.includes(qViewParam as TasksViewMode)) {
      return qViewParam as TasksViewMode;
    }
    return initialTasksView;
  });
  const [inviteDismissed, setInviteDismissed] = useState(false);
  const [digestExpanded, setDigestExpanded] = useState(false);
  const [emailProjectOpen, setEmailProjectOpen] = useState(false);
  const tabButtonRefs = useRef<Partial<Record<ProjectTabKey, HTMLButtonElement | null>>>({});

  // Reactively sync URL query params (?project=...&tab=...&view=...&invite=...) when links change
  useEffect(() => {
    if (qProjParam) setSelectedProjectId(qProjParam);
    if (qTabParam && VALID_PROJECT_TABS.includes(qTabParam as ProjectTabKey)) {
      setActiveTab(qTabParam as ProjectTabKey);
    } else if (qInviteParam) {
      setActiveTab("members");
    } else if (!qTabParam) {
      setActiveTab(initialTab);
    }
    if (qViewParam && VALID_TASKS_VIEWS.includes(qViewParam as TasksViewMode)) {
      setTasksView(qViewParam as TasksViewMode);
    } else if (!qViewParam) {
      setTasksView(initialTasksView);
    }
  }, [qProjParam, qTabParam, qViewParam, qInviteParam, initialTab, initialTasksView]);

  // Gate: Core Module Entitlement + Role Permission (project.dashboard.view or project.tasks.view or admin)
  const canViewWorkspace =
    isSuperAdmin ||
    isWorkspaceAdmin ||
    hasPermission("project.dashboard.view") ||
    hasPermission("project.projects.view") ||
    hasPermission("project.tasks.view");

  const { data: directory, isLoading: dirLoading } = useQuery<{
    favorites: WorkspaceProject[];
    allProjects: WorkspaceProject[];
    companyStuff: WorkspaceProject[];
    archivedProjects: WorkspaceProject[];
    deletedProjects: WorkspaceProject[];
    lastUpdatedAt?: string;
  }>({
    queryKey: ["projects-workspace-directory", searchQuery],
    queryFn: async () => {
      const res: any = await api.get(
        `/projects/workspace${searchQuery.trim() ? `?search=${encodeURIComponent(searchQuery.trim())}` : ""}`
      );
      return res?.data || res || {
        favorites: [],
        allProjects: [],
        companyStuff: [],
        archivedProjects: [],
        deletedProjects: [],
      };
    },
    enabled: Boolean(isEntitled && canViewWorkspace),
  });

  // Select first available project automatically if none selected
  useEffect(() => {
    if (!directory) return;
    const combined = [
      ...(directory.favorites || []),
      ...(directory.allProjects || []),
      ...(directory.companyStuff || []),
    ];
    if (combined.length === 0) {
      setSelectedProjectId(null);
      return;
    }
    if (!selectedProjectId || !combined.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(combined[0].id);
    }
  }, [directory, selectedProjectId]);

  const { data: detailData, isLoading: detailLoading } = useQuery<{
    project: WorkspaceProject;
    tasks: ProjectTaskItem[];
    milestones: any[];
    myAccessLevel: "can_edit" | "can_view" | "no_access";
    orgUsers?: ProjectOrgUser[];
  } | null>({
    queryKey: ["project-workspace-detail", selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return null;
      const res: any = await api.get(`/projects/${selectedProjectId}/workspace-detail`);
      return res?.data || res || null;
    },
    enabled: Boolean(selectedProjectId && isEntitled && canViewWorkspace),
  });

  const { data: dailyDigest } = useQuery<{
    generatedAt: string;
    summary: string;
    counts: {
      activeProjects: number;
      dueSoonTasks: number;
      overdueTasks: number;
      highRisks: number;
    };
    risks: Array<{
      id: string;
      projectId: string;
      projectName: string;
      title: string;
      severity: string;
      ownerName: string;
      dueDate: string | null;
    }>;
  } | null>({
    queryKey: ["projects-ai-daily-digest"],
    queryFn: async () => {
      const res: any = await api.get("/projects/ai/daily-digest");
      return res?.data || res || null;
    },
    enabled: Boolean(isEntitled && canViewWorkspace),
  });

  const triageRiskMutation = useMutation({
    mutationFn: async (vars: {
      projectId: string;
      riskId: string;
      action: "nudge" | "dismiss";
      message?: string;
      reason?: string;
    }) =>
      api.post(`/projects/${vars.projectId}/risks/${vars.riskId}/triage`, {
        action: vars.action,
        message: vars.message,
        reason: vars.reason,
      }),
    onSuccess: (_res, vars) => {
      toast.success(vars.action === "nudge" ? "Owner nudged" : "Risk marked mitigated");
      queryClient.invalidateQueries({ queryKey: ["projects-ai-daily-digest"] });
      if (selectedProjectId) {
        queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", selectedProjectId] });
      }
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Risk triage failed"),
  });

  const createProjectMutation = useMutation({
    mutationFn: async (payload: any) => api.post("/projects", payload),
    onSuccess: (res: any) => {
      const created = res?.data || res;
      toast.success("Project created");
      queryClient.invalidateQueries({ queryKey: ["projects-workspace-directory"] });
      if (created?.id) setSelectedProjectId(created.id);
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Create failed"),
  });

  const patchMetaMutation = useMutation({
    mutationFn: async ({ pid, patch }: { pid: string; patch: any }) =>
      api.patch(`/projects/${pid}/meta`, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects-workspace-directory"] });
      if (selectedProjectId) {
        queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", selectedProjectId] });
      }
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Update failed"),
  });

  const permDeleteMutation = useMutation({
    mutationFn: async (pid: string) => api.delete(`/projects/${pid}/permanent`),
    onSuccess: () => {
      toast.success("Project permanently deleted");
      queryClient.invalidateQueries({ queryKey: ["projects-workspace-directory"] });
    },
  });

  const activeProject = detailData?.project || null;
  const isReadOnlyOnProject =
    !isSuperAdmin && !isWorkspaceAdmin && detailData?.myAccessLevel === "can_view";

  // Effective RBAC + Per-Project Member Access flags
  const allow = (code: string, isMutation = false) => {
    if (isSuperAdmin || isWorkspaceAdmin) return true;
    if (isMutation && isReadOnlyOnProject) return false;
    return hasPermission(code);
  };

  const visibleTabs = useMemo(() => {
    const all: { key: ProjectTabKey; label: string; permitted: boolean }[] = [
      { key: "overview", label: "Overview", permitted: allow("project.projects.view") || allow("project.dashboard.view") },
      { key: "tasks", label: "Tasks", permitted: allow("project.tasks.view") },
      { key: "discussions", label: "Discussions", permitted: allow("project.discussions.view") },
      {
        key: "meetings",
        label: "Video Meetings",
        permitted: allow("project.projects.view") || allow("project.dashboard.view") || hasPermission("meetings.view"),
      },
      { key: "members", label: "Team Members", permitted: allow("project.members.view") },
      {
        key: "notifications",
        label: "Notifications",
        permitted: allow("project.notifications.view") || allow("project.dashboard.view"),
      },
      { key: "files", label: "Files", permitted: allow("project.files.view") },
      {
        key: "risks",
        label: "RAID Log",
        permitted: allow("project.projects.view") || allow("project.dashboard.view"),
      },
      {
        key: "integrations",
        label: "Integrations",
        permitted: allow("project.integrations.view") || allow("project.dashboard.view"),
      },
    ];
    return all.filter((t) => t.permitted);
  }, [isSuperAdmin, isWorkspaceAdmin, hasPermission]);

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.key === activeTab)) {
      setActiveTab(visibleTabs[0].key);
    }
  }, [visibleTabs, activeTab]);

  // Keep the actively selected tab scrolled cleanly into view inside the horizontal tablist
  useEffect(() => {
    const activeEl = tabButtonRefs.current[activeTab];
    if (!activeEl || typeof activeEl.scrollIntoView !== "function") return;
    try {
      activeEl.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        ...({ container: "nearest" } as Record<string, string>),
      });
    } catch {
      activeEl.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [activeTab]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (visibleTabs.length === 0) return;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % visibleTabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + visibleTabs.length) % visibleTabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = visibleTabs.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      const targetKey = visibleTabs[nextIndex].key;
      tabButtonRefs.current[targetKey]?.focus();
    }
  };

  if (profileLoading || permLoading) {
    return (
      <div className="p-6">
        <WorkspacePageSkeleton />
      </div>
    );
  }

  if (!isEntitled) {
    return (
      <CoreModuleLockedView
        moduleKey="projects"
        state={projectsCoreState}
      />
    );
  }

  if (!canViewWorkspace) {
    return (
      <AccessDenied
        requiredPermission="project.dashboard.view"
        moduleName="Projects Workspace"
        message="This module is enabled for your organization, but your role in Company Workspace does not currently include Projects permissions. Ask your Workspace Admin to enable permissions under Tenant -> Roles -> Projects."
      />
    );
  }

  const handleCopyProjectLink = async () => {
    if (!activeProject) return;
    const url = `${window.location.origin}${portalMode === "employee" ? "/me/projects" : "/projects"}?project=${activeProject.id}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    toast.success("Project link copied");
  };

  const currentUserName =
    (profile as any)?.full_name || (profile as any)?.name || user?.email || "Team Member";

  const lastUpdateStr = activeProject?.updatedAt
    ? new Date(activeProject.updatedAt).toLocaleString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : new Date().toLocaleString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

  const membersList = activeProject?.members || [];
  const extraMembers = Math.max(0, membersList.length - 4);

  return (
    <div
      data-testid="projects-addon-workspace"
      className="font-sans bg-background border border-border/80 rounded-xl overflow-hidden flex flex-col lg:flex-row min-h-[calc(100vh-110px)] shadow-xs"
    >
      {/* Left Projects Sub-Sidebar */}
      <ProjectsLeftSidebar
        favorites={directory?.favorites || []}
        allProjects={directory?.allProjects || []}
        companyStuff={directory?.companyStuff || []}
        archivedProjects={directory?.archivedProjects || []}
        deletedProjects={directory?.deletedProjects || []}
        selectedProjectId={selectedProjectId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectProject={(id) => setSelectedProjectId(id)}
        onToggleFavorite={(proj) =>
          patchMetaMutation.mutate({ pid: proj.id, patch: { isFavorite: !proj.isFavorite } })
        }
        onRestoreArchived={(proj) =>
          patchMetaMutation.mutate({ pid: proj.id, patch: { isArchived: false } })
        }
        onRestoreDeleted={(proj) =>
          patchMetaMutation.mutate({ pid: proj.id, patch: { isDeleted: false } })
        }
        onPermanentDelete={(proj) => permDeleteMutation.mutate(proj.id)}
        onCreateProject={async (payload) => {
          return await createProjectMutation.mutateAsync(payload);
        }}
        canCreateProject={allow("project.projects.create", true)}
        canEditProject={allow("project.projects.edit", true)}
        canDeleteProject={allow("project.projects.delete", true)}
      />

      {/* Right Main Area */}
      <main className="flex-1 min-w-0 p-5 lg:p-7 space-y-6 bg-muted/15 overflow-y-auto">
        {/* Top Breadcrumb + Last Update Timestamp */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="inline-flex items-center gap-1.5 font-medium">
            <span>All Projects</span>
            <ChevronRight className="size-3.5" />
          </div>
          <div className="inline-flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-400" />
            <span>Last Update on {lastUpdateStr}</span>
          </div>
        </div>

        {/* Wave FS-6 Daily Digest & Risk Triage Banner */}
        {dailyDigest && (
          <div
            data-testid="cms-projects-daily-digest-banner"
            className="rounded-xl border border-border/80 bg-card px-4 py-3 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles className="size-4 text-primary shrink-0" />
                <span className="text-xs font-semibold text-foreground">Daily Digest</span>
                <span className="text-xs text-muted-foreground truncate">
                  {dailyDigest.summary}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-[11px] font-medium">
                <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600">
                  {dailyDigest.counts?.overdueTasks ?? 0} overdue
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700">
                  {dailyDigest.counts?.highRisks ?? 0} high risks
                </span>
                {(dailyDigest.risks?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => setDigestExpanded((v) => !v)}
                    className="px-2.5 py-1 rounded-lg border border-border hover:bg-muted text-foreground cursor-pointer"
                  >
                    {digestExpanded ? "Hide Risks" : `Triage (${dailyDigest.risks.length})`}
                  </button>
                )}
              </div>
            </div>

            {digestExpanded && (dailyDigest.risks?.length ?? 0) > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-border/60">
                {dailyDigest.risks.slice(0, 5).map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-foreground">{r.title}</span>
                      <span className="text-muted-foreground">
                        {" "}· {r.projectName} · Owner: {r.ownerName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={triageRiskMutation.isPending}
                        onClick={() =>
                          triageRiskMutation.mutate({
                            projectId: r.projectId,
                            riskId: r.id,
                            action: "nudge",
                            message: `Please share an ETA update on "${r.title}".`,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-card hover:bg-muted text-foreground cursor-pointer"
                      >
                        <Bell className="size-3" />
                        Nudge
                      </button>
                      <button
                        type="button"
                        disabled={triageRiskMutation.isPending}
                        onClick={() =>
                          triageRiskMutation.mutate({
                            projectId: r.projectId,
                            riskId: r.id,
                            action: "dismiss",
                            reason: "Mitigated via CMS Daily Digest triage",
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <CheckCircle2 className="size-3" />
                        Mitigated
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Optional Invite Link Banner (?invite=...) */}
        {qInviteParam && !inviteDismissed && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/10 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <UserPlus className="size-4 text-primary shrink-0" />
              <span className="font-medium text-foreground">
                You opened a project invitation link
                {activeProject ? ` for ${activeProject.name}` : ""}. Review team access or jump into project tasks.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {allow("project.members.view") && activeTab !== "members" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("members")}
                  className="px-2.5 py-1 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90 cursor-pointer"
                >
                  Open Team Members
                </button>
              )}
              <button
                type="button"
                onClick={() => setInviteDismissed(true)}
                aria-label="Dismiss invitation banner"
                className="size-6 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-background/60 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        {(dirLoading || detailLoading || (Boolean(selectedProjectId) && !detailData)) && !activeProject ? (
          <WorkspacePageSkeleton />
        ) : !activeProject ? (
          <EmptyState
            appearance="filled"
            accent="primary"
            backdrop="floor"
            illustration="pipelines"
            title="No Projects Available Yet"
            description="Create your first project from the left sidebar to unlock Kanban, Table & Timeline boards, threaded discussions, team members, notifications, files, and integrations."
          />
        ) : (
          <>
            {/* Project Title Row + Tree-Connected Diamond Tabs */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="size-4 rounded-full border-[2.5px] shrink-0"
                    style={{ borderColor: activeProject.color || "#0d6efd" }}
                  />
                  <h1
                    data-testid="active-project-title"
                    className="text-2xl font-bold tracking-tight text-foreground truncate"
                  >
                    {activeProject.name}
                  </h1>
                  <button
                    type="button"
                    onClick={handleCopyProjectLink}
                    title="Copy Project Link"
                    className="size-7 rounded-full border border-border/80 bg-card hover:bg-muted inline-flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                  >
                    <Link2 className="size-3.5" />
                  </button>
                  <Link
                    href={
                      activeProject.chatThreadId
                        ? `${portalMode === "employee" ? "/me/chat" : "/chat"}?thread=${encodeURIComponent(activeProject.chatThreadId)}`
                        : portalMode === "employee"
                          ? "/me/chat"
                          : "/chat"
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border/80 bg-card hover:bg-muted text-xs font-medium text-foreground shrink-0"
                    title="Open Project Group in Chat"
                  >
                    <MessageSquare className="size-3.5 text-primary" />
                    <span className="hidden sm:inline">Group Chat</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setEmailProjectOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border/80 bg-card hover:bg-muted text-xs font-medium text-foreground shrink-0 cursor-pointer"
                    title="Send Project Update Email"
                  >
                    <Mail className="size-3.5 text-primary" />
                    <span className="hidden sm:inline">Email Update</span>
                  </button>
                  {activeProject.shareToken && (
                    <Link
                      href={`/share/project/${activeProject.shareToken}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border/80 bg-card hover:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground shrink-0"
                      title="Open Read-Only Client View"
                    >
                      <ExternalLink className="size-3" />
                      <span className="hidden md:inline">Client View</span>
                    </Link>
                  )}
                </div>

                {/* Member Avatar Stack */}
                <button
                  type="button"
                  onClick={() => allow("project.members.view") && setActiveTab("members")}
                  className="flex items-center -space-x-2 cursor-pointer"
                  title="View Team Members"
                >
                  {membersList.slice(0, 4).map((m) => (
                    <Avatar key={m.id} className="size-8 border-2 border-background">
                      {m.avatarUrl && <AvatarImage src={m.avatarUrl} alt={m.name} />}
                      <AvatarFallback className="text-[10px] font-semibold bg-primary/15 text-primary">
                        {getInitials(m.name)}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                  {extraMembers > 0 && (
                    <span className="size-8 rounded-full border-2 border-background bg-muted text-[11px] font-semibold text-foreground flex items-center justify-center">
                      +{extraMembers}
                    </span>
                  )}
                </button>
              </div>

              {/* Tree-Connected Diamond Tab Strip (single-row horizontally scrollable) */}
              <div className="relative pl-5 pt-1">
                <span
                  aria-hidden="true"
                  className="absolute left-[7px] top-0 h-4 w-3 border-l border-b border-border/80 rounded-bl-md"
                />
                <div
                  role="tablist"
                  aria-label="Project Sections"
                  {...({ focusgroup: "tablist nomemory" } as Record<string, string>)}
                  className="flex items-center gap-5 flex-nowrap overflow-x-auto snap-x snap-proximity text-xs pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {visibleTabs.map((tab, index) => {
                    const isActive = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        ref={(el) => {
                          tabButtonRefs.current[tab.key] = el;
                        }}
                        id={`project-tab-trigger-${tab.key}`}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        tabIndex={isActive ? 0 : -1}
                        {...(isActive ? ({ focusgroupstart: "" } as Record<string, string>) : {})}
                        data-testid={`project-tab-${tab.key}`}
                        onClick={() => setActiveTab(tab.key)}
                        onKeyDown={(e) => handleTabKeyDown(e, index)}
                        className={cn(
                          "relative flex-none shrink-0 whitespace-nowrap snap-start inline-flex items-center gap-1.5 py-1.5 font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-sm",
                          "after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-transparent",
                          "text-muted-foreground hover:text-foreground aria-selected:text-foreground aria-selected:after:border-foreground"
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-2 rotate-45 inline-block border transition-colors shrink-0",
                            isActive
                              ? "bg-foreground border-foreground"
                              : "border-muted-foreground/60 bg-transparent"
                          )}
                        />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Active Tab Content */}
            <LiveDataTransition
              isLoading={detailLoading && !detailData}
              skeleton={<TableSkeleton rows={5} cols={5} />}
            >
              <div role="tabpanel" aria-labelledby={`project-tab-trigger-${activeTab}`}>
                {activeTab === "overview" && (
                  <OverviewTab
                    project={activeProject}
                    tasks={detailData?.tasks || []}
                    milestones={detailData?.milestones || []}
                    portalMode={portalMode}
                    canEditProject={allow("project.projects.edit", true)}
                    canDeleteProject={allow("project.projects.delete", true)}
                    canCreateMilestone={allow("project.milestones.create", true)}
                    onNavigateTab={setActiveTab}
                    onUpdateDueDate={(dueDate) => {
                      patchMetaMutation.mutate({ pid: activeProject.id, patch: { dueDate: dueDate || null } });
                      toast.success(dueDate ? "Project deadline synced to Calendar" : "Project deadline cleared");
                    }}
                    onArchiveProject={() => {
                      patchMetaMutation.mutate({ pid: activeProject.id, patch: { isArchived: true } });
                      toast.success("Project moved to Archive");
                    }}
                    onMoveToTrash={() => {
                      patchMetaMutation.mutate({ pid: activeProject.id, patch: { isDeleted: true } });
                      toast.success("Project moved to Deleted Projects");
                    }}
                  />
                )}

                {activeTab === "tasks" && (
                  <TasksTab
                    key={`${activeProject.id}-${tasksView}`}
                    project={activeProject}
                    tasks={detailData?.tasks || []}
                    orgUsers={detailData?.orgUsers || []}
                    initialView={tasksView}
                    initialTaskId={qTaskParam}
                    currentUserName={currentUserName}
                    canCreateTask={allow("project.tasks.create", true)}
                    canEditTask={allow("project.tasks.edit", true)}
                    canDeleteTask={allow("project.tasks.delete", true)}
                    canManageStates={allow("project.tasks.manage", true)}
                  />
                )}

                {activeTab === "discussions" && (
                  <DiscussionsTab
                    projectId={activeProject.id}
                    chatThreadId={activeProject.chatThreadId}
                    portalMode={portalMode}
                    canCreate={allow("project.discussions.create", true)}
                    canDelete={allow("project.discussions.delete", true)}
                  />
                )}

                {activeTab === "meetings" && (
                  <VideoConferencingSchedulerPanel
                    sourceModule="projects"
                    projectId={activeProject.id}
                    sourceRecordId={activeProject.id}
                    defaultTitle={`${activeProject.name} — Sprint Sync`}
                    subTypeOptions={[
                      { value: "kickoff", label: "Project Kickoff" },
                      { value: "sprint_planning", label: "Sprint Planning" },
                      { value: "sprint_review", label: "Sprint Review" },
                      { value: "daily_standup", label: "Stand-up Call" },
                      { value: "client_review", label: "Client Review" },
                      { value: "retrospective", label: "Retrospective" },
                    ]}
                    defaultSubType="sprint_planning"
                  />
                )}

                {activeTab === "members" && (
                  <TeamMembersTab
                    projectId={activeProject.id}
                    shareToken={activeProject.shareToken}
                    members={activeProject.members || []}
                    orgUsers={detailData?.orgUsers || []}
                    canManageMembers={allow("project.members.manage", true)}
                    canDeleteMembers={allow("project.members.delete", true)}
                  />
                )}

                {activeTab === "notifications" && (
                  <NotificationsTab
                    projectId={activeProject.id}
                    settingsRoute={
                      portalMode === "employee"
                        ? "/me/projects/settings/notifications"
                        : "/projects/settings/notifications"
                    }
                    canEdit={allow("project.notifications.edit", true)}
                    canDelete={allow("project.notifications.delete", true)}
                    canManageSettings={allow("project.notifications.manage", true)}
                  />
                )}

                {activeTab === "files" && (
                  <FilesTab
                    projectId={activeProject.id}
                    canCreate={allow("project.files.create", true)}
                    canEdit={allow("project.files.edit", true)}
                    canDelete={allow("project.files.delete", true)}
                  />
                )}

                {activeTab === "risks" && (
                  <RisksTab
                    projectId={activeProject.id}
                    canEdit={allow("project.projects.edit", true)}
                  />
                )}

                {activeTab === "integrations" && (
                  <IntegrationsTab
                    projectId={activeProject.id}
                    workspaceName={activeProject.name}
                    canManage={allow("project.integrations.manage", true)}
                  />
                )}
              </div>
            </LiveDataTransition>
          </>
        )}
      </main>
      <ModuleEmailSendDialog
        open={emailProjectOpen && Boolean(activeProject)}
        onOpenChange={setEmailProjectOpen}
        module="projects"
        title={`Email Project Update — ${activeProject?.name || ""}`}
        description="Send a project status update using your Projects routing, preferred sender, or Default Mail."
        defaultSubject={activeProject ? `Project Update: ${activeProject.name}` : "Project Update"}
        defaultBody={
          activeProject
            ? `Hello,\n\nHere is an update on project "${activeProject.name}" (${activeProject.progress || 0}% progress).`
            : ""
        }
        sourceResourceId={activeProject?.id}
        endpoint={activeProject ? `/api/projects/${activeProject.id}/send-update` : undefined}
        idPrefix="project-email"
      />
    </div>
  );
}
