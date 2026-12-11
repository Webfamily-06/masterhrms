"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/system-states";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";

interface InboxItem {
  id: string;
  title: string;
  body: string;
  module: string;
  channel: string;
  linkTo?: string | null;
  readAt?: string | null;
  metadataJson?: any;
  createdAt: string;
}

const FILTER_TABS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "announcements", label: "Announcements" },
  { key: "maintenance", label: "Maintenance" },
  { key: "hr", label: "HR" },
  { key: "wishes", label: "Wishes" },
  { key: "emergency", label: "Emergency" },
];

function resolveMediaUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
  if (trimmed.startsWith("/uploads/")) return `/api${trimmed}`;
  return trimmed;
}

function getIconForModule(mod: string) {
  const m = String(mod || "").toUpperCase();
  if (m === "MAINTENANCE") return "ph-duotone ph-wrench text-amber-600";
  if (m === "WISHES") return "ph-duotone ph-confetti text-violet-600";
  if (m === "SECURITY" || m === "EMERGENCY") return "ph-duotone ph-shield-warning text-rose-600";
  if (m === "HR_ANNOUNCEMENT" || m === "POLICY") return "ph-duotone ph-users-three text-sky-600";
  if (m === "PAYROLL" || m === "BILLING") return "ph-duotone ph-credit-card text-emerald-600";
  return "ph-duotone ph-bell-ringing text-primary";
}

