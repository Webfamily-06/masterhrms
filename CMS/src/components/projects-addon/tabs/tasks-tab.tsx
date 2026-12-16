"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  ArrowUpDown,
  SlidersHorizontal,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { CsvIcon } from "@/components/ui/document-export-icons";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  type ProjectMemberItem,
  type ProjectOrgUser,
  type ProjectTaskItem,
  type ProjectTaskState,
  type ProjectTagDef,
  type ProjectSprintItem,
  type TasksViewMode,
  type TimelineScale,
  type WorkspaceProject,
} from "../types";
import { TasksKanbanView } from "../views/tasks-kanban-view";
import { TasksTableView } from "../views/tasks-table-view";
import { TasksTimelineView } from "../views/tasks-timeline-view";
import { TasksCalendarView } from "../views/tasks-calendar-view";
import { TasksSprintsView } from "../views/tasks-sprints-view";
import { TaskDetailDrawer } from "../drawers/task-detail-drawer";

interface TasksTabProps {
  project: WorkspaceProject;
  tasks: ProjectTaskItem[];
  orgUsers?: ProjectOrgUser[];
  initialView?: TasksViewMode;
  initialTaskId?: string | null;
  currentUserName: string;
  canCreateTask: boolean;
  canEditTask: boolean;
  canDeleteTask: boolean;
  canManageStates: boolean;
}

