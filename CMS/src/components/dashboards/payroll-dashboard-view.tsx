'use client';

import { useState, useMemo } from "react";
import Link from "next/link";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { toast } from "sonner";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  ChartCardSkeleton,
  LiveDataTransition,
  Skeleton,
  TableSkeleton,
} from "@/components/ui/skeleton";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PayRunStageBar,
  OvertimeHeatmap,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
  getStatutoryLabels,
  type OvertimeHeatmapRow,
  type HatchedBarTone,
} from "@/components/payroll-ui";

const MONTH_NAMES = [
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

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function inferCountryCodeFromCurrency(currencyCode: string): string {
  const code = String(currencyCode || "INR").toUpperCase();
  if (code === "USD") return "US";
  if (code === "IDR") return "ID";
  if (code === "GBP") return "GB";
  if (code === "AED") return "AE";
  return "IN";
}

function formatIsoShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function daysUntilDate(iso?: string | null): number | null {
  if (!iso) return null;
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const targetUtc = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
  return Math.ceil((targetUtc - todayUtc) / 86_400_000);
}

function formatSignedDelta(deltaPct: number | null | undefined): string | undefined {
  if (deltaPct === null || deltaPct === undefined || !Number.isFinite(Number(deltaPct))) {
    return undefined;
  }
  const n = Number(deltaPct);
  const rounded = Number(n.toFixed(1));
  if (rounded > 0) return `+${rounded}%`;
  if (rounded < 0) return `\u2212${Math.abs(rounded)}%`;
  return "0%";
}

export function PayrollDashboardView() {
  const { currency: workspaceCurrency, tenant: workspaceTenant } = useWorkspaceSettings();
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiMessages, setAiMessages] = useState<Array<{ sender: "ai" | "user"; text: string }>>([
    {
      sender: "ai",
      text: "Hello! I'm your AI Payroll Assistant. Ask me about pay run readiness, statutory filings, overtime limits, or MoM payroll variances.",
    },
  ]);

  const now = new Date();
  const currentMonth = now.getUTCMonth() + 1;
  const currentYear = now.getUTCFullYear();

  const homeQuery = useQuery<any>({
    queryKey: ["paydesk-home", currentMonth, currentYear],
    queryFn: async () => {
      try {
        return await paydeskApi.getHome(currentMonth, currentYear);
      } catch {
        return {};
      }
    },
    refetchOnWindowFocus: false,
  });

  const legacyPayrollQuery = useQuery<any>({
    queryKey: ["dashboard-payroll-realtime", "6m"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/dashboard/payroll?period=6m");
        return res?.data || res || {};
      } catch {
        return {};
      }
    },
    refetchOnWindowFocus: false,
  });

  const heatmapQuery = useQuery<any>({
    queryKey: ["paydesk-home-ot-heatmap", currentMonth, currentYear],
    queryFn: async () => {
      try {
        return await paydeskApi.getAttendanceHeatmap(currentMonth, currentYear);
      } catch {
        return {};
      }
    },
    refetchOnWindowFocus: false,
    retry: false,
  });

  const aiMutation = useMutation({
    mutationFn: async (prompt: string) => {
      const res: any = await api.post("/ai/ask", { prompt });
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      const replyText =
        data?.reply ||
        data?.answer ||
        data?.message ||
        "I have reviewed your payroll query.";
      setAiMessages((prev) => [...prev, { sender: "ai", text: replyText }]);
    },
    onError: () => {
      setAiMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: "Unable to connect to the AI assistant right now. Please try again shortly.",
        },
      ]);
    },
  });

  const home = homeQuery.data || {};
  const legacy = legacyPayrollQuery.data || {};
  const legacyOverview = legacy?.overview || {};
  const legacyCycle = legacy?.cycle || null;
  const isLoading = homeQuery.isLoading && legacyPayrollQuery.isLoading;
  const isFetching = homeQuery.isFetching || legacyPayrollQuery.isFetching;

  const currencyCode = String(
    home?.currency || workspaceCurrency?.defaultCurrency || "INR",
  ).toUpperCase();
  const countryCode = inferCountryCodeFromCurrency(currencyCode);
  const statutoryPack = useMemo(() => getStatutoryLabels(countryCode), [countryCode]);

  const period = home?.period || {
    month: currentMonth,
    year: currentYear,
    payDay: 28,
    cutoffDay: 22,
    payDate: new Date(Date.UTC(currentYear, currentMonth - 1, 28)).toISOString().slice(0, 10),
    daysUntilPayday: Math.max(0, 28 - now.getUTCDate()),
  };

  const activeRun = home?.activeRun || null;
  const periodMonth = Number(activeRun?.periodMonth || period.month || currentMonth);
  const periodYear = Number(activeRun?.periodYear || period.year || currentYear);
  const periodTitle = `${MONTH_NAMES[(periodMonth - 1 + 12) % 12]} ${periodYear}`;
  const shortPeriodLabel = `${SHORT_MONTHS[(periodMonth - 1 + 12) % 12]} ${periodYear}`;

  const cutoffDateStr = `${SHORT_MONTHS[(periodMonth - 1 + 12) % 12]} ${period.cutoffDay || 22}, ${periodYear}`;
  const payDateFormatted = formatIsoShortDate(period.payDate);
  const daysUntilPayday = Number(period.daysUntilPayday ?? 0);

  // Metrics with clean fallback from legacy /dashboard/payroll
  const totalGross = Number(
    activeRun?.totalGross || legacyOverview?.totalGrossPayroll || 0,
  );
  const totalNet = Number(
    activeRun?.totalNet || legacyOverview?.totalNetPayable || home?.treasury?.estimatedMonthlyPayroll || 0,
  );
  const totalDeductions = Number(
    activeRun?.totalDeductions || legacyOverview?.totalDeductions || 0,
  );

  const readiness = home?.readiness || {
    score: 0,
    bankMissingCount: Number(legacyOverview?.issueBreakdown?.missingBankDetailsCount || 0),
    panMissingCount: 0,
    flaggedVariablesCount: 0,
    checks: [],
  };

  const totalEmployees = Number(
    activeRun?.employeeCount || legacyOverview?.activeEmployeesCount || 0,
  );
  const missingBankOrIssues =
    Number(readiness.bankMissingCount || 0) +
    Number(readiness.flaggedVariablesCount || 0) +
    Number(legacyOverview?.issueBreakdown?.missingSalaryCount || 0);
  const checkedEmployees = Math.max(
    0,
    totalEmployees - Math.min(totalEmployees, Number(readiness.bankMissingCount || 0)),
  );
  const checkedPct =
    totalEmployees > 0 ? Math.round((checkedEmployees / totalEmployees) * 100) : Number(readiness.score || 0);

  const pendingPayChanges = home?.pendingPayChanges || {
    bonusesAndVariables: 0,
    bonusesTotalAmount: 0,
    salaryRevisions: 0,
    expenseClaims: 0,
    expenseClaimsAmount: 0,
    newJoiners: 0,
    recentJoiners: [],
  };

  const pendingApprovalsTotal =
    Number(pendingPayChanges.bonusesAndVariables || 0) +
    Number(pendingPayChanges.salaryRevisions || 0) +
    Number(pendingPayChanges.expenseClaims || 0) +
    Number(pendingPayChanges.newJoiners || 0);
  const pendingActionsCount =
    pendingApprovalsTotal + Number(readiness.bankMissingCount || 0) + Number(readiness.flaggedVariablesCount || 0);

  const treasury = home?.treasury || {
    connectedAccounts: 0,
    totalBalance: 0,
    estimatedMonthlyPayroll: totalNet,
  };
  const autopilot = home?.autopilot || { enabled: false, scheduleHour: 6, recentLogs: [] };

  // Build weekly overtime heatmap rows (Mo–Fr) from real employee heatmap data or aggregate fallback
  const { weeklyOtRows, otStats } = useMemo(() => {
    const hmRows: any[] = Array.isArray(heatmapQuery.data?.rows) ? heatmapQuery.data.rows : [];
    const weekdayKeys = ["Mo", "Tu", "We", "Th", "Fr"] as const;
    const rawHomeOt: Array<{ day: string; hours: number; requests: number }> = Array.isArray(
      home?.overtimeHeatmap,
    )
      ? home.overtimeHeatmap
      : [];

    let totalApprovedHrs = 0;
    let totalOverLimitCells = 0;
    let peopleWithOt = 0;
    let totalRequests = rawHomeOt.reduce((s, d) => s + Number(d.requests || 0), 0);

    const employeeRows: OvertimeHeatmapRow[] = [];

    if (hmRows.length > 0) {
      const sorted = [...hmRows].sort(
        (a, b) => Number(b.overtimeHours || 0) - Number(a.overtimeHours || 0),
      );
      const topEmployees = sorted.slice(0, 6);

      for (const emp of hmRows) {
        if (Number(emp.overtimeHours || 0) > 0) peopleWithOt += 1;
        totalApprovedHrs += Number(emp.overtimeHours || 0);
      }

      for (const emp of topEmployees) {
        const byWeekday: Record<string, { hours: number; leave: boolean }> = {
          Mo: { hours: 0, leave: false },
          Tu: { hours: 0, leave: false },
          We: { hours: 0, leave: false },
          Th: { hours: 0, leave: false },
          Fr: { hours: 0, leave: false },
        };
        const cells: any[] = Array.isArray(emp.cells) ? emp.cells : [];
        for (const c of cells) {
          const dt = new Date(Date.UTC(periodYear, periodMonth - 1, Number(c.day || 1)));
          const dow = dt.getUTCDay();
          if (dow >= 1 && dow <= 5) {
            const k = weekdayKeys[dow - 1];
            byWeekday[k].hours = Number((byWeekday[k].hours + Number(c.overtimeHours || 0)).toFixed(1));
            if (c.code === "L" || c.code === "LOP") {
              byWeekday[k].leave = true;
            }
          }
        }
        const rowCells = weekdayKeys.map((dayKey) => {
          const entry = byWeekday[dayKey];
          const isOver = entry.hours > 4;
          if (isOver) totalOverLimitCells += 1;
          return {
            day: dayKey,
            hours: entry.hours,
            status: (entry.leave && entry.hours === 0
              ? "leave"
              : isOver
                ? "over-limit"
                : "normal") as "normal" | "leave" | "over-limit",
            note: entry.hours > 0 ? `${entry.hours}h cumulative ${dayKey} overtime` : undefined,
          };
        });
        employeeRows.push({
          id: emp.employeeId || emp.employeeCode || emp.employeeName,
          name: emp.employeeName || "Employee",
          subtitle: emp.departmentName || emp.employeeCode || undefined,
          cells: rowCells,
          totalHours: Number(emp.overtimeHours || 0),
        });
      }
    }

    if (employeeRows.length === 0) {
      const mapDay: Record<string, string> = {
        Mon: "Mo",
        Tue: "Tu",
        Wed: "We",
        Thu: "Th",
        Fri: "Fr",
      };
      const aggregateCells = weekdayKeys.map((dayKey) => {
        const match = rawHomeOt.find((d) => mapDay[d.day] === dayKey);
        const hrs = Number(match?.hours || 0);
        if (hrs > 4) totalOverLimitCells += 1;
        totalApprovedHrs += hrs;
        return {
          day: dayKey,
          hours: hrs,
          status: (hrs > 4 ? "over-limit" : "normal") as "normal" | "over-limit",
          note: match?.requests ? `${match.requests} overtime punch/request(s)` : undefined,
        };
      });
      employeeRows.push({
        id: "org-aggregate",
        name: "Workspace Overtime",
        subtitle: shortPeriodLabel,
        cells: aggregateCells,
      });
    }

    const pendingOtCount = Math.max(0, totalRequests - peopleWithOt);

    return {
      weeklyOtRows: employeeRows,
      otStats: {
        approvedHours: Number(totalApprovedHrs.toFixed(1)),
        pendingRequests: pendingOtCount,
        overLimitCount: totalOverLimitCells,
        peopleCount: peopleWithOt || (totalApprovedHrs > 0 ? 1 : 0),
      },
    };
  }, [heatmapQuery.data, home?.overtimeHeatmap, periodMonth, periodYear, shortPeriodLabel]);

  // Statutory items mapped to pluggable regional labels
  const statutoryItems = useMemo(() => {
    const rawItems: Array<any> = Array.isArray(home?.statutoryDue?.items)
      ? home.statutoryDue.items
      : [];
    if (rawItems.length === 0) {
      return statutoryPack.components.map((comp) => ({
        code: comp.code,
        label: comp.label,
        amount: 0,
        dueDate: null as string | null,
        status: "clear",
      }));
    }
    const labelByCode: Record<string, { code: string; label: string }> = {
      TDS: { code: statutoryPack.incomeTax, label: statutoryPack.incomeTaxFull },
      EPF: { code: statutoryPack.pension, label: statutoryPack.pensionFull },
      ESI: { code: statutoryPack.healthInsurance, label: statutoryPack.healthInsuranceFull },
      PT: {
        code: statutoryPack.localTax || "PT",
        label: statutoryPack.localTaxFull || "Local / Professional Tax",
      },
    };
    return rawItems.map((item) => {
      const mapped = labelByCode[String(item.code || "").toUpperCase()];
      return {
        ...item,
        code: mapped?.code || item.code,
        label: mapped?.label || item.label,
      };
    });
  }, [home?.statutoryDue?.items, statutoryPack]);

  const statutoryTotalDue = Number(home?.statutoryDue?.totalDue || 0);
  const deptBudgets: Array<any> = Array.isArray(home?.departmentBudgetUtilization)
    ? home.departmentBudgetUtilization
    : [];

  const handleSendAi = (customPrompt?: string) => {
    const promptText = (customPrompt ?? aiInput).trim();
    if (!promptText || aiMutation.isPending) return;
    setAiMessages((prev) => [...prev, { sender: "user", text: promptText }]);
    if (!customPrompt) setAiInput("");
    aiMutation.mutate(promptText);
  };

  const handleExportCsv = () => {
    const orgName = workspaceTenant?.name || legacy?.tenant?.name || "Organization";
    const rows = [
      ["Organization", orgName],
      ["Payroll Period", periodTitle],
      ["Run Status", activeRun?.approvalStatus || activeRun?.status || legacyCycle?.status || "Draft"],
      ["Currency", currencyCode],
      ["Active Employees", totalEmployees],
      ["Checked Employees", `${checkedEmployees} / ${totalEmployees}`],
      ["Total Gross Payroll", totalGross],
      ["Total Net Disbursement", totalNet],
      ["Total Deductions", totalDeductions],
      ["Statutory Total Due", statutoryTotalDue],
      ["Pending Pay Changes", pendingApprovalsTotal],
      ["Missing Bank Details", readiness.bankMissingCount || 0],
      ["Readiness Score (%)", readiness.score || checkedPct],
    ];
    const csv = ["Metric,Value", ...rows.map((r) => r.map(escapeCsvCell).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `payroll-summary-${periodYear}-${String(periodMonth).padStart(2, "0")}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Payroll summary CSV exported");
  };

  const handleRefresh = () => {
    homeQuery.refetch();
    legacyPayrollQuery.refetch();
    heatmapQuery.refetch();
  };

  const runStatusLabel = String(
    activeRun?.approvalStatus || activeRun?.status || legacyCycle?.status || "preparing",
  ).replace(/_/g, " ");

  const quickLinks = [
    {
      label: "Variable Inputs",
      subtitle: "Bonuses & CSV",
      href: "/hr/payroll/variable-inputs",
      icon: "ph-duotone ph-sliders-horizontal",
    },
    {
      label: "MoM Bridge",
      subtitle: "Variance waterfall",
      href: "/hr/payroll/runs?view=bridge",
      icon: "ph-duotone ph-chart-bar",
    },
    {
      label: "What-If Simulator",
      subtitle: "Model raises",
      href: "/hr/payroll/runs?view=simulator",
      icon: "ph-duotone ph-flask",
    },
    {
      label: "Bulk Payments",
      subtitle: "Bank payouts",
      href: "/hr/payroll/disbursements",
      icon: "ph-duotone ph-paper-plane-tilt",
    },
    {
      label: "Payslips",
      subtitle: "Deliver & track",
      href: "/hr/payroll/payslips",
      icon: "ph-duotone ph-file-text",
    },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Page Header */}
      <PageHeader
        title="Payroll Command Home"
        description="Real-time pay run readiness, pay day countdown, overtime intensity, statutory liabilities, and pending compensation approvals."
        badge={
          <Badge variant={autopilot.enabled ? "success" : "soft"} className="gap-1.5">
            <i className="ph ph-robot text-xs" />
            <span>Autopilot {autopilot.enabled ? "ON" : "Manual"}</span>
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="soft"
              onClick={() => setAiDialogOpen(true)}
            >
              <i className="ph ph-sparkle text-sm" />
              <span>AI Assistant</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleExportCsv}
            >
              <ExcelIcon className="size-4" />
              <span>Export CSV</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRefresh}
              disabled={isFetching}
              title="Refresh live payroll metrics"
            >
              <i className={`ph ph-arrows-clockwise text-sm ${isFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>
        }
      />

      {/* Stage Navigation Bar */}
      <PayRunStageBar
        activeStage="prepare"
        periodLabel={periodTitle}
        statusText={`Cut-off ${cutoffDateStr} · ${daysUntilPayday}d to pay day`}
        stages={{
          inputs: {
            badge: pendingPayChanges.bonusesAndVariables > 0 ? pendingPayChanges.bonusesAndVariables : undefined,
          },
          review: {
            badge: pendingApprovalsTotal > 0 ? pendingApprovalsTotal : undefined,
          },
        }}
      />

      {/* Active Run Readiness Hero Banner */}
      <LiveDataTransition
        isLoading={isLoading}
        skeleton={
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <CardContent className="p-5 sm:p-6">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
                <div className="space-y-4 lg:col-span-8">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-5 w-24 rounded-full" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                    <Skeleton className="h-4 w-44" />
                  </div>
                  <div className="space-y-2">
                    <Skeleton className="h-7 w-56" />
                    <Skeleton className="h-4 w-80 max-w-full" />
                  </div>
                  <Skeleton className="h-3 w-full rounded-full" />
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Skeleton className="h-8 w-32 rounded-lg" />
                    <Skeleton className="h-8 w-28 rounded-lg" />
                    <Skeleton className="h-8 w-24 rounded-lg" />
                  </div>
                </div>
                <div className="lg:col-span-4">
                  <div className="rounded-xl border border-border/70 bg-muted/30 p-5 space-y-4">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-10 w-36" />
                    <div className="space-y-2 border-t border-border/60 pt-3">
                      <Skeleton className="h-3.5 w-full" />
                      <Skeleton className="h-3.5 w-full" />
                      <Skeleton className="h-3.5 w-3/4" />
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        }
      >
      <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
        <CardContent className="p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
            {/* Left: Run Headline, Readiness & CTAs */}
            <div className="space-y-4 lg:col-span-8">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="soft" className="font-semibold">
                  Step 1 · Prepare
                </Badge>
                <Badge
                  variant={
                    ["paid", "completed", "approved"].includes(runStatusLabel.toLowerCase())
                      ? "success"
                      : "warning"
                  }
                  className="capitalize"
                >
                  {runStatusLabel}
                </Badge>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Cut-off {cutoffDateStr} · {totalEmployees} bank transfer{totalEmployees === 1 ? "" : "s"}
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {periodTitle} Pay Run
                </h2>
                <p className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground tabular-nums">
                    {checkedEmployees} of {totalEmployees}
                  </span>{" "}
                  employees checked and verified for bank payout
                  {Number(readiness.bankMissingCount || 0) > 0
                    ? ` · ${readiness.bankMissingCount} missing bank/IFSC`
                    : " · All payout accounts verified"}
                </p>
              </div>

              <HatchedBar
                percent={checkedPct}
                tone={checkedPct >= 95 ? "success" : checkedPct >= 70 ? "primary" : "amber"}
                height="md"
                label="Pre-run readiness score"
                valueText={`${checkedPct}% ready`}
              />

              {/* Readiness check pills */}
              {Array.isArray(readiness.checks) && readiness.checks.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {readiness.checks.map((chk: any) => (
                    <span
                      key={chk.key}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs text-foreground"
                    >
                      <PaydeskStatusDot status={chk.ok ? "ready" : "warning"} ring={false} />
                      <span className="font-medium">{chk.label}</span>
                      <span className="text-muted-foreground">· {chk.detail}</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Primary CTAs */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button asChild size="sm" variant="primary">
                  <Link href="/hr/payroll/runs">
                    <i className="ph ph-magnifying-glass-plus text-sm" />
                    <span>Review payroll</span>
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/hr/payroll/approvals">
                    <i className="ph ph-seal-check text-sm" />
                    <span>Approve run</span>
                  </Link>
                </Button>
                <Button asChild size="sm" variant="soft">
                  <Link href="/hr/payroll/autopilot">
                    <i className="ph ph-lightning text-sm" />
                    <span>Autopilot</span>
                  </Link>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link href="/hr/payroll/variable-inputs">
                    <i className="ph ph-sliders-horizontal text-sm" />
                    <span>Collect inputs</span>
                  </Link>
                </Button>
              </div>
            </div>

            {/* Right: Clickable Pay Day Countdown Card */}
            <div className="lg:col-span-4">
              <Link
                href="/hr/payroll/calendar"
                className="group block rounded-xl border border-primary/25 bg-primary/[0.05] p-5 transition-all hover:border-primary/50 hover:bg-primary/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-primary/10"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                    <i className="ph-duotone ph-calendar-check text-sm" />
                    Pay Day Countdown
                  </span>
                  <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary/15 text-primary transition-transform group-hover:translate-x-0.5">
                    <i className="ph ph-arrow-up-right text-sm" />
                  </span>
                </div>

                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-4xl font-black tracking-tight text-foreground tabular-nums">
                    {daysUntilPayday}
                  </span>
                  <span className="text-sm font-semibold text-muted-foreground">
                    day{daysUntilPayday === 1 ? "" : "s"} remaining
                  </span>
                </div>

                <div className="mt-4 space-y-1.5 border-t border-primary/15 pt-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Scheduled Pay Day</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {payDateFormatted}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Input Cut-Off</span>
                    <span className="font-medium text-foreground tabular-nums">
                      Day {period.cutoffDay || 22} ({cutoffDateStr})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">View 12-month schedule</span>
                    <span className="font-semibold text-primary group-hover:underline">
                      Pay Calendar
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
      </LiveDataTransition>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <PaydeskKpiTile
          label="Gross Pay"
          icon="ph-duotone ph-money"
          value={formatCurrency(totalGross, currencyCode)}
          delta={formatSignedDelta(legacyOverview?.grossDeltaPct)}
          benchmark={`${totalEmployees} active employee${totalEmployees === 1 ? "" : "s"} in ${shortPeriodLabel}`}
          href="/hr/payroll/runs"
          isLoading={isLoading}
        />
        <PaydeskKpiTile
          label="Net Disbursement"
          icon="ph-duotone ph-bank"
          value={formatCurrency(totalNet, currencyCode)}
          delta={formatSignedDelta(legacyOverview?.netDeltaPct)}
          benchmark={
            treasury.totalBalance > 0
              ? `Treasury balance ${formatCompactCurrency(treasury.totalBalance, currencyCode)}`
              : "Direct bank payout batch"
          }
          href="/hr/payroll/disbursements"
          isLoading={isLoading}
        />
        <PaydeskKpiTile
          label="Statutory & Deductions"
          icon="ph-duotone ph-shield-check"
          value={formatCurrency(totalDeductions || statutoryTotalDue, currencyCode)}
          delta={formatSignedDelta(legacyOverview?.deductionsDeltaPct)}
          invertDeltaTone
          benchmark={`${statutoryPack.incomeTax} · ${statutoryPack.pension} · ${statutoryPack.healthInsurance}`}
          href="/hr/payroll/tax"
          isLoading={isLoading}
        />
        <PaydeskKpiTile
          label="Pending Actions"
          icon="ph-duotone ph-bell-ringing"
          value={pendingActionsCount}
          delta={
            missingBankOrIssues > 0
              ? { value: `${missingBankOrIssues} issues`, tone: "warning" }
              : { value: "Clean", tone: "success" }
          }
          benchmark={`${pendingApprovalsTotal} changes · ${readiness.bankMissingCount || 0} missing bank`}
          href="/hr/payroll/variable-inputs"
          isLoading={isLoading}
        />
      </div>

      {/* Missing Details / Guardrail Explainability Strip when attention needed */}
      {(Number(readiness.bankMissingCount || 0) > 0 || Number(readiness.flaggedVariablesCount || 0) > 0) && (
        <ExplainabilityStrip
          tone="warning"
          title="Pre-run attention required before locking payroll"
          description={
            <span>
              {Number(readiness.bankMissingCount || 0) > 0 && (
                <>
                  <strong>{readiness.bankMissingCount}</strong> active employee(s) are missing bank account or routing details.{" "}
                </>
              )}
              {Number(readiness.flaggedVariablesCount || 0) > 0 && (
                <>
                  <strong>{readiness.flaggedVariablesCount}</strong> variable pay entry(ies) flagged for review.
                </>
              )}
            </span>
          }
          action={{
            label: "Resolve in Variable Inputs",
            href: "/hr/payroll/variable-inputs",
          }}
        />
      )}

      {/* 2-Column Core Widgets */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Overtime Weekday Heatmap + Statutory Auto-Pay Breakdown */}
        <div className="space-y-6 xl:col-span-7">
          {/* Overtime Weekday Heatmap Card */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="Overtime Weekday Heatmap"
              subtitle={`Approved, pending, and cap-breaching overtime intensity across ${shortPeriodLabel}`}
              icon="ph-duotone ph-clock-countdown"
              action={
                <Button asChild size="xs" variant="outline">
                  <Link href="/hr/attendance/matrix">
                    <span>Attendance Matrix</span>
                    <i className="ph ph-arrow-right text-xs" />
                  </Link>
                </Button>
              }
            />
            <LiveDataTransition
              isLoading={isLoading || heatmapQuery.isLoading}
              skeleton={<ChartCardSkeleton height={220} className="border-0 rounded-none shadow-none" />}
            >
              <div>
                <div className="grid grid-cols-2 gap-2.5 border-b border-border/60 bg-muted/25 px-4 py-3 sm:grid-cols-4 sm:px-5">
                  <div className="rounded-lg border border-border/60 bg-card px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Approved OT
                    </div>
                    <div className="mt-0.5 text-base font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                      {otStats.approvedHours}h
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-card px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Pending Queue
                    </div>
                    <div className="mt-0.5 text-base font-bold text-amber-600 tabular-nums dark:text-amber-400">
                      {otStats.pendingRequests}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-card px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Over-Limit Days
                    </div>
                    <div className="mt-0.5 text-base font-bold text-rose-600 tabular-nums dark:text-rose-400">
                      {otStats.overLimitCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-card px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      People w/ OT
                    </div>
                    <div className="mt-0.5 text-base font-bold text-foreground tabular-nums">
                      {otStats.peopleCount}
                    </div>
                  </div>
                </div>
                <OvertimeHeatmap
                  mode="weekly"
                  embedded
                  title="Mon–Fri Overtime Distribution"
                  rows={weeklyOtRows}
                  dailyLimit={4}
                  rowLimit={15}
                  className="p-4 sm:p-5"
                />
              </div>
            </LiveDataTransition>
          </Card>

          {/* Statutory Auto-Pay Breakdown Card */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="Statutory Auto-Pay Breakdown"
              subtitle={`${statutoryPack.countryName} · ${statutoryPack.filingCadence}`}
              icon="ph-duotone ph-landmark"
              badge={{
                label: formatCurrency(statutoryTotalDue, currencyCode),
                variant: statutoryTotalDue > 0 ? "warning" : "success",
              }}
              action={
                <Button asChild size="xs" variant="outline">
                  <Link href="/hr/payroll/tax">
                    <span>Tax & Filings</span>
                    <i className="ph ph-arrow-right text-xs" />
                  </Link>
                </Button>
              }
            />

            {/* Funding Bank Account Pill */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-muted/25 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <i className="ph-duotone ph-buildings text-sm" />
                </span>
                <div>
                  <div className="font-semibold text-foreground">Funding Bank Account</div>
                  <div className="text-[11px] text-muted-foreground tabular-nums">
                    {treasury.connectedAccounts > 0
                      ? `${treasury.connectedAccounts} connected account${treasury.connectedAccounts === 1 ? "" : "s"} · Balance ${formatCurrency(treasury.totalBalance, currencyCode)}`
                      : "No corporate funding account connected yet"}
                  </div>
                </div>
              </div>
              <Button asChild size="xs" variant="soft">
                <Link href="/hr/payroll/bank-accounts">
                  <i className="ph ph-bank text-xs" />
                  <span>
                    {treasury.connectedAccounts > 0 ? "Manage Treasury" : "Connect Bank"}
                  </span>
                </Link>
              </Button>
            </div>

            {/* Itemized Statutory Rows */}
            <LiveDataTransition
              isLoading={isLoading}
              skeleton={<TableSkeleton rows={4} cols={3} className="border-0 rounded-none shadow-none" />}
            >
              <div>
                {statutoryItems.map((item: any) => {
                  const dueDays = daysUntilDate(item.dueDate);
                  const isDueSoon = dueDays !== null && dueDays >= 0 && dueDays <= 10 && Number(item.amount || 0) > 0;
                  const dueChip =
                    dueDays !== null ? (
                      <Badge
                        variant={
                          Number(item.amount || 0) === 0
                            ? "outline"
                            : dueDays < 0
                              ? "destructive"
                              : isDueSoon
                                ? "warning"
                                : "info"
                        }
                        className="text-[10px] tabular-nums"
                      >
                        {dueDays < 0
                          ? `Overdue ${Math.abs(dueDays)}d`
                          : dueDays === 0
                            ? "Due today"
                            : `Due in ${dueDays}d`}
                      </Badge>
                    ) : null;

                  return (
                    <PaydeskDetailRow
                      key={item.code}
                      label={item.code}
                      subtitle={item.label}
                      status={Number(item.amount || 0) > 0 ? (isDueSoon ? "warning" : "ready") : "ready"}
                      chip={dueChip}
                      value={formatCurrency(Number(item.amount || 0), currencyCode)}
                      href="/hr/payroll/tax"
                    />
                  );
                })}
              </div>
            </LiveDataTransition>
          </Card>
        </div>

        {/* Right Column: Pay Changes Awaiting Approval + Quick Links + AI Assistant */}
        <div className="space-y-6 xl:col-span-5">
          {/* Pay Changes Awaiting Approval Card */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="Pay Changes Awaiting Approval"
              subtitle={`Bonuses, prorations, revisions & expense claims for ${shortPeriodLabel}`}
              icon="ph-duotone ph-scales"
              badge={{
                label: `${pendingApprovalsTotal} pending`,
                variant: pendingApprovalsTotal > 0 ? "warning" : "success",
              }}
              action={
                <Button asChild size="xs" variant="outline">
                  <Link href="/hr/payroll/approvals">
                    <span>Approvals</span>
                    <i className="ph ph-arrow-right text-xs" />
                  </Link>
                </Button>
              }
            />

            <LiveDataTransition
              isLoading={isLoading}
              skeleton={<TableSkeleton rows={4} cols={2} className="border-0 rounded-none shadow-none" />}
            >
              <div>
                <PaydeskDetailRow
                  label="Bonuses & Variable Inputs"
                  subtitle={`${pendingPayChanges.bonusesAndVariables} item(s) queued this cycle`}
                  status={pendingPayChanges.bonusesAndVariables > 0 ? "warning" : "ready"}
                  value={formatCurrency(pendingPayChanges.bonusesTotalAmount || 0, currencyCode)}
                  href="/hr/payroll/variable-inputs"
                />
                <PaydeskDetailRow
                  label="New-Hire Prorations"
                  subtitle={
                    pendingPayChanges.newJoiners > 0
                      ? `${pendingPayChanges.newJoiners} recent joiner(s) in last 30 days`
                      : "No mid-month joiners detected"
                  }
                  status={pendingPayChanges.newJoiners > 0 ? "warning" : "ready"}
                  chip={
                    <Badge variant="soft" className="text-[11px] tabular-nums">
                      {pendingPayChanges.newJoiners} joiner{pendingPayChanges.newJoiners === 1 ? "" : "s"}
                    </Badge>
                  }
                  href="/hr/payroll/approvals"
                />
                <PaydeskDetailRow
                  label="Salary Hikes & Revisions"
                  subtitle="Pending compensation proposals"
                  status={pendingPayChanges.salaryRevisions > 0 ? "warning" : "ready"}
                  chip={
                    <Badge variant="purple" className="text-[11px] tabular-nums">
                      {pendingPayChanges.salaryRevisions} proposal{pendingPayChanges.salaryRevisions === 1 ? "" : "s"}
                    </Badge>
                  }
                  href="/hr/payroll/compensation"
                />
                <PaydeskDetailRow
                  label="Expense Claims & Reimbursements"
                  subtitle={`${pendingPayChanges.expenseClaims} unattached claim(s)`}
                  status={pendingPayChanges.expenseClaims > 0 ? "warning" : "ready"}
                  value={formatCurrency(pendingPayChanges.expenseClaimsAmount || 0, currencyCode)}
                  href="/hr/payroll/reimbursements-loans"
                />
              </div>
            </LiveDataTransition>

            {/* Department Bonus Budget Utilization */}
            <div className="border-t border-border/70 bg-muted/20 p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Department Bonus Budget
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Live utilization against allocated variable pay envelopes
                  </p>
                </div>
                <Badge variant="outline" className="text-[10px] tabular-nums">
                  {deptBudgets.length} dept{deptBudgets.length === 1 ? "" : "s"}
                </Badge>
              </div>

              {deptBudgets.length === 0 ? (
                <EmptyState
                  compact
                  illustration="budgets"
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  title="No department bonus budgets yet"
                  description="Department variable pay utilization will appear as soon as bonuses or department budgets are configured."
                  className="min-h-[180px]"
                />
              ) : (
                <div className="space-y-3">
                  {deptBudgets.slice(0, 5).map((dept: any) => {
                    const pct = Math.min(100, Math.max(0, Number(dept.utilizationPct || 0)));
                    const barTone: HatchedBarTone =
                      pct >= 95 ? "danger" : pct >= 75 ? "amber" : "primary";
                    return (
                      <HatchedBar
                        key={dept.departmentId || dept.departmentName}
                        percent={pct}
                        tone={barTone}
                        height="sm"
                        label={dept.departmentName}
                        valueText={`${formatCompactCurrency(dept.utilized, currencyCode)} / ${formatCompactCurrency(dept.allocated, currencyCode)} (${Math.round(pct)}%)`}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          {/* Quick Links Strip */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="Paydesk Shortcuts"
              subtitle="Jump straight into inputs, variance analysis, bulk payouts, or payslips"
              icon="ph-duotone ph-compass"
            />
            <CardContent className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
              {quickLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex items-center gap-3 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5 transition-all hover:border-primary/40 hover:bg-primary/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <i className={`${item.icon} text-base`} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-foreground group-hover:text-primary">
                      {item.label}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {item.subtitle}
                    </div>
                  </div>
                  <i className="ph ph-caret-right text-xs text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              ))}
            </CardContent>
          </Card>

          {/* Compact Inline AI Payroll Assistant Card */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="AI Payroll Assistant"
              subtitle="Ask about statutory compliance, net pay changes, or pre-run checklists"
              icon="ph-duotone ph-robot"
              badge={{ label: "Online", variant: "success" }}
              action={
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => setAiDialogOpen(true)}
                >
                  <span>Expand</span>
                  <i className="ph ph-arrows-out-simple text-xs" />
                </Button>
              }
            />
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    handleSendAi(
                      `Explain ${statutoryPack.pension}, ${statutoryPack.healthInsurance}, and ${statutoryPack.incomeTax} compliance breakdown for this cycle.`,
                    )
                  }
                >
                  Statutory Breakdown
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    handleSendAi("What checks should HR verify before locking and publishing payslips?")
                  }
                >
                  Pre-Run Checklist
                </Button>
              </div>

              <div className="max-h-44 space-y-2.5 overflow-y-auto rounded-lg border border-border/70 bg-muted/30 p-3">
                {aiMessages.slice(-4).map((msg, idx) => (
                  <div
                    key={idx}
                    className={idx > 0 ? "border-t border-border/60 pt-2" : ""}
                  >
                    <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-primary">
                      <i className={msg.sender === "ai" ? "ph ph-sparkle" : "ph ph-user"} />
                      <span>{msg.sender === "ai" ? "AI Assistant" : "You"}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                      {msg.text}
                    </p>
                  </div>
                ))}
                {aiMutation.isPending && (
                  <p className="text-xs text-muted-foreground">Analyzing payroll context...</p>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendAi();
                }}
                className="flex items-center gap-2"
              >
                <Input
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder={`Ask about ${periodTitle} payroll, ${statutoryPack.incomeTax}, or variance...`}
                  className="h-9 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={aiMutation.isPending || !aiInput.trim()}
                >
                  <i className="ph ph-paper-plane-right text-sm" />
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Expanded AI Payroll Assistant Dialog */}
      <Dialog open={aiDialogOpen} onOpenChange={setAiDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <i className="ph-duotone ph-robot text-lg text-primary" />
              <span>AI Payroll Assistant</span>
            </DialogTitle>
            <DialogDescription>
              Ask questions about {periodTitle} pay run readiness, statutory deductions, or employee exceptions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="flex flex-wrap gap-1.5">
              {[
                `Summarize ${statutoryPack.incomeTax} & ${statutoryPack.pension} liabilities.`,
                "Explain common causes of month-over-month net pay variance.",
                "List mandatory steps before releasing bank disbursement files.",
              ].map((prompt) => (
                <Button
                  key={prompt}
                  type="button"
                  size="xs"
                  variant="soft"
                  onClick={() => handleSendAi(prompt)}
                >
                  {prompt}
                </Button>
              ))}
            </div>

            <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl border border-border/70 bg-muted/25 p-3.5">
              {aiMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={idx > 0 ? "border-t border-border/60 pt-2.5" : ""}
                >
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <i className={msg.sender === "ai" ? "ph ph-sparkle" : "ph ph-user"} />
                    <span>{msg.sender === "ai" ? "AI Assistant" : "You"}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                    {msg.text}
                  </p>
                </div>
              ))}
              {aiMutation.isPending && (
                <p className="text-xs text-muted-foreground">Thinking...</p>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendAi();
              }}
              className="flex items-center gap-2"
            >
              <Input
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="Ask anything about payroll, statutory filings, or variances..."
                className="h-9 text-sm"
              />
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={aiMutation.isPending || !aiInput.trim()}
              >
                <i className="ph ph-paper-plane-right text-sm" />
                <span>Send</span>
              </Button>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
