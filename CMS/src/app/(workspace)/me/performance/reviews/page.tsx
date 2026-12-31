"use client";

import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { format } from "date-fns";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ClipboardCheck, Eye, Plus, CheckCircle2, Star, RefreshCw } from "lucide-react";

function safeDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy");
}

export default function MePerformanceReviewsPage() {
  const queryClient = useQueryClient();
  const [detailReview, setDetailReview] = useState<any | null>(null);
  const [selfModalOpen, setSelfModalOpen] = useState(false);
  const [selfForm, setSelfForm] = useState({
    cycleId: "",
    ratingScore: "4",
    feedbackText: "",
  });

  const { data: reviews = [], isLoading, isFetching, isError: isReviewsErr, refetch } = useQuery<any[]>({
    queryKey: ["me-performance-reviews"],
    queryFn: async () => {
      const res: any = await api.get("/api/me/performance/reviews");
      return unwrapArray<any>(res);
    },
  });

  const { data: cycles = [] } = useQuery<any[]>({
    queryKey: ["me-performance-cycles-for-self-review"],
    queryFn: async () => {
      const res: any = await api.get("/api/me/performance/cycles");
      return unwrapArray<any>(res);
    },
    staleTime: 60_000,
  });

  const submitSelfMutation = useMutation({
    mutationFn: async () => {
      if (!selfForm.cycleId) throw new Error("Please select an active review cycle.");
      return api.post("/api/me/performance/reviews/self", {
        cycleId: selfForm.cycleId,
        ratingScore: Number(selfForm.ratingScore),
        feedbackText: selfForm.feedbackText.trim(),
      });
    },
    onSuccess: () => {
      toast.success("Self-assessment submitted successfully");
      setSelfModalOpen(false);
      setSelfForm({ cycleId: "", ratingScore: "4", feedbackText: "" });
      queryClient.invalidateQueries({ queryKey: ["me-performance-reviews"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to submit self-assessment");
    },
  });

  const acknowledgeMutation = useMutation({
    mutationFn: async (reviewId: string) =>
      api.put(`/api/me/performance/reviews/${reviewId}/acknowledge`, {}),
    onSuccess: () => {
      toast.success("Performance review acknowledged");
      queryClient.invalidateQueries({ queryKey: ["me-performance-reviews"] });
      setDetailReview((prev: any) => (prev ? { ...prev, status: "acknowledged" } : null));
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to acknowledge review");
    },
  });

  const acknowledgedCount = reviews.filter(
    (r: any) => String(r.status || "").toLowerCase() === "acknowledged"
  ).length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {isReviewsErr && <MeQueryErrorBanner message="Unable to load performance reviews." onRetry={() => void refetch()} />}
      <PageHeader
        title="My Performance Reviews"
        description="Track your performance evaluation history, submit self-assessments, and acknowledge completed manager reviews."
        actions={
          <div className="flex flex-wrap items-center gap-2">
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
            <Button
              size="sm"
              onClick={() => {
                setSelfForm((prev) => ({
                  ...prev,
                  cycleId: prev.cycleId || cycles[0]?.id || "",
                }));
                setSelfModalOpen(true);
              }}
              className="h-9 text-xs gap-1.5"
            >
              <Plus className="size-3.5" />
              Submit Self-Review
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Total Reviews</p>
              <p className="text-2xl font-bold mt-0.5">{reviews.length}</p>
            </div>
            <ClipboardCheck className="size-6 text-primary/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Acknowledged</p>
              <p className="text-2xl font-bold mt-0.5 text-emerald-600">{acknowledgedCount}</p>
            </div>
            <CheckCircle2 className="size-6 text-emerald-500/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Available Cycles</p>
              <p className="text-2xl font-bold mt-0.5">{cycles.length}</p>
            </div>
            <Star className="size-6 text-amber-500/80" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Review Evaluations ({reviews.length})</CardTitle>
          <CardDescription className="text-xs">
            View released ratings and feedback or acknowledge finalized evaluations directly in-page.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading your performance reviews...
            </div>
          ) : reviews.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <ClipboardCheck className="size-8 mx-auto text-muted-foreground/60" />
              <p className="font-semibold text-sm text-foreground">No performance reviews yet</p>
              <p className="text-xs text-muted-foreground">
                When an active review cycle is open, you can submit your self-assessment using the button above.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Review Cycle</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Reviewer</TableHead>
                    <TableHead>Rating</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reviews.map((r: any) => {
                    const st = String(r.status || "pending").toLowerCase();
                    const canAck = st === "approved" || st === "completed";
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="font-semibold text-sm">
                          {r.cycleName || r.cycle?.name || "Performance Cycle"}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize text-xs">
                            {r.reviewType || "review"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm">
                          {r.reviewerName ||
                            (r.reviewer
                              ? `${r.reviewer.firstName || ""} ${r.reviewer.lastName || ""}`.trim()
                              : "Manager")}
                        </TableCell>
                        <TableCell className="text-sm font-semibold tabular-nums">
                          {r.ratingScore != null ? `${Number(r.ratingScore).toFixed(1)} / 5` : "Pending Release"}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">{safeDate(r.createdAt)}</TableCell>
                        <TableCell>
                          <Badge
                            variant={st === "acknowledged" || st === "approved" ? "default" : "secondary"}
                            className="capitalize text-xs"
                          >
                            {st.replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDetailReview(r)}
                              className="h-8 text-xs gap-1"
                            >
                              <Eye className="size-3.5" />
                              View
                            </Button>
                            {canAck && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={acknowledgeMutation.isPending}
                                onClick={() => acknowledgeMutation.mutate(r.id)}
                                className="h-8 text-xs gap-1"
                              >
                                <CheckCircle2 className="size-3.5" />
                                Acknowledge
                              </Button>
                            )}
                          </div>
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

      {/* Review Detail Dialog */}
      <Dialog open={Boolean(detailReview)} onOpenChange={(o) => !o && setDetailReview(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle>{detailReview?.cycleName || detailReview?.cycle?.name || "Performance Review"}</DialogTitle>
            <DialogDescription>
              Reviewer: {detailReview?.reviewerName || "Manager"} · Submitted {safeDate(detailReview?.createdAt)}
            </DialogDescription>
          </DialogHeader>
          {detailReview && (
            <div className="space-y-3 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-muted-foreground">Rating Score</p>
                  <p className="text-lg font-bold mt-0.5">
                    {detailReview.ratingScore != null
                      ? `${Number(detailReview.ratingScore).toFixed(2)} / 5`
                      : "Not released yet"}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-muted-foreground">Status</p>
                  <p className="text-sm font-semibold capitalize mt-1">
                    {String(detailReview.status || "pending").replace(/_/g, " ")}
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-muted/40 space-y-1">
                <p className="text-muted-foreground font-semibold">Feedback &amp; Summary</p>
                <p className="text-foreground whitespace-pre-wrap leading-relaxed">
                  {detailReview.feedbackText || "Feedback will become visible once released by your reviewer."}
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDetailReview(null)}>
              Close
            </Button>
            {detailReview &&
              ["approved", "completed"].includes(String(detailReview.status || "").toLowerCase()) && (
                <Button
                  size="sm"
                  disabled={acknowledgeMutation.isPending}
                  onClick={() => acknowledgeMutation.mutate(detailReview.id)}
                >
                  Acknowledge Review
                </Button>
              )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Submit Self-Review Modal */}
      <Dialog open={selfModalOpen} onOpenChange={setSelfModalOpen}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Submit Self-Assessment</DialogTitle>
            <DialogDescription>
              Reflect on your key achievements, deliverables, and growth areas for an active review cycle.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Review Cycle *</Label>
              {cycles.length === 0 ? (
                <p className="text-xs text-muted-foreground p-2.5 rounded-lg bg-muted/40">
                  No open OKR review cycles are configured right now. Contact HR to open a review cycle.
                </p>
              ) : (
                <Select
                  value={selfForm.cycleId}
                  onValueChange={(v) => setSelfForm({ ...selfForm, cycleId: v })}
                >
                  <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Select cycle" /></SelectTrigger>
                  <SelectContent>
                    {cycles.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name || c.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Self Rating (1 to 5)</Label>
              <Input
                type="number"
                min={1}
                max={5}
                step={0.5}
                value={selfForm.ratingScore}
                onChange={(e) => setSelfForm({ ...selfForm, ratingScore: e.target.value })}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Achievements &amp; Self-Evaluation *</Label>
              <Textarea
                rows={4}
                value={selfForm.feedbackText}
                onChange={(e) => setSelfForm({ ...selfForm, feedbackText: e.target.value })}
                placeholder="Summarize key deliverables, measurable impact, and focus areas..."
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSelfModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!selfForm.cycleId || !selfForm.feedbackText.trim() || submitSelfMutation.isPending}
              onClick={() => submitSelfMutation.mutate()}
            >
              {submitSelfMutation.isPending ? "Submitting..." : "Submit Self-Review"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
