"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  ChartCardSkeleton,
  LiveDataTransition,
  TableSkeleton,
} from "@/components/ui/skeleton";
import {
  HatchedBar,
  PaydeskKpiTile,
  PaydeskCardHeader,
  ExplainabilityStrip,
  formatCurrency,
  formatCompactCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { toast } from "sonner";

interface AllocationRow {
  code: string;
  name: string;
  budgetMonthly: number;
  gross: number;
  employerStatutory: number;
  totalCost: number;
  headcountWeight: number;
  budgetVariance: number;
  utilizationPct: number;
}

interface GlPreviewLine {
  componentKey: string;
  glAccountCode: string;
  glAccountName: string;
  type: "debit" | "credit";
  debit: number;
  credit: number;
  notes?: string;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function exportCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const content = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function PayrollCostAllocationPage() {
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const statutory = getStatutoryLabels(
    currency === "USD" ? "US" : currency === "IDR" ? "ID" : currency === "GBP" ? "GB" : currency === "AED" ? "AE" : "IN"
  );

  const [selectedRunId, setSelectedRunId] = useState<string>("latest");

  // Support optional ?runId= query param without Suspense issues
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const paramRunId = sp.get("runId");
    if (paramRunId) setSelectedRunId(paramRunId);
  }, []);

  // Fetch YTD runs for selector
  const { data: ytdData } = useQuery<any>({
    queryKey: ["paydesk-cost-alloc-runs-list"],
    queryFn: async () => {
      try {
        return await paydeskApi.getYtdRunsSummary();
      } catch {
        return { runs: [] };
      }
    },
    staleTime: 30_000,
  });

  const availableRuns: any[] = useMemo(() => {
    const list = Array.isArray(ytdData?.runs) ? [...ytdData.runs] : [];
    return list.sort((a, b) => (b.periodYear - a.periodYear) || (b.periodMonth - a.periodMonth));
  }, [ytdData]);

  // Fetch Department Cost Allocation for selected run
  const { data: allocData, isLoading: allocLoading } = useQuery<any>({
    queryKey: ["paydesk-cost-allocation", selectedRunId],
    queryFn: async () => {
      try {
        const res = await paydeskApi.getCostAllocation(selectedRunId || "latest");
        return res?.data ?? res ?? {};
      } catch {
        return { run: null, totalAllocatedCost: 0, allocations: [] };
      }
    },
    staleTime: 20_000,
  });

  // Fetch Balanced Double-Entry GL Journal Preview for the same run
  const activeRunIdForGl = allocData?.run?.id || selectedRunId || "latest";
  const { data: glPreview, isLoading: glLoading } = useQuery<any>({
    queryKey: ["paydesk-cost-alloc-gl-preview", activeRunIdForGl],
    queryFn: async () => {
      try {
        const res = await paydeskApi.getGlPreview(activeRunIdForGl);
        return res?.data ?? res ?? {};
      } catch {
        return { lines: [], totalDebit: 0, totalCredit: 0, balanced: true };
      }
    },
    staleTime: 20_000,
  });

  const allocations: AllocationRow[] = useMemo(
    () => (Array.isArray(allocData?.allocations) ? allocData.allocations : []),
    [allocData]
  );

  const summary = useMemo(() => {
    const totalGross = allocations.reduce((s, r) => s + Number(r.gross || 0), 0);
    const totalEmployerStatutory = allocations.reduce((s, r) => s + Number(r.employerStatutory || 0), 0);
    const totalCost = allocations.reduce((s, r) => s + Number(r.totalCost || 0), 0);
    const totalHeadcount = allocations.reduce((s, r) => s + Number(r.headcountWeight || 0), 0);
    const maxDeptCost = Math.max(1, ...allocations.map((r) => Number(r.totalCost || 0)));
    const avgCostPerHead = totalHeadcount > 0 ? totalCost / totalHeadcount : 0;

    return {
      totalGross,
      totalEmployerStatutory,
      totalCost,
      totalHeadcount,
      maxDeptCost,
      avgCostPerHead,
    };
  }, [allocations]);

  const glLines: GlPreviewLine[] = useMemo(() => {
    const apiLines: GlPreviewLine[] = Array.isArray(glPreview?.lines) ? glPreview.lines : [];
    if (apiLines.length > 0) return apiLines;
    // Synthesize a balanced preview from department allocations if GL preview has no payslips split yet
    if (summary.totalCost <= 0) return [];
    const fallback: GlPreviewLine[] = [];
    if (summary.totalGross > 0) {
      fallback.push({
        componentKey: "GROSS_SALARY",
        glAccountCode: "5010",
        glAccountName: "Employee Salaries & Wages",
        type: "debit",
        debit: summary.totalGross,
        credit: 0,
      });
    }
    if (summary.totalEmployerStatutory > 0) {
      fallback.push({
        componentKey: "EMPLOYER_STATUTORY",
        glAccountCode: "5030",
        glAccountName: `Employer ${statutory.pension} & ${statutory.healthInsurance} Expense`,
        type: "debit",
        debit: summary.totalEmployerStatutory,
        credit: 0,
      });
    }
    fallback.push({
      componentKey: "NET_SALARIES_PAYABLE",
      glAccountCode: "2010",
      glAccountName: "Salaries & Statutory Clearing Payable",
      type: "credit",
      debit: 0,
      credit: summary.totalCost,
    });
    return fallback;
  }, [glPreview, summary, statutory]);

  const totalDebit = useMemo(
    () => Number(glPreview?.totalDebit ?? glLines.reduce((s, l) => s + Number(l.debit || 0), 0)),
    [glPreview, glLines]
  );
  const totalCredit = useMemo(
    () => Number(glPreview?.totalCredit ?? glLines.reduce((s, l) => s + Number(l.credit || 0), 0)),
    [glPreview, glLines]
  );
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;

  const activeRunPeriodLabel = useMemo(() => {
    const r = allocData?.run;
    if (!r) return "Latest Payroll Run";
    const mName = FULL_MONTHS[Math.max(0, Math.min(11, Number(r.periodMonth) - 1))] || `Month ${r.periodMonth}`;
    return `${mName} ${r.periodYear}`;
  }, [allocData]);

  const handleExportAllocationCsv = () => {
    if (allocations.length === 0) {
      toast.error("No department cost allocation rows to export.");
      return;
    }
    const headers = [
      "Cost Center Code",
      "Department / Cost Center",
      "Headcount",
      "Avg Cost / Head",
      "Share %",
      "Gross Pay",
      "Employer Statutory",
      "Total Cost",
    ];
    const rows = allocations.map((r) => {
      const share = summary.totalCost > 0 ? (r.totalCost / summary.totalCost) * 100 : 0;
      const avgHead = r.headcountWeight > 0 ? r.totalCost / r.headcountWeight : 0;
      return [
        r.code,
        r.name,
        r.headcountWeight.toFixed(1),
        Math.round(avgHead),
        `${share.toFixed(1)}%`,
        r.gross,
        r.employerStatutory,
        r.totalCost,
      ];
    });
    exportCsv(`cost-allocation-${activeRunPeriodLabel.replace(/\s+/g, "-").toLowerCase()}.csv`, headers, rows);
    toast.success("Department cost allocation exported as CSV.");
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Department Cost Allocation"
        description="Analyze gross pay, employer statutory burdens, cost-center splits, and balanced double-entry GL journal allocations."
        breadcrumbs={[
          { label: "Reports", href: "/hr/reports/payroll" },
          { label: "Cost Allocation" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Chip back to Labor Cost Reports */}
            <Link
              href="/hr/reports/payroll"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-muted/40 px-3 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
            >
              <i className="ph ph-arrow-left text-xs text-muted-foreground" />
              <span>Labor Cost Reports</span>
            </Link>

            {/* Run Selector */}
            <select
              aria-label="Select payroll run"
              value={selectedRunId}
              onChange={(e) => setSelectedRunId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground min-w-[190px]"
            >
              <option value="latest">Latest Run ({activeRunPeriodLabel})</option>
              {availableRuns.map((r) => {
                const mShort = SHORT_MONTHS[Math.max(0, Math.min(11, Number(r.periodMonth) - 1))];
                return (
                  <option key={r.id} value={r.id}>
                    {mShort} {r.periodYear} · {r.runType === "regular" ? "Monthly" : r.runType} ({r.employeeCount} staff)
                  </option>
                );
              })}
            </select>

            <Button type="button" variant="outline" size="sm" onClick={handleExportAllocationCsv}>
              <ExcelIcon className="size-3.5 mr-1.5" />
              Export CSV
            </Button>

            <Button asChild variant="primary" size="sm">
              <Link href={`/hr/payroll/accounting-sync?runId=${encodeURIComponent(activeRunIdForGl)}`}>
                <i className="ph ph-arrows-left-right mr-1.5" />
                Accounting &amp; GL Sync
              </Link>
            </Button>
          </div>
        }
      />

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Total Allocated Cost"
          value={formatCompactCurrency(summary.totalCost, currency)}
          benchmark={`Run period: ${activeRunPeriodLabel}`}
          icon="ph ph-chart-pie-slice"
          isLoading={allocLoading}
        />
        <PaydeskKpiTile
          label="Gross Pay"
          value={formatCompactCurrency(summary.totalGross, currency)}
          delta={
            summary.totalCost > 0
              ? `${((summary.totalGross / summary.totalCost) * 100).toFixed(1)}% of cost`
              : undefined
          }
          deltaTone="info"
          benchmark="Salaries, allowances & overtime"
          icon="ph ph-money"
          isLoading={allocLoading}
        />
        <PaydeskKpiTile
          label="Employer Statutory"
          value={formatCompactCurrency(summary.totalEmployerStatutory, currency)}
          delta={
            summary.totalGross > 0
              ? `${((summary.totalEmployerStatutory / summary.totalGross) * 100).toFixed(1)}% burden`
              : undefined
          }
          deltaTone="warning"
          benchmark={`${statutory.pension} & ${statutory.healthInsurance} employer share`}
          icon="ph ph-shield-check"
          isLoading={allocLoading}
        />
        <PaydeskKpiTile
          label="Cost Centers / Avg Head"
          value={formatCurrency(summary.avgCostPerHead, currency)}
          benchmark={`${allocations.length} dept${allocations.length === 1 ? "" : "s"} · ${summary.totalHeadcount.toFixed(0)} FTE`}
          icon="ph ph-buildings"
          isLoading={allocLoading}
        />
      </div>

      {/* Gross Pay vs Employer Statutory by Department Horizontal Multi-Segment HatchedBar Chart */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <PaydeskCardHeader
          title="Gross Pay vs. Employer Statutory by Department"
          subtitle="Horizontal multi-segment cost comparison scaled against the highest-spend department."
          icon="ph ph-chart-bar-horizontal"
          badge={{ label: activeRunPeriodLabel, variant: "soft" }}
          action={
            <div className="flex items-center gap-3 text-[11px] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full bg-primary" />
                Gross Pay
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full bg-amber-500" />
                Employer Statutory
              </span>
            </div>
          }
        />
        <CardContent className="p-5">
          <LiveDataTransition
            isLoading={allocLoading}
            contentKey={selectedRunId}
            skeleton={<ChartCardSkeleton height={200} className="border-0 rounded-none shadow-none" />}
          >
          {allocations.length === 0 ? (
            <EmptyState
              compact
              illustration="charts"
              title="No department cost allocations for this run"
              description="Process payslips in a payroll run to automatically compute department and cost-center allocations."
              actionLabel="Go to Payroll Runs"
              onAction={() => {
                if (typeof window !== "undefined") window.location.href = "/hr/payroll/runs";
              }}
            />
          ) : (
            <div className="space-y-4">
              {allocations.map((row) => {
                const sharePct = summary.totalCost > 0 ? (row.totalCost / summary.totalCost) * 100 : 0;
                return (
                  <HatchedBar
                    key={row.code}
                    height="lg"
                    total={summary.maxDeptCost}
                    showLegend={false}
                    label={`${row.name} (${row.code}) · ${row.headcountWeight.toFixed(0)} staff · ${sharePct.toFixed(1)}%`}
                    valueText={formatCurrency(row.totalCost, currency)}
                    formatValue={(v) => formatCurrency(v, currency)}
                    segments={[
                      {
                        id: `${row.code}-gross`,
                        label: "Gross Pay",
                        value: row.gross,
                        tone: "primary",
                        hint: `${row.headcountWeight.toFixed(0)} headcount weight`,
                      },
                      {
                        id: `${row.code}-stat`,
                        label: "Employer Statutory",
                        value: row.employerStatutory,
                        tone: "amber",
                        hint: `${statutory.pension} / ${statutory.healthInsurance}`,
                      },
                    ]}
                  />
                );
              })}
            </div>
          )}
          </LiveDataTransition>
        </CardContent>
      </Card>

      {/* Full Department Cost Allocation Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <PaydeskCardHeader
          title="Department Cost Allocation Register"
          subtitle="Complete headcount, average cost per head, share %, gross pay, employer statutory, and total cost breakdown."
          icon="ph ph-table"
          badge={{ label: `${allocations.length} cost centers`, variant: "soft" }}
        />
        <CardContent className="p-0">
          <LiveDataTransition
            isLoading={allocLoading}
            contentKey={selectedRunId}
            skeleton={<TableSkeleton rows={5} cols={6} className="border-0 rounded-none shadow-none" />}
          >
          {allocations.length === 0 ? (
            <div className="p-4">
              <EmptyState
                compact
                illustration="departments"
                title="No cost center entries available"
                description="Select another payroll run or generate payslips to see department allocation lines."
              />
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-border/60">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-border/70">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 pl-5">
                      Department
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                      Headcount &amp; Avg/head
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                      Share %
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                      Gross Pay
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                      Employer Statutory
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 pr-5 text-right">
                      Total Cost
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {allocations.map((row) => {
                    const sharePct = summary.totalCost > 0 ? (row.totalCost / summary.totalCost) * 100 : 0;
                    const avgHead = row.headcountWeight > 0 ? row.totalCost / row.headcountWeight : 0;
                    return (
                      <tr key={row.code} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 pl-5">
                          <div className="font-semibold text-foreground">{row.name}</div>
                          <div className="text-[11px] font-mono text-muted-foreground">{row.code}</div>
                        </td>
                        <td className="p-3 text-right tabular-nums">
                          <div className="font-semibold text-foreground">{row.headcountWeight.toFixed(0)} people</div>
                          <div className="text-[11px] text-muted-foreground">
                            Avg {formatCompactCurrency(avgHead, currency)}/head
                          </div>
                        </td>
                        <td className="p-3 min-w-[130px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${Math.min(100, sharePct)}%` }}
                              />
                            </div>
                            <span className="font-semibold tabular-nums text-foreground w-10 text-right">
                              {sharePct.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-right font-medium tabular-nums text-foreground">
                          {formatCurrency(row.gross, currency)}
                        </td>
                        <td className="p-3 text-right font-medium tabular-nums text-amber-600 dark:text-amber-400">
                          {formatCurrency(row.employerStatutory, currency)}
                        </td>
                        <td className="p-3 pr-5 text-right font-bold tabular-nums text-foreground">
                          {formatCurrency(row.totalCost, currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/40 border-t-2 border-border/80 font-bold text-foreground">
                    <td className="p-3.5 pl-5">Total Allocated</td>
                    <td className="p-3.5 text-right tabular-nums">
                      {summary.totalHeadcount.toFixed(0)} people · Avg {formatCompactCurrency(summary.avgCostPerHead, currency)}
                    </td>
                    <td className="p-3.5 tabular-nums">100.0%</td>
                    <td className="p-3.5 text-right tabular-nums">{formatCurrency(summary.totalGross, currency)}</td>
                    <td className="p-3.5 text-right tabular-nums text-amber-600 dark:text-amber-400">
                      {formatCurrency(summary.totalEmployerStatutory, currency)}
                    </td>
                    <td className="p-3.5 pr-5 text-right tabular-nums text-primary">
                      {formatCurrency(summary.totalCost, currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          </LiveDataTransition>
        </CardContent>
      </Card>

      {/* Balanced Double-Entry GL Journal Preview Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <PaydeskCardHeader
          title="Double-Entry GL Journal Preview"
          subtitle="Pre-posting general ledger verification generated from your Chart of Accounts mapping."
          icon="ph ph-book-open-text"
          badge={{
            label: isBalanced ? "Balanced · Debits = Credits" : "Unbalanced",
            variant: isBalanced ? "success" : "destructive",
          }}
          action={
            <Button asChild variant="soft" size="xs">
              <Link href={`/hr/payroll/accounting-sync?runId=${encodeURIComponent(activeRunIdForGl)}`}>
                Edit GL Mapping &amp; Post
                <i className="ph ph-arrow-right ml-1" />
              </Link>
            </Button>
          }
        />
        <CardContent className="p-5 space-y-4">
          {/* Green Balanced Verification Banner */}
          <ExplainabilityStrip
            tone={isBalanced ? "success" : "danger"}
            title={isBalanced ? "Balanced · Debits = Credits" : "Journal Out of Balance"}
            description={
              isBalanced
                ? `Total Debits (${formatCurrency(totalDebit, currency, { decimals: 2 })}) strictly equal Total Credits (${formatCurrency(totalCredit, currency, { decimals: 2 })}). Ready to post directly into Accounting.`
                : `Debits (${formatCurrency(totalDebit, currency, { decimals: 2 })}) differ from Credits (${formatCurrency(totalCredit, currency, { decimals: 2 })}) by ${formatCurrency(Math.abs(totalDebit - totalCredit), currency, { decimals: 2 })}.`
            }
            action={{
              label: "Post in Accounting Sync",
              href: `/hr/payroll/accounting-sync?runId=${encodeURIComponent(activeRunIdForGl)}`,
              variant: "outline",
            }}
          />

          <LiveDataTransition
            isLoading={glLoading}
            contentKey={activeRunIdForGl}
            skeleton={<TableSkeleton rows={5} cols={4} />}
          >
          {glLines.length === 0 ? (
            <EmptyState
              compact
              illustration="receipts"
              title="No journal lines generated yet"
              description="Generate payslips in this payroll run to preview balanced GL debit and credit lines."
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-border/70">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                      Account Code
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                      Account Name
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                      Debit
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                      Credit
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {glLines.map((line, idx) => (
                    <tr key={`${line.glAccountCode}-${line.componentKey}-${idx}`} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 font-mono font-bold text-primary">{line.glAccountCode}</td>
                      <td className="p-3">
                        <div className="font-semibold text-foreground">{line.glAccountName}</div>
                        {line.notes && <div className="text-[11px] text-muted-foreground">{line.notes}</div>}
                      </td>
                      <td className="p-3 text-right font-semibold tabular-nums text-foreground">
                        {line.debit > 0 ? formatCurrency(line.debit, currency, { decimals: 2 }) : "—"}
                      </td>
                      <td className="p-3 text-right font-semibold tabular-nums text-foreground">
                        {line.credit > 0 ? formatCurrency(line.credit, currency, { decimals: 2 }) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-emerald-500/[0.06] border-t-2 border-emerald-500/25 font-bold">
                    <td className="p-3.5 text-emerald-700 dark:text-emerald-400" colSpan={2}>
                      <span className="inline-flex items-center gap-1.5">
                        <i className="ph-fill ph-check-circle text-sm" />
                        Journal Totals ({glLines.length} lines)
                      </span>
                    </td>
                    <td className="p-3.5 text-right tabular-nums text-foreground">
                      {formatCurrency(totalDebit, currency, { decimals: 2 })}
                    </td>
                    <td className="p-3.5 text-right tabular-nums text-foreground">
                      {formatCurrency(totalCredit, currency, { decimals: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          </LiveDataTransition>
        </CardContent>
      </Card>
    </div>
  );
}
