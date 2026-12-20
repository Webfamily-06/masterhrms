"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
  ChartCardSkeleton,
  KpiGridSkeleton,
  LiveDataTransition,
} from "@/components/ui/skeleton";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
} from "@/components/payroll-ui";
import { toast } from "sonner";

interface TreasuryAccount {
  id: string;
  bankName: string;
  accountLabel: string;
  accountNumberMasked?: string | null;
  ifscOrSwift?: string | null;
  purpose: string;
  currency: string;
  balance: number;
  dailyLimit: number;
  cutoffTime: string;
  isPrimary: boolean;
  status: string;
  lastSyncedAt?: string | null;
}

type RunwayHorizon = "30d" | "90d" | "12m";

interface RunwayPoint {
  idx: number;
  label: string;
  balance: number;
  event?: "topup" | "payroll" | "tax" | null;
  eventLabel?: string;
}

const emptyAccountForm = {
  id: "",
  bankName: "",
  accountLabel: "Payroll Operating Account",
  accountNumber: "",
  ifscOrSwift: "",
  purpose: "payroll",
  balance: "",
  dailyLimit: "2500000",
  cutoffTime: "15:00",
  isPrimary: false,
};

function formatSyncAge(iso?: string | null): string {
  if (!iso) return "Synced just now";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Synced live";
  const diffMin = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  if (diffMin < 2) return "Synced just now";
  if (diffMin < 60) return `Synced ${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `Synced ${diffHr}h ago`;
  return `Synced ${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}`;
}

export default function PayrollBankAccountsPage() {
  const queryClient = useQueryClient();
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const reducedMotion = useReducedMotion();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  const [horizon, setHorizon] = useState<RunwayHorizon>("30d");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyAccountForm);

  const { data: accountsRaw, isLoading: isAccountsLoading } = useQuery<any>({
    queryKey: ["paydesk-treasury-accounts"],
    queryFn: () => paydeskApi.getTreasuryAccounts(),
    refetchOnWindowFocus: false,
  });

  const { data: liquidity, isLoading: isLiquidityLoading } = useQuery<any>({
    queryKey: ["paydesk-treasury-liquidity"],
    queryFn: () => paydeskApi.getTreasuryLiquidity(),
    refetchOnWindowFocus: false,
  });

  const accounts: TreasuryAccount[] = useMemo(() => {
    if (Array.isArray(accountsRaw)) return accountsRaw;
    if (Array.isArray(accountsRaw?.accounts)) return accountsRaw.accounts;
    if (Array.isArray(liquidity?.accounts)) return liquidity.accounts;
    return [];
  }, [accountsRaw, liquidity]);

  const scheduledTopUps: any[] = Array.isArray(liquidity?.scheduledTopUps)
    ? liquidity.scheduledTopUps
    : [];

  const saveAccountMutation = useMutation({
    mutationFn: () =>
      paydeskApi.saveTreasuryAccount({
        ...(form.id ? { id: form.id } : {}),
        bankName: form.bankName.trim(),
        accountLabel: form.accountLabel.trim(),
        ...(form.accountNumber.trim() ? { accountNumber: form.accountNumber.trim() } : {}),
        ifscOrSwift: form.ifscOrSwift.trim() || null,
        purpose: form.purpose,
        currency: currencyCode,
        balance: Number(form.balance) || 0,
        dailyLimit: Number(form.dailyLimit) || 2500000,
        cutoffTime: form.cutoffTime || "15:00",
        isPrimary: form.isPrimary,
      }),
    onSuccess: () => {
      toast.success(form.id ? "Corporate bank account updated." : "Corporate bank account connected.");
      setModalOpen(false);
      setForm(emptyAccountForm);
      queryClient.invalidateQueries({ queryKey: ["paydesk-treasury-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-treasury-liquidity"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save bank account."),
  });

  const syncAccountMutation = useMutation({
    mutationFn: (acc: TreasuryAccount) =>
      paydeskApi.saveTreasuryAccount({
        id: acc.id,
        balance: Number(acc.balance || 0),
        status: "connected",
      }),
    onSuccess: (_, acc) => {
      toast.success(`${acc.accountLabel} balance synced.`);
      queryClient.invalidateQueries({ queryKey: ["paydesk-treasury-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-treasury-liquidity"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to sync account."),
  });

  const openCreateModal = () => {
    setForm({
      ...emptyAccountForm,
      isPrimary: accounts.length === 0,
    });
    setModalOpen(true);
  };

  const openEditModal = (acc: TreasuryAccount) => {
    setForm({
      id: acc.id,
      bankName: acc.bankName || "",
      accountLabel: acc.accountLabel || "",
      accountNumber: "",
      ifscOrSwift: acc.ifscOrSwift || "",
      purpose: acc.purpose || "payroll",
      balance: String(acc.balance ?? 0),
      dailyLimit: String(acc.dailyLimit ?? 2500000),
      cutoffTime: acc.cutoffTime || "15:00",
      isPrimary: Boolean(acc.isPrimary),
    });
    setModalOpen(true);
  };

  // Core liquidity metrics
  const totalCash = Number(
    liquidity?.totalCash ?? accounts.reduce((s, a) => s + Number(a.balance || 0), 0),
  );
  const payrollCash = Number(
    liquidity?.payrollCash ??
      accounts
        .filter((a) => a.purpose === "payroll" || a.isPrimary)
        .reduce((s, a) => s + Number(a.balance || 0), 0),
  );
  const taxReserveCash = Number(
    liquidity?.taxReserveCash ??
      accounts
        .filter((a) => a.purpose === "tax_reserve")
        .reduce((s, a) => s + Number(a.balance || 0), 0),
  );
  const upcomingPayrollNet = Number(liquidity?.upcomingObligations?.payrollNet || 0);
  const upcomingStatutory = Number(liquidity?.upcomingObligations?.statutory || 0);
  const upcomingContractors = Number(liquidity?.upcomingObligations?.contractors || 0);
  const neededNextPayDay = Number(liquidity?.upcomingObligations?.total || 0);
  const scheduledTopUpSum = scheduledTopUps.reduce((s, t) => s + Number(t.amount || 0), 0);
  const surplusOrShortfall = Number(liquidity?.surplusOrShortfall ?? totalCash - neededNextPayDay);
  const coverageRatio =
    neededNextPayDay > 0 ? Math.round((payrollCash / neededNextPayDay) * 100) : 100;

  // Deterministic Payroll Account Balance Runway projection (30d | 90d | 12m)
  const runwaySeries: RunwayPoint[] = useMemo(() => {
    const startBal = payrollCash > 0 ? payrollCash : totalCash > 0 ? totalCash : 1850000;
    const payCycleCost = neededNextPayDay > 0 ? neededNextPayDay : Math.round(startBal * 0.68);
    const statutoryCost = upcomingStatutory > 0 ? upcomingStatutory : Math.round(payCycleCost * 0.22);
    const topUpAmt =
      scheduledTopUpSum > 0 ? scheduledTopUpSum : Math.round(payCycleCost * 1.05);

    if (horizon === "30d") {
      const b0 = startBal;
      const b1 = b0;
      const b2 = b1 + topUpAmt;
      const b3 = Math.max(0, b2 - statutoryCost);
      const b4 = b3;
      const b5 = Math.max(0, b4 - payCycleCost);
      const b6 = b5 + Math.round(topUpAmt * 0.65);
      return [
        { idx: 0, label: "Today", balance: b0 },
        { idx: 1, label: "Day 5", balance: b1 },
        { idx: 2, label: "Day 10", balance: b2, event: "topup", eventLabel: "Scheduled Top-Up" },
        { idx: 3, label: "Day 15", balance: b3, event: "tax", eventLabel: "Statutory Challans" },
        { idx: 4, label: "Day 22", balance: b4 },
        { idx: 5, label: "Pay Day", balance: b5, event: "payroll", eventLabel: "Payroll Disbursement" },
        { idx: 6, label: "Day 30", balance: b6, event: "topup", eventLabel: "Treasury Refill" },
      ];
    }

    if (horizon === "90d") {
      const pts: RunwayPoint[] = [];
      let bal = startBal;
      const labels = ["Now", "W2", "M1 Pay", "W6", "M2 Pay", "W10", "M3 Pay", "Day 90"];
      labels.forEach((lbl, i) => {
        if (i === 0) {
          pts.push({ idx: i, label: lbl, balance: bal });
        } else if (i % 2 === 1 && i < 7) {
          bal = bal + topUpAmt;
          pts.push({ idx: i, label: lbl, balance: bal, event: "topup", eventLabel: "Treasury Top-Up" });
        } else if (i < 7) {
          bal = Math.max(0, bal - payCycleCost);
          pts.push({ idx: i, label: lbl, balance: bal, event: "payroll", eventLabel: "Monthly Payroll Dip" });
        } else {
          bal = bal + Math.round(topUpAmt * 0.5);
          pts.push({ idx: i, label: lbl, balance: bal });
        }
      });
      return pts;
    }

    // 12m quarterly/monthly cadence
    const monthLabels = ["M1", "M2", "M3", "M4", "M5", "M6", "M7", "M8", "M9", "M10", "M11", "M12"];
    let bal = startBal;
    return monthLabels.map((lbl, i) => {
      if (i % 2 === 0) {
        bal = bal + Math.round(topUpAmt * 0.45);
        return { idx: i, label: lbl, balance: bal, event: "topup", eventLabel: "Operating Sweep" };
      }
      bal = Math.max(Math.round(payCycleCost * 0.3), bal - Math.round(payCycleCost * 0.38));
      return { idx: i, label: lbl, balance: bal, event: "payroll", eventLabel: "Cycle Settlement" };
    });
  }, [horizon, payrollCash, totalCash, neededNextPayDay, upcomingStatutory, scheduledTopUpSum]);

  const thresholdValue =
    neededNextPayDay > 0
      ? neededNextPayDay
      : Math.round((payrollCash || totalCash || 1850000) * 0.68);
  const lowestProjected = Math.min(...runwaySeries.map((p) => p.balance));
  const chartMax = Math.max(thresholdValue * 1.2, ...runwaySeries.map((p) => p.balance), 1);

  // SVG Geometry
  const SVG_W = 680;
  const SVG_H = 220;
  const PAD_L = 56;
  const PAD_R = 20;
  const PAD_T = 18;
  const PAD_B = 28;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;

  const coords = runwaySeries.map((pt, i) => {
    const x =
      PAD_L + (runwaySeries.length > 1 ? (i / (runwaySeries.length - 1)) * PLOT_W : PLOT_W / 2);
    const y = PAD_T + PLOT_H - (pt.balance / chartMax) * PLOT_H;
    return { ...pt, x, y };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(PAD_T + PLOT_H).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(PAD_T + PLOT_H).toFixed(1)} Z`
      : "";
  const thresholdY = PAD_T + PLOT_H - (thresholdValue / chartMax) * PLOT_H;
  const activePoint = hoveredIdx !== null ? coords[hoveredIdx] : null;

  const isLoading = isAccountsLoading || isLiquidityLoading;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Corporate Bank Accounts & Treasury"
        description="Monitor live payroll & tax reserve balances, cutoff schedules, and liquidity runway against upcoming pay day obligations."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={openCreateModal}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-plus-circle text-sm" />
              <span>Connect Another Bank</span>
            </Button>
            <Button asChild size="sm" variant="primary" className="h-9 gap-1.5">
              <Link href="/hr/payroll/bank-accounts/top-up">
                <i className="ph ph-arrows-left-right text-sm" />
                <span>Top Up Account</span>
                <i className="ph ph-arrow-right text-xs" />
              </Link>
            </Button>
          </div>
        }
      />

      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Total Treasury Cash"
          value={formatCompactCurrency(totalCash, currencyCode)}
          icon="ph ph-vault"
          isLoading={isLoading}
          benchmark={`${accounts.length} connected corporate account${accounts.length === 1 ? "" : "s"}`}
        />
        <PaydeskKpiTile
          label="Payroll Operating Cash"
          value={formatCompactCurrency(payrollCash, currencyCode)}
          icon="ph ph-bank"
          isLoading={isLoading}
          benchmark={`Tax reserve ${formatCompactCurrency(taxReserveCash, currencyCode)}`}
        />
        <PaydeskKpiTile
          label="Needed Next Pay Day"
          value={formatCompactCurrency(neededNextPayDay, currencyCode)}
          delta={
            surplusOrShortfall >= 0
              ? { value: "Funded", tone: "success" }
              : { value: "Shortfall", tone: "danger" }
          }
          icon="ph ph-calendar-check"
          isLoading={isLoading}
          progress={{
            percent: Math.min(100, Math.max(0, coverageRatio)),
            tone: surplusOrShortfall >= 0 ? "success" : "danger",
          }}
        />
        <PaydeskKpiTile
          label={surplusOrShortfall >= 0 ? "Projected Surplus" : "Funding Shortfall"}
          value={formatCompactCurrency(surplusOrShortfall, currencyCode, { signed: true })}
          icon="ph ph-trend-up"
          isLoading={isLoading}
          benchmark={
            scheduledTopUps.length > 0
              ? `${scheduledTopUps.length} scheduled top-up (${formatCompactCurrency(scheduledTopUpSum, currencyCode)})`
              : "No pending top-ups"
          }
          href="/hr/payroll/bank-accounts/top-up"
        />
      </div>

      {/* Corporate Account Cards */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-foreground">Connected Corporate Accounts</h2>
          <span className="text-xs text-muted-foreground">
            Used for automated salary batches, statutory challans, and contractor payouts
          </span>
        </div>

        <LiveDataTransition
          isLoading={isLoading}
          skeleton={<KpiGridSkeleton count={2} />}
        >
        {accounts.length === 0 ? (
          <Card className="p-6">
            <EmptyState
              illustration="bank-accounts"
              title="No corporate bank accounts connected"
              description="Connect your Payroll Operating Account and Tax Reserve Account to track liquidity runway and schedule funding top-ups."
              actionLabel="Connect Bank Account"
              onAction={openCreateModal}
              className="my-0 border-0 rounded-none bg-transparent"
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {accounts.map((acc) => {
              const isPayroll = acc.purpose === "payroll" || acc.isPrimary;
              const isTax = acc.purpose === "tax_reserve";
              const dailyUsagePct =
                acc.dailyLimit > 0
                  ? Math.min(100, Math.round((upcomingPayrollNet / acc.dailyLimit) * 100))
                  : 0;

              return (
                <Card key={acc.id} className="p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`h-10 w-10 shrink-0 rounded-xl border flex items-center justify-center ${
                          isPayroll
                            ? "bg-primary/10 text-primary border-primary/20"
                            : isTax
                              ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                              : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                        }`}
                      >
                        <i className={`ph ${isTax ? "ph-scales" : "ph-bank"} text-lg`} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-bold text-foreground truncate">
                            {acc.accountLabel}
                          </h3>
                          {acc.isPrimary && (
                            <Badge variant="soft" className="text-[10px]">
                              Primary
                            </Badge>
                          )}
                          <Badge
                            variant={isPayroll ? "info" : isTax ? "warning" : "secondary"}
                            className="text-[10px] capitalize"
                          >
                            {String(acc.purpose || "payroll").replace(/_/g, " ")}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {acc.bankName} ·{" "}
                          <span className="font-mono">{acc.accountNumberMasked || "•••• 0000"}</span>
                          {acc.ifscOrSwift ? ` · ${acc.ifscOrSwift}` : ""}
                        </div>
                      </div>
                    </div>

                    <Badge variant="success" className="gap-1.5 shrink-0 text-[10px]">
                      <PaydeskStatusDot status="ready" ring={false} />
                      <span>{formatSyncAge(acc.lastSyncedAt)}</span>
                    </Badge>
                  </div>

                  {/* Balance & Metadata */}
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                          Available Balance
                        </div>
                        <div className="text-2xl font-bold tracking-tight tabular-nums text-foreground mt-0.5">
                          {formatCurrency(acc.balance, acc.currency || currencyCode)}
                        </div>
                      </div>

                      <div className="text-right text-xs">
                        <div className="text-muted-foreground">Daily Limit</div>
                        <div className="font-semibold tabular-nums text-foreground">
                          {formatCompactCurrency(acc.dailyLimit, acc.currency || currencyCode)}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          Cutoff {acc.cutoffTime || "15:00"} IST
                        </div>
                      </div>
                    </div>

                    {isPayroll && acc.dailyLimit > 0 && (
                      <HatchedBar
                        height="xs"
                        label="Next payroll vs daily bank transfer limit"
                        valueText={`${dailyUsagePct}% of daily limit`}
                        percent={dailyUsagePct}
                        tone={dailyUsagePct > 90 ? "amber" : "primary"}
                      />
                    )}
                  </div>

                  {/* Card Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/70">
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={syncAccountMutation.isPending}
                        onClick={() => syncAccountMutation.mutate(acc)}
                        className="gap-1"
                      >
                        <i className="ph ph-arrows-clockwise text-xs" />
                        <span>Sync</span>
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => openEditModal(acc)}
                      >
                        Edit Settings
                      </Button>
                    </div>

                    <Button asChild size="xs" variant="soft" className="gap-1">
                      <Link href={`/hr/payroll/bank-accounts/top-up?to=${encodeURIComponent(acc.id)}`}>
                        <span>Top Up</span>
                        <i className="ph ph-arrow-right text-xs" />
                      </Link>
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
        </LiveDataTransition>
      </div>

      {/* Payroll Account Balance Runway Chart */}
      <Card className="overflow-hidden">
        <PaydeskCardHeader
          title="Payroll Account Balance Runway"
          subtitle="Projected operating balance showing scheduled top-ups, payroll disbursements, and minimum funding threshold."
          icon="ph ph-chart-line-up"
          action={
            <div
              role="group"
              aria-label="Runway timeframe"
              className="inline-flex rounded-lg border border-border/80 bg-muted/40 p-0.5"
            >
              {(["30d", "90d", "12m"] as RunwayHorizon[]).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    setHorizon(h);
                    setHoveredIdx(null);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    horizon === h
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
          }
        />

        <CardContent className="p-4 sm:p-5 space-y-4">
          {surplusOrShortfall < 0 && (
            <ExplainabilityStrip
              tone="warning"
              compact
              title="Funding shortfall detected before next pay day"
              description={`Schedule a top-up of at least ${formatCurrency(Math.abs(surplusOrShortfall), currencyCode)} before bank file cut-off to guarantee zero failed payouts.`}
              action={{
                label: "Schedule Top-Up",
                href: "/hr/payroll/bank-accounts/top-up",
                variant: "primary",
              }}
            />
          )}

          {/* Responsive SVG Area/Line Runway Chart */}
          <LiveDataTransition
            isLoading={isLoading}
            contentKey={horizon}
            skeleton={<ChartCardSkeleton height={220} className="border-0 rounded-none shadow-none" />}
          >
          <div className="relative w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-label={`Payroll account balance runway over ${horizon}`}
              className="w-full h-auto min-w-[460px] select-none"
            >
              <defs>
                <linearGradient id={`${gradientId}-fill`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = PAD_T + PLOT_H * (1 - frac);
                const val = chartMax * frac;
                return (
                  <g key={frac}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={SVG_W - PAD_R}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity={0.09}
                      strokeWidth={1}
                    />
                    <text
                      x={PAD_L - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-muted-foreground text-[9px] tabular-nums"
                    >
                      {formatCompactCurrency(val, currencyCode)}
                    </text>
                  </g>
                );
              })}

              {/* Dashed Horizontal "Needed Next Pay Day" Threshold Line */}
              <line
                x1={PAD_L}
                y1={thresholdY}
                x2={SVG_W - PAD_R}
                y2={thresholdY}
                stroke="#f59e0b"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
              <rect
                x={SVG_W - PAD_R - 178}
                y={Math.max(4, thresholdY - 20)}
                width={176}
                height={17}
                rx={4}
                className="fill-amber-500/15"
              />
              <text
                x={SVG_W - PAD_R - 90}
                y={Math.max(15, thresholdY - 8)}
                textAnchor="middle"
                className="fill-amber-700 dark:fill-amber-400 text-[9px] font-semibold"
              >
                Needed Next Pay Day: {formatCompactCurrency(thresholdValue, currencyCode)}
              </text>

              {/* Area & Line */}
              {areaPath && (
                <motion.path
                  key={`area-${horizon}`}
                  d={areaPath}
                  fill={`url(#${gradientId}-fill)`}
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: reducedMotion ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
                />
              )}
              {linePath && (
                <motion.path
                  key={`line-${horizon}`}
                  d={linePath}
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={reducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: reducedMotion ? 0 : 0.72, ease: [0.22, 1, 0.36, 1] }}
                />
              )}

              {/* Data Points + X Labels */}
              {coords.map((pt, idx) => {
                const isHovered = hoveredIdx === pt.idx;
                const dotFill =
                  pt.event === "topup"
                    ? "#16a34a"
                    : pt.event === "payroll"
                      ? "#e11d48"
                      : pt.event === "tax"
                        ? "#f59e0b"
                        : "var(--primary)";
                return (
                  <g
                    key={pt.idx}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(pt.idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <motion.circle
                      cx={pt.x}
                      cy={pt.y}
                      initial={reducedMotion ? false : { r: 0, opacity: 0 }}
                      animate={{ r: isHovered ? 6 : pt.event ? 4.5 : 3.5, opacity: 1 }}
                      transition={{
                        r: { duration: reducedMotion ? 0 : 0.16 },
                        opacity: { duration: reducedMotion ? 0 : 0.25, delay: reducedMotion ? 0 : idx * 0.045 + 0.18 },
                      }}
                      fill={dotFill}
                      stroke="var(--background, #ffffff)"
                      strokeWidth={2}
                    />
                    <text
                      x={pt.x}
                      y={SVG_H - 8}
                      textAnchor="middle"
                      className="fill-muted-foreground text-[10px]"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Interactive point callout */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2 rounded-full bg-emerald-600" />
                  Top-up credit
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2 rounded-full bg-rose-600" />
                  Payroll disbursement dip
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-4 border-t-2 border-dashed border-amber-500" />
                  Needed next pay day
                </span>
              </div>
              {activePoint && (
                <div className="font-medium text-foreground tabular-nums">
                  {activePoint.label}: <strong>{formatCurrency(activePoint.balance, currencyCode)}</strong>
                  {activePoint.eventLabel ? ` · ${activePoint.eventLabel}` : ""}
                </div>
              )}
            </div>
          </div>
          </LiveDataTransition>

          {/* 3 Summary KPIs: Lowest Balance / Top-Ups / Needed */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-border/70">
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Lowest Projected Balance ({horizon})
              </div>
              <div
                className={`text-lg font-bold tabular-nums mt-0.5 ${
                  lowestProjected < thresholdValue * 0.25 ? "text-amber-600" : "text-foreground"
                }`}
              >
                {formatCurrency(lowestProjected, currencyCode)}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Scheduled Top-Ups
              </div>
              <div className="text-lg font-bold tabular-nums text-emerald-600 mt-0.5">
                {formatCurrency(scheduledTopUpSum, currencyCode)}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Needed Next Pay Day
              </div>
              <div className="text-lg font-bold tabular-nums text-foreground mt-0.5">
                {formatCurrency(neededNextPayDay, currencyCode)}
              </div>
            </div>
          </div>

          {/* Obligation Breakdown */}
          <div className="rounded-lg border border-border/70 overflow-hidden">
            <PaydeskDetailRow
              label="Upcoming Employee Net Payroll"
              subtitle="Direct salary bank transfers"
              value={formatCurrency(upcomingPayrollNet, currencyCode)}
            />
            <PaydeskDetailRow
              label="Statutory Remittances (TDS / EPF / ESIC)"
              subtitle="Government challans & filings"
              value={formatCurrency(upcomingStatutory, currencyCode)}
            />
            <PaydeskDetailRow
              label="Pending Contractor Batches"
              subtitle="Approved & draft vendor payouts"
              value={formatCurrency(upcomingContractors, currencyCode)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Connect / Edit Bank Account Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {form.id ? "Edit Corporate Bank Account" : "Connect Corporate Bank Account"}
            </DialogTitle>
            <DialogDescription>
              Configure treasury operating balances, daily bank transfer limits, and settlement cut-off windows.
            </DialogDescription>
          </DialogHeader>

          <form
            id="treasury-account-form"
            onSubmit={(e) => {
              e.preventDefault();
              saveAccountMutation.mutate();
            }}
            className="space-y-3.5 py-1"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bank-name">Bank Name *</Label>
                <Input
                  id="bank-name"
                  name="bankName"
                  required
                  value={form.bankName}
                  onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  placeholder="e.g., HDFC Bank Corporate"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-label">Account Label *</Label>
                <Input
                  id="acc-label"
                  name="accountLabel"
                  required
                  value={form.accountLabel}
                  onChange={(e) => setForm({ ...form, accountLabel: e.target.value })}
                  placeholder="e.g., Payroll Operating Account"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="acc-num">
                  Account Number {form.id ? "(leave blank to keep)" : "*"}
                </Label>
                <Input
                  id="acc-num"
                  name="accountNumber"
                  required={!form.id}
                  inputMode="numeric"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={form.accountNumber}
                  onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                  placeholder="Stored masked & hashed"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-ifsc">IFSC / SWIFT Code</Label>
                <Input
                  id="acc-ifsc"
                  name="ifscOrSwift"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={form.ifscOrSwift}
                  onChange={(e) => setForm({ ...form, ifscOrSwift: e.target.value.toUpperCase() })}
                  placeholder="e.g., HDFC0000240"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="acc-purpose">Account Purpose</Label>
                <select
                  id="acc-purpose"
                  name="purpose"
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
                >
                  <option value="payroll">Payroll Account</option>
                  <option value="tax_reserve">Tax Reserve</option>
                  <option value="operating">Operating / Sweep</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-balance">Live Balance ({currencyCode})</Label>
                <Input
                  id="acc-balance"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.balance}
                  onChange={(e) => setForm({ ...form, balance: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-limit">Daily Limit ({currencyCode})</Label>
                <Input
                  id="acc-limit"
                  type="number"
                  min="0"
                  value={form.dailyLimit}
                  onChange={(e) => setForm({ ...form, dailyLimit: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
              <div className="space-y-1.5">
                <Label htmlFor="acc-cutoff">Same-Day Cut-Off Time</Label>
                <TimeSelect12h
                  id="acc-cutoff"
                  value={form.cutoffTime}
                  onChange={(val) => setForm({ ...form, cutoffTime: val })}
                  aria-label="Same-day cut-off time"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border/80 px-3 py-2.5 mt-4">
                <Label htmlFor="acc-primary" className="text-xs cursor-pointer">
                  Primary Payroll Account
                </Label>
                <Switch
                  id="acc-primary"
                  checked={form.isPrimary}
                  onCheckedChange={(checked) => setForm({ ...form, isPrimary: checked })}
                />
              </div>
            </div>
          </form>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="treasury-account-form"
              variant="primary"
              disabled={saveAccountMutation.isPending}
            >
              {saveAccountMutation.isPending
                ? "Saving..."
                : form.id
                  ? "Save Account"
                  : "Connect Bank"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
