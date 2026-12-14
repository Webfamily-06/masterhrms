"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/system-states";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskDetailRow,
  formatCurrency,
  formatCompactCurrency,
} from "@/components/payroll-ui";

interface SimulatorLevers {
  meritRaisePct: number;
  newHiresCount: number;
  avgNewHireGross: number;
  allowanceDelta: number;
  overtimeCapHours: number;
}

const DEFAULT_LEVERS: SimulatorLevers = {
  meritRaisePct: 0,
  newHiresCount: 0,
  avgNewHireGross: 60000,
  allowanceDelta: 0,
  overtimeCapHours: 20,
};

export default function PayrollWhatIfSimulatorPage() {
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  const [levers, setLevers] = useState<SimulatorLevers>(DEFAULT_LEVERS);
  const [debouncedLevers, setDebouncedLevers] = useState<SimulatorLevers>(DEFAULT_LEVERS);

  // Debounce live simulation calls by 220ms while dragging sliders
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedLevers(levers);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [levers]);

  const { data: sim, isLoading, isFetching } = useQuery<any>({
    queryKey: ["paydesk-simulator-batch", debouncedLevers],
    queryFn: () =>
      paydeskApi.simulateBatch({
        meritRaisePct: debouncedLevers.meritRaisePct,
        newHiresCount: debouncedLevers.newHiresCount,
        avgNewHireGross: debouncedLevers.avgNewHireGross,
        allowanceDelta: debouncedLevers.allowanceDelta,
        // Subtract baseline 20h threshold so default 20h cap models baseline cleanly, or pass directly
        overtimeCapHours: debouncedLevers.overtimeCapHours > 20 ? debouncedLevers.overtimeCapHours - 20 : 0,
      }),
    placeholderData: (prev: any) => prev,
    refetchOnWindowFocus: false,
  });

  const base = sim?.base || {
    gross: 0,
    net: 0,
    employeeTaxStatutory: 0,
    employerStatutory: 0,
    totalEmployerCost: 0,
  };
  const scenario = sim?.scenario || base;
  const delta = sim?.delta || {
    gross: 0,
    net: 0,
    employeeTaxStatutory: 0,
    employerStatutory: 0,
    totalEmployerCost: 0,
    annualizedCostDelta: 0,
    pctChange: 0,
  };
  const headcount = sim?.headcount || { base: 0, scenario: 0 };
  const departmentImpact: any[] = Array.isArray(sim?.departmentImpact)
    ? sim.departmentImpact
    : [];

  // Estimate extra employer cost attribution across levers so all 4 tiles reconcile with delta.totalEmployerCost
  const leverImpact = useMemo(() => {
    const totalExtra = Number(delta.totalEmployerCost || 0);
    const activeHeadcount = Math.max(0, Number(headcount.base || 0));
    const baseTotal = Math.max(0, Number(base.totalEmployerCost || 0));
    const employerMult = base.gross > 0 ? baseTotal / base.gross : 1.13;

    const rawMerit = baseTotal * (levers.meritRaisePct / 100);
    const rawAllowance = activeHeadcount * levers.allowanceDelta * employerMult;
    const rawNewHires = levers.newHiresCount * levers.avgNewHireGross * employerMult;
    const otExtraHours = Math.max(0, levers.overtimeCapHours - 20);
    const rawOt =
      otExtraHours > 0 && activeHeadcount > 0
        ? (base.gross * 0.5 / 26 / 8) * 2 * otExtraHours
        : 0;

    const rawSum = rawMerit + rawAllowance + rawNewHires + rawOt;
    const scale = rawSum > 0 && totalExtra > 0 ? totalExtra / rawSum : 1;

    return {
      merit: Math.round(rawMerit * scale),
      allowance: Math.round(rawAllowance * scale),
      newHires: Math.round(rawNewHires * scale),
      overtime: Math.round(rawOt * scale),
      total: totalExtra,
    };
  }, [delta.totalEmployerCost, headcount.base, base.totalEmployerCost, base.gross, levers]);

  const isDirty =
    levers.meritRaisePct !== DEFAULT_LEVERS.meritRaisePct ||
    levers.newHiresCount !== DEFAULT_LEVERS.newHiresCount ||
    levers.allowanceDelta !== DEFAULT_LEVERS.allowanceDelta ||
    levers.overtimeCapHours !== DEFAULT_LEVERS.overtimeCapHours ||
    levers.avgNewHireGross !== DEFAULT_LEVERS.avgNewHireGross;

  const comparisonRows = [
    {
      label: "Net Take-Home Pay",
      subtitle: "Cash disbursed to employee bank accounts",
      baseVal: Number(base.net || 0),
      scenVal: Number(scenario.net || 0),
      deltaVal: Number(delta.net || 0),
    },
    {
      label: "Gross Payroll",
      subtitle: "Total contractual earnings + allowances + modeled OT",
      baseVal: Number(base.gross || 0),
      scenVal: Number(scenario.gross || 0),
      deltaVal: Number(delta.gross || 0),
    },
    {
      label: "Employee Tax & Statutory",
      subtitle: "Withheld income tax, social security & local tax",
      baseVal: Number(base.employeeTaxStatutory || 0),
      scenVal: Number(scenario.employeeTaxStatutory || 0),
      deltaVal: Number(delta.employeeTaxStatutory || 0),
    },
    {
      label: "Employer Statutory Contributions",
      subtitle: "Employer retirement, health insurance & statutory overhead",
      baseVal: Number(base.employerStatutory || 0),
      scenVal: Number(scenario.employerStatutory || 0),
      deltaVal: Number(delta.employerStatutory || 0),
    },
    {
      label: "Total Employer Cost",
      subtitle: "Gross payroll + employer statutory liabilities",
      baseVal: Number(base.totalEmployerCost || 0),
      scenVal: Number(scenario.totalEmployerCost || 0),
      deltaVal: Number(delta.totalEmployerCost || 0),
      emphasis: true,
    },
  ];

  const maxCompositionTotal = Math.max(
    1,
    Number(base.totalEmployerCost || 0),
    Number(scenario.totalEmployerCost || 0),
  );

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="What-If Payroll Simulator"
        description="Model merit cycles, planned hiring, monthly allowance adjustments, and overtime caps against your live workforce roster."
        badge={
          <Badge variant="purple" className="gap-1.5">
            <i className="ph ph-flask text-xs" />
            <span>Sandbox · nothing saved</span>
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isFetching && (
              <span className="text-xs text-muted-foreground inline-flex items-center gap-1.5 mr-1">
                <i className="ph ph-spinner-gap animate-spin text-sm text-primary" />
                Recalculating...
              </span>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={!isDirty}
              onClick={() => setLevers(DEFAULT_LEVERS)}
              className="gap-1.5"
            >
              <i className="ph ph-arrow-counter-clockwise text-sm" />
              <span>Reset Levers</span>
            </Button>
            <Button asChild size="sm" variant="soft" className="gap-1.5">
              <Link href="/hr/payroll/runs">
                <i className="ph ph-arrow-left text-sm" />
                <span>Payroll Runs</span>
              </Link>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="review"
        statusText="Sandbox · read-only simulation"
      />

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Levers Card */}
        <Card className="xl:col-span-5">
          <PaydeskCardHeader
            title="Simulation Levers"
            subtitle="Adjust parameters to forecast monthly & annualized cost impact"
            icon="ph ph-sliders-horizontal"
            action={
              <Button
                size="xs"
                variant="ghost"
                disabled={!isDirty}
                onClick={() => setLevers(DEFAULT_LEVERS)}
              >
                Reset
              </Button>
            }
          />
          <CardContent className="p-5 space-y-6">
            {/* Lever 1: Merit Raise (0% - 10%) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="sim-merit" className="text-xs font-semibold text-foreground">
                  Merit Raise
                </Label>
                <Badge variant="soft" className="tabular-nums">
                  +{levers.meritRaisePct.toFixed(1)}%
                </Badge>
              </div>
              <input
                id="sim-merit"
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={levers.meritRaisePct}
                onChange={(e) =>
                  setLevers((prev) => ({ ...prev, meritRaisePct: Number(e.target.value) }))
                }
                className="w-full accent-primary cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>0%</span>
                <span>5%</span>
                <span>10%</span>
              </div>
            </div>

            {/* Lever 2: New Hires (0 - 10) */}
            <div className="space-y-2 pt-2 border-t border-border/60">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="sim-hires" className="text-xs font-semibold text-foreground">
                  New Hires
                </Label>
                <Badge variant="info" className="tabular-nums">
                  +{levers.newHiresCount} {levers.newHiresCount === 1 ? "hire" : "hires"}
                </Badge>
              </div>
              <input
                id="sim-hires"
                type="range"
                min={0}
                max={10}
                step={1}
                value={levers.newHiresCount}
                onChange={(e) =>
                  setLevers((prev) => ({ ...prev, newHiresCount: Number(e.target.value) }))
                }
                className="w-full accent-primary cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>0</span>
                <span>5 hires</span>
                <span>10 hires</span>
              </div>
              {levers.newHiresCount > 0 && (
                <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/25 px-3 py-2">
                  <Label htmlFor="sim-hire-gross" className="text-[11px] text-muted-foreground">
                    Avg monthly CTC / hire
                  </Label>
                  <Input
                    id="sim-hire-gross"
                    type="number"
                    min={10000}
                    step={5000}
                    value={levers.avgNewHireGross}
                    onChange={(e) =>
                      setLevers((prev) => ({
                        ...prev,
                        avgNewHireGross: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="h-7 w-32 text-xs text-right tabular-nums"
                  />
                </div>
              )}
            </div>

            {/* Lever 3: Allowance Change (0 - 10,000 / mo) */}
            <div className="space-y-2 pt-2 border-t border-border/60">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="sim-allowance" className="text-xs font-semibold text-foreground">
                  Allowance Change (per employee / mo)
                </Label>
                <Badge variant="success" className="tabular-nums">
                  +{formatCurrency(levers.allowanceDelta, currency)}/mo
                </Badge>
              </div>
              <input
                id="sim-allowance"
                type="range"
                min={0}
                max={10000}
                step={500}
                value={levers.allowanceDelta}
                onChange={(e) =>
                  setLevers((prev) => ({ ...prev, allowanceDelta: Number(e.target.value) }))
                }
                className="w-full accent-primary cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>{formatCurrency(0, currency)}</span>
                <span>{formatCurrency(5000, currency)}</span>
                <span>{formatCurrency(10000, currency)}</span>
              </div>
            </div>

            {/* Lever 4: Overtime Cap (20 - 80 hrs) */}
            <div className="space-y-2 pt-2 border-t border-border/60">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="sim-ot" className="text-xs font-semibold text-foreground">
                  Overtime Cap
                </Label>
                <Badge variant="warning" className="tabular-nums">
                  {levers.overtimeCapHours} hrs / mo
                </Badge>
              </div>
              <input
                id="sim-ot"
                type="range"
                min={20}
                max={80}
                step={5}
                value={levers.overtimeCapHours}
                onChange={(e) =>
                  setLevers((prev) => ({ ...prev, overtimeCapHours: Number(e.target.value) }))
                }
                className="w-full accent-primary cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>20 hrs (baseline)</span>
                <span>50 hrs</span>
                <span>80 hrs</span>
              </div>
            </div>

            <ExplainabilityStrip
              compact
              tone="info"
              title="Zero-impact sandbox"
              description={
                <span>
                  Modeling <strong className="text-foreground">{headcount.base}</strong> active
                  employees → <strong className="text-foreground">{headcount.scenario}</strong>{" "}
                  projected headcount. Annualized employer cost impact:{" "}
                  <strong className="text-foreground tabular-nums">
                    {formatCompactCurrency(delta.annualizedCostDelta, currency, { signed: true })}/yr
                  </strong>
                  . Nothing is saved to live payroll runs.
                </span>
              }
            />
          </CardContent>
        </Card>

        {/* Right: Scenario vs Base + Cost Composition + Lever Impact Tiles */}
        <div className="xl:col-span-7 space-y-6">
          {/* Extra Employer Cost by Lever (4 Tiles) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <PaydeskKpiTile
              label="Merit Impact"
              value={formatCompactCurrency(leverImpact.merit, currency, { signed: true })}
              icon="ph ph-trend-up"
              isLoading={isLoading}
              benchmark={`${levers.meritRaisePct.toFixed(1)}% raise across staff`}
            />
            <PaydeskKpiTile
              label="Allowance Impact"
              value={formatCompactCurrency(leverImpact.allowance, currency, { signed: true })}
              icon="ph ph-coins"
              isLoading={isLoading}
              benchmark={`${formatCurrency(levers.allowanceDelta, currency)} / emp / mo`}
            />
            <PaydeskKpiTile
              label="New Hires Impact"
              value={formatCompactCurrency(leverImpact.newHires, currency, { signed: true })}
              icon="ph ph-user-plus"
              isLoading={isLoading}
              benchmark={`${levers.newHiresCount} added role${levers.newHiresCount === 1 ? "" : "s"}`}
            />
            <PaydeskKpiTile
              label="Total Impact"
              value={formatCompactCurrency(leverImpact.total, currency, { signed: true })}
              delta={
                delta.pctChange !== 0
                  ? {
                      value: `${delta.pctChange > 0 ? "+" : ""}${Number(delta.pctChange).toFixed(1)}%`,
                      tone: delta.pctChange > 8 ? "warning" : "info",
                    }
                  : undefined
              }
              icon="ph ph-calculator"
              isLoading={isLoading}
              benchmark={`${formatCompactCurrency(delta.annualizedCostDelta, currency, { signed: true })} / yr`}
            />
          </div>

          {/* Scenario vs Base Comparison Table */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Scenario vs. Base Comparison"
              subtitle="Monthly statutory & payroll calculation using live tenant tax tables"
              icon="ph ph-table"
              badge={{
                label: `${headcount.base} → ${headcount.scenario} staff`,
                variant: "soft",
              }}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                    <th className="py-3 px-4">Line Item</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Base (Monthly)</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Scenario (Monthly)</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Monthly Delta</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Annualized</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {comparisonRows.map((row) => (
                    <tr
                      key={row.label}
                      className={
                        row.emphasis
                          ? "bg-primary/[0.04] font-semibold"
                          : "hover:bg-muted/30 transition-colors"
                      }
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">{row.label}</div>
                        <div className="text-[11px] text-muted-foreground">{row.subtitle}</div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-foreground whitespace-nowrap">
                        {formatCurrency(row.baseVal, currency)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-foreground whitespace-nowrap">
                        {formatCurrency(row.scenVal, currency)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap ${
                          row.deltaVal > 0
                            ? "text-amber-600 dark:text-amber-400"
                            : row.deltaVal < 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-muted-foreground"
                        }`}
                      >
                        {formatCurrency(row.deltaVal, currency, { signed: true })}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                        {formatCompactCurrency(row.deltaVal * 12, currency, { signed: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Cost Composition Multi-Segment HatchedBar (Base vs Scenario) */}
          <Card>
            <PaydeskCardHeader
              title="Cost Composition"
              subtitle="Employer spend split across net pay, employee withholding, and employer statutory"
              icon="ph ph-chart-bar"
            />
            <CardContent className="p-5 space-y-5">
              <HatchedBar
                label="Base Payroll Composition"
                valueText={formatCurrency(base.totalEmployerCost, currency)}
                height="lg"
                total={maxCompositionTotal}
                formatValue={(v) => formatCompactCurrency(v, currency)}
                segments={[
                  { id: "base-net", label: "Net Take-Home", value: base.net, tone: "primary" },
                  {
                    id: "base-tax",
                    label: "Employee Tax & Statutory",
                    value: base.employeeTaxStatutory,
                    tone: "amber",
                  },
                  {
                    id: "base-emp",
                    label: "Employer Statutory",
                    value: base.employerStatutory,
                    tone: "success",
                  },
                ]}
              />

              <HatchedBar
                label="Scenario Payroll Composition"
                valueText={formatCurrency(scenario.totalEmployerCost, currency)}
                height="lg"
                total={maxCompositionTotal}
                formatValue={(v) => formatCompactCurrency(v, currency)}
                segments={[
                  { id: "scen-net", label: "Net Take-Home", value: scenario.net, tone: "primary" },
                  {
                    id: "scen-tax",
                    label: "Employee Tax & Statutory",
                    value: scenario.employeeTaxStatutory,
                    tone: "amber",
                  },
                  {
                    id: "scen-emp",
                    label: "Employer Statutory",
                    value: scenario.employerStatutory,
                    tone: "success",
                  },
                ]}
              />
            </CardContent>
          </Card>

          {/* Department Impact Breakdown */}
          {departmentImpact.length > 0 ? (
            <Card className="overflow-hidden">
              <PaydeskCardHeader
                title="Projected Department Impact"
                subtitle="Monthly employer cost change across existing departments (excluding unallocated new hires)"
                icon="ph ph-buildings"
                badge={{ label: `${departmentImpact.length} depts`, variant: "soft" }}
              />
              <div>
                {departmentImpact.map((d) => (
                  <PaydeskDetailRow
                    key={d.departmentName}
                    label={d.departmentName}
                    subtitle={`${d.headcount} employee${d.headcount === 1 ? "" : "s"} · Base ${formatCompactCurrency(d.baseCost, currency)}`}
                    chip={
                      <Badge
                        variant={Number(d.delta) > 0 ? "warning" : "outline"}
                        className="text-[11px] tabular-nums"
                      >
                        {formatCompactCurrency(d.delta, currency, { signed: true })}
                      </Badge>
                    }
                    value={formatCompactCurrency(d.scenarioCost, currency)}
                  />
                ))}
              </div>
            </Card>
          ) : (
            !isLoading && (
              <EmptyState
                compact
                illustration="dashboards"
                title="No active employees found to model"
                description="Add active employees with salary structures to simulate payroll cost changes."
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
