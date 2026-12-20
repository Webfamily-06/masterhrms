import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Href, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  getStatutoryLabels,
  HatchedBar,
  OvertimeHeatmapGrid,
  type OvertimeHeatmapCell,
  type OvertimeHeatmapRow,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
  type PaydeskStatusTone,
  PayRunStagePillBar,
  type PayRunStageKey,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ExcelFileIcon, PdfFileIcon } from '@/components/ui/file-type-icon';
import {
  MotionPresence,
  RollingNumber,
  SharedElementSource,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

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

export interface PayrollHomeHubProps {
  onSelectPayrollTab?: (tab: 'home' | 'runs' | 'claims' | 'loans' | 'ewa') => void;
}

interface StatutoryDueItem {
  code: string;
  label: string;
  amount: number;
  dueDate: string;
  status: string;
}

interface DepartmentBudgetRow {
  departmentId: string;
  departmentName: string;
  allocated: number;
  utilized: number;
  utilizationPct: number;
}

interface QuickModuleItem {
  key: string;
  title: string;
  subtitle: string;
  icon: AppSymbolName;
  iconNode?: React.ReactNode;
  iconTone: PaydeskStatusTone;
  route: string;
  statusPill?: { label: string; tone?: PaydeskStatusTone };
}

function mapRunStatusTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s.includes('paid') || s.includes('publish') || s.includes('approv') || s.includes('ready')) {
    return 'ready';
  }
  if (s.includes('reject') || s.includes('block') || s.includes('fail')) {
    return 'blocked';
  }
  if (s.includes('review') || s.includes('pend') || s.includes('warn')) {
    return 'warning';
  }
  return 'pending';
}

function formatRunPeriod(month: number, year: number): string {
  const safeMonth = month >= 1 && month <= 12 ? month : new Date().getMonth() + 1;
  const safeYear = year > 2000 ? year : new Date().getFullYear();
  return `${MONTH_NAMES[safeMonth - 1]} ${safeYear}`;
}

