'use client';

import React, { Suspense, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/system-states";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface DealRow {
  id: string;
  title?: string;
  name?: string;
  stage?: string;
  status?: string;
  value?: number;
  amount?: number;
  probability?: number;
  expectedCloseDate?: string;
  companyName?: string;
  customer?: { name?: string };
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(val || 0);

export default function DealsDashboardPage() {
  const { data: deals = [], isLoading, refetch } = useQuery<DealRow[]>({
    queryKey: ["deals-dashboard-live"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/crm/deals?limit=200");
        const rows = res?.deals || res?.data || (Array.isArray(res) ? res : []);
        return Array.isArray(rows) ? rows : [];
      } catch {
        return [];
      }
    },
    staleTime: 25_000,
  });

  const stats = useMemo(() => {
    const total = deals.length;
    const isWon = (d: DealRow) =>
      ["won", "closed_won", "closed won"].includes(String(d.status || d.stage || "").toLowerCase());
    const isLost = (d: DealRow) =>
      ["lost", "closed_lost", "closed lost"].includes(String(d.status || d.stage || "").toLowerCase());

    const wonDeals = deals.filter(isWon);
    const lostDeals = deals.filter(isLost);
    const openDeals = deals.filter((d) => !isWon(d) && !isLost(d));

    const wonRevenue = wonDeals.reduce((s, d) => s + Number(d.value ?? d.amount ?? 0), 0);
    const pipelineValue = openDeals.reduce((s, d) => s + Number(d.value ?? d.amount ?? 0), 0);
    const closedCount = wonDeals.length + lostDeals.length;
    const winRate = closedCount > 0 ? Math.round((wonDeals.length / closedCount) * 100) : 0;

    const stageMap: Record<string, { count: number; value: number }> = {};
    for (const d of deals) {
      const st = String(d.stage || d.status || "Qualified");
      stageMap[st] = stageMap[st] || { count: 0, value: 0 };
      stageMap[st].count += 1;
      stageMap[st].value += Number(d.value ?? d.amount ?? 0);
    }

    return {
      total,
      openCount: openDeals.length,
      wonCount: wonDeals.length,
      lostCount: lostDeals.length,
      wonRevenue,
      pipelineValue,
      winRate,
      stageEntries: Object.entries(stageMap),
    };
  }, [deals]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Deals & Revenue Pipeline Dashboard"
        description="Live deal stage values, closed-won revenue, and conversion win rates from CRM."
        actions={
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
            <Link href="/crm">
              <Button type="button" size="sm" variant="primary">
                <i className="ph ph-handshake mr-1.5" />
                Open Deal Pipeline
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Open Pipeline Value", value: fmtCurrency(stats.pipelineValue), icon: "ph-chart-line-up", accent: "bg-primary/10 text-primary" },
          { label: "Closed Won Revenue", value: fmtCurrency(stats.wonRevenue), icon: "ph-trophy", accent: "bg-emerald-500/10 text-emerald-600" },
          { label: "Open Deals", value: String(stats.openCount), icon: "ph-handshake", accent: "bg-sky-500/10 text-sky-600" },
          { label: "Win Rate", value: `${stats.winRate}%`, icon: "ph-target", accent: "bg-amber-500/10 text-amber-600" },
        ].map((kpi) => (
          <Card key={kpi.label} className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
                <p className="text-xl font-bold text-foreground mt-1">{kpi.value}</p>
              </div>
              <div className={`size-10 rounded-lg flex items-center justify-center ${kpi.accent}`}>
                <i className={`ph-duotone ${kpi.icon} text-xl`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5">
            <h2 className="text-base font-semibold text-foreground mb-3">Pipeline Value by Stage</h2>
            {stats.stageEntries.length === 0 ? (
              <EmptyState compact illustration="deals" title="No pipeline deals yet" />
            ) : (
              <Suspense fallback={<div className="h-[240px] animate-pulse bg-muted/40 rounded-lg" />}>
                <Chart
                  type="bar"
                  height={240}
                  series={[{ name: "Value (INR)", data: stats.stageEntries.map(([, v]) => Math.round(v.value)) }]}
                  options={{
                    chart: { toolbar: { show: false } },
                    colors: ["#16a34a"],
                    plotOptions: { bar: { borderRadius: 6, columnWidth: "48%" } },
                    xaxis: { categories: stats.stageEntries.map(([s]) => s) },
                  }}
                />
              </Suspense>
            )}
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5">
            <h2 className="text-base font-semibold text-foreground mb-3">Deal Outcomes</h2>
            {stats.total === 0 ? (
              <EmptyState compact illustration="charts" title="No deal outcomes yet" />
            ) : (
              <Suspense fallback={<div className="h-[240px] animate-pulse bg-muted/40 rounded-lg" />}>
                <Chart
                  type="donut"
                  height={240}
                  series={[stats.openCount, stats.wonCount, stats.lostCount]}
                  options={{
                    labels: ["Open", "Won", "Lost"],
                    colors: ["#0d6efd", "#16a34a", "#e11d48"],
                    legend: { position: "bottom" },
                  }}
                />
              </Suspense>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <div className="px-5 py-4 border-b border-border/70 flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Active & Recent Deals</h2>
          <Link href="/crm" className="text-xs font-medium text-primary hover:underline">
            View Full Pipeline
          </Link>
        </div>
        {isLoading ? (
          <CardContent className="p-6 text-sm text-muted-foreground">Loading live CRM deals...</CardContent>
        ) : deals.length === 0 ? (
          <CardContent className="p-6">
            <EmptyState
              illustration="deals"
              title="No deals in pipeline"
              description="Convert leads or create deals in the CRM workspace to track revenue progress here."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/80">
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Deal
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Account
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">
                    Stage
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Value
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Expected Close
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {deals.slice(0, 12).map((d) => (
                  <tr key={d.id} className="hover:bg-muted/40 transition-colors">
                    <td className="p-3 font-medium text-foreground">{d.title || d.name || "Untitled Deal"}</td>
                    <td className="p-3 text-xs text-muted-foreground">{d.companyName || d.customer?.name || "—"}</td>
                    <td className="p-3 text-center">
                      <Badge variant="soft" className="text-[10px] uppercase">
                        {d.stage || d.status || "open"}
                      </Badge>
                    </td>
                    <td className="p-3 text-right font-semibold">{fmtCurrency(Number(d.value ?? d.amount ?? 0))}</td>
                    <td className="p-3 text-right text-xs text-muted-foreground">
                      {d.expectedCloseDate ? new Date(d.expectedCloseDate).toLocaleDateString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
