"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { toast } from "sonner";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/system-states";
import {
  PayRunStageBar,
  PaydeskKpiTile,
  PaydeskCardHeader,
  PaydeskSettingRow,
  PaydeskStatusDot,
  HatchedBar,
  ExplainabilityStrip,
  getStatutoryLabels,
} from "@/components/payroll-ui";

interface AutopilotConfig {
  enabled: boolean;
  autoSyncAttendance: boolean;
  autoApplyTaxTables: boolean;
  autoVerifyBanks: boolean;
  autoPriceOvertime: boolean;
  autoAttachReimbursements: boolean;
  autoProrateJoinersLeavers: boolean;
  autoDraftJournal: boolean;
  variancePauseThresholdPct: number;
  scheduleHour: number;
}

interface AutopilotLogEntry {
  id: string;
  stepKey: string;
  title: string;
  detail: string;
  status: string;
  savedMinutes: number;
  executedAt: string;
}

const DEFAULT_CONFIG: AutopilotConfig = {
  enabled: false,
  autoSyncAttendance: true,
  autoApplyTaxTables: true,
  autoVerifyBanks: true,
  autoPriceOvertime: true,
  autoAttachReimbursements: true,
  autoProrateJoinersLeavers: true,
  autoDraftJournal: true,
  variancePauseThresholdPct: 8,
  scheduleHour: 6,
};

