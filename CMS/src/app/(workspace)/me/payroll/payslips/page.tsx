"use client";

import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { useRootPrimaryHex } from "@/components/humanizen/hz-ui";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { AnimatedApexChart } from "@/components/ui/animated-chart";
import { LiveDataTransition, Skeleton } from "@/components/ui/skeleton";
import {
  ExplainabilityStrip,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { toast } from "sonner";
import { useIndianLocale } from "@/lib/i18n/indian-locales";
import { IndianLocaleSwitcher } from "@/components/layout/IndianLocaleSwitcher";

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

const QUICK_AI_PROMPTS = [
  "Why did my income tax change this month?",
  "Explain my employer statutory contributions",
  "How were my paid days and overtime calculated?",
];

function inferCountryCode(currencyCode: string): string {
  const c = String(currencyCode || "INR").toUpperCase();
  if (c === "USD") return "US";
  if (c === "IDR") return "ID";
  if (c === "GBP") return "GB";
  if (c === "AED") return "AE";
  return "IN";
}

function formatDateShort(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" });
}

function formatDateTimeShort(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getMonthHighlight(
  slip: any,
  previousSlip?: any,
): { label: string; tone: "amber" | "emerald" } | null {
  const earnings: Array<{ name?: string; amount?: number }> = Array.isArray(slip?.breakdown?.earnings)
    ? slip.breakdown.earnings
    : [];
  const hasBonusLine = earnings.some(
    (e) =>
      Number(e?.amount || 0) > 0 &&
      /bonus|incentive|commission|variable|arrear|award|perf/i.test(String(e?.name || "")),
  );
  if (hasBonusLine) {
    return { label: "Bonus", tone: "amber" };
  }

  if (previousSlip) {
    const curGross = Number(slip?.grossSalary || slip?.breakdown?.grossPay || 0);
    const prevGross = Number(previousSlip?.grossSalary || previousSlip?.breakdown?.grossPay || 0);
    if (prevGross > 0 && curGross > prevGross * 1.03) {
      const pct = Math.round(((curGross - prevGross) / prevGross) * 100);
      return { label: `Revision +${pct}%`, tone: "emerald" };
    }
  }
  return null;
}

export default function MeEmployeePayslipsPage() {
  const { currency: workspaceCurrency, brand, tenant } = useWorkspaceSettings();
  const currencyCode = workspaceCurrency?.defaultCurrency || "INR";
  const statutory = useMemo(() => getStatutoryLabels(inferCountryCode(currencyCode)), [currencyCode]);
  const rootPrimary = useRootPrimaryHex();

  const [viewMode, setViewMode] = useState<"payslips" | "tax">("payslips");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [askText, setAskText] = useState("");
  const [downloadingFormat, setDownloadingFormat] = useState<"pdf" | "xlsx" | null>(null);
  const { t: tLocale } = useIndianLocale();
  const trackedOpensRef = useRef<Set<string>>(new Set());

  const { data: payslips = [], isLoading, isError: isSlipsErr, refetch: refetchSlips } = useQuery<any[]>({
    queryKey: ["me-payroll-payslips-ess"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/payslips");
      const raw = res?.data?.payslips || res?.payslips || res?.data || res || [];
      return Array.isArray(raw) ? raw : [];
    },
  });

  const { data: formsData } = useQuery<any>({
    queryKey: ["me-payroll-statutory-forms"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/statutory-forms");
      return res?.data || res || {};
    },
  });

  const { data: leaveBalances = [] } = useQuery<any[]>({
    queryKey: ["me-payroll-leave-balances-summary"],
    queryFn: async () => {
      const res = await api.get<
        unknown[] | { balances?: unknown[]; data?: unknown[] | { balances?: unknown[] } }
      >("/api/v1/me/leave/balance");
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.balances)) return res.balances;
      if (Array.isArray(res?.data)) return res.data;
      if (res?.data && !Array.isArray(res.data) && Array.isArray(res.data.balances)) {
        return res.data.balances;
      }
      return [];
    },
    retry: false,
    refetchOnWindowFocus: false,
  });

  const sortedHistory = useMemo(() => {
    return [...payslips]
      .sort((a, b) => {
        const yDiff = Number(b.periodYear || 0) - Number(a.periodYear || 0);
        if (yDiff !== 0) return yDiff;
        return Number(b.periodMonth || 0) - Number(a.periodMonth || 0);
      })
      .slice(0, 12);
  }, [payslips]);

  const activeSlip = useMemo(() => {
    if (sortedHistory.length === 0) return null;
    if (selectedId) {
      const found = sortedHistory.find((p) => p.id === selectedId);
      if (found) return found;
    }
    return sortedHistory[0];
  }, [sortedHistory, selectedId]);

  // Silently track payslip open when employee views a payslip
  useEffect(() => {
    const id = activeSlip?.id;
    if (!id || trackedOpensRef.current.has(id)) return;
    trackedOpensRef.current.add(id);
    paydeskApi.trackPayslipOpen(id).catch(() => {
      // Silent background telemetry
    });
  }, [activeSlip?.id]);

  // Fetch enriched Paydesk detail (employer statutory, YTD, template, delivery audit, masked bank)
  const { data: slipDetail } = useQuery<any>({
    queryKey: ["me-paydesk-payslip-detail", activeSlip?.id],
    enabled: Boolean(activeSlip?.id),
    queryFn: async () => {
      if (!activeSlip?.id) return null;
      return await paydeskApi.getPayslipDetail(activeSlip.id);
    },
    retry: false,
    refetchOnWindowFocus: false,
  });

  // Preserve Ask AI / Payroll dialog queries & mutation
  const { data: askMessages = [], refetch: refetchAsk } = useQuery<any[]>({
    queryKey: ["me-ask-payroll", activeSlip?.id],
    enabled: Boolean(askOpen && activeSlip?.id),
    queryFn: async () => {
      const res: any = await api.get(`/api/v1/figma-suite/me/payslips/${activeSlip.id}/ask`);
      return res?.messages || res?.data?.messages || [];
    },
  });

  const askMutation = useMutation({
    mutationFn: async (messageOverride?: string) => {
      const text = (messageOverride ?? askText).trim();
      if (!text || !activeSlip?.id) throw new Error("Enter a question first");
      return api.post(`/api/v1/figma-suite/me/payslips/${activeSlip.id}/ask`, {
        message: text,
        role: "employee",
      });
    },
    onSuccess: () => {
      setAskText("");
      refetchAsk();
      toast.success("Sent question to AI Payroll Assistant & Payroll team");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to send message"),
  });

  const handleDownload = async (slip: any, format: "pdf" | "xlsx") => {
    if (!slip?.id) return;
    const ext = format === "pdf" ? "pdf" : "xlsx";
    const endpoint =
      format === "pdf"
        ? `/api/v1/me/payroll/payslips/${slip.id}/download/pdf`
        : `/api/v1/me/payroll/payslips/${slip.id}/download/excel`;
    const fileName = `Payslip-${slip.periodYear || "2026"}-${String(slip.periodMonth || "01").padStart(2, "0")}.${ext}`;
    try {
      setDownloadingFormat(format);
      await api.download(endpoint, fileName);
      toast.success(`Payslip ${format.toUpperCase()} downloaded`);
    } catch (err: any) {
      toast.error(err?.message || `Failed to download payslip ${format.toUpperCase()}`);
    } finally {
      setDownloadingFormat(null);
    }
  };

  // Itemized earnings & deductions derived safely from breakdown or aggregate fields
  const earningsLines = useMemo(() => {
    if (!activeSlip) return [];
    const bd = activeSlip.breakdown;
    const lines: Array<{ name: string; amount: number; highlight?: boolean }> = [];
    const basic = Number(bd?.basicSalary ?? activeSlip.basicSalary ?? 0);
    if (basic > 0) lines.push({ name: "Basic Salary", amount: basic });

    if (Array.isArray(bd?.earnings) && bd.earnings.length > 0) {
      for (const item of bd.earnings) {
        if (Number(item?.amount || 0) !== 0) {
          lines.push({ name: item.name || "Allowance", amount: Number(item.amount || 0) });
        }
      }
    } else {
      const residual = Math.max(0, Number(activeSlip.grossSalary || 0) - basic);
      if (residual > 0) lines.push({ name: "Allowances & Variable Pay", amount: residual });
    }

    if (Number(bd?.overtimeEarnings || 0) > 0) {
      lines.push({
        name: `Overtime (${Number(bd?.attendance?.overtimeHours || 0).toFixed(1)} hrs)`,
        amount: Number(bd.overtimeEarnings),
        highlight: true,
      });
    }
    return lines;
  }, [activeSlip]);

  const deductionLines = useMemo(() => {
    if (!activeSlip) return [];
    const bd = activeSlip.breakdown;
    const lines: Array<{ name: string; amount: number }> = [];
    if (Number(bd?.lopDeduction || 0) > 0) {
      lines.push({
        name: `Loss of Pay (${Number(bd?.attendance?.lopDays || 0).toFixed(1)}d)`,
        amount: Number(bd.lopDeduction),
      });
    }
    if (Array.isArray(bd?.deductions) && bd.deductions.length > 0) {
      for (const item of bd.deductions) {
        if (Number(item?.amount || 0) !== 0) {
          lines.push({ name: item.name || "Deduction", amount: Number(item.amount || 0) });
        }
      }
    } else {
      const tds = Number(activeSlip.tds || activeSlip.taxDeduction || 0);
      const other = Math.max(0, Number(activeSlip.deductions || 0) - tds);
      if (tds > 0) lines.push({ name: `${statutory.incomeTax} Withholding`, amount: tds });
      if (other > 0) lines.push({ name: `${statutory.pension} / Statutory Deductions`, amount: other });
    }
    return lines;
  }, [activeSlip, statutory]);

  // YTD summary (prefer backend FY YTD from detail, fallback to local sum of payslips)
  const ytdSummary = useMemo(() => {
    if (slipDetail?.ytd) {
      return {
        gross: Number(slipDetail.ytd.gross || 0),
        tds: Number(slipDetail.ytd.tds || 0),
        pf: Number(slipDetail.ytd.epf || 0),
        net: Number(slipDetail.ytd.net || 0),
        fy: slipDetail.financialYear || "",
      };
    }
    const totals = payslips.reduce(
      (acc, p) => {
        const bdDed: Array<{ name?: string; amount?: number }> = Array.isArray(p?.breakdown?.deductions)
          ? p.breakdown.deductions
          : [];
        const tdsFromBd = bdDed
          .filter((d) => /tds|tax|pph|paye/i.test(String(d.name || "")))
          .reduce((s, d) => s + Number(d.amount || 0), 0);
        const pfFromBd = bdDed
          .filter((d) => /pf|epf|bpjs|fica|nic|pension/i.test(String(d.name || "")))
          .reduce((s, d) => s + Number(d.amount || 0), 0);

        acc.gross += Number(p.grossSalary || p.basicSalary || 0);
        acc.tds += tdsFromBd || Number(p.tds || p.taxDeduction || 0);
        acc.pf += pfFromBd;
        acc.net += Number(p.netSalary || 0);
        return acc;
      },
      { gross: 0, tds: 0, pf: 0, net: 0 },
    );
    return { ...totals, fy: activeSlip?.periodYear ? `${activeSlip.periodYear}` : "" };
  }, [slipDetail, payslips, activeSlip?.periodYear]);

  // Donut split data for Right Take-Home card
  const splitChartData = useMemo(() => {
    if (!activeSlip) return [1, 0, 0];
    const net = Math.max(0, Number(activeSlip.netSalary || 0));
    const bdDed: Array<{ name?: string; amount?: number }> = Array.isArray(activeSlip?.breakdown?.deductions)
      ? activeSlip.breakdown.deductions
      : [];
    const taxFromBd = bdDed
      .filter((d) => /tds|income tax|pph|paye/i.test(String(d.name || "")))
      .reduce((s, d) => s + Number(d.amount || 0), 0);
    const tax = taxFromBd || Number(activeSlip.tds || activeSlip.taxDeduction || 0);
    const statutoryDed = Math.max(0, Number(activeSlip.deductions || 0) - tax);
    return [net, statutoryDed, tax];
  }, [activeSlip]);

  const template = slipDetail?.template || {};
  const accentColor = template?.accentColor || rootPrimary || "var(--primary)";
  const companyName =
    slipDetail?.company?.legalName || brand?.companyName || tenant?.name || "Master HRMS";
  const companyLogo = template?.logoUrl || brand?.logoLight || null;

  const employerStat = slipDetail?.employerStatutory || null;
  const employerPension = Number(employerStat?.epf || 0) + Number(employerStat?.eps || 0);
  const employerHealth = Number(employerStat?.esiEmployer || 0);
  const employerGratuity = Number(employerStat?.gratuityAccrual || 0) + Number(employerStat?.edli || 0);
  const employerTotal = Number(employerStat?.totalEmployerCost || 0);

  const latestDeliveryLog = Array.isArray(slipDetail?.deliveryAudit) ? slipDetail.deliveryAudit[0] : null;
  const creditedBankText =
    slipDetail?.employee?.bankName && slipDetail?.employee?.bankAccountMasked
      ? `${slipDetail.employee.bankName} · ${slipDetail.employee.bankAccountMasked}`
      : slipDetail?.employee?.bankAccountMasked ||
        slipDetail?.employee?.bankName ||
        "Verified Salary Account";
  const emailedTimestamp =
    latestDeliveryLog?.sentAt || activeSlip?.emailSentAt || activeSlip?.publishedAt || activeSlip?.generatedOn;
  const downloadCount = Number(
    slipDetail?.payslip?.downloadCount ?? activeSlip?.downloadCount ?? (activeSlip?.displayStatus === "downloaded" ? 1 : 0),
  );
  const activePeriodLabel = activeSlip
    ? `${FULL_MONTHS[Math.max(0, Math.min(11, Number(activeSlip.periodMonth || 1) - 1))]} ${activeSlip.periodYear}`
    : "No Published Payslip";

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {isSlipsErr && <MeQueryErrorBanner message="Unable to load payslips." onRetry={() => void refetchSlips()} />}
      {/* Header */}
      <PageHeader
        title={tLocale("payslip.title", "My Payslips & Tax Center")}
        description="Inspect itemized earnings, employer contributions, YTD totals, delivery security audit, or ask AI about your payslip."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <IndianLocaleSwitcher />
            <div className="inline-flex rounded-lg border border-border/80 bg-muted/40 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("payslips")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === "payslips"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Payslips ({sortedHistory.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("tax")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === "tax"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Statutory &amp; Tax Forms
              </button>
            </div>

            {activeSlip && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setAskOpen(true)}
                  className="h-9 gap-1.5"
                >
                  <i aria-hidden="true" className="ph ph-chats-circle text-base text-primary" />
                  <span>Ask AI about payslip</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={downloadingFormat === "pdf"}
                  onClick={() => handleDownload(activeSlip, "pdf")}
                  className="h-9 gap-1.5"
                >
                  {downloadingFormat === "pdf" ? (
                    <i
                      aria-hidden="true"
                      className="ph ph-spinner-gap animate-spin text-base"
                    />
                  ) : (
                    <PdfIcon className="size-4" />
                  )}
                  <span>{downloadingFormat === "pdf" ? "Downloading..." : "Download PDF"}</span>
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* VIEW 1: PAYDESK 06b 3-COLUMN EMPLOYEE PAYSLIP WORKSPACE */}
      {viewMode === "payslips" && (
        <LiveDataTransition
          isLoading={isLoading}
          skeleton={
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <Skeleton className="xl:col-span-3 h-96 rounded-xl" />
              <Skeleton className="xl:col-span-6 h-96 rounded-xl" />
              <Skeleton className="xl:col-span-3 h-96 rounded-xl" />
            </div>
          }
        >
          {!activeSlip ? (
            <EmptyState
              illustration="receipts"
              title="No published payslips yet"
              description="Once HR finalizes and publishes your monthly payroll run, your itemized payslips, YTD summary, and PDF downloads will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN: 12-Month Payslip History Strip */}
              <Card className="xl:col-span-3 border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
                <PaydeskCardHeader
                  title="12-Month History"
                  subtitle="Select a pay period to inspect"
                  icon="ph ph-clock-counter-clockwise"
                  badge={{ label: `${sortedHistory.length} slips`, variant: "soft" }}
                />
                <div className="divide-y divide-border/60 max-h-[680px] overflow-y-auto">
                  {sortedHistory.map((slip, idx) => {
                    const isSelected = slip.id === activeSlip.id;
                    const prevSlip = sortedHistory[idx + 1];
                    const highlight = getMonthHighlight(slip, prevSlip);
                    const monthShort =
                      SHORT_MONTHS[Math.max(0, Math.min(11, Number(slip.periodMonth || 1) - 1))];

                    return (
                      <button
                        key={slip.id}
                        type="button"
                        onClick={() => setSelectedId(slip.id)}
                        className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                          isSelected
                            ? "bg-primary/[0.08] border-l-[3px] border-l-primary"
                            : "hover:bg-muted/40 border-l-[3px] border-l-transparent"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-xs font-semibold ${
                                isSelected ? "text-primary" : "text-foreground"
                              }`}
                            >
                              {monthShort} {slip.periodYear}
                            </span>
                            {highlight && (
                              <Badge
                                variant={highlight.tone === "amber" ? "warning" : "success"}
                                className="text-[10px] px-1.5 py-0"
                              >
                                {highlight.label}
                              </Badge>
                            )}
                          </div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                            Paid {formatDateShort(slip.payDate || slip.publishedAt)}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-xs font-bold tabular-nums text-foreground">
                            {formatCurrency(slip.netSalary, currencyCode)}
                          </div>
                          <div className="text-[10px] text-muted-foreground capitalize">
                            {slip.displayStatus === "downloaded" ? "Downloaded" : "Published"}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>

              {/* CENTER COLUMN: Formatted Itemized Payslip */}
              <Card className="xl:col-span-6 border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
                {/* Brand Accent Bar */}
                <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />

                {/* Company & Period Header */}
                <div className="p-5 border-b border-border/75 flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="size-11 shrink-0 rounded-xl border bg-background flex items-center justify-center overflow-hidden"
                      style={{ borderColor: `color-mix(in srgb, ${accentColor} 28%, transparent)` }}
                    >
                      {companyLogo ? (
                        <img
                          src={companyLogo}
                          alt={companyName}
                          className="h-full w-full object-contain p-1.5"
                        />
                      ) : (
                        <span className="text-xs font-bold" style={{ color: accentColor }}>
                          {companyName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-foreground truncate">{companyName}</h2>
                      <p className="text-xs text-muted-foreground">
                        Itemized Payslip · {activePeriodLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge variant="success">Published</Badge>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={downloadingFormat === "xlsx"}
                      onClick={() => handleDownload(activeSlip, "xlsx")}
                      className="gap-1"
                    >
                      <ExcelIcon className="size-3.5" />
                      <span>Excel</span>
                    </Button>
                  </div>
                </div>

                <CardContent className="p-5 space-y-5">
                  {/* Top 3 Totals Banner */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl border border-border/80 bg-muted/20">
                      <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                        Gross Earnings
                      </p>
                      <p className="text-lg font-bold tabular-nums text-foreground mt-1">
                        {formatCurrency(
                          activeSlip.breakdown?.grossPay ?? activeSlip.grossSalary ?? activeSlip.basicSalary,
                          currencyCode,
                        )}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-border/80 bg-muted/20">
                      <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                        Total Deductions
                      </p>
                      <p className="text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                        −{formatCurrency(activeSlip.breakdown?.totalDeductions ?? activeSlip.deductions, currencyCode)}
                      </p>
                    </div>
                    <div
                      className="p-3.5 rounded-xl border"
                      style={{
                        borderColor: `color-mix(in srgb, ${accentColor} 28%, transparent)`,
                        backgroundColor: `color-mix(in srgb, ${accentColor} 10%, transparent)`,
                      }}
                    >
                      <p
                        className="text-[11px] uppercase tracking-wider font-bold"
                        style={{ color: accentColor }}
                      >
                        Net Take-Home
                      </p>
                      <p className="text-lg font-bold tabular-nums mt-1" style={{ color: accentColor }}>
                        {formatCurrency(activeSlip.breakdown?.netPay ?? activeSlip.netSalary, currencyCode)}
                      </p>
                    </div>
                  </div>

                  {/* Itemized Earnings & Deductions */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-border/75 overflow-hidden">
                      <div className="px-3.5 py-2 bg-emerald-500/[0.08] border-b border-border/70 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        <span>Earnings</span>
                        <span>Amount</span>
                      </div>
                      <div className="divide-y divide-border/60 text-xs">
                        {earningsLines.map((line, idx) => (
                          <div
                            key={`${line.name}-${idx}`}
                            className={`px-3.5 py-2 flex items-center justify-between gap-2 ${
                              line.highlight ? "bg-emerald-500/[0.04]" : ""
                            }`}
                          >
                            <span className="text-muted-foreground">{line.name}</span>
                            <span className="font-semibold tabular-nums text-foreground">
                              {formatCurrency(line.amount, currencyCode)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-border/75 overflow-hidden">
                      <div className="px-3.5 py-2 bg-rose-500/[0.08] border-b border-border/70 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                        <span>Deductions &amp; Tax</span>
                        <span>Amount</span>
                      </div>
                      <div className="divide-y divide-border/60 text-xs">
                        {deductionLines.length === 0 ? (
                          <div className="px-3.5 py-4 text-center text-muted-foreground">
                            No deductions this pay period
                          </div>
                        ) : (
                          deductionLines.map((line, idx) => (
                            <div
                              key={`${line.name}-${idx}`}
                              className="px-3.5 py-2 flex items-center justify-between gap-2"
                            >
                              <span className="text-muted-foreground">{line.name}</span>
                              <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                                −{formatCurrency(line.amount, currencyCode)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Employer Statutory Disclosure */}
                  {template?.showEmployerStatutory !== false && (
                    <div className="rounded-xl border border-border/75 bg-muted/20 overflow-hidden">
                      <div className="px-3.5 py-2 border-b border-border/60 flex items-center justify-between">
                        <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <i aria-hidden="true" className="ph ph-buildings text-primary text-sm" />
                          <span>Employer Statutory Disclosure</span>
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          Paid by company
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border/60 text-xs">
                        <div className="p-3">
                          <span className="text-[10px] uppercase text-muted-foreground block">
                            Employer {statutory.pension}
                          </span>
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatCurrency(employerPension, currencyCode)}
                          </span>
                        </div>
                        <div className="p-3">
                          <span className="text-[10px] uppercase text-muted-foreground block">
                            Employer {statutory.healthInsurance}
                          </span>
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatCurrency(employerHealth, currencyCode)}
                          </span>
                        </div>
                        <div className="p-3">
                          <span className="text-[10px] uppercase text-muted-foreground block">
                            Gratuity / EDLI
                          </span>
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatCurrency(employerGratuity, currencyCode)}
                          </span>
                        </div>
                        <div className="p-3 bg-muted/30">
                          <span className="text-[10px] uppercase text-muted-foreground block">
                            Total Employer Cost
                          </span>
                          <span className="font-bold tabular-nums text-primary">
                            {formatCurrency(employerTotal, currencyCode)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Gross / Tax / PF YTD Strip */}
                  {template?.showYtdTotals !== false && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-foreground">
                          Year-to-Date Summary
                        </span>
                        {ytdSummary.fy && (
                          <span className="text-[11px] font-mono text-muted-foreground">
                            FY {ytdSummary.fy}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="rounded-lg border border-border/75 bg-muted/20 p-2.5">
                          <span className="text-[10px] uppercase text-muted-foreground block">Gross YTD</span>
                          <span className="font-bold tabular-nums text-foreground">
                            {formatCurrency(ytdSummary.gross, currencyCode)}
                          </span>
                        </div>
                        <div className="rounded-lg border border-border/75 bg-muted/20 p-2.5">
                          <span className="text-[10px] uppercase text-muted-foreground block">
                            {statutory.incomeTax} YTD
                          </span>
                          <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">
                            {formatCurrency(ytdSummary.tds, currencyCode)}
                          </span>
                        </div>
                        <div className="rounded-lg border border-border/75 bg-muted/20 p-2.5">
                          <span className="text-[10px] uppercase text-muted-foreground block">
                            {statutory.pension} YTD
                          </span>
                          <span className="font-bold tabular-nums text-foreground">
                            {formatCurrency(ytdSummary.pf, currencyCode)}
                          </span>
                        </div>
                        <div className="rounded-lg border border-border/75 bg-muted/20 p-2.5">
                          <span className="text-[10px] uppercase text-muted-foreground block">Net YTD</span>
                          <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(ytdSummary.net, currencyCode)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Leave Balance & Attendance Strip */}
                  {template?.showLeaveBalance !== false && (
                    <div className="rounded-xl border border-border/75 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 font-semibold text-foreground">
                        <i aria-hidden="true" className="ph ph-calendar-check text-primary text-sm" />
                        <span>Leave &amp; Attendance Balance</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                        {leaveBalances.length > 0 ? (
                          leaveBalances.slice(0, 3).map((lb: any, idx: number) => (
                            <Badge key={lb.id || lb.leaveType || idx} variant="soft" className="text-[11px]">
                              {lb.leaveTypeName || lb.leaveType?.name || lb.name || "Leave"}:{" "}
                              {Number(lb.remaining ?? lb.balance ?? lb.availableDays ?? 0).toFixed(1)}d
                            </Badge>
                          ))
                        ) : (
                          <>
                            <Badge variant="success" className="text-[11px]">
                              Paid Days: {Number(activeSlip.breakdown?.attendance?.effectivePaidDays ?? 0).toFixed(1)}
                            </Badge>
                            <Badge variant="info" className="text-[11px]">
                              Paid Leave: {Number(activeSlip.breakdown?.attendance?.paidLeave ?? 0).toFixed(1)}d
                            </Badge>
                            <Badge variant="warning" className="text-[11px]">
                              LOP: {Number(activeSlip.breakdown?.attendance?.lopDays ?? 0).toFixed(1)}d
                            </Badge>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* HR Note */}
                  {template?.showHrNote !== false && (template?.hrNoteText || brand?.footerText) && (
                    <div
                      className="rounded-xl border border-l-[3px] bg-muted/25 px-4 py-3 text-xs"
                      style={{ borderLeftColor: accentColor }}
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-0.5">
                        Note from People Team
                      </div>
                      <p className="text-foreground leading-relaxed">
                        {template?.hrNoteText ||
                          `Thank you for your contributions at ${companyName}. Contact Payroll Support for any clarifications.`}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* RIGHT COLUMN: Take-Home Pay & Delivery Audit Card */}
              <div className="xl:col-span-3 space-y-5">
                {/* Take-Home Split Card */}
                <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
                  <PaydeskCardHeader
                    title="Take-Home Split"
                    subtitle={`YTD Net: ${formatCurrency(ytdSummary.net, currencyCode)}`}
                    icon="ph ph-chart-donut"
                  />
                  <CardContent className="p-4">
                    <AnimatedApexChart
                      type="donut"
                      height={210}
                      options={{
                        chart: { type: "donut", fontFamily: "inherit", toolbar: { show: false } },
                        labels: ["Net Take-Home", `${statutory.pension} / Statutory`, `${statutory.incomeTax}`],
                        colors: [accentColor, "#f59e0b", "#e11d48"],
                        legend: { position: "bottom", fontSize: "11px" },
                        dataLabels: { enabled: false },
                      }}
                      series={splitChartData.some((n) => n > 0) ? splitChartData : [1, 0, 0]}
                    />
                  </CardContent>
                </Card>

                {/* Delivery Audit & Bank Credit Card */}
                <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
                  <PaydeskCardHeader
                    title="Delivery & Payout Audit"
                    subtitle="Deposit trace & document security"
                    icon="ph ph-shield-check"
                  />
                  <div className="divide-y divide-border/60">
                    <PaydeskDetailRow
                      label="Credited Account"
                      subtitle={slipDetail?.employee?.bankIfsc || "Direct bank credit"}
                      value={creditedBankText}
                      className="px-4 py-2.5"
                    />
                    <PaydeskDetailRow
                      label="Emailed / Published"
                      value={formatDateTimeShort(emailedTimestamp)}
                      className="px-4 py-2.5"
                    />
                    <PaydeskDetailRow
                      label="Download Status"
                      chip={
                        <PaydeskStatusDot
                          status={downloadCount > 0 ? "ready" : "warning"}
                          label={
                            downloadCount > 0
                              ? `Downloaded (${downloadCount})`
                              : "Not downloaded yet"
                          }
                        />
                      }
                      className="px-4 py-2.5"
                    />
                  </div>
                  <div className="p-4 space-y-3 border-t border-border/60">
                    <ExplainabilityStrip
                      compact
                      tone="info"
                      icon="ph ph-lock-key"
                      title="PDF Password Hint"
                      description="Protected PDFs unlock using your Date of Birth in DDMMYYYY format."
                    />
                    <div className="grid grid-cols-1 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={downloadingFormat === "pdf"}
                        onClick={() => handleDownload(activeSlip, "pdf")}
                        className="w-full gap-1.5"
                      >
                        <PdfIcon className="size-4" />
                        <span>Download PDF Stub</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="soft"
                        onClick={() => setAskOpen(true)}
                        className="w-full gap-1.5"
                      >
                        <i aria-hidden="true" className="ph ph-chats-circle text-sm" />
                        <span>Ask AI about payslip</span>
                      </Button>
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          )}
        </LiveDataTransition>
      )}

      {/* VIEW 2: STATUTORY & TAX CERTIFICATES (Preserved) */}
      {viewMode === "tax" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Card className="border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <i aria-hidden="true" className="ph ph-shield-check text-primary text-lg" />
                <span>Employee Tax Profile</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Masked statutory identity details linked to annual tax filings.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Employee Name</span>
                <span className="font-semibold text-foreground">{formsData?.employeeInfo?.name || "—"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Employee Code</span>
                <span className="font-semibold text-foreground">{formsData?.employeeInfo?.code || "—"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">{statutory.taxIdLabel} (Masked)</span>
                <span className="font-mono font-semibold text-foreground">
                  {formsData?.employeeInfo?.pan || "Not provided"}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground">{statutory.socialSecurityIdLabel}</span>
                <span className="font-mono font-semibold text-foreground">
                  {formsData?.employeeInfo?.uan || "Not provided"}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <i aria-hidden="true" className="ph ph-file-text text-primary text-lg" />
                <span>Downloadable Tax Certificates</span>
              </CardTitle>
              <CardDescription className="text-xs">
                {statutory.annualCertificate} &amp; statutory declarations generated from verified payroll data.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(formsData?.availableForms || []).length === 0 ? (
                <EmptyState
                  compact
                  illustration="contracts"
                  title="No statutory forms issued yet"
                  description="Annual tax certificates and declarations will appear here once published."
                />
              ) : (
                (formsData?.availableForms || []).map((f: any) => (
                  <div
                    key={f.code}
                    className="flex items-center justify-between p-3 rounded-lg border border-border/75"
                  >
                    <div>
                      <p className="text-xs font-semibold text-foreground">{f.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {f.year ? `Assessment ${f.year}` : "Statutory filing"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() =>
                        api.download(`/api/v1/me/payroll/statutory-forms/${f.code}/download`, `${f.code}.pdf`)
                      }
                      className="gap-1"
                    >
                      <PdfIcon className="size-3.5" />
                      <span>PDF</span>
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ASK AI / PAYROLL ABOUT THIS PAYSLIP DIALOG (Preserved & Enhanced) */}
      <Dialog open={askOpen} onOpenChange={setAskOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <i aria-hidden="true" className="ph ph-chats-circle text-primary text-lg" />
              <span>Ask AI about this Payslip</span>
            </DialogTitle>
            <DialogDescription>
              Ask a question about deductions, overtime, employer contributions, or tax withholding on{" "}
              {activePeriodLabel}.
            </DialogDescription>
          </DialogHeader>

          {/* Suggested Prompts */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_AI_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={askMutation.isPending}
                onClick={() => askMutation.mutate(prompt)}
                className="text-[11px] px-2.5 py-1 rounded-full border border-border/80 bg-muted/40 text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto py-2">
            {askMessages.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                No questions yet. Pick a suggested prompt or type your query below.
              </p>
            ) : (
              askMessages.map((m: any) => (
                <div key={m.id} className="p-2.5 rounded-lg border border-border/75 bg-muted/30 text-xs">
                  <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                    <span className="font-semibold text-foreground">{m.sender}</span>
                    <span>{new Date(m.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-foreground leading-relaxed">{m.message}</p>
                </div>
              ))
            )}
          </div>

          <div className="flex gap-2">
            <Input
              value={askText}
              onChange={(e) => setAskText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && askText.trim() && !askMutation.isPending) {
                  askMutation.mutate(undefined);
                }
              }}
              placeholder="e.g., Why did tax withholding increase this month?"
              className="text-xs"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => askMutation.mutate(undefined)}
              disabled={!askText.trim() || askMutation.isPending}
              aria-label="Send payslip question"
            >
              <i
                aria-hidden="true"
                className={
                  askMutation.isPending ? "ph ph-spinner-gap animate-spin text-sm" : "ph ph-paper-plane-right text-sm"
                }
              />
            </Button>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setAskOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
