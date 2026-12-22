"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { GraduationCap, Eye, ExternalLink, RefreshCw, CheckCircle2 } from "lucide-react";

function formatDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

export default function MeEmployeeTrainingsPage() {
  const queryClient = useQueryClient();
  const [selectedEnrollment, setSelectedEnrollment] = useState<any | null>(null);
  const [progressInput, setProgressInput] = useState<string>("0");

  const { data: trainings = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-enrolled-trainings"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/training/trainings");
      return unwrapArray<any>(res);
    },
  });

  // M-P1-15: Real self-progress update dialog wired to PATCH /api/me/training/trainings/:id/progress
  const updateProgressMutation = useMutation({
    mutationFn: async ({ id, progress }: { id: string; progress: number }) =>
      api.patch(`/api/me/training/trainings/${id}/progress`, { progress }),
    onSuccess: () => {
      toast.success("Training progress updated");
      setSelectedEnrollment(null);
      queryClient.invalidateQueries({ queryKey: ["me-enrolled-trainings"] });
      queryClient.invalidateQueries({ queryKey: ["me-trainings-overview"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update training progress");
    },
  });

  const openDetailModal = (item: any) => {
    const pct = Number(
      item.progressPercent ??
        item.progress ??
        (String(item.status || "").toLowerCase() === "completed" ? 100 : 0)
    );
    setProgressInput(String(pct));
    setSelectedEnrollment(item);
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Enrolled Trainings"
        description="Track your assigned courses, review training materials, and record self-paced completion progress."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 text-xs gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <GraduationCap className="size-4 text-primary" />
            Enrolled Courses ({trainings.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Click &quot;View &amp; Progress&quot; on any course to inspect materials and update your progress.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading your trainings...
            </div>
          ) : trainings.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              You are not currently enrolled in any training courses.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course Title</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Progress</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Certificate / Completed</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trainings.map((t: any) => {
                    const title = t.course?.title || t.program?.name || t.title || "Training Course";
                    const hours = Number(t.course?.durationHours ?? t.durationHours ?? t.hours ?? 0);
                    const pct = Math.max(
                      0,
                      Math.min(
                        100,
                        Number(
                          t.progressPercent ??
                            t.progress ??
                            (String(t.status || "").toLowerCase() === "completed" ? 100 : 0)
                        )
                      )
                    );
                    const isCompleted = String(t.status || "").toLowerCase() === "completed";
                    return (
                      <TableRow key={t.id}>
                        <TableCell>
                          <div className="font-semibold text-sm">{title}</div>
                          {t.course?.category && (
                            <div className="text-xs text-muted-foreground">{t.course.category}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {hours > 0 ? `${hours}h` : "Self-paced"}
                        </TableCell>
                        <TableCell className="min-w-[140px]">
                          <div className="space-y-1">
                            <span className="text-xs font-semibold tabular-nums">{pct}%</span>
                            <div className="h-2 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={isCompleted ? "default" : "secondary"}
                            className="capitalize text-xs"
                          >
                            {String(t.status || "enrolled").replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {t.certificateId ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                              <CheckCircle2 className="size-3.5" />
                              {t.certificateId}
                            </span>
                          ) : isCompleted ? (
                            formatDate(t.completionDate || t.certifiedAt || t.updatedAt)
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openDetailModal(t)}
                            className="h-8 text-xs gap-1"
                          >
                            <Eye className="size-3.5" />
                            View &amp; Progress
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selectedEnrollment)} onOpenChange={(o) => !o && setSelectedEnrollment(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle>
              {selectedEnrollment?.course?.title ||
                selectedEnrollment?.program?.name ||
                selectedEnrollment?.title ||
                "Course Details"}
            </DialogTitle>
            <DialogDescription>
              {selectedEnrollment?.course?.category || "Corporate Training"} ·{" "}
              {Number(selectedEnrollment?.course?.durationHours || 0) > 0
                ? `${selectedEnrollment.course.durationHours} hours`
                : "Self-paced module"}
            </DialogDescription>
          </DialogHeader>
          {selectedEnrollment && (
            <div className="space-y-4 py-2 text-xs">
              {selectedEnrollment.course?.description && (
                <p className="text-muted-foreground bg-muted/30 p-3 rounded-lg leading-relaxed">
                  {selectedEnrollment.course.description}
                </p>
              )}

              {selectedEnrollment.course?.materialsUrl && (
                <a
                  href={selectedEnrollment.course.materialsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-primary font-semibold hover:underline"
                >
                  <ExternalLink className="size-3.5" />
                  Open Course Materials
                </a>
              )}

              <div className="space-y-2 pt-2 border-t border-border/60">
                <Label className="text-xs font-semibold">Self-Paced Completion Progress (%)</Label>
                <div className="flex items-center gap-3">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={progressInput}
                    onChange={(e) => setProgressInput(e.target.value)}
                    className="h-9 text-xs w-28"
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Number(progressInput) || 0}
                    onChange={(e) => setProgressInput(e.target.value)}
                    className="flex-1 accent-primary"
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSelectedEnrollment(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={updateProgressMutation.isPending}
              onClick={() =>
                selectedEnrollment &&
                updateProgressMutation.mutate({
                  id: selectedEnrollment.id,
                  progress: Math.max(0, Math.min(100, Number(progressInput) || 0)),
                })
              }
            >
              {updateProgressMutation.isPending ? "Saving..." : "Update Progress"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
