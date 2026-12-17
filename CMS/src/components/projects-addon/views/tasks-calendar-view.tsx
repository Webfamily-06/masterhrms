"use client";

import React, { useMemo, useState } from "react";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { getDateKeyInTimeZone } from "@/lib/calendar-helpers";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { ProjectTaskItem } from "../types";

interface TasksCalendarViewProps {
  tasks: ProjectTaskItem[];
  canCreateTask: boolean;
  onOpenTask: (task: ProjectTaskItem) => void;
  onCreateOnDate: (isoDate: string) => void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function TasksCalendarView({
  tasks,
  canCreateTask,
  onOpenTask,
  onCreateOnDate,
}: TasksCalendarViewProps) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthLabel = cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const calendarDays = useMemo(() => {
    const first = new Date(year, month, 1);
    const firstDow = first.getDay() === 0 ? 7 : first.getDay(); // 1..7 (Mon..Sun)
    const startOffset = firstDow - 1;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date; inMonth: boolean; key: string }> = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const dt = new Date(year, month, -i);
      cells.push({ date: dt, inMonth: false, key: format(dt, "yyyy-MM-dd") });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      cells.push({ date: dt, inMonth: true, key: format(dt, "yyyy-MM-dd") });
    }
    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - startOffset - daysInMonth + 1;
      const dt = new Date(year, month + 1, nextIdx);
      cells.push({ date: dt, inMonth: false, key: format(dt, "yyyy-MM-dd") });
    }
    return cells;
  }, [year, month]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, ProjectTaskItem[]>();
    for (const t of tasks) {
      const raw = t.dueDate || t.scheduledStart;
      if (!raw) continue;
      const key = getDateKeyInTimeZone(String(raw), undefined, false);
      if (!key) continue;
      const list = map.get(key) || [];
      list.push(t);
      map.set(key, list);
    }
    return map;
  }, [tasks]);

  const todayKey = getDateKeyInTimeZone(new Date(), undefined, false);

  return (
    <div className="border border-border/80 rounded-2xl bg-card overflow-hidden" data-testid="tasks-calendar-view">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/70 bg-muted/20">
        <div className="flex items-center gap-2">
          <i className="ph ph-calendar-blank text-primary text-base" />
          <span className="text-sm font-semibold">{monthLabel}</span>
          <Badge variant="outline" className="text-[11px] bg-primary/10 text-primary border-primary/20">
            {tasks.filter((t) => t.dueDate || t.scheduledStart).length} scheduled
          </Badge>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-2.5 text-xs"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-3 text-xs"
            onClick={() => {
              const now = new Date();
              setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-2.5 text-xs"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
          >
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* Weekday Row */}
      <div className="grid grid-cols-7 border-b border-border/60 bg-muted/40">
        {WEEKDAYS.map((wd) => (
          <div key={wd} className="py-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {wd}
          </div>
        ))}
      </div>

      {/* Calendar Cells */}
      <div className="grid grid-cols-7 divide-x divide-y divide-border/50">
        {calendarDays.map((cell) => {
          const dayTasks = tasksByDate.get(cell.key) || [];
          const isToday = cell.key === todayKey;
          return (
            <div
              key={cell.key}
              className={cn(
                "min-h-[112px] p-2 space-y-1.5 transition-colors group",
                !cell.inMonth && "bg-muted/20 text-muted-foreground/60",
                isToday && "bg-primary/5"
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "inline-flex items-center justify-center size-6 rounded-full text-xs font-semibold",
                    isToday ? "bg-primary text-primary-foreground" : "text-foreground"
                  )}
                >
                  {cell.date.getDate()}
                </span>
                {canCreateTask && (
                  <button
                    type="button"
                    onClick={() => onCreateOnDate(cell.key)}
                    title={`Create task on ${cell.key}`}
                    className="opacity-0 group-hover:opacity-100 size-5 rounded-md border border-border/80 bg-card flex items-center justify-center text-muted-foreground hover:text-primary transition-opacity cursor-pointer"
                  >
                    <Plus className="size-3" />
                  </button>
                )}
              </div>

              <div className="space-y-1">
                {dayTasks.slice(0, 3).map((t) => {
                  const isOverdue = t.status !== "done" && t.dueDate && new Date(t.dueDate).getTime() < Date.now();
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenTask(t)}
                      className={cn(
                        "w-full text-left px-2 py-1 rounded-lg border text-[11px] font-medium truncate transition-colors cursor-pointer",
                        t.status === "done"
                          ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 line-through"
                          : isOverdue
                            ? "bg-rose-500/10 text-rose-700 border-rose-500/25"
                            : "bg-primary/10 text-primary border-primary/20 hover:bg-primary/15"
                      )}
                    >
                      <span className="font-mono text-[10px] mr-1">{t.taskKey}</span>
                      {t.title}
                    </button>
                  );
                })}
                {dayTasks.length > 3 && (
                  <div className="text-[10px] text-muted-foreground pl-1 font-medium">
                    +{dayTasks.length - 3} more
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
