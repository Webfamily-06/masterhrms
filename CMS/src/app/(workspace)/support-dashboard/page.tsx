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

interface TicketRow {
  id: string;
  ticketNumber?: string;
  subject: string;
  category?: string;
  priority?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export default function SupportDashboardPage() {
  const { data: tickets = [], isLoading, refetch } = useQuery<TicketRow[]>({
    queryKey: ["support-dashboard-tickets"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/helpdesk/tickets?limit=100");
        const rows = res?.tickets || res?.data || (Array.isArray(res) ? res : []);
        return Array.isArray(rows) ? rows : [];
      } catch {
        return [];
      }
    },
    staleTime: 25_000,
  });

  const { data: statsData } = useQuery<any>({
    queryKey: ["support-dashboard-stats"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/helpdesk/summary/stats");
        return res?.data || res || {};
      } catch {
        return {};
      }
    },
    staleTime: 25_000,
  });

  const metrics = useMemo(() => {
    const total = statsData?.total ?? tickets.length;
    const open =
      statsData?.open ??
      tickets.filter((t) => ["open", "new", "pending"].includes(String(t.status || "").toLowerCase())).length;
    const inProgress =
      statsData?.inProgress ??
      tickets.filter((t) => ["in_progress", "assigned"].includes(String(t.status || "").toLowerCase())).length;
    const resolved =
      statsData?.resolved ??
      tickets.filter((t) => ["resolved", "closed"].includes(String(t.status || "").toLowerCase())).length;
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

    const priorityCounts: Record<string, number> = { low: 0, medium: 0, high: 0, urgent: 0 };
    const categoryCounts: Record<string, number> = {};
    for (const t of tickets) {
      const p = String(t.priority || "medium").toLowerCase();
      priorityCounts[p] = (priorityCounts[p] || 0) + 1;
      const cat = t.category || "General";
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    }

    return { total, open, inProgress, resolved, resolutionRate, priorityCounts, categoryCounts };
  }, [tickets, statsData]);

  const categoryEntries = Object.entries(metrics.categoryCounts).slice(0, 6);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Support & Helpdesk Dashboard"
        description="Live ticket queue velocity, priority breakdown, and SLA resolution overview."
        actions={
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
            <Link href="/me/helpdesk">
              <Button type="button" size="sm" variant="primary">
                <i className="ph ph-plus mr-1.5" />
                Manage Tickets
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Tickets", value: metrics.total, icon: "ph-lifebuoy", accent: "bg-primary/10 text-primary" },
          { label: "Open / Pending", value: metrics.open, icon: "ph-envelope-open", accent: "bg-amber-500/10 text-amber-600" },
          { label: "In Progress", value: metrics.inProgress, icon: "ph-spinner", accent: "bg-sky-500/10 text-sky-600" },
          {
            label: `Resolved (${metrics.resolutionRate}%)`,
            value: metrics.resolved,
            icon: "ph-check-circle",
            accent: "bg-emerald-500/10 text-emerald-600",
          },
        ].map((kpi) => (
          <Card key={kpi.label} className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
                <p className="text-2xl font-bold text-foreground mt-1">{kpi.value}</p>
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
            <h2 className="text-base font-semibold text-foreground mb-3">Tickets by Priority</h2>
            {metrics.total === 0 ? (
              <EmptyState compact illustration="cases" title="No ticket priority data" />
            ) : (
              <Suspense fallback={<div className="h-[240px] animate-pulse bg-muted/40 rounded-lg" />}>
                <Chart
                  type="bar"
                  height={240}
                  series={[
                    {
                      name: "Tickets",
                      data: [
                        metrics.priorityCounts.low || 0,
                        metrics.priorityCounts.medium || 0,
                        metrics.priorityCounts.high || 0,
                        metrics.priorityCounts.urgent || 0,
                      ],
                    },
                  ]}
                  options={{
                    chart: { toolbar: { show: false } },
                    colors: ["#0284c7", "#0d6efd", "#f59e0b", "#e11d48"],
                    plotOptions: { bar: { distributed: true, borderRadius: 6, columnWidth: "48%" } },
                    xaxis: { categories: ["Low", "Medium", "High", "Urgent"] },
                    legend: { show: false },
                  }}
                />
              </Suspense>
            )}
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5">
            <h2 className="text-base font-semibold text-foreground mb-3">Tickets by Category</h2>
            {categoryEntries.length === 0 ? (
              <EmptyState compact illustration="charts" title="No category breakdown yet" />
            ) : (
              <Suspense fallback={<div className="h-[240px] animate-pulse bg-muted/40 rounded-lg" />}>
                <Chart
                  type="donut"
                  height={240}
                  series={categoryEntries.map(([, count]) => count)}
                  options={{
                    labels: categoryEntries.map(([name]) => name),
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
          <h2 className="text-base font-semibold text-foreground">Recent Support Tickets</h2>
          <Link href="/me/helpdesk" className="text-xs font-medium text-primary hover:underline">
            View All Tickets
          </Link>
        </div>
        {isLoading ? (
          <CardContent className="p-6 text-sm text-muted-foreground">Loading support tickets...</CardContent>
        ) : tickets.length === 0 ? (
          <CardContent className="p-6">
            <EmptyState
              illustration="cases"
              title="No support tickets found"
              description="All employee and client support requests will be tracked live here."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/80">
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Ticket
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Category
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">
                    Priority
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">
                    Status
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Created
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {tickets.slice(0, 12).map((t) => {
                  const pr = String(t.priority || "medium").toLowerCase();
                  const st = String(t.status || "open").toLowerCase();
                  return (
                    <tr key={t.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3">
                        <div className="font-medium text-foreground">{t.subject}</div>
                        <div className="text-xs font-mono text-muted-foreground">
                          {t.ticketNumber || `#${t.id.slice(0, 8)}`}
                        </div>
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">{t.category || "General"}</td>
                      <td className="p-3 text-center">
                        <Badge
                          variant={pr === "urgent" || pr === "high" ? "destructive" : pr === "low" ? "soft" : "warning"}
                          className="text-[10px] uppercase"
                        >
                          {pr}
                        </Badge>
                      </td>
                      <td className="p-3 text-center">
                        <Badge
                          variant={st === "resolved" || st === "closed" ? "success" : st === "in_progress" ? "info" : "warning"}
                          className="text-[10px] uppercase"
                        >
                          {st.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="p-3 text-right text-xs text-muted-foreground">
                        {t.createdAt ? new Date(t.createdAt).toLocaleDateString() : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
