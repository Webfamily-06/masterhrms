import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  getStatutoryLabels,
  HatchedBar,
  type HatchedBarSegment,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusDot,
  PaydeskStatusPill,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import type { AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ExcelFileIcon, PdfFileIcon } from '@/components/ui/file-type-icon';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  MotionPresence,
  RollingNumber,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

type StatutoryTab = 'filing' | 'trueup' | 'programs';

const FY_MONTHS = [
  { month: 4, label: 'Apr' },
  { month: 5, label: 'May' },
  { month: 6, label: 'Jun' },
  { month: 7, label: 'Jul' },
  { month: 8, label: 'Aug' },
  { month: 9, label: 'Sep' },
  { month: 10, label: 'Oct' },
  { month: 11, label: 'Nov' },
  { month: 12, label: 'Dec' },
  { month: 1, label: 'Jan' },
  { month: 2, label: 'Feb' },
  { month: 3, label: 'Mar' },
] as const;

const BILLING_CODES: Record<string, string> = {
  TDS: 'ITNS-281 · Form 24Q',
  EPF: 'EPFO ECR · TRRN',
  ESI: 'ESIC MC-Challan',
  PT: 'State PT Return',
  LWF: 'LWF Form-A',
  GRATUITY: 'Act 1972 Reserve',
};

const PROGRAM_SPLIT_META: Record<
  string,
  { companyPct: number; employeePct: number; splitLabel: string; icon: AppSymbolName }
> = {
  EPF: {
    companyPct: 52,
    employeePct: 48,
    splitLabel: 'Co 12% + EDLI / Emp 12%',
    icon: 'shield.checkmark',
  },
  ESI: {
    companyPct: 81,
    employeePct: 19,
    splitLabel: 'Co 3.25% / Emp 0.75%',
    icon: 'heart',
  },
  TDS: {
    companyPct: 0,
    employeePct: 100,
    splitLabel: '100% Employee Withheld',
    icon: 'doc.badge.ellipsis',
  },
  PT: {
    companyPct: 0,
    employeePct: 100,
    splitLabel: 'State Slab · Employee',
    icon: 'building',
  },
  LWF: {
    companyPct: 67,
    employeePct: 33,
    splitLabel: 'Co 2x / Emp 1x Share',
    icon: 'person.2',
  },
  GRATUITY: {
    companyPct: 100,
    employeePct: 0,
    splitLabel: '100% Employer Funded',
    icon: 'award',
  },
};

function filingStatusTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'filed' || s === 'paid' || s === 'acknowledged' || s === 'verified') return 'ready';
  if (s === 'generated' || s === 'submitted' || s === 'processing') return 'pending';
  if (s === 'overdue' || s === 'rejected' || s === 'failed') return 'blocked';
  return 'warning';
}

function trueUpTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'balanced') return 'ready';
  if (s === 'excess_refund') return 'pending';
  if (s === 'shortfall') return 'warning';
  return 'neutral';
}

