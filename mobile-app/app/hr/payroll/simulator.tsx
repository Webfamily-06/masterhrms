import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  formatSignedDelta,
  HatchedBar,
  type HatchedBarSegment,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { AppText } from '@/components/ui/app-text';
import { ExcelFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { SkeletonCrossfade, WidgetChartSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

interface StepperSliderProps {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  presets: Array<{ label: string; value: number }>;
  tone: 'primary' | 'success' | 'amber' | 'danger';
  onChange: (next: number) => void;
}

function StepperSliderControl({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  presets,
  tone,
  onChange,
}: StepperSliderProps) {
  const theme = useAppTheme();

  const adjust = (delta: number) => {
    const next = Math.max(min, Math.min(max, Math.round((value + delta) * 100) / 100));
    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <View style={styles.sliderBlock}>
      <View style={styles.sliderTopRow}>
        <AppText variant="bodySemiBold" color={theme.textPrimary}>
          {label}
        </AppText>
        <View style={styles.stepperGroup}>
          <SpringPressable
            haptic
            pressScale={0.9}
            accessibilityRole="button"
            accessibilityLabel={`Decrease ${label}`}
            disabled={value <= min}
            onPress={() => adjust(-step)}
            style={[
              styles.stepBtn,
              {
                backgroundColor: theme.bgSurfaceAlt,
                borderColor: theme.border,
                opacity: value <= min ? 0.4 : 1,
              },
            ]}
          >
            <AppText variant="bodySemiBold" color={theme.textPrimary}>
              −
            </AppText>
          </SpringPressable>

          <View
            style={[
              styles.valuePill,
              { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
            ]}
          >
            <RollingNumber
              formatted={valueLabel}
              variant="captionSemiBold"
              color={theme.textPrimary}
            />
          </View>

          <SpringPressable
            haptic
            pressScale={0.9}
            accessibilityRole="button"
            accessibilityLabel={`Increase ${label}`}
            disabled={value >= max}
            onPress={() => adjust(step)}
            style={[
              styles.stepBtn,
              {
                backgroundColor: theme.bgSurfaceAlt,
                borderColor: theme.border,
                opacity: value >= max ? 0.4 : 1,
              },
            ]}
          >
            <AppText variant="bodySemiBold" color={theme.textPrimary}>
              +
            </AppText>
          </SpringPressable>
        </View>
      </View>

      <HatchedBar value={value - min} max={Math.max(1, max - min)} tone={tone} height={9} />

      <View style={styles.presetRow}>
        {presets.map((preset) => {
          const active = Math.abs(preset.value - value) < 0.001;
          return (
            <SpringPressable
              key={`${label}-${preset.label}`}
              haptic
              pressScale={0.94}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(preset.value)}
              style={[
                styles.presetChip,
                {
                  backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                  borderColor: active ? theme.brandPrimary : theme.border,
                },
              ]}
            >
              <AppText
                variant="micro"
                color={active ? theme.textOnBrand : theme.textSecondary}
                tabular
              >
                {preset.label}
              </AppText>
            </SpringPressable>
          );
        })}
      </View>
    </View>
  );
}

export default function PayrollWhatIfSimulatorScreen() {
  const theme = useAppTheme();

  const [meritRaisePct, setMeritRaisePct] = useState(3);
  const [newHiresCount, setNewHiresCount] = useState(2);
  const [allowanceDelta, setAllowanceDelta] = useState(2000);
  const [overtimeCapHours, setOvertimeCapHours] = useState(40);
  const [simResult, setSimResult] = useState<Record<string, unknown> | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [simBtnState, setSimBtnState] = useState<MorphButtonState>('idle');
  const manualRunRef = useRef(false);
  const simTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (simTimerRef.current) clearTimeout(simTimerRef.current);
    },
    []
  );

  const simulateMutation = useMutation({
    mutationFn: (payload: {
      meritRaisePct: number;
      newHiresCount: number;
      allowanceDelta: number;
      overtimeCapHours: number;
    }) => paydeskApi.simulateBatchPayroll(payload),
    onSuccess: (res) => {
      setSimResult(res);
      setErrorMsg(null);
      if (manualRunRef.current) {
        manualRunRef.current = false;
        setSimBtnState('success');
        if (simTimerRef.current) clearTimeout(simTimerRef.current);
        simTimerRef.current = setTimeout(() => setSimBtnState('idle'), 2000);
      }
    },
    onError: (err: unknown) => {
      if (manualRunRef.current) {
        manualRunRef.current = false;
        setSimBtnState('error');
        if (simTimerRef.current) clearTimeout(simTimerRef.current);
        simTimerRef.current = setTimeout(() => setSimBtnState('idle'), 2200);
      } else {
        notifyError();
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to compute batch simulation.');
    },
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      simulateMutation.mutate({
        meritRaisePct,
        newHiresCount,
        allowanceDelta,
        overtimeCapHours,
      });
    }, 240);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meritRaisePct, newHiresCount, allowanceDelta, overtimeCapHours]);

  const currency = asStr(simResult?.currency, 'INR');
  const base = (simResult?.base as Record<string, unknown> | undefined) || {};
  const scenario = (simResult?.scenario as Record<string, unknown> | undefined) || {};
  const delta = (simResult?.delta as Record<string, unknown> | undefined) || {};
  const headcount = (simResult?.headcount as Record<string, unknown> | undefined) || {};

  const baseNet = asNum(base.net, 0);
  const baseGross = asNum(base.gross, 0);
  const baseEmpTax = asNum(base.employeeTaxStatutory, 0);
  const baseEmprStat = asNum(base.employerStatutory, 0);
  const baseCost = asNum(base.totalEmployerCost, 0);

  const scenNet = asNum(scenario.net, 0);
  const scenGross = asNum(scenario.gross, 0);
  const scenEmpTax = asNum(scenario.employeeTaxStatutory, 0);
  const scenEmprStat = asNum(scenario.employerStatutory, 0);
  const scenCost = asNum(scenario.totalEmployerCost, 0);

  const costDelta = asNum(delta.totalEmployerCost, scenCost - baseCost);
  const annualizedDelta = asNum(delta.annualizedCostDelta, costDelta * 12);
  const pctChange = asNum(delta.pctChange, 0);

  const maxComposition = Math.max(baseCost, scenCost, 1);

  const baseSegments = useMemo<HatchedBarSegment[]>(
    () => [
      { id: 'base-net', value: baseNet, tone: 'primary', label: 'Net Take-Home' },
      { id: 'base-tax', value: baseEmpTax, tone: 'amber', label: 'Employee Tax' },
      { id: 'base-empr', value: baseEmprStat, tone: 'success', label: 'Employer Statutory' },
    ],
    [baseEmpTax, baseEmprStat, baseNet]
  );

  const scenarioSegments = useMemo<HatchedBarSegment[]>(
    () => [
      { id: 'scen-net', value: scenNet, tone: 'primary', label: 'Net Take-Home' },
      { id: 'scen-tax', value: scenEmpTax, tone: 'amber', label: 'Employee Tax' },
      { id: 'scen-empr', value: scenEmprStat, tone: 'success', label: 'Employer Statutory' },
    ],
    [scenEmpTax, scenEmprStat, scenNet]
  );

  const departmentImpact = useMemo(() => {
    const raw = Array.isArray(simResult?.departmentImpact)
      ? (simResult?.departmentImpact as Array<Record<string, unknown>>)
      : [];
    return raw.map((d, idx) => ({
      id: `${asStr(d.departmentName, 'dept')}-${idx}`,
      name: asStr(d.departmentName, 'General'),
      baseCost: asNum(d.baseCost, 0),
      scenarioCost: asNum(d.scenarioCost, 0),
      delta: asNum(d.delta, 0),
      headcount: asNum(d.headcount, 0),
    }));
  }, [simResult?.departmentImpact]);

  const handleReset = () => {
    impactLight();
    setMeritRaisePct(0);
    setNewHiresCount(0);
    setAllowanceDelta(0);
    setOvertimeCapHours(20);
    notifySuccess();
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'What-If Simulator',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
      >
        {/* Sandbox Banner */}
        <StaggerReveal index={0}>
          <View style={styles.sandboxHeaderRow}>
            <PaydeskStatusPill
              label="Sandbox · Nothing saved"
              tone="warning"
              icon="slider.horizontal.3"
              size="md"
            />
            <PaydeskStatusPill
              label={simulateMutation.isPending ? 'Recalculating…' : 'Live engine'}
              tone={simulateMutation.isPending ? 'pending' : 'ready'}
              pulse={simulateMutation.isPending}
              size="sm"
            />
          </View>
        </StaggerReveal>

        <StaggerReveal index={1}>
          <ExplainabilityNote
            tone="info"
            title="Read-only Payroll Modeling"
            message="Adjust raises, hiring, allowances, and overtime caps to model employer CTC and statutory tax impact. Changes never modify active payroll runs."
          />
        </StaggerReveal>

        {/* 4 Interactive Controls */}
        <StaggerReveal index={2}>
          <PaydeskSectionCard
            title="Scenario Levers"
            subtitle="Live recalculation via Master HRMS statutory engine"
            icon="slider.horizontal.3"
            actionLabel="Reset"
            actionIcon="arrow.uturn.backward"
            onActionPress={handleReset}
          >
            <StepperSliderControl
              label="Merit Raise"
              valueLabel={`${meritRaisePct}%`}
              value={meritRaisePct}
              min={0}
              max={10}
              step={1}
              tone="primary"
              presets={[
                { label: '0%', value: 0 },
                { label: '2%', value: 2 },
                { label: '5%', value: 5 },
                { label: '8%', value: 8 },
                { label: '10%', value: 10 },
              ]}
              onChange={setMeritRaisePct}
            />

            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

            <StepperSliderControl
              label="New Hires"
              valueLabel={`${newHiresCount} hire${newHiresCount === 1 ? '' : 's'}`}
              value={newHiresCount}
              min={0}
              max={10}
              step={1}
              tone="success"
              presets={[
                { label: '0', value: 0 },
                { label: '2', value: 2 },
                { label: '4', value: 4 },
                { label: '7', value: 7 },
                { label: '10', value: 10 },
              ]}
              onChange={setNewHiresCount}
            />

            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

            <StepperSliderControl
              label="Monthly Allowance"
              valueLabel={formatCompactCurrency(allowanceDelta, currency)}
              value={allowanceDelta}
              min={0}
              max={10000}
              step={1000}
              tone="amber"
              presets={[
                { label: '₹0', value: 0 },
                { label: '₹2K', value: 2000 },
                { label: '₹5K', value: 5000 },
                { label: '₹8K', value: 8000 },
                { label: '₹10K', value: 10000 },
              ]}
              onChange={setAllowanceDelta}
            />

            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

            <StepperSliderControl
              label="Overtime Cap"
              valueLabel={`${overtimeCapHours}h / mo`}
              value={overtimeCapHours}
              min={20}
              max={80}
              step={5}
              tone="danger"
              presets={[
                { label: '20h', value: 20 },
                { label: '35h', value: 35 },
                { label: '50h', value: 50 },
                { label: '65h', value: 65 },
                { label: '80h', value: 80 },
              ]}
              onChange={setOvertimeCapHours}
            />
          </PaydeskSectionCard>
        </StaggerReveal>

        <SkeletonCrossfade
          isLoading={!simResult && !errorMsg}
          skeleton={<WidgetChartSkeleton />}
        >
          {errorMsg ? (
            <ErrorState
              message={errorMsg}
              onRetry={() =>
                simulateMutation.mutate({
                  meritRaisePct,
                  newHiresCount,
                  allowanceDelta,
                  overtimeCapHours,
                })
              }
            />
          ) : (
            <View style={styles.resultsStack}>
              {/* Scenario Impact KPIs */}
              <StaggerReveal index={3}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Monthly Cost"
                    value={formatCompactCurrency(scenCost, currency)}
                    subtitle={`Base ${formatCompactCurrency(baseCost, currency)}`}
                    icon="banknote"
                    iconTone={costDelta > 0 ? 'warning' : 'ready'}
                    deltaLabel={`${pctChange > 0 ? '+' : ''}${pctChange.toFixed(1)}%`}
                    deltaTone={
                      costDelta > 0 ? 'negative' : costDelta < 0 ? 'positive' : 'neutral'
                    }
                  />
                  <PaydeskKpiTile
                    label="Annualized Delta"
                    value={formatSignedDelta(annualizedDelta, currency, true)}
                    subtitle={`HC ${asNum(headcount.base, 0)} → ${asNum(headcount.scenario, 0)}`}
                    icon="chart.line.uptrend"
                    iconTone="pending"
                  />
                </View>
              </StaggerReveal>

              {/* Multi-Segment HatchedBar Cost Composition */}
              <StaggerReveal index={4}>
                <PaydeskSectionCard
                  title="Cost Composition"
                  subtitle="Multi-segment employer cost split (Base vs. Scenario)"
                  icon="chart.bar"
                >
                  <View style={styles.compBlock}>
                    <View style={styles.compHeader}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Current Base
                      </AppText>
                      <RollingNumber
                        formatted={formatCurrency(baseCost, currency)}
                        variant="captionSemiBold"
                        color={theme.textPrimary}
                      />
                    </View>
                    <HatchedBar segments={baseSegments} max={maxComposition} height={14} />
                  </View>

                  <View style={styles.compBlock}>
                    <View style={styles.compHeader}>
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                        Simulated Scenario
                      </AppText>
                      <RollingNumber
                        formatted={formatCurrency(scenCost, currency)}
                        variant="captionSemiBold"
                        color={theme.accentInfo}
                      />
                    </View>
                    <HatchedBar segments={scenarioSegments} max={maxComposition} height={14} />
                  </View>

                  <View style={styles.legendRow}>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: theme.accentInfo }]} />
                      <AppText variant="micro" color={theme.textSecondary}>
                        Net Take-Home
                      </AppText>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: theme.warning }]} />
                      <AppText variant="micro" color={theme.textSecondary}>
                        Employee Tax/Stat
                      </AppText>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: theme.success }]} />
                      <AppText variant="micro" color={theme.textSecondary}>
                        Employer Stat
                      </AppText>
                    </View>
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Live Base vs Scenario Comparison Rows */}
              <StaggerReveal index={5}>
                <PaydeskSectionCard
                  title="Base vs. Scenario Breakdown"
                  subtitle="Monthly projected deltas across payroll components"
                  iconNode={<ExcelFileIcon size={18} />}
                  noPadding
                >
                  {[
                    {
                      key: 'gross',
                      title: 'Gross Payroll',
                      baseVal: baseGross,
                      scenVal: scenGross,
                      icon: 'banknote' as const,
                    },
                    {
                      key: 'net',
                      title: 'Net Take-Home',
                      baseVal: baseNet,
                      scenVal: scenNet,
                      icon: 'wallet' as const,
                    },
                    {
                      key: 'emp-tax',
                      title: 'Employee Tax & Statutory',
                      baseVal: baseEmpTax,
                      scenVal: scenEmpTax,
                      icon: 'percent' as const,
                    },
                    {
                      key: 'empr-stat',
                      title: 'Employer Statutory Cost',
                      baseVal: baseEmprStat,
                      scenVal: scenEmprStat,
                      icon: 'shield.checkmark' as const,
                    },
                    {
                      key: 'total',
                      title: 'Total Employer Cost',
                      baseVal: baseCost,
                      scenVal: scenCost,
                      icon: 'building' as const,
                    },
                  ].map((row, idx, arr) => {
                    const diff = row.scenVal - row.baseVal;
                    return (
                      <PaydeskDetailRow
                        key={row.key}
                        title={row.title}
                        subtitle={`${formatCompactCurrency(row.baseVal, currency)} → ${formatCompactCurrency(row.scenVal, currency)}`}
                        icon={row.icon}
                        iconTone={diff > 0 ? 'warning' : 'ready'}
                        value={formatSignedDelta(diff, currency, true)}
                        valueTone={diff > 0 ? 'warning' : diff < 0 ? 'ready' : 'neutral'}
                        showChevron={false}
                        showSeparator={idx < arr.length - 1}
                      />
                    );
                  })}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Department Impact */}
              <MotionPresence visible={departmentImpact.length > 0}>
                <StaggerReveal index={6}>
                  <PaydeskSectionCard
                    title="Department Cost Impact"
                    subtitle="Projected monthly increase by department"
                    icon="person.2"
                    noPadding
                  >
                    <MotionLayoutView>
                      {departmentImpact.map((d, idx) => (
                        <PaydeskDetailRow
                          key={d.id}
                          title={d.name}
                          subtitle={`${d.headcount} employee${d.headcount === 1 ? '' : 's'} · ${formatCompactCurrency(d.baseCost, currency)} → ${formatCompactCurrency(d.scenarioCost, currency)}`}
                          value={formatSignedDelta(d.delta, currency, true)}
                          valueTone={d.delta > 0 ? 'warning' : 'neutral'}
                          showChevron={false}
                          showSeparator={idx < departmentImpact.length - 1}
                        />
                      ))}
                    </MotionLayoutView>
                  </PaydeskSectionCard>
                </StaggerReveal>
              </MotionPresence>

              <StaggerReveal index={7}>
                <MorphActionButton
                  state={simBtnState}
                  idleLabel="Re-run Simulation Snapshot"
                  loadingLabel="Recalculating Snapshot…"
                  successLabel="Snapshot Updated"
                  errorLabel="Retry Simulation"
                  icon="arrow.clockwise"
                  onPress={() => {
                    manualRunRef.current = true;
                    setSimBtnState('loading');
                    simulateMutation.mutate({
                      meritRaisePct,
                      newHiresCount,
                      allowanceDelta,
                      overtimeCapHours,
                    });
                  }}
                />
              </StaggerReveal>
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 42,
    gap: Spacing.lg,
  },
  resultsStack: {
    gap: Spacing.lg,
  },
  sandboxHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  sliderBlock: {
    gap: 10,
  },
  sliderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valuePill: {
    minWidth: 74,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  compBlock: {
    gap: 6,
  },
  compHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    paddingTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
  },
});
