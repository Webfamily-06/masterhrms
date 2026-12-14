"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PayRunStageBar,
  WaterfallBridgeChart,
  PaydeskCardHeader,
  PaydeskDetailRow,
  formatCurrency,
  formatCompactCurrency,
  type WaterfallStep,
} from "@/components/payroll-ui";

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

function formatPeriodShort(month?: number, year?: number): string {
  if (!month || !year) return "Current Period";
  return `${SHORT_MONTHS[(month - 1) % 12] || "M" + month} ${year}`;
}

export default function PayrollRunBridgePage() {
  const params = useParams();
  const runId = String(params?.id || "latest");
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  const [selectedDriverLabel, setSelectedDriverLabel] = useState<string | null>(null);

  const { data: bridge, isLoading } = useQuery<any>({
    queryKey: ["paydesk-run-bridge", runId],
    enabled: Boolean(runId),
    queryFn: () => paydeskApi.getRunBridge(runId),
    refetchOnWindowFocus: false,
  });

  const currentRun = bridge?.run || null;
  const previousRun = bridge?.previousRun || null;
  const rawWaterfall: any[] = Array.isArray(bridge?.waterfall) ? bridge.waterfall : [];
  const departmentDeltas: any[] = Array.isArray(bridge?.departmentDeltas)
    ? bridge.departmentDeltas
    : [];
  const biggestMovers: any[] = Array.isArray(bridge?.biggestMovers) ? bridge.biggestMovers : [];

  const priorNet = Number(previousRun?.totalNet || 0);
  const currentNet = Number(currentRun?.totalNet || 0);
  const netDelta = Number(bridge?.netDelta ?? currentNet - priorNet);
  const netDeltaPct = Number(
    bridge?.netDeltaPct ?? (priorNet > 0 ? ((currentNet - priorNet) / priorNet) * 100 : 0),
  );

  const priorHeadcount = Number(previousRun?.employeeCount || 0);
  const currentHeadcount = Number(currentRun?.employeeCount || 0);
  const headcountDelta = currentHeadcount - priorHeadcount;

  const priorLabel = previousRun
    ? formatPeriodShort(previousRun.periodMonth, previousRun.periodYear)
    : "Prior Month";
  const currentLabel = currentRun
    ? formatPeriodShort(currentRun.periodMonth, currentRun.periodYear)
    : "Current Month";

  // Map backend waterfall delta items into WaterfallStep[]
  const waterfallSteps: WaterfallStep[] = useMemo(() => {
    const deltaItems = rawWaterfall.filter((w) => w.type === "delta");
    const categoryByKey: Record<string, string> = {
      joiners: "Headcount",
      leavers: "Headcount",
      merit_base: "Base Pay",
      overtime: "Attendance",
      shift_allowance: "Allowances",
      variable_bonus: "Variable Pay",
      reimbursements: "Claims",
      advances_loans: "Recoveries",
      tax_statutory: "Statutory",
    };

    const defaultSteps: WaterfallStep[] = [
      { id: "joiners", label: "New Joiners", delta: 0, category: "Headcount" },
      { id: "leavers", label: "Leavers & Exits", delta: 0, category: "Headcount" },
      { id: "merit_base", label: "Merit / Base", delta: 0, category: "Base Pay" },
      { id: "overtime", label: "Overtime", delta: 0, category: "Attendance" },
      { id: "shift_allowance", label: "Shift Allowance", delta: 0, category: "Allowances" },
      { id: "variable_bonus", label: "Variable & Bonuses", delta: 0, category: "Variable Pay" },
      { id: "reimbursements", label: "Reimbursements", delta: 0, category: "Claims" },
      { id: "advances_loans", label: "Advances Recovered", delta: 0, category: "Recoveries" },
      { id: "tax_statutory", label: "Tax & Statutory", delta: 0, category: "Statutory" },
    ];

    if (deltaItems.length === 0) return defaultSteps;

    return deltaItems.map((item) => ({
      id: item.key,
      label: item.label,
      delta: Number(item.amount || 0),
      category: categoryByKey[item.key] || "Driver",
      detail:
        Number(item.amount || 0) === 0
          ? "No variance vs prior month"
          : `${Number(item.amount) > 0 ? "Increased" : "Reduced"} net pay relative to ${priorLabel}`,
    }));
  }, [rawWaterfall, priorLabel]);

  // Top positive & negative drivers for explainability strip
  const driverSummaryText = useMemo(() => {
    const nonZero = waterfallSteps.filter((s) => Math.abs(s.delta) > 0.01);
    if (nonZero.length === 0) {
      return `Net payroll remained steady between ${priorLabel} and ${currentLabel}.`;
    }
    const sorted = [...nonZero].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    const topTwo = sorted.slice(0, 2);
    return topTwo
      .map(
        (s) =>
          `${s.label} (${formatCompactCurrency(s.delta, currency, { signed: true })})`,
      )
      .join(" and ");
  }, [waterfallSteps, priorLabel, currentLabel, currency]);

  const maxDeptAbsDelta = useMemo(() => {
    const vals = departmentDeltas.map((d) => Math.abs(Number(d.delta || 0)));
    return Math.max(1, ...vals);
  }, [departmentDeltas]);

  const filteredMovers = useMemo(() => {
    if (!selectedDriverLabel) return biggestMovers;
    const needle = selectedDriverLabel.toLowerCase();
    const matched = biggestMovers.filter((m) =>
      String(m.reason || "").toLowerCase().includes(needle.split(" ")[0]),
    );
    return matched.length > 0 ? matched : biggestMovers;
  }, [biggestMovers, selectedDriverLabel]);

  if (isLoading) {
    return (
      <div className="w-full py-16 text-center text-muted-foreground">
        <i className="ph ph-spinner-gap animate-spin text-2xl mr-2 align-middle" />
        Computing month-on-month net pay bridge...
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Month-on-Month Net Pay Bridge"
        description={`Waterfall variance breakdown from ${priorLabel} to ${currentLabel} across headcount, raises, overtime, bonuses, and statutory deductions.`}
        badge={
          currentRun ? (
            <Badge variant="soft">{currentLabel}</Badge>
          ) : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="gap-1.5">
              <Link href={`/hr/payroll/runs/${runId}`}>
                <i className="ph ph-arrow-left text-sm" />
                <span>Back to Review</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="soft" className="gap-1.5">
              <Link href="/hr/payroll/simulator">
                <i className="ph ph-sliders-horizontal text-sm" />
                <span>What-If Simulator</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="primary" className="gap-1.5">
              <Link href={`/hr/payroll/approvals?runId=${runId}`}>
                <i className="ph ph-seal-check text-sm" />
                <span>Proceed to Approvals</span>
              </Link>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="review"
        periodLabel={currentLabel}
        statusText={
          previousRun ? `Comparing ${priorLabel} → ${currentLabel}` : "First baseline cycle"
        }
        stages={{
          review: { href: `/hr/payroll/runs/${runId}` },
          pay: { href: `/hr/payroll/disbursements?runId=${runId}` },
        }}
      />

      {!currentRun ? (
        <EmptyState
          illustration="charts"
          title="No payroll run found for bridge analysis"
          description="Generate payslips on a payroll run to compare month-on-month drivers and employee variances."
          actionLabel="View Payroll Runs"
          onAction={() => {
            window.location.href = "/hr/payroll/runs";
          }}
        />
      ) : (
        <>
          {/* Top 4 KPI Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <PaydeskKpiTile
              label="Prior Month Net"
              value={formatCompactCurrency(priorNet, currency)}
              icon="ph ph-clock-counter-clockwise"
              benchmark={
                previousRun
                  ? `${priorLabel} · ${formatCurrency(priorNet, currency)}`
                  : "No prior finalized cycle"
              }
            />
            <PaydeskKpiTile
              label="Current Month Net"
              value={formatCompactCurrency(currentNet, currency)}
              icon="ph ph-wallet"
              benchmark={`${currentLabel} · ${formatCurrency(currentNet, currency)}`}
            />
            <PaydeskKpiTile
              label="Headcount Delta"
              value={`${headcountDelta > 0 ? "+" : ""}${headcountDelta}`}
              delta={{
                value: `${currentHeadcount} active`,
                tone: headcountDelta > 0 ? "info" : headcountDelta < 0 ? "warning" : "neutral",
              }}
              icon="ph ph-users-three"
              benchmark={`${priorHeadcount} prior → ${currentHeadcount} current`}
            />
            <PaydeskKpiTile
              label="Net Change ±%"
              value={`${netDeltaPct > 0 ? "+" : netDeltaPct < 0 ? "\u2212" : ""}${Math.abs(netDeltaPct).toFixed(1)}%`}
              delta={{
                value: formatCompactCurrency(netDelta, currency, { signed: true }),
                tone: Math.abs(netDeltaPct) >= 10 ? "warning" : netDelta >= 0 ? "success" : "danger",
              }}
              icon="ph ph-trend-up"
              benchmark={`Exact variance ${formatCurrency(netDelta, currency, { signed: true })}`}
            />
          </div>

          <ExplainabilityStrip
            tone={Math.abs(netDeltaPct) >= 10 ? "warning" : "info"}
            title="Primary variance drivers"
            description={
              <span>
                Largest movements between <strong className="text-foreground">{priorLabel}</strong>{" "}
                and <strong className="text-foreground">{currentLabel}</strong>:{" "}
                <strong className="text-foreground">{driverSummaryText}</strong>. Click any bar
                below to focus matching employee movers.
              </span>
            }
            action={
              selectedDriverLabel
                ? {
                    label: `Clear filter (${selectedDriverLabel})`,
                    onClick: () => setSelectedDriverLabel(null),
                    icon: "ph ph-x",
                  }
                : undefined
            }
          />

          {/* Full-Width "What Moved Net Pay" Waterfall Chart */}
          <WaterfallBridgeChart
            title="What Moved Net Pay"
            subtitle={`Bridge from ${priorLabel} (${formatCurrency(priorNet, currency)}) to ${currentLabel} (${formatCurrency(currentNet, currency)}) across 9 pay drivers`}
            startLabel={priorLabel}
            startValue={priorNet}
            endLabel={currentLabel}
            endValue={currentNet}
            steps={waterfallSteps}
            currency={currency}
            height={316}
            onStepClick={(item) => {
              if ("delta" in item) {
                setSelectedDriverLabel((prev) => (prev === item.label ? null : item.label));
              }
            }}
            footerNote="Green bars increased net payout; rose bars reduced net payout (leavers, recoveries, or higher statutory withholding)."
          />

          {/* Bottom 2-Column Grid: Left "Where It Landed" + Right "Biggest Movers" */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Where It Landed (Department Net Change with HatchedBar) */}
            <Card>
              <PaydeskCardHeader
                title="Where It Landed"
                subtitle="Net pay movement grouped by department and headcount shift"
                icon="ph ph-buildings"
                badge={{ label: `${departmentDeltas.length} depts`, variant: "soft" }}
              />
              <CardContent className="p-4 sm:p-5 space-y-4">
                {departmentDeltas.length === 0 ? (
                  <EmptyState
                    compact
                    illustration="departments"
                    title="No department variance data"
                    description="Department-level payroll comparisons populate once employees are assigned to departments."
                  />
                ) : (
                  departmentDeltas.map((dept) => {
                    const dVal = Number(dept.delta || 0);
                    const dPct = Number(dept.deltaPct || 0);
                    const hcDelta = Number(dept.headcountDelta || 0);
                    const barPct = Math.max(6, Math.round((Math.abs(dVal) / maxDeptAbsDelta) * 100));

                    return (
                      <div key={dept.name} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-foreground truncate">
                              {dept.name}
                            </span>
                            {hcDelta !== 0 && (
                              <Badge
                                variant={hcDelta > 0 ? "info" : "warning"}
                                className="px-1.5 py-0 text-[10px] tabular-nums"
                              >
                                {hcDelta > 0 ? `+${hcDelta}` : hcDelta} hc
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2 tabular-nums">
                            <span
                              className={`font-semibold ${
                                dVal > 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : dVal < 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-muted-foreground"
                              }`}
                            >
                              {formatCurrency(dVal, currency, { signed: true })}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              ({dPct > 0 ? "+" : ""}
                              {dPct.toFixed(1)}%)
                            </span>
                          </div>
                        </div>
                        <HatchedBar
                          percent={barPct}
                          tone={dVal > 0 ? "success" : dVal < 0 ? "danger" : "neutral"}
                          height="sm"
                          sublabel={`${formatCompactCurrency(dept.previousNet, currency)} prior → ${formatCompactCurrency(dept.currentNet, currency)} current`}
                        />
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Right: Biggest Movers (Per-Person MoM Delta Rows linking to /hr/employees/[id]) */}
            <Card className="overflow-hidden">
              <PaydeskCardHeader
                title="Biggest Movers"
                subtitle={
                  selectedDriverLabel
                    ? `Filtered by driver: ${selectedDriverLabel}`
                    : "Top individual month-on-month net pay changes"
                }
                icon="ph ph-arrows-left-right"
                badge={{ label: `${filteredMovers.length} people`, variant: "soft" }}
              />
              {filteredMovers.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    compact
                    illustration="teams"
                    title="No individual pay changes"
                    description="Employee-level net pay variances appear here once two payroll periods are compared."
                  />
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {filteredMovers.map((mover) => {
                    const d = Number(mover.delta || 0);
                    const pct = Number(mover.deltaPct || 0);
                    return (
                      <PaydeskDetailRow
                        key={mover.employeeId}
                        href={`/hr/employees/${mover.employeeId}`}
                        label={mover.employeeName || "Employee"}
                        subtitle={`${mover.employeeCode || "—"} · ${mover.departmentName || "General"} · ${formatCompactCurrency(mover.previousNet, currency)} → ${formatCompactCurrency(mover.currentNet, currency)}`}
                        chip={
                          <Badge
                            variant={
                              mover.reason === "New Joiner"
                                ? "info"
                                : mover.reason === "Leaver / Exited"
                                  ? "destructive"
                                  : "soft"
                            }
                            className="text-[10px] px-1.5 py-0"
                          >
                            {mover.reason || "Adjustment"}
                          </Badge>
                        }
                        value={
                          <span
                            className={
                              d > 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : d < 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-foreground"
                            }
                          >
                            {formatCompactCurrency(d, currency, { signed: true })}{" "}
                            <span className="text-[11px] font-medium text-muted-foreground">
                              ({pct > 0 ? "+" : ""}
                              {pct.toFixed(1)}%)
                            </span>
                          </span>
                        }
                      />
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
