"use client";

import React, { useMemo, useState } from "react";
import { PreviewCard } from "@/components/ui/preview-card";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { KanbanBoard, type KanbanBoardColumn } from "@/components/ui/kanban-board";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { toast } from "sonner";

interface ShowcaseTaskItem {
  id: string;
  title: string;
  department: string;
  budgetInr: string;
  assigneeInitials: string;
  priority: "High" | "Medium" | "Low";
  columnId: "pending" | "in_progress" | "completed";
}

const INITIAL_TASKS: ShowcaseTaskItem[] = [
  {
    id: "drag-1",
    title: "Review Q4 Salary Revisions",
    department: "Compensation & Payroll",
    budgetInr: "₹ 18,50,000",
    assigneeInitials: "AS",
    priority: "High",
    columnId: "pending",
  },
  {
    id: "drag-2",
    title: "Approve 4 Pending Leave Encashments",
    department: "People Operations",
    budgetInr: "₹ 2,40,000",
    assigneeInitials: "RK",
    priority: "Medium",
    columnId: "pending",
  },
  {
    id: "drag-3",
    title: "Update Maternity Benefit Policy Document",
    department: "HR Compliance",
    budgetInr: "₹ 45,000",
    assigneeInitials: "PM",
    priority: "Low",
    columnId: "pending",
  },
  {
    id: "drag-4",
    title: "Biometric Device Firmware Rollout",
    department: "IT & Attendance Infra",
    budgetInr: "₹ 1,15,000",
    assigneeInitials: "VD",
    priority: "High",
    columnId: "in_progress",
  },
  {
    id: "drag-5",
    title: "Audit PF & ESIC Challan Reconciliation",
    department: "Statutory Payroll",
    budgetInr: "₹ 6,80,000",
    assigneeInitials: "NK",
    priority: "Medium",
    columnId: "in_progress",
  },
  {
    id: "drag-6",
    title: "Finalize FY Appraisal Bonus Pool",
    department: "Finance & HR",
    budgetInr: "₹ 12,00,000",
    assigneeInitials: "MG",
    priority: "High",
    columnId: "completed",
  },
];

const SHOWCASE_COLUMNS = [
  { id: "pending" as const, title: "Pending Review", dotClass: "bg-amber-500" },
  { id: "in_progress" as const, title: "In Progress", dotClass: "bg-primary" },
  { id: "completed" as const, title: "Approved & Done", dotClass: "bg-emerald-600" },
];

const USAGE_SNIPPET = `<KanbanBoard
  columns={columns}
  getItemId={(item) => item.id}
  isLoading={isLoading}
  onMoveItem={(itemId, fromCol, toCol) => handleMove(itemId, fromCol, toCol)}
  renderCard={(item, ctx) => (
    <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
      <CardContent className="p-3.5 space-y-2">
        <div className="font-semibold text-sm">{item.title}</div>
        <div className="flex items-center justify-between">
          <Badge variant="soft">{item.budgetInr}</Badge>
          <div className="flex gap-1">
            <Button size="icon" variant="ghost" disabled={!ctx.canMovePrev} onClick={ctx.movePrev}>
              <ChevronLeft className="size-3.5" />
            </Button>
            <Button size="icon" variant="ghost" disabled={!ctx.canMoveNext} onClick={ctx.moveNext}>
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )}
/>`;