export default function StatutoryHubScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const currency = 'INR';
  const statutory = useMemo(() => getStatutoryLabels('IN'), []);
  const currentMonth = new Date().getMonth() + 1;

  const [activeTab, setActiveTab] = useState<StatutoryTab>('filing');
  const [selectedFyMonth, setSelectedFyMonth] = useState<number>(currentMonth);
  const [selectedTrueUpEmpId, setSelectedTrueUpEmpId] = useState<string>('');
  const [notice, setNotice] = useState<{
    tone: 'success' | 'warning' | 'danger';
    message: string;
  } | null>(null);
  const lastNoticeRef = useRef(notice);
  if (notice) lastNoticeRef.current = notice;

  const [applyBtnState, setApplyBtnState] = useState<MorphButtonState>('idle');
  const trueUpAllRef = useRef(false);
  const applyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (applyTimerRef.current) clearTimeout(applyTimerRef.current);
    },
    []
  );

  const programsQuery = useQuery({
    queryKey: ['paydesk-statutory-programs'],
    queryFn: () => paydeskApi.getStatutoryProgramsSummary(),
    staleTime: 20_000,
  });

  const trueUpQuery = useQuery({
    queryKey: ['paydesk-year-end-true-up'],
    queryFn: () => paydeskApi.getYearEndTaxTrueUp(),
    staleTime: 20_000,
  });

  const applyTrueUpMutation = useMutation({
    mutationFn: (opts: { financialYear: string; employeeIds?: string[] }) =>
      paydeskApi.applyYearEndTaxTrueUp({
        financialYear: opts.financialYear,
        employeeIds: opts.employeeIds,
      }),
    onSuccess: async (res) => {
      if (trueUpAllRef.current) {
        trueUpAllRef.current = false;
        setApplyBtnState('success');
        if (applyTimerRef.current) clearTimeout(applyTimerRef.current);
        applyTimerRef.current = setTimeout(() => setApplyBtnState('idle'), 2200);
      } else {
        void notifySuccess();
      }
      const count = asNum(res.appliedCount, 0);
      setNotice({
        tone: 'success',
        message:
          count > 0
            ? `Queued ${count} tax true-up adjustment${count === 1 ? '' : 's'} into variable payroll inputs for FY ${asStr(res.financialYear)}.`
            : 'All employees are already balanced — no adjustments required.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['paydesk-year-end-true-up'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-variable-inputs'] }),
      ]);
    },
    onError: (err: unknown) => {
      if (trueUpAllRef.current) {
        trueUpAllRef.current = false;
        setApplyBtnState('error');
        if (applyTimerRef.current) clearTimeout(applyTimerRef.current);
        applyTimerRef.current = setTimeout(() => setApplyBtnState('idle'), 2200);
      } else {
        void notifyError();
      }
      setNotice({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to apply year-end tax true-up.',
      });
    },
  });

  const programsData = (programsQuery.data || {}) as Record<string, unknown>;
  const programs = useMemo(
    () =>
      Array.isArray(programsData.programs)
        ? (programsData.programs as Record<string, unknown>[])
        : [],
    [programsData.programs]
  );
  const recentFilings = useMemo(
    () =>
      Array.isArray(programsData.recentFilings)
        ? (programsData.recentFilings as Record<string, unknown>[])
        : [],
    [programsData.recentFilings]
  );
  const totalMonthlyStatutory = asNum(programsData.totalMonthlyStatutory, 0);
  const latestPeriod = asStr(programsData.latestPeriod, 'Current Period');

  const trueUpData = (trueUpQuery.data || {}) as Record<string, unknown>;
  const financialYear = asStr(trueUpData.financialYear, '2025-26');
  const remainingMonths = asNum(trueUpData.remainingMonths, 1);
  const trueUpSummary = (trueUpData.summary as Record<string, unknown> | undefined) || {};
  const trueUpEmployees = useMemo(
    () =>
      Array.isArray(trueUpData.employees)
        ? (trueUpData.employees as Record<string, unknown>[])
        : [],
    [trueUpData.employees]
  );

  // Compute 12-month filing strip statuses
  const fyStrip = useMemo(() => {
    const nowIdx = FY_MONTHS.findIndex((m) => m.month === currentMonth);
    return FY_MONTHS.map((m, idx) => {
      const monthFilings = recentFilings.filter((f) => asNum(f.wageMonth, 0) === m.month);
      let tone: PaydeskStatusTone = 'neutral';
      let statusLabel = 'Upcoming';
      if (monthFilings.length > 0) {
        const allFiled = monthFilings.every((f) => {
          const st = asStr(f.status).toLowerCase();
          return st === 'filed' || st === 'paid' || st === 'acknowledged';
        });
        tone = allFiled ? 'ready' : 'warning';
        statusLabel = allFiled ? 'Filed' : 'Pending';
      } else if (idx < nowIdx) {
        tone = 'ready';
        statusLabel = 'Closed';
      } else if (idx === nowIdx) {
        tone = 'pending';
        statusLabel = 'Current';
      }
      return {
        ...m,
        tone,
        statusLabel,
        filingsCount: monthFilings.length,
        filings: monthFilings,
      };
    });
  }, [currentMonth, recentFilings]);

  const selectedMonthInfo = useMemo(
    () => fyStrip.find((m) => m.month === selectedFyMonth) ?? fyStrip[0],
    [fyStrip, selectedFyMonth]
  );

  // Tax Regime Distribution from true-up employees
  const regimeSplit = useMemo(() => {
    let newCount = 0;
    let oldCount = 0;
    for (const emp of trueUpEmployees) {
      const r = asStr(emp.taxRegime, 'new').toLowerCase();
      if (r === 'old') oldCount += 1;
      else newCount += 1;
    }
    const total = Math.max(1, newCount + oldCount);
    return {
      newCount,
      oldCount,
      total: newCount + oldCount,
      newPct: Math.round((newCount / total) * 100),
      oldPct: Math.round((oldCount / total) * 100),
      segments: [
        { id: 'reg-new', value: newCount, tone: 'primary' as const, label: 'New Regime' },
        { id: 'reg-old', value: oldCount, tone: 'amber' as const, label: 'Old Regime' },
      ] satisfies HatchedBarSegment[],
    };
  }, [trueUpEmployees]);

  // Missing details & exception rows in Year-End True-Up
  const exceptionEmployees = useMemo(() => {
    return trueUpEmployees.filter((e) => {
      const decl = asStr(e.declarationStatus, 'not_submitted').toLowerCase();
      const st = asStr(e.status, 'balanced').toLowerCase();
      return decl === 'not_submitted' || st !== 'balanced';
    });
  }, [trueUpEmployees]);

  const activeTrueUpEmp = useMemo(
    () =>
      trueUpEmployees.find((e) => asStr(e.employeeId) === selectedTrueUpEmpId) ??
      exceptionEmployees[0] ??
      trueUpEmployees[0] ??
      null,
    [exceptionEmployees, selectedTrueUpEmpId, trueUpEmployees]
  );

  // Company vs Employee share totals for Programs tab (M12c)
  const shareBreakdown = useMemo(() => {
    let companyTotal = 0;
    let employeeTotal = 0;
    for (const p of programs) {
      const code = asStr(p.code).toUpperCase();
      const amt = asNum(p.monthlyLiability, 0);
      const split = PROGRAM_SPLIT_META[code] ?? { companyPct: 50, employeePct: 50 };
      companyTotal += (amt * split.companyPct) / 100;
      employeeTotal += (amt * split.employeePct) / 100;
    }
    const total = companyTotal + employeeTotal;
    const companyPct = total > 0 ? Math.round((companyTotal / total) * 100) : 50;
    const employeePct = total > 0 ? 100 - companyPct : 50;
    return {
      companyTotal: Math.round(companyTotal),
      employeeTotal: Math.round(employeeTotal),
      companyPct,
      employeePct,
      segments: [
        { id: 'share-co', value: Math.max(1, Math.round(companyTotal)), tone: 'success' as const },
        { id: 'share-emp', value: Math.max(1, Math.round(employeeTotal)), tone: 'primary' as const },
      ] satisfies HatchedBarSegment[],
    };
  }, [programs]);

  const isLoading = programsQuery.isLoading && trueUpQuery.isLoading;
  const isError = programsQuery.isError && trueUpQuery.isError;
  const isRefreshing = programsQuery.isRefetching || trueUpQuery.isRefetching;

  const handleRefresh = () => {
    void Promise.all([programsQuery.refetch(), trueUpQuery.refetch()]);
  };

  const pendingChallansCount = programs.filter(
    (p) => asStr(p.latestFilingStatus, 'pending').toLowerCase() === 'pending'
  ).length;

  const totalShortfall = asNum(trueUpSummary.totalShortfall, 0);
  const totalExcess = asNum(trueUpSummary.totalExcess, 0);
  const totalAnnualLiability = asNum(trueUpSummary.totalAnnualLiability, 0);
  const totalDeductedYtd = asNum(trueUpSummary.totalDeductedYtd, 0);

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Statutory & Tax', headerLargeTitleEnabled: false }} />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {/* 3-Tab Segmented Compliance Center */}
        <MorphSegmentedControl<StatutoryTab>
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'filing', label: 'Filing Hub' },
            {
              value: 'trueup',
              label:
                exceptionEmployees.length > 0
                  ? `True-Up (${exceptionEmployees.length})`
                  : 'True-Up',
            },
            {
              value: 'programs',
              label: programs.length > 0 ? `Programs (${programs.length})` : 'Programs',
            },
          ]}
        />

        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={lastNoticeRef.current.tone}
              message={lastNoticeRef.current.message}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={isLoading} skeleton={<PayrollSkeleton />}>
          {isError ? (
            <ErrorState
              message="Unable to load statutory filings and tax compliance data."
              onRetry={handleRefresh}
            />
          ) : (
            <>
              {/* ==================== TAB 1: FILING HUB (M12) ==================== */}
              {activeTab === 'filing' ? (
                <View style={styles.tabStack}>
                  <StaggerReveal key="filing-0" index={0}>
                    <View style={styles.kpiRow}>
                      <PaydeskKpiTile
                        label="Monthly Statutory"
                        value={formatCompactCurrency(totalMonthlyStatutory, currency)}
                        subtitle={`Period ${latestPeriod}`}
                        icon="shield.checkmark"
                        iconTone="ready"
                      />
                      <PaydeskKpiTile
                        label="Pending Challans"
                        value={String(pendingChallansCount)}
                        subtitle={`of ${programs.length} active programs`}
                        icon="calendar.badge.clock"
                        iconTone={pendingChallansCount > 0 ? 'warning' : 'ready'}
                      />
                    </View>
                  </StaggerReveal>

                  {/* 12-Month Filing Status Strip */}
                  <StaggerReveal key="filing-1" index={1}>
                    <PaydeskSectionCard
                      title={`12-Month Filing Strip · FY ${financialYear}`}
                      subtitle="Tap a month to review return filing status"
                      icon="calendar"
                      statusPill={{
                        label: selectedMonthInfo.statusLabel,
                        tone: selectedMonthInfo.tone,
                      }}
                    >
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.monthStrip}
                      >
                        {fyStrip.map((m) => {
                          const active = m.month === selectedFyMonth;
                          return (
                            <SpringPressable
                              key={m.label}
                              haptic
                              pressScale={0.94}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              onPress={() => setSelectedFyMonth(m.month)}
                              style={[
                                styles.monthTile,
                                {
                                  backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                                  borderColor: active ? theme.brandPrimary : theme.border,
                                },
                              ]}
                            >
                              <AppText
                                variant="captionSemiBold"
                                color={active ? theme.textOnBrand : theme.textPrimary}
                              >
                                {m.label}
                              </AppText>
                              <PaydeskStatusDot tone={m.tone} size={7} />
                            </SpringPressable>
                          );
                        })}
                      </ScrollView>

                      <ExplainabilityNote
                        tone={selectedMonthInfo.tone === 'warning' ? 'warning' : 'info'}
                        icon="doc.badge.ellipsis"
                        title={`${selectedMonthInfo.label} Compliance Window`}
                        message={
                          selectedMonthInfo.filingsCount > 0
                            ? `${selectedMonthInfo.filingsCount} statutory return${selectedMonthInfo.filingsCount === 1 ? '' : 's'} recorded for ${selectedMonthInfo.label}.`
                            : `${selectedMonthInfo.label} status: ${selectedMonthInfo.statusLabel}. Next statutory cutoff falls on the 7th (${statutory.incomeTaxShort}) and 15th (${statutory.socialSecurityShort}/${statutory.healthInsuranceShort}).`
                        }
                      />
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  {/* Upcoming Challans & Payments */}
                  <StaggerReveal key="filing-2" index={2}>
                    <PaydeskSectionCard
                      title="Upcoming Challans & Payments"
                      subtitle="Due dates, billing codes & monthly statutory liabilities"
                      icon="receipt"
                      noPadding={programs.length > 0}
                    >
                      {programs.length === 0 ? (
                        <EmptyState
                          compact
                          appearance="filled"
                          accent="primary"
                          backdrop="floor"
                          illustration="receipts"
                          title="No Statutory Liabilities Yet"
                          message="Run payroll to compute EPF, ESIC, TDS, PT, and LWF challan liabilities."
                        />
                      ) : (
                        programs.map((p, idx) => {
                          const code = asStr(p.code, 'STAT').toUpperCase();
                          const dueDay = asNum(p.dueDay, 15);
                          const status = asStr(p.latestFilingStatus, 'pending');
                          const trrn = asStr(p.latestChallanTrrn);
                          const billingCode = trrn || BILLING_CODES[code] || code;
                          return (
                            <PaydeskDetailRow
                              key={code}
                              icon={PROGRAM_SPLIT_META[code]?.icon ?? 'shield.checkmark'}
                              iconTone={filingStatusTone(status)}
                              title={asStr(p.name, code)}
                              subtitle={`Due ${dueDay}th · ${billingCode} · ${asStr(p.authority)}`}
                              value={formatCurrency(asNum(p.monthlyLiability, 0), currency)}
                              statusPill={{ label: status, tone: filingStatusTone(status) }}
                              showSeparator={idx < programs.length - 1}
                            />
                          );
                        })
                      )}
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  {/* Tax Regime Distribution */}
                  <StaggerReveal key="filing-3" index={3}>
                    <PaydeskSectionCard
                      title="Tax Regime Distribution"
                      subtitle={`${regimeSplit.total} active employees enrolled for FY ${financialYear}`}
                      icon="chart.bar"
                    >
                      {regimeSplit.total > 0 ? (
                        <>
                          <HatchedBar
                            segments={regimeSplit.segments}
                            height={12}
                            accessibilityLabel="Tax regime distribution bar"
                          />
                          <View style={styles.regimeGrid}>
                            <View style={styles.regimeCell}>
                              <View style={[styles.dot, { backgroundColor: theme.accentInfo }]} />
                              <View style={styles.flex}>
                                <AppText variant="captionSemiBold" color={theme.textPrimary}>
                                  New Regime
                                </AppText>
                                <AppText variant="micro" color={theme.textSecondary} tabular>
                                  {regimeSplit.newCount} staff ({regimeSplit.newPct}%)
                                </AppText>
                              </View>
                            </View>
                            <View style={styles.regimeCell}>
                              <View style={[styles.dot, { backgroundColor: theme.warning }]} />
                              <View style={styles.flex}>
                                <AppText variant="captionSemiBold" color={theme.textPrimary}>
                                  Old Regime
                                </AppText>
                                <AppText variant="micro" color={theme.textSecondary} tabular>
                                  {regimeSplit.oldCount} staff ({regimeSplit.oldPct}%)
                                </AppText>
                              </View>
                            </View>
                          </View>
                        </>
                      ) : (
                        <EmptyState
                          compact
                          appearance="filled"
                          accent="primary"
                          backdrop="floor"
                          illustration="charts"
                          title="No Regime Data Yet"
                          message="Employee tax regime splits appear once active employees are enrolled."
                        />
                      )}
                    </PaydeskSectionCard>
                  </StaggerReveal>
                </View>
              ) : null}

              {/* ==================== TAB 2: YEAR-END TRUE-UP (M12b) ==================== */}
              {activeTab === 'trueup' ? (
                <View style={styles.tabStack}>
                  <StaggerReveal key="trueup-0" index={0}>
                    <View style={styles.kpiRow}>
                      <PaydeskKpiTile
                        label="Withhold More"
                        value={formatCompactCurrency(totalShortfall, currency)}
                        subtitle={`Over ${remainingMonths} mo left`}
                        icon="exclamationmark.triangle"
                        iconTone="warning"
                      />
                      <PaydeskKpiTile
                        label="Refunds Due"
                        value={formatCompactCurrency(totalExcess, currency)}
                        subtitle="Excess TDS paid"
                        icon="arrow.uturn.backward"
                        iconTone="ready"
                      />
                    </View>
                  </StaggerReveal>

                  <StaggerReveal key="trueup-1" index={1}>
                    <View style={styles.kpiRow}>
                      <PaydeskKpiTile
                        label="Annual Liability"
                        value={formatCompactCurrency(totalAnnualLiability, currency)}
                        subtitle={`FY ${financialYear}`}
                        icon="doc.badge.ellipsis"
                        iconTone="pending"
                      />
                      <PaydeskKpiTile
                        label="Deducted YTD"
                        value={formatCompactCurrency(totalDeductedYtd, currency)}
                        subtitle={`${trueUpEmployees.length} employees`}
                        icon="checkmark.circle"
                        iconTone="neutral"
                      />
                    </View>
                  </StaggerReveal>

                  {/* Missing Details & Variance Exception List */}
                  <StaggerReveal key="trueup-2" index={2}>
                    <PaydeskSectionCard
                      title="Missing Details & Variances"
                      subtitle="Tap any employee to inspect progressive tax calculation"
                      icon="exclamationmark.circle"
                      statusPill={{
                        label: `${exceptionEmployees.length} Flagged`,
                        tone: exceptionEmployees.length > 0 ? 'warning' : 'ready',
                      }}
                      noPadding={exceptionEmployees.length > 0}
                    >
                      {exceptionEmployees.length === 0 ? (
                        <EmptyState
                          compact
                          appearance="filled"
                          accent="primary"
                          backdrop="floor"
                          illustration="all-clear"
                          title="All Employees Reconciled"
                          message={`Zero pending investment proofs or TDS shortfalls for FY ${financialYear}.`}
                        />
                      ) : (
                        exceptionEmployees.slice(0, 12).map((emp, idx) => {
                          const empId = asStr(emp.employeeId);
                          const variance = asNum(emp.remainingVariance, 0);
                          const declStatus = asStr(emp.declarationStatus, 'not_submitted');
                          const selected = asStr(activeTrueUpEmp?.employeeId) === empId;
                          return (
                            <PaydeskDetailRow
                              key={empId || `exc-${idx}`}
                              icon={
                                declStatus === 'not_submitted'
                                  ? 'exclamationmark.triangle'
                                  : 'person'
                              }
                              iconTone={trueUpTone(asStr(emp.status))}
                              title={asStr(emp.employeeName, 'Employee')}
                              subtitle={`${asStr(emp.departmentName, 'General')} · ${asStr(emp.taxRegime, 'new').toUpperCase()} · Decl: ${declStatus.replace(/_/g, ' ')}`}
                              value={
                                variance >= 0
                                  ? `+${formatCompactCurrency(variance, currency)}`
                                  : `-${formatCompactCurrency(Math.abs(variance), currency)}`
                              }
                              valueTone={
                                variance > 100 ? 'warning' : variance < -100 ? 'ready' : 'neutral'
                              }
                              statusPill={selected ? { label: 'Selected', tone: 'pending' } : undefined}
                              showSeparator={idx < Math.min(12, exceptionEmployees.length) - 1}
                              onPress={() => setSelectedTrueUpEmpId(empId)}
                            />
                          );
                        })
                      )}
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  {/* Progressive Calculation Breakdown */}
                  <MotionPresence visible={Boolean(activeTrueUpEmp)}>
                    {activeTrueUpEmp ? (
                      <StaggerReveal key="trueup-3" index={3}>
                        <PaydeskSectionCard
                          title={`Progressive Breakdown · ${asStr(activeTrueUpEmp.employeeName, 'Employee')}`}
                          subtitle={`FY ${financialYear} · ${asStr(activeTrueUpEmp.taxRegime, 'new').toUpperCase()} Regime · ${remainingMonths} month${remainingMonths === 1 ? '' : 's'} remaining`}
                          iconNode={<ExcelFileIcon size={18} />}
                          statusPill={{
                            label: asStr(activeTrueUpEmp.status, 'balanced').replace(/_/g, ' '),
                            tone: trueUpTone(asStr(activeTrueUpEmp.status)),
                          }}
                        >
                          <HatchedBar
                            value={asNum(activeTrueUpEmp.tdsDeductedYtd, 0)}
                            max={Math.max(1, asNum(activeTrueUpEmp.annualTaxLiability, 1))}
                            tone={
                              asNum(activeTrueUpEmp.remainingVariance, 0) > 100
                                ? 'amber'
                                : 'success'
                            }
                            height={10}
                            accessibilityLabel="YTD tax deducted vs annual tax liability"
                          />

                          <View
                            style={[
                              styles.flushBox,
                              { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                            ]}
                          >
                            <PaydeskDetailRow
                              title="Projected Annual Gross"
                              value={formatCurrency(
                                asNum(activeTrueUpEmp.projectedAnnualGross, 0),
                                currency
                              )}
                            />
                            <PaydeskDetailRow
                              title="Computed Annual Tax Liability"
                              value={formatCurrency(
                                asNum(activeTrueUpEmp.annualTaxLiability, 0),
                                currency
                              )}
                            />
                            <PaydeskDetailRow
                              title="Less: TDS Deducted YTD"
                              value={`-${formatCurrency(asNum(activeTrueUpEmp.tdsDeductedYtd, 0), currency)}`}
                              valueTone="ready"
                            />
                            <PaydeskDetailRow
                              title={
                                asNum(activeTrueUpEmp.remainingVariance, 0) >= 0
                                  ? 'Remaining Tax Shortfall'
                                  : 'Excess Tax Refundable'
                              }
                              value={formatCurrency(
                                Math.abs(asNum(activeTrueUpEmp.remainingVariance, 0)),
                                currency
                              )}
                              valueTone={
                                asNum(activeTrueUpEmp.remainingVariance, 0) > 100
                                  ? 'warning'
                                  : 'ready'
                              }
                            />
                            <PaydeskDetailRow
                              title="Recommended Monthly TDS"
                              subtitle={`Spread evenly over ${remainingMonths} remaining run${remainingMonths === 1 ? '' : 's'}`}
                              value={formatCurrency(
                                asNum(activeTrueUpEmp.recommendedMonthlyTds, 0),
                                currency
                              )}
                              showSeparator={false}
                            />
                          </View>
                        </PaydeskSectionCard>
                      </StaggerReveal>
                    ) : null}
                  </MotionPresence>

                  {/* Apply True-Up CTAs */}
                  <StaggerReveal key="trueup-4" index={4}>
                    <View style={styles.ctaRow}>
                      {activeTrueUpEmp ? (
                        <AppButton
                          label="Apply Selected"
                          variant="outline"
                          disabled={applyTrueUpMutation.isPending}
                          onPress={() => {
                            trueUpAllRef.current = false;
                            applyTrueUpMutation.mutate({
                              financialYear,
                              employeeIds: [asStr(activeTrueUpEmp.employeeId)],
                            });
                          }}
                          style={styles.flex}
                        />
                      ) : null}
                      <MorphActionButton
                        state={applyBtnState}
                        idleLabel="Apply True-Up (All)"
                        loadingLabel="Applying…"
                        successLabel="True-Up Applied"
                        errorLabel="Retry True-Up"
                        icon="checkmark.circle"
                        onPress={() => {
                          trueUpAllRef.current = true;
                          setApplyBtnState('loading');
                          applyTrueUpMutation.mutate({ financialYear });
                        }}
                        style={styles.flex}
                      />
                    </View>
                  </StaggerReveal>
                </View>
              ) : null}

              {/* ==================== TAB 3: PROGRAMS (M12c) ==================== */}
              {activeTab === 'programs' ? (
                <View style={styles.tabStack}>
                  {/* Who Pays What: Company vs Employee */}
                  <StaggerReveal key="prog-head" index={0}>
                    <PaydeskSectionCard
                      title="Who Pays What"
                      subtitle="Company vs. Employee statutory contribution split"
                      icon="percent"
                      statusPill={{
                        label: formatCompactCurrency(totalMonthlyStatutory, currency),
                        tone: 'pending',
                      }}
                    >
                      <HatchedBar
                        segments={shareBreakdown.segments}
                        height={12}
                        accessibilityLabel="Company versus employee statutory contribution share"
                      />
                      <View style={styles.regimeGrid}>
                        <View style={styles.regimeCell}>
                          <View style={[styles.dot, { backgroundColor: theme.success }]} />
                          <View style={styles.flex}>
                            <AppText variant="captionSemiBold" color={theme.textPrimary}>
                              Company Share ({shareBreakdown.companyPct}%)
                            </AppText>
                            <AppText variant="micro" color={theme.textSecondary} tabular>
                              {formatCurrency(shareBreakdown.companyTotal, currency)}/mo
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.regimeCell}>
                          <View style={[styles.dot, { backgroundColor: theme.accentInfo }]} />
                          <View style={styles.flex}>
                            <AppText variant="captionSemiBold" color={theme.textPrimary}>
                              Employee Share ({shareBreakdown.employeePct}%)
                            </AppText>
                            <AppText variant="micro" color={theme.textSecondary} tabular>
                              {formatCurrency(shareBreakdown.employeeTotal, currency)}/mo
                            </AppText>
                          </View>
                        </View>
                      </View>
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  {/* Statutory Program Cards (EPF, EPS/Gratuity, ESIC, TDS, PT, LWF) */}
                  {programs.map((p, pIdx) => {
                    const code = asStr(p.code, 'STAT').toUpperCase();
                    const meta = PROGRAM_SPLIT_META[code] ?? {
                      companyPct: 50,
                      employeePct: 50,
                      splitLabel: 'Co / Emp Statutory',
                      icon: 'shield.checkmark' as AppSymbolName,
                    };
                    const status = asStr(p.latestFilingStatus, 'pending');
                    return (
                      <StaggerReveal key={`prog-${code}`} index={pIdx + 1}>
                        <PaydeskSectionCard
                          title={asStr(p.name, code)}
                          subtitle={`${asStr(p.authority)} · Rule v${asNum(p.activeRuleVersion, 1)} · Due ${asNum(p.dueDay, 15)}th`}
                          icon={meta.icon}
                          statusPill={{
                            label: p.ruleVerified ? 'Verified' : status,
                            tone: p.ruleVerified ? 'ready' : filingStatusTone(status),
                          }}
                        >
                          <View style={styles.programRow}>
                            <View style={styles.flex}>
                              <AppText variant="micro" color={theme.textMuted}>
                                MONTHLY LIABILITY
                              </AppText>
                              <RollingNumber
                                formatted={formatCurrency(asNum(p.monthlyLiability, 0), currency)}
                                variant="h2"
                                color={theme.textPrimary}
                              />
                            </View>
                            <PaydeskStatusPill
                              label={meta.splitLabel}
                              tone="neutral"
                              showDot={false}
                            />
                          </View>

                          <HatchedBar
                            segments={[
                              { id: `${code}-co`, value: meta.companyPct, tone: 'success' },
                              { id: `${code}-emp`, value: meta.employeePct, tone: 'primary' },
                            ]}
                            height={8}
                          />
                        </PaydeskSectionCard>
                      </StaggerReveal>
                    );
                  })}

                  {/* Enrollment & Filing Change Feed */}
                  <StaggerReveal key="prog-feed" index={programs.length + 1}>
                    <PaydeskSectionCard
                      title="Enrollment & Filing Change Feed"
                      subtitle="Recent statutory return submissions & challan events"
                      icon="clock"
                      noPadding={recentFilings.length > 0}
                    >
                      {recentFilings.length === 0 ? (
                        <EmptyState
                          compact
                          appearance="filled"
                          accent="primary"
                          backdrop="floor"
                          illustration="audit-logs"
                          title="No Filing Activity Logged"
                          message="EPF ECR, ESIC challans, and TDS Form 24Q filings will appear here once generated."
                        />
                      ) : (
                        recentFilings.map((f, idx) => {
                          const status = asStr(f.status, 'pending');
                          const wMonth = asNum(f.wageMonth, 1);
                          const wYear = asNum(f.wageYear, new Date().getFullYear());
                          return (
                            <PaydeskDetailRow
                              key={asStr(f.id, `rf-${idx}`)}
                              iconNode={<PdfFileIcon size={20} />}
                              iconTone={filingStatusTone(status)}
                              title={`${asStr(f.returnType, 'Statutory Filing')} · ${String(wMonth).padStart(2, '0')}/${wYear}`}
                              subtitle={
                                asStr(f.challanTrrn)
                                  ? `TRRN ${asStr(f.challanTrrn)} · ${formatShortDate(f.updatedAt || f.createdAt)}`
                                  : `Updated ${formatShortDate(f.updatedAt || f.createdAt)}`
                              }
                              value={
                                asNum(f.totalPayable ?? f.amount, 0) > 0
                                  ? formatCompactCurrency(
                                      asNum(f.totalPayable ?? f.amount, 0),
                                      currency
                                    )
                                  : undefined
                              }
                              statusPill={{ label: status, tone: filingStatusTone(status) }}
                              showSeparator={idx < recentFilings.length - 1}
                            />
                          );
                        })
                      )}
                    </PaydeskSectionCard>
                  </StaggerReveal>
                </View>
              ) : null}
            </>
          )}
        </SkeletonCrossfade>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  scroll: { padding: Spacing.lg, paddingBottom: 44, gap: 14 },
  tabStack: { gap: 14 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  monthStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  monthTile: {
    width: 52,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  regimeGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  regimeCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: Radius.full,
    flexShrink: 0,
  },
  flushBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  programRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
});
