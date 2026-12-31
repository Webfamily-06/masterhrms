"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ShieldCheck,
  RefreshCw,
  Download,
  Building2,
  Landmark,
  Receipt,
  CheckCircle2,
  ArrowUpRight,
} from "lucide-react";

interface StatutoryPeriodRow {
  periodKey: string;
  periodMonth: number;
  periodYear: number;
  periodLabel: string;
  runId: string;
  runStatus: string;
  isPublished: boolean;
  employeeCount: number;
  grossPay: number;
  netPay: number;
  pfEmployee: number;
  pfEmployer: number;
  pfTotal: number;
  esiEmployee: number;
  esiEmployer: number;
  esiTotal: number;
  ptTotal: number;
  tdsTotal: number;
  lwfTotal: number;
  totalStatutoryLiability: number;
}

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(val) || 0);

export default function HrStatutoryReportPage() {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<string>("all");

  const { data, isLoading, refetch, isFetching } = useQuery<{
    periods: StatutoryPeriodRow[];
    totals: Record<string, number>;
    publishedOnly?: boolean;
  }>({
    queryKey: ["hr-statutory-liability-summary", selectedYear],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/hr/payroll/statutory-summary", {
        params: selectedYear !== "all" ? { year: Number(selectedYear) } : undefined,
      });
      const payload = res?.data ?? res ?? {};
      return {
        periods: Array.isArray(payload.periods) ? payload.periods : [],
        totals: payload.totals ?? {},
        publishedOnly: payload.publishedOnly !== false,
      };
    },
  });

  const periods = data?.periods ?? [];
  const totals = data?.totals ?? {};

  const handleExportCsv = () => {
    if (periods.length === 0) {
      toast.error("No published payroll periods to export");
      return;
    }
    const escapeCsvCell = (val: unknown): string => {
      let s = val === null || val === undefined ? "" : String(val);
      if (/^[=+\-@\t\r]/.test(s)) {
        s = `'${s}`;
      }
      return `"${s.replace(/"/g, '""')}"`;
    };
    const headers = [
      "Period",
      "Status",
      "Employees",
      "Gross Pay (INR)",
      "PF Employee (INR)",
      "PF Employer (INR)",
      "PF Total (INR)",
      "ESI Employee (INR)",
      "ESI Employer (INR)",
      "ESI Total (INR)",
      "Professional Tax (INR)",
      "Income Tax TDS (INR)",
      "Total Statutory Liability (INR)",
    ];
    const rows = periods.map((p) => [
      p.periodLabel,
      p.runStatus,
      p.employeeCount,
      p.grossPay.toFixed(2),
      p.pfEmployee.toFixed(2),
      p.pfEmployer.toFixed(2),
      p.pfTotal.toFixed(2),
      p.esiEmployee.toFixed(2),
      p.esiEmployer.toFixed(2),
      p.esiTotal.toFixed(2),
      p.ptTotal.toFixed(2),
      p.tdsTotal.toFixed(2),
      p.totalStatutoryLiability.toFixed(2),
    ]);
    const csv = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((r) => r.map(escapeCsvCell).join(",")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `statutory-liabilities-${selectedYear}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Statutory liability summary exported to CSV");
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Statutory Liabilities Report"
        description="Period-wise EPF, ESIC, Professional Tax, and TDS liabilities aggregated strictly from published & completed payroll runs."
      >
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter statutory year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium"
          >
            <option value="all">All Years</option>
            {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="gap-1.5">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
          <Button asChild size="sm" className="gap-1.5">
            <Link href="/hr/payroll/compliance?tab=registers">
              Open Registers &amp; Filings <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Total Statutory Due"
          value={formatINR(totals.totalStatutoryLiability || 0)}
          description={`Across ${totals.runsCount || 0} published run(s)`}
          icon={<ShieldCheck className="h-5 w-5" />}
        />
        <StatCard
          title="EPF (EE + ER)"
          value={formatINR(totals.pfTotal || 0)}
          description={`EE ${formatINR(totals.pfEmployee || 0)} · ER ${formatINR(totals.pfEmployer || 0)}`}
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard
          title="ESIC (EE + ER)"
          value={formatINR(totals.esiTotal || 0)}
          description={`EE ${formatINR(totals.esiEmployee || 0)} · ER ${formatINR(totals.esiEmployer || 0)}`}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          title="Professional Tax (PT)"
          value={formatINR(totals.ptTotal || 0)}
          description="State PT withholding"
          icon={<Receipt className="h-5 w-5" />}
        />
        <StatCard
          title="Income Tax (TDS)"
          value={formatINR(totals.tdsTotal || 0)}
          description="Section 192 / 392 TDS"
          icon={<Landmark className="h-5 w-5" />}
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Period-wise Statutory Liability Breakdown</CardTitle>
            <CardDescription>
              Draft and unpublished payroll runs are excluded automatically to guarantee audit-ready challan reconciliation.
            </CardDescription>
          </div>
          <Badge variant="outline" className="text-emerald-700 border-emerald-500/30 bg-emerald-500/10">
            Published / Completed Runs Only
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-x-auto text-xs">
            <table className="w-full">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="p-3 text-left font-semibold">Pay Period</th>
                  <th className="p-3 text-center font-semibold">Headcount</th>
                  <th className="p-3 text-right font-semibold">Gross Payroll</th>
                  <th className="p-3 text-right font-semibold">EPF (EE / ER)</th>
                  <th className="p-3 text-right font-semibold">ESIC (EE / ER)</th>
                  <th className="p-3 text-right font-semibold">Prof. Tax</th>
                  <th className="p-3 text-right font-semibold">TDS Withheld</th>
                  <th className="p-3 text-right font-semibold">Total Statutory</th>
                  <th className="p-3 text-center font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {isLoading ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-muted-foreground">
                      Loading published statutory liabilities...
                    </td>
                  </tr>
                ) : periods.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-muted-foreground">
                      No published or completed payroll runs found for the selected filter.
                    </td>
                  </tr>
                ) : (
                  periods.map((row) => (
                    <tr key={row.periodKey} className="hover:bg-muted/30">
                      <td className="p-3 font-semibold">
                        <Link
                          href={`/hr/payroll/runs/${row.runId}`}
                          className="text-primary hover:underline"
                        >
                          {row.periodLabel}
                        </Link>
                      </td>
                      <td className="p-3 text-center tabular-nums">{row.employeeCount}</td>
                      <td className="p-3 text-right tabular-nums">{formatINR(row.grossPay)}</td>
                      <td className="p-3 text-right tabular-nums">
                        <div className="font-semibold">{formatINR(row.pfTotal)}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {formatINR(row.pfEmployee)} + {formatINR(row.pfEmployer)}
                        </div>
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        <div className="font-semibold">{formatINR(row.esiTotal)}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {formatINR(row.esiEmployee)} + {formatINR(row.esiEmployer)}
                        </div>
                      </td>
                      <td className="p-3 text-right tabular-nums">{formatINR(row.ptTotal)}</td>
                      <td className="p-3 text-right tabular-nums font-semibold">{formatINR(row.tdsTotal)}</td>
                      <td className="p-3 text-right tabular-nums font-bold text-primary">
                        {formatINR(row.totalStatutoryLiability)}
                      </td>
                      <td className="p-3 text-center">
                        <Badge variant="outline" className="capitalize">
                          {row.runStatus}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
