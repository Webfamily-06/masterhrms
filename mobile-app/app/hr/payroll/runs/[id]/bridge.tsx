import React, { useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  formatSignedDelta,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
  WaterfallBridgeSvg,
  type WaterfallBridgeStep,
} from '@/components/payroll-ui';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { MotionPresence, StaggerReveal } from '@/components/ui/motion-primitives';
import { SkeletonCrossfade, WidgetChartSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Spacing } from '@/theme/tokens';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function formatPeriod(run: Record<string, unknown> | null | undefined): string {
  if (!run) return 'Prior Period';
  const m = asNum(run.periodMonth, 0);
  const y = asNum(run.periodYear, 0);
  if (m >= 1 && m <= 12 && y > 0) {
    return `${MONTH_NAMES[m - 1]} ${y}`;
  }
  return 'Payroll Run';
}

export default function PayrollRunBridgeScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const runId = (Array.isArray(params.id) ? params.id[0] : params.id) || 'latest';
  const [selectedStepDetail, setSelectedStepDetail] = useState<string | null>(null);

  const bridgeQuery = useQuery({
    queryKey: ['paydesk-run-bridge', runId],
    queryFn: () => paydeskApi.getRunBridge(runId),
    staleTime: 20_000,
  });

  const data = (bridgeQuery.data || {}) as Record<string, unknown>;
  const currentRun = (data.run as Record<string, unknown> | null | undefined) || null;
  const previousRun = (data.previousRun as Record<string, unknown> | null | undefined) || null;
  const currency = asStr(currentRun?.currency ?? data.currency, 'INR');

  const priorNet = asNum(previousRun?.totalNet, 0);
  const currentNet = asNum(currentRun?.totalNet, 0);
  const netDelta = asNum(data.netDelta, currentNet - priorNet);
  const netDeltaPct = asNum(data.netDeltaPct, 0);

  const waterfallSteps = useMemo<WaterfallBridgeStep[]>(() => {
    const raw = Array.isArray(data.waterfall)
      ? (data.waterfall as Array<Record<string, unknown>>)
      : [];
    return raw
      .filter((item) => {
        const t = asStr(item.type).toLowerCase();
        if (t === 'base' || t === 'total') return true;
        return Math.abs(asNum(item.amount, 0)) > 0.009 || raw.length <= 6;
      })
      .map((item, idx) => {
        const type = asStr(item.type).toLowerCase();
        const amt = asNum(item.amount, 0);
        const kind: WaterfallBridgeStep['kind'] =
          type === 'base' || type === 'total' ? 'total' : amt >= 0 ? 'increase' : 'decrease';
        return {
          id: asStr(item.key, `step-${idx}`),
          label: asStr(item.label, `Driver ${idx + 1}`),
          amount: amt,
          kind,
          detail:
            kind === 'total'
              ? idx === 0
                ? `${formatPeriod(previousRun)} baseline`
                : `${formatPeriod(currentRun)} net total`
              : amt >= 0
                ? 'Upward payroll impact'
                : 'Downward payroll impact',
        };
      });
  }, [currentRun, data.waterfall, previousRun]);

  const departmentDeltas = useMemo(() => {
    const raw = Array.isArray(data.departmentDeltas)
      ? (data.departmentDeltas as Array<Record<string, unknown>>)
      : [];
    return raw.map((d, idx) => ({
      id: asStr(d.name, `dept-${idx}`),
      name: asStr(d.name, 'General'),
      previousNet: asNum(d.previousNet, 0),
      currentNet: asNum(d.currentNet, 0),
      delta: asNum(d.delta, 0),
      deltaPct: asNum(d.deltaPct, 0),
      headcountDelta: asNum(d.headcountDelta, 0),
    }));
  }, [data.departmentDeltas]);

  const maxAbsDeptDelta = useMemo(
    () => Math.max(1, ...departmentDeltas.map((d) => Math.abs(d.delta))),
    [departmentDeltas]
  );

  const biggestMovers = useMemo(() => {
    const raw = Array.isArray(data.biggestMovers)
      ? (data.biggestMovers as Array<Record<string, unknown>>)
      : [];
    return raw.map((m, idx) => ({
      id: `${asStr(m.employeeId, String(idx))}-${idx}`,
      employeeId: asStr(m.employeeId),
      employeeCode: asStr(m.employeeCode, '—'),
      employeeName: asStr(m.employeeName, 'Employee'),
      departmentName: asStr(m.departmentName, 'General'),
      previousNet: asNum(m.previousNet, 0),
      currentNet: asNum(m.currentNet, 0),
      delta: asNum(m.delta, 0),
      deltaPct: asNum(m.deltaPct, 0),
      reason: asStr(m.reason, 'Net adjustment'),
    }));
  }, [data.biggestMovers]);

  const topDriver = useMemo(() => {
    const deltasOnly = waterfallSteps.filter((s) => s.kind !== 'total');
    if (deltasOnly.length === 0) return null;
    return deltasOnly.reduce((best, cur) =>
      Math.abs(cur.amount) > Math.abs(best.amount) ? cur : best
    );
  }, [waterfallSteps]);

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Month-on-Month Bridge',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={bridgeQuery.isRefetching}
            onRefresh={() => void bridgeQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <SkeletonCrossfade isLoading={bridgeQuery.isLoading} skeleton={<WidgetChartSkeleton />}>
          {bridgeQuery.isError ? (
            <ErrorState
              message={
                bridgeQuery.error instanceof Error
                  ? bridgeQuery.error.message
                  : 'Unable to load month-on-month payroll bridge.'
              }
              onRetry={() => void bridgeQuery.refetch()}
            />
          ) : !currentRun ? (
            <EmptyState
              title="No Bridge Comparison Available"
              message="Calculate at least one payroll run to view the month-on-month variance bridge and movers."
              illustration="charts"
              appearance="filled"
              accent="primary"
              backdrop="floor"
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Prior vs Current Net KPIs */}
              <StaggerReveal index={0}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label={formatPeriod(previousRun)}
                    value={formatCompactCurrency(priorNet, currency)}
                    subtitle={
                      previousRun
                        ? `${asNum(previousRun.employeeCount, 0)} paid · Prior Net`
                        : 'No prior run baseline'
                    }
                    icon="clock"
                    iconTone="neutral"
                  />
                  <PaydeskKpiTile
                    label={formatPeriod(currentRun)}
                    value={formatCompactCurrency(currentNet, currency)}
                    subtitle={`${asNum(currentRun.employeeCount, 0)} paid · Current Net`}
                    icon="banknote"
                    iconTone={netDelta > 0 ? 'warning' : 'ready'}
                    deltaLabel={`${netDeltaPct > 0 ? '+' : ''}${netDeltaPct.toFixed(1)}%`}
                    deltaTone={netDelta > 0 ? 'negative' : netDelta < 0 ? 'positive' : 'neutral'}
                  />
                </View>
              </StaggerReveal>

              <MotionPresence visible={Boolean(topDriver)}>
                {topDriver ? (
                  <ExplainabilityNote
                    tone={netDelta > 0 ? 'warning' : 'info'}
                    title={`Primary Variance Driver: ${topDriver.label}`}
                    message={
                      selectedStepDetail ||
                      `Net payroll shifted by ${formatSignedDelta(netDelta, currency, false)} (${netDeltaPct > 0 ? '+' : ''}${netDeltaPct.toFixed(1)}%). ${topDriver.label} accounts for ${formatSignedDelta(topDriver.amount, currency, false)} of the movement.`
                    }
                  />
                ) : null}
              </MotionPresence>

              {/* Waterfall Bridge SVG */}
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="Net Pay Waterfall"
                  subtitle="Tap any bar to inspect exact component impact"
                  icon="chart.bar"
                  statusPill={{
                    label: formatSignedDelta(netDelta, currency, true),
                    tone: netDelta > 0 ? 'warning' : netDelta < 0 ? 'ready' : 'neutral',
                  }}
                >
                  {waterfallSteps.length > 0 ? (
                    <WaterfallBridgeSvg
                      steps={waterfallSteps}
                      currency={currency}
                      onSelectStep={(step) => {
                        setSelectedStepDetail(
                          `${step.label}: ${step.kind === 'total' ? formatCurrency(step.amount, currency) : formatSignedDelta(step.amount, currency, false)}${step.detail ? ` — ${step.detail}` : ''}.`
                        );
                      }}
                    />
                  ) : (
                    <EmptyState
                      compact
                      title="Flat Month-on-Month Run"
                      message="No component variances detected between periods."
                      illustration="charts"
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                    />
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Department Net Deltas */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Department Net Deltas"
                  subtitle="Sorted by largest absolute net movement"
                  icon="building"
                >
                  {departmentDeltas.length === 0 ? (
                    <EmptyState
                      compact
                      title="No Department Deltas"
                      message="Department variance bars will appear once payslips are generated."
                      illustration="departments"
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                    />
                  ) : (
                    <View style={styles.deptList}>
                      {departmentDeltas.map((dept) => {
                        const tone =
                          dept.delta > 0 ? 'amber' : dept.delta < 0 ? 'success' : 'neutral';
                        return (
                          <View key={dept.id} style={styles.deptBlock}>
                            <View style={styles.deptHeader}>
                              <View style={styles.deptTitleRow}>
                                <AppText variant="bodySemiBold" color={theme.textPrimary}>
                                  {dept.name}
                                </AppText>
                                {dept.headcountDelta !== 0 ? (
                                  <PaydeskStatusPill
                                    label={`${dept.headcountDelta > 0 ? '+' : ''}${dept.headcountDelta} HC`}
                                    tone={dept.headcountDelta > 0 ? 'pending' : 'warning'}
                                    showDot={false}
                                  />
                                ) : null}
                              </View>
                              <AppText
                                variant="bodySemiBold"
                                color={
                                  dept.delta > 0
                                    ? theme.warning
                                    : dept.delta < 0
                                      ? theme.success
                                      : theme.textSecondary
                                }
                                tabular
                              >
                                {formatSignedDelta(dept.delta, currency, true)}
                              </AppText>
                            </View>
                            <HatchedBar
                              value={Math.abs(dept.delta)}
                              max={maxAbsDeptDelta}
                              tone={tone}
                              height={9}
                            />
                            <AppText variant="micro" color={theme.textMuted} tabular>
                              {formatCompactCurrency(dept.previousNet, currency)} →{' '}
                              {formatCompactCurrency(dept.currentNet, currency)} (
                              {dept.deltaPct > 0 ? '+' : ''}
                              {dept.deltaPct.toFixed(1)}%)
                            </AppText>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Biggest Movers */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Biggest Movers"
                  subtitle="Tap an employee to inspect their full payroll profile"
                  icon="person.2"
                  statusPill={{ label: `${biggestMovers.length} people`, tone: 'neutral' }}
                  noPadding
                >
                  {biggestMovers.length === 0 ? (
                    <View style={styles.emptyPad}>
                      <EmptyState
                        compact
                        title="No Individual Movers"
                        message="Every active employee has identical net pay compared to the prior cycle."
                        illustration="teams"
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                      />
                    </View>
                  ) : (
                    biggestMovers.map((mover, idx) => {
                      const isUp = mover.delta > 0;
                      return (
                        <PaydeskDetailRow
                          key={mover.id}
                          sharedTag={mover.employeeId ? `employee-${mover.employeeId}` : undefined}
                          title={mover.employeeName}
                          subtitle={`${mover.departmentName} · ${mover.reason} · ${formatCompactCurrency(mover.previousNet, currency)} → ${formatCompactCurrency(mover.currentNet, currency)}`}
                          icon={isUp ? 'chart.line.uptrend' : 'chart.line.downtrend'}
                          iconTone={isUp ? 'warning' : 'ready'}
                          value={formatSignedDelta(mover.delta, currency, true)}
                          valueTone={isUp ? 'warning' : 'ready'}
                          showSeparator={idx < biggestMovers.length - 1}
                          onPress={
                            mover.employeeId
                              ? () => router.push(`/hr/employees/${mover.employeeId}` as Href)
                              : undefined
                          }
                        />
                      );
                    })
                  )}
                </PaydeskSectionCard>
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
  contentStack: {
    gap: Spacing.lg,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  deptList: {
    gap: Spacing.md,
  },
  deptBlock: {
    gap: 6,
  },
  deptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  deptTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  emptyPad: {
    padding: Spacing.lg,
  },
});
