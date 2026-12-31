"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck,
  Clock,
  Headphones,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Settings2,
} from "lucide-react";

interface LiveSlaTier {
  id?: string;
  key: string;
  priority: string;
  description?: string;
  responseHours: number;
  resolutionHours: number;
  escalationHours?: number;
  escalatesTo?: string;
  targetCompliancePct?: number;
  active?: boolean;
}

interface HelpdeskSlaResponse {
  tiers?: LiveSlaTier[];
  liveStats?: {
    totalTickets?: number;
    openTickets?: number;
    resolvedTickets?: number;
    breachedTickets?: number;
    slaCompliancePct?: number;
  };
  data?: HelpdeskSlaResponse;
}

interface PlatformSummaryStats {
  totalTickets?: number;
  upgradeRequests?: number;
  billingQueries?: number;
  technicalIssues?: number;
  resolvedCount?: number;
  openCount?: number;
}

function getTierBadgeVariant(key: string): "destructive" | "warning" | "info" | "soft" {
  const normalized = String(key || "").toLowerCase();
  if (normalized.includes("urgent") || normalized.includes("critical") || normalized.includes("p1")) {
    return "destructive";
  }
  if (normalized.includes("high") || normalized.includes("p2")) {
    return "warning";
  }
  if (normalized.includes("medium") || normalized.includes("p3")) {
    return "info";
  }
  return "soft";
}

function formatHours(hours?: number): string {
  if (!hours || !Number.isFinite(hours)) return "—";
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

export default function SupportSlaTab() {
  const {
    data: slaData,
    isLoading: isSlaLoading,
    isError: isSlaError,
    error: slaError,
    refetch: refetchSla,
  } = useQuery<HelpdeskSlaResponse>({
    queryKey: ["tenant-support-live-sla-policies"],
    queryFn: async () => {
      const res = await api.get<HelpdeskSlaResponse>("/api/helpdesk/sla-policies");
      return res?.data || res || {};
    },
    retry: false,
  });

  const {
    data: platformStats,
    isLoading: isStatsLoading,
    isError: isStatsError,
    error: statsError,
    refetch: refetchStats,
  } = useQuery<PlatformSummaryStats>({
    queryKey: ["tenant-support-platform-summary-stats"],
    queryFn: async () => {
      const res = await api.get<PlatformSummaryStats>("/api/support/platform/summary/stats");
      return (res as any)?.data || res || {};
    },
    retry: false,
  });

  const tiers = Array.isArray(slaData?.tiers) ? slaData.tiers : [];
  const liveStats = slaData?.liveStats;
  const isLoading = isSlaLoading || isStatsLoading;
  const hasError = isSlaError || isStatsError;

  const complianceDisplay =
    typeof liveStats?.slaCompliancePct === "number"
      ? `${liveStats.slaCompliancePct}%`
      : isSlaLoading
        ? "Loading..."
        : "—";

  const helpdeskOpenDisplay =
    typeof liveStats?.openTickets === "number"
      ? `${liveStats.openTickets} open / ${liveStats.totalTickets ?? 0} total`
      : isSlaLoading
        ? "Loading..."
        : "—";

  const platformQueueDisplay =
    typeof platformStats?.totalTickets === "number"
      ? `${platformStats.openCount ?? 0} open • ${platformStats.resolvedCount ?? 0} resolved`
      : isStatsLoading
        ? "Loading..."
        : "—";

  return (
    <div className="space-y-5">
      {hasError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Unable to load live SLA &amp; platform support telemetry</p>
              <p className="text-destructive/90">
                {(slaError as any)?.message ||
                  (statsError as any)?.message ||
                  "Check your administrator permissions or retry loading live metrics."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11 shrink-0"
            onClick={() => {
              void refetchSla();
              void refetchStats();
            }}
          >
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Live Helpdesk SLA Compliance</p>
              <p className="text-lg font-bold text-foreground tabular-nums">{complianceDisplay}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Workspace Helpdesk Queue</p>
              <p className="text-base font-bold text-foreground tabular-nums">{helpdeskOpenDisplay}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="size-10 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center shrink-0">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Platform Escalation Tickets</p>
              <p className="text-base font-bold text-foreground tabular-nums">{platformQueueDisplay}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Live Workspace SLA Response &amp; Resolution Matrix
            </CardTitle>
            <CardDescription className="text-xs">
              Configured response deadlines, escalation paths, and compliance targets synced from your tenant SLA policy.
            </CardDescription>
          </div>
          <Button asChild size="sm" variant="outline" className="min-h-11 gap-1.5 text-xs shrink-0">
            <Link href="/sla-management">
              <Settings2 className="h-4 w-4" /> Edit SLA Targets
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-10 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Loading live SLA policies...</span>
            </div>
          ) : tiers.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No SLA policy tiers configured for this workspace yet. Configure targets in SLA Management.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border/80 text-muted-foreground">
                    <th className="py-2.5 px-3 font-semibold">Severity Tier</th>
                    <th className="py-2.5 px-3 font-semibold">First Response</th>
                    <th className="py-2.5 px-3 font-semibold">Target Resolution</th>
                    <th className="py-2.5 px-3 font-semibold">Escalation Path</th>
                    <th className="py-2.5 px-3 font-semibold">Compliance Goal</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {tiers.map((tier) => (
                    <tr key={tier.id || tier.key}>
                      <td className="py-3 px-3">
                        <Badge variant={getTierBadgeVariant(tier.key || tier.priority)} className="text-[11px]">
                          {tier.priority}
                        </Badge>
                        {tier.description && (
                          <p className="text-[11px] text-muted-foreground mt-1">{tier.description}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 font-semibold text-foreground">
                        {formatHours(tier.responseHours)}
                      </td>
                      <td className="py-3 px-3 font-medium text-foreground">
                        {formatHours(tier.resolutionHours)}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">
                        {tier.escalatesTo || "Helpdesk Lead"}
                        {tier.escalationHours ? ` (after ${formatHours(tier.escalationHours)})` : ""}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-foreground">
                        {tier.targetCompliancePct != null ? `${tier.targetCompliancePct}%` : "—"}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <Badge variant={tier.active !== false ? "success" : "soft"} className="text-[10px]">
                          {tier.active !== false ? "ACTIVE" : "PAUSED"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
