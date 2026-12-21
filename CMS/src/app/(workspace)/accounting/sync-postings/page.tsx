'use client';

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/system-states";
import { PosAccountMappingsPanel } from "@/components/accounting/retail-accounting-panels";

interface PostingLog {
  id: string;
  sourceType: string;
  sourceId: string;
  sourceReference?: string | null;
  journalEntryId?: string | null;
  amount: number;
  status: string;
  errorMessage?: string | null;
  retryCount: number;
  lastAttemptAt: string;
}

interface PostingResponse {
  stats: {
    total: number;
    synced: number;
    pending: number;
    failed: number;
    totalSyncedAmount: number;
  };
  postings: PostingLog[];
}

const fmtCurrency = (v: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(v || 0);

const SOURCE_LABELS: Record<string, string> = {
  sales_order: "Sales Order",
  purchase_order: "Purchase Order",
  field_collection: "Field Collection",
  payroll: "Payroll Batch",
};

export default function AccountingSyncPostingsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "danger"; text: string } | null>(null);

  const query = useQuery<PostingResponse>({
    queryKey: ["masterhrms-accounting-postings"],
    queryFn: async () => {
      const res: any = await api.get("/v1/masterhrms-suite/accounting/postings");
      const data = res?.data || res || {};
      return {
        stats: data.stats || { total: 0, synced: 0, pending: 0, failed: 0, totalSyncedAmount: 0 },
        postings: Array.isArray(data.postings) ? data.postings : [],
      };
    },
    staleTime: 15_000,
  });

  const syncAllMutation = useMutation({
    mutationFn: async () => api.post("/v1/masterhrms-suite/accounting/postings/sync-all", {}),
    onSuccess: (res: any) => {
      const msg = res?.message || res?.data?.message || "Synced paid orders and verified collections to ledger history.";
      setFeedback({ type: "success", text: msg });
      queryClient.invalidateQueries({ queryKey: ["masterhrms-accounting-postings"] });
    },
    onError: (err: any) => {
      setFeedback({ type: "danger", text: err?.response?.data?.error || err?.message || "Auto-sync failed." });
    },
  });

  const retryMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/v1/masterhrms-suite/accounting/postings/${id}/retry`, {}),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Posting retried and synced successfully." });
      queryClient.invalidateQueries({ queryKey: ["masterhrms-accounting-postings"] });
    },
    onError: (err: any) => {
      setFeedback({ type: "danger", text: err?.response?.data?.error || err?.message || "Retry failed." });
    },
  });

  const stats = query.data?.stats || { total: 0, synced: 0, pending: 0, failed: 0, totalSyncedAmount: 0 };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data?.postings || []).filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (sourceFilter !== "all" && p.sourceType !== sourceFilter) return false;
      if (q && !(p.sourceReference || p.sourceId).toLowerCase().includes(q) && !p.sourceType.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [query.data?.postings, statusFilter, sourceFilter, search]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Order-to-Accounting Posting History & Sync Queue"
        description="MasterHRMS ledger synchronization log linking paid Sales Orders, Purchase Orders, Verified Field Collections, and Payroll Batches into Accounting."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/hr/payroll/accounting-sync">
                <i className="ph ph-sliders-horizontal mr-1.5" />
                Payroll GL Mapping &amp; Sync
              </Link>
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => query.refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => syncAllMutation.mutate()}
              disabled={syncAllMutation.isPending}
            >
              <i className="ph ph-arrows-left-right mr-1.5" />
              {syncAllMutation.isPending ? "Syncing..." : "Auto-Sync Paid Orders & Collections"}
            </Button>
          </div>
        }
      />

      {feedback && (
        <Alert variant={feedback.type} dismissible onDismiss={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Synced Ledger Value</p>
              <p className="text-2xl font-bold text-foreground mt-1">{fmtCurrency(stats.totalSyncedAmount)}</p>
            </div>
            <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <i className="ph-duotone ph-currency-inr text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Synced Postings</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{stats.synced}</p>
            </div>
            <div className="size-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <i className="ph-duotone ph-check-circle text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Pending Queue</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{stats.pending}</p>
            </div>
            <div className="size-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <i className="ph-duotone ph-hourglass-medium text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Failed / Needs Retry</p>
              <p className="text-2xl font-bold text-rose-600 mt-1">{stats.failed}</p>
            </div>
            <div className="size-10 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <i className="ph-duotone ph-warning-octagon text-xl" />
            </div>
          </CardContent>
        </Card>
      </div>

      <PosAccountMappingsPanel />

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference number or source ID..."
              className="pl-9 h-9 text-sm"
            />
          </div>
          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            <option value="all">All Sources</option>
            <option value="sales_order">Sales Orders</option>
            <option value="purchase_order">Purchase Orders</option>
            <option value="field_collection">Field Collections</option>
            <option value="payroll">Payroll Batch</option>
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            <option value="all">All Statuses</option>
            <option value="synced">Synced</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
          </select>
        </CardContent>
      </Card>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base font-semibold">Ledger Synchronization Log</CardTitle>
          <Badge variant="soft">{filtered.length} Records</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading accounting posting logs...</div>
          ) : filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                illustration="receipts"
                title="No accounting postings recorded yet"
                description="Run Auto-Sync Paid Orders & Collections to reconcile paid sales, purchases, and verified field payments into the accounting ledger log."
                actionLabel="Run Auto-Sync Now"
                onAction={() => syncAllMutation.mutate()}
              />
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-border/80">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Source Module</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Reference</th>
                    <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Amount</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Retries</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Last Synced</th>
                    <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filtered.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3">
                        <Badge variant="info">{SOURCE_LABELS[p.sourceType] || p.sourceType}</Badge>
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-foreground">{p.sourceReference || p.sourceId.slice(0, 10)}</div>
                        {p.errorMessage && <div className="text-xs text-rose-600 mt-0.5">{p.errorMessage}</div>}
                      </td>
                      <td className="p-3 text-right font-semibold text-foreground">{fmtCurrency(p.amount)}</td>
                      <td className="p-3">
                        <Badge variant={p.status === "synced" ? "success" : p.status === "failed" ? "destructive" : "warning"}>
                          {p.status}
                        </Badge>
                      </td>
                      <td className="p-3 text-muted-foreground">{p.retryCount}</td>
                      <td className="p-3 text-muted-foreground text-xs">{new Date(p.lastAttemptAt).toLocaleString()}</td>
                      <td className="p-3 text-right">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => retryMutation.mutate(p.id)}
                          disabled={retryMutation.isPending}
                        >
                          <i className="ph ph-arrow-clockwise mr-1" />
                          Re-Sync
                        </Button>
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
