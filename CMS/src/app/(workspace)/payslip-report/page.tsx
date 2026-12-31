"use client";

import { useId, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  ChartCardSkeleton,
  LiveDataTransition,
  TableSkeleton,
} from "@/components/ui/skeleton";
import {
  HatchedBar,
  PaydeskHatchPattern,
  PaydeskKpiTile,
  PaydeskCardHeader,
  PaydeskDetailRow,
  formatCurrency,
  formatCompactCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { toast } from "sonner";
import {
  FileText,
  Calendar,
  Eye,
  CheckCircle2,
  Clock,
  Printer,
  CreditCard,
} from "lucide-react";

const MONTHS = [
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

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function triggerCsvDownload(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (val: string | number) => {
    let s = String(val ?? "");
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function extractPayslipBreakdown(p: any) {
  const rawBd = p?.breakdown;
  let bd: any = {};
  if (typeof rawBd === "string") {
    try {
      bd = JSON.parse(rawBd) || {};
    } catch {
      bd = {};
    }
  } else if (rawBd && typeof rawBd === "object") {
    bd = rawBd;
  }

  const earnings = bd.earnings || {};
  const deductions = bd.deductions || {};
  const statutory = bd.statutory || {};
  const empContrib = bd.employerContributions || {};

  const gross = Number(p?.grossPay ?? p?.grossSalary ?? p?.grossAmount ?? bd.grossSalary ?? 0) || 0;
  const net = Number(p?.netPay ?? p?.netSalary ?? p?.netAmount ?? bd.netSalary ?? 0) || 0;
  const totalDeductions = Number(p?.totalDeductions ?? p?.deductions ?? bd.totalDeductions ?? 0) || 0;

  const basic = Number(
    p?.basicPay ??
    earnings.basic ??
    earnings.basicPay ??
    bd.basic ??
    bd.basicPay ??
    bd.basicSalary ??
    0
  ) || 0;
  const hra = Number(p?.hra ?? earnings.hra ?? bd.hra ?? 0) || 0;
  const overtime = Number(p?.overtimePay ?? earnings.overtime ?? bd.overtimeAmount ?? bd.overtime ?? 0) || 0;
  const allowances =
    basic > 0
      ? Math.max(0, gross - basic - overtime)
      : Number(earnings.allowances ?? bd.allowances ?? hra ?? 0) || 0;

  const pf = Number(
    p?.pfAmount ??
    deductions.pf ??
    deductions.epf ??
    statutory.pf ??
    statutory.epf ??
    bd.pf ??
    bd.epf ??
    0
  ) || 0;
  const esi = Number(
    p?.esiAmount ??
    deductions.esi ??
    deductions.esic ??
    statutory.esi ??
    statutory.esic ??
    bd.esi ??
    bd.esic ??
    0
  ) || 0;
  const tds = Number(
    p?.tdsAmount ??
    deductions.tds ??
    deductions.incomeTax ??
    statutory.tds ??
    bd.tds ??
    0
  ) || 0;
  const pt = Number(
    p?.ptAmount ??
    deductions.pt ??
    deductions.professionalTax ??
    statutory.pt ??
    bd.pt ??
    0
  ) || 0;
  const employerStatutory = Number(empContrib.totalEmployerCost ?? bd.employerStatutory ?? 0) || 0;

  return {
    gross,
    net,
    totalDeductions,
    basic,
    hra,
    allowances,
    overtime,
    pf,
    esi,
    tds,
    pt,
    employerStatutory,
  };
}

function PayslipReportPage() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const statutory = getStatutoryLabels(
    currency === "USD" ? "US" : currency === "IDR" ? "ID" : currency === "GBP" ? "GB" : currency === "AED" ? "AE" : "IN"
  );
  const tenantId = profile?.tenant_id || "default";
  const rawHatchId = useId();
  const hatchPatternId = useMemo(() => `lc-hatch-${rawHatchId.replace(/[^a-zA-Z0-9_-]/g, "")}`, [rawHatchId]);
  const reducedMotion = useReducedMotion();

  // Filter states (preserved)
  const [search, setSearch] = useState("");
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedPayslip, setSelectedPayslip] = useState<any | null>(null);
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  // Paydesk 14c: Labor Cost Report (12-month stacked analysis + department share)
  const { data: laborReport, isLoading: laborLoading } = useQuery<any>({
    queryKey: ["paydesk-labor-cost-report", tenantId, selectedYear],
    queryFn: async () => {
      try {
        const res = await paydeskApi.getLaborCostReport(12);
        return res?.data ?? res ?? {};
      } catch {
        return {};
      }
    },
    staleTime: 25_000,
  });

  // Fetch departments for filtering (preserved)
  const { data: departments = [] } = useQuery({
    queryKey: ["departments", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/employees/departments");
        return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // Fetch payslips from real backend endpoint (preserved)
  const { data: payslips = [], isLoading } = useQuery({
    queryKey: ["payslips-report", tenantId, selectedYear, selectedMonth],
    queryFn: async () => {
      const query = new URLSearchParams();
      if (selectedYear !== "all") query.set("year", selectedYear);
      if (selectedMonth !== "all") query.set("month", selectedMonth);
      const qStr = query.toString();

      const res: any = await api.get(`/payroll/payslips${qStr ? `?${qStr}` : ""}`);
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.data)) return res.data;
      if (res?.data && Array.isArray(res.data.data)) return res.data.data;
      return [];
    },
  });

  // Filtered dataset (preserved)
  const filteredData = useMemo(() => {
    return payslips.filter((p: any) => {
      const emp = p.employee || {};
      const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.toLowerCase();
      const code = (emp.employeeCode || "").toLowerCase();
      const pos = (emp.position || "").toLowerCase();
      const deptName = (emp.department?.name || "").toLowerCase();
      const q = search.toLowerCase();

      const matchesSearch =
        !search ||
        fullName.includes(q) ||
        code.includes(q) ||
        pos.includes(q) ||
        deptName.includes(q);

      const matchesStatus =
        selectedStatus === "all" ||
        (selectedStatus === "paid" && (p.paymentStatus === "paid" || p.status === "paid")) ||
        (selectedStatus === "pending" && p.paymentStatus !== "paid" && p.status !== "paid");

      return matchesSearch && matchesStatus;
    });
  }, [payslips, search, selectedStatus]);

  // Aggregate KPI metrics from payslips (preserved + enriched for Labor Cost)
  const payslipAgg = useMemo(() => {
    let totalGross = 0;
    let totalNet = 0;
    let totalDeductions = 0;
    let totalAllowances = 0;
    let totalOvertime = 0;
    let totalEmployerStatutory = 0;

    const perMonth: Record<number, { base: number; allowances: number; overtime: number; employerStatutory: number; gross: number }> = {};
    for (let m = 1; m <= 12; m++) {
      perMonth[m] = { base: 0, allowances: 0, overtime: 0, employerStatutory: 0, gross: 0 };
    }

    payslips.forEach((p: any) => {
      const parsed = extractPayslipBreakdown(p);
      const { gross, net, totalDeductions: ded, overtime: ot, basic, allowances: allow, employerStatutory: empStat } = parsed;

      totalGross += gross;
      totalNet += net;
      totalDeductions += ded;
      totalAllowances += allow;
      totalOvertime += ot;
      totalEmployerStatutory += empStat;

      const m = Math.max(
        1,
        Math.min(12, Number(p.periodMonth || (p.createdAt ? new Date(p.createdAt).getMonth() + 1 : 1)))
      );
      perMonth[m].base += Math.max(0, Math.min(gross, basic));
      perMonth[m].allowances += allow;
      perMonth[m].overtime += ot;
      perMonth[m].employerStatutory += empStat;
      perMonth[m].gross += gross;
    });

    return {
      totalGross,
      totalNet,
      totalDeductions,
      totalAllowances,
      totalOvertime,
      totalEmployerStatutory,
      perMonth,
    };
  }, [payslips]);

  // 12-Month Stacked Labor Cost series (P4-HR08-004: real data only — zero synthetic 62%/4%/34% splits)
  const stackedMonthly = useMemo(() => {
    const reportYearMatches =
      selectedYear === "all" ||
      !laborReport?.year ||
      String(laborReport.year) === String(selectedYear);
    const apiMonths: any[] =
      reportYearMatches && Array.isArray(laborReport?.monthlyTrend) ? laborReport.monthlyTrend : [];
    const byM = new Map<number, any>();
    for (const item of apiMonths) {
      byM.set(Number(item.month), item);
    }

    const rows = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const apiRow = byM.get(m);
      const slipRow = payslipAgg.perMonth[m];

      const gross = Number(
        slipRow && slipRow.gross > 0 ? slipRow.gross : apiRow?.gross ?? 0
      );
      const employerStatutory = Number(
        slipRow && slipRow.employerStatutory > 0
          ? slipRow.employerStatutory
          : apiRow?.employerStatutory ?? 0
      );

      let base = 0;
      let allowances = 0;
      let overtime = 0;

      if (slipRow && (slipRow.base > 0 || slipRow.allowances > 0 || slipRow.overtime > 0)) {
        base = Math.round(slipRow.base);
        overtime = Math.round(slipRow.overtime);
        allowances = Math.max(0, Math.round(slipRow.allowances));
      } else if (gross > 0) {
        // Component split not available for this period — represent full gross honestly under Base rather than fabricating percentages
        base = Math.round(gross);
        overtime = 0;
        allowances = 0;
      }

      const totalCost = Math.round(gross + employerStatutory);

      return {
        month: m,
        label: SHORT_MONTHS[idx],
        fullLabel: MONTHS[idx],
        base,
        allowances,
        overtime,
        employerStatutory: Math.round(employerStatutory),
        gross: Math.round(gross),
        totalCost,
      };
    });

    const maxTotal = Math.max(1, ...rows.map((r) => r.totalCost));
    const nonZero = rows.filter((r) => r.totalCost > 0);
    const avgMonthlyCost =
      nonZero.length > 0 ? Math.round(nonZero.reduce((s, r) => s + r.totalCost, 0) / nonZero.length) : 0;
    const avgLinePct = maxTotal > 0 ? Math.min(96, (avgMonthlyCost / maxTotal) * 100) : 0;

    return { rows, maxTotal, avgMonthlyCost, avgLinePct };
  }, [laborReport, payslipAgg, selectedYear]);

  // Paydesk 14c Top 4 KPIs (P4-HR08-004: only use real configured budget cap, never synthesize one)
  const laborKpis = useMemo(() => {
    const reportYearMatches =
      selectedYear === "all" ||
      !laborReport?.year ||
      String(laborReport.year) === String(selectedYear);
    const summary = reportYearMatches ? (laborReport?.summary || {}) : {};
    const totalGross = Number(summary.totalGross || payslipAgg.totalGross || 0);
    const totalEmployerStatutory = Number(
      summary.totalEmployerStatutory || payslipAgg.totalEmployerStatutory || 0
    );
    const totalLaborCost = Number(
      summary.totalLaborCost || totalGross + totalEmployerStatutory
    );
    const uniqueSlipEmployees = new Set(payslips.map((p: any) => p.employeeId).filter(Boolean)).size;
    const activeEmployees = Number(summary.activeEmployees || uniqueSlipEmployees || 0);
    const avgCostPerEmployee = Number(
      summary.avgCostPerEmployee ||
        (activeEmployees > 0 ? totalLaborCost / activeEmployees : 0)
    );
    const totalOvertime = stackedMonthly.rows.reduce((s, r) => s + r.overtime, 0);
    const overtimeSharePct = totalGross > 0 ? (totalOvertime / totalGross) * 100 : 0;
    const empStatPctOfGross = totalGross > 0 ? (totalEmployerStatutory / totalGross) * 100 : 0;
    // Only use an explicit backend-configured annualBudgetCap; never invent one
    const configuredBudgetCap = Number(summary.annualBudgetCap || 0);
    const annualBudgetCap = configuredBudgetCap > 0 ? configuredBudgetCap : 0;
    const budgetPct = annualBudgetCap > 0 ? Math.min(100, (totalLaborCost / annualBudgetCap) * 100) : 0;

    return {
      totalGross,
      totalEmployerStatutory,
      totalLaborCost,
      activeEmployees,
      avgCostPerEmployee,
      overtimeSharePct,
      empStatPctOfGross,
      annualBudgetCap,
      budgetPct,
      departmentsCount: departments.length,
    };
  }, [laborReport, payslipAgg, payslips, stackedMonthly, departments.length, selectedYear]);

  // Department share breakdown
  const departmentShares = useMemo(() => {
    const raw: Array<{ name: string; gross: number; employerStatutory: number; totalCost: number; payslips?: number }> =
      Array.isArray(laborReport?.byDepartment) ? laborReport.byDepartment : [];
    const sum = raw.reduce((s, d) => s + Number(d.totalCost || 0), 0);
    return raw.map((d, idx) => ({
      ...d,
      sharePct: sum > 0 ? (Number(d.totalCost || 0) / sum) * 100 : 0,
      tone: (["primary", "success", "amber", "danger", "neutral"] as const)[idx % 5],
    }));
  }, [laborReport]);

  // Export to CSV (preserved Payslip Audit CSV)
  const handleExportCSV = () => {
    if (filteredData.length === 0) {
      toast.error("No payslip records available to export.");
      return;
    }

    const headers = [
      "Payslip ID",
      "Employee Code",
      "Employee Name",
      "Department",
      "Position",
      "Period Month",
      "Period Year",
      "Basic Pay",
      "Gross Pay",
      "Total Deductions",
      "Net Pay",
      "Status",
    ];

    const rows = filteredData.map((p: any) => {
      const emp = p.employee || {};
      const parsed = extractPayslipBreakdown(p);
      return [
        p.id,
        emp.employeeCode || "N/A",
        `${emp.firstName || ""} ${emp.lastName || ""}`.trim(),
        emp.department?.name || "General",
        emp.position || "Staff",
        MONTHS[Number(p.periodMonth || 1) - 1] || p.periodMonth,
        p.periodYear || new Date().getFullYear(),
        parsed.basic,
        parsed.gross,
        parsed.totalDeductions,
        parsed.net,
        p.paymentStatus || p.status || "Pending",
      ];
    });

    triggerCsvDownload(
      `payslip-report-${selectedYear}-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    toast.success("Payslip report exported successfully!");
  };

  // Ready-to-Download Pack Handlers
  const handleDownloadMonthlyLaborCost = () => {
    const headers = ["Month", "Year", "Base Salary", "Allowances", "Overtime", "Employer Statutory", "Total Labor Cost"];
    const rows = stackedMonthly.rows.map((r) => [
      r.fullLabel,
      laborReport?.year || selectedYear,
      r.base,
      r.allowances,
      r.overtime,
      r.employerStatutory,
      r.totalCost,
    ]);
    triggerCsvDownload(`labor-cost-by-month-${selectedYear}.csv`, headers, rows);
    toast.success("Downloaded Labor Cost by Month report (CSV).");
  };

  const handleDownloadStatutoryReport = () => {
    const headers = [
      "Department",
      "Gross Pay",
      `Employer ${statutory.pension} / ${statutory.healthInsurance}`,
      "Total Cost to Company",
      "Share %",
    ];
    const rows =
      departmentShares.length > 0
        ? departmentShares.map((d) => [
            d.name,
            d.gross,
            d.employerStatutory,
            d.totalCost,
            `${d.sharePct.toFixed(1)}%`,
          ])
        : [["All Departments", laborKpis.totalGross, laborKpis.totalEmployerStatutory, laborKpis.totalLaborCost, "100.0%"]];
    triggerCsvDownload(`statutory-contribution-report-${selectedYear}.csv`, headers, rows);
    toast.success("Downloaded Statutory Contribution report (CSV).");
  };

  const handleDownloadCostCenterJournal = () => {
    const headers = ["Account Code", "Account Name", "Cost Center", "Debit", "Credit"];
    const rows: Array<Array<string | number>> = [];
    departmentShares.forEach((d) => {
      if (d.gross > 0) rows.push(["5010", "Salaries & Wages Expense", d.name, d.gross, 0]);
      if (d.employerStatutory > 0) rows.push(["5030", "Employer Statutory Expense", d.name, d.employerStatutory, 0]);
    });
    if (laborKpis.totalLaborCost > 0) {
      rows.push(["2010", "Net Salaries & Payroll Clearing Payable", "Consolidated", 0, laborKpis.totalGross]);
      if (laborKpis.totalEmployerStatutory > 0) {
        rows.push(["2031", "Statutory Contributions Payable", "Consolidated", 0, laborKpis.totalEmployerStatutory]);
      }
    }
    if (rows.length === 0) {
      toast.error("No labor cost figures available to build GL journal export.");
      return;
    }
    triggerCsvDownload(`cost-center-gl-journal-${selectedYear}.csv`, headers, rows);
    toast.success("Downloaded Cost Center GL Journal (CSV).");
  };

  const hoveredMonth = hoveredMonthIdx !== null ? stackedMonthly.rows[hoveredMonthIdx] : null;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Payroll & Labor Cost Reports"
        description="12-month stacked labor cost analytics, department share breakdowns, ready-to-download packs, and payslip audit register."
        breadcrumbs={[
          { label: "HRM & Payroll", href: "/hr/payroll/runs" },
          { label: "Reports", href: "/hr/reports/payroll" },
          { label: "Labor Cost & Payslips" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 text-xs font-semibold">
              <Link to="/hr/payroll/cost-allocation">
                <i className="ph ph-chart-pie-slice text-sm text-primary" />
                Cost Allocation
              </Link>
            </Button>
            <Button
              onClick={handleExportCSV}
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 text-xs font-semibold shadow-2xs"
            >
              <ExcelIcon className="size-3.5" />
              Export Payslips CSV
            </Button>
            <Button asChild size="sm" className="h-9 gap-1.5 text-xs font-semibold shadow-2xs">
              <Link to="/hr/payroll/runs">
                <CreditCard className="size-3.5" />
                Run Payroll
              </Link>
            </Button>
          </div>
        }
      />

      {/* Paydesk 14c: Top 4 Labor Cost KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Total Labor Cost"
          value={formatCompactCurrency(laborKpis.totalLaborCost, currency)}
          delta={laborKpis.annualBudgetCap > 0 ? `${laborKpis.budgetPct.toFixed(0)}% of cap` : undefined}
          deltaTone={laborKpis.budgetPct > 95 ? "warning" : "success"}
          benchmark={
            laborKpis.annualBudgetCap > 0
              ? `Annual budget ${formatCompactCurrency(laborKpis.annualBudgetCap, currency)}`
              : `Gross ${formatCompactCurrency(laborKpis.totalGross, currency)} · Employer Stat ${formatCompactCurrency(laborKpis.totalEmployerStatutory, currency)}`
          }
          progress={
            laborKpis.annualBudgetCap > 0
              ? {
                  percent: laborKpis.budgetPct,
                  tone: laborKpis.budgetPct > 95 ? "amber" : "primary",
                  height: "xs",
                }
              : undefined
          }
          icon="ph ph-currency-circle-dollar"
          isLoading={laborLoading}
        />
        <PaydeskKpiTile
          label="Avg Cost / Employee"
          value={formatCurrency(laborKpis.avgCostPerEmployee, currency)}
          benchmark={`${laborKpis.activeEmployees} active employee${laborKpis.activeEmployees === 1 ? "" : "s"}`}
          icon="ph ph-user-circle"
          isLoading={laborLoading}
        />
        <PaydeskKpiTile
          label="Employer Statutory"
          value={formatCompactCurrency(laborKpis.totalEmployerStatutory, currency)}
          delta={`${laborKpis.empStatPctOfGross.toFixed(1)}% of gross`}
          deltaTone="info"
          benchmark={`${statutory.pension} & ${statutory.healthInsurance} employer share`}
          icon="ph ph-shield-check"
          isLoading={laborLoading}
        />
        <PaydeskKpiTile
          label="Overtime Share %"
          value={`${laborKpis.overtimeSharePct.toFixed(1)}%`}
          delta={laborKpis.overtimeSharePct <= 5 ? "Within 5% cap" : "+Above 5% cap"}
          deltaTone={laborKpis.overtimeSharePct <= 5 ? "success" : "danger"}
          invertDeltaTone
          benchmark="Policy cap: 5.0% of gross pay"
          progress={{
            percent: Math.min(100, (laborKpis.overtimeSharePct / 5) * 100),
            tone: laborKpis.overtimeSharePct > 5 ? "danger" : "success",
            height: "xs",
          }}
          icon="ph ph-clock-countdown"
          isLoading={laborLoading}
        />
      </div>

      {/* 12-Month Stacked Labor Cost Chart (Base | Allowances | Overtime | Employer Statutory + Average Line) */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <PaydeskCardHeader
          title={`12-Month Stacked Labor Cost (${laborReport?.year || selectedYear})`}
          subtitle="Monthly outlay split across Base, Allowances, Overtime, and Employer Statutory with average reference line."
          icon="ph ph-chart-bar"
          badge={{
            label: `Avg ${formatCompactCurrency(stackedMonthly.avgMonthlyCost, currency)}/mo`,
            variant: "soft",
          }}
          action={
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              {[
                { label: "Base", cls: "bg-primary" },
                { label: "Allowances", cls: "bg-sky-500" },
                { label: "Overtime", cls: "bg-amber-500" },
                { label: "Employer Statutory", cls: "bg-emerald-600" },
              ].map((l) => (
                <span key={l.label} className="inline-flex items-center gap-1.5 text-muted-foreground font-medium">
                  <span className={`inline-block size-2.5 rounded-sm ${l.cls}`} />
                  {l.label}
                </span>
              ))}
            </div>
          }
        />
        <CardContent className="p-5">
          <LiveDataTransition
            isLoading={laborLoading}
            contentKey={selectedYear}
            skeleton={<ChartCardSkeleton height={224} className="border-0 rounded-none shadow-none" />}
          >
          {/* Interactive Hover Readout Strip */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3.5 py-2 text-xs">
            {hoveredMonth ? (
              <>
                <span className="font-bold text-foreground">
                  {hoveredMonth.fullLabel} {laborReport?.year || selectedYear}
                </span>
                <div className="flex flex-wrap items-center gap-4 tabular-nums">
                  <span className="text-muted-foreground">
                    Base: <strong className="text-foreground">{formatCompactCurrency(hoveredMonth.base, currency)}</strong>
                  </span>
                  <span className="text-muted-foreground">
                    Allowances: <strong className="text-foreground">{formatCompactCurrency(hoveredMonth.allowances, currency)}</strong>
                  </span>
                  <span className="text-muted-foreground">
                    Overtime: <strong className="text-amber-600 dark:text-amber-400">{formatCompactCurrency(hoveredMonth.overtime, currency)}</strong>
                  </span>
                  <span className="text-muted-foreground">
                    Employer Stat: <strong className="text-emerald-600 dark:text-emerald-400">{formatCompactCurrency(hoveredMonth.employerStatutory, currency)}</strong>
                  </span>
                  <span className="font-bold text-primary">
                    Total: {formatCurrency(hoveredMonth.totalCost, currency)}
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="text-muted-foreground">
                  Hover or focus any month bar to inspect Base, Allowances, Overtime &amp; Employer Statutory.
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  Monthly Average: {formatCurrency(stackedMonthly.avgMonthlyCost, currency)}
                </span>
              </>
            )}
          </div>

          {/* Responsive Hatched Stacked Bar Chart with Average Line */}
          <div className="relative pt-4 pb-1">
            {/* Shared SVG hatch pattern */}
            <svg width="0" height="0" aria-hidden="true" className="absolute">
              <defs>
                <PaydeskHatchPattern id={hatchPatternId} stroke="#ffffff" strokeOpacity={0.22} spacing={6} strokeWidth={1.2} />
              </defs>
            </svg>

            <div className="relative h-56 border-b border-border/70">
              {/* Dashed Horizontal Average Reference Line */}
              {stackedMonthly.avgMonthlyCost > 0 && (
                <div
                  style={{ bottom: `${stackedMonthly.avgLinePct}%` }}
                  className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-primary/70 flex justify-end"
                >
                  <span className="-mt-3 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow-2xs tabular-nums">
                    Avg {formatCompactCurrency(stackedMonthly.avgMonthlyCost, currency)}
                  </span>
                </div>
              )}

              {/* 12 Month Stacked Bars */}
              <div className="grid grid-cols-12 gap-2 sm:gap-3 h-full items-end px-1">
                {stackedMonthly.rows.map((m, idx) => {
                  const totalPct = stackedMonthly.maxTotal > 0 ? (m.totalCost / stackedMonthly.maxTotal) * 100 : 0;
                  const baseH = m.totalCost > 0 ? (m.base / m.totalCost) * 100 : 0;
                  const allowH = m.totalCost > 0 ? (m.allowances / m.totalCost) * 100 : 0;
                  const otH = m.totalCost > 0 ? (m.overtime / m.totalCost) * 100 : 0;
                  const statH = m.totalCost > 0 ? (m.employerStatutory / m.totalCost) * 100 : 0;
                  const isHovered = hoveredMonthIdx === idx;
                  const isDimmed = hoveredMonthIdx !== null && hoveredMonthIdx !== idx;

                  return (
                    <button
                      key={m.month}
                      type="button"
                      onMouseEnter={() => setHoveredMonthIdx(idx)}
                      onMouseLeave={() => setHoveredMonthIdx(null)}
                      onFocus={() => setHoveredMonthIdx(idx)}
                      onBlur={() => setHoveredMonthIdx(null)}
                      aria-label={`${m.fullLabel}: ${formatCurrency(m.totalCost, currency)}`}
                      className={`group flex flex-col items-center justify-end h-full w-full cursor-pointer focus-visible:outline-none transition-opacity ${
                        isDimmed ? "opacity-50" : "opacity-100"
                      }`}
                    >
                      <motion.div
                        initial={reducedMotion ? false : { height: "0%", opacity: 0.35 }}
                        animate={{
                          height: `${m.totalCost > 0 ? Math.max(8, totalPct) : 3}%`,
                          opacity: 1,
                        }}
                        transition={{
                          height: {
                            duration: reducedMotion ? 0 : 0.56,
                            delay: reducedMotion ? 0 : idx * 0.035,
                            ease: [0.22, 1, 0.36, 1],
                          },
                          opacity: { duration: reducedMotion ? 0 : 0.25, delay: reducedMotion ? 0 : idx * 0.03 },
                        }}
                        className={`relative w-full max-w-[36px] rounded-t-md overflow-hidden flex flex-col-reverse transition-transform duration-150 ${
                          isHovered ? "scale-x-105 ring-2 ring-primary/40" : ""
                        } ${m.totalCost === 0 ? "bg-muted/60" : ""}`}
                      >
                        {m.totalCost > 0 && (
                          <>
                            <div style={{ height: `${baseH}%` }} className="w-full bg-primary" />
                            <div style={{ height: `${allowH}%` }} className="w-full bg-sky-500" />
                            <div style={{ height: `${otH}%` }} className="w-full bg-amber-500" />
                            <div style={{ height: `${statH}%` }} className="w-full bg-emerald-600" />
                            {/* Paydesk Diagonal Hatch Overlay */}
                            <svg
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 h-full w-full"
                              preserveAspectRatio="none"
                            >
                              <rect width="100%" height="100%" fill={`url(#${hatchPatternId})`} />
                            </svg>
                          </>
                        )}
                      </motion.div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Month Labels Row */}
            <div className="grid grid-cols-12 gap-2 sm:gap-3 pt-2 px-1">
              {stackedMonthly.rows.map((m, idx) => (
                <div
                  key={m.month}
                  className={`text-center text-[11px] font-medium ${
                    hoveredMonthIdx === idx ? "text-primary font-bold" : "text-muted-foreground"
                  }`}
                >
                  {m.label}
                </div>
              ))}
            </div>
          </div>
          </LiveDataTransition>
        </CardContent>
      </Card>

      {/* 2-Column Bottom Strip: Share by Department + Ready to Download Pack */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Share by Department */}
        <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
          <PaydeskCardHeader
            title="Share by Department"
            subtitle="Percentage of annual labor cost allocated across business units."
            icon="ph ph-buildings"
            badge={{ label: `${departmentShares.length} departments`, variant: "soft" }}
            action={
              <Link
                to="/hr/payroll/cost-allocation"
                className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/15 transition-colors"
              >
                <span>Open Cost Allocation</span>
                <i className="ph ph-arrow-right text-xs" />
              </Link>
            }
          />
          <CardContent className="p-5">
            <LiveDataTransition
              isLoading={laborLoading}
              skeleton={<TableSkeleton rows={4} cols={2} className="border-0 rounded-none shadow-none" />}
            >
            {departmentShares.length === 0 ? (
              <EmptyState
                compact
                illustration="charts"
                title="No department cost breakdown yet"
                description="Generate payslips in a payroll run to populate department-level labor cost shares."
              />
            ) : (
              <div className="space-y-4">
                {departmentShares.slice(0, 6).map((dept) => (
                  <HatchedBar
                    key={dept.name}
                    percent={dept.sharePct}
                    tone={dept.tone}
                    height="md"
                    label={`${dept.name} (${dept.sharePct.toFixed(1)}%)`}
                    valueText={formatCompactCurrency(dept.totalCost, currency)}
                    sublabel={`Gross ${formatCompactCurrency(dept.gross, currency)} · Employer Statutory ${formatCompactCurrency(dept.employerStatutory, currency)}`}
                  />
                ))}
              </div>
            )}
            </LiveDataTransition>
          </CardContent>
        </Card>

        {/* Ready to Download Pack */}
        <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden flex flex-col">
          <PaydeskCardHeader
            title="Ready to Download"
            subtitle="Audit-ready finance, statutory, and accounting export packs."
            icon="ph ph-file-arrow-down"
            badge={{ label: "3 packs", variant: "success" }}
          />
          <div className="divide-y divide-border/60 flex-1">
            <PaydeskDetailRow
              onClick={handleDownloadMonthlyLaborCost}
              leading={
                <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ExcelIcon className="size-4" />
                </span>
              }
              label="Labor Cost by Month"
              subtitle="12-month Base, Allowances, Overtime & Employer Statutory (CSV / Excel)"
              chip={<Badge variant="soft" className="text-[10px]">CSV / XLSX</Badge>}
            />
            <PaydeskDetailRow
              onClick={handleDownloadStatutoryReport}
              leading={
                <span className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <i className="ph ph-shield-check text-base" />
                </span>
              }
              label="Statutory Contribution Report"
              subtitle={`${statutory.pension}, ${statutory.healthInsurance} & ${statutory.incomeTax} summary by department`}
              chip={<Badge variant="success" className="text-[10px]">CSV</Badge>}
            />
            <PaydeskDetailRow
              onClick={handleDownloadCostCenterJournal}
              leading={
                <span className="inline-flex size-8 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
                  <i className="ph ph-book-open-text text-base" />
                </span>
              }
              label="Cost Center GL Journal"
              subtitle="Double-entry debit & credit journal lines by cost center"
              chip={<Badge variant="purple" className="text-[10px]">GL CSV</Badge>}
            />
          </div>
          <div className="px-4 py-3 border-t border-border/60 bg-muted/20 flex items-center justify-between text-xs text-muted-foreground">
            <span>Need direct ERP ledger sync?</span>
            <Link
              to="/hr/payroll/accounting-sync"
              className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              Accounting Sync
              <i className="ph ph-arrow-right text-[11px]" />
            </Link>
          </div>
        </Card>
      </div>

      {/* Filter Toolbar (Preserved) */}
      <FilterToolbar
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Search employee, ID, role...",
        }}
        filters={
          <>
            <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger className="w-[110px] h-8.5 text-xs">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Years</SelectItem>
                <SelectItem value="2027">2027</SelectItem>
                <SelectItem value="2026">2026</SelectItem>
                <SelectItem value="2025">2025</SelectItem>
              </SelectContent>
            </Select>

            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="w-[130px] h-8.5 text-xs">
                <SelectValue placeholder="Month" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Months</SelectItem>
                {MONTHS.map((m, idx) => (
                  <SelectItem key={idx} value={String(idx + 1)}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="w-[120px] h-8.5 text-xs">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
      />

      {/* Payslip Audit Table Card (Preserved) */}
      <Card className="border border-border/80 shadow-2xs overflow-hidden">
        <PaydeskCardHeader
          title="Employee Payslip Audit Register"
          subtitle="Itemized employee disbursement history with one-click Salary Payslip Passport preview."
          icon="ph ph-file-text"
          badge={{ label: `${filteredData.length} payslips`, variant: "soft" }}
        />
        <CardContent className="p-0">
          <LiveDataTransition
            isLoading={isLoading}
            contentKey={`${selectedYear}-${selectedMonth}-${selectedStatus}`}
            skeleton={<TableSkeleton rows={6} cols={7} className="border-0 rounded-none shadow-none" />}
          >
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-48 text-xs font-semibold pl-5">Employee</TableHead>
                  <TableHead className="text-xs font-semibold">Department &amp; Role</TableHead>
                  <TableHead className="text-xs font-semibold">Payroll Period</TableHead>
                  <TableHead className="text-xs font-semibold text-right">Gross Pay</TableHead>
                  <TableHead className="text-xs font-semibold text-right">Deductions</TableHead>
                  <TableHead className="text-xs font-semibold text-right">Net Salary</TableHead>
                  <TableHead className="text-xs font-semibold text-center">Status</TableHead>
                  <TableHead className="text-xs font-semibold text-center pr-5">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="p-0">
                      <EmptyState
                        illustration="receipts"
                        title="No payslips found"
                        description="Try adjusting your year, month, or search filter criteria."
                        compact
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredData.map((p: any) => {
                    const emp = p.employee || {};
                    const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || "Employee";
                    const monthName = MONTHS[Number(p.periodMonth || 1) - 1] || `Month ${p.periodMonth}`;
                    const isPaid = p.paymentStatus === "paid" || p.status === "paid";

                    return (
                      <TableRow key={p.id} className="hover:bg-muted/30 transition-colors">
                        <TableCell className="py-3 pl-5">
                          <div className="flex items-center gap-3">
                            <Avatar className="size-8 border border-border/80">
                              <AvatarImage src={`https://api.dicebear.com/7.x/initials/svg?seed=${fullName}`} />
                              <AvatarFallback className="text-[11px] font-semibold">
                                {fullName.slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-xs font-bold text-foreground leading-tight">{fullName}</p>
                              <span className="text-[11px] font-mono text-muted-foreground">
                                {emp.employeeCode || "EMP-000"}
                              </span>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="py-3">
                          <p className="text-xs font-semibold text-foreground">{emp.department?.name || "General"}</p>
                          <p className="text-[11px] text-muted-foreground">{emp.position || "Staff"}</p>
                        </TableCell>

                        <TableCell className="py-3 text-xs font-medium text-foreground">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="size-3.5 text-muted-foreground" />
                            <span>
                              {monthName} {p.periodYear || new Date().getFullYear()}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="py-3 text-right text-xs font-medium tabular-nums text-foreground">
                          {formatCurrency(p.grossPay ?? p.grossSalary ?? 0, currency)}
                        </TableCell>

                        <TableCell className="py-3 text-right text-xs font-medium tabular-nums text-rose-500">
                          -{formatCurrency(p.totalDeductions ?? p.deductions ?? 0, currency)}
                        </TableCell>

                        <TableCell className="py-3 text-right text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(p.netPay ?? p.netSalary ?? 0, currency)}
                        </TableCell>

                        <TableCell className="py-3 text-center">
                          <Badge
                            variant="outline"
                            className={
                              isPaid
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 text-[11px] font-bold"
                                : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 text-[11px] font-bold"
                            }
                          >
                            {isPaid ? (
                              <span className="flex items-center gap-1">
                                <CheckCircle2 className="size-3" /> Paid
                              </span>
                            ) : (
                              <span className="flex items-center gap-1">
                                <Clock className="size-3" /> Pending
                              </span>
                            )}
                          </Badge>
                        </TableCell>

                        <TableCell className="py-3 text-center pr-5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedPayslip(p)}
                            className="h-8 gap-1.5 text-xs text-primary hover:text-primary hover:bg-primary/10"
                          >
                            <Eye className="size-3.5" />
                            View
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
          </LiveDataTransition>
        </CardContent>
      </Card>

      {/* Payslip Breakdown Passport Dialog (Preserved) */}
      <Dialog open={!!selectedPayslip} onOpenChange={(open) => !open && setSelectedPayslip(null)}>
        <DialogContent className="max-w-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center justify-between border-b pb-3">
              <span className="flex items-center gap-2">
                <FileText className="size-5 text-primary" />
                Salary Payslip Passport
              </span>
              <Badge
                variant="outline"
                className={
                  selectedPayslip?.paymentStatus === "paid" || selectedPayslip?.status === "paid"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                    : "bg-amber-50 text-amber-700 border-amber-300"
                }
              >
                {selectedPayslip?.paymentStatus === "paid" || selectedPayslip?.status === "paid"
                  ? "Disbursed"
                  : "Pending"}
              </Badge>
            </DialogTitle>
          </DialogHeader>

          {selectedPayslip && (() => {
            const parsedSlip = extractPayslipBreakdown(selectedPayslip);
            return (
            <div className="space-y-5 text-xs">
              <div className="bg-muted/40 p-3.5 rounded-lg border border-border/60 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-foreground">
                    {selectedPayslip.employee?.firstName} {selectedPayslip.employee?.lastName}
                  </h4>
                  <p className="text-muted-foreground">
                    {selectedPayslip.employee?.position || "Staff"} •{" "}
                    {selectedPayslip.employee?.department?.name || "General"}
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground mt-0.5">
                    Emp ID: {selectedPayslip.employee?.employeeCode || "N/A"} • {statutory.taxIdLabel}:{" "}
                    {selectedPayslip.employee?.pan || "N/A"}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-muted-foreground block">Period</span>
                  <span className="text-xs font-bold text-foreground">
                    {MONTHS[Number(selectedPayslip.periodMonth || 1) - 1]} {selectedPayslip.periodYear}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-border/60 rounded-lg p-3 space-y-2 bg-background">
                  <h5 className="font-bold text-xs uppercase tracking-wider text-emerald-600 border-b pb-1.5">
                    Earnings
                  </h5>
                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Basic Pay:</span>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(parsedSlip.basic, currency)}
                      </span>
                    </div>
                    {parsedSlip.hra > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">HRA:</span>
                        <span className="font-medium tabular-nums">
                          {formatCurrency(parsedSlip.hra, currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        {parsedSlip.hra > 0 ? "Other Allowances:" : "HRA / Allowances:"}
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(
                          parsedSlip.hra > 0
                            ? Math.max(0, parsedSlip.allowances - parsedSlip.hra)
                            : parsedSlip.allowances,
                          currency
                        )}
                      </span>
                    </div>
                    {parsedSlip.overtime > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Overtime:</span>
                        <span className="font-medium tabular-nums">
                          {formatCurrency(parsedSlip.overtime, currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold border-t pt-1.5 text-foreground">
                      <span>Total Gross Pay:</span>
                      <span className="tabular-nums">
                        {formatCurrency(parsedSlip.gross, currency)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="border border-border/60 rounded-lg p-3 space-y-2 bg-background">
                  <h5 className="font-bold text-xs uppercase tracking-wider text-rose-500 border-b pb-1.5">
                    Deductions
                  </h5>
                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{statutory.pension}:</span>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(parsedSlip.pf, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{statutory.healthInsurance}:</span>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(parsedSlip.esi, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{statutory.incomeTax}:</span>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(parsedSlip.tds, currency)}
                      </span>
                    </div>
                    {parsedSlip.pt > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Professional Tax:</span>
                        <span className="font-medium tabular-nums">
                          {formatCurrency(parsedSlip.pt, currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold border-t pt-1.5 text-rose-500">
                      <span>Total Deductions:</span>
                      <span className="tabular-nums">
                        -{formatCurrency(parsedSlip.totalDeductions, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-muted-foreground block">
                    Net Remuneration Disbursed
                  </span>
                  <span className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(parsedSlip.net, currency)}
                  </span>
                </div>
                <div className="text-right text-[11px] text-muted-foreground">
                  <p>Bank: {selectedPayslip.employee?.bankName || "Primary Account"}</p>
                  <p className="font-mono">
                    A/C: •••• {selectedPayslip.employee?.bankAccount?.slice(-4) || "0000"}
                  </p>
                </div>
              </div>
            </div>
            );
          })()}

          <DialogFooter className="mt-4 border-t pt-3 flex items-center justify-between sm:justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                window.print();
              }}
              className="gap-1.5"
            >
              <Printer className="size-3.5" />
              Print
            </Button>
            <Button size="sm" onClick={() => setSelectedPayslip(null)}>
              Close Passport
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PayslipReportPage;
