"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import {
  HatchedBar,
  PaydeskHatchPattern,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
  getCurrencyMeta,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { getCurrentFinancialYear, getSelectableFinancialYears } from "@/lib/financial-year";
import { toast } from "sonner";

interface TrueUpRow {
  employeeId: string;
  employeeCode?: string;
  employeeName: string;
  departmentName: string;
  taxRegime: "new" | "old" | string;
  declarationStatus: string;
  projectedAnnualGross: number;
  annualTaxLiability: number;
  tdsDeductedYtd: number;
  remainingVariance: number;
  recommendedMonthlyTds: number;
  status: "shortfall" | "excess_refund" | "balanced" | string;
}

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

function inferCountryCode(currencyCode: string): string {
  const c = String(currencyCode || "INR").toUpperCase();
  if (c === "IDR") return "ID";
  if (c === "USD") return "US";
  if (c === "GBP") return "GB";
  if (c === "AED") return "AE";
  return "IN";
}

export default function YearEndTaxTrueUpPage() {
  const queryClient = useQueryClient();
  const hatchPatternId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const currencyMeta = useMemo(() => getCurrencyMeta(currencyCode), [currencyCode]);
  const countryCode = useMemo(() => inferCountryCode(currencyCode), [currencyCode]);
  const statutory = useMemo(() => getStatutoryLabels(countryCode), [countryCode]);

  const now = new Date();
  const [selectedFy, setSelectedFy] = useState(getCurrentFinancialYear());
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [bucketFilter, setBucketFilter] = useState<string>("all");
  const [exceptionFilter, setExceptionFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [targetMonth, setTargetMonth] = useState<number>(now.getMonth() + 1);
  const [targetYear, setTargetYear] = useState<number>(now.getFullYear());

  const { data: report, isLoading, refetch } = useQuery<any>({
    queryKey: ["paydesk-year-end-tax-true-up", selectedFy],
    queryFn: () => paydeskApi.getYearEndTaxTrueUp(selectedFy),
    refetchOnWindowFocus: false,
  });

  const { data: employeeDirectory = [] } = useQuery<any[]>({
    queryKey: ["hr-employees-tax-exception-audit"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/employees", { params: { limit: 250 } });
        const raw = res?.employees ?? res?.data?.employees ?? res?.data ?? res;
        return Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    },
    refetchOnWindowFocus: false,
  });

  const applyMutation = useMutation({
    mutationFn: () =>
      paydeskApi.applyYearEndTaxTrueUp({
        financialYear: selectedFy,
        periodMonth: targetMonth,
        periodYear: targetYear,
        ...(selectedIds.length > 0 ? { employeeIds: selectedIds } : {}),
      }),
    onSuccess: (res: any) => {
      const count = Number(res?.appliedCount ?? 0);
      toast.success(
        `Applied Year-End Tax True-Up to ${count} employee${count === 1 ? "" : "s"} for ${MONTH_NAMES[targetMonth - 1]} ${targetYear}.`,
      );
      setApplyModalOpen(false);
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ["paydesk-year-end-tax-true-up"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to apply Year-End Tax True-Up."),
  });

  const rows: TrueUpRow[] = Array.isArray(report?.employees) ? report.employees : [];
  const summary = report?.summary || {
    employeeCount: rows.length,
    totalAnnualLiability: 0,
    totalDeductedYtd: 0,
    totalShortfall: 0,
    totalExcess: 0,
  };
  const remainingMonths = Number(report?.remainingMonths || 1);

  const refundRows = useMemo(() => rows.filter((r) => r.remainingVariance < -100), [rows]);
  const withholdRows = useMemo(() => rows.filter((r) => r.remainingVariance > 100), [rows]);
  const netAdjustment = Number(summary.totalShortfall || 0) - Number(summary.totalExcess || 0);
  const completedDraftCount = rows.filter(
    (r) => r.declarationStatus === "verified" || r.declarationStatus === "approved" || r.declarationStatus === "submitted",
  ).length;
  const draftCompletionPct =
    rows.length > 0 ? Math.round((completedDraftCount / rows.length) * 100) : 0;

  // Adjustment Distribution Histogram buckets
  const histogramBuckets = useMemo(() => {
    const sym = currencyMeta.symbol;
    const defs = [
      {
        key: "refund_large",
        label: `< -${sym}10K`,
        sublabel: "Large refund",
        tone: "success" as const,
        match: (v: number) => v < -10000,
      },
      {
        key: "refund_small",
        label: `-${sym}10K to -${sym}2K`,
        sublabel: "Refund",
        tone: "success" as const,
        match: (v: number) => v >= -10000 && v < -2000,
      },
      {
        key: "exact",
        label: "0 Exact",
        sublabel: "Balanced (±2K)",
        tone: "primary" as const,
        match: (v: number) => v >= -2000 && v <= 2000,
      },
      {
        key: "withhold_mid",
        label: `+${sym}2K to +${sym}15K`,
        sublabel: "Withhold more",
        tone: "amber" as const,
        match: (v: number) => v > 2000 && v <= 15000,
      },
      {
        key: "withhold_high",
        label: `> +${sym}15K`,
        sublabel: "High shortfall",
        tone: "danger" as const,
        match: (v: number) => v > 15000,
      },
    ];

    const computed = defs.map((b) => {
      const members = rows.filter((r) => b.match(Number(r.remainingVariance || 0)));
      const total = members.reduce((s, m) => s + Number(m.remainingVariance || 0), 0);
      return { ...b, count: members.length, total };
    });
    const maxCount = Math.max(1, ...computed.map((c) => c.count));
    return computed.map((c) => ({ ...c, heightPct: Math.round((c.count / maxCount) * 100) }));
  }, [rows, currencyMeta.symbol]);

  // Missing Details Exception Queue
  const exceptions = useMemo(() => {
    const empById = new Map(employeeDirectory.map((e: any) => [e.id, e]));
    const fyStartYear = parseInt(String(selectedFy).split("-")[0], 10) || now.getFullYear();
    const fyStartDate = new Date(fyStartYear, 3, 1);

    const list: Array<{
      id: string;
      employeeId: string;
      employeeName: string;
      category: "missing_pan" | "regime_unconfirmed" | "prior_form16" | "proof_mismatch";
      categoryLabel: string;
      detail: string;
      severity: "missing" | "warning";
    }> = [];

    for (const row of rows) {
      const emp = empById.get(row.employeeId);
      const pan = emp?.pan || emp?.panNumber || emp?.taxId;
      if (emp && !pan) {
        list.push({
          id: `${row.employeeId}-pan`,
          employeeId: row.employeeId,
          employeeName: row.employeeName,
          category: "missing_pan",
          categoryLabel: `Missing ${statutory.taxIdLabel}`,
          detail: `Higher 20% Sec 206AA withholding risk if ${statutory.taxIdLabel} is not captured before final run.`,
          severity: "missing",
        });
      }
      if (row.declarationStatus === "not_submitted") {
        list.push({
          id: `${row.employeeId}-regime`,
          employeeId: row.employeeId,
          employeeName: row.employeeName,
          category: "regime_unconfirmed",
          categoryLabel: "Regime unconfirmed",
          detail: "Defaulted to New Regime; employee has not confirmed tax election or exemptions.",
          severity: "warning",
        });
      }
      if (emp?.dateOfJoining) {
        const doj = new Date(emp.dateOfJoining);
        if (!Number.isNaN(doj.getTime()) && doj > fyStartDate && row.declarationStatus === "not_submitted") {
          list.push({
            id: `${row.employeeId}-form16`,
            employeeId: row.employeeId,
            employeeName: row.employeeName,
            category: "prior_form16",
            categoryLabel: `Prior employer ${statutory.annualCertificate} missing`,
            detail: `Mid-year joiner (${doj.toLocaleDateString("en-IN")}) missing previous employer income & TDS certificate.`,
            severity: "warning",
          });
        }
      }
      if (row.declarationStatus === "submitted") {
        list.push({
          id: `${row.employeeId}-proof`,
          employeeId: row.employeeId,
          employeeName: row.employeeName,
          category: "proof_mismatch",
          categoryLabel: "Proof / marital verification pending",
          detail: "Submitted Form 12BB claims awaiting HR proof verification before tax lock.",
          severity: "warning",
        });
      }
    }
    return list;
  }, [rows, employeeDirectory, selectedFy, statutory.taxIdLabel, statutory.annualCertificate, now]);

  const filteredExceptions = useMemo(() => {
    if (exceptionFilter === "all") return exceptions;
    return exceptions.filter((e) => e.category === exceptionFilter);
  }, [exceptions, exceptionFilter]);

  const filteredRows = useMemo(() => {
    if (bucketFilter === "all") return rows;
    const bucket = histogramBuckets.find((b) => b.key === bucketFilter);
    if (!bucket) return rows;
    return rows.filter((r) => bucket.match(Number(r.remainingVariance || 0)));
  }, [rows, bucketFilter, histogramBuckets]);

  const activeEmployee: TrueUpRow | null = useMemo(() => {
    if (selectedEmpId) {
      return rows.find((r) => r.employeeId === selectedEmpId) || filteredRows[0] || null;
    }
    return filteredRows[0] || rows[0] || null;
  }, [selectedEmpId, rows, filteredRows]);

  // Progressive tax calculation waterfall for selected employee
  const progressiveBreakdown = useMemo(() => {
    if (!activeEmployee) return null;
    const gross = Number(activeEmployee.projectedAnnualGross || 0);
    const isOld = String(activeEmployee.taxRegime).toLowerCase() === "old";
    const standardDeduction = Math.min(gross, isOld ? 50000 : 75000);
    const estimatedExemptions = isOld ? Math.min(Math.max(0, gross - standardDeduction), 150000) : 0;
    const taxableIncome = Math.max(0, gross - standardDeduction - estimatedExemptions);
    const annualTax = Number(activeEmployee.annualTaxLiability || 0);
    const ytdWithheld = Number(activeEmployee.tdsDeductedYtd || 0);
    const variance = Number(activeEmployee.remainingVariance || 0);

    return {
      gross,
      standardDeduction,
      estimatedExemptions,
      taxableIncome,
      annualTax,
      ytdWithheld,
      variance,
      monthlyTrueUp: Number(activeEmployee.recommendedMonthlyTds || 0),
    };
  }, [activeEmployee]);

  const toggleSelectEmp = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const filingDatesTimeline = useMemo(() => {
    const startYear = parseInt(String(selectedFy).split("-")[0], 10) || now.getFullYear();
    const endYear = startYear + 1;
    return [
      {
        date: `15 Dec ${startYear}`,
        title: "Final Proof Submission Window Opens",
        subtitle: "Employees upload Form 12BB receipts & rent proofs",
        status: "ready" as const,
      },
      {
        date: `31 Jan ${endYear}`,
        title: "Investment Proof Lock & HR Verification Cutoff",
        subtitle: "Unverified claims revert to taxable gross",
        status: "ready" as const,
      },
      {
        date: `25 Mar ${endYear}`,
        title: "Final Month TDS True-Up Payroll Run",
        subtitle: "Apply shortfall deductions or excess refunds",
        status: "warning" as const,
      },
      {
        date: `30 Apr ${endYear}`,
        title: "March Challan 281 Tax Deposit Deadline",
        subtitle: "Final fiscal-year withholding remittance to treasury",
        status: "hold" as const,
      },
      {
        date: `31 May ${endYear}`,
        title: `Q4 ${statutory.periodicReturn} Quarterly Return Filing`,
        subtitle: "File annual reconciliation & PAN annexure",
        status: "hold" as const,
      },
      {
        date: `15 Jun ${endYear}`,
        title: `Issue ${statutory.annualCertificate} Certificates`,
        subtitle: "Distribute digitally signed tax certificates to employees",
        status: "hold" as const,
      },
    ];
  }, [selectedFy, now, statutory.periodicReturn, statutory.annualCertificate]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Year-End Tax True-Up"
        description={`Reconcile projected annual ${statutory.incomeTax} against YTD withholdings, resolve missing compliance details, and post final-period adjustments.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/tax">
                <i className="ph ph-arrow-left text-sm" />
                <span>Taxes &amp; Statutory</span>
              </Link>
            </Button>
            <select
              value={selectedFy}
              onChange={(e) => setSelectedFy(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
              aria-label="Financial Year"
            >
              {getSelectableFinancialYears().map((fy) => (
                <option key={fy.value} value={fy.value}>
                  {fy.label}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={rows.length === 0 || applyMutation.isPending}
              onClick={() => setApplyModalOpen(true)}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-check-circle text-sm" />
              <span>Apply Year-End True-Up</span>
            </Button>
          </div>
        }
      />

      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label={`Refunds · ${refundRows.length} people`}
          value={formatCompactCurrency(summary.totalExcess || 0, currencyCode)}
          delta={{ value: "Over-withheld", tone: "success" }}
          icon="ph ph-arrow-u-down-left"
          isLoading={isLoading}
          benchmark="Credited back in final payroll"
        />
        <PaydeskKpiTile
          label={`Withhold More · ${withholdRows.length} people`}
          value={formatCompactCurrency(summary.totalShortfall || 0, currencyCode)}
          delta={withholdRows.length > 0 ? { value: "Shortfall", tone: "warning" } : undefined}
          icon="ph ph-arrow-up-right"
          isLoading={isLoading}
          benchmark={`Spread over ${remainingMonths} remaining month${remainingMonths === 1 ? "" : "s"}`}
        />
        <PaydeskKpiTile
          label="Net Adjustment"
          value={formatCompactCurrency(netAdjustment, currencyCode, { signed: true })}
          icon="ph ph-scales"
          isLoading={isLoading}
          benchmark={`Annual liability ${formatCompactCurrency(summary.totalAnnualLiability || 0, currencyCode)}`}
        />
        <PaydeskKpiTile
          label="Draft Completion"
          value={`${draftCompletionPct}%`}
          icon="ph ph-seal-check"
          isLoading={isLoading}
          benchmark={`${completedDraftCount} of ${rows.length} declarations ready`}
          progress={{
            percent: draftCompletionPct,
            tone: draftCompletionPct >= 85 ? "success" : "amber",
          }}
        />
      </div>

      {/* Adjustment Distribution Histogram Card */}
      <Card className="overflow-hidden">
        <PaydeskCardHeader
          title="Adjustment Distribution Histogram"
          subtitle="Click any variance bucket to filter the reconciliation roster below (negative = refund, positive = additional withholding)."
          icon="ph ph-chart-bar"
          action={
            bucketFilter !== "all" ? (
              <Button type="button" size="xs" variant="outline" onClick={() => setBucketFilter("all")}>
                Clear Filter
              </Button>
            ) : (
              <Badge variant="soft" className="text-[11px]">
                {rows.length} employees
              </Badge>
            )
          }
        />
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end pt-2">
            {histogramBuckets.map((b) => {
              const active = bucketFilter === b.key;
              const barColorClass =
                b.tone === "success"
                  ? "bg-emerald-600 dark:bg-emerald-500"
                  : b.tone === "primary"
                    ? "bg-primary"
                    : b.tone === "amber"
                      ? "bg-amber-500"
                      : "bg-rose-600 dark:bg-rose-500";
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => setBucketFilter(active ? "all" : b.key)}
                  className={`group flex flex-col justify-end rounded-xl border p-3 text-left transition-all ${
                    active
                      ? "border-primary bg-primary/[0.06] ring-1 ring-primary/30"
                      : "border-border/75 bg-muted/15 hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-bold tabular-nums text-foreground">{b.count}</span>
                    <span className="text-[10px] text-muted-foreground tabular-nums">
                      {formatCompactCurrency(b.total, currencyCode, { signed: true })}
                    </span>
                  </div>
                  <div className="h-24 w-full flex items-end rounded-lg bg-muted/50 p-1 overflow-hidden">
                    <div
                      style={{ height: `${Math.max(b.count > 0 ? 14 : 4, b.heightPct)}%` }}
                      className={`relative w-full rounded-md overflow-hidden transition-all ${barColorClass}`}
                    >
                      <svg
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                        preserveAspectRatio="none"
                      >
                        <defs>
                          <PaydeskHatchPattern
                            id={`${hatchPatternId}-${b.key}`}
                            stroke="#ffffff"
                            strokeOpacity={0.24}
                          />
                        </defs>
                        <rect width="100%" height="100%" fill={`url(#${hatchPatternId}-${b.key})`} />
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2.5 text-xs font-semibold text-foreground leading-tight">
                    {b.label}
                  </div>
                  <div className="text-[11px] text-muted-foreground">{b.sublabel}</div>
                </button>
              );
            })}
          </div>

          <HatchedBar
            height="sm"
            label="Workforce balance composition"
            segments={[
              {
                label: "Refunds",
                value: refundRows.length,
                tone: "success",
                formattedValue: `${refundRows.length} staff`,
              },
              {
                label: "Balanced",
                value: Math.max(0, rows.length - refundRows.length - withholdRows.length),
                tone: "primary",
                formattedValue: `${Math.max(0, rows.length - refundRows.length - withholdRows.length)} staff`,
              },
              {
                label: "Withhold More",
                value: withholdRows.length,
                tone: "amber",
                formattedValue: `${withholdRows.length} staff`,
              },
            ]}
          />
        </CardContent>
      </Card>

      {/* Main 12-Col Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left (7 cols): Missing Details Exception Queue + Employee Roster */}
        <div className="lg:col-span-7 space-y-5">
          {/* Missing Details Exception Queue */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Missing Details Exception Queue"
              subtitle="Resolve missing tax IDs, unconfirmed regimes, prior employer certificates, and pending proof reviews."
              icon="ph ph-warning-octagon"
              badge={{
                label: `${exceptions.length} open`,
                variant: exceptions.length > 0 ? "warning" : "success",
              }}
              action={
                <Button asChild size="xs" variant="soft">
                  <Link href="/hr/payroll/tax">Open Proof Queue →</Link>
                </Button>
              }
            />
            <div className="px-4 py-2.5 border-b border-border/70 bg-muted/20 flex flex-wrap gap-1.5">
              {[
                { key: "all", label: `All (${exceptions.length})` },
                {
                  key: "missing_pan",
                  label: `Missing ${statutory.taxIdLabel} (${exceptions.filter((e) => e.category === "missing_pan").length})`,
                },
                {
                  key: "regime_unconfirmed",
                  label: `Regime Unconfirmed (${exceptions.filter((e) => e.category === "regime_unconfirmed").length})`,
                },
                {
                  key: "prior_form16",
                  label: `Prior Form 16 (${exceptions.filter((e) => e.category === "prior_form16").length})`,
                },
                {
                  key: "proof_mismatch",
                  label: `Proof Pending (${exceptions.filter((e) => e.category === "proof_mismatch").length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setExceptionFilter(tab.key)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    exceptionFilter === tab.key
                      ? "bg-primary text-primary-foreground"
                      : "bg-background border border-border/80 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredExceptions.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  compact
                  illustration="certificates"
                  title="No missing compliance details"
                  description="All employees in this category are cleared for Year-End Tax True-Up."
                  className="my-0 border-0 rounded-none bg-transparent"
                />
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                {filteredExceptions.slice(0, 12).map((exc) => (
                  <PaydeskDetailRow
                    key={exc.id}
                    status={exc.severity}
                    label={exc.employeeName}
                    subtitle={exc.detail}
                    chip={
                      <Badge
                        variant={exc.severity === "missing" ? "destructive" : "warning"}
                        className="text-[10px]"
                      >
                        {exc.categoryLabel}
                      </Badge>
                    }
                    onClick={() => setSelectedEmpId(exc.employeeId)}
                  />
                ))}
              </div>
            )}
          </Card>

          {/* Employee Reconciliation Roster Table */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Employee Reconciliation Roster"
              subtitle="Click any row to inspect the progressive annual tax breakdown on the right."
              icon="ph ph-users"
              badge={{
                label:
                  selectedIds.length > 0
                    ? `${selectedIds.length} selected`
                    : `${filteredRows.length} employees`,
                variant: "soft",
              }}
              action={
                <Button type="button" size="xs" variant="outline" onClick={() => refetch()}>
                  <i className="ph ph-arrows-clockwise text-xs" />
                  <span>Recalculate</span>
                </Button>
              }
            />

            <div
              tabIndex={0}
              role="region"
              aria-label="Year-end tax true-up roster"
              className="overflow-x-auto"
            >
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th scope="col" className="py-2.5 px-3 w-8">
                      <span className="sr-only">Select</span>
                    </th>
                    <th scope="col" className="py-2.5 px-3">
                      Employee
                    </th>
                    <th scope="col" className="py-2.5 px-3">
                      Regime
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-right">
                      Annual Tax
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-right">
                      YTD Withheld
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-right">
                      True-Up
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {isLoading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-muted-foreground">
                        Computing progressive annual tax liabilities...
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-4">
                        <EmptyState
                          compact
                          illustration="receipts"
                          title="No employees in this variance bucket"
                          description="Clear the histogram filter or verify active employee salary assignments."
                          className="my-0 border-0 rounded-none bg-transparent"
                        />
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const isActive = activeEmployee?.employeeId === row.employeeId;
                      const isChecked = selectedIds.includes(row.employeeId);
                      const isRefund = row.remainingVariance < -100;
                      const isShortfall = row.remainingVariance > 100;
                      return (
                        <tr
                          key={row.employeeId}
                          onClick={() => setSelectedEmpId(row.employeeId)}
                          className={`cursor-pointer transition-colors ${
                            isActive ? "bg-primary/[0.07]" : "hover:bg-muted/40"
                          }`}
                        >
                          <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={`Select ${row.employeeName}`}
                              checked={isChecked}
                              onChange={() => toggleSelectEmp(row.employeeId)}
                            />
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-foreground">{row.employeeName}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {row.employeeCode || "EMP"} · {row.departmentName}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge variant="soft" className="text-[10px] capitalize">
                              {row.taxRegime || "new"}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                            {formatCurrency(row.annualTaxLiability, currencyCode)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                            {formatCurrency(row.tdsDeductedYtd, currencyCode)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold">
                            <span
                              className={
                                isRefund
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : isShortfall
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-muted-foreground"
                              }
                            >
                              {formatCurrency(row.remainingVariance, currencyCode, { signed: true })}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Right (5 cols): Single-Employee Progressive Breakdown + Key Filing Dates */}
        <div className="lg:col-span-5 space-y-5">
          {/* Single-Employee Progressive Tax Calculation Breakdown */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Progressive Tax Calculation Breakdown"
              subtitle={
                activeEmployee
                  ? `${activeEmployee.employeeName} (${activeEmployee.employeeCode || "EMP"}) · ${activeEmployee.departmentName}`
                  : "Select an employee row to inspect calculation"
              }
              icon="ph ph-calculator"
              badge={
                activeEmployee
                  ? {
                      label: `${String(activeEmployee.taxRegime || "new").toUpperCase()} Regime`,
                      variant: "info",
                    }
                  : undefined
              }
            />

            {!activeEmployee || !progressiveBreakdown ? (
              <div className="p-4">
                <EmptyState
                  compact
                  illustration="charts"
                  title="No employee selected"
                  description="Choose an employee from the roster to trace their annual gross to final-month tax true-up."
                  className="my-0 border-0 rounded-none bg-transparent"
                />
              </div>
            ) : (
              <div>
                <PaydeskDetailRow
                  label="Projected Annual Gross Salary"
                  subtitle={`YTD actuals + remaining ${remainingMonths} mo run-rate`}
                  value={formatCurrency(progressiveBreakdown.gross, currencyCode)}
                />
                <PaydeskDetailRow
                  label="Less: Standard Deduction"
                  subtitle={
                    activeEmployee.taxRegime === "old" ? "Old Regime statutory allowance" : "New Regime Sec 115BAC"
                  }
                  value={formatCurrency(-progressiveBreakdown.standardDeduction, currencyCode, {
                    signed: true,
                  })}
                />
                {progressiveBreakdown.estimatedExemptions > 0 && (
                  <PaydeskDetailRow
                    label="Less: Verified Chapter VI-A & HRA"
                    subtitle="Section 80C, 80D, HRA exemptions"
                    value={formatCurrency(-progressiveBreakdown.estimatedExemptions, currencyCode, {
                      signed: true,
                    })}
                  />
                )}
                <PaydeskDetailRow
                  label="Net Taxable Income"
                  subtitle="Basis for progressive slab tax + 4% cess"
                  value={formatCurrency(progressiveBreakdown.taxableIncome, currencyCode)}
                  emphasis
                />
                <PaydeskDetailRow
                  label="Computed Annual Tax Liability"
                  subtitle={`Total FY ${selectedFy} ${statutory.incomeTax}`}
                  value={formatCurrency(progressiveBreakdown.annualTax, currencyCode)}
                />
                <PaydeskDetailRow
                  label="Less: YTD Tax Already Withheld"
                  subtitle="Recovered from completed payslips"
                  value={formatCurrency(-progressiveBreakdown.ytdWithheld, currencyCode, {
                    signed: true,
                  })}
                />
                <PaydeskDetailRow
                  label="Final-Period True-Up Variance"
                  subtitle={
                    progressiveBreakdown.variance < -100
                      ? "Refund credited as allowance in next payroll"
                      : progressiveBreakdown.variance > 100
                        ? `Recommended ${formatCurrency(progressiveBreakdown.monthlyTrueUp, currencyCode)}/mo over ${remainingMonths} mo`
                        : "Balanced — no adjustment needed"
                  }
                  status={
                    progressiveBreakdown.variance < -100
                      ? "ready"
                      : progressiveBreakdown.variance > 100
                        ? "warning"
                        : "ready"
                  }
                  value={formatCurrency(progressiveBreakdown.variance, currencyCode, { signed: true })}
                  emphasis
                />

                <div className="p-4 border-t border-border/70">
                  <ExplainabilityStrip
                    tone={progressiveBreakdown.variance > 100 ? "warning" : "success"}
                    compact
                    title="Payroll Variable Input Injection"
                    description="Clicking Apply Year-End True-Up posts validated refund allowances and shortfall deductions directly into Payroll Variable Inputs for your selected target run."
                  />
                </div>
              </div>
            )}
          </Card>

          {/* Key Filing Dates Timeline */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Key Year-End Filing Dates"
              subtitle={`Statutory milestones for FY ${selectedFy}`}
              icon="ph ph-calendar-star"
            />
            <div>
              {filingDatesTimeline.map((item) => (
                <PaydeskDetailRow
                  key={item.title}
                  status={item.status}
                  label={item.title}
                  subtitle={item.subtitle}
                  value={item.date}
                />
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Apply Year-End True-Up Confirmation Dialog */}
      <Dialog open={applyModalOpen} onOpenChange={setApplyModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Apply Year-End Tax True-Up</DialogTitle>
            <DialogDescription>
              Post validated {statutory.incomeTax} refunds and shortfall recoveries for{" "}
              <strong className="text-foreground">
                {selectedIds.length > 0
                  ? `${selectedIds.length} selected employee${selectedIds.length === 1 ? "" : "s"}`
                  : `all ${rows.length} active employees`}
              </strong>{" "}
              into Payroll Variable Inputs.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="trueup-month">Target Pay Month</Label>
              <select
                id="trueup-month"
                value={targetMonth}
                onChange={(e) => setTargetMonth(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="trueup-year">Target Pay Year</Label>
              <select
                id="trueup-year"
                value={targetYear}
                onChange={(e) => setTargetYear(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setApplyModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={applyMutation.isPending}
              onClick={() => applyMutation.mutate()}
            >
              {applyMutation.isPending ? "Applying..." : "Confirm & Apply True-Up"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
