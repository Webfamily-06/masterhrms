"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import {
  HatchedBar,
  PayRunStageBar,
  BankCutoffClock,
  PaydeskCardHeader,
  PaydeskSettingRow,
  ExplainabilityStrip,
  formatCurrency,
  formatCompactCurrency,
  type BankRailWindow,
} from "@/components/payroll-ui";
import { toast } from "sonner";

interface RoutingFormState {
  autoPickCheapest: boolean;
  fallbackToSameDay: boolean;
  instantRailLimit: number;
  holdUntilTime: string;
  instantFee: number;
  sameDayFee: number;
  nextDayFee: number;
}

const DEFAULT_RULES: RoutingFormState = {
  autoPickCheapest: true,
  fallbackToSameDay: true,
  instantRailLimit: 500000,
  holdUntilTime: "07:00",
  instantFee: 5,
  sameDayFee: 2.5,
  nextDayFee: 0,
};

export default function SmartPaymentRoutingPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  const [form, setForm] = useState<RoutingFormState>(DEFAULT_RULES);
  const [selectedRailId, setSelectedRailId] = useState<string>("next-day");

  const { data: rulesData, isLoading: isLoadingRules } = useQuery<any>({
    queryKey: ["paydesk-routing-rules"],
    queryFn: () => paydeskApi.getRoutingRules(),
    refetchOnWindowFocus: false,
  });

  const { data: preview, isLoading: isLoadingPreview } = useQuery<any>({
    queryKey: ["paydesk-routing-preview", rulesData?.updatedAt, form.autoPickCheapest],
    queryFn: () => paydeskApi.previewRouting({}),
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (rulesData && typeof rulesData === "object" && Object.keys(rulesData).length > 0) {
      setForm({
        autoPickCheapest: Boolean(rulesData.autoPickCheapest ?? true),
        fallbackToSameDay: Boolean(rulesData.fallbackToSameDay ?? true),
        instantRailLimit: Number(rulesData.instantRailLimit ?? 500000),
        holdUntilTime: String(rulesData.holdUntilTime || "07:00"),
        instantFee: Number(rulesData.instantFee ?? 5),
        sameDayFee: Number(rulesData.sameDayFee ?? 2.5),
        nextDayFee: Number(rulesData.nextDayFee ?? 0),
      });
    }
  }, [rulesData]);

  const saveRulesMutation = useMutation({
    mutationFn: (patch: Partial<RoutingFormState>) =>
      paydeskApi.updateRoutingRules({ ...form, ...patch }),
    onSuccess: (updated) => {
      toast.success("Smart routing rules saved and applied to preview");
      queryClient.setQueryData(["paydesk-routing-rules"], updated);
      queryClient.invalidateQueries({ queryKey: ["paydesk-routing-preview"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save routing rules"),
  });

  const handleToggleAndSave = (field: "autoPickCheapest" | "fallbackToSameDay", value: boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    saveRulesMutation.mutate({ [field]: value });
  };

  // Extract rail summary buckets from preview
  const railsArray: any[] = Array.isArray(preview?.rails) ? preview.rails : [];
  const instantRail = railsArray.find((r) => r.rail === "IMPS") || {
    rail: "IMPS",
    count: 0,
    amount: 0,
    fees: 0,
  };
  const sameDayRail = railsArray.find((r) => r.rail === "RTGS") || {
    rail: "RTGS",
    count: 0,
    amount: 0,
    fees: 0,
  };
  const nextDayRail = railsArray.find((r) => r.rail === "NEFT") || {
    rail: "NEFT",
    count: 0,
    amount: 0,
    fees: 0,
  };

  const totalBeneficiaries = Number(preview?.totalBeneficiaries || 0);
  const totalFees = Number(preview?.totalFees || 0);
  const estimatedSavings = Number(preview?.estimatedSavings || 0);
  const oneRailTotalFees = Math.max(
    totalFees + estimatedSavings,
    totalBeneficiaries * Number(form.instantFee || 5),
  );
  const annualSavings = Math.round(estimatedSavings * 12);

  // Build BankCutoffClock rail windows dynamically with tenant currency
  const cutoffRails: BankRailWindow[] = useMemo(
    () => [
      {
        id: "instant",
        name: "Instant (IMPS / FPS)",
        cutoffLabel: "24/7",
        openHour: 6,
        cutoffHour: 18,
        is24x7: true,
        feeBadge: `${formatCurrency(form.instantFee, currency, { decimals: 2 })} / txn`,
        settlementWindow: `Credits in < 30 sec · Cap ${formatCompactCurrency(form.instantRailLimit, currency)}`,
        tone: "success",
      },
      {
        id: "same-day",
        name: "Same-day (RTGS)",
        cutoffLabel: "Cut-off 14:00",
        openHour: 6,
        cutoffHour: 14,
        feeBadge: `${formatCurrency(form.sameDayFee, currency, { decimals: 2 })} / txn`,
        settlementWindow: "High-value same business day credit",
        tone: "primary",
      },
      {
        id: "next-day",
        name: "Next-day (NEFT)",
        cutoffLabel: "Cut-off 18:00 · No fee",
        openHour: 6,
        cutoffHour: 18,
        feeBadge:
          form.nextDayFee <= 0
            ? "No fee"
            : `${formatCurrency(form.nextDayFee, currency, { decimals: 2 })} / txn`,
        settlementWindow: `Half-hourly clearing batches · Hold until ${form.holdUntilTime}`,
        tone: "neutral",
      },
    ],
    [form, currency],
  );

  const railSummaryCards = [
    {
      id: "instant",
      name: "Instant Rail (IMPS)",
      subtitle: "24/7 real-time credit under per-transfer cap",
      count: Number(instantRail.count || 0),
      amount: Number(instantRail.amount || 0),
      fees: Number(instantRail.fees || 0),
      perTxn: form.instantFee,
      sla: "< 30 seconds",
      badgeVariant: "success" as const,
      icon: "ph ph-lightning",
    },
    {
      id: "same-day",
      name: "Same-Day Rail (RTGS)",
      subtitle: "Priority high-value clearing before 14:00 cut-off",
      count: Number(sameDayRail.count || 0),
      amount: Number(sameDayRail.amount || 0),
      fees: Number(sameDayRail.fees || 0),
      perTxn: form.sameDayFee,
      sla: "Same business day",
      badgeVariant: "soft" as const,
      icon: "ph ph-clock-afternoon",
    },
    {
      id: "next-day",
      name: "Next-Day Batch (NEFT)",
      subtitle: "Zero-fee standard payroll batch settlement",
      count: Number(nextDayRail.count || 0),
      amount: Number(nextDayRail.amount || 0),
      fees: Number(nextDayRail.fees || 0),
      perTxn: form.nextDayFee,
      sla: "Zero fee · T+0/T+1",
      badgeVariant: "outline" as const,
      icon: "ph ph-bank",
    },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Smart Payment Routing"
        description="Minimize bank transfer fees by automatically matching each employee payout to the cheapest rail that meets payday."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={saveRulesMutation.isPending}
              onClick={() => saveRulesMutation.mutate({})}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-floppy-disk text-sm" />
              <span>{saveRulesMutation.isPending ? "Saving..." : "Save Routing Rules"}</span>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/disbursements">
                <i className="ph ph-arrow-left text-sm" />
                <span>Bulk Payment</span>
              </Link>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="pay"
        statusText={
          form.autoPickCheapest
            ? "Auto-pick cheapest rail active"
            : "Manual rail priority active"
        }
      />

      {/* Top Savings Hero Card */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success" className="gap-1">
                  <i className="ph ph-sparkle text-xs" />
                  <span>
                    Save {formatCurrency(annualSavings, currency)} / year
                  </span>
                </Badge>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {totalBeneficiaries} beneficiaries modeled
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Transfer fees this run
                  </div>
                  <div className="text-3xl font-black tracking-tight tabular-nums text-foreground mt-0.5">
                    {isLoadingPreview
                      ? "—"
                      : formatCurrency(totalFees, currency, { decimals: 2 })}
                  </div>
                </div>

                <div className="pl-4 border-l border-border/75">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    One rail for everything
                  </div>
                  <div className="text-xl font-bold tabular-nums text-muted-foreground line-through mt-0.5">
                    {isLoadingPreview
                      ? "—"
                      : formatCurrency(oneRailTotalFees, currency, { decimals: 2 })}
                  </div>
                </div>
              </div>

              {/* Count Split Chips: Instant / Same-day / Next-day */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Badge variant="success" className="tabular-nums text-[11px]">
                  Instant: {instantRail.count}
                </Badge>
                <Badge variant="soft" className="tabular-nums text-[11px]">
                  Same-day: {sameDayRail.count}
                </Badge>
                <Badge variant="outline" className="tabular-nums text-[11px]">
                  Next-day: {nextDayRail.count}
                </Badge>
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-muted/25 p-4 flex items-center justify-between gap-4 min-w-[260px]">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-foreground">Auto-pick cheapest rail</div>
                <p className="text-[11px] text-muted-foreground">
                  Routes eligible transfers to zero-fee batch before cut-off
                </p>
              </div>
              <Switch
                checked={form.autoPickCheapest}
                disabled={isLoadingRules || saveRulesMutation.isPending}
                onCheckedChange={(checked) => handleToggleAndSave("autoPickCheapest", checked)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Full-Width Bank Cut-Off Clock (06:00 - 18:00) */}
      <BankCutoffClock
        title="Bank cut-off clock"
        subtitle="Live 06:00–18:00 corporate rail settlement windows for smart routing"
        startHour={6}
        endHour={18}
        rails={cutoffRails}
        selectedRailId={selectedRailId}
        onSelectRail={(rail) => setSelectedRailId(rail.id)}
      />

      {/* 2-Column Grid: Left Fee Comparison + Right Routing Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left: Fee Comparison */}
        <Card>
          <PaydeskCardHeader
            title="Fee Comparison"
            subtitle="One-rail instant dispatch vs. Paydesk smart routing"
            icon="ph ph-chart-bar"
            badge={{
              label:
                estimatedSavings > 0
                  ? `${formatCurrency(estimatedSavings, currency, { decimals: 2 })} saved / run`
                  : "Optimized",
              variant: "success",
            }}
          />
          <CardContent className="p-5 space-y-5">
            <HatchedBar
              label="One rail for everything (All Instant)"
              valueText={formatCurrency(oneRailTotalFees, currency, { decimals: 2 })}
              percent={100}
              tone="amber"
              height="lg"
              sublabel={`${totalBeneficiaries} transfers × ${formatCurrency(form.instantFee, currency, { decimals: 2 })} instant fee`}
            />

            <HatchedBar
              label="Smart routing (Auto-split across rails)"
              valueText={formatCurrency(totalFees, currency, { decimals: 2 })}
              percent={
                oneRailTotalFees > 0
                  ? Math.max(4, Math.round((totalFees / oneRailTotalFees) * 100))
                  : 0
              }
              tone="success"
              height="lg"
              sublabel={`${nextDayRail.count} zero-fee batch · ${sameDayRail.count} same-day · ${instantRail.count} instant`}
            />

            <ExplainabilityStrip
              compact
              tone="success"
              title="Annualized fee reduction"
              description={`Across 12 monthly payroll cycles, smart routing keeps an estimated ${formatCurrency(annualSavings, currency)} in corporate treasury without delaying payday.`}
            />
          </CardContent>
        </Card>

        {/* Right: Routing Rules Card */}
        <Card className="overflow-hidden">
          <PaydeskCardHeader
            title="Routing Rules"
            subtitle="Guardrails governing automatic rail selection, fallback, and dispatch timing"
            icon="ph ph-sliders-horizontal"
          />
          <div>
            <PaydeskSettingRow
              title="Pick cheapest rail meeting payday"
              description="Automatically assign NEFT / zero-fee batch when cut-off allows on-time credit."
              icon="ph ph-coins"
              checked={form.autoPickCheapest}
              disabled={saveRulesMutation.isPending}
              onCheckedChange={(checked) => handleToggleAndSave("autoPickCheapest", checked)}
            />
            <PaydeskSettingRow
              title="Fallback to same-day on instant failure"
              description="Automatically re-route rejected IMPS transfers onto same-day clearing rails."
              icon="ph ph-arrows-clockwise"
              checked={form.fallbackToSameDay}
              disabled={saveRulesMutation.isPending}
              onCheckedChange={(checked) => handleToggleAndSave("fallbackToSameDay", checked)}
            />
            <PaydeskSettingRow
              title="Instant per-transfer cap"
              description="Transfers above this limit route to RTGS / batch clearing instead of instant rail."
              icon="ph ph-gauge"
              control={
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={10000}
                    step={25000}
                    value={form.instantRailLimit}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        instantRailLimit: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="h-8 w-28 text-xs text-right tabular-nums"
                  />
                </div>
              }
            />
            <PaydeskSettingRow
              title="Hold batch release until"
              description="Queue scheduled corporate bank files until treasury opening time (default 07:00 AM)."
              icon="ph ph-clock"
              control={
                <TimeSelect12h
                  value={form.holdUntilTime}
                  onChange={(val) =>
                    setForm((prev) => ({ ...prev, holdUntilTime: val || "07:00" }))
                  }
                  className="w-[230px]"
                  aria-label="Hold batch release until time"
                />
              }
            />
          </div>
          <div className="px-5 py-3 border-t border-border/70 bg-muted/15 flex justify-end">
            <Button
              size="sm"
              variant="primary"
              disabled={saveRulesMutation.isPending}
              onClick={() => saveRulesMutation.mutate({})}
              className="gap-1.5"
            >
              <i className="ph ph-check text-xs" />
              <span>{saveRulesMutation.isPending ? "Saving..." : "Apply & Save Rules"}</span>
            </Button>
          </div>
        </Card>
      </div>

      {/* 3 Rail Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {railSummaryCards.map((rail) => {
          const isSelected = selectedRailId === rail.id;
          return (
            <Card
              key={rail.id}
              className={
                isSelected ? "border-primary/50 ring-1 ring-primary/20 transition-all" : "transition-all"
              }
            >
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <i className={`${rail.icon} text-base`} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-foreground truncate">{rail.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{rail.sla}</div>
                    </div>
                  </div>
                  <Badge variant={rail.badgeVariant} className="text-[10px] shrink-0 tabular-nums">
                    {rail.perTxn <= 0
                      ? "No fee"
                      : `${formatCurrency(rail.perTxn, currency, { decimals: 2 })}/txn`}
                  </Badge>
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">{rail.subtitle}</p>

                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-border/60 text-xs">
                  <div>
                    <div className="text-[10px] uppercase text-muted-foreground">Transfers</div>
                    <div className="font-bold tabular-nums text-foreground mt-0.5">
                      {rail.count}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-muted-foreground">Volume</div>
                    <div className="font-bold tabular-nums text-foreground mt-0.5">
                      {formatCompactCurrency(rail.amount, currency)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase text-muted-foreground">Rail Fee</div>
                    <div className="font-bold tabular-nums text-foreground mt-0.5">
                      {formatCurrency(rail.fees, currency, { decimals: 2 })}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
