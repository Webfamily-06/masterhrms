"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { BankDisbursementWorkspace } from "@/components/payroll/bank-disbursement-workspace";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  PaydeskKpiTile,
  PayRunStageBar,
  SankeyFlowCard,
  PaydeskCardHeader,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
  type SankeyDestination,
  type SankeyNodeTone,
} from "@/components/payroll-ui";

const BANK_META: Record<string, { label: string; cutoff: string; rail: string; tone: SankeyNodeTone }> = {
  HDFC: { label: "HDFC Bank Corporate", cutoff: "Cut-off 14:00 · Enet CSV", rail: "NEFT / IMPS", tone: "primary" },
  ICICI: { label: "ICICI Corporate CIB", cutoff: "Cut-off 14:30 · CIB Caret", rail: "NEFT / IMPS", tone: "sky" },
  SBIN: { label: "State Bank of India", cutoff: "Cut-off 15:00 · CMP Flat", rail: "NEFT / RTGS", tone: "success" },
  SBI: { label: "State Bank of India", cutoff: "Cut-off 15:00 · CMP Flat", rail: "NEFT / RTGS", tone: "success" },
  UTIB: { label: "Axis Bank Corporate", cutoff: "Cut-off 14:00 · Bulk NEFT", rail: "NEFT", tone: "violet" },
  KKBK: { label: "Kotak Mahindra Bank", cutoff: "Cut-off 14:00 · CMS", rail: "NEFT", tone: "amber" },
};

function getBankMeta(code: string) {
  const key = String(code || "").toUpperCase();
  return (
    BANK_META[key] || {
      label: key ? `${key} Corporate Bank` : "Corporate Bank",
      cutoff: "Cut-off 14:00 · Standard Batch",
      rail: "NEFT / IMPS",
      tone: "primary" as SankeyNodeTone,
    }
  );
}

