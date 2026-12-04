"use client";

import React, { useState } from "react";
import {
  Plus,
  MoreVertical,
  Paperclip,
  MessageSquare,
  CheckCircle2,
  Hourglass,
  Sparkles,
  Pencil,
  SlidersHorizontal,
  EyeOff,
  Check,
  Eye,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getInitials,
  COLOR_PALETTE,
  type ProjectTaskItem,
  type ProjectTaskState,
  type ProjectTagDef,
} from "../types";

export const PRIORITY_STYLE: Record<string, { label: string; badge: string }> = {
  high: {
    label: "High",
    badge: "bg-rose-500/10 text-rose-600 border border-rose-500/20",
  },
  medium: {
    label: "Medium",
    badge: "bg-amber-500/15 text-amber-700 border border-amber-500/25",
  },
  low: {
    label: "Low",
    badge: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20",
  },
  critical: {
    label: "Critical",
    badge: "bg-violet-500/10 text-violet-700 border border-violet-500/20",
  },
};

export function getTagStyle(tag: string, tagsCatalog: ProjectTagDef[]): string {
  const lower = tag.toLowerCase();
  if (lower.includes("wireframe")) return "bg-sky-500/10 text-sky-700 border-sky-500/20";
  if (lower.includes("marketing")) return "bg-pink-500/10 text-pink-700 border-pink-500/20";
  if (lower.includes("ux")) return "bg-lime-500/15 text-lime-700 border-lime-500/25";
  if (lower.includes("graphic")) return "bg-orange-500/10 text-orange-700 border-orange-500/20";
  if (lower.includes("ui")) return "bg-violet-500/10 text-violet-700 border-violet-500/20";
  const found = tagsCatalog.find((t) => t.label.toLowerCase() === lower);
  if (found) return "bg-slate-500/10 text-slate-700 border-slate-500/20";
  return "bg-muted text-muted-foreground border-border/60";
}

function getColumnIcon(key: string) {
  if (key === "done") return <CheckCircle2 className="size-4 text-emerald-600" />;
  if (key === "in_progress") return <Hourglass className="size-4 text-amber-600" />;
  return <Sparkles className="size-4 text-slate-500" />;
}

interface TasksKanbanViewProps {
  states: ProjectTaskState[];
  tagsCatalog: ProjectTagDef[];
  tasks: ProjectTaskItem[];
  canCreateTask: boolean;
  canEditTask: boolean;
  canManageStates: boolean;
  onCreateInColumn: (statusKey: string) => void;
  onOpenTask: (task: ProjectTaskItem) => void;
  onMoveTask: (taskId: string, nextStatus: string) => void;
  onToggleSubtask: (task: ProjectTaskItem, subtaskId: string) => void;
  onAddInlineSubtask: (task: ProjectTaskItem, title: string) => void;
  onUpdateStates: (nextStates: ProjectTaskState[]) => void;
}

