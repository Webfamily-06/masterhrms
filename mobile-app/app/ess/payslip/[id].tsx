import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  getStatutoryLabels,
  HatchedBar,
  type HatchedBarSegment,
  PaydeskDetailRow,
  PaydeskSectionCard,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { ModuleEmailModal } from '@/components/email/ModuleEmailModal';
import { PdfFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  IOS26_MOTION,
  type MorphButtonState,
  MotionPresence,
  RollingNumber,
  SharedElementDestination,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { DetailHeroSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { DarkTheme, LightTheme, Radius, Spacing } from '@/theme/tokens';
import { downloadAuthenticatedPdf } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

interface LineItem {
  key: string;
  label: string;
  amount: number;
}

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

function auditTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'downloaded' || s === 'opened' || s === 'delivered' || s === 'sent') return 'ready';
  if (s === 'bounced' || s === 'failed') return 'blocked';
  return 'pending';
}

function prettifyKey(raw: string): string {
  return raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function MorphPdfDownloadButton({
  state,
  onPress,
}: {
  state: MorphButtonState;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const reducedMotion = useReducedMotion() ?? false;
  const stateIndex = useSharedValue(0);
  const pulse = useSharedValue(1);
  const prevStateRef = useRef<MorphButtonState>(state);

  useEffect(() => {
    const target = state === 'success' ? 1 : state === 'error' ? 2 : 0;
    if (reducedMotion) {
      stateIndex.set(withTiming(target, { duration: IOS26_MOTION.reducedDuration }));
    } else {
      stateIndex.set(withSpring(target, IOS26_MOTION.pillSpring));
      if (prevStateRef.current !== state) {
        pulse.set(
          withSequence(
            withTiming(0.95, { duration: 85 }),
            withSpring(1, IOS26_MOTION.pressSpring)
          )
        );
      }
    }
    prevStateRef.current = state;
  }, [pulse, reducedMotion, state, stateIndex]);

  const morphStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      stateIndex.get(),
      [0, 1, 2],
      [resolved.brandPrimary, resolved.success, resolved.danger]
    ),
    transform: [{ scale: pulse.get() }],
  }));

  const label =
    state === 'loading'
      ? 'Preparing PDF…'
      : state === 'success'
        ? 'Payslip Downloaded'
        : state === 'error'
          ? 'Retry PDF Download'
          : 'Download Payslip PDF';

  return (
    <SpringPressable
      disabled={state === 'loading'}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.morphPdfWrap}
    >
      <Animated.View style={[styles.morphPdfInner, morphStyle]}>
        {state === 'loading' ? (
          <ActivityIndicator size="small" color={resolved.textOnBrand} />
        ) : state === 'success' ? (
          <AppSymbol name="checkmark.circle" filled size={18} color={resolved.textOnBrand} />
        ) : state === 'error' ? (
          <AppSymbol name="exclamationmark.circle" filled size={18} color={resolved.textOnBrand} />
        ) : (
          <PdfFileIcon size={18} />
        )}
        <AppText variant="bodySemiBold" color={resolved.textOnBrand} numberOfLines={1}>
          {label}
        </AppText>
      </Animated.View>
    </SpringPressable>
  );
}

