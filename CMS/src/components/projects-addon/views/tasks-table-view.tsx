"use client";

import React, { useState } from "react";
import {
  Plus,
  MoreVertical,
  ChevronRight,
  GripVertical,
  Search,
  Circle,
  Hourglass,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getInitials,
  type ProjectTaskItem,
  type ProjectTaskState,
  type ProjectTagDef,
} from "../types";
import { PRIORITY_STYLE, getTagStyle } from "./tasks-kanban-view";

function getStateIcon(key: string) {
  if (key === "done" || key === "completed") return <CheckCircle2 className="size-4 text-emerald-600" />;
  if (key === "in_progress") return <Hourglass className="size-4 text-amber-600" />;
  return <Circle className="size-4 text-slate-500" />;
}

const PRIORITY_OPTIONS: { value: ProjectTaskItem["priority"]; label: string; cls: string }[] = [
  { value: "low", label: "Low Priority", cls: "bg-emerald-500/10 text-emerald-700" },
  { value: "high", label: "High Priority", cls: "bg-rose-500/10 text-rose-600" },
  { value: "medium", label: "Medium Priority", cls: "bg-amber-500/15 text-amber-700" },
  { value: "critical", label: "Critical Priority", cls: "bg-violet-500/10 text-violet-700" },
];

interface TasksTableViewProps {
  states: ProjectTaskState[];
  tagsCatalog: ProjectTagDef[];
  tasks: ProjectTaskItem[];
  selectedIds?: Set<string>;
  canCreateTask: boolean;
  canEditTask: boolean;
  onToggleSelect?: (taskId: string) => void;
  onToggleSelectGroup?: (taskIds: string[]) => void;
  onCreateInColumn: (statusKey: string) => void;
  onOpenTask: (task: ProjectTaskItem) => void;
  onUpdateTaskField: (taskId: string, patch: Partial<ProjectTaskItem>) => void;
  onAddTagToCatalog: (label: string) => void;
}