export default function UIDragulaPage() {
  const [tasks, setTasks] = useState<ShowcaseTaskItem[]>(INITIAL_TASKS);
  const [simulatingLoading, setSimulatingLoading] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const handleMoveItem = (itemId: string, fromCol: string, toCol: string) => {
    if (fromCol === toCol) return;
    const targetCol = SHOWCASE_COLUMNS.find((c) => c.id === toCol);
    const moved = tasks.find((t) => t.id === itemId);

    setTasks((prev) =>
      prev.map((t) =>
        t.id === itemId
          ? { ...t, columnId: toCol as ShowcaseTaskItem["columnId"] }
          : t,
      ),
    );

    const msg = moved
      ? `Moved "${moved.title}" to ${targetCol?.title || toCol}`
      : `Card moved to ${targetCol?.title || toCol}`;
    toast.success(msg);
    setLiveAnnouncement(msg);
  };

  const handleAddToColumn = (columnId: string) => {
    const newId = `drag-${Date.now()}`;
    const colTitle = SHOWCASE_COLUMNS.find((c) => c.id === columnId)?.title || columnId;
    const item: ShowcaseTaskItem = {
      id: newId,
      title: `New Workflow Item #${tasks.length + 1}`,
      department: "HR Operations",
      budgetInr: "₹ 75,000",
      assigneeInitials: "HR",
      priority: "Medium",
      columnId: columnId as ShowcaseTaskItem["columnId"],
    };
    setTasks((prev) => [item, ...prev]);
    toast.success(`Added item to ${colTitle}`);
    setLiveAnnouncement(`Added "${item.title}" to ${colTitle}`);
  };

  const handleSimulateSkeleton = () => {
    setSimulatingLoading(true);
    window.setTimeout(() => {
      setSimulatingLoading(false);
    }, 1100);
  };

  const handleReset = () => {
    setTasks(INITIAL_TASKS);
    toast.info("Drag & Drop showcase reset to initial state");
    setLiveAnnouncement("Board reset to initial state");
  };

  const boardColumns: KanbanBoardColumn<ShowcaseTaskItem>[] = useMemo(
    () =>
      SHOWCASE_COLUMNS.map((col) => ({
        id: col.id,
        title: col.title,
        dotClass: col.dotClass,
        items: tasks.filter((t) => t.columnId === col.id),
      })),
    [tasks],
  );

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Page Header */}
      <PageHeader
        title="Drag & Drop (Dragula)"
        description="Spring-animated drag and drop Kanban boards with tactile card elevation, glowing drop targets, keyboard move actions, and Skeleton to Live Data transitions."
        badge={<Badge variant="soft">Advanced UI Component</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSimulateSkeleton}
              disabled={simulatingLoading}
              className="gap-1.5"
            >
              <i className="ph ph-spinner-gap text-sm" />
              Preview Skeleton
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleReset}
              className="gap-1.5"
            >
              <RotateCcw className="size-3.5" />
              Reset Board
            </Button>
          </div>
        }
      />

      <PreviewCard
        title="Spring-Animated Interactive Kanban Board"
        description="Drag HR & payroll workflow cards across columns or use the keyboard arrow buttons on each card to move items with smooth spring layout reflow."
        code={USAGE_SNIPPET}
      >
        <div className="p-1">
          <KanbanBoard
            columns={boardColumns}
            getItemId={(item) => item.id}
            isLoading={simulatingLoading}
            onMoveItem={handleMoveItem}
            onAddToColumn={handleAddToColumn}
            emptyColumnLabel="Drop HR workflow cards here"
            minColumnWidthClass="min-w-[270px]"
            renderCard={(task, ctx) => (
              <Card
                data-testid={`kanban-card-${task.id}`}
                className="border border-border/80 rounded-xl bg-card shadow-xs hover:shadow-md hover:border-primary/35 transition-all"
              >
                <CardContent className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="font-semibold text-xs text-foreground leading-snug">
                        {task.title}
                      </h4>
                      <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                        {task.department}
                      </p>
                    </div>
                    <Badge
                      variant={
                        task.priority === "High"
                          ? "destructive"
                          : task.priority === "Medium"
                            ? "warning"
                            : "success"
                      }
                      className="text-[10px] px-1.5 py-0 shrink-0"
                    >
                      {task.priority}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {task.budgetInr}
                    </span>
                    <span className="inline-flex size-6 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary border border-primary/20">
                      {task.assigneeInitials}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border/60 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5 select-none [-webkit-user-select:none] touch-none">
                      <i className="ph ph-dots-six-vertical text-sm" />
                      <span>Drag or move</span>
                    </span>

                    <div className="flex items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={!ctx.canMovePrev}
                        onClick={ctx.movePrev}
                        aria-label={`Move ${task.title} to previous column`}
                        className="size-6 rounded-md"
                      >
                        <ChevronLeft className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={!ctx.canMoveNext}
                        onClick={ctx.moveNext}
                        aria-label={`Move ${task.title} to next column`}
                        className="size-6 rounded-md"
                      >
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          />
        </div>
      </PreviewCard>
    </div>
  );
}
