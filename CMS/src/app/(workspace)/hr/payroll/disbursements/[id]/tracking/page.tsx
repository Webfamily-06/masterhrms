"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/system-states";
import {
  HatchedBar,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskStatusDot,
  ExplainabilityStrip,
  formatCurrency,
  formatCompactCurrency,
} from "@/components/payroll-ui";
import { toast } from "sonner";

const IFSC_BANK_NAMES: Record<string, string> = {
  HDFC: "HDFC Bank",
  ICIC: "ICICI Bank",
  SBIN: "State Bank of India",
  UTIB: "Axis Bank",
  KKBK: "Kotak Mahindra Bank",
  YESB: "Yes Bank",
  INDB: "IndusInd Bank",
  IDFB: "IDFC First Bank",
  PUNB: "Punjab National Bank",
  BARB: "Bank of Baroda",
};

function resolveBankName(ifsc?: string | null, fallback?: string): string {
  const prefix = String(ifsc || "").slice(0, 4).toUpperCase();
  if (prefix && IFSC_BANK_NAMES[prefix]) return IFSC_BANK_NAMES[prefix];
  if (prefix) return `${prefix} Bank`;
  return fallback || "Corporate Bank";
}

function classifyItemStage(status?: string): "queued" | "sent" | "processing" | "settled" | "failed" {
  const s = String(status || "pending").toLowerCase();
  if (["settled", "paid", "completed", "success"].includes(s)) return "settled";
  if (["failed", "returned", "rejected"].includes(s)) return "failed";
  if (["processing", "in_transit"].includes(s)) return "processing";
  if (["sent", "initiated", "dispatched"].includes(s)) return "sent";
  return "queued";
}

function formatTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function DisbursementBatchLiveTrackingPage() {
  const params = useParams();
  const batchId = String(params?.id || "latest");
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [retryingItemId, setRetryingItemId] = useState<string | null>(null);

  const { data: tracking, isLoading, isFetching, refetch } = useQuery<any>({
    queryKey: ["paydesk-batch-tracking", batchId],
    enabled: Boolean(batchId),
    queryFn: () => paydeskApi.getBatchTracking(batchId),
    refetchInterval: autoRefresh ? 15000 : false,
    refetchOnWindowFocus: false,
  });

  const retryMutation = useMutation({
    mutationFn: async ({ targetBatchId, itemId }: { targetBatchId: string; itemId: string }) => {
      setRetryingItemId(itemId);
      return paydeskApi.retryDisbursementItem(targetBatchId, itemId);
    },
    onSuccess: (res: any) => {
      toast.success(
        res?.event?.message || "Transfer retry dispatched with automatic rail fallback!",
      );
      setRetryingItemId(null);
      queryClient.invalidateQueries({ queryKey: ["paydesk-batch-tracking", batchId] });
    },
    onError: (err: any) => {
      setRetryingItemId(null);
      toast.error(err?.message || "Failed to retry transfer");
    },
  });

  const batch = tracking?.batch || null;
  const items: any[] = useMemo(
    () => (Array.isArray(tracking?.items) ? tracking.items : []),
    [tracking],
  );
  const events: any[] = useMemo(
    () => (Array.isArray(tracking?.events) ? tracking.events : []),
    [tracking],
  );

  const currency = String(
    batch?.currency || workspaceCurrency?.defaultCurrency || "INR",
  ).toUpperCase();

  // Partition items into Live Settlement Status Board lanes + Failed queue
  const lanes = useMemo(() => {
    const grouped = {
      queued: [] as any[],
      sent: [] as any[],
      processing: [] as any[],
      settled: [] as any[],
      failed: [] as any[],
    };
    for (const item of items) {
      grouped[classifyItemStage(item.status)].push(item);
    }
    return grouped;
  }, [items]);

  const settledAmount = useMemo(
    () => lanes.settled.reduce((sum, i) => sum + Number(i.amount || 0), 0),
    [lanes.settled],
  );
  const totalAmount = Number(batch?.totalDisbursementAmount || 0) ||
    items.reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const settledPct = items.length > 0 ? Math.round((lanes.settled.length / items.length) * 100) : 0;

  // Per-bank progress aggregation
  const bankProgressList = useMemo(() => {
    const map = new Map<
      string,
      {
        bankName: string;
        total: number;
        settled: number;
        failed: number;
        amount: number;
        rails: Set<string>;
      }
    >();
    for (const item of items) {
      const bankName = resolveBankName(item.ifscCode, batch?.bankCode);
      const cur = map.get(bankName) || {
        bankName,
        total: 0,
        settled: 0,
        failed: 0,
        amount: 0,
        rails: new Set<string>(),
      };
      cur.total += 1;
      cur.amount += Number(item.amount || 0);
      cur.rails.add(String(item.rail || "NEFT").toUpperCase());
      const stage = classifyItemStage(item.status);
      if (stage === "settled") cur.settled += 1;
      if (stage === "failed") cur.failed += 1;
      map.set(bankName, cur);
    }
    return Array.from(map.values())
      .map((b) => ({
        ...b,
        pct: b.total > 0 ? Math.round((b.settled / b.total) * 100) : 0,
        railList: Array.from(b.rails),
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [items, batch?.bankCode]);

  const boardColumns = [
    {
      key: "queued",
      title: "Queued",
      subtitle: "Waiting for next rail window",
      items: lanes.queued,
      dot: "warning" as const,
      badgeVariant: "outline" as const,
      accentBorder: "border-t-slate-400",
    },
    {
      key: "sent",
      title: "Sent to bank",
      subtitle: "Transmitted to corporate gateway",
      items: lanes.sent,
      dot: "warning" as const,
      badgeVariant: "warning" as const,
      accentBorder: "border-t-amber-500",
    },
    {
      key: "processing",
      title: "Processing",
      subtitle: "Clearing via NEFT / IMPS / RTGS",
      items: lanes.processing,
      dot: "hold" as const,
      badgeVariant: "info" as const,
      accentBorder: "border-t-primary",
    },
    {
      key: "settled",
      title: "Settled",
      subtitle: "UTR credited to employee account",
      items: lanes.settled,
      dot: "ready" as const,
      badgeVariant: "success" as const,
      accentBorder: "border-t-emerald-500",
    },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title={batch ? `Live Tracking · ${batch.batchReference}` : "Live Disbursement Tracking"}
        description="Real-time settlement telemetry across corporate banks, payment rails, UTR confirmations, and instant failure retry."
        badge={
          batch ? (
            <Badge variant={settledPct === 100 ? "success" : "soft"} className="capitalize">
              {batch.bankCode} · {batch.status}
            </Badge>
          ) : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs font-medium text-foreground cursor-pointer select-none">
              <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} />
              <span>Auto-refresh (15s)</span>
            </label>
            <Button
              size="sm"
              variant="outline"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 gap-1.5"
            >
              <i className={`ph ph-arrows-clockwise text-sm ${isFetching ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/disbursements">
                <i className="ph ph-arrow-left text-sm" />
                <span>All Disbursements</span>
              </Link>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="pay"
        statusText={
          batch
            ? `${lanes.settled.length} of ${items.length} settled (${settledPct}%)`
            : "Live settlement feed"
        }
      />

      {isLoading ? (
        <div className="w-full py-16 text-center text-muted-foreground">
          <i className="ph ph-spinner-gap animate-spin text-2xl mr-2 align-middle" />
          Loading live settlement telemetry...
        </div>
      ) : !batch ? (
        <EmptyState
          illustration="bank-accounts"
          title="Disbursement batch not found"
          description="Select an active corporate payout batch from Bulk Payment to inspect live settlement progress."
          actionLabel="Go to Bulk Payment"
          onAction={() => {
            window.location.href = "/hr/payroll/disbursements";
          }}
        />
      ) : (
        <>
          {/* Hero "Settled so far" Card with multi-segment HatchedBar */}
          <Card>
            <CardContent className="p-5 sm:p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Settled so far
                    </span>
                    <PaydeskStatusDot
                      status={lanes.failed.length > 0 ? "missing" : settledPct === 100 ? "ready" : "warning"}
                      label={
                        lanes.failed.length > 0
                          ? `${lanes.failed.length} failed`
                          : settledPct === 100
                            ? "Fully settled"
                            : "Clearing live"
                      }
                      pulse={settledPct < 100}
                    />
                  </div>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <span className="text-3xl font-black tracking-tight tabular-nums text-foreground">
                      {formatCurrency(settledAmount, currency)}
                    </span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      of {formatCurrency(totalAmount, currency)} ({settledPct}%)
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="success" className="tabular-nums">
                    {lanes.settled.length} Settled
                  </Badge>
                  <Badge variant="soft" className="tabular-nums">
                    {lanes.processing.length} Processing
                  </Badge>
                  <Badge variant="warning" className="tabular-nums">
                    {lanes.sent.length} Sent
                  </Badge>
                  <Badge variant="outline" className="tabular-nums">
                    {lanes.queued.length} Queued
                  </Badge>
                  {lanes.failed.length > 0 && (
                    <Badge variant="destructive" className="tabular-nums">
                      {lanes.failed.length} Failed
                    </Badge>
                  )}
                </div>
              </div>

              <HatchedBar
                height="lg"
                total={Math.max(1, items.length)}
                formatValue={(v) => `${v} transfer${v === 1 ? "" : "s"}`}
                segments={[
                  { id: "seg-settled", label: "Settled", value: lanes.settled.length, tone: "success" },
                  { id: "seg-processing", label: "Processing", value: lanes.processing.length, tone: "primary" },
                  { id: "seg-sent", label: "Sent to bank", value: lanes.sent.length, tone: "amber" },
                  { id: "seg-queued", label: "Queued", value: lanes.queued.length, tone: "neutral" },
                  { id: "seg-failed", label: "Failed", value: lanes.failed.length, tone: "danger" },
                ]}
              />
            </CardContent>
          </Card>

          {/* Failed Transfers Action Alert & 1-Click Retry Queue */}
          {lanes.failed.length > 0 && (
            <Card className="border-rose-500/35 overflow-hidden">
              <PaydeskCardHeader
                title={`Failed / Returned Transfers (${lanes.failed.length})`}
                subtitle="Retry failed transfers immediately with automatic fallback to same-day rail"
                icon="ph ph-warning-circle"
                badge={{ label: "Action Required", variant: "destructive" }}
              />
              <CardContent className="p-4 space-y-3">
                <ExplainabilityStrip
                  compact
                  tone="danger"
                  title="Automatic rail fallback enabled"
                  description="Clicking Retry Transfer dispatches a new UTR reference and falls back from IMPS to NEFT if configured in Smart Routing."
                  action={{
                    label: "Smart Routing Rules",
                    href: "/hr/payroll/disbursements/routing",
                  }}
                />
                <div className="divide-y divide-border/70 rounded-xl border border-border/80 overflow-hidden">
                  {lanes.failed.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-card hover:bg-muted/25 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-foreground">
                            {item.beneficiaryName}
                          </span>
                          <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                            {item.accountNumberMasked} · {item.ifscCode}
                          </Badge>
                          <Badge variant="soft" className="text-[10px] px-1.5 py-0">
                            {item.rail}
                          </Badge>
                          {Number(item.retryCount || 0) > 0 && (
                            <span className="text-[10px] text-muted-foreground">
                              Retries: {item.retryCount}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-rose-600 dark:text-rose-400">
                          {item.failureReason || "Beneficiary bank rejected or timed out"}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs font-bold tabular-nums text-foreground">
                          {formatCurrency(item.amount, currency)}
                        </span>
                        <Button
                          size="xs"
                          variant="primary"
                          disabled={retryMutation.isPending && retryingItemId === item.id}
                          onClick={() =>
                            retryMutation.mutate({ targetBatchId: batch.id, itemId: item.id })
                          }
                          className="gap-1.5"
                        >
                          <i
                            className={`ph ph-arrows-clockwise text-xs ${
                              retryMutation.isPending && retryingItemId === item.id
                                ? "animate-spin"
                                : ""
                            }`}
                          />
                          <span>Retry Transfer</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Per-Bank Progress Cards */}
          {bankProgressList.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {bankProgressList.map((bank) => {
                const isComplete = bank.settled === bank.total && bank.total > 0;
                return (
                  <Card key={bank.bankName}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-foreground">{bank.bankName}</div>
                          <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                            {bank.settled} of {bank.total} settled
                          </div>
                        </div>
                        <Badge variant={isComplete ? "success" : "soft"} className="text-[10px]">
                          {isComplete ? "Cleared" : "Next batch 11:00"}
                        </Badge>
                      </div>

                      <HatchedBar
                        percent={bank.pct}
                        tone={bank.failed > 0 ? "amber" : isComplete ? "success" : "primary"}
                        height="sm"
                        valueText={`${bank.pct}%`}
                        label={formatCompactCurrency(bank.amount, currency)}
                      />

                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                        <span>Rails: {bank.railList.join(" / ")}</span>
                        {bank.failed > 0 ? (
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">
                            {bank.failed} failed
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            Zero rejections
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* 4-Column Live Settlement Status Board */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {boardColumns.map((col) => (
              <Card key={col.key} className={`border-t-2 ${col.accentBorder} overflow-hidden`}>
                <div className="px-4 py-3 border-b border-border/75 flex items-center justify-between gap-2 bg-muted/20">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-bold text-foreground">{col.title}</h3>
                      <Badge variant={col.badgeVariant} className="px-1.5 py-0 text-[10px] tabular-nums">
                        {col.items.length}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{col.subtitle}</p>
                  </div>
                </div>

                <div className="p-3 space-y-2.5 max-h-[420px] overflow-y-auto">
                  {col.items.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-muted-foreground">
                      No transfers in {col.title.toLowerCase()}
                    </div>
                  ) : (
                    col.items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-border/75 bg-card p-3 space-y-1.5 hover:border-primary/40 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {item.beneficiaryName}
                          </span>
                          <span className="text-xs font-bold tabular-nums text-foreground shrink-0">
                            {formatCompactCurrency(item.amount, currency)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                          <span className="font-mono truncate">
                            {item.accountNumberMasked} · {item.ifscCode}
                          </span>
                          <Badge variant="outline" className="px-1 py-0 text-[9.5px] shrink-0">
                            {item.rail}
                          </Badge>
                        </div>
                        {item.utrNumber && (
                          <div className="text-[10px] font-mono text-primary truncate pt-1 border-t border-border/50">
                            UTR: {item.utrNumber}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </Card>
            ))}
          </div>

          {/* Live Settlement Audit Feed */}
          {events.length > 0 && (
            <Card>
              <PaydeskCardHeader
                title="Live Settlement Events"
                subtitle="Real-time gateway acknowledgements, UTR credits, and retry audit entries"
                icon="ph ph-pulse"
                badge={{ label: `${events.length} events`, variant: "soft" }}
              />
              <CardContent className="p-4 space-y-2 max-h-[260px] overflow-y-auto">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge variant="outline" className="text-[10px] uppercase shrink-0">
                        {ev.rail || ev.status}
                      </Badge>
                      <span className="text-foreground truncate">{ev.message}</span>
                      {ev.utrNumber && (
                        <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                          {ev.utrNumber}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                      {formatTime(ev.occurredAt)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
