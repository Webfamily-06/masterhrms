'use client';

import React, { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/system-states";
import { FinanceMasterHrmsWidgetsDeck } from "@/components/masterhrms-widgets/finance-widgets-deck";
import { AnimatedApexChart } from "@/components/ui/animated-chart";
import {
  KpiGridSkeleton,
  LiveDataTransition,
  TableSkeleton,
} from "@/components/ui/skeleton";

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(val || 0);

export default function FinanceDashboardPage() {
  const { data: acctDash, isLoading: dashLoading, refetch } = useQuery<any>({
    queryKey: ["finance-dashboard-accounting"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/accounting/dashboard");
        return res?.data || res || {};
      } catch {
        return {};
      }
    },
    staleTime: 25_000,
  });

  const { data: journals = [], isLoading: journalsLoading } = useQuery<any[]>({
    queryKey: ["finance-dashboard-journals"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/accounting/journal-entries?limit=15");
        const rows = res?.entries || res?.journalEntries || res?.data || (Array.isArray(res) ? res : []);
        return Array.isArray(rows) ? rows : [];
      } catch {
        return [];
      }
    },
    staleTime: 25_000,
  });

  const { data: expenses = [], isLoading: expensesLoading } = useQuery<any[]>({
    queryKey: ["finance-dashboard-expenses"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/expenses/claims?limit=50");
        const rows = res?.claims || res?.expenses || res?.data || (Array.isArray(res) ? res : []);
        return Array.isArray(rows) ? rows : [];
      } catch {
        return [];
      }
    },
    staleTime: 25_000,
  });

  const summary = useMemo(() => {
    const totalRevenue = Number(acctDash?.totalRevenue ?? acctDash?.income ?? acctDash?.summary?.totalRevenue ?? 0);
    const totalExpenses = Number(
      acctDash?.totalExpenses ??
        acctDash?.expenses ??
        acctDash?.summary?.totalExpenses ??
        expenses.reduce((s, e) => s + Number(e.amount || 0), 0)
    );
    const netProfit = Number(acctDash?.netProfit ?? acctDash?.netIncome ?? totalRevenue - totalExpenses);
    const cashBalance = Number(acctDash?.cashBalance ?? acctDash?.bankBalance ?? acctDash?.totalAssets ?? 0);

    const expByCat: Record<string, number> = {};
    for (const e of expenses) {
      const cat = e.category?.name || e.categoryName || e.category || "Operations";
      expByCat[cat] = (expByCat[cat] || 0) + Number(e.amount || 0);
    }
    const categoryEntries = Object.entries(expByCat)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return { totalRevenue, totalExpenses, netProfit, cashBalance, categoryEntries };
  }, [acctDash, expenses]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Finance & Accounting Dashboard"
        description="Real-time ledger overview, revenue vs expenses, cash position, and recent journal entries."
        actions={
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
            <Link href="/accounting">
              <Button type="button" size="sm" variant="primary">
                <i className="ph ph-calculator mr-1.5" />
                Open Accounting Ledger
              </Button>
            </Link>
          </div>
        }
      />

      {/* Live MasterHRMS Finance Widgets Deck */}
      <FinanceMasterHrmsWidgetsDeck />

      {/* Live Accounting KPI Cards */}
      <LiveDataTransition
        isLoading={dashLoading}
        skeleton={<KpiGridSkeleton count={4} />}
      >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Revenue", value: fmtCurrency(summary.totalRevenue), icon: "ph-trend-up", accent: "bg-emerald-500/10 text-emerald-600" },
          { label: "Total Expenses", value: fmtCurrency(summary.totalExpenses), icon: "ph-trend-down", accent: "bg-rose-500/10 text-rose-600" },
          {
            label: "Net Profit / Position",
            value: fmtCurrency(summary.netProfit),
            icon: "ph-scales",
            accent: summary.netProfit >= 0 ? "bg-primary/10 text-primary" : "bg-amber-500/10 text-amber-600",
          },
          { label: "Cash & Bank Assets", value: fmtCurrency(summary.cashBalance), icon: "ph-bank", accent: "bg-sky-500/10 text-sky-600" },
        ].map((kpi) => (
          <Card key={kpi.label} className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
                <p className="text-xl font-bold text-foreground mt-1 tabular-nums">{kpi.value}</p>
              </div>
              <div className={`size-10 rounded-lg flex items-center justify-center ${kpi.accent}`}>
                <i className={`ph-duotone ${kpi.icon} text-xl`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      </LiveDataTransition>

      {/* Live Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5">
            <h2 className="text-base font-semibold text-foreground mb-3">Revenue vs Expenses Overview</h2>
            {!dashLoading && summary.totalRevenue === 0 && summary.totalExpenses === 0 ? (
              <EmptyState compact illustration="budgets" title="No financial entries recorded yet" />
            ) : (
              <AnimatedApexChart
                type="bar"
                height={240}
                isLoading={dashLoading}
                series={[
                  {
                    name: "Amount (INR)",
                    data: [Math.round(summary.totalRevenue), Math.round(summary.totalExpenses), Math.round(summary.netProfit)],
                  },
                ]}
                options={{
                  chart: { toolbar: { show: false } },
                  colors: ["#16a34a", "#e11d48", "#0d6efd"],
                  plotOptions: { bar: { distributed: true, borderRadius: 6, columnWidth: "45%" } },
                  xaxis: { categories: ["Revenue", "Expenses", "Net Position"] },
                  legend: { show: false },
                }}
              />
            )}
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5">
            <h2 className="text-base font-semibold text-foreground mb-3">Expenses by Category</h2>
            {!expensesLoading && summary.categoryEntries.length === 0 ? (
              <EmptyState compact illustration="expenses" title="No expense claims logged yet" />
            ) : (
              <AnimatedApexChart
                type="donut"
                height={240}
                isLoading={expensesLoading}
                series={summary.categoryEntries.map(([, val]) => Math.round(val))}
                options={{
                  labels: summary.categoryEntries.map(([name]) => name),
                  colors: ["#0d6efd", "#f59e0b", "#16a34a", "#7c3aed", "#0284c7", "#e11d48"],
                  legend: { position: "bottom" },
                }}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Journal Entries */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <div className="px-5 py-4 border-b border-border/70 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">Recent Journal Entries</h2>
          <div className="flex items-center gap-3 text-xs">
            <Link href="/invoices" className="text-primary hover:underline font-medium">
              Invoices
            </Link>
            <Link href="/expenses" className="text-primary hover:underline font-medium">
              Expenses
            </Link>
            <Link href="/budgets" className="text-primary hover:underline font-medium">
              Budgets
            </Link>
            <Link href="/accounting" className="text-primary hover:underline font-medium">
              Full Ledger
            </Link>
          </div>
        </div>
        <LiveDataTransition
          isLoading={dashLoading || journalsLoading}
          skeleton={<TableSkeleton rows={5} cols={4} className="border-0 rounded-none shadow-none" />}
        >
        {journals.length === 0 ? (
          <CardContent className="p-6">
            <EmptyState
              illustration="receipts"
              title="No journal entries posted yet"
              description="Post invoices, expenses, or manual journal entries in Accounting to see live double-entry activity."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/80">
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Reference
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Description
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Date
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {journals.slice(0, 10).map((j: any) => (
                  <tr key={j.id} className="hover:bg-muted/40 transition-colors">
                    <td className="p-3 font-mono text-xs font-semibold text-foreground">
                      {j.entryNumber || j.reference || j.id.slice(0, 8)}
                    </td>
                    <td className="p-3 text-xs text-foreground">{j.description || j.memo || "Journal Posting"}</td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {j.date || j.entryDate ? new Date(j.date || j.entryDate).toLocaleDateString() : "—"}
                    </td>
                    <td className="p-3 text-center">
                      <Badge variant={j.status === "voided" ? "destructive" : "success"} className="text-[10px] uppercase">
                        {j.status || "posted"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </LiveDataTransition>
      </Card>
    </div>
  );
}