export function TasksTableView({
  states,
  tagsCatalog,
  tasks,
  selectedIds,
  canCreateTask,
  canEditTask,
  onToggleSelect,
  onToggleSelectGroup,
  onCreateInColumn,
  onOpenTask,
  onUpdateTaskField,
  onAddTagToCatalog,
}: TasksTableViewProps) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [stateSearch, setStateSearch] = useState("");
  const [tagSearch, setTagSearch] = useState("");
  const [newTagInput, setNewTagInput] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);

  const visibleStates = [...states]
    .filter((s) => !s.hidden)
    .sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-6" data-testid="tasks-table-view">
      {visibleStates.map((group) => {
        const groupTasks = tasks.filter((t) => t.status === group.key);
        const isExpanded = Boolean(expandedGroups[group.key]);
        const displayedTasks = isExpanded ? groupTasks : groupTasks.slice(0, 5);

        return (
          <div key={group.key} data-table-group={group.key} className="space-y-2.5">
            {/* Group Header Pill + See More */}
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-muted/60 border border-border/70">
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer"
                    >
                      {getStateIcon(group.key)}
                      <span>{group.label}</span>
                      <span className="text-muted-foreground font-medium">{groupTasks.length}</span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-56 p-2 rounded-2xl space-y-1.5">
                    <div className="relative">
                      <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                      <Input
                        value={stateSearch}
                        onChange={(e) => setStateSearch(e.target.value)}
                        placeholder="Search states..."
                        className="h-8 pl-8 text-xs rounded-xl bg-muted/50 border-0"
                      />
                    </div>
                    <div className="divide-y divide-border/50">
                      {visibleStates
                        .filter((s) => s.label.toLowerCase().includes(stateSearch.toLowerCase()))
                        .map((st) => (
                          <button
                            key={st.key}
                            type="button"
                            onClick={() => {
                              const target = document.querySelector(`[data-table-group="${st.key}"]`);
                              target?.scrollIntoView({ behavior: "smooth", block: "start" });
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium text-foreground hover:bg-muted/60 rounded-lg cursor-pointer"
                          >
                            <span className="flex items-center gap-2">
                              {getStateIcon(st.key)}
                              <span>{st.label}</span>
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {tasks.filter((t) => t.status === st.key).length}
                            </span>
                          </button>
                        ))}
                    </div>
                  </PopoverContent>
                </Popover>

                {canCreateTask && (
                  <button
                    type="button"
                    onClick={() => onCreateInColumn(group.key)}
                    className="text-muted-foreground hover:text-foreground cursor-pointer ml-1"
                    title={`Add task in ${group.label}`}
                  >
                    <Plus className="size-3.5" />
                  </button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground cursor-pointer inline-flex items-center"
                      title={`${group.label} group options`}
                    >
                      <MoreVertical className="size-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    {canCreateTask && (
                      <DropdownMenuItem onClick={() => onCreateInColumn(group.key)}>
                        Add Task to {group.label}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onClick={() =>
                        setExpandedGroups((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                      }
                    >
                      {isExpanded ? "Collapse Group" : "Show All Tasks"}
                    </DropdownMenuItem>
                    {onToggleSelectGroup && groupTasks.length > 0 && (
                      <DropdownMenuItem onClick={() => onToggleSelectGroup(groupTasks.map((t) => t.id))}>
                        Toggle Select Group ({groupTasks.length})
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {groupTasks.length > 5 && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedGroups((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {isExpanded ? "Show less" : "See more"}
                  <ChevronRight className={cn("size-3.5 transition-transform", isExpanded && "rotate-90")} />
                </button>
              )}
            </div>

            {/* Table Block */}
            <div className="overflow-x-auto border border-border/80 rounded-2xl bg-card">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/40 border-b border-border/70 text-[11px] font-medium text-muted-foreground">
                    {onToggleSelect && (
                      <th className="p-3 w-10">
                        <input
                          type="checkbox"
                          checked={
                            groupTasks.length > 0 &&
                            groupTasks.every((gt) => selectedIds?.has(gt.id))
                          }
                          onChange={() => onToggleSelectGroup?.(groupTasks.map((gt) => gt.id))}
                          className="rounded border-border cursor-pointer"
                          title={`Select all in ${group.label}`}
                        />
                      </th>
                    )}
                    <th className="p-3 w-[230px]">Task</th>
                    <th className="p-3 min-w-[220px]">Description</th>
                    <th className="p-3 w-[150px]">Assignee</th>
                    <th className="p-3 w-[110px]">Priority</th>
                    <th className="p-3 w-[140px]">Type</th>
                    <th className="p-3 w-[150px]">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {displayedTasks.length === 0 ? (
                    <tr>
                      <td colSpan={onToggleSelect ? 7 : 6} className="p-5 text-center text-muted-foreground">
                        No tasks in {group.label}
                      </td>
                    </tr>
                  ) : (
                    displayedTasks.map((task) => {
                      const pStyle = PRIORITY_STYLE[task.priority] || PRIORITY_STYLE.medium;
                      const primaryTag = task.tags?.[0] || "Set Tag";
                      const progressBarCls =
                        task.progress >= 100 ? "bg-emerald-600" : "bg-primary";

                      return (
                        <tr
                          key={task.id}
                          data-testid={`table-row-${task.id}`}
                          className="hover:bg-muted/30 transition-colors"
                        >
                          {onToggleSelect && (
                            <td className="p-3">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedIds?.has(task.id))}
                                onChange={() => onToggleSelect(task.id)}
                                className="rounded border-border cursor-pointer"
                              />
                            </td>
                          )}
                          <td
                            onClick={() => onOpenTask(task)}
                            className="p-3 font-medium text-foreground cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <GripVertical className="size-3.5 text-muted-foreground/60 shrink-0" />
                              <span className="truncate max-w-[170px]">{task.title}</span>
                              {Array.isArray(task.blockedByTaskIds) && task.blockedByTaskIds.length > 0 && (
                                <span
                                  title={`Blocked by ${task.blockedByTaskIds.length} task(s)`}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 text-[10px] font-semibold"
                                >
                                  Blocked
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            onClick={() => onOpenTask(task)}
                            className="p-3 text-muted-foreground cursor-pointer"
                          >
                            <span className="line-clamp-2">{task.description || "—"}</span>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center -space-x-1.5">
                              {(task.assignees?.length > 0
                                ? task.assignees
                                : [{ name: task.assignee, avatarUrl: null }]
                              )
                                .slice(0, 4)
                                .map((person, idx) => (
                                  <Avatar key={`${person.name}-${idx}`} className="size-6 border-2 border-card">
                                    {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                                    <AvatarFallback className="text-[9px] font-semibold bg-primary/15 text-primary">
                                      {getInitials(person.name)}
                                    </AvatarFallback>
                                  </Avatar>
                                ))}
                            </div>
                          </td>

                          {/* Inline Priority Picker */}
                          <td className="p-3">
                            {canEditTask ? (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <button
                                    type="button"
                                    data-testid={`table-priority-${task.id}`}
                                    className={cn(
                                      "px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer hover:opacity-90",
                                      pStyle.badge
                                    )}
                                  >
                                    {pStyle.label}
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent align="start" className="w-44 p-1.5 rounded-2xl space-y-1">
                                  {PRIORITY_OPTIONS.map((opt) => (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() =>
                                        onUpdateTaskField(task.id, { priority: opt.value })
                                      }
                                      className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-muted/60 cursor-pointer flex items-center"
                                    >
                                      <span
                                        className={cn(
                                          "px-2 py-0.5 rounded-md text-[11px] font-medium",
                                          opt.cls
                                        )}
                                      >
                                        {opt.label}
                                      </span>
                                    </button>
                                  ))}
                                </PopoverContent>
                              </Popover>
                            ) : (
                              <span className={cn("px-2.5 py-1 rounded-md text-[11px] font-medium", pStyle.badge)}>
                                {pStyle.label}
                              </span>
                            )}
                          </td>

                          {/* Inline Tag Picker + Create New Tag */}
                          <td className="p-3">
                            {canEditTask ? (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <button
                                    type="button"
                                    data-testid={`table-tag-${task.id}`}
                                    className={cn(
                                      "px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer hover:opacity-90",
                                      task.tags?.length
                                        ? getTagStyle(primaryTag, tagsCatalog)
                                        : "bg-muted text-muted-foreground border-border/60"
                                    )}
                                  >
                                    {primaryTag}
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent align="start" className="w-56 p-2 rounded-2xl space-y-2">
                                  <div className="relative">
                                    <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                                    <Input
                                      value={tagSearch}
                                      onChange={(e) => setTagSearch(e.target.value)}
                                      placeholder="Search tags..."
                                      className="h-8 pl-8 text-xs rounded-xl bg-muted/50 border-0"
                                    />
                                  </div>
                                  <div className="space-y-1 max-h-40 overflow-y-auto divide-y divide-border/40">
                                    {tagsCatalog
                                      .filter((t) =>
                                        t.label.toLowerCase().includes(tagSearch.toLowerCase())
                                      )
                                      .map((tg) => {
                                        const currentTags = Array.isArray(task.tags) ? task.tags : [];
                                        const hasTag = currentTags.includes(tg.label);
                                        return (
                                          <button
                                            key={tg.id}
                                            type="button"
                                            onClick={() =>
                                              onUpdateTaskField(task.id, {
                                                tags: hasTag
                                                  ? currentTags.filter((x) => x !== tg.label)
                                                  : [...currentTags, tg.label],
                                              })
                                            }
                                            className="w-full text-left py-1.5 px-1 cursor-pointer flex items-center justify-between hover:bg-muted/50 rounded-md"
                                          >
                                            <span
                                              className={cn(
                                                "px-2.5 py-0.5 rounded-md text-[11px] font-medium border",
                                                getTagStyle(tg.label, tagsCatalog)
                                              )}
                                            >
                                              {tg.label}
                                            </span>
                                            {hasTag && <CheckCircle2 className="size-3.5 text-primary shrink-0" />}
                                          </button>
                                        );
                                      })}
                                  </div>
                                  {creatingTag ? (
                                    <div className="flex items-center gap-1 pt-1 border-t border-border/50">
                                      <Input
                                        value={newTagInput}
                                        onChange={(e) => setNewTagInput(e.target.value)}
                                        placeholder="New tag..."
                                        className="h-7 text-xs flex-1"
                                        autoFocus
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter" && newTagInput.trim()) {
                                            const lbl = newTagInput.trim();
                                            onAddTagToCatalog(lbl);
                                            onUpdateTaskField(task.id, { tags: [lbl] });
                                            setNewTagInput("");
                                            setCreatingTag(false);
                                          }
                                        }}
                                      />
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setCreatingTag(true)}
                                      className="w-full pt-2 border-t border-border/50 text-xs font-medium text-primary hover:text-primary/80 flex items-center justify-center gap-1 cursor-pointer"
                                    >
                                      <Plus className="size-3.5" />
                                      Create New Tag
                                    </button>
                                  )}
                                </PopoverContent>
                              </Popover>
                            ) : (
                              <span
                                className={cn(
                                  "px-2.5 py-1 rounded-md text-[11px] font-medium border",
                                  getTagStyle(primaryTag, tagsCatalog)
                                )}
                              >
                                {primaryTag}
                              </span>
                            )}
                          </td>

                          {/* Progress Cell */}
                          <td className="p-3">
                            <div className="flex items-center gap-2.5">
                              <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                                <div
                                  className={cn("h-full rounded-full transition-all", progressBarCls)}
                                  style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-medium text-muted-foreground w-8 text-right">
                                {String(task.progress).padStart(2, "0")}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
