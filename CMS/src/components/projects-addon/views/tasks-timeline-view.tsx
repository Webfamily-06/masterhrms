"use client";

import React, { useMemo, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Paperclip, MessageSquare, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getInitials,
  type ProjectTaskItem,
  type TimelineScale,
} from "../types";

interface TasksTimelineViewProps {
  tasks: ProjectTaskItem[];
  scale: TimelineScale;
  canCreateTask: boolean;
  onOpenTask: (task: ProjectTaskItem) => void;
  onCreateAtSlot: (dayIndex: number, hour: number) => void;
}

const DAY_MS = 86_400_000;

function startOfUtcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function TasksTimelineView({
  tasks,
  scale,
  canCreateTask,
  onOpenTask,
  onCreateAtSlot,
}: TasksTimelineViewProps) {
  const [windowOffsetDays, setWindowOffsetDays] = useState(0);

  const windowConfig = useMemo(() => {
    const spanDays =
      scale === "today"
        ? 3
        : scale === "week"
          ? 14
          : scale === "month"
            ? 30
            : 90;
    const todayMs = startOfUtcDay(new Date());
    const startMs = todayMs + windowOffsetDays * DAY_MS - (scale === "today" ? 1 : 2) * DAY_MS;
    const endMs = startMs + spanDays * DAY_MS;

    const tickCount = scale === "year" ? 6 : scale === "month" ? 10 : Math.min(spanDays, 14);
    const stepDays = Math.max(1, Math.round(spanDays / tickCount));
    const ticks: Array<{ ms: number; label: string; isToday: boolean }> = [];
    for (let i = 0; i < spanDays; i += stepDays) {
      const ms = startMs + i * DAY_MS;
      const dt = new Date(ms);
      const label =
        scale === "year"
          ? dt.toLocaleDateString("en-IN", { month: "short", day: "numeric" })
          : dt.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
      ticks.push({ ms, label, isToday: ms === todayMs });
    }
    const todayPct = ((todayMs - startMs) / (spanDays * DAY_MS)) * 100;
    return { startMs, endMs, spanDays, ticks, todayPct };
  }, [scale, windowOffsetDays]);

  const ganttRows = useMemo(() => {
    return tasks.map((task) => {
      const rawStart = task.scheduledStart || task.createdAt;
      const rawEnd = task.scheduledEnd || task.dueDate;
      const parsedStart = rawStart ? startOfUtcDay(new Date(rawStart)) : windowConfig.startMs + 2 * DAY_MS;
      let parsedEnd = rawEnd ? startOfUtcDay(new Date(rawEnd)) : parsedStart + 2 * DAY_MS;
      if (Number.isNaN(parsedStart)) {
        return { task, leftPct: 8, widthPct: 18, startLabel: "Unscheduled", endLabel: "—", overdue: false };
      }
      if (Number.isNaN(parsedEnd) || parsedEnd < parsedStart) {
        parsedEnd = parsedStart + 2 * DAY_MS;
      }
      const totalSpanMs = windowConfig.spanDays * DAY_MS;
      const clampedStart = Math.max(windowConfig.startMs, Math.min(windowConfig.endMs - DAY_MS, parsedStart));
      const clampedEnd = Math.max(clampedStart + DAY_MS, Math.min(windowConfig.endMs, parsedEnd + DAY_MS));
      const leftPct = Math.max(0, Math.min(94, ((clampedStart - windowConfig.startMs) / totalSpanMs) * 100));
      const widthPct = Math.max(6, Math.min(100 - leftPct, ((clampedEnd - clampedStart) / totalSpanMs) * 100));

      const isDone = task.status === "done" || task.status === "completed";
      const overdue = Boolean(!isDone && task.dueDate && new Date(task.dueDate).getTime() < Date.now());
      return {
        task,
        leftPct,
        widthPct,
        startLabel: new Date(parsedStart).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        endLabel: new Date(parsedEnd).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        overdue,
      };
    });
  }, [tasks, windowConfig]);

  const shiftDays = scale === "today" ? 1 : scale === "week" ? 7 : scale === "month" ? 14 : 30;

  return (
    <div className="border border-border/80 rounded-2xl bg-card overflow-hidden" data-testid="tasks-timeline-view">
      {/* Interactive Gantt Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-border/70 bg-muted/25">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-foreground">Interactive Gantt Timeline</span>
          <Badge variant="soft" className="text-[10px] capitalize">
            {scale} View
          </Badge>
          <span className="text-muted-foreground hidden sm:inline">
            {new Date(windowConfig.startMs).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} –{" "}
            {new Date(windowConfig.endMs).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setWindowOffsetDays((d) => d - shiftDays)}
            aria-label="Previous date window"
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setWindowOffsetDays(0)}
            className="text-[11px]"
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setWindowOffsetDays((d) => d + shiftDays)}
            aria-label="Next date window"
          >
            <ChevronRight className="size-3.5" />
          </Button>
          {canCreateTask && (
            <Button
              type="button"
              variant="primary"
              size="xs"
              onClick={() => onCreateAtSlot(new Date().getDay() || 1, 10)}
              className="gap-1 text-[11px] ml-1"
            >
              <Plus className="size-3" />
              Schedule Task
            </Button>
          )}
        </div>
      </div>

      {/* Gantt Grid */}
      <div className="overflow-x-auto">
        <div className="min-w-[820px]">
          {/* Axis Row */}
          <div className="grid grid-cols-[260px_1fr] border-b border-border/70 bg-muted/15 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <div className="px-4 py-2.5 border-r border-border/60">Task &amp; Dependencies</div>
            <div className="grid" style={{ gridTemplateColumns: `repeat(${windowConfig.ticks.length}, minmax(0, 1fr))` }}>
              {windowConfig.ticks.map((tk) => (
                <div
                  key={tk.ms}
                  className={cn(
                    "px-2 py-2.5 border-r border-border/40 last:border-r-0 truncate",
                    tk.isToday && "text-primary bg-primary/5"
                  )}
                >
                  {tk.label}
                </div>
              ))}
            </div>
          </div>

          {/* Task Rows */}
          {ganttRows.length === 0 ? (
            <div className="p-10 text-center text-xs text-muted-foreground">
              No scheduled tasks match the active filter.
            </div>
          ) : (
            <div className="divide-y divide-border/50">
              {ganttRows.map(({ task, leftPct, widthPct, startLabel, endLabel, overdue }) => {
                const isDone = task.status === "done" || task.status === "completed";
                const attachmentsCount = Array.isArray(task.attachments) ? task.attachments.length : 0;
                const commentsCount = Array.isArray(task.comments) ? task.comments.length : 0;
                const barCls = overdue
                  ? "bg-rose-500/20 border-rose-500/45 text-rose-700 dark:text-rose-200"
                  : isDone
                    ? "bg-emerald-500/20 border-emerald-500/45 text-emerald-700 dark:text-emerald-200"
                    : task.status === "in_progress"
                      ? "bg-amber-500/20 border-amber-500/45 text-amber-800 dark:text-amber-200"
                      : "bg-primary/15 border-primary/40 text-primary";

                return (
                  <div
                    key={task.id}
                    className="grid grid-cols-[260px_1fr] items-center hover:bg-muted/20 transition-colors"
                  >
                    {/* Left Task Info */}
                    <button
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className="text-left px-4 py-2.5 border-r border-border/60 space-y-1 cursor-pointer min-w-0"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] font-mono font-semibold text-primary">{task.taskKey}</span>
                        {overdue && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600">
                            <AlertCircle className="size-3" /> Overdue
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-foreground truncate">{task.title}</p>
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                        <span>{startLabel} → {endLabel}</span>
                        {Array.isArray(task.blockedByTaskIds) && task.blockedByTaskIds.length > 0 && (
                          <span className="text-amber-600 font-semibold">
                            • {task.blockedByTaskIds.length} blocker(s)
                          </span>
                        )}
                      </div>
                    </button>

                    {/* Right Gantt Track */}
                    <div className="relative h-14 px-1 flex items-center">
                      {windowConfig.todayPct >= 0 && windowConfig.todayPct <= 100 && (
                        <div
                          aria-hidden="true"
                          className="absolute top-0 bottom-0 w-px bg-primary/60 z-0"
                          style={{ left: `${windowConfig.todayPct}%` }}
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenTask(task)}
                        title={`${task.title} (${startLabel} → ${endLabel})`}
                        className={cn(
                          "relative z-10 h-8 rounded-lg border px-2 flex items-center justify-between gap-2 text-[11px] font-semibold shadow-2xs hover:shadow-sm transition-all cursor-pointer overflow-hidden",
                          barCls
                        )}
                        style={{
                          marginLeft: `${leftPct}%`,
                          width: `${widthPct}%`,
                          minWidth: "96px",
                        }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Avatar className="size-4 shrink-0">
                            <AvatarFallback className="text-[8px] font-bold bg-background/80 text-foreground">
                              {getInitials(task.assignee)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate">{task.title}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] opacity-80 shrink-0">
                          <span>{task.progress}%</span>
                          {attachmentsCount > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <Paperclip className="size-2.5" />
                              {attachmentsCount}
                            </span>
                          )}
                          {commentsCount > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <MessageSquare className="size-2.5" />
                              {commentsCount}
                            </span>
                          )}
                        </div>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
