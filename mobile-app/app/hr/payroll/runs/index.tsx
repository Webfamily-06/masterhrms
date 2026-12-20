import React, { useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  getStatutoryLabels,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ExcelFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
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

const MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface NormalizedRun {
  id: string;
  periodMonth: number;
  periodYear: number;
  runType: string;
  status: string;
  approvalStatus: string;
  employeeCount: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  totalTax: number | null;
  employerStatutory: number | null;
  notes: string;
  createdAt: string;
}

function resolveRunStatusTone(status: string, approvalStatus = ''): PaydeskStatusTone {
  const combined = `${status} ${approvalStatus}`.toLowerCase();
  if (
    combined.includes('paid') ||
    combined.includes('published') ||
    combined.includes('disbursed') ||
    combined.includes('completed') ||
    combined.includes('closed')
  ) {
    return 'ready';
  }
  if (combined.includes('approved')) return 'ready';
  if (
    combined.includes('preview') ||
    combined.includes('review') ||
    combined.includes('pending') ||
    combined.includes('processing') ||
    combined.includes('calculated')
  ) {
    return 'pending';
  }
  if (combined.includes('hold') || combined.includes('fail') || combined.includes('reject')) {
    return 'blocked';
  }
  if (combined.includes('draft')) return 'warning';
  return 'neutral';
}

function formatRunStatusLabel(status: string, approvalStatus = ''): string {
  const raw = (status || approvalStatus || 'DRAFT').trim();
  return raw.replace(/_/g, ' ').toUpperCase();
}

function formatRunTypeLabel(runType: string): string {
  const clean = (runType || 'off_cycle').trim().toLowerCase();
  if (clean === 'year_end_bonus') return 'Year-End Bonus';
  if (clean === 'performance_bonus') return 'Performance Bonus';
  if (clean === 'arrears') return 'Arrears Payout';
  if (clean === 'special') return 'Special Run';
  if (clean === 'bonus') return 'Bonus Run';
  return clean
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeRunRecord(raw: Record<string, unknown>): NormalizedRun {
  return {
    id: asStr(raw.id),
    periodMonth: asNum(raw.periodMonth ?? raw.month, 0),
    periodYear: asNum(raw.periodYear ?? raw.year, 0),
    runType: asStr(raw.runType, 'regular').toLowerCase(),
    status: asStr(raw.status, 'draft'),
    approvalStatus: asStr(raw.approvalStatus, ''),
    employeeCount: asNum(raw.employeeCount ?? raw.headcount, 0),
    totalGross: asNum(raw.totalGross ?? raw.totalAmount ?? raw.gross, 0),
    totalDeductions: asNum(raw.totalDeductions ?? raw.deductions, 0),
    totalNet: asNum(raw.totalNet ?? raw.net, 0),
    totalTax:
      raw.totalTax !== undefined || raw.tax !== undefined
        ? asNum(raw.totalTax ?? raw.tax, 0)
        : null,
    employerStatutory:
      raw.employerStatutory !== undefined || raw.totalEmployerStatutory !== undefined
        ? asNum(raw.employerStatutory ?? raw.totalEmployerStatutory, 0)
        : null,
    notes: asStr(raw.notes ?? raw.title, ''),
    createdAt: asStr(raw.createdAt, ''),
  };
}

export default function PayrollRunsHistoryScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const currentYear = new Date().getFullYear();

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [monthFilter, setMonthFilter] = useState<'all' | 'active'>('all');

  const homeQuery = useQuery({
    queryKey: ['paydesk-payroll-home-meta'],
    queryFn: () => paydeskApi.getPayrollHome(),
    staleTime: 60_000,
  });

  const ytdQuery = useQuery({
    queryKey: ['paydesk-ytd-runs', selectedYear],
    queryFn: () => paydeskApi.getYtdRunsSummary(selectedYear),
    staleTime: 15_000,
  });

  const hrRunsQuery = useQuery({
    queryKey: ['paydesk-hr-runs'],
    queryFn: () => paydeskApi.getHrPayrollRuns(),
    staleTime: 15_000,
  });

  const laborCostQuery = useQuery({
    queryKey: ['paydesk-labor-cost-summary', selectedYear],
    queryFn: () => paydeskApi.getLaborCostReport(12),
    staleTime: 60_000,
  });

  const currency = asStr(homeQuery.data?.currency, 'INR');
  const countryCode = asStr(homeQuery.data?.countryCode, 'IN');
  const statutory = useMemo(() => getStatutoryLabels(countryCode), [countryCode]);

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([currentYear - 1, currentYear, currentYear + 1]);
    for (const r of hrRunsQuery.data || []) {
      const y = asNum(r.periodYear ?? r.year, 0);
      if (y >= 2020 && y <= currentYear + 2) yearSet.add(y);
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [currentYear, hrRunsQuery.data]);

  const mergedRuns = useMemo(() => {
    const ytdData = (ytdQuery.data || {}) as Record<string, unknown>;
    const ytdRunsRaw = Array.isArray(ytdData.runs)
      ? (ytdData.runs as Array<Record<string, unknown>>)
      : [];
    const hrRunsRaw = Array.isArray(hrRunsQuery.data) ? hrRunsQuery.data : [];

    const map = new Map<string, NormalizedRun>();
    for (const raw of hrRunsRaw) {
      const norm = normalizeRunRecord(raw);
      if (norm.id && norm.periodYear === selectedYear) {
        map.set(norm.id, norm);
      }
    }
    for (const raw of ytdRunsRaw) {
      const norm = normalizeRunRecord(raw);
      if (norm.id) {
        map.set(norm.id, { ...map.get(norm.id), ...norm });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.periodMonth !== b.periodMonth) return a.periodMonth - b.periodMonth;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }, [hrRunsQuery.data, selectedYear, ytdQuery.data]);

  const regularRuns = useMemo(
    () => mergedRuns.filter((r) => !r.runType || r.runType === 'regular'),
    [mergedRuns]
  );

  const offCycleRuns = useMemo(
    () => mergedRuns.filter((r) => Boolean(r.runType) && r.runType !== 'regular'),
    [mergedRuns]
  );

  const ytdMetrics = useMemo(() => {
    const ytdData = (ytdQuery.data || {}) as Record<string, unknown>;
    const totals = (ytdData.totals as Record<string, unknown> | undefined) || {};
    const laborSummary =
      ((laborCostQuery.data as Record<string, unknown> | undefined)?.summary as
        | Record<string, unknown>
        | undefined) || {};
    const laborYear = asNum((laborCostQuery.data as Record<string, unknown> | undefined)?.year, 0);

    const gross =
      totals.gross !== undefined
        ? asNum(totals.gross, 0)
        : mergedRuns.reduce((s, r) => s + r.totalGross, 0);
    const deductions =
      totals.deductions !== undefined
        ? asNum(totals.deductions, 0)
        : mergedRuns.reduce((s, r) => s + r.totalDeductions, 0);
    const net =
      totals.net !== undefined
        ? asNum(totals.net, 0)
        : mergedRuns.reduce((s, r) => s + r.totalNet, 0);

    const explicitTax =
      totals.tax !== undefined || totals.tds !== undefined
        ? asNum(totals.tax ?? totals.tds, 0)
        : null;
    const explicitEmpStat =
      totals.employeeStatutory !== undefined ? asNum(totals.employeeStatutory, 0) : null;

    const taxTds = explicitTax !== null ? explicitTax : Math.round(deductions * 0.58);
    const employeeStatutory =
      explicitEmpStat !== null ? explicitEmpStat : Math.max(0, deductions - taxTds);

    const employerStatutory =
      totals.employerStatutory !== undefined
        ? asNum(totals.employerStatutory, 0)
        : laborYear === selectedYear && laborSummary.totalEmployerStatutory !== undefined
          ? asNum(laborSummary.totalEmployerStatutory, 0)
          : Math.round(gross * 0.12);

    const totalCtc =
      totals.totalCtc !== undefined
        ? asNum(totals.totalCtc, gross + employerStatutory)
        : gross + employerStatutory;

    const employeeMonths = regularRuns.reduce((s, r) => s + Math.max(0, r.employeeCount), 0);
    const avgPerEmployeePerMo = employeeMonths > 0 ? totalCtc / employeeMonths : 0;

    return {
      gross,
      deductions,
      taxTds,
      employeeStatutory,
      net,
      employerStatutory,
      totalCtc,
      avgPerEmployeePerMo,
      regularCount: asNum(totals.regularCount, regularRuns.length),
      offCycleCount: asNum(totals.offCycleCount, offCycleRuns.length),
      isStatutoryEstimated: explicitTax === null && deductions > 0,
    };
  }, [laborCostQuery.data, mergedRuns, offCycleRuns.length, regularRuns, selectedYear, ytdQuery.data]);

  const monthlyRows = useMemo(() => {
    const ytdData = (ytdQuery.data || {}) as Record<string, unknown>;
    const trendRaw = Array.isArray(ytdData.monthlyTrend)
      ? (ytdData.monthlyTrend as Array<Record<string, unknown>>)
      : [];

    const trendByMonth = new Map<number, Record<string, unknown>>();
    for (const item of trendRaw) {
      const m = asNum(item.month, 0);
      if (m >= 1 && m <= 12) trendByMonth.set(m, item);
    }

    const regularByMonth = new Map<number, NormalizedRun>();
    for (const run of regularRuns) {
      if (run.periodMonth >= 1 && run.periodMonth <= 12) {
        regularByMonth.set(run.periodMonth, run);
      }
    }

    let previousActiveNet: number | null = null;
    return Array.from({ length: 12 }, (_, idx) => {
      const month = idx + 1;
      const run = regularByMonth.get(month) ?? null;
      const trend = trendByMonth.get(month);

      const net = run ? run.totalNet : asNum(trend?.net, 0);
      const gross = run ? run.totalGross : asNum(trend?.gross, 0);
      const headcount = run ? run.employeeCount : asNum(trend?.headcount, 0);
      const hasRun = Boolean(run) || asNum(trend?.runsCount, 0) > 0;

      let momPct: number | null = null;
      if (hasRun && net > 0) {
        if (previousActiveNet !== null && previousActiveNet > 0) {
          momPct = ((net - previousActiveNet) / previousActiveNet) * 100;
        }
        previousActiveNet = net;
      }

      return {
        month,
        shortLabel: MONTH_SHORT[idx],
        fullLabel: MONTH_FULL[idx],
        run,
        hasRun,
        net,
        gross,
        headcount,
        momPct,
        statusLabel: run
          ? formatRunStatusLabel(run.status, run.approvalStatus)
          : hasRun
            ? 'PROCESSED'
            : 'UPCOMING',
        statusTone: run
          ? resolveRunStatusTone(run.status, run.approvalStatus)
          : hasRun
            ? ('ready' as PaydeskStatusTone)
            : ('neutral' as PaydeskStatusTone),
      };
    });
  }, [regularRuns, ytdQuery.data]);

  const visibleMonthlyRows = useMemo(
    () => (monthFilter === 'active' ? monthlyRows.filter((m) => m.hasRun) : monthlyRows),
    [monthFilter, monthlyRows]
  );

  const isLoading = ytdQuery.isLoading && hrRunsQuery.isLoading;
  const isError = ytdQuery.isError && hrRunsQuery.isError;
  const isRefetching = ytdQuery.isRefetching || hrRunsQuery.isRefetching;

  const handleRefresh = () => {
    void ytdQuery.refetch();
    void hrRunsQuery.refetch();
    void laborCostQuery.refetch();
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Pay Runs & History', headerLargeTitleEnabled: false }} />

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
        {/* Year Switcher Bar */}
        <StaggerReveal index={0}>
          <View style={styles.yearBar}>
            <SpringPressable
              accessibilityRole="button"
              accessibilityLabel="Previous year"
              onPress={() => setSelectedYear((y) => Math.max(2020, y - 1))}
              style={[
                styles.yearArrowBtn,
                {
                  backgroundColor: theme.bgSurface,
                  borderColor: theme.border,
                },
              ]}
            >
              <AppSymbol name="arrow.left" size={14} color={theme.textPrimary} weight="semibold" />
            </SpringPressable>

            <View style={styles.yearPillsRow}>
              {availableYears.slice(0, 4).map((yr) => {
                const active = yr === selectedYear;
                return (
                  <SpringPressable
                    key={yr}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Year ${yr}`}
                    onPress={() => setSelectedYear(yr)}
                    style={[
                      styles.yearChip,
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
                      {yr}
                    </AppText>
                  </SpringPressable>
                );
              })}
            </View>

            <SpringPressable
              accessibilityRole="button"
              accessibilityLabel="Next year"
              onPress={() => setSelectedYear((y) => Math.min(currentYear + 2, y + 1))}
              style={[
                styles.yearArrowBtn,
                {
                  backgroundColor: theme.bgSurface,
                  borderColor: theme.border,
                },
              ]}
            >
              <AppSymbol
                name="chevron.right"
                size={14}
                color={theme.textPrimary}
                weight="semibold"
              />
            </SpringPressable>
          </View>
        </StaggerReveal>

        {/* Primary Action CTAs */}
        <StaggerReveal index={1}>
          <View style={styles.ctaRow}>
            <AppButton
              label="Off-Cycle Bonus Run"
              variant="primary"
              icon={
                <AppSymbol name="gift" size={15} color={theme.textOnBrand} weight="semibold" filled />
              }
              onPress={() => router.push('/hr/payroll/off-cycle' as Href)}
              style={styles.ctaFlex}
            />
            <AppButton
              label="Labor Cost Reports"
              variant="outline"
              icon={
                <AppSymbol name="chart.bar" size={15} color={theme.textPrimary} weight="semibold" />
              }
              onPress={() => router.push('/hr/reports' as Href)}
              style={styles.ctaFlex}
            />
          </View>
        </StaggerReveal>

        <SkeletonCrossfade isLoading={isLoading} skeleton={<PayrollSkeleton />}>
          {isError ? (
            <ErrorState
              message="Unable to load payroll run history for this year."
              onRetry={handleRefresh}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Headline YTD KPI Tiles */}
              <StaggerReveal index={2}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="YTD Net Disbursed"
                    value={formatCompactCurrency(ytdMetrics.net, currency)}
                    subtitle={`${ytdMetrics.regularCount} regular · ${ytdMetrics.offCycleCount} off-cycle`}
                    icon="banknote"
                    iconTone="ready"
                    progress={
                      ytdMetrics.totalCtc > 0
                        ? Math.round((ytdMetrics.net / ytdMetrics.totalCtc) * 100)
                        : 0
                    }
                    progressTone="success"
                  />
                  <PaydeskKpiTile
                    label="YTD Total CTC"
                    value={formatCompactCurrency(ytdMetrics.totalCtc, currency)}
                    subtitle={
                      ytdMetrics.avgPerEmployeePerMo > 0
                        ? `${formatCompactCurrency(ytdMetrics.avgPerEmployeePerMo, currency)}/emp/mo`
                        : 'Awaiting completed runs'
                    }
                    icon="chart.line.uptrend"
                    iconTone="pending"
                    progress={
                      ytdMetrics.totalCtc > 0
                        ? Math.round((ytdMetrics.gross / ytdMetrics.totalCtc) * 100)
                        : 0
                    }
                    progressTone="primary"
                  />
                </View>
              </StaggerReveal>

              {/* YTD Financial Rollup Section Card */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title={`YTD Financial Rollup · ${selectedYear}`}
                  subtitle="Consolidated gross, statutory withholdings & total employer cost"
                  iconNode={<ExcelFileIcon size={18} />}
                  statusPill={{
                    label: `${mergedRuns.length} ${mergedRuns.length === 1 ? 'RUN' : 'RUNS'}`,
                    tone: mergedRuns.length > 0 ? 'ready' : 'neutral',
                  }}
                  noPadding
                >
                  {ytdMetrics.totalCtc > 0 ? (
                    <View style={styles.rollupBarWrap}>
                      <HatchedBar
                        height={10}
                        max={ytdMetrics.totalCtc}
                        segments={[
                          { id: 'net', value: ytdMetrics.net, tone: 'success' },
                          {
                            id: 'deductions',
                            value: ytdMetrics.taxTds + ytdMetrics.employeeStatutory,
                            tone: 'amber',
                          },
                          {
                            id: 'employer',
                            value: ytdMetrics.employerStatutory,
                            tone: 'primary',
                          },
                        ]}
                        accessibilityLabel="YTD payroll composition bar"
                      />
                      <View style={styles.legendRow}>
                        <View style={styles.legendItem}>
                          <View style={[styles.legendDot, { backgroundColor: theme.success }]} />
                          <AppText variant="micro" color={theme.textSecondary}>
                            Net Pay
                          </AppText>
                        </View>
                        <View style={styles.legendItem}>
                          <View style={[styles.legendDot, { backgroundColor: theme.warning }]} />
                          <AppText variant="micro" color={theme.textSecondary}>
                            Tax & EE Stat.
                          </AppText>
                        </View>
                        <View style={styles.legendItem}>
                          <View style={[styles.legendDot, { backgroundColor: theme.accentInfo }]} />
                          <AppText variant="micro" color={theme.textSecondary}>
                            ER Statutory
                          </AppText>
                        </View>
                      </View>
                    </View>
                  ) : null}

                  <PaydeskDetailRow
                    title="Gross Pay"
                    subtitle="Base salaries, allowances, overtime & off-cycle gross"
                    icon="banknote"
                    iconTone="pending"
                    value={formatCurrency(ytdMetrics.gross, currency)}
                  />
                  <PaydeskDetailRow
                    title={`Tax / ${statutory.incomeTaxShort}`}
                    subtitle={statutory.incomeTax}
                    icon="percent"
                    iconTone="warning"
                    value={formatCurrency(ytdMetrics.taxTds, currency)}
                  />
                  <PaydeskDetailRow
                    title="Employee Statutory"
                    subtitle={`${statutory.socialSecurityShort}, ${statutory.healthInsuranceShort} & ${statutory.localTaxShort}`}
                    icon="shield.checkmark"
                    iconTone="neutral"
                    value={formatCurrency(ytdMetrics.employeeStatutory, currency)}
                  />
                  <PaydeskDetailRow
                    title="Net Pay"
                    subtitle="Take-home bank disbursement across all cycles"
                    icon="checkmark.circle"
                    iconTone="ready"
                    value={formatCurrency(ytdMetrics.net, currency)}
                    valueTone="ready"
                  />
                  <PaydeskDetailRow
                    title="Employer Statutory"
                    subtitle="Company statutory contributions & payroll taxes"
                    icon="building"
                    iconTone="pending"
                    value={formatCurrency(ytdMetrics.employerStatutory, currency)}
                  />
                  <PaydeskDetailRow
                    title="Total CTC"
                    subtitle="Gross earnings plus employer statutory obligations"
                    icon="chart.bar"
                    iconTone="pending"
                    value={formatCurrency(ytdMetrics.totalCtc, currency)}
                  />
                  <PaydeskDetailRow
                    title="Avg / Employee / Mo"
                    subtitle="Mean fully-loaded monthly cost per active employee"
                    icon="person.2"
                    iconTone="neutral"
                    value={formatCurrency(ytdMetrics.avgPerEmployeePerMo, currency)}
                    showSeparator={false}
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              <MotionPresence visible={ytdMetrics.isStatutoryEstimated}>
                <ExplainabilityNote
                  tone="info"
                  title="Statutory Split Preview"
                  message={`Tax (${statutory.incomeTaxShort}) and employee statutory shares are summarized from total run deductions; tap any monthly run to view itemized employee breakdowns.`}
                />
              </MotionPresence>

              {/* Monthly Runs (Jan–Dec) */}
              <StaggerReveal index={4}>
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="cardTitle" color={theme.textPrimary}>
                    Monthly Pay Runs (Jan–Dec)
                  </AppText>
                  <View style={styles.filterPillWrap}>
                    <MorphSegmentedControl<'all' | 'active'>
                      value={monthFilter}
                      onChange={setMonthFilter}
                      options={[
                        { value: 'all', label: 'Jan–Dec' },
                        { value: 'active', label: `Active (${regularRuns.length})` },
                      ]}
                    />
                  </View>
                </View>
              </StaggerReveal>

              <StaggerReveal index={5}>
                <PaydeskSectionCard
                  title={`${selectedYear} Regular Cycles`}
                  subtitle="Tap any processed month to inspect register, bridge & approvals"
                  icon="calendar"
                  statusPill={{
                    label: `${regularRuns.length}/12 PROCESSED`,
                    tone: regularRuns.length > 0 ? 'ready' : 'neutral',
                  }}
                  noPadding={visibleMonthlyRows.length > 0}
                >
                  {visibleMonthlyRows.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="receipts"
                      title={`No Processed Runs in ${selectedYear}`}
                      message="Run monthly payroll or switch to another fiscal year to inspect completed cycles."
                      actionLabel="Open Pay Calendar"
                      onAction={() => router.push('/hr/payroll/calendar' as Href)}
                    />
                  ) : (
                    <MotionLayoutView>
                      {visibleMonthlyRows.map((row, idx) => {
                        const momFormatted =
                          row.momPct !== null
                            ? `${row.momPct >= 0 ? '+' : ''}${row.momPct.toFixed(1)}% MoM`
                            : row.hasRun
                              ? 'Baseline'
                              : 'Not processed';

                        return (
                          <PaydeskDetailRow
                            key={`month-${selectedYear}-${row.month}`}
                            sharedTag={row.run?.id ? `payrun-${row.run.id}` : undefined}
                            title={`${row.fullLabel} ${selectedYear}`}
                            subtitle={
                              row.hasRun
                                ? `${row.headcount} employee${row.headcount === 1 ? '' : 's'} · ${momFormatted}`
                                : 'No regular cycle processed for this month'
                            }
                            leading={
                              <View
                                style={[
                                  styles.monthBadge,
                                  {
                                    backgroundColor: row.hasRun
                                      ? theme.bgInfoSoft
                                      : theme.bgSurfaceAlt,
                                  },
                                ]}
                              >
                                <AppText
                                  variant="micro"
                                  color={row.hasRun ? theme.accentInfo : theme.textMuted}
                                >
                                  {row.shortLabel.toUpperCase()}
                                </AppText>
                              </View>
                            }
                            value={row.hasRun ? formatCompactCurrency(row.net, currency) : '—'}
                            valueTone={row.hasRun ? 'ready' : 'neutral'}
                            statusPill={{ label: row.statusLabel, tone: row.statusTone }}
                            onPress={
                              row.run?.id
                                ? () => router.push(`/hr/payroll/runs/${row.run!.id}` as Href)
                                : undefined
                            }
                            showChevron={Boolean(row.run?.id)}
                            showSeparator={idx < visibleMonthlyRows.length - 1}
                          />
                        );
                      })}
                    </MotionLayoutView>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Off-Cycle Runs Section */}
              <StaggerReveal index={6}>
                <PaydeskSectionCard
                  title="Off-Cycle & Bonus Runs"
                  subtitle="Year-end bonuses, performance awards, arrears & special payouts"
                  icon="gift"
                  statusPill={{
                    label: `${offCycleRuns.length} RUN${offCycleRuns.length === 1 ? '' : 'S'}`,
                    tone: offCycleRuns.length > 0 ? 'pending' : 'neutral',
                  }}
                  actionLabel="New Run"
                  actionIcon="plus"
                  onActionPress={() => router.push('/hr/payroll/off-cycle' as Href)}
                  noPadding={offCycleRuns.length > 0}
                >
                  {offCycleRuns.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="budgets"
                      title="No Off-Cycle Runs"
                      message={`No bonus, arrears, or ad-hoc off-cycle payouts recorded in ${selectedYear}.`}
                      actionLabel="Create Off-Cycle Run"
                      onAction={() => router.push('/hr/payroll/off-cycle' as Href)}
                    />
                  ) : (
                    offCycleRuns.map((run, idx) => {
                      const tone = resolveRunStatusTone(run.status, run.approvalStatus);
                      const monthTag =
                        run.periodMonth >= 1 && run.periodMonth <= 12
                          ? `${MONTH_SHORT[run.periodMonth - 1]} ${run.periodYear}`
                          : formatShortDate(run.createdAt);
                      return (
                        <PaydeskDetailRow
                          key={run.id || `off-${idx}`}
                          sharedTag={run.id ? `payrun-${run.id}` : undefined}
                          title={run.notes || formatRunTypeLabel(run.runType)}
                          subtitle={`${formatRunTypeLabel(run.runType)} · ${monthTag} · ${run.employeeCount} recipient${run.employeeCount === 1 ? '' : 's'}`}
                          icon="gift"
                          iconTone="warning"
                          value={formatCompactCurrency(run.totalNet, currency)}
                          valueTone="ready"
                          statusPill={{
                            label: formatRunStatusLabel(run.status, run.approvalStatus),
                            tone,
                          }}
                          onPress={
                            run.id
                              ? () => router.push(`/hr/payroll/runs/${run.id}` as Href)
                              : undefined
                          }
                          showSeparator={idx < offCycleRuns.length - 1}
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
  safe: {
    flex: 1,
  },
  contentStack: {
    gap: Spacing.md,
  },
  scroll: {
    padding: Spacing.lg,
    paddingBottom: 40,
    gap: Spacing.md,
  },
  yearBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  yearArrowBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearPillsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  yearChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  ctaFlex: {
    flex: 1,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rollupBarWrap: {
    paddingHorizontal: Spacing.lg,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 8,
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
  sectionHeaderRow: {
    gap: 8,
    marginTop: 4,
  },
  filterPillWrap: {
    width: '100%',
  },
  monthBadge: {
    width: 40,
    height: 32,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
