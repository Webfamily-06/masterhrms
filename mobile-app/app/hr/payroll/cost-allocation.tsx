import React, { useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ExcelFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MotionPresence,
  RollingNumber,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { SkeletonCrossfade, WidgetChartSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';

const MONTH_SHORT = [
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

interface AllocationRow {
  code: string;
  name: string;
  budgetMonthly: number;
  gross: number;
  employerStatutory: number;
  totalCost: number;
  headcountWeight: number;
  budgetVariance: number;
  utilizationPct: number;
  perHeadCost: number;
  sharePct: number;
}

interface GlPreviewLine {
  componentKey: string;
  glAccountCode: string;
  glAccountName: string;
  type: 'debit' | 'credit';
  debit: number;
  credit: number;
  notes: string;
}

function formatRunPillLabel(run: Record<string, unknown>): string {
  const m = asNum(run.periodMonth ?? run.month, 0);
  const y = asNum(run.periodYear ?? run.year, 0);
  const base = m >= 1 && m <= 12 && y > 0 ? `${MONTH_SHORT[m - 1]} ${y}` : asStr(run.title, 'Run');
  const rt = asStr(run.runType, 'regular').toLowerCase();
  return rt !== 'regular' ? `${base} · Off` : base;
}

export default function CostAllocationScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ runId?: string }>();
  const initialRunId = (Array.isArray(params.runId) ? params.runId[0] : params.runId) || '';

  const [selectedRunId, setSelectedRunId] = useState<string>(initialRunId);

  const homeQuery = useQuery({
    queryKey: ['paydesk-payroll-home-meta'],
    queryFn: () => paydeskApi.getPayrollHome(),
    staleTime: 60_000,
  });

  const runsQuery = useQuery({
    queryKey: ['paydesk-hr-runs'],
    queryFn: () => paydeskApi.getHrPayrollRuns(),
    staleTime: 20_000,
  });

  const sortedRuns = useMemo(() => {
    const list = Array.isArray(runsQuery.data) ? runsQuery.data : [];
    return [...list].sort((a, b) => {
      const yDiff = asNum(b.periodYear, 0) - asNum(a.periodYear, 0);
      if (yDiff !== 0) return yDiff;
      return asNum(b.periodMonth, 0) - asNum(a.periodMonth, 0);
    });
  }, [runsQuery.data]);

  useEffect(() => {
    if (!selectedRunId && sortedRuns.length > 0) {
      const firstId = asStr(sortedRuns[0].id);
      if (firstId) setSelectedRunId(firstId);
    }
  }, [selectedRunId, sortedRuns]);

  const activeRunId = selectedRunId || asStr(sortedRuns[0]?.id, '');

  const allocationQuery = useQuery({
    queryKey: ['paydesk-cost-allocation', activeRunId],
    queryFn: () => paydeskApi.getCostAllocation(activeRunId),
    enabled: Boolean(activeRunId),
    staleTime: 15_000,
  });

  const glPreviewQuery = useQuery({
    queryKey: ['paydesk-gl-preview', activeRunId],
    queryFn: () => paydeskApi.getGlPreview(activeRunId),
    enabled: Boolean(activeRunId),
    staleTime: 15_000,
  });

  const currency = asStr(homeQuery.data?.currency, 'INR');

  const allocationData = (allocationQuery.data || {}) as Record<string, unknown>;
  const totalAllocatedCost = asNum(allocationData.totalAllocatedCost, 0);

  const allocations = useMemo<AllocationRow[]>(() => {
    const rawList = Array.isArray(allocationData.allocations)
      ? (allocationData.allocations as Array<Record<string, unknown>>)
      : [];
    const total = Math.max(
      totalAllocatedCost,
      rawList.reduce((s, r) => s + asNum(r.totalCost, 0), 0)
    );
    return rawList.map((r) => {
      const gross = asNum(r.gross, 0);
      const employerStatutory = asNum(r.employerStatutory, 0);
      const totalCost = asNum(r.totalCost, gross + employerStatutory);
      const headcountWeight = asNum(r.headcountWeight, 0);
      return {
        code: asStr(r.code, 'DEPT'),
        name: asStr(r.name, 'Department'),
        budgetMonthly: asNum(r.budgetMonthly, 0),
        gross,
        employerStatutory,
        totalCost,
        headcountWeight,
        budgetVariance: asNum(r.budgetVariance, 0),
        utilizationPct: asNum(r.utilizationPct, 0),
        perHeadCost: headcountWeight > 0 ? totalCost / headcountWeight : 0,
        sharePct: total > 0 ? (totalCost / total) * 100 : 0,
      };
    });
  }, [allocationData.allocations, totalAllocatedCost]);

  const summary = useMemo(() => {
    const totalGross = allocations.reduce((s, a) => s + a.gross, 0);
    const totalEmployerStat = allocations.reduce((s, a) => s + a.employerStatutory, 0);
    const totalFte = allocations.reduce((s, a) => s + a.headcountWeight, 0);
    const maxDeptCost = allocations.reduce((m, a) => Math.max(m, a.totalCost), 1);
    const avgPerHead = totalFte > 0 ? totalAllocatedCost / totalFte : 0;
    return { totalGross, totalEmployerStat, totalFte, maxDeptCost, avgPerHead };
  }, [allocations, totalAllocatedCost]);

  const glData = (glPreviewQuery.data || {}) as Record<string, unknown>;
  const glLines = useMemo<GlPreviewLine[]>(() => {
    const raw = Array.isArray(glData.lines) ? (glData.lines as Array<Record<string, unknown>>) : [];
    return raw.map((l) => ({
      componentKey: asStr(l.componentKey, ''),
      glAccountCode: asStr(l.glAccountCode, '—'),
      glAccountName: asStr(l.glAccountName, 'Ledger Account'),
      type: asStr(l.type, 'debit').toLowerCase() === 'credit' ? 'credit' : 'debit',
      debit: asNum(l.debit, 0),
      credit: asNum(l.credit, 0),
      notes: asStr(l.notes, ''),
    }));
  }, [glData.lines]);

  const totalDebit = asNum(glData.totalDebit, 0);
  const totalCredit = asNum(glData.totalCredit, 0);
  const isBalanced =
    glData.balanced !== undefined
      ? Boolean(glData.balanced)
      : Math.abs(totalDebit - totalCredit) < 0.01;

  const isLoading = runsQuery.isLoading || (Boolean(activeRunId) && allocationQuery.isLoading);
  const isError = runsQuery.isError || allocationQuery.isError;
  const isRefetching =
    runsQuery.isRefetching || allocationQuery.isRefetching || glPreviewQuery.isRefetching;

  const handleRefresh = () => {
    void runsQuery.refetch();
    if (activeRunId) {
      void allocationQuery.refetch();
      void glPreviewQuery.refetch();
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Cost Allocation', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {/* Run Selector Pills */}
        {sortedRuns.length > 0 ? (
          <StaggerReveal index={0}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.runPillsContent}
            >
              {sortedRuns.slice(0, 12).map((run) => {
                const id = asStr(run.id);
                const active = id === activeRunId;
                return (
                  <SpringPressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setSelectedRunId(id)}
                    style={[
                      styles.runChip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.textOnBrand : theme.textPrimary}
                      tabular
                    >
                      {formatRunPillLabel(run)}
                    </AppText>
                  </SpringPressable>
                );
              })}
            </ScrollView>
          </StaggerReveal>
        ) : null}

        <SkeletonCrossfade isLoading={isLoading} skeleton={<WidgetChartSkeleton />}>
          {isError ? (
            <ErrorState
              message="Unable to load department cost allocation data."
              onRetry={handleRefresh}
            />
          ) : !activeRunId ? (
            <EmptyState
              appearance="filled"
              accent="primary"
              backdrop="floor"
              illustration="departments"
              title="No Payroll Runs Found"
              message="Calculate a monthly or off-cycle payroll run to analyze department cost allocation and GL splits."
              actionLabel="View Pay Runs"
              onAction={() => router.push('/hr/payroll/runs' as Href)}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Headline Cost Allocation KPIs */}
              <StaggerReveal index={1}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Allocated CTC"
                    value={formatCompactCurrency(totalAllocatedCost, currency)}
                    subtitle={`Gross ${formatCompactCurrency(summary.totalGross, currency)}`}
                    icon="chart.bar"
                    iconTone="pending"
                    progress={
                      totalAllocatedCost > 0
                        ? Math.round((summary.totalGross / totalAllocatedCost) * 100)
                        : 0
                    }
                    progressTone="primary"
                  />
                  <PaydeskKpiTile
                    label="Avg Cost / Head"
                    value={formatCompactCurrency(summary.avgPerHead, currency)}
                    subtitle={`${summary.totalFte.toFixed(summary.totalFte % 1 === 0 ? 0 : 1)} FTE · ${allocations.length} units`}
                    icon="person.2"
                    iconTone="ready"
                    progress={
                      totalAllocatedCost > 0
                        ? Math.round((summary.totalEmployerStat / totalAllocatedCost) * 100)
                        : 0
                    }
                    progressTone="success"
                  />
                </View>
              </StaggerReveal>

              {/* Stacked Horizontal Gross vs. Employer Statutory HatchedBars per Department */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Department Gross vs. Employer Statutory"
                  subtitle="Fully-loaded payroll split scaled across cost centers"
                  icon="building"
                  statusPill={{
                    label: `${allocations.length} CENTERS`,
                    tone: allocations.length > 0 ? 'ready' : 'neutral',
                  }}
                >
                  {allocations.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="departments"
                      title="No Cost Allocations Yet"
                      message="Generate payslips for this payroll run to compute department and cost center splits."
                    />
                  ) : (
                    <>
                      <View style={styles.legendRow}>
                        <View style={styles.legendItem}>
                          <View style={[styles.legendDot, { backgroundColor: theme.accentInfo }]} />
                          <AppText variant="micro" color={theme.textSecondary}>
                            Gross Pay ({formatCompactCurrency(summary.totalGross, currency)})
                          </AppText>
                        </View>
                        <View style={styles.legendItem}>
                          <View style={[styles.legendDot, { backgroundColor: theme.success }]} />
                          <AppText variant="micro" color={theme.textSecondary}>
                            Employer Statutory (
                            {formatCompactCurrency(summary.totalEmployerStat, currency)})
                          </AppText>
                        </View>
                      </View>

                      <View style={styles.barsList}>
                        {allocations.map((row) => (
                          <View key={row.code} style={styles.deptBarBlock}>
                            <View style={styles.deptBarHead}>
                              <View style={styles.deptNameWrap}>
                                <AppText
                                  variant="bodySemiBold"
                                  color={theme.textPrimary}
                                  numberOfLines={1}
                                  style={styles.flexShrink}
                                >
                                  {row.name}
                                </AppText>
                                <View
                                  style={[styles.codeTag, { backgroundColor: theme.bgSurfaceAlt }]}
                                >
                                  <AppText variant="micro" color={theme.textSecondary} tabular>
                                    {row.code}
                                  </AppText>
                                </View>
                              </View>
                              <AppText variant="bodySemiBold" color={theme.textPrimary} tabular>
                                {formatCompactCurrency(row.totalCost, currency)}
                              </AppText>
                            </View>

                            <HatchedBar
                              height={11}
                              max={summary.maxDeptCost}
                              segments={[
                                { id: `${row.code}-gross`, value: row.gross, tone: 'primary' },
                                {
                                  id: `${row.code}-stat`,
                                  value: row.employerStatutory,
                                  tone: 'success',
                                },
                              ]}
                              accessibilityLabel={`${row.name}: ${formatCurrency(row.totalCost, currency)}`}
                            />

                            <View style={styles.deptBarFoot}>
                              <AppText variant="micro" color={theme.textMuted} tabular>
                                Gross {formatCompactCurrency(row.gross, currency)} · Stat.{' '}
                                {formatCompactCurrency(row.employerStatutory, currency)}
                              </AppText>
                              <AppText variant="micro" color={theme.accentInfo} tabular>
                                {row.sharePct.toFixed(1)}% share
                              </AppText>
                            </View>
                          </View>
                        ))}
                      </View>
                    </>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Per-Head Cost Table Rows */}
              {allocations.length > 0 ? (
                <StaggerReveal index={3}>
                  <PaydeskSectionCard
                    title="Per-Head Cost Breakdown"
                    subtitle="Unit economics & budget utilization by department"
                    iconNode={<ExcelFileIcon size={18} />}
                    noPadding
                  >
                    {allocations.map((row, idx) => {
                      const hasBudget = row.budgetMonthly > 0;
                      const overBudget = hasBudget && row.totalCost > row.budgetMonthly;
                      return (
                        <PaydeskDetailRow
                          key={`perhead-${row.code}`}
                          title={row.name}
                          subtitle={`${row.headcountWeight.toFixed(row.headcountWeight % 1 === 0 ? 0 : 1)} FTE · Total ${formatCompactCurrency(row.totalCost, currency)}${hasBudget ? ` · ${row.utilizationPct.toFixed(0)}% of budget` : ''}`}
                          icon="person.2"
                          iconTone={overBudget ? 'blocked' : 'pending'}
                          value={`${formatCompactCurrency(row.perHeadCost, currency)}/hd`}
                          statusPill={{
                            label: hasBudget
                              ? overBudget
                                ? 'OVER BUDGET'
                                : 'ON BUDGET'
                              : `${row.sharePct.toFixed(0)}%`,
                            tone: overBudget ? 'blocked' : hasBudget ? 'ready' : 'neutral',
                          }}
                          showSeparator={idx < allocations.length - 1}
                        />
                      );
                    })}
                  </PaydeskSectionCard>
                </StaggerReveal>
              ) : null}

              {/* Balanced Double-Entry GL Journal Preview */}
              <StaggerReveal index={4}>
                <PaydeskSectionCard
                  title="Double-Entry GL Journal Preview"
                  subtitle="Debits = Credits verification before ledger posting"
                  icon="receipt"
                  statusPill={{
                    label:
                      glLines.length === 0 ? 'NO LINES' : isBalanced ? 'BALANCED' : 'UNBALANCED',
                    tone: glLines.length === 0 ? 'neutral' : isBalanced ? 'ready' : 'blocked',
                  }}
                  actionLabel="Sync GL"
                  onActionPress={() =>
                    router.push({
                      pathname: '/hr/payroll/accounting',
                      params: { runId: activeRunId },
                    } as Href)
                  }
                  noPadding={glLines.length > 0}
                >
                  {glLines.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="calculations"
                      title="No Journal Lines Yet"
                      message="Calculate employee payslips in this run to preview double-entry GL postings."
                    />
                  ) : (
                    <>
                      <View style={styles.glTotalsStrip}>
                        <View
                          style={[
                            styles.glTotalBox,
                            { backgroundColor: theme.bgInfoSoft, borderColor: theme.borderSubtle },
                          ]}
                        >
                          <AppText variant="micro" color={theme.accentInfo}>
                            TOTAL DEBITS
                          </AppText>
                          <RollingNumber
                            formatted={formatCurrency(totalDebit, currency)}
                            variant="cardTitle"
                            color={theme.textPrimary}
                          />
                        </View>
                        <View
                          style={[
                            styles.glTotalBox,
                            {
                              backgroundColor: theme.bgSuccessSoft,
                              borderColor: theme.borderSubtle,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={theme.success}>
                            TOTAL CREDITS
                          </AppText>
                          <RollingNumber
                            formatted={formatCurrency(totalCredit, currency)}
                            variant="cardTitle"
                            color={theme.textPrimary}
                          />
                        </View>
                      </View>

                      {glLines.map((line, idx) => (
                        <PaydeskDetailRow
                          key={`${line.glAccountCode}-${line.type}-${idx}`}
                          title={`${line.glAccountCode} · ${line.glAccountName}`}
                          subtitle={line.notes || line.componentKey}
                          statusPill={{
                            label: line.type === 'debit' ? 'DR' : 'CR',
                            tone: line.type === 'debit' ? 'pending' : 'ready',
                          }}
                          value={formatCurrency(
                            line.type === 'debit' ? line.debit : line.credit,
                            currency
                          )}
                          valueTone={line.type === 'debit' ? 'pending' : 'ready'}
                          showSeparator={idx < glLines.length - 1}
                        />
                      ))}
                    </>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              <MotionPresence visible={glLines.length > 0}>
                <ExplainabilityNote
                  tone={isBalanced ? 'success' : 'warning'}
                  title={
                    isBalanced ? 'Debits Equal Credits (Balanced)' : 'Journal Variance Detected'
                  }
                  message={
                    isBalanced
                      ? `${glLines.length} double-entry lines verified (${formatCurrency(totalDebit, currency)} DR = ${formatCurrency(totalCredit, currency)} CR). Ready for accounting ledger posting.`
                      : `Debits (${formatCurrency(totalDebit, currency)}) and Credits (${formatCurrency(totalCredit, currency)}) differ. Inspect GL mapping codes before posting.`
                  }
                />
              </MotionPresence>

              {/* CTA to Accounting Sync */}
              <StaggerReveal index={5}>
                <AppButton
                  label="Open Accounting & GL Sync"
                  variant="primary"
                  icon={
                    <AppSymbol
                      name="arrow.triangle.2.circlepath"
                      size={16}
                      color={theme.textOnBrand}
                      weight="semibold"
                    />
                  }
                  onPress={() =>
                    router.push({
                      pathname: '/hr/payroll/accounting',
                      params: { runId: activeRunId },
                    } as Href)
                  }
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
  safe: {
    flex: 1,
  },
  scroll: {
    padding: Spacing.lg,
    paddingBottom: 42,
    gap: Spacing.md,
  },
  contentStack: {
    gap: Spacing.md,
  },
  runPillsContent: {
    gap: 8,
    paddingVertical: 2,
  },
  runChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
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
  barsList: {
    gap: 14,
  },
  deptBarBlock: {
    gap: 6,
  },
  deptBarHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  deptNameWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  flexShrink: {
    flexShrink: 1,
  },
  codeTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  deptBarFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  glTotalsStrip: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: Spacing.lg,
    paddingTop: 12,
    paddingBottom: 8,
  },
  glTotalBox: {
    flex: 1,
    padding: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
});