export function WorkspaceNotificationCenter({
  title,
  description,
  queryPrefix,
}: {
  title: string;
  description: string;
  queryPrefix: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [filter, setFilter] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const inboxQuery = useQuery({
    queryKey: [queryPrefix, filter, search, page],
    queryFn: async () => {
      const res = await api.get("/platform/notifications/inbox", {
        params: { filter, search: search || undefined, page, limit: 25 },
      });
      return (res as any)?.data || res || { notifications: [], total: 0, unreadCount: 0 };
    },
  });

  const detailQuery = useQuery({
    queryKey: ["platform-notification-detail", selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => {
      const res = await api.get(`/platform/notifications/${selectedId}`);
      return (res as any)?.data || res;
    },
  });

  const markReadMut = useMutation({
    mutationFn: async (id: string) => api.post(`/platform/notifications/${id}/read`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [queryPrefix] });
      qc.invalidateQueries({ queryKey: ["platform-notification-detail"] });
    },
  });

  const markAllReadMut = useMutation({
    mutationFn: async () => api.post("/shared/notifications/read-all"),
    onSuccess: () => {
      toast.success("All notifications marked as read");
      qc.invalidateQueries({ queryKey: [queryPrefix] });
    },
  });

  const ackMut = useMutation({
    mutationFn: async (id: string) => api.post(`/platform/notifications/${id}/acknowledge`),
    onSuccess: () => {
      toast.success("Notification acknowledged");
      qc.invalidateQueries({ queryKey: [queryPrefix] });
      qc.invalidateQueries({ queryKey: ["platform-notification-detail"] });
      qc.invalidateQueries({ queryKey: ["platform-active-popups"] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/platform/notifications/${id}`),
    onSuccess: () => {
      toast.success("Notification removed from your view");
      setSelectedId(null);
      qc.invalidateQueries({ queryKey: [queryPrefix] });
    },
  });

  const notifications = (inboxQuery.data?.notifications || []) as InboxItem[];
  const total = inboxQuery.data?.total || 0;
  const unreadCount = inboxQuery.data?.unreadCount || 0;
  const detail = detailQuery.data;

  const openDetail = (item: InboxItem) => {
    setSelectedId(item.id);
    if (!item.readAt) {
      markReadMut.mutate(item.id);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title={title}
        description={description}
        actions={
          unreadCount > 0 ? (
            <Button
              size="sm"
              variant="outline"
              disabled={markAllReadMut.isPending}
              onClick={() => markAllReadMut.mutate()}
            >
              <i className="ph ph-checks mr-1.5" />
              Mark All as Read
            </Button>
          ) : undefined
        }
      />

      <StatsOverviewGrid>
        <StatCard
          title="All Notifications"
          value={inboxQuery.isLoading ? "..." : total}
          description="Total received"
          icon={<i className="ph-duotone ph-bell text-lg" />}
          variant="primary"
        />
        <StatCard
          title="Unread Alerts"
          value={inboxQuery.isLoading ? "..." : unreadCount}
          description="Needs attention"
          icon={<i className="ph-duotone ph-warning-circle text-lg" />}
          variant={unreadCount > 0 ? "warning" : "default"}
        />
        <StatCard
          title="Read"
          value={inboxQuery.isLoading ? "..." : Math.max(total - unreadCount, 0)}
          description="Reviewed items"
          icon={<i className="ph-duotone ph-check-circle text-lg" />}
          variant="success"
        />
      </StatsOverviewGrid>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTER_TABS.map((t) => (
                <Button
                  key={t.key}
                  size="xs"
                  variant={filter === t.key ? "primary" : "outline"}
                  onClick={() => {
                    setFilter(t.key);
                    setPage(1);
                  }}
                >
                  {t.label}
                </Button>
              ))}
            </div>
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search notifications..."
              className="max-w-xs h-8 text-xs"
            />
          </div>

          {notifications.length === 0 ? (
            <EmptyState
              illustration="bell"
              title="You're all caught up"
              description="No notifications match your current filter."
            />
          ) : (
            <div className="divide-y divide-border/60 border border-border/80 rounded-lg overflow-hidden">
              {notifications.map((item) => {
                const img = resolveMediaUrl(item.metadataJson?.imageUrl);
                const priority = item.metadataJson?.priority || "normal";
                return (
                  <div
                    key={item.id}
                    onClick={() => openDetail(item)}
                    className={`flex items-start justify-between gap-3 p-3.5 cursor-pointer transition-colors hover:bg-muted/40 ${
                      !item.readAt ? "bg-primary/[0.03]" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-lg border border-border/80 bg-background flex items-center justify-center shrink-0">
                        <i className={`${getIconForModule(item.module)} text-lg`} />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-sm ${!item.readAt ? "font-bold text-foreground" : "font-medium text-foreground/90"}`}>
                            {item.title}
                          </span>
                          {!item.readAt && <span className="h-2 w-2 rounded-full bg-primary inline-block" />}
                          {priority === "critical" && <Badge variant="destructive" className="text-[10px]">Critical</Badge>}
                          {priority === "high" && <Badge variant="warning" className="text-[10px]">High</Badge>}
                          <Badge variant="soft" className="text-[10px]">{item.module.replace(/_/g, " ")}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-2">{item.body}</p>
                        <div className="text-[11px] text-muted-foreground">
                          {new Date(item.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {img && (
                        <img
                          src={img}
                          alt=""
                          className="h-12 w-16 rounded-md object-cover border border-border/60"
                        />
                      )}
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteMut.mutate(item.id);
                        }}
                      >
                        <i className="ph ph-trash text-muted-foreground hover:text-rose-600" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {total > 25 && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-muted-foreground">
                Page {page} of {Math.ceil(total / 25)}
              </span>
              <div className="flex gap-2">
                <Button size="xs" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={page * 25 >= total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Full Notification Detail Modal */}
      <Dialog open={Boolean(selectedId)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="sm:max-w-lg rounded-2xl">
          {detail && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant="soft" className="text-[10px] uppercase">
                    {String(detail.category || "announcement").replace(/_/g, " ")}
                  </Badge>
                  {detail.isExpired && <Badge variant="secondary" className="text-[10px]">Expired</Badge>}
                  {detail.acknowledgedAt && <Badge variant="success" className="text-[10px]">Acknowledged</Badge>}
                </div>
                <DialogTitle className="text-lg font-bold">{detail.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  From {detail.sender} · Published {new Date(detail.publishedAt).toLocaleString()}
                  {detail.expiresAt ? ` · Expires ${new Date(detail.expiresAt).toLocaleString()}` : ""}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-2">
                {resolveMediaUrl(detail.imageUrl) && (
                  <img
                    src={resolveMediaUrl(detail.imageUrl)!}
                    alt={detail.title}
                    className="w-full max-h-56 object-cover rounded-xl border border-border/80"
                  />
                )}
                <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">{detail.message}</p>
                {detail.attachmentMetadata?.url && (
                  <a
                    href={resolveMediaUrl(detail.attachmentMetadata.url) || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    <i className="ph ph-paperclip" />
                    {detail.attachmentMetadata.fileName || "View Attachment"}
                  </a>
                )}
              </div>

              <DialogFooter className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => deleteMut.mutate(detail.id)}
                  disabled={deleteMut.isPending}
                >
                  Remove
                </Button>
                {detail.actionUrl && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const url = detail.actionUrl;
                      setSelectedId(null);
                      if (/^https?:\/\//i.test(url)) window.open(url, "_blank", "noopener,noreferrer");
                      else router.push(url);
                    }}
                  >
                    {detail.actionLabel || "Open Link"}
                  </Button>
                )}
                {detail.displayConfig?.requireAcknowledgement && !detail.acknowledgedAt && (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={ackMut.isPending}
                    onClick={() => ackMut.mutate(detail.id)}
                  >
                    <i className="ph-bold ph-check mr-1.5" />
                    Acknowledge
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
