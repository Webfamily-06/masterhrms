"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Laptop,
  Smartphone,
  Tablet,
  Globe,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";

export interface ActiveSessionRecord {
  id: string;
  deviceType?: string | null;
  browser?: string | null;
  operatingSystem?: string | null;
  ipAddress?: string | null;
  country?: string | null;
  city?: string | null;
  createdAt?: string | null;
  lastActiveAt?: string | null;
  expiresAt?: string | null;
  isCurrent?: boolean;
}

function renderDeviceIcon(deviceType?: string | null) {
  const norm = String(deviceType || "").toLowerCase();
  if (norm.includes("mobile") || norm.includes("phone")) {
    return <Smartphone className="size-5 text-primary shrink-0" aria-hidden="true" />;
  }
  if (norm.includes("tablet") || norm.includes("ipad")) {
    return <Tablet className="size-5 text-primary shrink-0" aria-hidden="true" />;
  }
  if (norm.includes("desktop") || norm.includes("laptop") || norm.includes("web")) {
    return <Laptop className="size-5 text-primary shrink-0" aria-hidden="true" />;
  }
  return <Globe className="size-5 text-primary shrink-0" aria-hidden="true" />;
}

function formatLastActive(iso?: string | null): string {
  if (!iso) return "Active recently";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Active recently";
  try {
    return formatDistanceToNow(parsed, { addSuffix: true });
  } catch {
    return parsed.toLocaleString();
  }
}

export function ActiveSessionsCard() {
  const qc = useQueryClient();
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const sessionsQuery = useQuery<ActiveSessionRecord[]>({
    queryKey: ["auth-active-sessions"],
    queryFn: async () => {
      const res: any = await api.get("/auth/sessions");
      const list = res?.sessions ?? res?.data?.sessions ?? [];
      return Array.isArray(list) ? list : [];
    },
    staleTime: 30_000,
  });

  const revokeOneMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      setRevokingId(sessionId);
      return api.delete(`/auth/sessions/${encodeURIComponent(sessionId)}`);
    },
    onSuccess: () => {
      toast.success("Device session revoked.");
      qc.invalidateQueries({ queryKey: ["auth-active-sessions"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to revoke session.");
    },
    onSettled: () => {
      setRevokingId(null);
    },
  });

  const revokeOthersMutation = useMutation({
    mutationFn: async () =>
      api.post("/auth/sessions/revoke-all", { exceptCurrent: true }),
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      const count = Number(payload.revokedCount ?? 0);
      toast.success(
        count > 0
          ? `Signed out of ${count} other device${count === 1 ? "" : "s"}.`
          : "No other active sessions found."
      );
      qc.invalidateQueries({ queryKey: ["auth-active-sessions"] });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.error || err?.message || "Failed to sign out other devices."
      );
    },
  });

  const sessions = sessionsQuery.data || [];
  const sortedSessions = [...sessions].sort((a, b) => {
    if (a.isCurrent && !b.isCurrent) return -1;
    if (!a.isCurrent && b.isCurrent) return 1;
    const at = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
    const bt = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
    return bt - at;
  });
  const otherSessionCount = sortedSessions.filter((s) => !s.isCurrent).length;

  return (
    <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border/70 pb-4">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold flex items-center gap-2 text-foreground">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            Active Devices &amp; Sessions
          </CardTitle>
          <CardDescription className="text-sm text-slate-600 dark:text-slate-300">
            Review devices signed in to your account and revoke unrecognized sessions immediately.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void sessionsQuery.refetch()}
            disabled={sessionsQuery.isFetching}
            className="min-h-11 min-w-11 px-3 gap-1.5 text-sm"
            aria-label="Refresh active sessions"
          >
            <RefreshCw
              className={`size-4 ${sessionsQuery.isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </Button>

          <Button
            type="button"
            variant="destructive"
            disabled={otherSessionCount === 0 || revokeOthersMutation.isPending}
            onClick={() => revokeOthersMutation.mutate()}
            className="min-h-11 px-4 gap-1.5 text-sm"
          >
            {revokeOthersMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="size-4" aria-hidden="true" />
            )}
            Log Out Other Devices
            {otherSessionCount > 0 ? ` (${otherSessionCount})` : ""}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-6">
        {sessionsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600 dark:text-slate-300">
            <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
            Loading active devices...
          </div>
        ) : sessionsQuery.isError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <p className="text-sm text-foreground">
              Unable to load active sessions right now.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void sessionsQuery.refetch()}
              className="min-h-11 px-4 text-sm"
            >
              Retry
            </Button>
          </div>
        ) : sortedSessions.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300 py-6 text-center">
            No active device sessions found.
          </p>
        ) : (
          <div className="divide-y divide-border/70 rounded-xl border border-border/70">
            {sortedSessions.map((session) => {
              const title = [
                session.browser || "Unknown Browser",
                session.operatingSystem ? `on ${session.operatingSystem}` : "",
              ]
                .filter(Boolean)
                .join(" ");
              const location = [session.city, session.country].filter(Boolean).join(", ");
              const isBusy = revokingId === session.id && revokeOneMutation.isPending;

              return (
                <div
                  key={session.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="size-11 rounded-lg border border-border/70 bg-muted/40 flex items-center justify-center shrink-0">
                      {renderDeviceIcon(session.deviceType)}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-semibold text-foreground truncate">
                          {title}
                        </p>
                        {session.isCurrent && (
                          <Badge
                            variant="outline"
                            className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-xs font-semibold"
                          >
                            Current Device
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {session.ipAddress ? `IP ${session.ipAddress}` : "IP unavailable"}
                        {location ? ` · ${location}` : ""}
                        {" · "}
                        Last active {formatLastActive(session.lastActiveAt || session.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end shrink-0">
                    {session.isCurrent ? (
                      <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400 px-3">
                        Active now
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => revokeOneMutation.mutate(session.id)}
                        className="min-h-11 min-w-11 px-4 gap-1.5 text-sm text-destructive hover:text-destructive border-destructive/30 hover:bg-destructive/10"
                      >
                        {isBusy ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2 className="size-4" aria-hidden="true" />
                        )}
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