export function TasksKanbanView({
  states,
  tagsCatalog,
  tasks,
  canCreateTask,
  canEditTask,
  canManageStates,
  onCreateInColumn,
  onOpenTask,
  onMoveTask,
  onToggleSubtask,
  onAddInlineSubtask,
  onUpdateStates,
}: TasksKanbanViewProps) {
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [addingSubtaskFor, setAddingSubtaskFor] = useState<string | null>(null);
  const [subtaskText, setSubtaskText] = useState("");
  const [editingStateKey, setEditingStateKey] = useState<string | null>(null);
  const [stateLabelDraft, setStateLabelDraft] = useState("");

  const orderedStates = [...states].sort((a, b) => a.order - b.order);
  const visibleStates = orderedStates.filter((s) => !s.hidden);
  const hiddenStates = orderedStates.filter((s) => s.hidden);

  const handleRenameState = (key: string) => {
    const clean = stateLabelDraft.trim();
    if (!clean) {
      setEditingStateKey(null);
      return;
    }
    onUpdateStates(states.map((s) => (s.key === key ? { ...s, label: clean } : s)));
    setEditingStateKey(null);
  };

  const handleColorState = (key: string, color: string) => {
    onUpdateStates(states.map((s) => (s.key === key ? { ...s, color } : s)));
  };

  const handleToggleHideState = (key: string, hidden: boolean) => {
    onUpdateStates(states.map((s) => (s.key === key ? { ...s, hidden } : s)));
  };

  return (
    <div className="space-y-3" data-testid="tasks-kanban-view">
      {hiddenStates.length > 0 && canManageStates && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground bg-muted/40 px-3 py-2 rounded-xl border border-border/60">
          <span>Hidden columns:</span>
          {hiddenStates.map((hs) => (
            <button
              key={hs.key}
              type="button"
              onClick={() => handleToggleHideState(hs.key, false)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-card border border-border/80 hover:border-primary text-foreground cursor-pointer"
            >
              <Eye className="size-3 text-primary" />
              Show {hs.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
        {visibleStates.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);
          const isDropTarget = dragOverCol === col.key;

          return (
            <div
              key={col.key}
              data-testid={`kanban-col-${col.key}`}
              onDragOver={(e) => {
                if (!canEditTask) return;
                e.preventDefault();
                setDragOverCol(col.key);
              }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverCol(null);
                if (canEditTask && dragTaskId) {
                  onMoveTask(dragTaskId, col.key);
                }
                setDragTaskId(null);
              }}
              className={cn(
                "space-y-3 rounded-2xl transition-colors",
                isDropTarget && "ring-2 ring-primary/60 bg-primary/5 p-1.5 -m-1.5"
              )}
            >
              {/* Column Header Pill */}
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-muted/50 border border-border/70">
                <div className="flex items-center gap-2 min-w-0">
                  {getColumnIcon(col.key)}
                  {editingStateKey === col.key ? (
                    <Input
                      value={stateLabelDraft}
                      onChange={(e) => setStateLabelDraft(e.target.value)}
                      onBlur={() => handleRenameState(col.key)}
                      onKeyDown={(e) => e.key === "Enter" && handleRenameState(col.key)}
                      autoFocus
                      className="h-6 text-xs px-2 w-32"
                    />
                  ) : (
                    <span className="text-sm font-semibold text-foreground truncate">{col.label}</span>
                  )}
                  <span className="text-xs font-medium text-muted-foreground">{colTasks.length}</span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canCreateTask && (
                    <button
                      type="button"
                      data-testid={`btn-kanban-add-${col.key}`}
                      onClick={() => onCreateInColumn(col.key)}
                      className="size-6 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-card cursor-pointer"
                      title={`Add task to ${col.label}`}
                    >
                      <Plus className="size-4" />
                    </button>
                  )}

                  {canManageStates && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          data-testid={`btn-kanban-state-menu-${col.key}`}
                          className="size-6 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-card cursor-pointer"
                          title="Column Settings"
                        >
                          <MoreVertical className="size-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-60 p-2 rounded-2xl space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStateKey(col.key);
                            setStateLabelDraft(col.label);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-xl hover:bg-muted/70 cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Pencil className="size-3.5 text-muted-foreground" />
                            Rename
                          </span>
                        </button>
                        <div className="px-3 py-2 space-y-1.5 rounded-xl bg-muted/30">
                          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                            <SlidersHorizontal className="size-3.5 text-muted-foreground" />
                            Edit Status Color
                          </div>
                          <div className="flex items-center gap-1.5 pt-1">
                            {COLOR_PALETTE.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => handleColorState(col.key, c)}
                                className={cn(
                                  "size-4 rounded-full border border-white cursor-pointer",
                                  col.color === c && "ring-2 ring-primary"
                                )}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center justify-between px-3 py-2 text-xs font-medium rounded-xl hover:bg-muted/70">
                          <span className="flex items-center gap-2">
                            <EyeOff className="size-3.5 text-muted-foreground" />
                            Hide This Column
                          </span>
                          <Switch
                            checked={Boolean(col.hidden)}
                            onCheckedChange={(checked) => handleToggleHideState(col.key, checked)}
                          />
                        </div>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>

              {/* Cards Stack */}
              <div className="space-y-3.5">
                {colTasks.length === 0 ? (
                  <div className="border border-dashed border-border/80 rounded-2xl p-6 text-center text-xs text-muted-foreground">
                    No tasks in {col.label}
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const pStyle = PRIORITY_STYLE[task.priority] || PRIORITY_STYLE.medium;
                    const primaryTag = task.tags?.[0];
                    const attachmentsCount = (task as any).attachmentsCount ?? 0;
                    const commentsCount = task.comments?.length || 0;
                    const progressColor = task.progress >= 100 ? "bg-emerald-600" : "bg-primary";

                    return (
                      <div
                        key={task.id}
                        data-testid={`kanban-card-${task.id}`}
                        draggable={canEditTask}
                        onDragStart={() => setDragTaskId(task.id)}
                        onDragEnd={() => {
                          setDragTaskId(null);
                          setDragOverCol(null);
                        }}
                        onClick={() => onOpenTask(task)}
                        className="bg-card border border-border/80 rounded-2xl p-4 shadow-2xs hover:shadow-sm hover:border-border transition-all cursor-pointer space-y-3"
                      >
                        {/* Badges & Task Key */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-md text-[11px] font-medium",
                                pStyle.badge
                              )}
                            >
                              {pStyle.label}
                            </span>
                            {primaryTag && (
                              <span
                                className={cn(
                                  "px-2 py-0.5 rounded-md text-[11px] font-medium border",
                                  getTagStyle(primaryTag, tagsCatalog)
                                )}
                              >
                                {primaryTag}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-muted-foreground shrink-0">
                            {task.taskKey}
                          </span>
                        </div>

                        {/* Optional Cover Preview */}
                        {task.coverUrl && (
                          <div className="rounded-xl overflow-hidden border border-border/60 bg-muted/30 max-h-36">
                            <img
                              src={task.coverUrl}
                              alt={task.title}
                              className="w-full h-32 object-cover"
                            />
                          </div>
                        )}

                        {/* Title & Subtitle */}
                        <div className="space-y-1">
                          <h4 className="text-sm font-semibold text-foreground leading-snug">
                            {task.title}
                          </h4>
                          {task.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {task.description}
                            </p>
                          )}
                        </div>

                        {/* Subtasks Checklist */}
                        {(task.subtasks?.length > 0 || canEditTask) && (
                          <div
                            className="space-y-1.5 pt-1 border-t border-border/50"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {task.subtasks.map((sub) => (
                              <label
                                key={sub.id}
                                className="flex items-center gap-2 text-xs py-0.5 cursor-pointer text-foreground/85 hover:text-foreground"
                              >
                                <button
                                  type="button"
                                  disabled={!canEditTask}
                                  onClick={() => onToggleSubtask(task, sub.id)}
                                  className={cn(
                                    "size-4 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer",
                                    sub.done
                                      ? "bg-primary border-primary text-primary-foreground"
                                      : "border-muted-foreground/40 bg-background"
                                  )}
                                >
                                  {sub.done && <Check className="size-2.5" />}
                                </button>
                                <span className={cn("truncate", sub.done && "line-through text-muted-foreground")}>
                                  {sub.title}
                                </span>
                              </label>
                            ))}

                            {canEditTask && (
                              addingSubtaskFor === task.id ? (
                                <div className="flex items-center gap-1.5 pt-1">
                                  <Input
                                    value={subtaskText}
                                    onChange={(e) => setSubtaskText(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" && subtaskText.trim()) {
                                        onAddInlineSubtask(task, subtaskText.trim());
                                        setSubtaskText("");
                                        setAddingSubtaskFor(null);
                                      } else if (e.key === "Escape") {
                                        setAddingSubtaskFor(null);
                                      }
                                    }}
                                    placeholder="Subtask name..."
                                    autoFocus
                                    className="h-7 text-xs flex-1"
                                  />
                                  <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    onClick={() => {
                                      if (subtaskText.trim()) {
                                        onAddInlineSubtask(task, subtaskText.trim());
                                        setSubtaskText("");
                                      }
                                      setAddingSubtaskFor(null);
                                    }}
                                    className="h-7 px-2 text-xs"
                                  >
                                    Add
                                  </Button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAddingSubtaskFor(task.id);
                                    setSubtaskText("");
                                  }}
                                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground pt-1 cursor-pointer"
                                >
                                  <Plus className="size-3.5" />
                                  Add Subtask
                                </button>
                              )
                            )}
                          </div>
                        )}

                        {/* Progress Bar */}
                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-muted-foreground font-medium">Progress</span>
                            <span className="font-semibold text-foreground">
                              {String(task.progress).padStart(2, "0")}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className={cn("h-full rounded-full transition-all", progressColor)}
                              style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }}
                            />
                          </div>
                        </div>

                        {/* Footer: Avatars & Counters */}
                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center -space-x-2">
                            {(task.assignees?.length > 0
                              ? task.assignees
                              : [{ name: task.assignee, avatarUrl: null }]
                            )
                              .slice(0, 4)
                              .map((person, idx) => (
                                <Avatar
                                  key={`${person.name}-${idx}`}
                                  className="size-6 border-2 border-card"
                                >
                                  {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                                  <AvatarFallback className="text-[9px] font-semibold bg-primary/15 text-primary">
                                    {getInitials(person.name)}
                                  </AvatarFallback>
                                </Avatar>
                              ))}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Paperclip className="size-3.5" />
                              {attachmentsCount}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare className="size-3.5" />
                              {commentsCount}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
