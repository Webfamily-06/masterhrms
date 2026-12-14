import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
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
  PaydeskStatusPill,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { DocFileIcon, FolderFileIcon, PdfFileIcon } from '@/components/ui/file-type-icon';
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
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { apiRequest, unwrapData } from '@/services/api';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

interface ExitChecklistItem {
  key: string;
  label: string;
  cleared: boolean;
}

interface ExitPackDoc {
  key: string;
  label: string;
  subtitle: string;
  ready: boolean;
}

interface FinalPayEntry {
  keyId: string;
  settlementId: string | null;
  exitId: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  lastWorkingDay: string;
  resignationReason: string;
  serviceMonths: number;
  proratedSalary: number;
  leaveEncashment: number;
  gratuityAmount: number;
  bonusOrReimbursement: number;
  noticeBuyoutAmount: number;
  loanRecovery: number;
  advanceRecovery: number;
  taxDeduction: number;
  totalPaid: number;
  totalDeducted: number;
  netPayable: number;
  status: string;
  isCalculated: boolean;
  approvedBy: string;
  checklist: ExitChecklistItem[];
  documents: ExitPackDoc[];
}

const DEFAULT_SEVEN_CHECKLIST: readonly { key: string; label: string }[] = [
  { key: 'it', label: 'IT Asset & Laptop Return' },
  { key: 'finance', label: 'Finance & Expense Clearance' },
  { key: 'hr', label: 'HR Exit Interview' },
  { key: 'admin', label: 'ID Card & Access Revoked' },
  { key: 'kt', label: 'Knowledge Transfer Handover' },
  { key: 'loans', label: 'Loan & EWA Reconciliation' },
  { key: 'statutory', label: 'PF Exit & Tax KYC Verified' },
];

function fnfTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'approved' || s === 'paid' || s === 'settled') return 'ready';
  if (s === 'draft' || s === 'calculated') return 'pending';
  if (s === 'pending' || s === 'pending_calc') return 'warning';
  return 'neutral';
}

