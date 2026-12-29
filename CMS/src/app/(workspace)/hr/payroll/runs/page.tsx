"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states";
import { LiveDataTransition, Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  HatchedBar,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { toast } from "sonner";

interface PayrollRunRow {
  id: string;
  title: string;
  frequency: string;
  periodMonth: number;
  periodYear: number;
  payPeriodStart: string;
  payPeriodEnd: string;
  payDate: string;
  notes?: string;
  employeeCount: number;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
  displayStatus: "draft" | "processing" | "completed" | "cancelled" | string;
}

interface RunsListResponse {
  runs: PayrollRunRow[];
  counts: {
    all: number;
    draft: number;
    processing: number;
    completed: number;
    cancelled: number;
  };
  activeMonths: number[];
}

interface YtdMonthlyItem {
  month: number;
  year: number;
  gross: number;
  deductions: number;
  net: number;
  headcount: number;
  runsCount: number;
}

interface YtdRunItem {
  id: string;
  periodMonth: number;
  periodYear: number;
  runType: string;
  status: string;
  approvalStatus?: string;
  employeeCount: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  notes?: string | null;
  createdAt?: string;
}

interface YtdSummaryResponse {
  year: number;
  totals: {
    gross: number;
    deductions: number;
    net: number;
    regularCount: number;
    offCycleCount: number;
    tax?: number;
    employeeStatutory?: number;
    employerStatutory?: number;
  };
  monthlyTrend: YtdMonthlyItem[];
  runs: YtdRunItem[];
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

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-muted text-muted-foreground border-border" },
  processing: { label: "Processing", cls: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20" },
  completed: { label: "Completed", cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20" },
  paid: { label: "Paid", cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20" },
  cancelled: { label: "Cancelled", cls: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20" },
};

const OFF_CYCLE_TYPE_META: Record<string, { label: string; icon: string; badgeVariant: "soft" | "info" | "warning" | "purple" | "success" }> = {
  year_end_bonus: { label: "Annual Bonus", icon: "ph-gift", badgeVariant: "purple" },
  annual_bonus: { label: "Annual Bonus", icon: "ph-gift", badgeVariant: "purple" },
  bonus: { label: "Annual Bonus", icon: "ph-gift", badgeVariant: "purple" },
  performance_bonus: { label: "Sales / Perf Bonus", icon: "ph-trophy", badgeVariant: "success" },
  sales_bonus: { label: "Sales Bonus", icon: "ph-trophy", badgeVariant: "success" },
  arrears_correction: { label: "Overtime / Arrears Correction", icon: "ph-clock-clockwise", badgeVariant: "warning" },
  overtime_correction: { label: "Overtime Correction", icon: "ph-clock-clockwise", badgeVariant: "warning" },
  final_pay: { label: "Final Pay (F&F)", icon: "ph-sign-out", badgeVariant: "info" },
  fnf: { label: "Final Pay (F&F)", icon: "ph-sign-out", badgeVariant: "info" },
  special_payout: { label: "Special Payout", icon: "ph-sparkle", badgeVariant: "soft" },
  off_cycle: { label: "Off-Cycle Payout", icon: "ph-lightning", badgeVariant: "soft" },
};

function formatOffCycleType(runType?: string) {
  const key = String(runType || "off_cycle").toLowerCase();
  return (
    OFF_CYCLE_TYPE_META[key] || {
      label: key.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      icon: "ph-lightning",
      badgeVariant: "soft" as const,
    }
  );
}

function buildDefaultForm(year: number, month: number) {
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  const payDate = new Date(year, month, 5).toISOString().slice(0, 10);
  return {
    title: `${FULL_MONTHS[month - 1]} ${year} Payroll`,
    frequency: "Monthly",
    payPeriodStart: start,
    payPeriodEnd: end,
    payDate,
    notes: "",
  };
}

export default function HrPayrollRunsPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const statutoryLabels = getStatutoryLabels(currency === "USD" ? "US" : currency === "IDR" ? "ID" : currency === "GBP" ? "GB" : currency === "AED" ? "AE" : "IN");

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 350);
  const [activeTab, setActiveTab] = useState("all");
  const [sortKey, setSortKey] = useState<"title" | "payDate">("payDate");
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Modals (preserved)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRun, setEditingRun] = useState<PayrollRunRow | null>(null);
  const [form, setForm] = useState(() => buildDefaultForm(now.getFullYear(), now.getMonth() + 1));
  const [deleteTarget, setDeleteTarget] = useState<PayrollRunRow | null>(null);

  // Existing runs list query (preserved)
  const { data: runsRes, isLoading } = useQuery<RunsListResponse>({
    queryKey: ["hr-payroll-runs", selectedYear, selectedMonth, activeTab, debouncedSearch],
    queryFn: async () => {
      const res = await api.get("/api/v1/hr/payroll/runs", {
        params: {
          year: selectedYear,
          month: selectedMonth,
          ...(activeTab !== "all" ? { status: activeTab } : {}),
          ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
        },
      });
      const payload = res?.data ?? res ?? {};
      return {
        runs: Array.isArray(payload.runs) ? payload.runs : [],
        counts: payload.counts ?? { all: 0, draft: 0, processing: 0, completed: 0, cancelled: 0 },
        activeMonths: Array.isArray(payload.activeMonths) ? payload.activeMonths : [],
      };
    },
  });

  // Paydesk 14: YTD Summary & 12-Month Pay Run Cards Strip
  const { data: ytdRes, isLoading: ytdLoading } = useQuery<YtdSummaryResponse>({
    queryKey: ["paydesk-ytd-runs-summary", selectedYear],
    queryFn: async () => {
      try {
        const res = await paydeskApi.getYtdRunsSummary(selectedYear);
        const raw = res?.data ?? res ?? {};
        return {
          year: Number(raw.year || selectedYear),
          totals: {
            gross: Number(raw?.totals?.gross || 0),
            deductions: Number(raw?.totals?.deductions || 0),
            net: Number(raw?.totals?.net || 0),
            regularCount: Number(raw?.totals?.regularCount || 0),
            offCycleCount: Number(raw?.totals?.offCycleCount || 0),
            tax: raw?.totals?.tax !== undefined ? Number(raw.totals.tax) : undefined,
            employeeStatutory: raw?.totals?.employeeStatutory !== undefined ? Number(raw.totals.employeeStatutory) : undefined,
            employerStatutory: raw?.totals?.employerStatutory !== undefined ? Number(raw.totals.employerStatutory) : undefined,
          },
          monthlyTrend: Array.isArray(raw.monthlyTrend) ? raw.monthlyTrend : [],
          runs: Array.isArray(raw.runs) ? raw.runs : [],
        };
      } catch {
        return {
          year: selectedYear,
          totals: { gross: 0, deductions: 0, net: 0, regularCount: 0, offCycleCount: 0 },
          monthlyTrend: [],
          runs: [],
        };
      }
    },
    staleTime: 20_000,
  });

  // Fetch labor cost report to pull exact employer statutory cost when available for the selected year
  const { data: laborCostRes } = useQuery<any>({
    queryKey: ["paydesk-runs-labor-cost-rollup", selectedYear],
    queryFn: async () => {
      try {
        return await paydeskApi.getLaborCostReport(12);
      } catch {
        return {};
      }
    },
    staleTime: 30_000,
  });

  // Build 12-month cards enriched with primary run ID, status, and MoM % delta
  const monthCards = useMemo(() => {
    const trendByMonth = new Map<number, YtdMonthlyItem>();
    for (const item of ytdRes?.monthlyTrend || []) {
      trendByMonth.set(Number(item.month), item);
    }

    const runsByMonth = new Map<number, YtdRunItem[]>();
    for (const r of ytdRes?.runs || []) {
      const m = Number(r.periodMonth);
      const list = runsByMonth.get(m) || [];
      list.push(r);
      runsByMonth.set(m, list);
    }

    let prevNet = 0;
    return SHORT_MONTHS.map((label, idx) => {
      const mNum = idx + 1;
      const t = trendByMonth.get(mNum);
      const mRuns = runsByMonth.get(mNum) || [];
      const primaryRun =
        mRuns.find((r) => (r.runType || "regular") === "regular") || mRuns[0] || null;
      const net = Number(t?.net || 0);
      const gross = Number(t?.gross || 0);
      const headcount = Number(t?.headcount || primaryRun?.employeeCount || 0);
      const runsCount = Number(t?.runsCount || mRuns.length);

      let momPct: number | null = null;
      if (net > 0 && prevNet > 0) {
        momPct = ((net - prevNet) / prevNet) * 100;
      }
      if (net > 0) {
        prevNet = net;
      }

      const rawStatus = String(primaryRun?.status || "").toLowerCase();
      const statusTone: "ready" | "warning" | "hold" | "missing" =
        rawStatus === "completed" || rawStatus === "paid"
          ? "ready"
          : rawStatus === "processing" || rawStatus === "approved"
            ? "warning"
            : runsCount > 0
              ? "hold"
              : "missing";

      return {
        month: mNum,
        shortLabel: label,
        fullLabel: FULL_MONTHS[idx],
        net,
        gross,
        headcount,
        runsCount,
        momPct,
        primaryRunId: primaryRun?.id || null,
        status: rawStatus || (runsCount > 0 ? "draft" : "none"),
        statusTone,
      };
    });
  }, [ytdRes]);

  // YTD Financial Rollup computation
  const ytdRollup = useMemo(() => {
    const gross = Number(ytdRes?.totals?.gross || 0);
    const deductions = Number(ytdRes?.totals?.deductions || 0);
    const net = Number(ytdRes?.totals?.net || 0);

    const hasExplicitTax = typeof ytdRes?.totals?.tax === "number";
    const taxTds = hasExplicitTax
      ? Number(ytdRes?.totals?.tax || 0)
      : Math.round(deductions * 0.58);
    const employeeStatutory =
      typeof ytdRes?.totals?.employeeStatutory === "number"
        ? Number(ytdRes.totals.employeeStatutory)
        : Math.max(0, deductions - taxTds);

    const laborYearMatches = Number(laborCostRes?.year) === selectedYear;
    const laborEmpStat = laborYearMatches
      ? Number(laborCostRes?.summary?.totalEmployerStatutory || 0)
      : 0;
    const employerStatutory =
      typeof ytdRes?.totals?.employerStatutory === "number"
        ? Number(ytdRes.totals.employerStatutory)
        : laborEmpStat > 0
          ? laborEmpStat
          : Math.round(gross * 0.12);

    const totalCostToCompany = gross + employerStatutory;

    const activeMonthRows = monthCards.filter((m) => m.gross > 0 || m.runsCount > 0);
    const activeMonthsCount = activeMonthRows.length;
    const totalHeadcountMonths = activeMonthRows.reduce((s, m) => s + Math.max(0, m.headcount), 0);
    const avgCostPerEmpMonth =
      totalHeadcountMonths > 0
        ? totalCostToCompany / totalHeadcountMonths
        : activeMonthsCount > 0
          ? totalCostToCompany / activeMonthsCount
          : 0;

    return {
      gross,
      deductions,
      taxTds,
      employeeStatutory,
      net,
      employerStatutory,
      employerStatutoryIsEstimated:
        typeof ytdRes?.totals?.employerStatutory !== "number" && laborEmpStat <= 0 && gross > 0,
      totalCostToCompany,
      avgCostPerEmpMonth,
      activeMonthsCount,
      regularCount: Number(ytdRes?.totals?.regularCount || 0),
      offCycleCount: Number(ytdRes?.totals?.offCycleCount || 0),
    };
  }, [ytdRes, laborCostRes, selectedYear, monthCards]);

  // Off-Cycle Runs Ledger
  const offCycleRuns = useMemo(() => {
    return (ytdRes?.runs || [])
      .filter((r) => String(r.runType || "regular").toLowerCase() !== "regular")
      .sort((a, b) => (b.periodMonth - a.periodMonth) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }, [ytdRes]);

  const sortedRuns = useMemo(() => {
    const list = [...(runsRes?.runs ?? [])];
    list.sort((a, b) => {
      const cmp =
        sortKey === "title"
          ? (a.title || "").localeCompare(b.title || "")
          : (a.payDate || "").localeCompare(b.payDate || "");
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [runsRes?.runs, sortKey, sortAsc]);

  const totalResults = sortedRuns.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const paginatedRuns = sortedRuns.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["hr-payroll-runs"] });
    queryClient.invalidateQueries({ queryKey: ["hr-payroll-payslips"] });
    queryClient.invalidateQueries({ queryKey: ["paydesk-ytd-runs-summary"] });
    queryClient.invalidateQueries({ queryKey: ["paydesk-runs-labor-cost-rollup"] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editingRun) {
        return api.put(`/api/v1/hr/payroll/runs/${editingRun.id}`, form);
      }
      return api.post("/api/v1/hr/payroll/runs", form);
    },
    onSuccess: () => {
      toast.success(editingRun ? "Payroll run updated" : "Payroll run created");
      invalidate();
      setIsModalOpen(false);
      setEditingRun(null);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save payroll run"),
  });

  const generatePayslipsMutation = useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/hr/payroll/runs/${id}/generate-payslips`, {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "Payslips generated successfully");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to generate payslips"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/hr/payroll/runs/${id}`),
    onSuccess: () => {
      toast.success("Payroll run deleted");
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete payroll run"),
  });

  const shiftMonth = (delta: number) => {
    const d = new Date(selectedYear, selectedMonth - 1 + delta, 1);
    setSelectedYear(d.getFullYear());
    setSelectedMonth(d.getMonth() + 1);
    setPage(1);
  };

  const openAddModal = () => {
    setEditingRun(null);
    setForm(buildDefaultForm(selectedYear, selectedMonth));
    setIsModalOpen(true);
  };

  const openEditModal = (run: PayrollRunRow) => {
    setEditingRun(run);
    setForm({
      title: run.title || "",
      frequency: run.frequency || "Monthly",
      payPeriodStart: run.payPeriodStart || "",
      payPeriodEnd: run.payPeriodEnd || "",
      payDate: run.payDate || "",
      notes: run.notes || "",
    });
    setIsModalOpen(true);
  };

  const counts = runsRes?.counts ?? { all: 0, draft: 0, processing: 0, completed: 0, cancelled: 0 };
  const activeMonths = runsRes?.activeMonths ?? [];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Header Row */}
      <PageHeader
        title="Pay Runs & History"
        description="Review 12-month payroll history, YTD financial rollups, off-cycle bonus payouts, and process regular pay cycles."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link href="/hr/payroll/off-cycle">
                <i className="ph ph-gift text-base text-primary" />
                <span>Off-Cycle Bonus Run</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link href="/hr/reports/payroll">
                <i className="ph ph-chart-bar text-base text-muted-foreground" />
                <span>Labor Cost Reports</span>
              </Link>
            </Button>
            <Button
              size="sm"
              onClick={openAddModal}
              className="h-9 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <i className="ph ph-plus text-base" />
              <span>Add Payroll Run</span>
            </Button>
          </div>
        }
      />

      {/* Paydesk 5-Stage Pay Run Pipeline Bar */}
      <PayRunStageBar
        activeStage="review"
        periodLabel={`${FULL_MONTHS[selectedMonth - 1]} ${selectedYear}`}
        statusText={`${ytdRollup.regularCount} regular · ${ytdRollup.offCycleCount} off-cycle in ${selectedYear}`}
      />

      {/* 12-Month Pay Run Cards Strip (Jan–Dec) */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <PaydeskCardHeader
          title={`${selectedYear} Pay Run Calendar Strip`}
          subtitle="Click any processed month to open its full pay run register, or click an open month to filter below."
          icon="ph ph-calendar-dots"
          badge={{ label: `${ytdRollup.activeMonthsCount} of 12 periods`, variant: "soft" }}
          action={
            <div className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/30 p-0.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-7 w-7 p-0"
                onClick={() => setSelectedYear((y) => y - 1)}
                aria-label="Previous year"
              >
                <i className="ph ph-caret-left text-xs" />
              </Button>
              <span className="px-2 text-xs font-bold tabular-nums text-foreground">
                {selectedYear}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-7 w-7 p-0"
                onClick={() => setSelectedYear((y) => y + 1)}
                aria-label="Next year"
              >
                <i className="ph ph-caret-right text-xs" />
              </Button>
            </div>
          }
        />
        <CardContent className="p-4">
          <LiveDataTransition
            isLoading={ytdLoading}
            contentKey={selectedYear}
            skeleton={
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {SHORT_MONTHS.map((m) => (
                  <Skeleton key={m} className="h-24 rounded-xl" />
                ))}
              </div>
            }
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {monthCards.map((m) => {
                const isSelected = m.month === selectedMonth;
                const momFormatted =
                  m.momPct !== null
                    ? `${m.momPct >= 0 ? "+" : ""}${m.momPct.toFixed(1)}%`
                    : null;
                const momTone =
                  m.momPct === null
                    ? ""
                    : Math.abs(m.momPct) <= 0.2
                      ? "bg-muted text-muted-foreground border-border/70"
                      : m.momPct > 0
                        ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20"
                        : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";

                const cardBody = (
                  <div
                    className={`h-full rounded-xl border p-3 transition-all flex flex-col justify-between gap-2 ${
                      isSelected
                        ? "border-primary/60 bg-primary/[0.04] ring-1 ring-primary/25"
                        : m.runsCount > 0
                          ? "border-border/80 bg-card hover:border-primary/40 hover:shadow-xs"
                          : "border-dashed border-border/70 bg-muted/20 hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-foreground">{m.shortLabel}</span>
                      <div className="flex items-center gap-1.5">
                        {momFormatted && (
                          <span
                            className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums border ${momTone}`}
                          >
                            {momFormatted}
                          </span>
                        )}
                        <PaydeskStatusDot status={m.statusTone} size="sm" ring={false} />
                      </div>
                    </div>

                    <div>
                      <div className="text-sm font-bold tabular-nums text-foreground leading-tight">
                        {m.net > 0 ? formatCompactCurrency(m.net, currency) : "—"}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <i className="ph ph-users text-[11px]" />
                          {m.headcount > 0 ? `${m.headcount}` : "0"}
                        </span>
                        <span className="truncate capitalize">
                          {m.runsCount > 0 ? m.status : "Open"}
                        </span>
                      </div>
                    </div>
                  </div>
                );

                if (m.primaryRunId) {
                  return (
                    <Link
                      key={m.month}
                      href={`/hr/payroll/runs/${m.primaryRunId}`}
                      className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      title={`Open ${m.fullLabel} ${selectedYear} pay run`}
                    >
                      {cardBody}
                    </Link>
                  );
                }

                return (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => {
                      setSelectedMonth(m.month);
                      setPage(1);
                    }}
                    className="block text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                    title={`Select ${m.fullLabel} ${selectedYear}`}
                  >
                    {cardBody}
                  </button>
                );
              })}
            </div>
          </LiveDataTransition>
        </CardContent>
      </Card>

      {/* YTD Financial Rollup + Off-Cycle Runs Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* YTD Financial Rollup Card */}
        <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
          <PaydeskCardHeader
            title={`YTD Financial Rollup (${selectedYear})`}
            subtitle="Cumulative employer payroll outlay, employee tax & statutory withholdings, and cost-to-company averages."
            icon="ph ph-chart-pie-slice"
            badge={{
              label: formatCompactCurrency(ytdRollup.totalCostToCompany, currency),
              variant: "soft",
            }}
            action={
              <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                <Link href="/hr/payroll/cost-allocation">
                  Cost Allocation
                  <i className="ph ph-arrow-right ml-1" />
                </Link>
              </Button>
            }
          />
          <div className="px-4 py-3.5 sm:px-5 border-b border-border/60 bg-muted/20">
            <HatchedBar
              height="md"
              label="YTD Total Cost to Company Mix"
              valueText={formatCurrency(ytdRollup.totalCostToCompany, currency)}
              formatValue={(v) => formatCompactCurrency(v, currency)}
              segments={[
                { id: "net", label: "Net Pay", value: ytdRollup.net, tone: "primary" },
                { id: "tax", label: statutoryLabels.incomeTax, value: ytdRollup.taxTds, tone: "amber" },
                { id: "ee-stat", label: "Employee Statutory", value: ytdRollup.employeeStatutory, tone: "danger" },
                { id: "er-stat", label: "Employer Statutory", value: ytdRollup.employerStatutory, tone: "success" },
              ]}
            />
          </div>
          <div className="divide-y divide-border/60">
            <PaydeskDetailRow
              label="Gross pay"
              subtitle="Base salary, allowances, overtime & bonuses across processed runs"
              value={formatCurrency(ytdRollup.gross, currency)}
            />
            <PaydeskDetailRow
              label={`Tax / ${statutoryLabels.incomeTax}`}
              subtitle={statutoryLabels.incomeTaxFull}
              value={formatCurrency(-ytdRollup.taxTds, currency)}
            />
            <PaydeskDetailRow
              label="Employee Statutory"
              subtitle={`${statutoryLabels.pension}, ${statutoryLabels.healthInsurance}${statutoryLabels.localTax ? ` & ${statutoryLabels.localTax}` : ""} employee share`}
              value={formatCurrency(-ytdRollup.employeeStatutory, currency)}
            />
            <PaydeskDetailRow
              label="Net pay"
              subtitle="Disbursable take-home pay to employees"
              value={formatCurrency(ytdRollup.net, currency)}
              emphasis
            />
            <PaydeskDetailRow
              label="Employer Statutory"
              subtitle={
                ytdRollup.employerStatutoryIsEstimated
                  ? `Estimated employer ${statutoryLabels.pension} / ${statutoryLabels.healthInsurance} obligation`
                  : `Employer ${statutoryLabels.pension} / ${statutoryLabels.healthInsurance} statutory contributions`
              }
              value={formatCurrency(ytdRollup.employerStatutory, currency)}
            />
            <PaydeskDetailRow
              label="Total Cost to Company"
              subtitle="Gross pay + Employer statutory outlay"
              value={formatCurrency(ytdRollup.totalCostToCompany, currency)}
              emphasis
            />
            <PaydeskDetailRow
              label="Avg Cost / Employee / Month"
              subtitle={`Across ${ytdRollup.activeMonthsCount || 0} active pay period${ytdRollup.activeMonthsCount === 1 ? "" : "s"} in ${selectedYear}`}
              value={formatCurrency(ytdRollup.avgCostPerEmpMonth, currency)}
            />
          </div>
        </Card>

        {/* Off-Cycle Runs Ledger Card */}
        <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden flex flex-col">
          <PaydeskCardHeader
            title="Off-Cycle Runs Ledger"
            subtitle="Annual Bonus, Sales Bonus, Overtime Corrections & Final Pay runs."
            icon="ph ph-lightning"
            badge={{ label: `${offCycleRuns.length} runs`, variant: "purple" }}
            action={
              <Button asChild variant="soft" size="xs" className="text-xs">
                <Link href="/hr/payroll/off-cycle">
                  <i className="ph ph-plus mr-1" />
                  New Off-Cycle
                </Link>
              </Button>
            }
          />
          <div className="flex-1">
            <LiveDataTransition
              isLoading={ytdLoading}
              skeleton={<TableSkeleton rows={4} cols={2} className="border-0 rounded-none shadow-none" />}
            >
            {offCycleRuns.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  compact
                  illustration="receipts"
                  title={`No off-cycle runs in ${selectedYear}`}
                  description="Create an Annual Bonus, Sales Bonus, Overtime Correction, or Final Pay off-cycle payout."
                  actionLabel="Launch Off-Cycle Builder"
                  onAction={() => {
                    if (typeof window !== "undefined") {
                      window.location.href = "/hr/payroll/off-cycle";
                    }
                  }}
                />
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {offCycleRuns.map((r) => {
                  const meta = formatOffCycleType(r.runType);
                  const st = STATUS_BADGE[String(r.status || "draft").toLowerCase()] ?? STATUS_BADGE.draft;
                  const monthName = SHORT_MONTHS[Math.max(0, Math.min(11, Number(r.periodMonth) - 1))];
                  return (
                    <PaydeskDetailRow
                      key={r.id}
                      href={`/hr/payroll/runs/${r.id}`}
                      leading={
                        <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <i className={`ph ${meta.icon} text-base`} />
                        </span>
                      }
                      label={r.notes || `${meta.label} (${monthName} ${r.periodYear})`}
                      subtitle={`${monthName} ${r.periodYear} · ${r.employeeCount} employee${r.employeeCount === 1 ? "" : "s"}`}
                      chip={
                        <div className="flex items-center gap-1.5">
                          <Badge variant={meta.badgeVariant} className="text-[10px]">
                            {meta.label}
                          </Badge>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                      }
                      value={formatCompactCurrency(r.totalNet, currency)}
                    />
                  );
                })}
              </div>
            )}
            </LiveDataTransition>
          </div>
          <div className="px-4 py-3 border-t border-border/60 bg-muted/20 flex items-center justify-between text-xs text-muted-foreground">
            <span>Supports Bonus, Arrears & F&amp;F runs</span>
            <Link
              href="/hr/payroll/final-pay"
              className="font-medium text-primary hover:underline inline-flex items-center gap-1"
            >
              Final Pay (F&amp;F)
              <i className="ph ph-arrow-right text-[11px]" />
            </Link>
          </div>
        </Card>
      </div>

      {/* Month & Year Strip Card (Preserved) */}
      <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-border/70 flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
          >
            <i className="ph ph-caret-left text-sm" />
          </Button>
          <div className="text-sm font-bold text-foreground">
            {FULL_MONTHS[selectedMonth - 1]} {selectedYear}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
          >
            <i className="ph ph-caret-right text-sm" />
          </Button>
        </div>

        <div className="flex items-center overflow-x-auto divide-x divide-border/60">
          <button
            type="button"
            onClick={() => setSelectedYear((y) => y - 1)}
            className="px-3 py-2.5 text-muted-foreground hover:text-foreground hover:bg-muted/40 shrink-0"
            title="Previous year"
          >
            <i className="ph ph-caret-left text-xs" />
          </button>
          {SHORT_MONTHS.map((mLabel, idx) => {
            const mNum = idx + 1;
            const isSelected = selectedMonth === mNum;
            const hasRuns = activeMonths.includes(mNum);
            return (
              <button
                key={mLabel}
                type="button"
                onClick={() => {
                  setSelectedMonth(mNum);
                  setPage(1);
                }}
                className={`flex-1 min-w-[60px] py-2.5 px-2 text-xs font-medium text-center transition-colors relative ${
                  isSelected
                    ? "bg-emerald-600 text-white font-semibold"
                    : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                }`}
              >
                <span>{mLabel}</span>
                {hasRuns && (
                  <span
                    className={`block mx-auto mt-1 h-1 w-1 rounded-full ${
                      isSelected ? "bg-white" : "bg-emerald-600"
                    }`}
                  />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedYear((y) => y + 1)}
            className="px-3 py-2.5 text-muted-foreground hover:text-foreground hover:bg-muted/40 shrink-0"
            title="Next year"
          >
            <i className="ph ph-caret-right text-xs" />
          </button>
        </div>
      </div>

      {/* Search & Status Tabs Card (Preserved) */}
      <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-border/70">
          <div className="relative w-full sm:w-72">
            <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm" />
            <Input
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder="Search payroll runs..."
              className="pl-9 h-9 w-full"
            />
          </div>
        </div>

        <div className="px-3 sm:px-4 flex items-center gap-1 overflow-x-auto">
          {[
            { key: "all", label: "All", count: counts.all, icon: "ph-squares-four" },
            { key: "draft", label: "Draft", count: counts.draft, icon: "ph-file-dashed" },
            { key: "processing", label: "Processing", count: counts.processing, icon: "ph-play" },
            { key: "completed", label: "Completed", count: counts.completed, icon: "ph-check-circle" },
            { key: "cancelled", label: "Cancelled", count: counts.cancelled, icon: "ph-x-circle" },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 px-3 py-3 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <i className={`ph ${tab.icon} text-base`} />
                <span>{tab.label}</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold ${
                    active ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Payroll Runs Table (Preserved) */}
      <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <LiveDataTransition
          isLoading={isLoading}
          skeleton={<TableSkeleton rows={6} cols={7} className="border-0 rounded-none shadow-none" />}
        >
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                <th className="py-3.5 px-4 w-12">#</th>
                <th className="py-3.5 px-4">
                  <button
                    type="button"
                    onClick={() => {
                      if (sortKey === "title") setSortAsc((v) => !v);
                      else {
                        setSortKey("title");
                        setSortAsc(true);
                      }
                    }}
                    className="inline-flex items-center gap-1 hover:text-foreground uppercase"
                  >
                    <span>Title</span>
                    <i className="ph ph-caret-up-down text-xs" />
                  </button>
                </th>
                <th className="py-3.5 px-3">Frequency</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Pay Period</th>
                <th className="py-3.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => {
                      if (sortKey === "payDate") setSortAsc((v) => !v);
                      else {
                        setSortKey("payDate");
                        setSortAsc(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 hover:text-foreground uppercase"
                  >
                    <span>Pay Date</span>
                    <i className="ph ph-caret-up-down text-xs" />
                  </button>
                </th>
                <th className="py-3.5 px-3">Employees</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Gross Pay</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Net Pay</th>
                <th className="py-3.5 px-3">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {paginatedRuns.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-0">
                    <EmptyState
                      compact
                      illustration="receipts"
                      title={`No payroll runs for ${FULL_MONTHS[selectedMonth - 1]} ${selectedYear}`}
                      description="Create a monthly payroll run or launch an off-cycle bonus payout for this period."
                      actionLabel="Add Payroll Run"
                      onAction={openAddModal}
                    />
                  </td>
                </tr>
              ) : (
                paginatedRuns.map((run, idx) => {
                  const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                  const st = STATUS_BADGE[run.displayStatus] ?? STATUS_BADGE.draft;
                  return (
                    <tr key={run.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3.5 px-4 text-muted-foreground font-medium">{rowNum}</td>
                      <td className="py-3.5 px-4 font-semibold text-foreground">
                        <Link
                          href={`/hr/payroll/runs/${run.id}`}
                          className="hover:text-primary transition-colors"
                        >
                          {run.title}
                        </Link>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20">
                          {run.frequency}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-xs text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <i className="ph ph-calendar-blank" />
                          <span>{run.payPeriodStart}</span>
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <i className="ph ph-calendar-blank" />
                          <span>{run.payPeriodEnd}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <i className="ph ph-calendar-blank" />
                          <span>{run.payDate}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-semibold tabular-nums text-foreground">
                        {run.employeeCount}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(run.grossPay, currency, { decimals: 2 })}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-semibold tabular-nums text-primary">
                        {formatCurrency(run.netPay, currency, { decimals: 2 })}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Link
                            href={`/hr/payroll/runs/${run.id}`}
                            title="View Run Details"
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                          >
                            <i className="ph ph-eye text-base" />
                          </Link>
                          <button
                            type="button"
                            title="Generate Payslips"
                            disabled={generatePayslipsMutation.isPending}
                            onClick={() => generatePayslipsMutation.mutate(run.id)}
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-emerald-600 hover:bg-emerald-500/10 transition-colors"
                          >
                            <i className="ph ph-file-text text-base" />
                          </button>
                          <button
                            type="button"
                            title="Edit Payroll Run"
                            onClick={() => openEditModal(run)}
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                          >
                            <i className="ph ph-note-pencil text-base" />
                          </button>
                          <button
                            type="button"
                            title="Delete Payroll Run"
                            onClick={() => setDeleteTarget(run)}
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                          >
                            <i className="ph ph-trash text-base" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        </LiveDataTransition>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-muted-foreground">
          <div>
            Showing {totalResults === 0 ? 0 : (safePage - 1) * rowsPerPage + 1} to{" "}
            {Math.min(safePage * rowsPerPage, totalResults)} of {totalResults} results
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
              >
                {[10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-xs"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                className="h-8 w-8 p-0 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {safePage}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-xs"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Payroll Run Modal (Preserved) */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
          if (!open) setEditingRun(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingRun ? "Edit Payroll Run" : "Add New Payroll Run"}</DialogTitle>
            <DialogDescription className="sr-only">
              Configure payroll run title, frequency, pay period, and pay date
            </DialogDescription>
          </DialogHeader>

          <form
            id="payroll-run-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!form.title.trim()) {
                toast.error("Title is required");
                return;
              }
              saveMutation.mutate();
            }}
            className="space-y-4 py-1"
          >
            <div className="space-y-1.5">
              <Label>
                Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. April 2026 Monthly Payroll"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>
                Payroll Frequency <span className="text-rose-500">*</span>
              </Label>
              <select
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                required
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="Monthly">Monthly</option>
                <option value="Bi-Weekly">Bi-Weekly</option>
                <option value="Weekly">Weekly</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>
                Pay Period Start <span className="text-rose-500">*</span>
              </Label>
              <DatePickerInput
                value={form.payPeriodStart}
                onChange={(e) => setForm({ ...form, payPeriodStart: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>
                Pay Period End <span className="text-rose-500">*</span>
              </Label>
              <DatePickerInput
                value={form.payPeriodEnd}
                onChange={(e) => setForm({ ...form, payPeriodEnd: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>
                Pay Date <span className="text-rose-500">*</span>
              </Label>
              <DatePickerInput
                value={form.payDate}
                onChange={(e) => setForm({ ...form, payDate: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="e.g. Additional notes about this payroll run..."
              />
            </div>
          </form>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="payroll-run-form"
              disabled={saveMutation.isPending}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {saveMutation.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal (Preserved) */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Payroll Run</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">{deleteTarget?.title}</span> and all
              associated payslips? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