function PayrollDisbursementsContent() {
  const searchParams = useSearchParams();
  const runIdParam = searchParams?.get("runId") || undefined;
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  const [activeTab, setActiveTab] = useState<string>("overview");

  const { data: overview, isLoading } = useQuery<any>({
    queryKey: ["paydesk-disbursement-overview", runIdParam || "latest"],
    queryFn: () => paydeskApi.getDisbursementOverview(runIdParam),
    refetchOnWindowFocus: false,
  });

  const { data: preApproval } = useQuery<any>({
    queryKey: ["paydesk-pre-approval", runIdParam || "latest"],
    queryFn: () => paydeskApi.getPreApprovalSummary(runIdParam || "latest"),
    refetchOnWindowFocus: false,
  });

  const { data: routePreview } = useQuery<any>({
    queryKey: ["paydesk-route-preview-overview", runIdParam || "latest"],
    queryFn: () => paydeskApi.previewRouting(runIdParam ? { payrollRunId: runIdParam } : {}),
    refetchOnWindowFocus: false,
  });

  const { data: runsRaw } = useQuery<any>({
    queryKey: ["hr-payroll-runs-for-disbursement"],
    queryFn: async () => {
      const res = await api.get("/api/v1/hr/payroll/runs");
      return res?.data ?? res ?? {};
    },
    refetchOnWindowFocus: false,
  });

  // Normalize runs so BankDisbursementWorkspace receives expected snake_case fields
  const normalizedRuns = useMemo(() => {
    const rawList = Array.isArray(runsRaw?.runs)
      ? runsRaw.runs
      : Array.isArray(runsRaw)
        ? runsRaw
        : [];
    return rawList.map((r: any) => ({
      ...r,
      period_month: r.period_month ?? r.periodMonth,
      period_year: r.period_year ?? r.periodYear,
      total_net: r.total_net ?? r.netPay ?? r.totalNet ?? 0,
      payslips_count: r.payslips_count ?? r.employeeCount ?? 0,
      approval_status: String(
        r.approval_status ?? r.approvalStatus ?? r.displayStatus ?? r.status ?? "draft",
      ).toLowerCase(),
      status: String(r.status ?? r.displayStatus ?? "draft").toLowerCase(),
    }));
  }, [runsRaw]);

  const accounts: any[] = Array.isArray(overview?.accounts) ? overview.accounts : [];
  const scheduleTimeline: any[] = Array.isArray(overview?.scheduleTimeline)
    ? overview.scheduleTimeline
    : [];
  const bankSplits: any[] = Array.isArray(overview?.bankSplits) ? overview.bankSplits : [];
  const railSplits: any[] = Array.isArray(overview?.railSplits) ? overview.railSplits : [];

  const primaryAccount = accounts[0] || null;
  const totalBalance = accounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const blockedCount = Number(preApproval?.blockedTransfers?.count || 0);
  const totalTransfers =
    Number(routePreview?.totalBeneficiaries || 0) ||
    scheduleTimeline.reduce((s, b) => s + Number(b.beneficiaries || 0), 0) ||
    Number(preApproval?.run?.employeeCount || 0);
  const validatedTransfers = Math.max(0, totalTransfers - blockedCount);
  const transferFees = Number(routePreview?.totalFees || 0);
  const estimatedSavings = Number(routePreview?.estimatedSavings || 0);

  const totalDisbursementOutflow =
    Number(routePreview?.totalAmount || 0) ||
    Number(preApproval?.funding?.requiredNet || 0) ||
    scheduleTimeline.reduce((s, b) => s + Number(b.amount || 0), 0);

  const balanceAfterRun = Math.max(0, totalBalance - totalDisbursementOutflow);

  // Build Sankey destinations from real bankSplits, batches, or railSplits
  const sankeyDestinations: SankeyDestination[] = useMemo(() => {
    const toneCycle: SankeyNodeTone[] = ["primary", "sky", "success", "violet", "amber"];
    if (bankSplits.length > 0) {
      return bankSplits.map((bs, idx) => {
        const meta = getBankMeta(bs.bank);
        return {
          id: `bank-${bs.bank}-${idx}`,
          bankName: meta.label,
          amount: Number(bs.amount || 0),
          transferCount: Number(bs.count || 0),
          blockedCount: idx === 0 && blockedCount > 0 ? blockedCount : 0,
          blockedReason:
            idx === 0 && blockedCount > 0
              ? "Missing beneficiary bank account or IFSC"
              : undefined,
          rail: meta.rail,
          tone: meta.tone || toneCycle[idx % toneCycle.length],
        };
      });
    }
    if (scheduleTimeline.length > 0) {
      return scheduleTimeline.slice(0, 4).map((b, idx) => {
        const meta = getBankMeta(b.bankCode);
        return {
          id: b.id,
          bankName: `${meta.label} (${b.batchReference})`,
          amount: Number(b.amount || 0),
          transferCount: Number(b.beneficiaries || 0),
          rail: meta.rail,
          tone: meta.tone || toneCycle[idx % toneCycle.length],
        };
      });
    }
    if (railSplits.length > 0) {
      return railSplits.map((r, idx) => ({
        id: `rail-${r.rail}`,
        bankName: `${r.rail} Settlement Rail`,
        amount: Number(r.amount || 0),
        transferCount: Number(r.count || 0),
        rail: r.rail,
        tone: toneCycle[idx % toneCycle.length],
      }));
    }
    return [
      {
        id: "employees-net",
        bankName: "Employee Salary Transfers",
        amount: totalDisbursementOutflow,
        transferCount: validatedTransfers,
        blockedCount,
        rail: "Smart Routed",
        tone: "primary",
      },
    ];
  }, [bankSplits, scheduleTimeline, railSplits, blockedCount, totalDisbursementOutflow, validatedTransfers]);

  const disbursementScheduleSteps = [
    {
      time: "07:00",
      title: "Bank files generated",
      detail: "Corporate CSV / CIB files compiled & PKCS#7 signed",
      done: scheduleTimeline.length > 0,
      icon: <ExcelIcon className="size-3.5" />,
    },
    {
      time: "09:30",
      title: "Payments sent",
      detail: "Multi-bank payout batches transmitted via smart routing",
      done: scheduleTimeline.some((b) => ["generated", "disbursed"].includes(String(b.status).toLowerCase())),
      icon: "ph ph-paper-plane-tilt",
    },
    {
      time: "14:00",
      title: "Same-day rail cut-offs",
      detail: "NEFT / RTGS batch clearing window (IMPS remains 24/7)",
      done: scheduleTimeline.some((b) => String(b.status).toLowerCase() === "disbursed"),
      icon: "ph ph-clock-countdown",
    },
    {
      time: "17:00",
      title: "Payslips emailed",
      detail: "Automated PDF payslips & settlement confirmations sent",
      done: false,
      icon: "ph ph-envelope-simple",
    },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Bulk Payment & Disbursements"
        description="Orchestrate multi-bank salary batches, inspect real-time treasury flow, and track live UTR settlement."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="soft" className="h-9 gap-1.5">
              <Link href="/hr/payroll/disbursements/routing">
                <i className="ph ph-shuffle text-sm" />
                <span>Smart Routing</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/contractors">
                <i className="ph ph-briefcase text-sm" />
                <span>Contractor Payments</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/bank-accounts">
                <i className="ph ph-bank text-sm" />
                <span>Bank Accounts</span>
              </Link>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="pay"
        statusText={
          scheduleTimeline.length > 0
            ? `${scheduleTimeline.length} bank batch${scheduleTimeline.length === 1 ? "" : "es"} active`
            : "Ready to generate bank files"
        }
      />

      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Transfers"
          value={totalTransfers}
          icon="ph ph-arrows-left-right"
          isLoading={isLoading}
          benchmark={`Total outflow ${formatCompactCurrency(totalDisbursementOutflow, currency)}`}
        />
        <PaydeskKpiTile
          label="Validated"
          value={`${validatedTransfers} / ${totalTransfers}`}
          delta={
            blockedCount > 0
              ? { value: `${blockedCount} blocked`, tone: "danger" }
              : { value: "100% ready", tone: "success" }
          }
          icon="ph ph-check-circle"
          isLoading={isLoading}
          progress={{
            percent: totalTransfers > 0 ? Math.round((validatedTransfers / totalTransfers) * 100) : 100,
            tone: blockedCount > 0 ? "amber" : "success",
          }}
        />
        <PaydeskKpiTile
          label="Transfer Fees"
          value={formatCurrency(transferFees, currency)}
          delta={
            estimatedSavings > 0
              ? {
                  value: `Save ${formatCompactCurrency(estimatedSavings, currency)}`,
                  tone: "success",
                }
              : undefined
          }
          icon="ph ph-lightning"
          isLoading={isLoading}
          benchmark="Smart-routed across NEFT / IMPS / RTGS"
          href="/hr/payroll/disbursements/routing"
        />
        <PaydeskKpiTile
          label="Balance After Run"
          value={formatCompactCurrency(balanceAfterRun, currency)}
          icon="ph ph-vault"
          isLoading={isLoading}
          benchmark={
            totalBalance > 0
              ? `Opening balance ${formatCompactCurrency(totalBalance, currency)}`
              : "Connect funding account in Bank Accounts"
          }
          href="/hr/payroll/bank-accounts"
        />
      </div>

      {/* Inline Tabs: Overview & Flow vs Full Bank Batch Console */}
      <Tabs sidebarMenu={false} value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="overview" className="gap-1.5">
              <i className="ph ph-flow-arrow text-sm" />
              <span>Disbursement Overview &amp; Flow</span>
            </TabsTrigger>
            <TabsTrigger value="console" className="gap-1.5">
              <i className="ph ph-bank text-sm" />
              <span>Bank Batch Management ({scheduleTimeline.length})</span>
            </TabsTrigger>
          </TabsList>

          {scheduleTimeline[0]?.id && (
            <Button asChild size="sm" variant="primary" className="gap-1.5">
              <Link href={`/hr/payroll/disbursements/${scheduleTimeline[0].id}/tracking`}>
                <i className="ph ph-radar text-sm" />
                <span>Live Tracking ({scheduleTimeline[0].batchReference}) →</span>
              </Link>
            </Button>
          )}
        </div>

        <TabsContent value="overview" className="space-y-6 mt-0">
          {/* Multi-Bank Batch Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-foreground">Multi-Bank Payout Batches</h2>
                <p className="text-xs text-muted-foreground">
                  Bank-specific payment files, cut-off windows, and direct links to live UTR tracking
                </p>
              </div>
              <Button
                size="xs"
                variant="outline"
                onClick={() => setActiveTab("console")}
                className="gap-1"
              >
                <i className="ph ph-plus text-xs" />
                <span>Create / Manage Batches</span>
              </Button>
            </div>

            {scheduleTimeline.length === 0 ? (
              <EmptyState
                compact
                illustration="bank-accounts"
                title="No corporate bank payout batches created yet"
                description="Switch to Bank Batch Management to generate HDFC Enet, ICICI CIB, or SBI CMP payout files for your approved payroll run."
                actionLabel="Open Bank Batch Management"
                onAction={() => setActiveTab("console")}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {scheduleTimeline.map((batch, idx) => {
                  const meta = getBankMeta(batch.bankCode);
                  const csvFileName = `PAYROLL_${String(batch.bankCode || "BANK").toUpperCase()}_${batch.batchReference}.csv`;
                  const isDisbursed = String(batch.status).toLowerCase() === "disbursed";
                  return (
                    <Card key={batch.id} className="flex flex-col justify-between">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <i className="ph ph-bank text-base" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-foreground truncate">
                                  {meta.label}
                                </div>
                                <div className="text-[11px] font-mono text-muted-foreground truncate">
                                  {batch.batchReference}
                                </div>
                              </div>
                            </div>
                          </div>
                          <Badge variant={isDisbursed ? "success" : "soft"} className="capitalize text-[10px]">
                            {batch.status}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/70 bg-muted/25 p-2.5 text-xs">
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              Transfers
                            </div>
                            <div className="font-bold text-foreground tabular-nums mt-0.5">
                              {batch.beneficiaries} staff
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              Total Amount
                            </div>
                            <div className="font-bold text-foreground tabular-nums mt-0.5">
                              {formatCompactCurrency(batch.amount, currency)}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5 text-[11px] text-muted-foreground">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 truncate font-mono">
                              <ExcelIcon className="size-3.5" />
                              <span className="truncate">{csvFileName}</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1">
                              <i className="ph ph-clock text-xs" />
                              <span>{meta.cutoff}</span>
                            </span>
                            {idx === 0 && blockedCount > 0 ? (
                              <Badge variant="warning" className="text-[10px] px-1.5 py-0">
                                {blockedCount} blocked
                              </Badge>
                            ) : (
                              <PaydeskStatusDot status="ready" label="Validated" ring={false} />
                            )}
                          </div>
                        </div>
                      </CardContent>

                      <div className="px-4 py-2.5 border-t border-border/70 bg-muted/15 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {formatCurrency(batch.amount, currency)}
                        </span>
                        <Button asChild size="xs" variant="soft" className="gap-1">
                          <Link href={`/hr/payroll/disbursements/${batch.id}/tracking`}>
                            <span>Live Tracking</span>
                            <i className="ph ph-arrow-right text-xs" />
                          </Link>
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Real Treasury Liquidity Warning when balance < outflow */}
          {totalDisbursementOutflow > 0 && totalBalance < totalDisbursementOutflow && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <i className="ph-fill ph-warning-circle text-amber-600 text-lg mt-0.5" />
                <div className="text-xs">
                  <div className="font-bold text-foreground">
                    Treasury Liquidity Shortfall: {formatCurrency(Math.max(0, totalDisbursementOutflow - totalBalance), currency)}
                  </div>
                  <p className="text-muted-foreground mt-0.5">
                    Connected corporate funding balance ({formatCurrency(totalBalance, currency)}) is below required disbursement outflow ({formatCurrency(totalDisbursementOutflow, currency)}). Connect or fund a corporate payroll bank account before executing payouts.
                  </p>
                </div>
              </div>
              <Button asChild size="xs" variant="outline">
                <Link href="/hr/payroll/settings?tab=banking">Manage Funding Accounts</Link>
              </Button>
            </div>
          )}

          {/* Where the Money Goes — Full-width SankeyFlowCard (strict real balance — never fabricates 125% buffer) */}
          <SankeyFlowCard
            title="Where the Money Goes"
            subtitle="Live treasury outflow split from corporate funding account to beneficiary bank batches"
            currency={currency}
            source={{
              label: primaryAccount?.bankName || "Corporate Payroll Account",
              accountMask: primaryAccount?.accountNumberMasked || (totalBalance > 0 ? "Primary Funding Pool" : "No Funded Account Connected"),
              balance: totalBalance,
            }}
            destinations={sankeyDestinations}
            retainedLabel={totalBalance >= totalDisbursementOutflow ? "Stays in account" : "Shortfall to fund"}
            retainedSublabel={totalBalance >= totalDisbursementOutflow ? "Post-disbursement buffer" : "Add funding before bank release"}
            headerRight={
              <Button asChild size="xs" variant="outline" className="gap-1">
                <Link href="/hr/payroll/settings?tab=banking">
                  <i className="ph ph-sliders text-xs" />
                  <span>Optimize Rails</span>
                </Link>
              </Button>
            }
          />

          {/* Today's Disbursement Schedule Timeline */}
          <Card>
            <PaydeskCardHeader
              title="Today's Disbursement Schedule"
              subtitle="End-to-end automated payout cadence from batch file generation to payslip delivery"
              icon="ph ph-clock-clockwise"
              badge={{ label: "Payday Ops", variant: "soft" }}
            />
            <CardContent className="p-4 sm:p-5">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                {disbursementScheduleSteps.map((step, idx) => (
                  <div
                    key={step.time}
                    className={`relative rounded-xl border p-4 space-y-2 ${
                      step.done
                        ? "border-emerald-500/30 bg-emerald-500/[0.04]"
                        : "border-border/80 bg-muted/20"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant={step.done ? "success" : "outline"}
                        className="font-mono text-[11px] tabular-nums"
                      >
                        {step.time}
                      </Badge>
                      <span
                        className={`inline-flex size-7 items-center justify-center rounded-lg ${
                          step.done
                            ? "bg-emerald-500/15 text-emerald-600"
                            : "bg-primary/10 text-primary"
                        }`}
                      >
                        {step.done ? (
                          <i className="ph-bold ph-check text-xs" />
                        ) : typeof step.icon === "string" ? (
                          <i className={`${step.icon} text-sm`} />
                        ) : (
                          step.icon
                        )}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-foreground">{step.title}</div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {step.detail}
                    </p>
                    {idx < disbursementScheduleSteps.length - 1 && (
                      <i
                        aria-hidden="true"
                        className="hidden xl:block ph ph-arrow-right absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 text-xs text-muted-foreground/60 bg-card rounded-full"
                      />
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="console" className="mt-0">
          <BankDisbursementWorkspace runs={normalizedRuns} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function PayrollDisbursementsPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full py-16 text-center text-muted-foreground">
          <i className="ph ph-spinner-gap animate-spin text-2xl mr-2 align-middle" />
          Loading bulk payment overview...
        </div>
      }
    >
      <PayrollDisbursementsContent />
    </Suspense>
  );
}
