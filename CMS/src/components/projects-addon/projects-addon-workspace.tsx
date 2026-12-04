"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { usePermissions } from "@/lib/permissions";
import { useAddon } from "@/hooks/use-addon";
import { AddonNotInstalled } from "@/components/addon-not-installed";
import { AccessDenied } from "@/components/access-denied";
import { toast } from "sonner";
import { ChevronRight, Link2, Loader2, MessageSquare, ExternalLink } from "lucide-react";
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
import { FilesTab } from "./tabs/files-tab";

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
  const { data: profile } = useCurrentProfile(user);
  const { isEntitled, isLoading: addonLoading } = useAddon("projects");
  const { can: hasPermission, isWorkspaceAdmin, isSuperAdmin, loading: permLoading } = usePermissions();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(initialProjectId);
  const [activeTab, setActiveTab] = useState<ProjectTabKey>(initialTab);

  // Reactively sync URL query params (?project=...&tab=...) when sidebar links change
  const qProjParam = urlSearchParams?.get("project") || urlSearchParams?.get("projectId") || null;
  const qTabParam = urlSearchParams?.get("tab") || null;
  useEffect(() => {
    if (qProjParam) setSelectedProjectId(qProjParam);
    if (qTabParam && ["overview", "tasks", "discussions", "members", "files"].includes(qTabParam)) {
      setActiveTab(qTabParam as ProjectTabKey);
    } else if (!qTabParam) {
      setActiveTab(initialTab);
    }
  }, [qProjParam, qTabParam, initialTab]);

  // Gate: Tenant Addon Entitlement + Role Permission (project.dashboard.view or admin)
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
      { key: "members", label: "Team Members", permitted: allow("project.members.view") },
      { key: "files", label: "Files", permitted: allow("project.files.view") },
    ];
    return all.filter((t) => t.permitted);
  }, [isSuperAdmin, isWorkspaceAdmin, hasPermission]);

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.key === activeTab)) {
      setActiveTab(visibleTabs[0].key);
    }
  }, [visibleTabs, activeTab]);

  if (addonLoading || permLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!isEntitled) {
    return (
      <AddonNotInstalled
        addonSlug="projects"
        addonName="Projects Workspace"
        description="Complete multi-view Projects Workspace with Kanban, Table, Timeline, Discussions, Team Members, and Files."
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
          await createProjectMutation.mutateAsync(payload);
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

        {(dirLoading || detailLoading || (Boolean(selectedProjectId) && !detailData)) && !activeProject ? (
          <div className="py-20 flex items-center justify-center">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        ) : !activeProject ? (
          <div className="bg-card border border-dashed border-border/80 rounded-2xl p-12 text-center space-y-3">
            <h3 className="text-lg font-semibold text-foreground">No Projects Available Yet</h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Create your first project from the left sidebar to unlock Kanban, Table &amp; Timeline boards, threaded discussions, team members, and files.
            </p>
          </div>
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

              {/* Tree-Connected Diamond Tab Strip */}
              <div className="relative pl-5 pt-1">
                <span
                  aria-hidden="true"
                  className="absolute left-[7px] top-0 h-4 w-3 border-l border-b border-border/80 rounded-bl-md"
                />
                <nav
                  aria-label="Project Sections"
                  className="flex items-center gap-5 flex-wrap text-xs"
                >
                  {visibleTabs.map((tab) => {
                    const isActive = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        data-testid={`project-tab-${tab.key}`}
                        onClick={() => setActiveTab(tab.key)}
                        className={cn(
                          "inline-flex items-center gap-1.5 py-1 transition-colors cursor-pointer",
                          isActive
                            ? "text-foreground font-semibold"
                            : "text-muted-foreground hover:text-foreground font-medium"
                        )}
                      >
                        <span
                          className={cn(
                            "size-2 rotate-45 inline-block border transition-colors",
                            isActive
                              ? "bg-foreground border-foreground"
                              : "border-muted-foreground/60 bg-transparent"
                          )}
                        />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            </div>

            {/* Active Tab Content */}
            {detailLoading && !detailData ? (
              <div className="py-12 flex items-center justify-center">
                <Loader2 className="size-5 animate-spin text-primary" />
              </div>
            ) : (
              <div>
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
                    project={activeProject}
                    tasks={detailData?.tasks || []}
                    orgUsers={detailData?.orgUsers || []}
                    initialView={initialTasksView}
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

                {activeTab === "files" && (
                  <FilesTab
                    projectId={activeProject.id}
                    canCreate={allow("project.files.create", true)}
                    canEdit={allow("project.files.edit", true)}
                    canDelete={allow("project.files.delete", true)}
                  />
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
