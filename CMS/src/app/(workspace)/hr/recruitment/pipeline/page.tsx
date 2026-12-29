'use client';

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { KanbanBoardSkeleton, LiveDataTransition } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  CheckCircle2,
  ArrowRight,
  ChevronLeft,
  Briefcase,
  AlertCircle,
  GripVertical,
  Search,
  XCircle,
} from "lucide-react";

interface PipelineColumnConfig {
  id: string;
  label: string;
  dotClass: string;
  nextActionLabel?: string;
}

const PIPELINE_COLUMNS: PipelineColumnConfig[] = [
  { id: "applied", label: "Applied", dotClass: "bg-blue-500", nextActionLabel: "Screen" },
  { id: "screening", label: "Screening", dotClass: "bg-amber-500", nextActionLabel: "Assess" },
  { id: "assessment", label: "Assessment", dotClass: "bg-purple-500", nextActionLabel: "Interview" },
  { id: "interview", label: "Interview", dotClass: "bg-indigo-500", nextActionLabel: "Offer" },
  { id: "offer", label: "Offer Extended", dotClass: "bg-emerald-500", nextActionLabel: "Hire" },
  { id: "hired", label: "Hired", dotClass: "bg-green-600" },
];

export default function HrRecruitmentPipelinePage() {
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion();

  const [selectedJobId, setSelectedJobId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [rejectDialogCandidate, setRejectDialogCandidate] = useState<any>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const [dragging, setDragging] = useState<{ id: string; fromStage: string } | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");

  // Queries
  const { data: candidates = [], isLoading } = useQuery<any[]>({
    queryKey: ["hr-pipeline-candidates", selectedJobId],
    queryFn: async () => {
      const res = await api.get<{ data?: any[]; candidates?: any[] }>(
        `/hr/recruitment/candidates${selectedJobId !== "all" ? `?jobPostingId=${selectedJobId}` : ""}`,
      );
      return Array.isArray(res) ? res : res?.data || res?.candidates || [];
    },
  });

  const { data: jobList = [] } = useQuery<any[]>({
    queryKey: ["hr-job-postings"],
    queryFn: async () => {
      const res = await api.get<{ data?: any[]; jobs?: any[] }>("/hr/recruitment/job-postings");
      return Array.isArray(res) ? res : res?.data || res?.jobs || [];
    },
  });

  // Optimistic stage transition mutation with rollback on error
  const transitionMutation = useMutation({
    mutationFn: async ({
      id,
      stage,
      reason,
    }: {
      id: string;
      stage: string;
      reason?: string;
      candidateName?: string;
    }) => {
      return await api.put(`/hr/recruitment/candidates/${id}/stage`, {
        stage,
        reason,
        rejectionReason: reason,
      });
    },
    onMutate: async ({ id, stage }) => {
      const queryKey = ["hr-pipeline-candidates", selectedJobId];
      await queryClient.cancelQueries({ queryKey });
      const previousCandidates = queryClient.getQueryData<any[]>(queryKey);

      queryClient.setQueryData<any[]>(queryKey, (old = []) => {
        if (stage === "rejected") {
          return old.filter((c) => c.id !== id);
        }
        return old.map((c) => (c.id === id ? { ...c, stage } : c));
      });

      return { previousCandidates, queryKey };
    },
    onSuccess: (_data, variables) => {
      const stageLabel =
        variables.stage === "rejected"
          ? "Rejected"
          : PIPELINE_COLUMNS.find((c) => c.id === variables.stage)?.label || variables.stage;
      const msg = variables.candidateName
        ? `Moved ${variables.candidateName} to ${stageLabel}`
        : `Candidate moved to ${stageLabel}`;
      toast.success(msg);
      setLiveAnnouncement(msg);
      setRejectDialogCandidate(null);
      setRejectionReason("");
    },
    onError: (err: any, _variables, context) => {
      if (context?.previousCandidates) {
        queryClient.setQueryData(context.queryKey, context.previousCandidates);
      }
      const errMsg = err?.message || "Failed to update pipeline stage";
      toast.error(errMsg);
      setLiveAnnouncement(errMsg);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-pipeline-candidates"] });
    },
  });

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c: any) => {
      const hay = `${c.fullName || ""} ${c.email || ""} ${c.jobPosting?.title || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [candidates, searchQuery]);

  const handleStageMove = (cand: any, targetStage: string) => {
    const currentStage = cand.stage || "applied";
    if (currentStage === targetStage) return;
    if (targetStage === "rejected") {
      setRejectDialogCandidate(cand);
    } else {
      transitionMutation.mutate({
        id: cand.id,
        stage: targetStage,
        candidateName: cand.fullName,
      });
    }
  };

  const handleDropOnColumn = (targetStage: string, droppedId?: string, fromStage?: string) => {
    const candidateId = droppedId || dragging?.id;
    const sourceStage = fromStage || dragging?.fromStage;
    setDragging(null);
    setDragOverStage(null);

    if (!candidateId || sourceStage === targetStage) return;
    const cand = candidates.find((c: any) => c.id === candidateId);
    if (!cand) return;
    if ((cand.stage || "applied") === targetStage) return;

    handleStageMove(cand, targetStage);
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Screen-reader live region for drag & keyboard move announcements */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <PageHeader
        title="Recruitment Kanban Pipeline"
        description="Drag candidates across hiring stages or use keyboard controls for auditable stage progression and mandatory rejection reasoning."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search candidates..."
                className="h-9 pl-8 text-xs"
                aria-label="Search candidates"
              />
            </div>
            <Select value={selectedJobId} onValueChange={setSelectedJobId}>
              <SelectTrigger className="h-9 w-[220px] text-xs" aria-label="Filter by requisition">
                <SelectValue placeholder="Filter by Job..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Requisitions</SelectItem>
                {jobList.map((j: any) => (
                  <SelectItem key={j.id} value={j.id}>
                    {j.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />

      {/* Spring-Animated Drag & Drop Kanban Board with Skeleton -> Live Data morph */}
      <LiveDataTransition
        isLoading={isLoading}
        skeleton={<KanbanBoardSkeleton columns={5} cardsPerColumn={3} />}
        contentKey={selectedJobId}
      >
        <div
          data-testid="recruitment-kanban-board"
          role="region"
          aria-label="Recruitment Kanban Drag and Drop Board"
          className="flex w-full gap-4 overflow-x-auto pb-3 snap-x"
        >
          {PIPELINE_COLUMNS.map((col, colIdx) => {
            const colCandidates = filteredCandidates.filter(
              (c: any) => (c.stage || "applied") === col.id,
            );
            const isOver = dragOverStage === col.id && dragging?.fromStage !== col.id;
            const prevCol = colIdx > 0 ? PIPELINE_COLUMNS[colIdx - 1] : null;
            const nextCol = colIdx < PIPELINE_COLUMNS.length - 1 ? PIPELINE_COLUMNS[colIdx + 1] : null;

            return (
              <div
                key={col.id}
                data-testid={`kanban-column-${col.id}`}
                data-kanban-column={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverStage !== col.id) setDragOverStage(col.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    if (dragOverStage === col.id) setDragOverStage(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData("text/plain");
                  const fromCol = e.dataTransfer.getData("application/x-kanban-col");
                  handleDropOnColumn(col.id, droppedId, fromCol);
                }}
                className={cn(
                  "flex flex-1 min-w-[265px] flex-col rounded-xl border border-border/80 bg-muted/30 p-3 transition-all duration-200 snap-start",
                  isOver &&
                    "border-primary border-dashed bg-primary/5 ring-2 ring-primary/20 shadow-sm",
                )}
              >
                {/* Column Header */}
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-border/60 pb-2.5 px-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={cn("size-2.5 shrink-0 rounded-full", col.dotClass)} />
                    <h2 className="truncate text-sm font-semibold text-foreground">{col.label}</h2>
                  </div>
                  <Badge variant="soft" className="h-5 px-1.5 text-[11px] tabular-nums">
                    {colCandidates.length}
                  </Badge>
                </div>

                {/* Cards Drop Stack */}
                <div className="flex flex-1 flex-col gap-2.5 min-h-[220px] max-h-[70vh] overflow-y-auto pr-0.5">
                  <AnimatePresence initial={false} mode="popLayout">
                    {colCandidates.map((cand: any, idx: number) => {
                      const isDragging = dragging?.id === cand.id;
                      return (
                        <motion.div
                          key={cand.id}
                          data-testid={`kanban-card-${cand.id}`}
                          layout={!reducedMotion}
                          initial={
                            reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }
                          }
                          animate={
                            reducedMotion
                              ? { opacity: isDragging ? 0.55 : 1 }
                              : {
                                  opacity: isDragging ? 0.5 : 1,
                                  y: 0,
                                  scale: isDragging ? 0.97 : 1,
                                }
                          }
                          exit={
                            reducedMotion
                              ? { opacity: 0, transition: { duration: 0.1 } }
                              : {
                                  opacity: 0,
                                  scale: 0.94,
                                  transition: { duration: 0.15, ease: "easeIn" },
                                }
                          }
                          transition={
                            reducedMotion
                              ? { duration: 0.14 }
                              : {
                                  layout: { type: "spring", stiffness: 360, damping: 28 },
                                  opacity: { duration: 0.22 },
                                  delay: Math.min(idx, 6) * 0.03,
                                }
                          }
                          draggable
                          onDragStart={(e: any) => {
                            setDragging({ id: cand.id, fromStage: col.id });
                            try {
                              e.dataTransfer?.setData("text/plain", cand.id);
                              e.dataTransfer?.setData("application/x-kanban-col", col.id);
                              if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
                            } catch {
                              // ignore synthetic drag events
                            }
                          }}
                          onDragEnd={() => {
                            setDragging(null);
                            setDragOverStage(null);
                          }}
                          className={cn(
                            "rounded-xl transition-shadow cursor-grab active:cursor-grabbing",
                            isDragging && "ring-2 ring-primary/40 shadow-lg",
                          )}
                        >
                          <Card className="border border-border/80 bg-card shadow-xs hover:shadow-md hover:border-primary/35 transition-all rounded-xl">
                            <CardContent className="p-3 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-sm leading-tight text-foreground truncate">
                                    {cand.fullName}
                                  </div>
                                  <div className="text-xs text-muted-foreground truncate mt-0.5">
                                    {cand.email}
                                  </div>
                                </div>
                                <span
                                  aria-hidden="true"
                                  className="mt-0.5 shrink-0 text-muted-foreground/50 select-none [-webkit-user-select:none] touch-none"
                                >
                                  <GripVertical className="size-4" />
                                </span>
                              </div>

                              <div className="text-xs flex items-center gap-1.5 text-muted-foreground">
                                <Briefcase className="size-3.5 shrink-0 text-primary/70" />
                                <span className="truncate">
                                  {cand.jobPosting?.title || "General Requisition"}
                                </span>
                              </div>

                              <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-1.5">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  onClick={() => handleStageMove(cand, "rejected")}
                                  aria-label={`Reject ${cand.fullName}`}
                                  className="h-6 px-1.5 text-[11px] text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                                >
                                  <XCircle className="size-3 mr-1" />
                                  Reject
                                </Button>

                                <div className="flex items-center gap-1">
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="outline"
                                    disabled={!prevCol}
                                    onClick={() => prevCol && handleStageMove(cand, prevCol.id)}
                                    aria-label={
                                      prevCol
                                        ? `Move ${cand.fullName} back to ${prevCol.label}`
                                        : "At first stage"
                                    }
                                    title={prevCol ? `Move back to ${prevCol.label}` : undefined}
                                    className="size-6 rounded-md"
                                  >
                                    <ChevronLeft className="size-3.5" />
                                  </Button>

                                  {nextCol && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant={nextCol.id === "hired" ? "success" : "outline"}
                                      onClick={() => handleStageMove(cand, nextCol.id)}
                                      aria-label={`Move ${cand.fullName} to ${nextCol.label}`}
                                      className="h-6 px-2 text-[11px] gap-1"
                                    >
                                      {col.nextActionLabel || nextCol.label}
                                      {nextCol.id === "hired" ? (
                                        <CheckCircle2 className="size-3" />
                                      ) : (
                                        <ArrowRight className="size-3" />
                                      )}
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>

                  {colCandidates.length === 0 && (
                    <div
                      className={cn(
                        "flex flex-1 min-h-[120px] items-center justify-center rounded-xl border border-dashed border-border/70 px-3 text-center text-xs text-muted-foreground transition-colors",
                        isOver && "border-primary bg-primary/5 text-primary font-medium",
                      )}
                    >
                      {isOver ? `Drop candidate into ${col.label}` : "Drop candidates here"}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </LiveDataTransition>

      {/* Mandatory Rejection Reason Dialog */}
      <Dialog
        open={!!rejectDialogCandidate}
        onOpenChange={(open) => !open && setRejectDialogCandidate(null)}
      >
        <DialogContent variant="modal" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" /> Reject Candidate
            </DialogTitle>
            <DialogDescription>
              Per recruitment compliance policy, rejecting candidate{" "}
              <strong>{rejectDialogCandidate?.fullName}</strong> requires an explicit audit reason.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <Label>Rejection Category / Reason *</Label>
              <Textarea
                placeholder="e.g. Failed technical round 2; compensation misalignment; cultural fit..."
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogCandidate(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!rejectionReason.trim() || transitionMutation.isPending}
              onClick={() =>
                transitionMutation.mutate({
                  id: rejectDialogCandidate.id,
                  stage: "rejected",
                  reason: rejectionReason,
                  candidateName: rejectDialogCandidate.fullName,
                })
              }
            >
              {transitionMutation.isPending ? "Rejecting..." : "Confirm Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
