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

interface LeadRow {
  id: string;
  name?: string;
  title?: string;
  company?: string;
  email?: string;
  phone?: string;
  source?: string;
  status?: string;
  value?: number;
  estimatedValue?: number;
  createdAt?: string;
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(val || 0);

export default function LeadsDashboardPage() {
  const { data: leads = [], isLoading, refetch } = useQuery<LeadRow[]>({
    queryKey: ["leads-dashboard-live"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/crm/leads?limit=200");
        const rows = res?.leads || res?.data || (Array.isArray(res) ? res : []);
        return Array.isArray(rows) ? rows : [];
      } catch {
        return [];
      }
    },
    staleTime: 25_000,
  });

  const stats = useMemo(() => {
    const total = leads.length;
    const qualified = leads.filter((l) => ["qualified", "proposal", "negotiation"].includes(String(l.status || "").toLowerCase())).length;
    const converted = leads.filter((l) => ["converted", "won"].includes(String(l.status || "").toLowerCase())).length;
    const totalValue = leads.reduce((sum, l) => sum + Number(l.value ?? l.estimatedValue ?? 0), 0);
    const conversionRate = total > 0 ? Math.round((converted / total) * 100) : 0;

    const byStatus: Record<string, number> = {};
    const bySource: Record<string, number> = {};
    for (const l of leads) {
      const st = String(l.status || "New");
      byStatus[st] = (byStatus[st] || 0) + 1;
      const src = String(l.source || "Direct");
      bySource[src] = (bySource[src] || 0) + 1;
    }

    return {
      total,
      qualified,
      converted,
      totalValue,
      conversionRate,
      statusEntries: Object.entries(byStatus),
      sourceEntries: Object.entries(bySource).slice(0, 6),
    };
  }, [leads]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Leads Analytics Dashboard"
        description="Live CRM lead pipeline, acquisition sources, and conversion performance."
        actions={
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
            <Link href="/crm">
              <Button type="button" size="sm" variant="primary">
                <i className="ph ph-users-three mr-1.5" />
                Open CRM Workspace
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Leads", value: String(stats.total), icon: "ph-user-plus", accent: "bg-primary/10 text-primary" },
          { label: "Qualified Pipeline", value: String(stats.qualified), icon: "ph-funnel", accent: "bg-sky-500/10 text-sky-600" },
          {
            label: `Converted (${stats.conversionRate}%)`,
            value: String(stats.converted),
            icon: "ph-check-circle",
            accent: "bg-emerald-500/10 text-emerald-600",
          },
          {
            label: "Estimated Lead Value",
            value: fmtCurrency(stats.totalValue),
            icon: "ph-currency-circle-dollar",
            accent: "bg-amber-500/10 text-amber-600",
          },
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
            <h2 className="text-base font-semibold text-foreground mb-3">Leads by Stage</h2>
            {stats.statusEntries.length === 0 ? (
              <EmptyState compact illustration="leads" title="No lead stages yet" />
            ) : (
              <Suspense fallback={<div className="h-[240px] animate-pulse bg-muted/40 rounded-lg" />}>
                <Chart
                  type="bar"
                  height={240}
                  series={[{ name: "Leads", data: stats.statusEntries.map(([, c]) => c) }]}
                  options={{
                    chart: { toolbar: { show: false } },
                    colors: ["#0d6efd"],
                    plotOptions: { bar: { borderRadius: 6, columnWidth: "48%" } },
                    xaxis: { categories: stats.statusEntries.map(([s]) => s) },
                  }}
                />
              </Suspense>
            )}
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5">
            <h2 className="text-base font-semibold text-foreground mb-3">Lead Acquisition Sources</h2>
            {stats.sourceEntries.length === 0 ? (
              <EmptyState compact illustration="charts" title="No source data yet" />
            ) : (
              <Suspense fallback={<div className="h-[240px] animate-pulse bg-muted/40 rounded-lg" />}>
                <Chart
                  type="donut"
                  height={240}
                  series={stats.sourceEntries.map(([, c]) => c)}
                  options={{
                    labels: stats.sourceEntries.map(([s]) => s),
                    colors: ["#0d6efd", "#16a34a", "#f59e0b", "#7c3aed", "#0284c7", "#e11d48"],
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
          <h2 className="text-base font-semibold text-foreground">Recent Leads</h2>
          <Link href="/crm" className="text-xs font-medium text-primary hover:underline">
            Manage All Leads
          </Link>
        </div>
        {isLoading ? (
          <CardContent className="p-6 text-sm text-muted-foreground">Loading live CRM leads...</CardContent>
        ) : leads.length === 0 ? (
          <CardContent className="p-6">
            <EmptyState
              illustration="leads"
              title="No CRM leads recorded yet"
              description="Add leads in the CRM workspace to see live acquisition charts and conversion metrics."
            />
            <div className="flex justify-center mt-2">
              <Link href="/crm">
                <Button type="button" size="sm" variant="primary">
                  <i className="ph ph-plus mr-1.5" />
                  Add First Lead
                </Button>
              </Link>
            </div>
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/80">
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Lead
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Company
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Source
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Value
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {leads.slice(0, 12).map((l) => (
                  <tr key={l.id} className="hover:bg-muted/40 transition-colors">
                    <td className="p-3">
                      <div className="font-medium text-foreground">{l.name || l.title || "Unnamed Lead"}</div>
                      <div className="text-xs text-muted-foreground">{l.email || l.phone || "—"}</div>
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">{l.company || "—"}</td>
                    <td className="p-3 text-xs text-muted-foreground">{l.source || "Direct"}</td>
                    <td className="p-3 text-right font-medium">
                      {fmtCurrency(Number(l.value ?? l.estimatedValue ?? 0))}
                    </td>
                    <td className="p-3 text-center">
                      <Badge variant="soft" className="text-[10px] uppercase">
                        {l.status || "new"}
                      </Badge>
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
