"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/system-states";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { toast } from "sonner";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
} from "@/components/payroll-ui";

interface RepaymentInstallment {
  index: number;
  monthLabel: string;
  amount: number;
  status: "recovered" | "scheduled" | "pending" | "cancelled";
}

function buildAdvanceSchedule(req: any): {
  advanceAmount: number;
  netDisbursed: number;
  feeAmount: number;
  paidBack: number;
  remaining: number;
  paidCount: number;
  totalCount: number;
  recoveryPct: number;
  installments: RepaymentInstallment[];
} {
  const advanceAmount = Math.max(0, Number(req?.requestedAmountInr ?? req?.amount ?? 0));
  const netDisbursed = Math.max(0, Number(req?.netDisbursedInr ?? advanceAmount));
  const feeAmount = Math.max(0, Number(req?.convenienceFeeInr ?? Math.max(0, advanceAmount - netDisbursed)));
  const status = String(req?.status || "requested").toLowerCase();

  const totalCount = Math.max(
    1,
    Number(
      req?.repaymentMonths ??
        req?.tenureMonths ??
        (advanceAmount >= 60000 ? 6 : advanceAmount >= 25000 ? 3 : 1),
    ),
  );

  let paidCount = 0;
  let paidBack = 0;

  if (status === "recovered_in_payroll" || status === "recovered" || status === "closed") {
    paidCount = totalCount;
    paidBack = advanceAmount;
  } else if (status === "rejected") {
    paidCount = 0;
    paidBack = 0;
  } else {
    paidCount = Math.min(totalCount, Math.max(0, Number(req?.paidInstallments ?? 0)));
    paidBack =
      Number(req?.recoveredAmountInr ?? 0) > 0
        ? Math.min(advanceAmount, Number(req.recoveredAmountInr))
        : totalCount > 0
          ? Math.round((advanceAmount / totalCount) * paidCount)
          : 0;
  }

  const remaining = status === "rejected" ? 0 : Math.max(0, advanceAmount - paidBack);
  const recoveryPct =
    advanceAmount > 0 ? Math.min(100, Math.max(0, Math.round((paidBack / advanceAmount) * 100))) : 0;

  const baseDate = req?.createdAt ? new Date(req.createdAt) : new Date();
  const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
  const perInstallment = totalCount > 0 ? Math.floor((advanceAmount / totalCount) * 100) / 100 : advanceAmount;

  const installments: RepaymentInstallment[] = Array.from({ length: totalCount }, (_, i) => {
    const dt = new Date(Date.UTC(safeBase.getUTCFullYear(), safeBase.getUTCMonth() + i, 1));
    const monthLabel = dt.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    const isLast = i === totalCount - 1;
    const amount = isLast
      ? Number(Math.max(0, advanceAmount - perInstallment * (totalCount - 1)).toFixed(2))
      : perInstallment;

    let instStatus: RepaymentInstallment["status"] = "scheduled";
    if (status === "rejected") instStatus = "cancelled";
    else if (i < paidCount) instStatus = "recovered";
    else if (status === "requested") instStatus = "pending";
    else instStatus = "scheduled";

    return {
      index: i + 1,
      monthLabel,
      amount,
      status: instStatus,
    };
  });

  return {
    advanceAmount,
    netDisbursed,
    feeAmount,
    paidBack,
    remaining,
    paidCount,
    totalCount,
    recoveryPct,
    installments,
  };
}

