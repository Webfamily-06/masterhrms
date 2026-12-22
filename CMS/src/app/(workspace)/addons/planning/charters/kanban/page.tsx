'use client';

import React, { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@/src/lib/router-compat";
import { PlanningNavHeader } from "@/components/planning/planning-nav-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { KanbanBoard, type KanbanBoardColumn } from "@/components/ui/kanban-board";
import { EmptyState } from "@/components/system-states";
import { PageHeader } from "@/components/ui/page-header";
import {
  Plus,
  Edit,
  Trash2,
  Star,
  Users,
  GripVertical,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { getAuthHeaders } from "@/lib/api";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


const Route = createFileRoute(
  "/_authenticated/_app/addons/planning/charters/kanban",
)({
  component: ChartersKanbanPage,
});

export default function ChartersKanbanPage() {
  const navigate = useNavigate();
  const [stages, setStages] = useState<any[]>([]);
  const [charters, setCharters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const fetchData = async () => {
    try {
      setLoading(true);
      const [stgRes, charRes] = await Promise.all([
        fetch("/api/v1/addons/planning/stages", { headers: getAuthHeaders() }),
        fetch("/api/v1/addons/planning/models?type=charter", { headers: getAuthHeaders() }),
      ]);

      if (stgRes.ok) {
        const stgJson = await stgRes.json();
        setStages(stgJson?.data || (Array.isArray(stgJson) ? stgJson : []));
      }
      if (charRes.ok) {
        const charJson = await charRes.json();
        setCharters(charJson?.data || (Array.isArray(charJson) ? charJson : []));
      }
    } catch {
      toast.error("Failed to load kanban board");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleMoveCharter = async (
    charterId: string,
    fromStageId: string,
    newStageId: string,
  ) => {
    if (!charterId || fromStageId === newStageId) return;

    const charter = charters.find((c) => c.id === charterId);
    if (!charter || charter.stageId === newStageId) return;

    const targetStage = stages.find((s) => s.id === newStageId);
    const previousCharters = charters;

    // Optimistic UI update for immediate spring reflow
    setCharters((prev) =>
      prev.map((c) => (c.id === charterId ? { ...c, stageId: newStageId } : c)),
    );

    try {
      const res = await fetch(`/api/v1/addons/planning/models/${charterId}/stage`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ stageId: newStageId }),
      });

      if (res.ok) {
        const msg = targetStage?.name
          ? `Moved "${charter.name}" to ${targetStage.name}`
          : "Charter stage updated";
        toast.success(msg);
        setLiveAnnouncement(msg);
      } else {
        setCharters(previousCharters);
        toast.error("Failed to update stage");
      }
    } catch {
      setCharters(previousCharters);
      toast.error("Network error moving charter");
    }
  };

  const handleDelete = async (id: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!(await confirmAction(`Delete charter "${name}"?`))) return;
    try {
      const res = await fetch(`/api/v1/addons/planning/models/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        toast.success("Charter deleted");
        setLiveAnnouncement(`Deleted charter "${name}"`);
        fetchData();
      }
    } catch {
      toast.error("Error deleting charter");
    }
  };

  const boardColumns: KanbanBoardColumn<any>[] = useMemo(
    () =>
      stages.map((stage) => ({
        id: stage.id,
        title: stage.name,
        icon: (
          <span
            className="h-3 w-3 rounded-full shrink-0"
            style={{ backgroundColor: stage.color || "#0d6efd" }}
          />
        ),
        items: charters.filter((c) => c.stageId === stage.id),
      })),
    [stages, charters],
  );

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <PlanningNavHeader active="charters" charterView="kanban" />

      <PageHeader
        title="Charters Kanban Board"
        description="Drag and drop charters across lifecycle stages or use keyboard move controls to advance organizational initiatives."
        actions={
          <Button asChild size="sm" variant="primary">
            <Link to="/addons/planning/charters/new">
              <Plus className="mr-1.5 h-4 w-4" /> Create Charter
            </Link>
          </Button>
        }
      />

      {!loading && stages.length === 0 ? (
        <EmptyState
          illustration="pipelines"
          title="No charter lifecycle stages configured"
          description="Set up planning stages to organize and drag organizational charters across milestones."
          actionLabel="Create Charter"
          onAction={() => navigate({ to: "/addons/planning/charters/new" })}
        />
      ) : (
        <KanbanBoard
          columns={boardColumns}
          getItemId={(c) => c.id}
          isLoading={loading}
          onMoveItem={handleMoveCharter}
          onAddToColumn={() => navigate({ to: "/addons/planning/charters/new" })}
          emptyColumnLabel="Drop charters here"
          minColumnWidthClass="min-w-[280px]"
          renderCard={(c, ctx) => (
            <Card
              data-testid={`kanban-card-${c.id}`}
              onClick={() => navigate({ to: `/addons/planning/charters/${c.id}` })}
              className="p-3.5 hover:shadow-md hover:border-primary/35 transition-all cursor-grab active:cursor-grabbing border border-border/80 bg-card relative group space-y-2.5 rounded-xl"
            >
              <div className="flex items-start justify-between gap-1.5">
                <div className="font-semibold text-xs leading-snug line-clamp-2 text-foreground">
                  {c.name}
                </div>
                <GripVertical
                  aria-hidden="true"
                  className="h-4 w-4 text-muted-foreground/45 shrink-0 select-none [-webkit-user-select:none] touch-none"
                />
              </div>

              {c.challengeName && (
                <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium line-clamp-1">
                  {c.challengeName}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border/60 gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-0.5 tabular-nums">
                    <Users className="h-3 w-3" />
                    {c.members?.length || 0}
                  </span>
                  <span className="flex items-center gap-0.5 text-amber-500 font-semibold tabular-nums">
                    <Star className="h-3 w-3 fill-amber-500" />
                    {c.ratingAvg > 0 ? c.ratingAvg : "—"}
                  </span>
                </div>

                <div
                  className="flex items-center gap-0.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={!ctx.canMovePrev}
                    onClick={ctx.movePrev}
                    aria-label={`Move ${c.name} to previous stage`}
                    className="h-6 w-6 rounded-md"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={!ctx.canMoveNext}
                    onClick={ctx.moveNext}
                    aria-label={`Move ${c.name} to next stage`}
                    className="h-6 w-6 rounded-md"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>

                  <div className="flex items-center gap-0.5 pl-1 border-l border-border/60 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 rounded-md"
                      asChild
                      aria-label={`Edit ${c.name}`}
                    >
                      <Link to="/addons/planning/charters/$id/edit" params={{ id: c.id }}>
                        <Edit className="h-3 w-3" />
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 rounded-md text-destructive hover:bg-destructive/10"
                      onClick={(e) => handleDelete(c.id, c.name, e)}
                      aria-label={`Delete ${c.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          )}
        />
      )}
    </div>
  );
}