export function TasksTab({
  project,
  tasks,
  orgUsers = [],
  initialView = "kanban",
  initialTaskId = null,
  currentUserName,
  canCreateTask,
  canEditTask,
  canDeleteTask,
  canManageStates,
}: TasksTabProps) {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<TasksViewMode>(initialView);
  const [timelineScale, setTimelineScale] = useState<TimelineScale>("week");
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [newColumnLabel, setNewColumnLabel] = useState("");

  // Filter & Sort state
  const [sortBy, setSortBy] = useState<string>("createdAt");
  const [sortSearch, setSortSearch] = useState("");
  const [filterSearch, setFilterSearch] = useState("");
  const [filterSection, setFilterSection] = useState<"root" | "status" | "tag" | "priority" | "assignee">("root");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterTag, setFilterTag] = useState("all");
  const [filterPriority, setFilterPriority] = useState("all");
  const [filterAssignee, setFilterAssignee] = useState("all");

  // Task Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTask, setActiveTask] = useState<ProjectTaskItem | null>(null);
  const [createStatus, setCreateStatus] = useState("todo");
  const [createSlotIso, setCreateSlotIso] = useState<string | undefined>(undefined);
  const handledDeepLinkTaskRef = useRef<string | null>(null);

  useEffect(() => {
    if (!initialTaskId || handledDeepLinkTaskRef.current === initialTaskId) return;
    const found = tasks.find((t) => t.id === initialTaskId);
    if (found) {
      handledDeepLinkTaskRef.current = initialTaskId;
      setActiveTask(found);
      setDrawerOpen(true);
    }
  }, [initialTaskId, tasks]);

  const states: ProjectTaskState[] = project.taskStates || [];
  const tagsCatalog: ProjectTagDef[] = project.tagsCatalog || [];

  // Merge organization employees/users (excluding super_admin) + project members with photos & titles
  const assignablePeople = useMemo<Array<ProjectMemberItem & { position?: string | null; department?: string | null }>>(() => {
    const list: Array<ProjectMemberItem & { position?: string | null; department?: string | null }> = [];

    const upsert = (entry: ProjectMemberItem & { position?: string | null; department?: string | null }, preferIncoming = false) => {
      const emailKey = String(entry.email || "").trim().toLowerCase();
      const nameKey = String(entry.name || "").trim().toLowerCase();
      const existingIdx = list.findIndex((x) => {
        const xEmail = String(x.email || "").trim().toLowerCase();
        if (emailKey && xEmail) return xEmail === emailKey;
        return !emailKey && !xEmail && nameKey && String(x.name || "").trim().toLowerCase() === nameKey;
      });
      if (existingIdx >= 0) {
        const prev = list[existingIdx];
        list[existingIdx] = preferIncoming
          ? {
              ...prev,
              ...entry,
              id: prev.id || entry.id,
              userId: entry.userId || prev.userId || null,
              avatarUrl: entry.avatarUrl || prev.avatarUrl || null,
              position: entry.position || prev.position || null,
              department: entry.department || prev.department || null,
            }
          : prev;
      } else {
        list.push(entry);
      }
    };

    for (const m of project.members || []) {
      upsert({ ...m }, false);
    }
    for (const u of orgUsers || []) {
      upsert(
        {
          id: u.employeeId || u.userId || u.email,
          userId: u.userId || null,
          name: u.name || u.email,
          email: u.email || "",
          avatarUrl: u.avatarUrl || null,
          accessLevel: "can_edit",
          inviteStatus: "active",
          position: u.position || null,
          department: u.department || null,
        },
        true
      );
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [project.members, orgUsers]);

  const resolvedActiveTask = useMemo(() => {
    if (!activeTask) return null;
    return tasks.find((t) => t.id === activeTask.id) || activeTask;
  }, [activeTask, tasks]);

  const invalidateProject = () => {
    queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", project.id] });
    queryClient.invalidateQueries({ queryKey: ["projects-workspace-directory"] });
  };

  const createTaskMutation = useMutation({
    mutationFn: async (payload: any) => api.post(`/projects/${project.id}/tasks`, payload),
    onSuccess: () => {
      toast.success("Task created");
      invalidateProject();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to create task"),
  });

  const updateTaskMutation = useMutation({
    mutationFn: async ({ taskId, patch }: { taskId: string; patch: any }) =>
      api.put(`/projects/${project.id}/tasks/${taskId}`, patch),
    onSuccess: () => {
      invalidateProject();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to update task"),
  });

  const deleteTaskMutation = useMutation({
    mutationFn: async (taskId: string) => api.delete(`/projects/${project.id}/tasks/${taskId}`),
    onSuccess: () => {
      toast.success("Task deleted");
      invalidateProject();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to delete task"),
  });

  const { data: sprints = [] } = useQuery<ProjectSprintItem[]>({
    queryKey: ["project-sprints", project.id],
    queryFn: async () => {
      const res: any = await api.get(`/projects/${project.id}/sprints`);
      const payload = res?.data || res || {};
      return Array.isArray(payload?.sprints) ? payload.sprints : [];
    },
  });

  const bulkTaskMutation = useMutation({
    mutationFn: async ({ action, value }: { action: string; value?: any }) =>
      api.post(`/projects/${project.id}/tasks/bulk`, {
        taskIds: Array.from(selectedTaskIds),
        action,
        value,
      }),
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      toast.success(`Updated ${payload.affected || selectedTaskIds.size} task(s)`);
      setSelectedTaskIds(new Set());
      invalidateProject();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Bulk update failed"),
  });

  const handleExportCsv = () => {
    try {
      const escapeCell = (val: any) => `"${String(val ?? "").replace(/"/g, '""')}"`;
      const header = ["Key", "Title", "Status", "Priority", "Assignee", "Due Date", "Est Hours", "Story Points", "Progress"];
      const rows = filteredTasks.map((t) => [
        escapeCell(t.taskKey || ""),
        escapeCell(t.title || ""),
        escapeCell(t.status || ""),
        escapeCell(t.priority || ""),
        escapeCell(t.assignee || "Unassigned"),
        escapeCell(t.dueDate ? String(t.dueDate).slice(0, 10) : ""),
        Number(t.estimatedHours || 0),
        Number(t.storyPoints || 0),
        escapeCell(`${t.progress || 0}%`),
      ]);
      const csv = "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.style.display = "none";
      const safeName = String(project?.name || "project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
      a.download = `${safeName}-tasks.csv`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 1500);
      toast.success(`Exported ${filteredTasks.length} task(s) to CSV`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to export CSV");
    }
  };

  const updateMetaMutation = useMutation({
    mutationFn: async (patch: any) => api.patch(`/projects/${project.id}/meta`, patch),
    onSuccess: () => {
      invalidateProject();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to update states"),
  });

  const filteredTasks = useMemo(() => {
    let list = [...tasks];
    if (filterStatus !== "all") list = list.filter((t) => t.status === filterStatus);
    if (filterPriority !== "all") list = list.filter((t) => t.priority === filterPriority);
    if (filterTag !== "all") {
      list = list.filter((t) =>
        (t.tags || []).some((tg) => tg.toLowerCase() === filterTag.toLowerCase())
      );
    }
    if (filterAssignee !== "all") {
      list = list.filter(
        (t) =>
          t.assignee.toLowerCase().includes(filterAssignee.toLowerCase()) ||
          (t.assignees || []).some((a) => a.name.toLowerCase().includes(filterAssignee.toLowerCase()))
      );
    }
    if (sortBy === "name") list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === "assignee") list.sort((a, b) => a.assignee.localeCompare(b.assignee));
    else if (sortBy === "dueDate") list.sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    else if (sortBy === "tags") list.sort((a, b) => (a.tags?.[0] || "zzz").localeCompare(b.tags?.[0] || "zzz"));
    else if (sortBy === "priority") {
      const rank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
      list.sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));
    } else if (sortBy === "closedAt") {
      list.sort((a, b) => (b.closedAt || "").localeCompare(a.closedAt || ""));
    }
    return list;
  }, [tasks, filterStatus, filterPriority, filterTag, filterAssignee, sortBy]);

  const activeFiltersCount =
    (filterStatus !== "all" ? 1 : 0) +
    (filterTag !== "all" ? 1 : 0) +
    (filterPriority !== "all" ? 1 : 0) +
    (filterAssignee !== "all" ? 1 : 0);

  return (
    <div className="space-y-5" data-testid="project-tab-tasks">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Sub-view Switcher */}
        <div className="inline-flex items-center p-1 rounded-2xl bg-muted/60 border border-border/70">
          {(
            [
              { key: "kanban", label: "Kanban" },
              { key: "table", label: "Table View" },
              { key: "timeline", label: "Timeline" },
              { key: "calendar", label: "Calendar" },
              { key: "sprints", label: "Sprints & Backlog" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              data-testid={`btn-tasks-view-${item.key}`}
              onClick={() => setViewMode(item.key)}
              className={cn(
                "px-4 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer",
                viewMode === item.key
                  ? "bg-card text-foreground shadow-xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {viewMode === "kanban" && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="btn-tasks-sortby"
                  className="h-9 rounded-full px-4 text-xs font-medium gap-1.5 bg-card"
                >
                  <ArrowUpDown className="size-3.5" />
                  Sort By
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 p-3 rounded-2xl space-y-2">
                <div className="text-xs font-semibold px-1">Sort By</div>
                <div className="relative">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                  <Input
                    value={sortSearch}
                    onChange={(e) => setSortSearch(e.target.value)}
                    placeholder="Search field..."
                    className="h-8 pl-8 text-xs rounded-xl bg-muted/50 border-0"
                  />
                </div>
                <div className="divide-y divide-border/50">
                  {[
                    { key: "name", label: "Task Name" },
                    { key: "assignee", label: "Assigned to" },
                    { key: "dueDate", label: "Due Date" },
                    { key: "tags", label: "Tags" },
                    { key: "priority", label: "Priority" },
                    { key: "closedAt", label: "By Dated Closed" },
                  ]
                    .filter((opt) => opt.label.toLowerCase().includes(sortSearch.toLowerCase()))
                    .map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setSortBy(opt.key)}
                        className={cn(
                          "w-full flex items-center justify-between px-2 py-2 text-xs hover:bg-muted/50 rounded-lg cursor-pointer",
                          sortBy === opt.key ? "text-primary font-semibold" : "text-foreground"
                        )}
                      >
                        <span>{opt.label}</span>
                        <ChevronRight className="size-3.5 text-muted-foreground" />
                      </button>
                    ))}
                </div>
              </PopoverContent>
            </Popover>
          )}

          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="btn-tasks-filter"
                className="h-9 rounded-full px-4 text-xs font-medium gap-1.5 bg-card"
              >
                <SlidersHorizontal className="size-3.5" />
                Filter
                {activeFiltersCount > 0 && (
                  <span className="size-4 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center">
                    {activeFiltersCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-3 rounded-2xl space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold">
                  {filterSection === "root" ? "Filter" : `Filter by ${filterSection}`}
                </span>
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterStatus("all");
                      setFilterTag("all");
                      setFilterPriority("all");
                      setFilterAssignee("all");
                      setFilterSection("root");
                    }}
                    className="text-[11px] text-primary hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                <Input
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  placeholder="Search..."
                  className="h-8 pl-8 text-xs rounded-xl bg-muted/50 border-0"
                />
              </div>

              {filterSection === "root" ? (
                <div className="divide-y divide-border/50">
                  {[
                    { key: "status", label: "By Status" },
                    { key: "tag", label: "By Tags" },
                    { key: "priority", label: "By Priority" },
                    { key: "assignee", label: "By Assignee" },
                  ]
                    .filter((f) => f.label.toLowerCase().includes(filterSearch.toLowerCase()))
                    .map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setFilterSection(f.key as any)}
                        className="w-full flex items-center justify-between px-2 py-2 text-xs hover:bg-muted/50 rounded-lg cursor-pointer"
                      >
                        <span>{f.label}</span>
                        <ChevronRight className="size-3.5 text-muted-foreground" />
                      </button>
                    ))}
                </div>
              ) : (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setFilterSection("root")}
                    className="text-[11px] text-muted-foreground hover:text-foreground px-1 py-1 cursor-pointer flex items-center gap-1"
                  >
                    <X className="size-3" /> Back to categories
                  </button>
                  {filterSection === "status" &&
                    [{ key: "all", label: "All Statuses" }, ...states].map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setFilterStatus(st.key)}
                        className={cn(
                          "w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer",
                          filterStatus === st.key ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted/60"
                        )}
                      >
                        {st.label}
                      </button>
                    ))}
                  {filterSection === "priority" &&
                    ["all", "low", "medium", "high", "critical"].map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setFilterPriority(p)}
                        className={cn(
                          "w-full text-left px-2.5 py-1.5 rounded-lg text-xs capitalize cursor-pointer",
                          filterPriority === p ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted/60"
                        )}
                      >
                        {p}
                      </button>
                    ))}
                  {filterSection === "tag" &&
                    [{ id: "all", label: "all" }, ...tagsCatalog].map((tg) => (
                      <button
                        key={tg.id}
                        type="button"
                        onClick={() => setFilterTag(tg.label)}
                        className={cn(
                          "w-full text-left px-2.5 py-1.5 rounded-lg text-xs capitalize cursor-pointer",
                          filterTag === tg.label ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted/60"
                        )}
                      >
                        {tg.label}
                      </button>
                    ))}
                  {filterSection === "assignee" &&
                    [{ id: "all", name: "all" }, ...assignablePeople].map((m: any) => (
                      <button
                        key={m.id || m.email}
                        type="button"
                        onClick={() => setFilterAssignee(m.name)}
                        className={cn(
                          "w-full text-left px-2.5 py-1.5 rounded-lg text-xs capitalize cursor-pointer",
                          filterAssignee === m.name ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted/60"
                        )}
                      >
                        {m.name}
                      </button>
                    ))}
                </div>
              )}
            </PopoverContent>
          </Popover>

          {viewMode === "timeline" && (
            <div className="inline-flex items-center p-1 rounded-full bg-muted/60 border border-border/70">
              {(["today", "week", "month", "year"] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setTimelineScale(sc)}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs capitalize font-medium cursor-pointer",
                    timelineScale === sc ? "bg-card text-foreground shadow-xs font-semibold" : "text-muted-foreground"
                  )}
                >
                  {sc}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active View */}
      {/* Floating Bulk Action Bar */}
      {selectedTaskIds.size > 0 && canEditTask && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-primary/10 border border-primary/25 text-xs">
          <div className="flex items-center gap-2 font-semibold text-primary">
            <span>{selectedTaskIds.size} selected</span>
            <button
              type="button"
              onClick={() => setSelectedTaskIds(new Set())}
              className="text-muted-foreground hover:text-foreground underline font-normal cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {states.map((st) => (
              <Button
                key={st.key}
                type="button"
                size="xs"
                variant="outline"
                onClick={() => bulkTaskMutation.mutate({ action: "status", value: st.key })}
                className="h-7 text-[11px] bg-card"
              >
                Move to {st.label}
              </Button>
            ))}
            <Button
              type="button"
              size="xs"
              variant="destructive"
              onClick={() => bulkTaskMutation.mutate({ action: "delete" })}
              className="h-7 text-[11px]"
            >
              Delete Selected
            </Button>
          </div>
        </div>
      )}

      {/* Utility Row: Custom Statuses + CSV Export */}
      <div className="flex items-center justify-end gap-2">
        {canManageStates && (
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="xs" className="h-8 text-xs gap-1.5 rounded-full px-3">
                <i className="ph ph-columns text-sm" />
                Customize Columns ({states.length})
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-3 rounded-2xl space-y-2">
              <div className="text-xs font-semibold">Workflow Statuses</div>
              <div className="space-y-1 max-h-44 overflow-y-auto">
                {states.map((st) => (
                  <div key={st.key} className="flex items-center justify-between px-2 py-1 rounded-lg bg-muted/40 text-xs">
                    <span>{st.label}</span>
                    {states.length > 2 && st.key !== "done" && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = states.filter((s) => s.key !== st.key);
                          api.put(`/projects/${project.id}/workflow-states`, { taskStates: next }).then(() => invalidateProject());
                        }}
                        className="text-rose-500 hover:underline text-[11px] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5 pt-1 border-t border-border/50">
                <Input
                  value={newColumnLabel}
                  onChange={(e) => setNewColumnLabel(e.target.value)}
                  placeholder="New status (e.g. QA Review)..."
                  className="h-7 text-xs flex-1"
                />
                <Button
                  type="button"
                  size="xs"
                  variant="primary"
                  disabled={!newColumnLabel.trim()}
                  onClick={() => {
                    const next = [
                      ...states,
                      {
                        key: newColumnLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"),
                        label: newColumnLabel.trim(),
                        color: "#0284c7",
                        hidden: false,
                        order: states.length,
                      },
                    ];
                    api.put(`/projects/${project.id}/workflow-states`, { taskStates: next }).then(() => {
                      setNewColumnLabel("");
                      toast.success("Workflow column added");
                      invalidateProject();
                    });
                  }}
                  className="h-7 text-xs"
                >
                  Add
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        )}
        <Button
          type="button"
          variant="outline"
          size="xs"
          data-testid="btn-export-tasks-csv"
          onClick={handleExportCsv}
          className="h-8 text-xs gap-1.5 rounded-full px-3"
        >
          <CsvIcon className="size-3.5" />
          Export CSV
        </Button>
      </div>

      {viewMode === "kanban" && (
        <TasksKanbanView
          states={states}
          tagsCatalog={tagsCatalog}
          tasks={filteredTasks}
          canCreateTask={canCreateTask}
          canEditTask={canEditTask}
          canManageStates={canManageStates}
          onCreateInColumn={(statusKey) => {
            setActiveTask(null);
            setCreateStatus(statusKey);
            setCreateSlotIso(undefined);
            setDrawerOpen(true);
          }}
          onOpenTask={(t) => {
            setActiveTask(t);
            setDrawerOpen(true);
          }}
          onMoveTask={(taskId, nextStatus) =>
            updateTaskMutation.mutate({ taskId, patch: { status: nextStatus } })
          }
          onToggleSubtask={(t, subId) => {
            const nextSubs = (t.subtasks || []).map((s) =>
              s.id === subId ? { ...s, done: !s.done } : s
            );
            updateTaskMutation.mutate({ taskId: t.id, patch: { subtasks: nextSubs } });
          }}
          onAddInlineSubtask={(t, title) => {
            const nextSubs = [...(t.subtasks || []), { id: `sub-${Date.now()}`, title, done: false }];
            updateTaskMutation.mutate({ taskId: t.id, patch: { subtasks: nextSubs } });
          }}
          onUpdateStates={(nextStates) =>
            updateMetaMutation.mutate({ taskStates: nextStates })
          }
        />
      )}

      {viewMode === "table" && (
        <TasksTableView
          states={states}
          tagsCatalog={tagsCatalog}
          tasks={filteredTasks}
          selectedIds={selectedTaskIds}
          canCreateTask={canCreateTask}
          canEditTask={canEditTask}
          onToggleSelect={(taskId) => {
            setSelectedTaskIds((prev) => {
              const next = new Set(prev);
              if (next.has(taskId)) next.delete(taskId);
              else next.add(taskId);
              return next;
            });
          }}
          onToggleSelectGroup={(groupIds) => {
            setSelectedTaskIds((prev) => {
              const next = new Set(prev);
              const allIn = groupIds.every((id) => next.has(id));
              for (const id of groupIds) {
                if (allIn) next.delete(id);
                else next.add(id);
              }
              return next;
            });
          }}
          onCreateInColumn={(statusKey) => {
            setActiveTask(null);
            setCreateStatus(statusKey);
            setDrawerOpen(true);
          }}
          onOpenTask={(t) => {
            setActiveTask(t);
            setDrawerOpen(true);
          }}
          onUpdateTaskField={(taskId, patch) =>
            updateTaskMutation.mutate({ taskId, patch })
          }
          onAddTagToCatalog={(label) =>
            updateMetaMutation.mutate({
              tagsCatalog: [...tagsCatalog, { id: `tag-${Date.now()}`, label, color: "#0284c7" }],
            })
          }
        />
      )}

      {viewMode === "timeline" && (
        <TasksTimelineView
          tasks={filteredTasks}
          scale={timelineScale}
          canCreateTask={canCreateTask}
          onOpenTask={(t) => {
            setActiveTask(t);
            setDrawerOpen(true);
          }}
          onCreateAtSlot={(dayIndex, hour) => {
            const base = new Date();
            const diff = dayIndex - base.getDay();
            base.setDate(base.getDate() + diff);
            base.setHours(hour, 0, 0, 0);
            setActiveTask(null);
            setCreateStatus("todo");
            setCreateSlotIso(base.toISOString());
            setDrawerOpen(true);
          }}
        />
      )}

      {viewMode === "calendar" && (
        <TasksCalendarView
          tasks={filteredTasks}
          canCreateTask={canCreateTask}
          onOpenTask={(t) => {
            setActiveTask(t);
            setDrawerOpen(true);
          }}
          onCreateOnDate={(isoDate) => {
            setActiveTask(null);
            setCreateStatus("todo");
            setCreateSlotIso(new Date(`${isoDate}T10:00:00`).toISOString());
            setDrawerOpen(true);
          }}
        />
      )}

      {viewMode === "sprints" && (
        <TasksSprintsView
          projectId={project.id}
          tasks={filteredTasks}
          canEditTask={canEditTask}
          onOpenTask={(t) => {
            setActiveTask(t);
            setDrawerOpen(true);
          }}
          onAssignSprint={async (taskId, nextSprintId) => {
            await updateTaskMutation.mutateAsync({ taskId, patch: { sprintId: nextSprintId } });
            queryClient.invalidateQueries({ queryKey: ["project-sprints", project.id] });
          }}
        />
      )}

      <TaskDetailDrawer
        open={drawerOpen}
        projectId={project.id}
        task={resolvedActiveTask}
        allTasks={tasks}
        sprints={sprints}
        defaultStatus={createStatus}
        defaultScheduledStart={createSlotIso}
        states={states}
        tagsCatalog={tagsCatalog}
        members={assignablePeople}
        currentUserName={currentUserName}
        canEdit={activeTask ? canEditTask : canCreateTask}
        canDelete={canDeleteTask}
        onClose={() => setDrawerOpen(false)}
        onSubmitTask={async (payload) => {
          if (payload.id) {
            await updateTaskMutation.mutateAsync({ taskId: payload.id, patch: payload });
            if (!payload.newComment) toast.success("Task updated");
          } else {
            await createTaskMutation.mutateAsync(payload);
          }
        }}
        onDeleteTask={async (taskId) => {
          await deleteTaskMutation.mutateAsync(taskId);
        }}
        onAddTagToCatalog={(label) =>
          updateMetaMutation.mutate({
            tagsCatalog: [...tagsCatalog, { id: `tag-${Date.now()}`, label, color: "#0284c7" }],
          })
        }
      />
    </div>
  );
}
