"use client";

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
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Megaphone, Search, Eye, CheckCircle2, Pin, Clock, RefreshCw, Paperclip } from "lucide-react";

type AnnouncementTab = "all" | "high_priority" | "featured" | "upcoming";

function formatDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy");
}

export default function MeAnnouncementsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AnnouncementTab>("all");
  const [search, setSearch] = useState("");
  const [selectedNotice, setSelectedNotice] = useState<any | null>(null);
  const [ackComment, setAckComment] = useState("");

  const { data: announcements = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-org-announcements", tab, search],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/organization/announcements", {
        params: {
          tab,
          search: search.trim() || undefined,
        },
      });
      return unwrapArray<any>(res);
    },
    staleTime: 20_000,
  });

  // M-P1-15: Record real announcement view when employee opens an announcement
  const viewMutation = useMutation({
    mutationFn: async (announcementId: string) =>
      api.post(`/api/v1/me/organization/announcements/${announcementId}/view`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["me-org-announcements"] });
    },
  });

  // M-P1-15: Call ESS acknowledge endpoint (not HR endpoint)
  const acknowledgeMutation = useMutation({
    mutationFn: async ({ id, comments }: { id: string; comments: string }) =>
      api.post(`/api/v1/me/organization/announcements/${id}/acknowledge`, {
        comments: comments.trim() || "Acknowledged and read.",
      }),
    onSuccess: () => {
      toast.success("Announcement acknowledged");
      queryClient.invalidateQueries({ queryKey: ["me-org-announcements"] });
      setSelectedNotice((prev: any) =>
        prev ? { ...prev, hasAcknowledged: true, acknowledgedAt: new Date().toISOString() } : null
      );
      setAckComment("");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to acknowledge announcement");
    },
  });

  const handleOpenNotice = (notice: any) => {
    setSelectedNotice(notice);
    setAckComment("");
    if (notice?.id) {
      viewMutation.mutate(notice.id);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Company Announcements"
        description="Read official company notices, policy updates, and leadership broadcasts targeted to you."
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
        <CardHeader className="space-y-3 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Megaphone className="size-4 text-primary" />
                Notices &amp; Updates ({announcements.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Click any announcement to read full details and confirm acknowledgement.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search announcements..."
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: "all", label: "All Notices" },
                { id: "high_priority", label: "High Priority" },
                { id: "featured", label: "Pinned" },
                { id: "upcoming", label: "Upcoming" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  tab === t.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/60 text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {isLoading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Loading company announcements...
            </div>
          ) : announcements.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No announcements available for this filter.
            </div>
          ) : (
            announcements.map((notice: any) => (
              <div
                key={notice.id}
                className="rounded-xl border border-border/80 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:border-primary/40 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {notice.isPinned && (
                      <Badge variant="secondary" className="text-[10px] gap-1">
                        <Pin className="size-3" /> Pinned
                      </Badge>
                    )}
                    <Badge
                      variant={
                        ["urgent", "high"].includes(String(notice.priority || "").toLowerCase())
                          ? "destructive"
                          : "outline"
                      }
                      className="text-[10px] capitalize"
                    >
                      {notice.priority || "normal"}
                    </Badge>
                    {notice.hasAcknowledged ? (
                      <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 text-[10px] gap-1">
                        <CheckCircle2 className="size-3" />
                        Acknowledged
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] text-amber-700 border-amber-300 bg-amber-50/50 dark:bg-amber-950/30 dark:text-amber-300">
                        Pending Review
                      </Badge>
                    )}
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Clock className="size-3" />
                      {formatDate(notice.publishDate || notice.createdAt)}
                    </span>
                  </div>
                  <h3 className="font-semibold text-sm text-foreground">{notice.title}</h3>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {notice.summary || notice.content || "No summary provided."}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenNotice(notice)}
                    className="h-9 text-xs gap-1.5"
                  >
                    <Eye className="size-3.5" />
                    Read Notice
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selectedNotice)} onOpenChange={(o) => !o && setSelectedNotice(null)}>
        <DialogContent className="sm:max-w-xl rounded-xl">
          <DialogHeader>
            <DialogTitle>{selectedNotice?.title}</DialogTitle>
            <DialogDescription>
              By {selectedNotice?.authorName || "Management / HR"} · Published{" "}
              {formatDate(selectedNotice?.publishDate || selectedNotice?.createdAt)} ·{" "}
              <span className="capitalize">{selectedNotice?.priority || "normal"} priority</span> ·{" "}
              {Number(selectedNotice?.viewCount || 0)} views
            </DialogDescription>
          </DialogHeader>

          {selectedNotice && (
            <div className="space-y-4 py-2">
              <div className="rounded-xl border border-border/70 bg-muted/20 p-4 text-sm leading-relaxed whitespace-pre-wrap text-foreground max-h-72 overflow-y-auto">
                {selectedNotice.content || selectedNotice.summary || "No announcement body provided."}
              </div>

              {selectedNotice.attachmentUrl && (
                <a
                  href={selectedNotice.attachmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3.5 py-2 text-sm font-medium text-primary hover:bg-muted/40 transition-colors"
                >
                  <Paperclip className="size-4" />
                  Open Attached Document / PDF
                </a>
              )}

              {selectedNotice.hasAcknowledged ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800 p-3 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>
                    You acknowledged this announcement
                    {selectedNotice.acknowledgedAt ? ` on ${formatDate(selectedNotice.acknowledgedAt)}` : ""}.
                  </span>
                </div>
              ) : (
                <div className="space-y-2 pt-2 border-t border-border/60">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Acknowledgement Note (Optional)</Label>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {ackComment.length}/200
                    </span>
                  </div>
                  <Textarea
                    rows={2}
                    maxLength={200}
                    value={ackComment}
                    onChange={(e) => setAckComment(e.target.value)}
                    placeholder="Add an optional comment or confirmation note..."
                    className="text-base"
                  />
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSelectedNotice(null)}>
              Close
            </Button>
            {selectedNotice && !selectedNotice.hasAcknowledged && (
              <Button
                size="sm"
                disabled={acknowledgeMutation.isPending}
                onClick={() =>
                  acknowledgeMutation.mutate({ id: selectedNotice.id, comments: ackComment })
                }
                className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
              >
                <CheckCircle2 className="size-3.5" />
                {acknowledgeMutation.isPending ? "Recording..." : "Acknowledge Notice"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