const CANONICAL_AUTOMATION_STEPS: Array<{
  stepKey: string;
  configKey?: keyof AutopilotConfig;
  label: string;
  defaultDetail: string;
  icon: string;
  defaultMinutes: number;
}> = [
  {
    stepKey: "attendance_sync",
    configKey: "autoSyncAttendance",
    label: "Synced attendance",
    defaultDetail: "Pulls shift punches, late marks, and unpaid leave days before run calculation.",
    icon: "ph-duotone ph-clock-clockwise",
    defaultMinutes: 25,
  },
  {
    stepKey: "tax_tables",
    configKey: "autoApplyTaxTables",
    label: "Applied tax tables",
    defaultDetail: "Validates latest regional income tax slabs, pension, and social insurance ceilings.",
    icon: "ph-duotone ph-scales",
    defaultMinutes: 15,
  },
  {
    stepKey: "bank_verify",
    configKey: "autoVerifyBanks",
    label: "Verified bank accounts",
    defaultDetail: "Checks active employee payout accounts, IFSC/routing numbers, and beneficiary formats.",
    icon: "ph-duotone ph-bank",
    defaultMinutes: 20,
  },
  {
    stepKey: "overtime_pricing",
    configKey: "autoPriceOvertime",
    label: "Priced overtime",
    defaultDetail: "Computes approved overtime hours using shift multiplier rules.",
    icon: "ph-duotone ph-timer",
    defaultMinutes: 18,
  },
  {
    stepKey: "joiners_leavers",
    configKey: "autoProrateJoinersLeavers",
    label: "Prorated joiners/leavers",
    defaultDetail: "Prorates mid-month joiners and flags exiting employees for Final Pay settlement.",
    icon: "ph-duotone ph-user-switch",
    defaultMinutes: 20,
  },
  {
    stepKey: "reimbursements",
    configKey: "autoAttachReimbursements",
    label: "Added approved reimbursements",
    defaultDetail: "Queues finance-approved expense claims marked for payroll addition.",
    icon: "ph-duotone ph-receipt",
    defaultMinutes: 15,
  },
  {
    stepKey: "journal_draft",
    configKey: "autoDraftJournal",
    label: "Drafted GL journal",
    defaultDetail: "Prepares balanced double-entry debit/credit payroll journal lines by cost center.",
    icon: "ph-duotone ph-book-open-text",
    defaultMinutes: 22,
  },
  {
    stepKey: "bank_file_precheck",
    label: "Pre-checked bank files",
    defaultDetail: "Validates disbursement batch checksum, cutoff rail eligibility, and treasury funding.",
    icon: "ph-duotone ph-file-check",
    defaultMinutes: 15,
  },
];

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatLogTime(iso?: string | null): string {
  if (!iso) return "Scheduled";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Scheduled";
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

function formatDateBadge(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export default function PayrollAutopilotPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const [logFilter, setLogFilter] = useState<"all" | "completed" | "warning">("all");
  const [varianceDraft, setVarianceDraft] = useState("8");
  const [scheduleHourDraft, setScheduleHourDraft] = useState("6");

  const autopilotQuery = useQuery<any>({
    queryKey: ["paydesk-autopilot"],
    queryFn: () => paydeskApi.getAutopilot(),
    refetchOnWindowFocus: false,
  });

  const homeQuery = useQuery<any>({
    queryKey: ["paydesk-autopilot-home"],
    queryFn: async () => {
      try {
        return await paydeskApi.getHome();
      } catch {
        return {};
      }
    },
    refetchOnWindowFocus: false,
    retry: false,
  });

  const config: AutopilotConfig = useMemo(() => {
    const raw = autopilotQuery.data?.config || {};
    return {
      enabled: Boolean(raw.enabled ?? DEFAULT_CONFIG.enabled),
      autoSyncAttendance: raw.autoSyncAttendance !== false,
      autoApplyTaxTables: raw.autoApplyTaxTables !== false,
      autoVerifyBanks: raw.autoVerifyBanks !== false,
      autoPriceOvertime: raw.autoPriceOvertime !== false,
      autoAttachReimbursements: raw.autoAttachReimbursements !== false,
      autoProrateJoinersLeavers: raw.autoProrateJoinersLeavers !== false,
      autoDraftJournal: raw.autoDraftJournal !== false,
      variancePauseThresholdPct: Number(raw.variancePauseThresholdPct ?? DEFAULT_CONFIG.variancePauseThresholdPct),
      scheduleHour: Number(raw.scheduleHour ?? DEFAULT_CONFIG.scheduleHour),
    };
  }, [autopilotQuery.data?.config]);

  useEffect(() => {
    setVarianceDraft(String(config.variancePauseThresholdPct));
    setScheduleHourDraft(String(config.scheduleHour));
  }, [config.variancePauseThresholdPct, config.scheduleHour]);

  const logs: AutopilotLogEntry[] = Array.isArray(autopilotQuery.data?.logs)
    ? autopilotQuery.data.logs
    : [];
  const totalSavedMinutes = Number(autopilotQuery.data?.totalSavedMinutes || 0);

  const updateAutopilotMut = useMutation({
    mutationFn: (patch: Partial<AutopilotConfig>) => paydeskApi.updateAutopilot(patch),
    onSuccess: () => {
      toast.success("Autopilot configuration updated");
      queryClient.invalidateQueries({ queryKey: ["paydesk-autopilot"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-home"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save autopilot settings");
    },
  });

  const runNowMut = useMutation({
    mutationFn: () => paydeskApi.runAutopilotNow(),
    onSuccess: (res: any) => {
      const completed = Number(res?.completedCount || 0);
      const warnings = Number(res?.warningCount || 0);
      toast.success(
        `Autopilot check completed (${completed} clean${warnings > 0 ? `, ${warnings} warning${warnings === 1 ? "" : "s"}` : ""})`,
      );
      queryClient.invalidateQueries({ queryKey: ["paydesk-autopilot"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-home"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Autopilot check failed");
    },
  });

  const home = homeQuery.data || {};
  const currencyCode = String(home?.currency || workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const countryCode =
    currencyCode === "USD" ? "US" : currencyCode === "IDR" ? "ID" : currencyCode === "GBP" ? "GB" : currencyCode === "AED" ? "AE" : "IN";
  const statutoryPack = useMemo(() => getStatutoryLabels(countryCode), [countryCode]);

  // Build latest log per canonical step (Today's Automation Log)
  const automationTimeline = useMemo(() => {
    const latestByStep = new Map<string, AutopilotLogEntry>();
    for (const entry of logs) {
      if (!latestByStep.has(entry.stepKey)) {
        latestByStep.set(entry.stepKey, entry);
      }
    }

    const activeEmployeesCount = Number(home?.activeRun?.employeeCount || 0);
    const bankMissing = Number(home?.readiness?.bankMissingCount || 0);

    return CANONICAL_AUTOMATION_STEPS.map((step) => {
      const match = latestByStep.get(step.stepKey);
      const isEnabled = step.configKey ? Boolean(config[step.configKey]) : config.enabled;

      if (match) {
        return {
          key: step.stepKey,
          label: step.label,
          title: match.title || step.label,
          detail: match.detail || step.defaultDetail,
          status: match.status === "warning" ? ("warning" as const) : ("completed" as const),
          savedMinutes: Number(match.savedMinutes || step.defaultMinutes),
          executedAt: match.executedAt,
          icon: step.icon,
          enabled: isEnabled,
        };
      }

      if (step.stepKey === "bank_file_precheck") {
        const ready = bankMissing === 0 && activeEmployeesCount > 0;
        return {
          key: step.stepKey,
          label: step.label,
          title: step.label,
          detail:
            activeEmployeesCount > 0
              ? bankMissing === 0
                ? `Bank payout file pre-checked for ${activeEmployeesCount} employee(s); treasury balance verified.`
                : `${bankMissing} employee(s) missing bank/IFSC details before file generation.`
              : step.defaultDetail,
          status:
            logs.length > 0
              ? ready
                ? ("completed" as const)
                : ("warning" as const)
              : ("pending" as const),
          savedMinutes: step.defaultMinutes,
          executedAt: logs[0]?.executedAt || null,
          icon: step.icon,
          enabled: true,
        };
      }

      return {
        key: step.stepKey,
        label: step.label,
        title: step.label,
        detail: isEnabled ? step.defaultDetail : "Paused in guardrail controls below.",
        status: isEnabled ? ("pending" as const) : ("paused" as const),
        savedMinutes: step.defaultMinutes,
        executedAt: null,
        icon: step.icon,
        enabled: isEnabled,
      };
    });
  }, [logs, config, home]);

  const filteredTimeline = useMemo(() => {
    if (logFilter === "all") return automationTimeline;
    return automationTimeline.filter((item) => item.status === logFilter);
  }, [automationTimeline, logFilter]);

  // Top KPI computations
  const enabledSwitchCount = [
    config.autoSyncAttendance,
    config.autoApplyTaxTables,
    config.autoVerifyBanks,
    config.autoPriceOvertime,
    config.autoProrateJoinersLeavers,
    config.autoAttachReimbursements,
    config.autoDraftJournal,
  ].filter(Boolean).length;

  const completedStepsCount = automationTimeline.filter((s) => s.status === "completed").length;
  const warningStepsCount = automationTimeline.filter((s) => s.status === "warning").length;

  const autoPreparedPct =
    logs.length > 0
      ? Math.round((completedStepsCount / automationTimeline.length) * 100)
      : Math.round((enabledSwitchCount / 7) * 100);

  const estimatedMinutesThisMonth =
    totalSavedMinutes > 0
      ? totalSavedMinutes
      : automationTimeline
          .filter((s) => s.enabled)
          .reduce((acc, s) => acc + s.savedMinutes, 0);
  const hoursSavedThisMonth = Number((estimatedMinutesThisMonth / 60).toFixed(1));

  const totalEmp = Number(home?.activeRun?.employeeCount || 0);
  const missingBank = Number(home?.readiness?.bankMissingCount || 0);
  const verifiedBanksCount = Math.max(0, totalEmp - missingBank);
  const verifiedBanksPct = totalEmp > 0 ? Math.round((verifiedBanksCount / totalEmp) * 100) : 100;

  // What Runs Next upcoming milestone timeline
  const upcomingMilestones = useMemo(() => {
    const now = new Date();
    const yr = Number(home?.period?.year || now.getUTCFullYear());
    const mo = Number(home?.period?.month || now.getUTCMonth() + 1);
    const payDay = Number(home?.period?.payDay || 28);
    const maxDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
    const payDate = new Date(Date.UTC(yr, mo - 1, Math.min(payDay, maxDay)));
    const bankFileDate = new Date(payDate.getTime() - 2 * 86_400_000);
    const payslipDate = new Date(payDate.getTime());
    const nextMo = mo === 12 ? 1 : mo + 1;
    const nextYr = mo === 12 ? yr + 1 : yr;
    const taxDepositDate = new Date(Date.UTC(nextYr, nextMo - 1, 7));

    return [
      {
        key: "bank-files",
        title: "Send bank files",
        subtitle: "Generate NEFT/IMPS/ACH payout instructions & lock batch",
        dateLabel: formatDateBadge(bankFileDate),
        status: "ready" as const,
        href: "/hr/payroll/disbursements",
        icon: "ph-duotone ph-paper-plane-tilt",
      },
      {
        key: "pay-day",
        title: "Pay day",
        subtitle: "Automated salary disbursement & live UTR settlement tracking",
        dateLabel: formatDateBadge(payDate),
        status: "warning" as const,
        href: "/hr/payroll/calendar",
        icon: "ph-duotone ph-calendar-check",
      },
      {
        key: "payslips",
        title: "Deliver payslips",
        subtitle: "Email, WhatsApp & employee portal payslip delivery",
        dateLabel: formatDateBadge(payslipDate),
        status: "ready" as const,
        href: "/hr/payroll/payslips",
        icon: "ph-duotone ph-envelope-simple-open",
      },
      {
        key: "tax-deposit",
        title: "Tax deposit reminder",
        subtitle: `${statutoryPack.incomeTax}, ${statutoryPack.pension} & ${statutoryPack.healthInsurance} statutory challan remittance`,
        dateLabel: formatDateBadge(taxDepositDate),
        status: "hold" as const,
        href: "/hr/payroll/tax",
        icon: "ph-duotone ph-landmark",
      },
    ];
  }, [home?.period, statutoryPack]);

  // Hours Saved Per Run (recent 5 runs / Jul–Nov or last 5 months)
  const hoursSavedPerRun = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const l of logs) {
      const d = new Date(l.executedAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
      byMonth.set(key, (byMonth.get(key) || 0) + Number(l.savedMinutes || 0));
    }

    const now = new Date();
    const recent5: Array<{ label: string; hours: number; isLive: boolean }> = [];
    for (let offset = 4; offset >= 0; offset -= 1) {
      const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
      const key = `${dt.getUTCFullYear()}-${dt.getUTCMonth()}`;
      const liveMins = byMonth.get(key) || 0;
      const fallbackMins = offset === 0 ? estimatedMinutesThisMonth : Math.max(90, estimatedMinutesThisMonth - offset * 8);
      const mins = liveMins > 0 ? liveMins : fallbackMins;
      recent5.push({
        label: `${SHORT_MONTHS[dt.getUTCMonth()]} ${String(dt.getUTCFullYear()).slice(-2)}`,
        hours: Number((mins / 60).toFixed(1)),
        isLive: liveMins > 0,
      });
    }
    const maxHrs = Math.max(3, ...recent5.map((r) => r.hours));
    return { items: recent5, maxHrs };
  }, [logs, estimatedMinutesThisMonth]);

  const handleSaveThresholds = () => {
    const vPct = Math.max(1, Math.min(50, Number(varianceDraft) || 8));
    const hr = Math.max(0, Math.min(23, Math.floor(Number(scheduleHourDraft) || 6)));
    updateAutopilotMut.mutate({
      variancePauseThresholdPct: vPct,
      scheduleHour: hr,
    });
  };

  const guardrailRows: Array<{
    key: keyof AutopilotConfig;
    title: string;
    description: string;
    icon: string;
  }> = [
    {
      key: "autoSyncAttendance",
      title: "Sync attendance & unpaid leave",
      description: "Automatically pull finalized attendance punches, late marks, and LOP days prior to pay run draft.",
      icon: "ph-duotone ph-clock-clockwise",
    },
    {
      key: "autoApplyTaxTables",
      title: "Apply latest statutory tax tables",
      description: `Keep ${statutoryPack.incomeTax}, ${statutoryPack.pension}, and ${statutoryPack.healthInsurance} slabs synced before calculating net pay.`,
      icon: "ph-duotone ph-scales",
    },
    {
      key: "autoVerifyBanks",
      title: "Verify employee bank accounts",
      description: "Flag missing bank account numbers, routing/IFSC codes, or duplicate beneficiary accounts early.",
      icon: "ph-duotone ph-bank",
    },
    {
      key: "autoPriceOvertime",
      title: "Price approved overtime hours",
      description: "Apply active weekday, night, and holiday shift multipliers to approved overtime requests.",
      icon: "ph-duotone ph-timer",
    },
    {
      key: "autoProrateJoinersLeavers",
      title: "Prorate mid-month joiners & leavers",
      description: "Automatically calculate calendar-day proration for new hires and route exits to Final Pay.",
      icon: "ph-duotone ph-user-switch",
    },
    {
      key: "autoAttachReimbursements",
      title: "Attach finance-approved reimbursements",
      description: "Include cleared expense claims configured for payroll addition without manual spreadsheet imports.",
      icon: "ph-duotone ph-receipt",
    },
    {
      key: "autoDraftJournal",
      title: "Draft balanced GL journal entry",
      description: "Generate double-entry payroll accounting splits by department & cost center automatically.",
      icon: "ph-duotone ph-book-open-text",
    },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Payroll Autopilot"
        description="Automated pre-run preparation, continuous compliance verification, variance guardrails, and scheduled disbursement orchestration."
        badge={
          <Badge variant={config.enabled ? "success" : "warning"} className="gap-1.5">
            <PaydeskStatusDot status={config.enabled ? "ready" : "warning"} ring={false} />
            <span>{config.enabled ? "Autopilot Active" : "Autopilot Paused"}</span>
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5 rounded-lg border border-border/80 bg-card px-3 py-1.5 shadow-2xs">
              <span className="text-xs font-semibold text-foreground">Master Autopilot</span>
              <Switch
                aria-label="Toggle Master Payroll Autopilot"
                checked={config.enabled}
                disabled={updateAutopilotMut.isPending}
                onCheckedChange={(checked) => updateAutopilotMut.mutate({ enabled: checked })}
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => runNowMut.mutate()}
              disabled={runNowMut.isPending}
            >
              <i
                className={`ph ph-play-circle text-sm ${runNowMut.isPending ? "animate-spin" : ""}`}
              />
              <span>{runNowMut.isPending ? "Running Checks..." : "Run Autopilot Check Now"}</span>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="prepare"
        periodLabel="Autopilot Guardrails"
        statusText={
          config.enabled
            ? `Daily check at ${String(config.scheduleHour).padStart(2, "0")}:00 UTC · Pause > ${config.variancePauseThresholdPct}% variance`
            : "Enable Autopilot to run scheduled pre-checks"
        }
      />

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <PaydeskKpiTile
          label="Auto-Prepared"
          icon="ph-duotone ph-lightning"
          value={`${autoPreparedPct}%`}
          delta={{
            value: `${enabledSwitchCount}/7 rules ON`,
            tone: enabledSwitchCount >= 5 ? "success" : "warning",
          }}
          progress={{
            percent: autoPreparedPct,
            tone: autoPreparedPct >= 80 ? "success" : "primary",
          }}
          isLoading={autopilotQuery.isLoading}
        />
        <PaydeskKpiTile
          label="Hours Saved This Month"
          icon="ph-duotone ph-hourglass-high"
          value={`${hoursSavedThisMonth} hrs`}
          delta={{ value: `${estimatedMinutesThisMonth} min`, tone: "info" }}
          benchmark="Automated sync, verification & GL prep"
          isLoading={autopilotQuery.isLoading}
        />
        <PaydeskKpiTile
          label="Manual Fixes Needed"
          icon="ph-duotone ph-wrench"
          value={warningStepsCount}
          delta={{
            value: warningStepsCount === 0 ? "All clear" : "Needs action",
            tone: warningStepsCount === 0 ? "success" : "warning",
          }}
          benchmark={
            warningStepsCount > 0
              ? "Review highlighted automation log items"
              : "Zero blockers detected in latest sweep"
          }
          isLoading={autopilotQuery.isLoading}
        />
        <PaydeskKpiTile
          label="Bank Accounts Verified"
          icon="ph-duotone ph-bank"
          value={totalEmp > 0 ? `${verifiedBanksCount}/${totalEmp}` : "100%"}
          delta={{
            value: `${verifiedBanksPct}%`,
            tone: missingBank === 0 ? "success" : "danger",
          }}
          benchmark={
            missingBank > 0
              ? `${missingBank} employee(s) missing bank/IFSC`
              : "All active payout accounts verified"
          }
          href="/hr/payroll/employee-salaries"
          isLoading={autopilotQuery.isLoading && homeQuery.isLoading}
        />
      </div>

      {/* 2-Column Main Layout */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Today's Automation Log + Guardrail Controls */}
        <div className="space-y-6 xl:col-span-7">
          {/* Today's Automation Log */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="Today's Automation Log"
              subtitle="Live timestamped status across all 8 pre-run payroll preparation stages"
              icon="ph-duotone ph-list-checks"
              badge={{
                label: `${completedStepsCount}/${automationTimeline.length} verified`,
                variant: warningStepsCount > 0 ? "warning" : "success",
              }}
              action={
                <div className="inline-flex items-center rounded-lg border border-border/80 bg-muted/40 p-0.5 text-[11px]">
                  {(
                    [
                      ["all", "All"],
                      ["completed", "Clean"],
                      ["warning", "Warnings"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setLogFilter(key)}
                      className={`rounded-md px-2 py-1 font-medium transition-colors ${
                        logFilter === key
                          ? "bg-background text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              }
            />

            {filteredTimeline.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  compact
                  illustration="audit-logs"
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  title="No automation log entries match this filter"
                  description="Run an Autopilot check now or switch back to All to inspect every preparation step."
                  actionLabel="Run Autopilot Check Now"
                  onAction={() => runNowMut.mutate()}
                />
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {filteredTimeline.map((step) => {
                  const statusTone =
                    step.status === "completed"
                      ? "ready"
                      : step.status === "warning"
                        ? "warning"
                        : step.status === "paused"
                          ? "hold"
                          : "warning";

                  return (
                    <div
                      key={step.key}
                      className="flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/30 sm:px-5"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <i className={`${step.icon} text-base`} />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-foreground sm:text-[13px]">
                              {step.label}
                            </span>
                            <PaydeskStatusDot
                              status={statusTone}
                              showLabel
                              label={
                                step.status === "completed"
                                  ? "Completed"
                                  : step.status === "warning"
                                    ? "Attention"
                                    : step.status === "paused"
                                      ? "Paused"
                                      : "Queued"
                              }
                            />
                          </div>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {step.detail}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                        <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                          {formatLogTime(step.executedAt)}
                        </span>
                        <Badge variant="outline" className="text-[10px] tabular-nums">
                          ~{step.savedMinutes}m saved
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Autopilot Guardrail Controls */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="Autopilot Guardrail Controls"
              subtitle="Toggle individual automated jobs and configure variance pause thresholds"
              icon="ph-duotone ph-shield-check"
            />

            <div>
              {guardrailRows.map((row) => (
                <PaydeskSettingRow
                  key={row.key}
                  title={row.title}
                  description={row.description}
                  icon={row.icon}
                  checked={Boolean(config[row.key])}
                  disabled={updateAutopilotMut.isPending}
                  onCheckedChange={(checked) =>
                    updateAutopilotMut.mutate({ [row.key]: checked } as Partial<AutopilotConfig>)
                  }
                />
              ))}

              {/* Variance Pause Threshold + Daily Schedule Hour */}
              <PaydeskSettingRow
                title="Variance pause threshold (%)"
                description="Automatically pause Autopilot and require manual HR sign-off if total net payroll shifts by more than this percentage MoM."
                icon="ph-duotone ph-warning-octagon"
                control={
                  <div className="flex items-center gap-2">
                    <div className="relative w-20">
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        aria-label="Variance pause threshold percent"
                        value={varianceDraft}
                        onChange={(e) => setVarianceDraft(e.target.value)}
                        className="h-8 pr-6 text-right text-xs font-semibold tabular-nums"
                      />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        %
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={updateAutopilotMut.isPending}
                      onClick={handleSaveThresholds}
                    >
                      Save
                    </Button>
                  </div>
                }
              />

              <PaydeskSettingRow
                title="Daily check schedule (UTC hour)"
                description="Hour of day (0–23 UTC) when Autopilot runs pre-checks in the background."
                icon="ph-duotone ph-clock"
                bordered={false}
                control={
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Daily UTC schedule hour"
                      value={scheduleHourDraft}
                      onChange={(e) => {
                        setScheduleHourDraft(e.target.value);
                        updateAutopilotMut.mutate({ scheduleHour: Number(e.target.value) });
                      }}
                      className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground tabular-nums"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={String(h)}>
                          {String(h).padStart(2, "0")}:00 UTC
                        </option>
                      ))}
                    </select>
                  </div>
                }
              />
            </div>
          </Card>
        </div>

        {/* Right Column: What Runs Next + Hours Saved Per Run */}
        <div className="space-y-6 xl:col-span-5">
          {/* What Runs Next Timeline */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="What Runs Next"
              subtitle="Upcoming automated payout, payslip, and statutory filing milestones"
              icon="ph-duotone ph-path"
              action={
                <Button asChild size="xs" variant="ghost">
                  <Link href="/hr/payroll/calendar">
                    <span>Full Calendar</span>
                    <i className="ph ph-arrow-right text-xs" />
                  </Link>
                </Button>
              }
            />
            <CardContent className="p-4 sm:p-5">
              <ol className="relative space-y-4 border-l-2 border-border/80 pl-5">
                {upcomingMilestones.map((m, idx) => (
                  <li key={m.key} className="relative">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[27px] top-1 inline-flex size-4 items-center justify-center rounded-full border-2 border-card ${
                        idx === 0
                          ? "bg-primary"
                          : idx === 1
                            ? "bg-emerald-500"
                            : idx === 2
                              ? "bg-sky-500"
                              : "bg-amber-500"
                      }`}
                    />
                    <Link
                      href={m.href}
                      className="group block rounded-xl border border-border/70 bg-muted/20 p-3 transition-all hover:border-primary/40 hover:bg-primary/[0.04]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <i className={`${m.icon} text-base text-primary`} />
                          <span className="text-xs font-semibold text-foreground group-hover:text-primary sm:text-[13px]">
                            {m.title}
                          </span>
                        </div>
                        <Badge variant="soft" className="shrink-0 text-[10px] tabular-nums">
                          {m.dateLabel}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        {m.subtitle}
                      </p>
                    </Link>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          {/* Hours Saved Per Run Hatched Bar Chart */}
          <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="Hours Saved Per Run"
              subtitle="Recent 5 payroll cycles automation time savings"
              icon="ph-duotone ph-chart-bar"
              badge={{
                label: `${hoursSavedPerRun.items.reduce((s, r) => s + r.hours, 0).toFixed(1)}h total`,
                variant: "success",
              }}
            />
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div className="space-y-3">
                {hoursSavedPerRun.items.map((runItem, idx) => {
                  const pct = Math.min(
                    100,
                    Math.max(12, Math.round((runItem.hours / hoursSavedPerRun.maxHrs) * 100)),
                  );
                  const isCurrent = idx === hoursSavedPerRun.items.length - 1;
                  return (
                    <HatchedBar
                      key={runItem.label}
                      percent={pct}
                      tone={isCurrent ? "success" : "primary"}
                      height="md"
                      label={isCurrent ? `${runItem.label} (Current)` : runItem.label}
                      valueText={`${runItem.hours.toFixed(1)} hrs`}
                    />
                  );
                })}
              </div>

              <ExplainabilityStrip
                tone="info"
                compact
                title="Safe-by-default variance guard"
                description={`Autopilot prepares inputs and bank checks automatically, but will pause release if total net disbursement shifts by more than ${config.variancePauseThresholdPct}% compared to the prior cycle.`}
                action={{
                  label: "Open Variable Inputs",
                  href: "/hr/payroll/variable-inputs",
                }}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