export function PayrollHomeHub({ onSelectPayrollTab }: PayrollHomeHubProps) {
  const theme = useAppTheme();
  const router = useRouter();

  const homeQuery = useQuery({
    queryKey: ['paydesk-payroll-home'],
    queryFn: () => paydeskApi.getPayrollHome(),
    staleTime: 30_000,
  });

  const data = (homeQuery.data || {}) as Record<string, unknown>;
  const period = (data.period as Record<string, unknown> | undefined) || {};
  const activeRun = (data.activeRun as Record<string, unknown> | undefined) || null;
  const kpis = (data.kpis as Record<string, unknown> | undefined) || {};
  const readiness = (data.readiness as Record<string, unknown> | undefined) || {};
  const statutoryDue = (data.statutoryDue as Record<string, unknown> | undefined) || {};
  const pendingChanges = (data.pendingPayChanges as Record<string, unknown> | undefined) || {};
  const autopilot = (data.autopilot as Record<string, unknown> | undefined) || {};
  const treasury = (data.treasury as Record<string, unknown> | undefined) || {};

  const currency = asStr(data.currency, 'INR');
  const countryCode = asStr(data.countryCode, 'IN');
  const statutoryLabels = useMemo(() => getStatutoryLabels(countryCode), [countryCode]);

  const now = new Date();
  const periodMonth = asNum(activeRun?.periodMonth ?? period.month ?? data.month, now.getMonth() + 1);
  const periodYear = asNum(activeRun?.periodYear ?? period.year ?? data.year, now.getFullYear());
  const payDay = asNum(period.payDay, 28);
  const cutoffDay = asNum(period.cutoffDay, 22);
  const daysUntilPayday = asNum(period.daysUntilPayday, 0);
  const payDateLabel = formatShortDate(period.payDate ?? data.nextPayDate, `${formatRunPeriod(periodMonth, periodYear)}`);

  const runId = asStr(activeRun?.id);
  const runType = asStr(activeRun?.runType, 'regular');
  const runTitle =
    asStr(activeRun?.title) ||
    `${formatRunPeriod(periodMonth, periodYear)} ${runType === 'regular' ? 'Payroll' : 'Off-Cycle Run'}`;
  const runStatusRaw = asStr(activeRun?.approvalStatus ?? activeRun?.status, activeRun ? 'DRAFT' : 'PREPARE');
  const runStatusLabel = runStatusRaw.replace(/_/g, ' ').toUpperCase();
  const checkedEmployeeCount = asNum(activeRun?.employeeCount ?? kpis.employeeCount, 0);

  const totalNet = asNum(activeRun?.totalNet ?? kpis.totalNet ?? treasury.estimatedMonthlyPayroll, 0);
  const totalGross = asNum(activeRun?.totalGross ?? activeRun?.totalAmount ?? kpis.totalGross, 0);
  const totalDeductions = asNum(activeRun?.totalDeductions ?? kpis.totalDeductions, 0);
  const statutoryTotalDue = asNum(statutoryDue.totalDue ?? kpis.statutoryLiability, 0);

  const bonusesAndVariables = asNum(pendingChanges.bonusesAndVariables, 0);
  const bonusesTotalAmount = asNum(pendingChanges.bonusesTotalAmount, 0);
  const salaryRevisions = asNum(pendingChanges.salaryRevisions, 0);
  const expenseClaimsCount = asNum(pendingChanges.expenseClaims, 0);
  const expenseClaimsAmount = asNum(pendingChanges.expenseClaimsAmount, 0);
  const newJoinersCount = asNum(pendingChanges.newJoiners, 0);
  const pendingChangesTotal =
    asNum(kpis.pendingChanges, 0) ||
    bonusesAndVariables + salaryRevisions + expenseClaimsCount + newJoinersCount;

  const readinessScore = asNum(readiness.score, activeRun ? 85 : 75);
  const bankMissingCount = asNum(readiness.bankMissingCount, 0);
  const flaggedVariablesCount = asNum(readiness.flaggedVariablesCount, 0);
  const readinessChecks = Array.isArray(readiness.checks)
    ? (readiness.checks as Array<Record<string, unknown>>)
    : [];

  const autopilotEnabled = Boolean(autopilot.enabled ?? data.autopilotEnabled);
  const connectedAccounts = asNum(treasury.connectedAccounts, 0);
  const totalTreasuryBalance = asNum(treasury.totalBalance, 0);

  const overtimeWeekly = useMemo(() => {
    const raw = Array.isArray(data.overtimeHeatmap)
      ? (data.overtimeHeatmap as Array<Record<string, unknown>>)
      : [];
    const fallbackDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const source =
      raw.length > 0
        ? raw
        : fallbackDays.map((day) => ({ day, hours: 0, requests: 0 }));

    let approvedHours = 0;
    let totalRequests = 0;
    let overLimitDays = 0;

    const cells: OvertimeHeatmapCell[] = source.map((entry, idx) => {
      const dayLabel = asStr(entry.day, fallbackDays[idx] || `D${idx + 1}`);
      const hours = asNum(entry.hours, 0);
      const reqs = asNum(entry.requests, 0);
      approvedHours += hours;
      totalRequests += reqs;
      const isExcess = hours >= 8;
      if (isExcess) overLimitDays += 1;
      return {
        key: `${dayLabel}-${idx}`,
        label: dayLabel,
        hours,
        status: isExcess ? 'excess' : hours > 0 ? 'overtime' : 'normal',
      };
    });

    const rows: OvertimeHeatmapRow[] = [
      {
        id: 'team-weekly-ot',
        employeeName: 'All Teams',
        department: `${formatRunPeriod(periodMonth, periodYear)} weekly OT`,
        totalHours: approvedHours,
        cells,
      },
    ];

    const pendingOtCount = Math.max(0, totalRequests - Math.floor(approvedHours / 2));

    return {
      rows,
      columns: cells.map((c) => c.label),
      approvedHours,
      pendingCount: pendingOtCount,
      overLimitDays,
      totalRequests,
    };
  }, [data.overtimeHeatmap, periodMonth, periodYear]);

  const statutoryItems = useMemo<StatutoryDueItem[]>(() => {
    const rawItems = Array.isArray(statutoryDue.items)
      ? (statutoryDue.items as Array<Record<string, unknown>>)
      : [];
    const desiredCodes = new Set(['TDS', 'EPF', 'ESI', 'ESIC', 'PT']);
    const mapped = rawItems
      .map((item) => ({
        code: asStr(item.code, 'TAX').toUpperCase(),
        label: asStr(item.label, 'Statutory Filing'),
        amount: asNum(item.amount, 0),
        dueDate: formatShortDate(item.dueDate, 'Upcoming'),
        status: asStr(item.status, 'upcoming'),
      }))
      .filter((item) => desiredCodes.has(item.code) || rawItems.length <= 4);

    if (mapped.length > 0) return mapped.slice(0, 4);

    return [
      { code: statutoryLabels.incomeTaxShort, label: statutoryLabels.incomeTax, amount: 0, dueDate: '7th next mo', status: 'clear' },
      { code: statutoryLabels.socialSecurityShort, label: statutoryLabels.socialSecurity, amount: 0, dueDate: '15th next mo', status: 'clear' },
      { code: statutoryLabels.healthInsuranceShort, label: statutoryLabels.healthInsurance, amount: 0, dueDate: '15th next mo', status: 'clear' },
      { code: statutoryLabels.localTaxShort, label: statutoryLabels.localTax, amount: 0, dueDate: '20th next mo', status: 'clear' },
    ];
  }, [statutoryDue.items, statutoryLabels]);

  const budgetSummary = useMemo(() => {
    const raw = Array.isArray(data.departmentBudgetUtilization)
      ? (data.departmentBudgetUtilization as Array<Record<string, unknown>>)
      : [];
    const rows: DepartmentBudgetRow[] = raw.map((row, idx) => ({
      departmentId: asStr(row.departmentId, `dept-${idx}`),
      departmentName: asStr(row.departmentName, 'General'),
      allocated: asNum(row.allocated, 0),
      utilized: asNum(row.utilized, 0),
      utilizationPct: asNum(row.utilizationPct, 0),
    }));
    const totalAllocated = rows.reduce((sum, r) => sum + r.allocated, 0);
    const totalUtilized = rows.reduce((sum, r) => sum + r.utilized, 0);
    const pct = totalAllocated > 0 ? Math.round((totalUtilized / totalAllocated) * 100) : 0;
    return {
      rows: rows.slice(0, 4),
      totalAllocated,
      totalUtilized,
      pct: Math.min(100, Math.max(0, pct)),
    };
  }, [data.departmentBudgetUtilization]);

  const quickModules = useMemo<QuickModuleItem[]>(
    () => [
      {
        key: 'calendar',
        title: 'Pay Calendar',
        subtitle: `Cut-off ${cutoffDay}th · Pay Day ${payDay}th`,
        icon: 'calendar',
        iconTone: 'pending',
        route: '/hr/payroll/calendar',
      },
      {
        key: 'autopilot',
        title: 'Autopilot',
        subtitle: autopilotEnabled ? 'Daily automated readiness checks active' : 'Configure pre-run checks & guardrails',
        icon: 'bolt',
        iconTone: autopilotEnabled ? 'ready' : 'neutral',
        route: '/hr/payroll/autopilot',
        statusPill: { label: autopilotEnabled ? 'ON' : 'OFF', tone: autopilotEnabled ? 'ready' : 'neutral' },
      },
      {
        key: 'variable-inputs',
        title: 'Variable Inputs',
        subtitle: `${bonusesAndVariables} entries · Bonuses, commissions & deductions`,
        icon: 'slider.horizontal.3',
        iconTone: flaggedVariablesCount > 0 ? 'warning' : 'pending',
        route: '/hr/payroll/variable-inputs',
        statusPill:
          flaggedVariablesCount > 0
            ? { label: `${flaggedVariablesCount} flagged`, tone: 'warning' }
            : undefined,
      },
      {
        key: 'simulator',
        title: 'What-If Simulator',
        subtitle: 'Model merit raises, hires & overtime caps',
        icon: 'chart.line.uptrend',
        iconTone: 'pending',
        route: '/hr/payroll/simulator',
      },
      {
        key: 'disbursements',
        title: 'Bulk Payments & Smart Routing',
        subtitle: 'IMPS / NEFT rails, cut-off clock & live UTR tracking',
        icon: 'paperplane',
        iconTone: 'ready',
        route: '/hr/payroll/disbursements',
      },
      {
        key: 'contractors',
        title: 'Contractors',
        subtitle: 'Vendor withholding & contractor payout batches',
        icon: 'briefcase',
        iconTone: 'neutral',
        route: '/hr/payroll/contractors',
      },
      {
        key: 'payslips',
        title: 'Payslips & Insights',
        subtitle: 'Dispatch channels, open-rate tracking & reminders',
        icon: 'doc',
        iconNode: <PdfFileIcon size={20} />,
        iconTone: 'pending',
        route: '/hr/payroll/payslips',
      },
      {
        key: 'final-pay',
        title: 'Final Pay',
        subtitle: 'Exit F&F proration, gratuity & leave encashment',
        icon: 'doc.badge.ellipsis',
        iconTone: 'warning',
        route: '/hr/payroll/final-pay',
      },
      {
        key: 'bank-accounts',
        title: 'Bank Accounts',
        subtitle:
          connectedAccounts > 0
            ? `${connectedAccounts} connected · ${formatCompactCurrency(totalTreasuryBalance, currency)}`
            : 'Connect corporate funding accounts & liquidity',
        icon: 'building',
        iconTone: connectedAccounts > 0 ? 'ready' : 'warning',
        route: '/hr/payroll/treasury',
      },
      {
        key: 'reports',
        title: 'Reports & Cost Allocation',
        subtitle: 'Labor cost trends & department cost centers',
        icon: 'chart.bar',
        iconTone: 'pending',
        route: '/hr/payroll/cost-allocation',
      },
      {
        key: 'accounting',
        title: 'Accounting Sync',
        subtitle: 'GL account mapping & double-entry journal posting',
        icon: 'tablecells',
        iconNode: <ExcelFileIcon size={20} />,
        iconTone: 'neutral',
        route: '/hr/payroll/accounting',
      },
    ],
    [
      autopilotEnabled,
      bonusesAndVariables,
      connectedAccounts,
      currency,
      cutoffDay,
      flaggedVariablesCount,
      payDay,
      totalTreasuryBalance,
    ]
  );

  const navigateRoute = (path: string) => {
    impactLight();
    router.push(path as Href);
  };

  const handleSelectStage = (stage: PayRunStageKey) => {
    const stageRoutes: Record<PayRunStageKey, string> = {
      prepare: '/hr/payroll',
      inputs: '/hr/payroll/variable-inputs',
      review: '/hr/payroll/runs',
      pay: '/hr/payroll/disbursements',
      payslips: '/hr/payroll/payslips',
    };
    if (stage === 'prepare') {
      onSelectPayrollTab?.('home');
      return;
    }
    router.push(stageRoutes[stage] as Href);
  };

  const fundingPillLabel =
    connectedAccounts > 0
      ? `${connectedAccounts} Bank${connectedAccounts === 1 ? '' : 's'} · ${formatCompactCurrency(totalTreasuryBalance, currency)}`
      : 'Link Funding Bank';

  const reviewTargetRoute = runId ? `/hr/payroll/runs/${runId}` : '/hr/payroll/runs';

  return (
    <SkeletonCrossfade isLoading={homeQuery.isLoading} skeleton={<PayrollSkeleton />}>
      {homeQuery.isError ? (
        <ErrorState
          message="Unable to load Payroll Command Hub. Check connectivity and try again."
          onRetry={() => void homeQuery.refetch()}
        />
      ) : (
        <View style={styles.stack}>
          {/* Pay Run Stage Pipeline */}
          <StaggerReveal index={0}>
            <PayRunStagePillBar
              activeStage="prepare"
              stages={[
                { key: 'prepare', label: 'Prepare' },
                {
                  key: 'inputs',
                  label: 'Inputs',
                  countBadge: bonusesAndVariables > 0 ? bonusesAndVariables : undefined,
                },
                { key: 'review', label: 'Review' },
                { key: 'pay', label: 'Pay' },
                { key: 'payslips', label: 'Payslips' },
              ]}
              onSelectStage={handleSelectStage}
            />
          </StaggerReveal>

          {/* Active Run Readiness Card */}
          <StaggerReveal index={1}>
            <PaydeskSectionCard
              title={runTitle}
              subtitle={`Pay Day ${payDateLabel} · Cut-off Day ${cutoffDay}`}
              icon="banknote"
              statusPill={{
                label: runStatusLabel,
                tone: mapRunStatusTone(runStatusRaw),
                pulse:
                  runStatusRaw.toLowerCase() === 'draft' ||
                  runStatusRaw.toLowerCase().includes('review'),
              }}
            >
              <View style={styles.readinessTopRow}>
                <View style={styles.readinessMetricCol}>
                  <AppText variant="micro" color={theme.textMuted}>
                    CHECKED EMPLOYEES
                  </AppText>
                  <View style={styles.readinessCountLine}>
                    <RollingNumber
                      value={checkedEmployeeCount}
                      variant="h2"
                      color={theme.textPrimary}
                    />
                    <AppText variant="caption" color={theme.textSecondary}>
                      staff ready ({readinessScore}%)
                    </AppText>
                  </View>
                </View>

                <PaydeskStatusPill
                  icon="clock"
                  size="md"
                  tone={daysUntilPayday <= 3 ? 'warning' : 'pending'}
                  label={daysUntilPayday === 0 ? 'Pay Day Today' : `${daysUntilPayday}d to Pay Day`}
                />
              </View>

              <HatchedBar
                value={readinessScore}
                max={100}
                tone={readinessScore >= 90 ? 'success' : readinessScore >= 60 ? 'primary' : 'amber'}
                height={9}
                accessibilityLabel={`Payroll readiness ${readinessScore} percent`}
              />

              {readinessChecks.length > 0 ? (
                <View style={styles.checksWrap}>
                  {readinessChecks.map((chk, idx) => {
                    const ok = Boolean(chk.ok);
                    return (
                      <View
                        key={asStr(chk.key, String(idx))}
                        style={[
                          styles.checkChip,
                          {
                            backgroundColor: ok ? theme.bgSuccessSoft : theme.bgWarningSoft,
                            borderColor: theme.borderSubtle,
                          },
                        ]}
                      >
                        <AppSymbol
                          name={ok ? 'checkmark.circle' : 'exclamationmark.triangle'}
                          size={12}
                          color={ok ? theme.success : theme.warning}
                          filled
                        />
                        <AppText
                          variant="micro"
                          color={ok ? theme.success : theme.warning}
                          numberOfLines={1}
                        >
                          {asStr(chk.detail, asStr(chk.label, 'Check'))}
                        </AppText>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              <MotionPresence visible={bankMissingCount > 0 || flaggedVariablesCount > 0}>
                <ExplainabilityNote
                  tone="warning"
                  title="Pre-run attention needed"
                  message={[
                    bankMissingCount > 0
                      ? `${bankMissingCount} employee${bankMissingCount === 1 ? '' : 's'} missing bank/IFSC details`
                      : null,
                    flaggedVariablesCount > 0
                      ? `${flaggedVariablesCount} variable pay item${flaggedVariablesCount === 1 ? '' : 's'} flagged for review`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  actionLabel="Review Inputs"
                  onActionPress={() => navigateRoute('/hr/payroll/variable-inputs')}
                />
              </MotionPresence>

              <View style={styles.primaryActionCol}>
                {runId ? (
                  <SharedElementSource
                    tag={`payrun-${runId}`}
                    borderRadius={Radius.md}
                    onPress={() => router.push(reviewTargetRoute as Href)}
                    style={[styles.sharedPrimaryBtn, { backgroundColor: theme.brandPrimary }]}
                  >
                    <AppSymbol
                      name="checkmark.circle"
                      size={16}
                      color={theme.textOnBrand}
                      weight="semibold"
                    />
                    <AppText variant="bodySemiBold" color={theme.textOnBrand}>
                      Review Payroll
                    </AppText>
                  </SharedElementSource>
                ) : (
                  <AppButton
                    label="Review Payroll"
                    variant="primary"
                    icon={
                      <AppSymbol
                        name="checkmark.circle"
                        size={16}
                        color={theme.textOnBrand}
                        weight="semibold"
                      />
                    }
                    onPress={() => navigateRoute(reviewTargetRoute)}
                  />
                )}
                <View style={styles.secondaryActionRow}>
                  <AppButton
                    label="Autopilot"
                    variant="outline"
                    icon={
                      <AppSymbol
                        name="bolt"
                        size={15}
                        color={theme.textPrimary}
                        weight="semibold"
                      />
                    }
                    onPress={() => navigateRoute('/hr/payroll/autopilot')}
                    style={styles.flexBtn}
                  />
                  <AppButton
                    label="Pay Calendar"
                    variant="outline"
                    icon={
                      <AppSymbol
                        name="calendar"
                        size={15}
                        color={theme.textPrimary}
                        weight="semibold"
                      />
                    }
                    onPress={() => navigateRoute('/hr/payroll/calendar')}
                    style={styles.flexBtn}
                  />
                </View>
              </View>
            </PaydeskSectionCard>
          </StaggerReveal>

          {/* 2x2 KPI Grid */}
          <StaggerReveal index={2}>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiRow}>
                <PaydeskKpiTile
                  label="Net Pay"
                  value={formatCompactCurrency(totalNet, currency)}
                  subtitle={`${checkedEmployeeCount} employees`}
                  icon="banknote"
                  iconTone="ready"
                  onPress={() => navigateRoute(reviewTargetRoute)}
                />
                <PaydeskKpiTile
                  label="Gross Pay"
                  value={formatCompactCurrency(totalGross, currency)}
                  subtitle={`Ded. ${formatCompactCurrency(totalDeductions, currency)}`}
                  icon="creditcard"
                  iconTone="pending"
                  onPress={() => navigateRoute('/hr/payroll/cost-allocation')}
                />
              </View>
              <View style={styles.kpiRow}>
                <PaydeskKpiTile
                  label="Statutory Liability"
                  value={formatCompactCurrency(statutoryTotalDue, currency)}
                  subtitle={`${statutoryItems.length} filings scheduled`}
                  icon="shield.checkmark"
                  iconTone={statutoryTotalDue > 0 ? 'warning' : 'ready'}
                  onPress={() => navigateRoute('/hr/payroll/statutory')}
                />
                <PaydeskKpiTile
                  label="Pending Changes"
                  value={String(pendingChangesTotal)}
                  subtitle={`${bonusesAndVariables} vars · ${expenseClaimsCount} claims`}
                  icon="slider.horizontal.3"
                  iconTone={pendingChangesTotal > 0 ? 'warning' : 'neutral'}
                  onPress={() => navigateRoute('/hr/payroll/variable-inputs')}
                />
              </View>
            </View>
          </StaggerReveal>

          {/* Overtime Weekly Heatmap Card */}
          <StaggerReveal index={3}>
            <PaydeskSectionCard
              title="Overtime Weekly Heatmap"
              subtitle={`${formatRunPeriod(periodMonth, periodYear)} shift & OT intensity`}
              icon="flame"
              actionLabel="Inputs"
              onActionPress={() => navigateRoute('/hr/payroll/variable-inputs')}
            >
              <View style={styles.otStatsRow}>
                <View style={[styles.otStatChip, { backgroundColor: theme.bgSuccessSoft }]}>
                  <AppText variant="micro" color={theme.success}>
                    APPROVED
                  </AppText>
                  <RollingNumber
                    formatted={`${overtimeWeekly.approvedHours.toFixed(1)}h`}
                    variant="bodySemiBold"
                    color={theme.success}
                  />
                </View>
                <View style={[styles.otStatChip, { backgroundColor: theme.bgWarningSoft }]}>
                  <AppText variant="micro" color={theme.warning}>
                    PENDING
                  </AppText>
                  <RollingNumber
                    value={overtimeWeekly.pendingCount}
                    variant="bodySemiBold"
                    color={theme.warning}
                  />
                </View>
                <View style={[styles.otStatChip, { backgroundColor: theme.bgDangerSoft }]}>
                  <AppText variant="micro" color={theme.danger}>
                    OVER-LIMIT
                  </AppText>
                  <RollingNumber
                    formatted={`${overtimeWeekly.overLimitDays}d`}
                    variant="bodySemiBold"
                    color={theme.danger}
                  />
                </View>
              </View>

              <OvertimeHeatmapGrid
                rows={overtimeWeekly.rows}
                columns={overtimeWeekly.columns}
                maxHours={8}
              />
            </PaydeskSectionCard>
          </StaggerReveal>

          {/* Statutory Auto-Pay Card */}
          <StaggerReveal index={4}>
            <PaydeskSectionCard
              title="Statutory Auto-Pay"
              subtitle={`Total due ${formatCurrency(statutoryTotalDue, currency)}`}
              icon="shield.checkmark"
              headerRight={
                <SpringPressable
                  accessibilityRole="button"
                  accessibilityLabel="Manage funding bank"
                  onPress={() => router.push('/hr/payroll/treasury' as Href)}
                  style={styles.fundingPillBtn}
                >
                  <PaydeskStatusPill
                    icon="building"
                    label={fundingPillLabel}
                    tone={connectedAccounts > 0 ? 'ready' : 'warning'}
                  />
                </SpringPressable>
              }
              noPadding
            >
              {statutoryItems.map((item, idx) => (
                <PaydeskDetailRow
                  key={item.code}
                  title={`${item.code} · ${item.label}`}
                  subtitle={`Due ${item.dueDate}`}
                  value={formatCompactCurrency(item.amount, currency)}
                  valueTone={item.amount > 0 ? 'warning' : 'neutral'}
                  statusPill={{
                    label: item.status === 'clear' ? 'Clear' : 'Due',
                    tone: item.status === 'clear' ? 'ready' : 'warning',
                  }}
                  showSeparator={idx < statutoryItems.length - 1}
                  onPress={() => navigateRoute('/hr/payroll/statutory')}
                />
              ))}
            </PaydeskSectionCard>
          </StaggerReveal>

          {/* Pay Changes Awaiting Approval + Bonus Budget Card */}
          <StaggerReveal index={5}>
            <PaydeskSectionCard
              title="Pay Changes & Bonus Budget"
              subtitle="Awaiting approval before run lock"
              icon="gift"
              actionLabel="Manage"
              onActionPress={() => navigateRoute('/hr/payroll/variable-inputs')}
            >
              <View style={[styles.embeddedList, { borderColor: theme.borderSubtle }]}>
                <PaydeskDetailRow
                  title="Bonuses & Variable Pay"
                  subtitle={`${bonusesAndVariables} input${bonusesAndVariables === 1 ? '' : 's'} queued this period`}
                  icon="slider.horizontal.3"
                  iconTone={flaggedVariablesCount > 0 ? 'warning' : 'pending'}
                  value={formatCompactCurrency(bonusesTotalAmount, currency)}
                  onPress={() => navigateRoute('/hr/payroll/variable-inputs')}
                />
                <PaydeskDetailRow
                  title="Salary Revisions"
                  subtitle="Compensation proposals awaiting sign-off"
                  icon="chart.line.uptrend"
                  iconTone="pending"
                  value={String(salaryRevisions)}
                  onPress={() => navigateRoute('/hr/payroll/runs')}
                />
                <PaydeskDetailRow
                  title="Expense Reimbursements"
                  subtitle={`${expenseClaimsCount} claim${expenseClaimsCount === 1 ? '' : 's'} ready for payroll`}
                  icon="receipt"
                  iconTone={expenseClaimsCount > 0 ? 'warning' : 'ready'}
                  value={formatCompactCurrency(expenseClaimsAmount, currency)}
                  onPress={() => {
                    if (onSelectPayrollTab) {
                      impactLight();
                      onSelectPayrollTab('claims');
                    } else {
                      navigateRoute('/hr/payroll/variable-inputs');
                    }
                  }}
                />
                <PaydeskDetailRow
                  title="Recent Joiners (30d)"
                  subtitle="Auto-prorated into active cycle"
                  icon="person.badge.plus"
                  iconTone="ready"
                  value={String(newJoinersCount)}
                  showSeparator={false}
                />
              </View>

              <View style={styles.budgetSection}>
                <View style={styles.budgetHeader}>
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Bonus Budget Utilization
                  </AppText>
                  <AppText variant="captionSemiBold" color={theme.accentInfo} tabular>
                    {budgetSummary.pct}% ·{' '}
                    {formatCompactCurrency(budgetSummary.totalUtilized, currency)} /{' '}
                    {formatCompactCurrency(budgetSummary.totalAllocated, currency)}
                  </AppText>
                </View>
                <HatchedBar
                  value={budgetSummary.pct}
                  max={100}
                  tone={
                    budgetSummary.pct > 95
                      ? 'danger'
                      : budgetSummary.pct > 75
                        ? 'amber'
                        : 'primary'
                  }
                  height={10}
                  accessibilityLabel={`Bonus budget utilization ${budgetSummary.pct} percent`}
                />

                {budgetSummary.rows.length > 0 ? (
                  <View style={styles.deptBudgetList}>
                    {budgetSummary.rows.map((dept) => {
                      const clampedPct = Math.min(100, Math.max(0, Math.round(dept.utilizationPct)));
                      return (
                        <View key={dept.departmentId} style={styles.deptBudgetRow}>
                          <View style={styles.deptBudgetHeader}>
                            <AppText
                              variant="caption"
                              color={theme.textSecondary}
                              numberOfLines={1}
                              style={styles.flexShrink}
                            >
                              {dept.departmentName}
                            </AppText>
                            <AppText variant="micro" color={theme.textMuted} tabular>
                              {formatCompactCurrency(dept.utilized, currency)} /{' '}
                              {formatCompactCurrency(dept.allocated, currency)} ({clampedPct}%)
                            </AppText>
                          </View>
                          <HatchedBar
                            value={clampedPct}
                            max={100}
                            tone={clampedPct > 90 ? 'danger' : clampedPct > 70 ? 'amber' : 'success'}
                            height={6}
                          />
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <EmptyState
                    compact
                    appearance="filled"
                    accent="primary"
                    backdrop="floor"
                    illustration="budgets"
                    title="No Department Budgets Yet"
                    message="Department bonus allocations will appear once configured."
                  />
                )}
              </View>
            </PaydeskSectionCard>
          </StaggerReveal>

          {/* Payroll Modules Quick Launcher */}
          <StaggerReveal index={6}>
            <PaydeskSectionCard
              title="Payroll Modules"
              subtitle="Full Paydesk suite & compliance controls"
              icon="square.grid.2x2"
              noPadding
            >
              {quickModules.map((mod, idx) => (
                <PaydeskDetailRow
                  key={mod.key}
                  title={mod.title}
                  subtitle={mod.subtitle}
                  icon={mod.iconNode ? undefined : mod.icon}
                  iconNode={mod.iconNode}
                  iconTone={mod.iconTone}
                  statusPill={mod.statusPill}
                  showChevron
                  showSeparator={idx < quickModules.length - 1}
                  onPress={() => navigateRoute(mod.route)}
                />
              ))}
            </PaydeskSectionCard>
          </StaggerReveal>
        </View>
      )}
    </SkeletonCrossfade>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.md,
  },
  flexShrink: {
    flexShrink: 1,
  },
  flexBtn: {
    flex: 1,
  },
  readinessTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  readinessMetricCol: {
    gap: 2,
    flexShrink: 1,
  },
  readinessCountLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  checksWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  checkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  primaryActionCol: {
    gap: 8,
    marginTop: 2,
  },
  sharedPrimaryBtn: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  secondaryActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiGrid: {
    gap: 10,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  otStatsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  otStatChip: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    gap: 2,
  },
  fundingPillBtn: {
    borderRadius: Radius.full,
  },
  embeddedList: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  budgetSection: {
    gap: 8,
    paddingTop: 2,
  },
  budgetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  deptBudgetList: {
    gap: 8,
    marginTop: 2,
  },
  deptBudgetRow: {
    gap: 4,
  },
  deptBudgetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