export default function EmployeePayslipDetailScreen() {
  const theme = useAppTheme();
  const user = useAppStore((s) => s.user);
  const params = useLocalSearchParams<{ id?: string }>();
  const payslipId = (Array.isArray(params.id) ? params.id[0] : params.id) || '';

  const trackedIdRef = useRef<string | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [downloadState, setDownloadState] = useState<MorphButtonState>('idle');
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const lastNoticeRef = useRef<{ tone: 'success' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const detailQuery = useQuery({
    queryKey: ['paydesk-payslip-detail', payslipId],
    queryFn: () => paydeskApi.getPayslipDetail(payslipId),
    enabled: Boolean(payslipId),
    staleTime: 20_000,
  });

  // Track payslip open telemetry once per payslip mount
  useEffect(() => {
    if (!payslipId || trackedIdRef.current === payslipId) return;
    trackedIdRef.current = payslipId;
    void paydeskApi.trackPayslipOpen(payslipId).catch(() => {});
  }, [payslipId]);

  const data = (detailQuery.data || {}) as Record<string, unknown>;
  const payslip = (data.payslip as Record<string, unknown> | undefined) || {};
  const employee = (data.employee as Record<string, unknown> | undefined) || {};
  const company = (data.company as Record<string, unknown> | null | undefined) || null;
  const employerStatutory =
    (data.employerStatutory as Record<string, unknown> | undefined) || {};
  const ytd = (data.ytd as Record<string, unknown> | undefined) || {};
  const template = (data.template as Record<string, unknown> | undefined) || {};
  const financialYear = asStr(data.financialYear, 'Current FY');

  const deliveryAudit = useMemo(() => {
    const raw = Array.isArray(data.deliveryAudit)
      ? (data.deliveryAudit as Array<Record<string, unknown>>)
      : [];
    return raw.map((log, idx) => ({
      id: asStr(log.id, `audit-${idx}`),
      channel: asStr(log.channel, 'portal'),
      status: asStr(log.status, 'sent'),
      timestamp: formatShortDate(
        log.downloadedAt ?? log.openedAt ?? log.sentAt ?? log.createdAt,
        'Recorded'
      ),
      errorMessage: asStr(log.errorMessage) || null,
    }));
  }, [data.deliveryAudit]);

  const breakdown = useMemo(
    () => (payslip.breakdown as Record<string, unknown> | undefined) || {},
    [payslip.breakdown]
  );

  const currency = asStr(payslip.currency ?? employee.currency, 'INR');
  const statutory = getStatutoryLabels(asStr(payslip.countryCode ?? employee.countryCode, 'IN'));
  const periodMonth = asNum(payslip.periodMonth, new Date().getMonth() + 1);
  const periodYear = asNum(payslip.periodYear, new Date().getFullYear());
  const periodLabel = `${MONTH_NAMES[Math.max(0, Math.min(11, periodMonth - 1))]} ${periodYear}`;

  const grossSalary = asNum(payslip.grossSalary, 0);
  const deductionsTotal = asNum(payslip.deductions, 0);
  const netSalary = asNum(payslip.netSalary, Math.max(0, grossSalary - deductionsTotal));
  const empName = `${asStr(employee.firstName)} ${asStr(employee.lastName)}`.trim() || 'Employee';
  const empCode = asStr(employee.employeeCode, '—');
  const deptObj = employee.department as Record<string, unknown> | undefined;
  const deptName = asStr(deptObj?.name, 'General');

  const earningsItems = useMemo<LineItem[]>(() => {
    const earnings = (breakdown.earnings as Record<string, unknown> | undefined) || {};
    const list: LineItem[] = [];
    if (Array.isArray(earnings.itemized) && earnings.itemized.length > 0) {
      for (const [idx, item] of (earnings.itemized as Array<Record<string, unknown>>).entries()) {
        const amt = asNum(item.amount, 0);
        if (amt > 0) {
          list.push({
            key: `earn-${idx}-${asStr(item.code ?? item.name)}`,
            label: asStr(item.name ?? item.label ?? item.code, 'Earning'),
            amount: amt,
          });
        }
      }
    } else {
      const skip = new Set(['totalGross', 'itemized']);
      for (const [k, v] of Object.entries(earnings)) {
        if (skip.has(k)) continue;
        const amt = asNum(v, 0);
        if (amt > 0) {
          list.push({ key: `earn-${k}`, label: prettifyKey(k), amount: amt });
        }
      }
    }
    const ot = asNum(breakdown.overtimeAmount, 0);
    if (ot > 0 && !list.some((i) => i.label.toLowerCase().includes('overtime'))) {
      list.push({ key: 'earn-ot', label: 'Overtime Pay', amount: ot });
    }
    const shift = asNum(breakdown.shiftAllowanceAmount, 0);
    if (shift > 0 && !list.some((i) => i.label.toLowerCase().includes('shift'))) {
      list.push({ key: 'earn-shift', label: 'Shift Allowance', amount: shift });
    }
    if (list.length === 0 && grossSalary > 0) {
      list.push({ key: 'earn-gross', label: 'Gross Earnings', amount: grossSalary });
    }
    return list;
  }, [breakdown, grossSalary]);

  const deductionItems = useMemo<LineItem[]>(() => {
    const deds = (breakdown.deductions as Record<string, unknown> | undefined) || {};
    const list: LineItem[] = [];
    if (Array.isArray(deds.itemized) && deds.itemized.length > 0) {
      for (const [idx, item] of (deds.itemized as Array<Record<string, unknown>>).entries()) {
        const amt = asNum(item.amount, 0);
        if (amt > 0) {
          list.push({
            key: `ded-${idx}-${asStr(item.code ?? item.name)}`,
            label: asStr(item.name ?? item.label ?? item.code, 'Deduction'),
            amount: amt,
          });
        }
      }
    } else {
      const labelMap: Record<string, string> = {
        tds: statutory.incomeTax,
        providentFund: statutory.socialSecurity,
        esi: statutory.healthInsurance,
        professionalTax: statutory.localTax,
        lwf: 'Labour Welfare Fund',
        lopDeduction: 'Loss of Pay (LOP)',
      };
      const skip = new Set(['totalDeductions', 'itemized']);
      for (const [k, v] of Object.entries(deds)) {
        if (skip.has(k)) continue;
        const amt = asNum(v, 0);
        if (amt > 0) {
          list.push({ key: `ded-${k}`, label: labelMap[k] || prettifyKey(k), amount: amt });
        }
      }
    }
    const loan = asNum(breakdown.loanRecovery, 0);
    if (loan > 0 && !list.some((i) => i.label.toLowerCase().includes('loan'))) {
      list.push({ key: 'ded-loan', label: 'Loan / EMI Recovery', amount: loan });
    }
    const ewa = asNum(breakdown.ewaRecovery, 0);
    if (ewa > 0 && !list.some((i) => i.label.toLowerCase().includes('ewa'))) {
      list.push({ key: 'ded-ewa', label: 'Earned Wage Advance Recovery', amount: ewa });
    }
    return list;
  }, [breakdown, statutory]);

  const employerStatItems = useMemo<LineItem[]>(() => {
    const map: Array<{ key: string; label: string; value: number }> = [
      { key: 'epf', label: `Employer ${statutory.socialSecurityShort}`, value: asNum(employerStatutory.epf, 0) },
      { key: 'eps', label: 'Pension Contribution (EPS)', value: asNum(employerStatutory.eps, 0) },
      { key: 'edli', label: 'EDLI & Admin Contribution', value: asNum(employerStatutory.edli, 0) },
      {
        key: 'esi',
        label: `Employer ${statutory.healthInsuranceShort}`,
        value: asNum(employerStatutory.esiEmployer, 0),
      },
      { key: 'gratuity', label: 'Gratuity Accrual', value: asNum(employerStatutory.gratuityAccrual, 0) },
    ];
    return map.filter((m) => m.value > 0).map((m) => ({ key: m.key, label: m.label, amount: m.value }));
  }, [employerStatutory, statutory.healthInsuranceShort, statutory.socialSecurityShort]);

  const employerStatTotal = asNum(
    employerStatutory.totalEmployerCost,
    employerStatItems.reduce((acc, i) => acc + i.amount, 0)
  );

  const attendanceBlock = (breakdown.attendance as Record<string, unknown> | undefined) || {};
  const leaveBalanceBlock = (breakdown.leaveBalance as Record<string, unknown> | undefined) || {};
  const payableDays = asNum(attendanceBlock.payableDays, 30);
  const totalWorkingDays = asNum(attendanceBlock.totalWorkingDays ?? attendanceBlock.workingDays, 30);
  const approvedLeaveDays = asNum(attendanceBlock.approvedLeaveDays, 0);
  const lopDays = asNum(attendanceBlock.lossOfPayDays ?? attendanceBlock.lopDays, 0);
  const paidLeaveRemaining = asNum(
    leaveBalanceBlock.paidRemaining ?? leaveBalanceBlock.available ?? leaveBalanceBlock.remaining,
    Math.max(0, 12 - approvedLeaveDays)
  );

  const grossSplitSegments = useMemo<HatchedBarSegment[]>(
    () => [
      { id: 'net', value: netSalary, tone: 'success', label: 'Take-Home Net' },
      { id: 'ded', value: deductionsTotal, tone: 'amber', label: 'Deductions' },
    ],
    [deductionsTotal, netSalary]
  );

  const takeHomePct = grossSalary > 0 ? Math.round((netSalary / grossSalary) * 100) : 100;

  const handleDownloadPdf = async () => {
    if (!payslipId) return;
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    setDownloadState('loading');
    setNotice(null);
    impactLight();
    const isHrOrAdmin = isHrUser(user);
    const fileName = `Payslip-${empCode}-${periodYear}-${String(periodMonth).padStart(2, '0')}.pdf`;
    const primaryPath = isHrOrAdmin
      ? hrmsApi.getHrPayslipPdfPath(payslipId)
      : hrmsApi.getPayslipPdfPath(payslipId);
    let res = await downloadAuthenticatedPdf(primaryPath, fileName);
    if (!res.ok && isHrOrAdmin) {
      res = await downloadAuthenticatedPdf(hrmsApi.getPayslipPdfPath(payslipId), fileName);
    }
    if (res.ok) {
      notifySuccess();
      setDownloadState('success');
      setNotice({ tone: 'success', text: `Downloaded ${res.fileName}` });
      resetTimerRef.current = setTimeout(() => setDownloadState('idle'), 2400);
    } else {
      notifyError();
      setDownloadState('error');
      setNotice({ tone: 'danger', text: res.error || 'Unable to download payslip PDF.' });
      resetTimerRef.current = setTimeout(() => setDownloadState('idle'), 2800);
    }
  };

  const formattedNetHero = formatCurrency(netSalary, currency);
  const displayedNotice = notice ?? lastNoticeRef.current;

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: `Payslip · ${periodLabel}`,
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching}
            onRefresh={() => void detailQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <MotionPresence visible={Boolean(notice)}>
          {displayedNotice ? (
            <ExplainabilityNote
              tone={displayedNotice.tone === 'success' ? 'success' : 'danger'}
              message={displayedNotice.text}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={detailQuery.isLoading} skeleton={<DetailHeroSkeleton />}>
          {detailQuery.isError ? (
            <ErrorState
              message={
                detailQuery.error instanceof Error
                  ? detailQuery.error.message
                  : 'Unable to load payslip details.'
              }
              onRetry={() => void detailQuery.refetch()}
            />
          ) : !payslipId || !payslip.id ? (
            <EmptyState
              title="Payslip Not Available"
              message="This payslip could not be found or has not been published yet."
              illustration="receipts"
              appearance="filled"
              accent="primary"
              backdrop="floor"
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Take-Home Hero Card (Shared Element Destination) */}
              <SharedElementDestination tag={`payslip-${payslipId}`}>
                <PaydeskSectionCard
                  title={asStr(company?.legalName, 'Master HRMS Payslip')}
                  subtitle={`${empName} (${empCode}) · ${deptName}`}
                  icon="receipt"
                  statusPill={{
                    label: asStr(payslip.deliveryStatus ?? payslip.status, 'published').toUpperCase(),
                    tone: auditTone(asStr(payslip.deliveryStatus ?? payslip.status, 'published')),
                  }}
                >
                  <View style={styles.heroAmountBlock}>
                    <AppText variant="micro" color={theme.textMuted}>
                      NET TAKE-HOME · {periodLabel.toUpperCase()}
                    </AppText>
                    <RollingNumber
                      formatted={formattedNetHero}
                      variant={formattedNetHero.length > 14 ? 'h1' : 'display'}
                      color={theme.textPrimary}
                    />
                    {template.showMaskedBank !== false ? (
                      <AppText variant="caption" color={theme.textSecondary}>
                        {asStr(employee.bankName, 'Salary Bank')} ·{' '}
                        {asStr(employee.bankAccountMasked, '••••')}
                        {asStr(employee.taxRegime)
                          ? ` · ${asStr(employee.taxRegime).toUpperCase()} regime`
                          : ''}
                      </AppText>
                    ) : null}
                  </View>

                  {/* Stacked Gross vs Deductions HatchedBar */}
                  <View style={styles.ratioBlock}>
                    <View style={styles.ratioHeader}>
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                        Gross vs. Deductions ({takeHomePct}% take-home)
                      </AppText>
                      <AppText variant="captionSemiBold" color={theme.textSecondary} tabular>
                        Gross {formatCompactCurrency(grossSalary, currency)}
                      </AppText>
                    </View>
                    <HatchedBar
                      segments={grossSplitSegments}
                      max={Math.max(grossSalary, 1)}
                      height={13}
                    />
                    <View style={styles.legendRow}>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: theme.success }]} />
                        <AppText variant="micro" color={theme.textSecondary} tabular>
                          Net {formatCurrency(netSalary, currency)}
                        </AppText>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: theme.warning }]} />
                        <AppText variant="micro" color={theme.textSecondary} tabular>
                          Deductions -{formatCurrency(deductionsTotal, currency)}
                        </AppText>
                      </View>
                    </View>
                  </View>

                  <MorphPdfDownloadButton
                    state={downloadState}
                    onPress={() => void handleDownloadPdf()}
                  />
                  {isHrUser(user) ? (
                    <AppButton
                      label="Email Confidential Payslip"
                      variant="outline"
                      onPress={() => setEmailModalOpen(true)}
                    />
                  ) : null}
                </PaydeskSectionCard>
              </SharedElementDestination>

              {/* Itemized Earnings */}
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="Earnings"
                  subtitle="Monthly salary & variable components"
                  icon="chart.line.uptrend"
                  statusPill={{ label: formatCurrency(grossSalary, currency), tone: 'ready' }}
                  noPadding
                >
                  {earningsItems.map((item, idx) => (
                    <PaydeskDetailRow
                      key={item.key}
                      title={item.label}
                      value={formatCurrency(item.amount, currency)}
                      showChevron={false}
                      showSeparator={idx < earningsItems.length - 1}
                    />
                  ))}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Itemized Deductions */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Deductions"
                  subtitle="Statutory tax, social security & recoveries"
                  icon="percent"
                  statusPill={{
                    label: `-${formatCurrency(deductionsTotal, currency)}`,
                    tone: deductionsTotal > 0 ? 'warning' : 'neutral',
                  }}
                  noPadding
                >
                  {deductionItems.length === 0 ? (
                    <View style={styles.emptyPad}>
                      <EmptyState
                        compact
                        title="Zero Deductions"
                        message="No statutory tax or recovery deductions were applied in this pay period."
                        illustration="receipts"
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                      />
                    </View>
                  ) : (
                    deductionItems.map((item, idx) => (
                      <PaydeskDetailRow
                        key={item.key}
                        title={item.label}
                        value={`-${formatCurrency(item.amount, currency)}`}
                        valueTone="warning"
                        showChevron={false}
                        showSeparator={idx < deductionItems.length - 1}
                      />
                    ))
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Employer Statutory */}
              {template.showEmployerStatutory !== false ? (
                <StaggerReveal index={3}>
                  <PaydeskSectionCard
                    title="Employer Statutory Contributions"
                    subtitle="Paid directly by employer (above take-home net)"
                    icon="shield.checkmark"
                    statusPill={{
                      label: formatCurrency(employerStatTotal, currency),
                      tone: 'pending',
                    }}
                    noPadding
                  >
                    {employerStatItems.length === 0 ? (
                      <PaydeskDetailRow
                        title="Total Employer Statutory"
                        subtitle="EPF, ESIC, and gratuity accrual"
                        value={formatCurrency(employerStatTotal, currency)}
                        showChevron={false}
                        showSeparator={false}
                      />
                    ) : (
                      employerStatItems.map((item, idx) => (
                        <PaydeskDetailRow
                          key={item.key}
                          title={item.label}
                          value={formatCurrency(item.amount, currency)}
                          showChevron={false}
                          showSeparator={idx < employerStatItems.length - 1}
                        />
                      ))
                    )}
                  </PaydeskSectionCard>
                </StaggerReveal>
              ) : null}

              {/* YTD Totals Strip */}
              {template.showYtdTotals !== false ? (
                <StaggerReveal index={4}>
                  <PaydeskSectionCard
                    title={`Year-to-Date (${financialYear})`}
                    subtitle="Cumulative fiscal year earnings & tax withheld"
                    icon="chart.bar"
                  >
                    <View style={styles.ytdGrid}>
                      {[
                        {
                          label: 'YTD GROSS',
                          value: formatCompactCurrency(asNum(ytd.gross, grossSalary), currency),
                        },
                        {
                          label: 'YTD NET',
                          value: formatCompactCurrency(asNum(ytd.net, netSalary), currency),
                        },
                        {
                          label: `YTD ${statutory.incomeTaxShort}`,
                          value: formatCompactCurrency(asNum(ytd.tds, 0), currency),
                        },
                        {
                          label: `YTD ${statutory.socialSecurityShort}`,
                          value: formatCompactCurrency(asNum(ytd.epf, 0), currency),
                        },
                      ].map((cell) => (
                        <View
                          key={cell.label}
                          style={[
                            styles.ytdCell,
                            { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
                          ]}
                        >
                          <AppText variant="micro" color={theme.textMuted}>
                            {cell.label}
                          </AppText>
                          <RollingNumber
                            formatted={cell.value}
                            variant="bodySemiBold"
                            color={theme.textPrimary}
                          />
                        </View>
                      ))}
                    </View>
                  </PaydeskSectionCard>
                </StaggerReveal>
              ) : null}

              {/* Leave Balance & Attendance Days */}
              {template.showLeaveBalance !== false ? (
                <StaggerReveal index={5}>
                  <PaydeskSectionCard
                    title="Attendance & Leave Balance"
                    subtitle="Payable days and remaining paid leave entitlements"
                    icon="calendar"
                    noPadding
                  >
                    <PaydeskDetailRow
                      title="Payable Days"
                      subtitle={`${totalWorkingDays} scheduled cycle days`}
                      icon="clock"
                      iconTone="ready"
                      value={`${payableDays} / ${totalWorkingDays}d`}
                      showChevron={false}
                    />
                    <PaydeskDetailRow
                      title="Approved Leave Taken"
                      subtitle={
                        lopDays > 0 ? `${lopDays} unpaid LOP day(s)` : 'Zero unpaid LOP days'
                      }
                      icon="beach"
                      iconTone={lopDays > 0 ? 'warning' : 'pending'}
                      value={`${approvedLeaveDays}d`}
                      showChevron={false}
                    />
                    <PaydeskDetailRow
                      title="Remaining Paid Leave Balance"
                      subtitle="Available for upcoming leave applications"
                      icon="checkmark.circle"
                      iconTone="ready"
                      value={`${paidLeaveRemaining}d`}
                      valueTone="ready"
                      showChevron={false}
                      showSeparator={false}
                    />
                  </PaydeskSectionCard>
                </StaggerReveal>
              ) : null}

              {/* Delivery Audit Card */}
              <StaggerReveal index={6}>
                <PaydeskSectionCard
                  title="Delivery & Access Audit"
                  subtitle="Recorded distribution, opens, and PDF downloads"
                  icon="lock"
                  statusPill={{ label: `${deliveryAudit.length} events`, tone: 'neutral' }}
                  noPadding
                >
                  {deliveryAudit.length === 0 ? (
                    <PaydeskDetailRow
                      title="Viewed in Mobile App"
                      subtitle="Live access telemetry recorded for this session"
                      icon="eye"
                      iconTone="ready"
                      value="Just now"
                      showChevron={false}
                      showSeparator={false}
                    />
                  ) : (
                    deliveryAudit.slice(0, 8).map((ev, idx, arr) => (
                      <PaydeskDetailRow
                        key={ev.id}
                        title={`${ev.status.toUpperCase()} via ${ev.channel.replace(/_/g, ' ')}`}
                        subtitle={ev.errorMessage || 'Verified payslip delivery receipt'}
                        icon={ev.status === 'downloaded' ? undefined : 'envelope'}
                        iconNode={
                          ev.status === 'downloaded' ? <PdfFileIcon size={18} /> : undefined
                        }
                        iconTone={auditTone(ev.status)}
                        value={ev.timestamp}
                        showChevron={false}
                        showSeparator={idx < arr.length - 1}
                      />
                    ))
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {template.showHrNote !== false && asStr(template.hrNoteText) ? (
                <StaggerReveal index={7}>
                  <ExplainabilityNote
                    tone="neutral"
                    title={
                      template.showAuthorizedSignature !== false
                        ? asStr(template.signatureName, 'Authorized Payroll Signatory')
                        : 'Payroll Notice'
                    }
                    message={asStr(template.hrNoteText)}
                  />
                </StaggerReveal>
              ) : null}
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>

      <ModuleEmailModal
        visible={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        module="payroll"
        lockRecipient={true}
        title="Email Confidential Payslip"
        description="Locked to the employee's registered email address and attached securely."
        defaultTo={asStr(employee.email)}
        defaultSubject={`Confidential Payslip — ${String(periodMonth).padStart(2, '0')}/${periodYear}`}
        defaultBody={`Hello ${asStr(employee.firstName || employee.fullName, 'Employee')},\n\nPlease find your confidential payslip for ${String(periodMonth).padStart(2, '0')}/${periodYear} attached.`}
        sourceResourceId={payslipId}
        endpoint={`/api/v1/payroll/suite/payslips/${encodeURIComponent(payslipId)}/send`}
        extraPayload={{ channel: 'email' }}
        onSent={() => {
          setNotice({ tone: 'success', text: 'Payslip email dispatched via Hybrid Mail.' });
          void detailQuery.refetch();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 44,
    gap: Spacing.lg,
  },
  contentStack: {
    gap: Spacing.lg,
  },
  morphPdfWrap: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  morphPdfInner: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  heroAmountBlock: {
    gap: 4,
  },
  ratioBlock: {
    gap: 8,
  },
  ratioHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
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
  emptyPad: {
    padding: Spacing.lg,
  },
  ytdGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  ytdCell: {
    width: '48%',
    flexGrow: 1,
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
});
