"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { Suspense, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";
import {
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
  purpose: string;
  currency: string;
  balance: number;
  isPrimary: boolean;
}

interface TopUpTransfer {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  purpose?: string | null;
  scheduledFor: string;
  requiresDualApproval: boolean;
  status: string;
  referenceNumber?: string | null;
  createdAt?: string;
}

function getTodayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function TopUpContent() {
  const searchParams = useSearchParams();
  const targetAccountParam = searchParams?.get("to") || "";
  const queryClient = useQueryClient();
  const gradId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [purpose, setPurpose] = useState("Payroll account funding top-up");
  const [scheduledFor, setScheduledFor] = useState(getTodayIsoDate());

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

  const { data: transfersRaw = [], isLoading: isTransfersLoading } = useQuery<TopUpTransfer[]>({
    queryKey: ["paydesk-treasury-top-ups"],
    queryFn: async () => {
      const list = await paydeskApi.getTopUpTransfers();
      return Array.isArray(list) ? list : [];
    },
    refetchOnWindowFocus: false,
  });

  const { data: guardrails } = useQuery<any>({
    queryKey: ["paydesk-approval-guardrails-topup"],
    queryFn: async () => {
      try {
        return await paydeskApi.getApprovalGuardrails();
      } catch {
        return {};
      }
    },
    refetchOnWindowFocus: false,
  });

  const accounts: TreasuryAccount[] = useMemo(() => {
    if (Array.isArray(accountsRaw)) return accountsRaw;
    if (Array.isArray(accountsRaw?.accounts)) return accountsRaw.accounts;
    if (Array.isArray(liquidity?.accounts)) return liquidity.accounts;
    return [];
  }, [accountsRaw, liquidity]);

  const dualApprovalThreshold = Number(guardrails?.requireTwoApproversAbove || 500000);
  const neededNextPayDay = Number(liquidity?.upcomingObligations?.total || 0);
  const payrollCash = Number(liquidity?.payrollCash || 0);
  const safetyBuffer = Math.round(neededNextPayDay * 0.15);
  const suggestedTopUp = Math.max(0, Math.round(neededNextPayDay + safetyBuffer - payrollCash));

  // Auto-select sensible From & To accounts once loaded
  useEffect(() => {
    if (accounts.length === 0) return;
    if (!toAccountId) {
      const preferredTo =
        (targetAccountParam && accounts.find((a) => a.id === targetAccountParam)) ||
        accounts.find((a) => a.isPrimary || a.purpose === "payroll") ||
        accounts[0];
      setToAccountId(preferredTo.id);
    }
    if (!fromAccountId) {
      const preferredFrom =
        accounts.find((a) => a.id !== (targetAccountParam || toAccountId) && a.purpose !== "payroll") ||
        accounts.find((a) => a.id !== (targetAccountParam || toAccountId)) ||
        accounts[0];
      if (preferredFrom) setFromAccountId(preferredFrom.id);
    }
  }, [accounts, targetAccountParam, toAccountId, fromAccountId]);

  useEffect(() => {
    if (!amountInput && suggestedTopUp > 0) {
      setAmountInput(String(suggestedTopUp));
    }
  }, [suggestedTopUp, amountInput]);

  const fromAccount = accounts.find((a) => a.id === fromAccountId) || null;
  const toAccount = accounts.find((a) => a.id === toAccountId) || null;
  const transferAmount = Math.max(0, Number(amountInput) || 0);
  const requiresDualApproval = transferAmount >= dualApprovalThreshold;

  const fromBalanceAfter = fromAccount ? Number(fromAccount.balance || 0) - transferAmount : 0;
  const toBalanceAfter = toAccount ? Number(toAccount.balance || 0) + transferAmount : 0;
  const insufficientSource = Boolean(fromAccount && fromBalanceAfter < 0);
  const sameAccountSelected = Boolean(fromAccountId && toAccountId && fromAccountId === toAccountId);

  const createMutation = useMutation({
    mutationFn: () =>
      paydeskApi.createTopUpTransfer({
        fromAccountId,
        toAccountId,
        amount: transferAmount,
        purpose: purpose.trim() || "Payroll account funding top-up",
        scheduledFor,
        requiresDualApproval,
      }),
    onSuccess: (created: any) => {
      toast.success(
        created?.status === "pending_approval"
          ? `Transfer ${created.referenceNumber || ""} submitted for dual approval.`
          : `Transfer ${created?.referenceNumber || ""} scheduled successfully.`,
      );
      setAmountInput("");
      queryClient.invalidateQueries({ queryKey: ["paydesk-treasury-top-ups"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-treasury-liquidity"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to schedule top-up transfer."),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromAccountId || !toAccountId) {
      toast.error("Select both source and destination accounts.");
      return;
    }
    if (sameAccountSelected) {
      toast.error("Source and destination accounts must be different.");
      return;
    }
    if (transferAmount <= 0) {
      toast.error("Enter a positive funding transfer amount.");
      return;
    }
    createMutation.mutate();
  };

  // Projected Balance Runway SVG Chart (Without Top-Up vs With Top-Up + Safety Buffer)
  const runwayProjection = useMemo(() => {
    const opening = toAccount ? Number(toAccount.balance || 0) : payrollCash;
    const payOutflow = neededNextPayDay > 0 ? neededNextPayDay : Math.max(500000, Math.round(opening * 0.8));
    const bufferLine = Math.round(payOutflow * 0.15);

    const labels = ["Today", "Transfer Date", "Pre-Run", "Pay Day", "+5 Days", "+15 Days"];
    const withoutSeries = [
      opening,
      opening,
      opening,
      Math.max(0, opening - payOutflow),
      Math.max(0, opening - payOutflow),
      Math.max(0, opening - payOutflow),
    ];
    const withSeries = [
      opening,
      opening + transferAmount,
      opening + transferAmount,
      Math.max(0, opening + transferAmount - payOutflow),
      Math.max(0, opening + transferAmount - payOutflow),
      Math.max(0, opening + transferAmount - payOutflow),
    ];

    const maxVal = Math.max(payOutflow * 1.25, ...withSeries, ...withoutSeries, 1);
    const postPayDayWith = withSeries[3];
    const meetsBuffer = postPayDayWith >= bufferLine;

    return { labels, withoutSeries, withSeries, payOutflow, bufferLine, maxVal, postPayDayWith, meetsBuffer };
  }, [toAccount, payrollCash, neededNextPayDay, transferAmount]);

  const SVG_W = 560;
  const SVG_H = 220;
  const PAD_L = 54;
  const PAD_R = 16;
  const PAD_T = 16;
  const PAD_B = 28;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;

  const toXY = (val: number, idx: number, total: number) => ({
    x: PAD_L + (total > 1 ? (idx / (total - 1)) * PLOT_W : 0),
    y: PAD_T + PLOT_H - (val / runwayProjection.maxVal) * PLOT_H,
  });

  const withCoords = runwayProjection.withSeries.map((v, i) =>
    toXY(v, i, runwayProjection.labels.length),
  );
  const withoutCoords = runwayProjection.withoutSeries.map((v, i) =>
    toXY(v, i, runwayProjection.labels.length),
  );
  const withLine = withCoords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const withArea = `${withLine} L ${withCoords[withCoords.length - 1].x.toFixed(1)} ${(PAD_T + PLOT_H).toFixed(1)} L ${withCoords[0].x.toFixed(1)} ${(PAD_T + PLOT_H).toFixed(1)} Z`;
  const withoutLine = withoutCoords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

  const bufferY = PAD_T + PLOT_H - (runwayProjection.bufferLine / runwayProjection.maxVal) * PLOT_H;
  const payDayY = PAD_T + PLOT_H - (runwayProjection.payOutflow / runwayProjection.maxVal) * PLOT_H;

  const accountNameById = useMemo(
    () => new Map(accounts.map((a) => [a.id, `${a.accountLabel} (${a.bankName})`])),
    [accounts],
  );

  const pendingTransfersTotal = transfersRaw
    .filter((t) => ["scheduled", "pending_approval"].includes(String(t.status).toLowerCase()))
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  const isLoading = isAccountsLoading || isLiquidityLoading;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Top Up Payroll Account"
        description="Transfer funds between connected corporate accounts with real-time pre/post balance impact, dual-approval governance, and buffer verification."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/bank-accounts">
                <i className="ph ph-arrow-left text-sm" />
                <span>Bank Accounts</span>
              </Link>
            </Button>
          </div>
        }
      />

      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Current Payroll Balance"
          value={formatCompactCurrency(payrollCash, currencyCode)}
          icon="ph ph-bank"
          isLoading={isLoading}
          benchmark={toAccount ? toAccount.accountLabel : "Primary payroll account"}
        />
        <PaydeskKpiTile
          label="Needed Next Pay Day"
          value={formatCompactCurrency(neededNextPayDay, currencyCode)}
          icon="ph ph-calendar-check"
          isLoading={isLoading}
          benchmark={`+15% safety buffer (${formatCompactCurrency(safetyBuffer, currencyCode)})`}
        />
        <PaydeskKpiTile
          label="Suggested Top-Up"
          value={formatCompactCurrency(suggestedTopUp, currencyCode)}
          delta={
            suggestedTopUp > 0
              ? { value: "Recommended", tone: "warning" }
              : { value: "Buffer met", tone: "success" }
          }
          icon="ph ph-sparkle"
          isLoading={isLoading}
          benchmark="Covers obligations + 15% safety floor"
        />
        <PaydeskKpiTile
          label="Scheduled / Pending"
          value={formatCompactCurrency(pendingTransfersTotal, currencyCode)}
          icon="ph ph-clock-countdown"
          isLoading={isTransfersLoading}
          benchmark={`${transfersRaw.length} total transfer${transfersRaw.length === 1 ? "" : "s"} logged`}
        />
      </div>

      {/* Guided Transfer Form + Projected Runway Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left (6 cols): Guided Transfer Form */}
        <Card className="lg:col-span-6 overflow-hidden">
          <PaydeskCardHeader
            title="Guided Funding Transfer"
            subtitle="Move liquidity from an operating or reserve account into your Payroll Account."
            icon="ph ph-arrows-left-right"
            badge={
              requiresDualApproval
                ? { label: "Dual Approval", variant: "warning" }
                : { label: "Auto-Scheduled", variant: "success" }
            }
          />
          <CardContent className="p-4 sm:p-5 space-y-4">
            {accounts.length < 2 && !isLoading ? (
              <EmptyState
                compact
                illustration="bank-accounts"
                title={
                  accounts.length === 0
                    ? "Connect bank accounts first"
                    : "Connect a second funding account"
                }
                description="Add at least two corporate accounts (e.g., Operating / Tax Reserve and Payroll Account) to initiate internal treasury top-ups."
                className="my-0 border-0 rounded-none bg-transparent"
              >
                <Button asChild size="sm" variant="primary">
                  <Link href="/hr/payroll/bank-accounts">Manage Bank Accounts</Link>
                </Button>
              </EmptyState>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* From -> To Account Selectors */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="topup-from">From Account *</Label>
                    <select
                      id="topup-from"
                      name="fromAccountId"
                      value={fromAccountId}
                      onChange={(e) => setFromAccountId(e.target.value)}
                      required
                      className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
                    >
                      <option value="">Select source account</option>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.accountLabel} ({formatCompactCurrency(a.balance, currencyCode)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="topup-to">To Account *</Label>
                    <select
                      id="topup-to"
                      name="toAccountId"
                      value={toAccountId}
                      onChange={(e) => setToAccountId(e.target.value)}
                      required
                      className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
                    >
                      <option value="">Select destination account</option>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.accountLabel} ({formatCompactCurrency(a.balance, currencyCode)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Real-Time Pre / Post Balance Impact Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    className={`rounded-xl border p-3 space-y-1 ${
                      insufficientSource
                        ? "border-rose-500/40 bg-rose-500/[0.05]"
                        : "border-border/80 bg-muted/20"
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      From · {fromAccount?.accountLabel || "Source"}
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Before</span>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(fromAccount?.balance || 0, currencyCode)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">After</span>
                      <span
                        className={`font-bold tabular-nums ${
                          insufficientSource ? "text-rose-600" : "text-foreground"
                        }`}
                      >
                        {formatCurrency(fromBalanceAfter, currencyCode)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-3 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      To · {toAccount?.accountLabel || "Destination"}
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Before</span>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(toAccount?.balance || 0, currencyCode)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">After</span>
                      <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(toBalanceAfter, currencyCode)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Amount + Quick Presets */}
                <div className="space-y-2">
                  <Label htmlFor="topup-amount">Transfer Amount ({currencyCode}) *</Label>
                  <Input
                    id="topup-amount"
                    name="amount"
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="Enter funding amount"
                    className="h-10 font-mono text-base font-bold"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {neededNextPayDay > payrollCash && (
                      <button
                        type="button"
                        onClick={() => setAmountInput(String(Math.round(neededNextPayDay - payrollCash)))}
                        className="rounded-full border border-border/80 bg-muted/40 px-2.5 py-0.5 text-[11px] font-medium hover:border-primary/40 hover:text-primary"
                      >
                        Cover Shortfall ({formatCompactCurrency(neededNextPayDay - payrollCash, currencyCode)})
                      </button>
                    )}
                    {suggestedTopUp > 0 && (
                      <button
                        type="button"
                        onClick={() => setAmountInput(String(suggestedTopUp))}
                        className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"
                      >
                        +15% Safety Buffer ({formatCompactCurrency(suggestedTopUp, currencyCode)})
                      </button>
                    )}
                    {neededNextPayDay > 0 && (
                      <button
                        type="button"
                        onClick={() => setAmountInput(String(Math.round(neededNextPayDay)))}
                        className="rounded-full border border-border/80 bg-muted/40 px-2.5 py-0.5 text-[11px] font-medium hover:border-primary/40 hover:text-primary"
                      >
                        Full Run ({formatCompactCurrency(neededNextPayDay, currencyCode)})
                      </button>
                    )}
                  </div>
                </div>

                {/* Date & Purpose */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="topup-date">Schedule Date *</Label>
                    <DatePickerInput
                      id="topup-date"
                      name="scheduledFor"
                      required
                      value={scheduledFor}
                      onChange={(e) => setScheduledFor(e.target.value)}
                      className="h-9 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="topup-purpose">Transfer Purpose</Label>
                    <Input
                      id="topup-purpose"
                      name="purpose"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      placeholder="Payroll account funding top-up"
                      className="h-9 text-sm"
                    />
                  </div>
                </div>

                {/* Dual-Approval Threshold Strip */}
                <ExplainabilityStrip
                  tone="warning"
                  compact
                  title={`Approvals required for transfers above ${formatCurrency(dualApprovalThreshold, currencyCode)}`}
                  description={
                    requiresDualApproval
                      ? `This transfer of ${formatCurrency(transferAmount, currencyCode)} exceeds the single-approver guardrail and will queue for Finance dual approval before release.`
                      : `Transfers below ${formatCurrency(dualApprovalThreshold, currencyCode)} are scheduled immediately for automated treasury sweep.`
                  }
                />

                {sameAccountSelected && (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    Source and destination accounts cannot be the same account.
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  disabled={createMutation.isPending || sameAccountSelected || transferAmount <= 0}
                  className="w-full h-10 font-semibold gap-2"
                >
                  <i className="ph ph-paper-plane-tilt text-base" />
                  <span>
                    {createMutation.isPending
                      ? "Scheduling Transfer..."
                      : transferAmount > 0
                        ? requiresDualApproval
                          ? `Submit ${formatCurrency(transferAmount, currencyCode)} for Dual Approval`
                          : `Schedule ${formatCurrency(transferAmount, currencyCode)} Top-Up`
                        : "Schedule Funding Transfer"}
                  </span>
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Right (6 cols): Projected Balance Runway SVG Chart */}
        <Card className="lg:col-span-6 overflow-hidden">
          <PaydeskCardHeader
            title="Projected Balance Runway & Safety Buffer"
            subtitle="Verify that your Payroll Account remains above the 15% safety buffer after disbursement."
            icon="ph ph-shield-check"
            badge={{
              label: runwayProjection.meetsBuffer ? "Safety Buffer Met" : "Below Buffer",
              variant: runwayProjection.meetsBuffer ? "success" : "warning",
            }}
          />
          <CardContent className="p-4 sm:p-5 space-y-4">
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                role="img"
                aria-label="Projected payroll balance runway with and without top-up"
                className="w-full h-auto min-w-[400px] select-none"
              >
                <defs>
                  <linearGradient id={`${gradId}-runway`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#16a34a" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#16a34a" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Safety Buffer shaded floor zone */}
                <rect
                  x={PAD_L}
                  y={bufferY}
                  width={PLOT_W}
                  height={Math.max(0, PAD_T + PLOT_H - bufferY)}
                  fill="#f59e0b"
                  fillOpacity={0.12}
                />
                <line
                  x1={PAD_L}
                  y1={bufferY}
                  x2={SVG_W - PAD_R}
                  y2={bufferY}
                  stroke="#f59e0b"
                  strokeWidth={1.25}
                  strokeDasharray="4 3"
                />

                {/* Pay Day Requirement line */}
                <line
                  x1={PAD_L}
                  y1={payDayY}
                  x2={SVG_W - PAD_R}
                  y2={payDayY}
                  stroke="#0284c7"
                  strokeWidth={1.25}
                  strokeDasharray="5 4"
                />

                {/* Grid labels */}
                {[0, 0.5, 1].map((f) => {
                  const y = PAD_T + PLOT_H * (1 - f);
                  return (
                    <text
                      key={f}
                      x={PAD_L - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-muted-foreground text-[9px] tabular-nums"
                    >
                      {formatCompactCurrency(runwayProjection.maxVal * f, currencyCode)}
                    </text>
                  );
                })}

                {/* Without Top-Up dashed line */}
                <path
                  d={withoutLine}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity={0.35}
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                />

                {/* With Top-Up area & solid curve */}
                <path d={withArea} fill={`url(#${gradId}-runway)`} />
                <path
                  d={withLine}
                  fill="none"
                  stroke="#16a34a"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Points & Labels */}
                {withCoords.map((pt, i) => (
                  <g key={runwayProjection.labels[i]}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={3.5}
                      fill="#16a34a"
                      stroke="var(--background, #ffffff)"
                      strokeWidth={1.5}
                    />
                    <text
                      x={pt.x}
                      y={SVG_H - 8}
                      textAnchor="middle"
                      className="fill-muted-foreground text-[9.5px]"
                    >
                      {runwayProjection.labels[i]}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3.5 border-t-2 border-emerald-600" />
                With Top-Up
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3.5 border-t-2 border-dashed border-muted-foreground/60" />
                Without Top-Up
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-xs bg-amber-500/30 border border-amber-500" />
                Minimum Safety Buffer ({formatCompactCurrency(runwayProjection.bufferLine, currencyCode)})
              </span>
            </div>

            <div className="rounded-lg border border-border/70 overflow-hidden">
              <PaydeskDetailRow
                label="Projected Post-Pay-Day Balance"
                subtitle="Remaining cash immediately after payroll clears"
                status={runwayProjection.meetsBuffer ? "ready" : "warning"}
                value={formatCurrency(runwayProjection.postPayDayWith, currencyCode)}
                emphasis
              />
              <PaydeskDetailRow
                label="Minimum 15% Safety Buffer Target"
                subtitle="Protects against off-cycle runs & bank fee adjustments"
                value={formatCurrency(runwayProjection.bufferLine, currencyCode)}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Scheduled / Completed Top-Up Transfer History Table */}
      <Card className="overflow-hidden">
        <PaydeskCardHeader
          title="Top-Up Transfer History"
          subtitle="Scheduled, pending-approval, and settled corporate treasury transfers."
          icon="ph ph-clock-counter-clockwise"
          badge={{ label: `${transfersRaw.length} records`, variant: "soft" }}
        />

        <div
          tabIndex={0}
          role="region"
          aria-label="Top-up transfer history"
          className="overflow-x-auto"
        >
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th scope="col" className="py-3 px-4">
                  Reference
                </th>
                <th scope="col" className="py-3 px-3">
                  Route (From &rarr; To)
                </th>
                <th scope="col" className="py-3 px-3">
                  Scheduled Date
                </th>
                <th scope="col" className="py-3 px-3 text-right">
                  Amount
                </th>
                <th scope="col" className="py-3 px-3">
                  Governance
                </th>
                <th scope="col" className="py-3 px-4">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isTransfersLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground text-xs">
                    Loading treasury transfer history...
                  </td>
                </tr>
              ) : transfersRaw.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4">
                    <EmptyState
                      compact
                      illustration="bank-accounts"
                      title="No top-up transfers scheduled yet"
                      description="Use the guided funding form above to schedule a transfer into your Payroll Account."
                      className="my-0 border-0 rounded-none bg-transparent"
                    />
                  </td>
                </tr>
              ) : (
                transfersRaw.map((tr) => {
                  const statusLower = String(tr.status || "scheduled").toLowerCase();
                  return (
                    <tr key={tr.id} className="hover:bg-muted/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs font-semibold text-foreground">
                          {tr.referenceNumber || tr.id.slice(0, 10)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {tr.purpose || "Payroll funding top-up"}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <span className="font-medium text-foreground">
                          {accountNameById.get(tr.fromAccountId) || "Source Account"}
                        </span>
                        <i className="ph ph-arrow-right mx-1.5 text-muted-foreground align-middle" />
                        <span className="font-semibold text-foreground">
                          {accountNameById.get(tr.toAccountId) || "Destination Account"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-muted-foreground whitespace-nowrap">
                        {tr.scheduledFor
                          ? new Date(tr.scheduledFor).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })
                          : "—"}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatCurrency(tr.amount, currencyCode)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Badge
                          variant={tr.requiresDualApproval ? "warning" : "soft"}
                          className="text-[10px]"
                        >
                          {tr.requiresDualApproval ? "Dual Approval" : "Single Approver"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <PaydeskStatusDot
                          status={
                            statusLower === "completed" || statusLower === "settled"
                              ? "ready"
                              : statusLower === "pending_approval"
                                ? "warning"
                                : "hold"
                          }
                          label={statusLower.replace(/_/g, " ")}
                        />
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
  );
}

export default function PayrollBankAccountsTopUpPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full min-w-0 space-y-6 page-enter">
          <div className="h-12 w-72 animate-pulse rounded-lg bg-muted" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-muted/60" />
            ))}
          </div>
        </div>
      }
    >
      <TopUpContent />
    </Suspense>
  );
}
