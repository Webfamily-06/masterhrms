"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";
import { CsvIcon } from "@/components/ui/document-export-icons";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";
import { priorityBadgeVariant, statusBadgeVariant } from "./types";

interface DeliveryReportsPanelProps {
  initialNotificationId?: string;
  tenants: Array<{ id: string; name: string }>;
}

export function DeliveryReportsPanel({ initialNotificationId, tenants }: DeliveryReportsPanelProps) {
  const qc = useQueryClient();
  const [notificationId, setNotificationId] = React.useState(initialNotificationId || "");
  const [tenantId, setTenantId] = React.useState("all");
  const [channel, setChannel] = React.useState("all");
  const [status, setStatus] = React.useState("all");
  const [priority, setPriority] = React.useState("all");
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    if (initialNotificationId) {
      setNotificationId(initialNotificationId);
      setPage(1);
    }
  }, [initialNotificationId]);

  const reportQuery = useQuery({
    queryKey: ["super-notif-delivery-report", notificationId, tenantId, channel, status, priority, page],
    queryFn: async () => {
      const res = await api.get("/super/notifications/reports/deliveries", {
        params: {
          notificationId: notificationId || undefined,
          tenantId: tenantId !== "all" ? tenantId : undefined,
          channel: channel !== "all" ? channel : undefined,
          status: status !== "all" ? status : undefined,
          priority: priority !== "all" ? priority : undefined,
          page,
          limit: 25,
        },
      });
      return (res as any)?.data || res || { summary: {}, rows: [], total: 0 };
    },
  });

  const retryMut = useMutation({
    mutationFn: async (params: { notificationId?: string; deliveryId?: string }) => {
      const res = await api.post("/super/notifications/reports/retry", params);
      return (res as any)?.data || res;
    },
    onSuccess: (res) => {
      toast.success(`Queued ${res?.queuedForRetry || 0} delivery record(s) for retry (${res?.succeeded || 0} succeeded).`);
      qc.invalidateQueries({ queryKey: ["super-notif-delivery-report"] });
      qc.invalidateQueries({ queryKey: ["super-notif-overview"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Retry failed");
    },
  });

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (notificationId) params.set("notificationId", notificationId);
      if (tenantId !== "all") params.set("tenantId", tenantId);
      if (channel !== "all") params.set("channel", channel);
      if (status !== "all") params.set("status", status);
      if (priority !== "all") params.set("priority", priority);

      const res = await api.get(`/super/notifications/reports/deliveries/export?${params.toString()}`, {
        responseType: "blob",
      } as any);
      const blob = new Blob([typeof res === "string" ? res : (res as any)], { type: "text/csv;charset=utf-8;" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `global-notification-deliveries-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Delivery report CSV downloaded");
    } catch (err: any) {
      toast.error(err?.message || "CSV export failed");
    }
  };

  const summary = reportQuery.data?.summary || {};
  const rows = reportQuery.data?.rows || [];
  const total = reportQuery.data?.total || 0;

  return (
    <div className="space-y-5">
      {reportQuery.isError && (
        <Alert variant="ghost-danger" className="flex items-center justify-between gap-4">
          <span className="text-xs">Failed to load delivery report: {(reportQuery.error as any)?.message || "Request failed."}</span>
          <Button size="sm" variant="outline" onClick={() => reportQuery.refetch()} className="min-h-11 shrink-0">Retry</Button>
        </Alert>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Total Recipients", value: summary.totalRecipients ?? 0, tone: "text-foreground" },
          { label: "In-App Created", value: summary.inAppCreated ?? 0, tone: "text-sky-600" },
          { label: "Push Accepted (Provider)", value: summary.pushAcceptedByProvider ?? 0, tone: "text-emerald-600" },
          { label: "Read / Acknowledged", value: `${summary.read ?? 0} / ${summary.acknowledged ?? 0}`, tone: "text-primary" },
          { label: "Failed / Pending", value: `${summary.failed ?? 0} / ${summary.pending ?? 0}`, tone: "text-rose-600" },
        ].map((item) => (
          <Card key={item.label} className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-3.5">
              <div className="text-[11px] font-medium text-muted-foreground">{item.label}</div>
              <div className={`text-lg font-bold mt-1 ${item.tone}`}>{item.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters + Actions */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold">Detailed Delivery Log</CardTitle>
              <CardDescription className="text-xs">
                Provider acceptance (`accepted`) is tracked separately from confirmed in-app delivery (`delivered`) and user read/acknowledgement timestamps.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {notificationId && (
                <Button size="sm" variant="ghost" onClick={() => setNotificationId("")}>
                  Clear Campaign Filter
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={retryMut.isPending}
                onClick={async () => {
                  if (await confirmAction(notificationId ? "Re-queue failed deliveries for this campaign?" : "Re-queue ALL failed deliveries across all campaigns?")) {
                    retryMut.mutate({ notificationId: notificationId || undefined });
                  }
                }}
              >
                <i className="ph ph-arrows-clockwise mr-1.5" />
                Retry Failed
              </Button>
              <Button size="sm" variant="primary" onClick={handleExportCsv}>
                <CsvIcon className="size-3.5 mr-1.5" />
                Export CSV
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <select
              value={tenantId}
              onChange={(e) => {
                setTenantId(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Tenants</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={channel}
              onChange={(e) => {
                setChannel(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Channels</option>
              <option value="in_app">In-App</option>
              <option value="mobile_push">Mobile Push</option>
              <option value="in_app_popup">In-App Popup</option>
              <option value="web_push">Web Push</option>
              <option value="email">Email</option>
            </select>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="delivered">Delivered (In-App)</option>
              <option value="accepted">Accepted by Provider</option>
              <option value="queued">Queued</option>
              <option value="retrying">Retrying</option>
              <option value="failed">Failed</option>
              <option value="dead_letter">Dead Letter</option>
              <option value="skipped">Skipped</option>
            </select>

            <select
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              compact
              illustration="metrics"
              title="No delivery logs match your filters"
              description="Publish a global notification or adjust the filters above to inspect per-channel delivery telemetry."
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Notification</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Tenant / Recipient</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Channel</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Read / Ack</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3">
                        <div className="font-semibold text-foreground line-clamp-1">{r.notificationTitle}</div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <Badge variant={priorityBadgeVariant(r.priority)} className="text-[10px]">
                            {r.priority}
                          </Badge>
                          <span className="text-[10px] text-muted-foreground">
                            {new Date(r.createdAt).toLocaleString()}
                          </span>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-foreground">{r.recipientName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {r.tenantName} · {r.userRole}
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge variant="soft" className="text-[10px]">
                          {r.channel.replace(/_/g, " ")}
                        </Badge>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {r.provider} · {r.devicePlatform}
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge variant={statusBadgeVariant(r.status)} className="text-[10px]">
                          {r.status}
                        </Badge>
                        {r.retryCount > 0 && (
                          <div className="text-[10px] text-muted-foreground mt-0.5">Retries: {r.retryCount}</div>
                        )}
                      </td>
                      <td className="p-3 text-[11px] text-muted-foreground">
                        <div>Read: {r.readAt ? new Date(r.readAt).toLocaleTimeString() : "—"}</div>
                        <div>Ack: {r.acknowledgedAt ? new Date(r.acknowledgedAt).toLocaleTimeString() : "—"}</div>
                      </td>
                      <td className="p-3">
                        {r.failureReason ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-rose-600 line-clamp-2 max-w-[200px]">
                              {r.failureReason}
                            </span>
                            {(r.status === "failed" || r.status === "dead_letter") && (
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => retryMut.mutate({ deliveryId: r.id })}
                              >
                                Retry
                              </Button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-emerald-600">OK</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {total > 25 && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-muted-foreground">
                Showing page {page} of {Math.ceil(total / 25)} ({total} total delivery records)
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
    </div>
  );
}