export default function HrEwaPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  const [maxPct, setMaxPct] = useState("50");
  const [flatFee, setFlatFee] = useState("49");
  const [minDays, setMinDays] = useState("5");
  const [adapter, setAdapter] = useState("sandbox_ewa_imps_v1");
  const [autoRecover, setAutoRecover] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [advanceSearch, setAdvanceSearch] = useState("");
  const [selectedAdvanceId, setSelectedAdvanceId] = useState<string | null>(null);

  const { data: resData, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["hr-ewa-overview"],
    queryFn: async () => {
      const res: any = await api.get("/hr/ewa/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const policy = resData?.policy || null;
  const stats = resData?.stats || {
    totalRequests: 0,
    disbursedAmountInr: 0,
    pendingRecoveryInr: 0,
    pendingApprovalCount: 0,
  };
  const requests: any[] = Array.isArray(resData?.requests) ? resData.requests : [];

  useEffect(() => {
    if (policy) {
      setMaxPct(String(policy.maxDrawdownPctOfEarned ?? 50));
      setFlatFee(String(policy.flatConvenienceFeeInr ?? 49));
      setMinDays(String(policy.minDaysWorkedRequired ?? 5));
      setAdapter(policy.payoutAdapter || "sandbox_ewa_imps_v1");
      setAutoRecover(policy.autoRecoverInPayroll !== false);
      setIsActive(policy.isActive !== false);
    }
  }, [policy]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-ewa-overview"] });

  const savePolicyMut = useMutation({
    mutationFn: async () =>
      api.put("/hr/ewa/policy", {
        maxDrawdownPctOfEarned: Number(maxPct),
        flatConvenienceFeeInr: Number(flatFee),
        minDaysWorkedRequired: Math.round(Number(minDays)),
        payoutAdapter: adapter,
        autoRecoverInPayroll: autoRecover,
        isActive,
      }),
    onSuccess: () => {
      toast.success("Earned Wage Access policy saved.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save EWA policy."),
  });

  const actionMut = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: "disburse" | "recover" | "reject" }) =>
      api.post(`/hr/ewa/requests/${id}/action`, { action }),
    onSuccess: () => {
      toast.success("EWA ledger updated.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process EWA action."),
  });

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    const pctNum = Number(maxPct);
    const feeNum = Number(flatFee);
    const daysNum = Number(minDays);
    if (!Number.isFinite(pctNum) || pctNum < 10 || pctNum > 80) {
      return toast.error("Max drawdown cap must be between 10% and 80%.");
    }
    if (!Number.isFinite(feeNum) || feeNum < 0 || feeNum > 5000) {
      return toast.error("Flat convenience fee must be between 0 and 5,000.");
    }
    if (!Number.isInteger(daysNum) || daysNum < 1 || daysNum > 31) {
      return toast.error("Minimum days worked must be a whole number between 1 and 31.");
    }
    savePolicyMut.mutate();
  };

  const filteredRequests = useMemo(() => {
    const q = advanceSearch.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter((r) => {
      const emp = `${r.employee?.firstName || ""} ${r.employee?.lastName || ""}`.toLowerCase();
      return (
        emp.includes(q) ||
        String(r.requestCode || "").toLowerCase().includes(q) ||
        String(r.status || "").toLowerCase().includes(q) ||
        String(r.payoutUtr || "").toLowerCase().includes(q)
      );
    });
  }, [requests, advanceSearch]);

  const selectedAdvance = useMemo(() => {
    if (filteredRequests.length === 0) return null;
    const found = filteredRequests.find((r) => r.id === selectedAdvanceId);
    return found || filteredRequests[0];
  }, [filteredRequests, selectedAdvanceId]);

  const selectedSchedule = useMemo(
    () => (selectedAdvance ? buildAdvanceSchedule(selectedAdvance) : null),
    [selectedAdvance],
  );

  const recoveredTotal = Math.max(
    0,
    Number(stats.disbursedAmountInr || 0) - Number(stats.pendingRecoveryInr || 0),
  );
  const overallRecoveryPct =
    Number(stats.disbursedAmountInr || 0) > 0
      ? Math.min(
          100,
          Math.round((recoveredTotal / Number(stats.disbursedAmountInr || 1)) * 100),
        )
      : 0;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Salary Advances & Earned Wage Access (EWA)"
        description="Configure zero-interest accrued salary drawdown guardrails, monitor active repayment schedules, and track automatic monthly payroll recovery."
        badge={
          <Link
            href="/hr/payroll/reimbursements-loans"
            className="inline-flex items-center gap-1.5 rounded-md border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
          >
            <i className="ph ph-bank text-xs" />
            <span>Loans &amp; Reimbursements</span>
            <i className="ph ph-arrow-up-right text-[11px]" />
          </Link>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/hr/payroll/reimbursements-loans?tab=loans">
                <i className="ph ph-credit-card text-sm" />
                <span>Employee Loans (02e)</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="primary">
              <Link href="/hr/payroll/variable-inputs">
                <span>Variable Inputs</span>
                <i className="ph ph-arrow-right text-sm" />
              </Link>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="inputs"
        periodLabel="02d Salary Advances"
        statusText={
          autoRecover
            ? "Auto-recovery in payroll enabled"
            : "Manual recovery mode"
        }
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <span>
              Activate the <code>earned-wage-access</code> add-on from the App Marketplace to offer on-demand earned salary access.
            </span>
            <Button asChild size="sm" variant="primary">
              <Link href="/tenant/addon">Open Marketplace</Link>
            </Button>
          </div>
        </Alert>
      ) : error ? (
        <Alert variant="ghost-danger">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span>{(error as any)?.message || "Failed to load EWA overview."}</span>
            <Button size="xs" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <PaydeskKpiTile
              label="Total Disbursed"
              icon="ph-duotone ph-hand-coins"
              value={formatCurrency(Number(stats.disbursedAmountInr || 0), currencyCode)}
              delta={{ value: `${overallRecoveryPct}% recovered`, tone: "success" }}
              benchmark="Cumulative EWA drawdowns"
              isLoading={isLoading}
            />
            <PaydeskKpiTile
              label="Pending Payroll Recovery"
              icon="ph-duotone ph-clock-countdown"
              value={formatCurrency(Number(stats.pendingRecoveryInr || 0), currencyCode)}
              delta={{
                value: autoRecover ? "Auto-deduct" : "Manual",
                tone: autoRecover ? "info" : "warning",
              }}
              benchmark="Scheduled against upcoming payroll run"
              isLoading={isLoading}
            />
            <PaydeskKpiTile
              label="Saved Drawdown Cap"
              icon="ph-duotone ph-shield-check"
              value={`${Number(policy?.maxDrawdownPctOfEarned ?? 50)}%`}
              delta={{
                value: isActive ? "Active" : "Paused",
                tone: isActive ? "success" : "warning",
              }}
              benchmark={`Min ${Number(policy?.minDaysWorkedRequired ?? 5)} worked days · Fee ${formatCurrency(Number(policy?.flatConvenienceFeeInr ?? 49), currencyCode)}`}
              isLoading={isLoading}
            />
            <PaydeskKpiTile
              label="Active Requests"
              icon="ph-duotone ph-list-checks"
              value={stats.totalRequests}
              delta={{
                value: `${stats.pendingApprovalCount || 0} pending`,
                tone: Number(stats.pendingApprovalCount || 0) > 0 ? "warning" : "success",
              }}
              benchmark="Employees with salary advance activity"
              isLoading={isLoading}
            />
          </div>

          {/* 02d Master-Detail Active Advances Panel */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left: Selectable Active Employee Advances List */}
            <Card className="overflow-hidden border border-border/80 bg-card shadow-xs lg:col-span-5">
              <PaydeskCardHeader
                title="Active Salary Advances"
                subtitle="Select an advance to inspect its repayment schedule & recovery progress"
                icon="ph-duotone ph-users-three"
                badge={{ label: `${filteredRequests.length}`, variant: "soft" }}
              />

              <div className="border-b border-border/60 bg-muted/20 px-4 py-2.5">
                <div className="relative">
                  <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" />
                  <Input
                    value={advanceSearch}
                    onChange={(e) => setAdvanceSearch(e.target.value)}
                    placeholder="Filter employee, code, UTR..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </div>

              {isLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Loading salary advances...
                </div>
              ) : filteredRequests.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    compact
                    illustration="wallet"
                    appearance="filled"
                    accent="primary"
                    backdrop="floor"
                    title="No active salary advances yet"
                    description="Employee Earned Wage Access drawdowns will appear here with automatic installment schedules."
                  />
                </div>
              ) : (
                <div className="max-h-[460px] divide-y divide-border/60 overflow-y-auto">
                  {filteredRequests.map((req) => {
                    const isSelected = selectedAdvance?.id === req.id;
                    const sched = buildAdvanceSchedule(req);
                    const empName = `${req.employee?.firstName || ""} ${req.employee?.lastName || ""}`.trim() || "Employee";
                    const dotStatus =
                      req.status === "recovered_in_payroll"
                        ? "ready"
                        : req.status === "rejected"
                          ? "missing"
                          : req.status === "requested"
                            ? "warning"
                            : "hold";

                    return (
                      <button
                        key={req.id}
                        type="button"
                        onClick={() => setSelectedAdvanceId(req.id)}
                        className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors ${
                          isSelected
                            ? "border-l-[3px] border-l-primary bg-primary/[0.06] dark:bg-primary/10"
                            : "hover:bg-muted/40"
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <PaydeskStatusDot status={dotStatus} ring={false} />
                            <span className="truncate text-xs font-semibold text-foreground sm:text-[13px]">
                              {empName}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span className="font-mono">{req.requestCode || req.id.slice(0, 8)}</span>
                            <span>·</span>
                            <span className="capitalize">
                              {String(req.status || "requested").replace(/_/g, " ")}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-sm font-bold text-foreground tabular-nums">
                            {formatCurrency(sched.advanceAmount, currencyCode)}
                          </span>
                          <Badge
                            variant={sched.paidCount >= sched.totalCount ? "success" : "soft"}
                            className="px-1.5 py-0 text-[10px] tabular-nums"
                          >
                            {sched.paidCount}/{sched.totalCount}
                          </Badge>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Right: Advance & Repayment Schedule Card */}
            <Card className="overflow-hidden border border-border/80 bg-card shadow-xs lg:col-span-7">
              {!selectedAdvance || !selectedSchedule ? (
                <div className="p-6">
                  <EmptyState
                    illustration="expenses"
                    appearance="filled"
                    accent="primary"
                    backdrop="floor"
                    title="Select a salary advance to view schedule"
                    description="Review advance principal, recovered balance, remaining payroll deduction, and month-by-month auto-recovery timeline."
                  />
                </div>
              ) : (
                <>
                  <PaydeskCardHeader
                    title="Advance & Repayment Schedule"
                    subtitle={`${
                      `${selectedAdvance.employee?.firstName || ""} ${selectedAdvance.employee?.lastName || ""}`.trim() ||
                      "Employee"
                    } · ${selectedAdvance.requestCode || "EWA"}`}
                    icon="ph-duotone ph-calendar-check"
                    badge={
                      <Badge
                        variant={
                          selectedAdvance.status === "recovered_in_payroll"
                            ? "success"
                            : selectedAdvance.status === "rejected"
                              ? "destructive"
                              : selectedAdvance.status === "requested"
                                ? "warning"
                                : "info"
                        }
                        className="capitalize text-[10px]"
                      >
                        {String(selectedAdvance.status || "requested").replace(/_/g, " ")}
                      </Badge>
                    }
                    action={
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedAdvance.employeeId && (
                          <Button asChild size="xs" variant="outline">
                            <Link href={`/hr/employees/${selectedAdvance.employeeId}`}>
                              <span>Profile</span>
                              <i className="ph ph-arrow-up-right text-xs" />
                            </Link>
                          </Button>
                        )}
                        {selectedAdvance.status === "requested" && (
                          <>
                            <Button
                              size="xs"
                              variant="primary"
                              disabled={actionMut.isPending}
                              onClick={() =>
                                actionMut.mutate({ id: selectedAdvance.id, action: "disburse" })
                              }
                            >
                              Disburse
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={actionMut.isPending}
                              onClick={() =>
                                actionMut.mutate({ id: selectedAdvance.id, action: "reject" })
                              }
                            >
                              Reject
                            </Button>
                          </>
                        )}
                        {selectedAdvance.status === "disbursed" && (
                          <Button
                            size="xs"
                            variant="success"
                            disabled={actionMut.isPending}
                            onClick={() =>
                              actionMut.mutate({ id: selectedAdvance.id, action: "recover" })
                            }
                          >
                            Mark Recovered
                          </Button>
                        )}
                      </div>
                    }
                  />

                  <CardContent className="space-y-5 p-4 sm:p-5">
                    {/* Advance / Paid Back / Remaining Mini KPIs */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-border/75 bg-muted/25 p-3.5">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Advance
                        </div>
                        <div className="mt-1 text-lg font-bold text-foreground tabular-nums">
                          {formatCurrency(selectedSchedule.advanceAmount, currencyCode)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          Net disbursed {formatCurrency(selectedSchedule.netDisbursed, currencyCode)}
                        </div>
                      </div>

                      <div className="rounded-xl border border-border/75 bg-emerald-500/[0.06] p-3.5 dark:bg-emerald-500/10">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Paid Back
                        </div>
                        <div className="mt-1 text-lg font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                          {formatCurrency(selectedSchedule.paidBack, currencyCode)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          {selectedSchedule.paidCount} of {selectedSchedule.totalCount} installment
                          {selectedSchedule.totalCount === 1 ? "" : "s"}
                        </div>
                      </div>

                      <div className="rounded-xl border border-border/75 bg-amber-500/[0.06] p-3.5 dark:bg-amber-500/10">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                          Remaining
                        </div>
                        <div className="mt-1 text-lg font-bold text-amber-700 tabular-nums dark:text-amber-300">
                          {formatCurrency(selectedSchedule.remaining, currencyCode)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {selectedAdvance.payoutUtr ? `UTR ${selectedAdvance.payoutUtr}` : "Auto-recovered in payroll"}
                        </div>
                      </div>
                    </div>

                    {/* HatchedBar Recovery Progress */}
                    <HatchedBar
                      percent={selectedSchedule.recoveryPct}
                      tone={selectedSchedule.recoveryPct >= 100 ? "success" : "primary"}
                      height="md"
                      label="Payroll recovery progress"
                      valueText={`${selectedSchedule.recoveryPct}% (${selectedSchedule.paidCount}/${selectedSchedule.totalCount})`}
                    />

                    {/* Month-by-Month Deduction Timeline */}
                    <div className="overflow-hidden rounded-xl border border-border/75">
                      <div className="flex items-center justify-between border-b border-border/70 bg-muted/35 px-4 py-2.5">
                        <span className="text-xs font-semibold text-foreground">
                          Month-by-Month Deduction Timeline
                        </span>
                        <Badge variant="info" className="text-[10px]">
                          Auto-recovered in payroll
                        </Badge>
                      </div>
                      <div>
                        {selectedSchedule.installments.map((inst) => (
                          <PaydeskDetailRow
                            key={inst.index}
                            label={`Installment ${inst.index} · ${inst.monthLabel}`}
                            subtitle={
                              inst.status === "recovered"
                                ? "Deducted & settled in closed payroll run"
                                : inst.status === "cancelled"
                                  ? "Advance rejected — no payroll deduction"
                                  : inst.status === "pending"
                                    ? "Starts once advance is disbursed"
                                    : "Auto-recovered in payroll"
                            }
                            status={
                              inst.status === "recovered"
                                ? "ready"
                                : inst.status === "cancelled"
                                  ? "missing"
                                  : "warning"
                            }
                            chip={
                              <Badge
                                variant={
                                  inst.status === "recovered"
                                    ? "success"
                                    : inst.status === "cancelled"
                                      ? "destructive"
                                      : inst.status === "pending"
                                        ? "warning"
                                        : "soft"
                                }
                                className="text-[10px] capitalize"
                              >
                                {inst.status === "scheduled"
                                  ? "Auto-recovered in payroll"
                                  : inst.status}
                              </Badge>
                            }
                            value={formatCurrency(inst.amount, currencyCode)}
                          />
                        ))}
                      </div>
                    </div>

                    <ExplainabilityStrip
                      tone="info"
                      compact
                      title="Automatic payroll reconciliation"
                      description="Disbursed salary advances automatically populate as pre-validated deductions in the employee's payslip during the next monthly pay run."
                      action={{
                        label: "View Loans & EMI (02e)",
                        href: "/hr/payroll/reimbursements-loans?tab=loans",
                      }}
                    />
                  </CardContent>
                </>
              )}
            </Card>
          </div>

          {/* Policy Guardrails + Full EWA Recovery Ledger */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="h-fit border border-border/80 rounded-xl bg-card shadow-xs lg:col-span-4">
              <CardHeader>
                <CardTitle className="text-base font-semibold">EWA Policy Guardrails</CardTitle>
                <CardDescription className="text-xs">
                  Configure drawdown caps, partner payout adapters, and automatic payroll recovery.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSavePolicy} className="space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Max Drawdown % of Accrued Salary (10–80%)
                    </label>
                    <input
                      required
                      type="number"
                      min={10}
                      max={80}
                      step="1"
                      value={maxPct}
                      onChange={(e) => setMaxPct(e.target.value)}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Flat Convenience Fee ({currencyCode})
                    </label>
                    <input
                      required
                      type="number"
                      min={0}
                      max={5000}
                      step="1"
                      value={flatFee}
                      onChange={(e) => setFlatFee(e.target.value)}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Minimum Days Worked (1–31)
                    </label>
                    <input
                      required
                      type="number"
                      min={1}
                      max={31}
                      step={1}
                      value={minDays}
                      onChange={(e) => setMinDays(e.target.value)}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Payout Partner Adapter
                    </label>
                    <select
                      value={adapter}
                      onChange={(e) => setAdapter(e.target.value)}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                    >
                      <option value="sandbox_ewa_imps_v1">Sandbox Instant IMPS (sandbox_ewa_imps_v1)</option>
                      <option value="refyne">Refyne India API</option>
                      <option value="salaryse">SalarySe Partner API</option>
                      <option value="razorpayx">RazorpayX Payouts</option>
                    </select>
                  </div>
                  <div className="space-y-2.5 rounded-lg border border-border/70 bg-muted/25 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-foreground">
                        Auto-recover disbursed advances in payroll
                      </span>
                      <Switch
                        checked={autoRecover}
                        onCheckedChange={setAutoRecover}
                        aria-label="Auto-recover disbursed advances in payroll"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-foreground">
                        Enable EWA program for employees
                      </span>
                      <Switch
                        checked={isActive}
                        onCheckedChange={setIsActive}
                        aria-label="Enable EWA program for employees"
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    disabled={savePolicyMut.isPending}
                    className="w-full"
                  >
                    {savePolicyMut.isPending ? "Saving Policy..." : "Save Policy"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs lg:col-span-8">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  EWA Drawdowns &amp; Payroll Recovery Ledger
                </CardTitle>
                <CardDescription className="text-xs">
                  Disbursed advances automatically reconcile against monthly payroll runs.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">Loading ledger...</p>
                ) : requests.length === 0 ? (
                  <EmptyState
                    compact
                    illustration="wallet"
                    appearance="filled"
                    accent="primary"
                    backdrop="floor"
                    title="No employee EWA drawdowns yet"
                    description="Once employees request an accrued salary advance, you can disburse and monitor automatic recovery here."
                  />
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-border/80">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border/80">
                          <th className="bg-muted/50 p-2.5 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                            Employee
                          </th>
                          <th className="bg-muted/50 p-2.5 text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                            Requested / Net
                          </th>
                          <th className="bg-muted/50 p-2.5 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                            Status / UTR
                          </th>
                          <th className="bg-muted/50 p-2.5 text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {requests.map((r) => (
                          <tr
                            key={r.id}
                            onClick={() => setSelectedAdvanceId(r.id)}
                            className={`cursor-pointer border-b border-border/60 transition-colors hover:bg-muted/40 ${
                              selectedAdvance?.id === r.id ? "bg-primary/[0.04]" : ""
                            }`}
                          >
                            <td className="p-2.5">
                              <div className="font-semibold text-foreground">
                                {r.employee?.firstName} {r.employee?.lastName}
                              </div>
                              <div className="font-mono text-[10px] text-muted-foreground">
                                {r.requestCode}
                              </div>
                            </td>
                            <td className="p-2.5 text-right tabular-nums">
                              <strong>
                                {formatCurrency(Number(r.requestedAmountInr || 0), currencyCode)}
                              </strong>
                              <div className="text-[10px] text-muted-foreground">
                                Net {formatCurrency(Number(r.netDisbursedInr || 0), currencyCode)}
                              </div>
                            </td>
                            <td className="p-2.5">
                              <Badge
                                variant={
                                  r.status === "recovered_in_payroll"
                                    ? "success"
                                    : r.status === "rejected"
                                      ? "destructive"
                                      : r.status === "requested"
                                        ? "warning"
                                        : "info"
                                }
                                className="capitalize"
                              >
                                {String(r.status).replace(/_/g, " ")}
                              </Badge>
                              {r.payoutUtr && (
                                <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                                  {r.payoutUtr}
                                </div>
                              )}
                            </td>
                            <td
                              className="space-x-1 p-2.5 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {r.status === "requested" && (
                                <>
                                  <Button
                                    size="xs"
                                    variant="primary"
                                    disabled={actionMut.isPending}
                                    onClick={() => actionMut.mutate({ id: r.id, action: "disburse" })}
                                  >
                                    Disburse
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="outline"
                                    disabled={actionMut.isPending}
                                    onClick={() => actionMut.mutate({ id: r.id, action: "reject" })}
                                  >
                                    Reject
                                  </Button>
                                </>
                              )}
                              {r.status === "disbursed" && (
                                <Button
                                  size="xs"
                                  variant="success"
                                  disabled={actionMut.isPending}
                                  onClick={() => actionMut.mutate({ id: r.id, action: "recover" })}
                                >
                                  Mark Recovered
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
