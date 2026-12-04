"use client";

import React from "react";
import { AlertCircle, Paperclip, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  getInitials,
  type ProjectTaskItem,
  type TimelineScale,
} from "../types";

const WEEK_DAYS = [
  { key: 1, label: "MON 6" },
  { key: 2, label: "TUE 7" },
  { key: 3, label: "WED 8" },
  { key: 4, label: "THU 9" },
  { key: 5, label: "FRI 10" },
];

const HOURS = [
  { hour: 9, label: "09:00" },
  { hour: 10, label: "10:00" },
  { hour: 11, label: "11:00" },
  { hour: 12, label: "12:00" },
  { hour: 13, label: "01:00" },
  { hour: 14, label: "02:00" },
  { hour: 15, label: "03:00" },
  { hour: 16, label: "04:00" },
];

interface TasksTimelineViewProps {
  tasks: ProjectTaskItem[];
  scale: TimelineScale;
  canCreateTask: boolean;
  onOpenTask: (task: ProjectTaskItem) => void;
  onCreateAtSlot: (dayIndex: number, hour: number) => void;
}

export function TasksTimelineView({
  tasks,
  scale,
  canCreateTask,
  onOpenTask,
  onCreateAtSlot,
}: TasksTimelineViewProps) {
  const days = scale === "today" ? [WEEK_DAYS[0]] : WEEK_DAYS;

  const getBlockVariant = (task: ProjectTaskItem, index: number) => {
    const isOverdue =
      task.status !== "done" && task.dueDate && new Date(task.dueDate).getTime() < Date.now();
    if (isOverdue || task.priority === "critical") {
      return {
        wrapper: "bg-rose-500/10 border-rose-500/20",
        overdue: true,
      };
    }
    if (task.status === "done") {
      return {
        wrapper: "bg-lime-500/15 border-lime-500/25",
        overdue: false,
      };
    }
    if (task.status === "in_progress" || index % 3 === 1) {
      return {
        wrapper: "bg-amber-500/12 border-amber-500/20",
        overdue: false,
      };
    }
    return {
      wrapper: "bg-card border-border/80",
      overdue: false,
    };
  };

  return (
    <div className="overflow-x-auto border border-border/80 rounded-2xl bg-card p-3" data-testid="tasks-timeline-view">
      <div className="min-w-[820px]">
        {/* Day Header */}
        <div
          className="grid gap-3 pb-3 border-b border-border/60"
          style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}
        >
          <div />
          {days.map((d) => (
            <div key={d.key} className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase px-1">
              {d.label}
            </div>
          ))}
        </div>

        {/* Hour Grid + Mapped Cards */}
        <div
          className="grid gap-3 pt-3"
          style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}
        >
          {/* Time Ruler */}
          <div className="space-y-10 pt-1">
            {HOURS.map((h) => (
              <div key={h.hour} className="text-[11px] text-muted-foreground font-medium">
                {h.label}
              </div>
            ))}
          </div>

          {/* Day Columns */}
          {days.map((day, dIdx) => {
            const colTasks = tasks.filter((t, tIdx) => {
              if (t.scheduledStart) {
                const dt = new Date(t.scheduledStart);
                if (!Number.isNaN(dt.getTime())) {
                  const wd = dt.getDay(); // 1..5
                  return wd === day.key || (scale === "today" && dIdx === 0);
                }
              }
              return tIdx % days.length === dIdx;
            });

            return (
              <div key={day.key} className="space-y-3 border-l border-border/50 pl-3">
                {colTasks.map((task, idx) => {
                  const variant = getBlockVariant(task, idx);
                  const commentsCount = task.comments?.length || 0;
                  return (
                    <div
                      key={task.id}
                      onClick={() => onOpenTask(task)}
                      className={cn(
                        "rounded-2xl border p-3.5 shadow-2xs hover:shadow-sm transition-all cursor-pointer space-y-2.5",
                        variant.wrapper
                      )}
                    >
                      {variant.overdue && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                          <AlertCircle className="size-3.5" />
                          Overdue
                        </div>
                      )}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] font-mono text-primary font-semibold">{task.taskKey}</span>
                          {Array.isArray(task.blockedByTaskIds) && task.blockedByTaskIds.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 text-[10px] font-semibold">
                              <i className="ph ph-lock-simple text-[10px]" />
                              Depends on {task.blockedByTaskIds.length}
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-semibold text-foreground leading-snug">
                          {task.title}
                        </h4>
                        {task.description && (
                          <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                            {task.description}
                          </p>
                        )}
                        {Array.isArray(task.blockedByTaskIds) && task.blockedByTaskIds.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {task.blockedByTaskIds.map((bid) => {
                              const dep = tasks.find((cand) => cand.id === bid);
                              return dep ? (
                                <span
                                  key={bid}
                                  className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-muted/80 border border-border/70 text-muted-foreground"
                                >
                                  <i className="ph ph-git-branch text-[10px] text-primary" />
                                  {dep.taskKey}: {dep.status === "done" ? "Done" : "Blocking"}
                                </span>
                              ) : null;
                            })}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center -space-x-1.5">
                          {(task.assignees?.length > 0
                            ? task.assignees
                            : [{ name: task.assignee, avatarUrl: null }]
                          )
                            .slice(0, 3)
                            .map((person, pIdx) => (
                              <Avatar key={`${person.name}-${pIdx}`} className="size-5 border border-card">
                                {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                                <AvatarFallback className="text-[8px] font-semibold bg-primary/15 text-primary">
                                  {getInitials(person.name)}
                                </AvatarFallback>
                              </Avatar>
                            ))}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                          <span className="inline-flex items-center gap-0.5">
                            <Paperclip className="size-3" />0
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            <MessageSquare className="size-3" />
                            {commentsCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Empty Slot Cell */}
                <button
                  type="button"
                  disabled={!canCreateTask}
                  onClick={() => canCreateTask && onCreateAtSlot(day.key, 11 + (colTasks.length % 4))}
                  className={cn(
                    "w-full h-16 rounded-2xl border border-border/50 text-xs font-medium text-muted-foreground/80 flex items-center justify-center transition-colors",
                    canCreateTask ? "hover:border-primary hover:text-primary cursor-pointer" : "cursor-default"
                  )}
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(-45deg, transparent, transparent 8px, rgba(148,163,184,0.08) 8px, rgba(148,163,184,0.08) 16px)",
                  }}
                >
                  Empty Slot
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