function formatServiceTenure(months: number): string {
  if (months <= 0) return '< 1 mo';
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} mo`;
  return m > 0 ? `${y}y ${m}m` : `${y} yrs`;
}

function mergeSevenChecklist(raw: unknown): ExitChecklistItem[] {
  const serverList = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
  const byKey = new Map<string, boolean>();
  for (const item of serverList) {
    const k = asStr(item.key).toLowerCase();
    if (k) byKey.set(k, Boolean(item.cleared));
  }
  return DEFAULT_SEVEN_CHECKLIST.map((def) => ({
    key: def.key,
    label: def.label,
    cleared: byKey.get(def.key) ?? false,
  }));
}

function normalizeExitPack(raw: unknown, isApproved: boolean): ExitPackDoc[] {
  const serverList = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
  const byKey = new Map<string, boolean>();
  for (const d of serverList) {
    const k = asStr(d.key).toLowerCase();
    if (k) byKey.set(k, Boolean(d.ready));
  }
  return [
    {
      key: 'relieving_letter',
      label: 'Relieving Letter',
      subtitle: 'Service & experience confirmation letter',
      ready: byKey.get('relieving_letter') ?? isApproved,
    },
    {
      key: 'pf_exit',
      label: 'PF Exit (Form 19 & 10C)',
      subtitle: 'EPFO date-of-exit marking & transfer pack',
      ready: byKey.get('pf_exit') ?? isApproved,
    },
    {
      key: 'form_16',
      label: 'Form 16',
      subtitle: 'Provisional annual TDS & tax certificate',
      ready: byKey.get('form_16') ?? true,
    },
    {
      key: 'fnf_statement',
      label: 'F&F Settlement Statement',
      subtitle: 'Itemized final earnings & recoveries sheet',
      ready: byKey.get('fnf_statement') ?? true,
    },
  ];
}

function normalizeSettlements(
  settlements: Record<string, unknown>[],
  pendingExits: Record<string, unknown>[]
): FinalPayEntry[] {
  const list: FinalPayEntry[] = [];

  for (const s of settlements) {
    const status = asStr(s.status, 'draft');
    const isApproved = status.toLowerCase() === 'approved' || status.toLowerCase() === 'paid';
    const exitId = asStr(s.exitId || s.id || s.employeeId);
    list.push({
      keyId: asStr(s.id, exitId),
      settlementId: asStr(s.id) || null,
      exitId,
      employeeId: asStr(s.employeeId),
      employeeName: asStr(s.employeeName, 'Exiting Employee'),
      employeeCode: asStr(s.employeeCode),
      lastWorkingDay: formatShortDate(s.lastWorkingDay),
      resignationReason: asStr(s.resignationReason, 'Resignation'),
      serviceMonths: asNum(s.serviceMonths, 0),
      proratedSalary: asNum(s.proratedSalary, 0),
      leaveEncashment: asNum(s.leaveEncashment, 0),
      gratuityAmount: asNum(s.gratuityAmount, 0),
      bonusOrReimbursement: asNum(s.bonusOrReimbursement, 0),
      noticeBuyoutAmount: asNum(s.noticeBuyoutAmount, 0),
      loanRecovery: asNum(s.loanRecovery, 0),
      advanceRecovery: asNum(s.advanceRecovery, 0),
      taxDeduction: asNum(s.taxDeduction, 0),
      totalPaid: asNum(s.totalPaid, 0),
      totalDeducted: asNum(s.totalDeducted, 0),
      netPayable: asNum(s.netPayable, 0),
      status,
      isCalculated: true,
      approvedBy: asStr(s.approvedBy),
      checklist: mergeSevenChecklist(s.checklistJson),
      documents: normalizeExitPack(s.documentsJson, isApproved),
    });
  }

  for (const ex of pendingExits) {
    const exitId = asStr(ex.exitId || ex.id || ex.employeeId);
    list.push({
      keyId: `pending-${exitId}`,
      settlementId: null,
      exitId,
      employeeId: asStr(ex.employeeId),
      employeeName: asStr(ex.employeeName, 'Pending Exit'),
      employeeCode: asStr(ex.employeeCode),
      lastWorkingDay: formatShortDate(ex.lastWorkingDay),
      resignationReason: asStr(ex.resignationReason, 'Exit Initiated'),
      serviceMonths: 0,
      proratedSalary: 0,
      leaveEncashment: 0,
      gratuityAmount: 0,
      bonusOrReimbursement: 0,
      noticeBuyoutAmount: 0,
      loanRecovery: 0,
      advanceRecovery: 0,
      taxDeduction: 0,
      totalPaid: 0,
      totalDeducted: 0,
      netPayable: 0,
      status: 'pending_calc',
      isCalculated: false,
      approvedBy: '',
      checklist: mergeSevenChecklist([]),
      documents: normalizeExitPack([], false),
    });
  }

  return list;
}

export default function FinalPayScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const currency = 'INR';
  const statutory = useMemo(() => getStatutoryLabels('IN'), []);

  const [selectedKeyId, setSelectedKeyId] = useState<string>('');
  const [leaveDaysByEntry, setLeaveDaysByEntry] = useState<Record<string, number>>({});
  const [noticeBuyoutByEntry, setNoticeBuyoutByEntry] = useState<Record<string, string>>({});
  const [checklistOverrides, setChecklistOverrides] = useState<Record<string, ExitChecklistItem[]>>(
    {}
  );
  const [notice, setNotice] = useState<{
    tone: 'success' | 'warning' | 'danger';
    message: string;
  } | null>(null);
  const lastNoticeRef = useRef(notice);
  if (notice) lastNoticeRef.current = notice;

  const [approveBtnState, setApproveBtnState] = useState<MorphButtonState>('idle');
  const approveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (approveTimerRef.current) clearTimeout(approveTimerRef.current);
    },
    []
  );

  const finalPayQuery = useQuery<FinalPayEntry[]>({
    queryKey: ['paydesk-final-pay-list'],
    queryFn: async () => {
      const fromHelper = await paydeskApi.getFinalPayList();
      if (fromHelper.length > 0) {
        return normalizeSettlements(fromHelper, []);
      }
      // Backend returns `{ settlements: [...], pendingExits: [...] }` inside `data`
      const rawRes = await apiRequest<unknown>('/api/v1/payroll/suite/final-pay');
      const unwrapped = unwrapData<Record<string, unknown>>(rawRes, {});
      const settlements = Array.isArray(unwrapped.settlements)
        ? (unwrapped.settlements as Record<string, unknown>[])
        : [];
      const pendingExits = Array.isArray(unwrapped.pendingExits)
        ? (unwrapped.pendingExits as Record<string, unknown>[])
        : [];
      return normalizeSettlements(settlements, pendingExits);
    },
    staleTime: 15_000,
  });

  const entries = useMemo(() => finalPayQuery.data ?? [], [finalPayQuery.data]);

  const activeEntry = useMemo(
    () => entries.find((e) => e.keyId === selectedKeyId) ?? entries[0] ?? null,
    [entries, selectedKeyId]
  );

  const leaveDays = activeEntry ? (leaveDaysByEntry[activeEntry.keyId] ?? 0) : 0;
  const noticeBuyoutText = activeEntry
    ? (noticeBuyoutByEntry[activeEntry.keyId] ?? String(Math.round(activeEntry.noticeBuyoutAmount)))
    : '0';

  const activeChecklist = useMemo(() => {
    if (!activeEntry) return [];
    return checklistOverrides[activeEntry.keyId] ?? activeEntry.checklist;
  }, [activeEntry, checklistOverrides]);

  const clearedCount = useMemo(
    () => activeChecklist.filter((c) => c.cleared).length,
    [activeChecklist]
  );

  const calculateMutation = useMutation({
    mutationFn: async (entry: FinalPayEntry) => {
      const targetId = entry.exitId || entry.employeeId;
      const buyout = Math.max(0, Number(noticeBuyoutText.replace(/[^0-9.]/g, '')) || 0);
      return paydeskApi.calculateFinalPay(targetId, {
        employeeId: entry.employeeId,
        leaveEncashmentDays: leaveDays,
        noticeBuyoutAmount: buyout,
        checklistJson: activeChecklist,
      });
    },
    onSuccess: async (res) => {
      void notifySuccess();
      const net = asNum(res.netPayable, 0);
      setNotice({
        tone: 'success',
        message: `F&F recalculated: Net settlement ${formatCurrency(net, currency)} ready for review.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-final-pay-list'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to recalculate F&F settlement.',
      });
    },
  });

  const approveMutation = useMutation({
    mutationFn: async (entry: FinalPayEntry) => {
      const targetId = entry.settlementId || entry.exitId || entry.employeeId;
      return paydeskApi.approveFinalPay(targetId);
    },
    onSuccess: async (res) => {
      setApproveBtnState('success');
      setNotice({
        tone: 'success',
        message: `Final pay approved for ${asStr(res.employeeName, activeEntry?.employeeName || 'employee')}. Statutory exit pack unlocked.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-final-pay-list'] });
    },
    onError: (err: unknown) => {
      setApproveBtnState('error');
      if (approveTimerRef.current) clearTimeout(approveTimerRef.current);
      approveTimerRef.current = setTimeout(() => setApproveBtnState('idle'), 2200);
      setNotice({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to approve final pay.',
      });
    },
  });

  const toggleChecklistItem = (itemKey: string) => {
    if (!activeEntry) return;
    void impactLight();
    setChecklistOverrides((prev) => {
      const current = prev[activeEntry.keyId] ?? activeEntry.checklist;
      return {
        ...prev,
        [activeEntry.keyId]: current.map((item) =>
          item.key === itemKey ? { ...item, cleared: !item.cleared } : item
        ),
      };
    });
  };

  const ratioSegments = useMemo<HatchedBarSegment[]>(() => {
    if (!activeEntry) return [];
    return [
      {
        id: 'fnf-net',
        value: Math.max(0, activeEntry.netPayable),
        tone: 'success',
        label: 'Net Payable',
      },
      {
        id: 'fnf-ded',
        value: Math.max(0, activeEntry.totalDeducted),
        tone: 'danger',
        label: 'Deducted',
      },
    ];
  }, [activeEntry]);

  const isApproved =
    activeEntry?.status.toLowerCase() === 'approved' ||
    activeEntry?.status.toLowerCase() === 'paid';
  const netPayFormatted = activeEntry ? formatCurrency(activeEntry.netPayable, currency) : '';

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Final Pay (F&F)', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={finalPayQuery.isRefetching}
            onRefresh={() => void finalPayQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <SkeletonCrossfade isLoading={finalPayQuery.isLoading} skeleton={<PayrollSkeleton />}>
          {finalPayQuery.isError ? (
            <ErrorState
              message="Unable to load Final Pay (F&F) settlement queue."
              onRetry={() => void finalPayQuery.refetch()}
            />
          ) : entries.length === 0 ? (
            <EmptyState
              appearance="filled"
              accent="primary"
              backdrop="floor"
              illustration="contracts"
              title="No Pending Exit Settlements"
              message="When an employee resignation or offboarding is initiated, their Full & Final settlement workbench appears here."
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Selectable Exiting Employees Strip */}
              <StaggerReveal index={0}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.empStrip}
                >
                  {entries.map((item) => {
                    const selected = item.keyId === activeEntry?.keyId;
                    return (
                      <SpringPressable
                        key={item.keyId}
                        haptic
                        pressScale={0.96}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          setNotice(null);
                          setApproveBtnState('idle');
                          setSelectedKeyId(item.keyId);
                        }}
                        style={[
                          styles.empPill,
                          {
                            backgroundColor: selected ? theme.brandPrimary : theme.bgSurface,
                            borderColor: selected ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <TalentoAvatar name={item.employeeName} size={30} />
                        <View style={styles.empPillText}>
                          <AppText
                            variant="captionSemiBold"
                            color={selected ? theme.textOnBrand : theme.textPrimary}
                            numberOfLines={1}
                          >
                            {item.employeeName}
                          </AppText>
                          <AppText
                            variant="micro"
                            color={selected ? theme.textOnBrand : theme.textMuted}
                            numberOfLines={1}
                          >
                            LWD {item.lastWorkingDay}
                          </AppText>
                        </View>
                      </SpringPressable>
                    );
                  })}
                </ScrollView>
              </StaggerReveal>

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

              {activeEntry ? (
                <>
                  {/* Net Settlement Hero Card */}
                  <StaggerReveal index={1}>
                    <PaydeskSectionCard
                      title={activeEntry.employeeName}
                      subtitle={`${activeEntry.resignationReason} · LWD ${activeEntry.lastWorkingDay}`}
                      icon="wallet"
                      statusPill={{
                        label:
                          activeEntry.status === 'pending_calc'
                            ? 'Needs Calculation'
                            : activeEntry.status.toUpperCase(),
                        tone: fnfTone(activeEntry.status),
                        pulse: !isApproved,
                      }}
                    >
                      <View style={styles.heroAmountRow}>
                        <View style={styles.flex}>
                          <AppText variant="micro" color={theme.textMuted}>
                            NET SETTLEMENT PAYABLE
                          </AppText>
                          <RollingNumber
                            formatted={netPayFormatted}
                            variant={netPayFormatted.length > 11 ? 'h1' : 'display'}
                            color={activeEntry.netPayable >= 0 ? theme.textPrimary : theme.danger}
                          />
                        </View>
                        <PaydeskStatusPill
                          label={
                            activeEntry.serviceMonths >= 58
                              ? 'Gratuity Eligible'
                              : formatServiceTenure(activeEntry.serviceMonths)
                          }
                          tone={activeEntry.serviceMonths >= 58 ? 'ready' : 'neutral'}
                          showDot={false}
                        />
                      </View>

                      {activeEntry.totalPaid > 0 ? (
                        <HatchedBar
                          segments={ratioSegments}
                          height={11}
                          accessibilityLabel="Net settlement vs deductions"
                        />
                      ) : null}

                      <View style={styles.kpiRow}>
                        <PaydeskKpiTile
                          label="Paid to Employee"
                          value={formatCompactCurrency(activeEntry.totalPaid, currency)}
                          subtitle="Gross exit earnings"
                          icon="chart.line.uptrend"
                          iconTone="ready"
                        />
                        <PaydeskKpiTile
                          label="Total Deducted"
                          value={formatCompactCurrency(activeEntry.totalDeducted, currency)}
                          subtitle="Tax, loans & notice"
                          icon="chart.line.downtrend"
                          iconTone="blocked"
                        />
                      </View>

                      <MotionPresence visible={!activeEntry.isCalculated}>
                        <ExplainabilityNote
                          tone="warning"
                          icon="exclamationmark.triangle"
                          title="Calculation Pending"
                          message="Tap Recalculate F&F below to compute prorated salary, statutory gratuity, loan recoveries, and exit TDS."
                        />
                      </MotionPresence>
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  {/* Exit Checklist (X of 7) */}
                  <StaggerReveal index={2}>
                    <PaydeskSectionCard
                      title="Exit Clearance Checklist"
                      subtitle="Tap clearances to verify before approving settlement"
                      icon="checklist"
                      statusPill={{
                        label: `${clearedCount} of 7`,
                        tone: clearedCount === 7 ? 'ready' : clearedCount >= 4 ? 'pending' : 'warning',
                      }}
                    >
                      <HatchedBar
                        value={clearedCount}
                        max={7}
                        tone={clearedCount === 7 ? 'success' : 'primary'}
                        height={9}
                        accessibilityLabel={`Exit checklist ${clearedCount} of 7 cleared`}
                      />

                      <MotionLayoutView
                        style={[
                          styles.flushBox,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                        ]}
                      >
                        {activeChecklist.map((item, idx) => (
                          <PaydeskDetailRow
                            key={item.key}
                            icon={item.cleared ? 'checkmark.circle' : 'circle'}
                            iconTone={item.cleared ? 'ready' : 'neutral'}
                            title={item.label}
                            statusPill={{
                              label: item.cleared ? 'Cleared' : 'Pending',
                              tone: item.cleared ? 'ready' : 'neutral',
                            }}
                            showChevron={false}
                            showSeparator={idx < activeChecklist.length - 1}
                            onPress={() => toggleChecklistItem(item.key)}
                          />
                        ))}
                      </MotionLayoutView>
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  {/* Paid to Employee Card */}
                  <StaggerReveal index={3}>
                    <PaydeskSectionCard
                      title="Paid to Employee"
                      subtitle="Prorated wages, leave encashment, gratuity & approved claims"
                      icon="banknote"
                      statusPill={{
                        label: formatCurrency(activeEntry.totalPaid, currency),
                        tone: 'ready',
                      }}
                      noPadding
                    >
                      <PaydeskDetailRow
                        icon="calendar"
                        iconTone="pending"
                        title="Prorated Final Month Salary"
                        subtitle={`Worked through ${activeEntry.lastWorkingDay}`}
                        value={formatCurrency(activeEntry.proratedSalary, currency)}
                      />
                      <PaydeskDetailRow
                        icon="beach"
                        iconTone="ready"
                        title="Leave Encashment"
                        subtitle={`Adjust unused earned leave days (${leaveDays}d override)`}
                        value={formatCurrency(activeEntry.leaveEncashment, currency)}
                        trailing={
                          <View style={styles.miniStepper}>
                            <SpringPressable
                              haptic
                              pressScale={0.9}
                              accessibilityRole="button"
                              accessibilityLabel="Decrease leave encashment days"
                              onPress={() => {
                                setLeaveDaysByEntry((prev) => ({
                                  ...prev,
                                  [activeEntry.keyId]: Math.max(0, leaveDays - 1),
                                }));
                              }}
                              style={[
                                styles.miniStepBtn,
                                {
                                  backgroundColor: theme.bgSurfaceAlt,
                                  borderColor: theme.border,
                                },
                              ]}
                            >
                              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                                −
                              </AppText>
                            </SpringPressable>
                            <SpringPressable
                              haptic
                              pressScale={0.9}
                              accessibilityRole="button"
                              accessibilityLabel="Increase leave encashment days"
                              onPress={() => {
                                setLeaveDaysByEntry((prev) => ({
                                  ...prev,
                                  [activeEntry.keyId]: Math.min(90, leaveDays + 1),
                                }));
                              }}
                              style={[
                                styles.miniStepBtn,
                                {
                                  backgroundColor: theme.bgSurfaceAlt,
                                  borderColor: theme.border,
                                },
                              ]}
                            >
                              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                                +
                              </AppText>
                            </SpringPressable>
                          </View>
                        }
                      />
                      <PaydeskDetailRow
                        icon="award"
                        iconTone={activeEntry.gratuityAmount > 0 ? 'ready' : 'neutral'}
                        title="Statutory Gratuity"
                        subtitle={
                          activeEntry.serviceMonths >= 58
                            ? `Eligible (${formatServiceTenure(activeEntry.serviceMonths)} tenure · Act 1972)`
                            : `Requires 4y 10m tenure (${formatServiceTenure(activeEntry.serviceMonths)} served)`
                        }
                        value={formatCurrency(activeEntry.gratuityAmount, currency)}
                      />
                      <PaydeskDetailRow
                        icon="receipt"
                        iconTone="pending"
                        title="Bonus & Reimbursements"
                        subtitle="Unpaid finance-approved expense claims"
                        value={formatCurrency(activeEntry.bonusOrReimbursement, currency)}
                        showSeparator={false}
                      />
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  {/* Deducted Card */}
                  <StaggerReveal index={4}>
                    <PaydeskSectionCard
                      title="Deducted"
                      subtitle="Notice recovery, active loans, EWA advances & exit tax"
                      icon="exclamationmark.triangle"
                      statusPill={{
                        label: `-${formatCurrency(activeEntry.totalDeducted, currency)}`,
                        tone: activeEntry.totalDeducted > 0 ? 'blocked' : 'neutral',
                      }}
                    >
                      <View
                        style={[
                          styles.flushBox,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                        ]}
                      >
                        <PaydeskDetailRow
                          icon="calendar.badge.minus"
                          iconTone="warning"
                          title="Notice Period Buyout"
                          subtitle="Shortfall notice recovery"
                          value={formatCurrency(activeEntry.noticeBuyoutAmount, currency)}
                          valueTone={activeEntry.noticeBuyoutAmount > 0 ? 'blocked' : 'neutral'}
                        />
                        <PaydeskDetailRow
                          icon="creditcard"
                          iconTone="warning"
                          title="Active Loan Recovery"
                          subtitle="Remaining employee loan principal"
                          value={formatCurrency(activeEntry.loanRecovery, currency)}
                          valueTone={activeEntry.loanRecovery > 0 ? 'blocked' : 'neutral'}
                        />
                        <PaydeskDetailRow
                          icon="wallet"
                          iconTone="warning"
                          title="Advance / EWA Recovery"
                          subtitle="Unrecovered earned wage drawdowns"
                          value={formatCurrency(activeEntry.advanceRecovery, currency)}
                          valueTone={activeEntry.advanceRecovery > 0 ? 'blocked' : 'neutral'}
                        />
                        <PaydeskDetailRow
                          icon="doc.badge.ellipsis"
                          iconTone="pending"
                          title={`Exit ${statutory.incomeTaxShort} Withholding`}
                          subtitle="Applied on taxable settlement components"
                          value={formatCurrency(activeEntry.taxDeduction, currency)}
                          valueTone={activeEntry.taxDeduction > 0 ? 'blocked' : 'neutral'}
                          showSeparator={false}
                        />
                      </View>

                      <View style={styles.buyoutInputRow}>
                        <View style={styles.flex}>
                          <AppText variant="captionSemiBold" color={theme.textSecondary}>
                            Notice Buyout Override ({currency})
                          </AppText>
                          <AppText variant="micro" color={theme.textMuted}>
                            Applied when you tap Recalculate F&F
                          </AppText>
                        </View>
                        <TextInput
                          value={noticeBuyoutText}
                          onChangeText={(text) =>
                            setNoticeBuyoutByEntry((prev) => ({
                              ...prev,
                              [activeEntry.keyId]: text,
                            }))
                          }
                          placeholder="0"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="number-pad"
                          autoCapitalize="none"
                          returnKeyType="done"
                          style={[
                            styles.buyoutInput,
                            {
                              backgroundColor: theme.bgCanvas,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                      </View>
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  {/* Statutory Exit Pack */}
                  <StaggerReveal index={5}>
                    <PaydeskSectionCard
                      title="Statutory Exit Pack"
                      subtitle="Compliance documents generated upon settlement approval"
                      iconNode={<FolderFileIcon size={18} />}
                      noPadding
                    >
                      {activeEntry.documents.map((doc, idx) => (
                        <PaydeskDetailRow
                          key={doc.key}
                          iconNode={
                            doc.key === 'relieving_letter' ? (
                              <DocFileIcon size={20} />
                            ) : (
                              <PdfFileIcon size={20} />
                            )
                          }
                          iconTone={doc.ready ? 'ready' : 'warning'}
                          title={doc.label}
                          subtitle={doc.subtitle}
                          statusPill={{
                            label: doc.ready ? 'Ready' : 'On Approval',
                            tone: doc.ready ? 'ready' : 'warning',
                          }}
                          showSeparator={idx < activeEntry.documents.length - 1}
                        />
                      ))}
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  {/* Primary CTAs: Recalculate F&F & Approve Final Pay */}
                  <StaggerReveal index={6}>
                    <View style={styles.ctaBar}>
                      <AppButton
                        label={calculateMutation.isPending ? 'Calculating...' : 'Recalculate F&F'}
                        variant="outline"
                        loading={calculateMutation.isPending}
                        disabled={approveMutation.isPending}
                        icon={
                          <AppSymbol name="arrow.clockwise" size={15} color={theme.textPrimary} />
                        }
                        onPress={() => calculateMutation.mutate(activeEntry)}
                        style={styles.flex}
                      />
                      <MorphActionButton
                        key={activeEntry.keyId}
                        state={isApproved ? 'success' : approveBtnState}
                        idleLabel="Approve Final Pay"
                        loadingLabel="Approving…"
                        successLabel="Final Pay Approved"
                        errorLabel="Retry Approval"
                        icon="checkmark.circle"
                        disabled={isApproved || calculateMutation.isPending}
                        onPress={() => {
                          setApproveBtnState('loading');
                          approveMutation.mutate(activeEntry);
                        }}
                        style={styles.flex}
                      />
                    </View>
                  </StaggerReveal>
                </>
              ) : null}
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  scroll: { padding: Spacing.lg, paddingBottom: 44, gap: 14 },
  contentStack: { gap: 14 },
  empStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  empPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 8,
    paddingRight: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 210,
  },
  empPillText: {
    flexShrink: 1,
  },
  heroAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  kpiRow: { flexDirection: 'row', gap: 10 },
  flushBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  miniStepper: {
    flexDirection: 'row',
    gap: 6,
  },
  miniStepBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyoutInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  buyoutInput: {
    width: 116,
    height: 40,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    textAlign: 'right',
    fontFamily: FontFamily.semiBold,
    fontSize: 14,
  },
  ctaBar: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
});
