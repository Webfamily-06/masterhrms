import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCurrency,
  PaydeskDetailRow,
  PaydeskSectionCard,
  PaydeskSettingRow,
} from '@/components/payroll-ui';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { ApprovalStatusHero } from '@/components/ui/approval-status-hero';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassContainer, LiquidGlassSurface } from '@/components/ui/liquid-glass';
import { SpringPressable } from '@/components/ui/motion-primitives';
import { EmptyState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessHrModule, hasAnyPermission } from '@/utils/permissions';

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

export default function ApprovalConfirmSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion();
  const user = useAppStore((s) => s.user);
  const params = useLocalSearchParams<{ kind?: string; id?: string }>();
  const kind = Array.isArray(params.kind) ? params.kind[0] : params.kind;
  const payrollRunId = Array.isArray(params.id) ? params.id[0] : params.id;
  const isPayrollKind = kind === 'payroll';
  const isPayrollMode = isPayrollKind && Boolean(payrollRunId);
  const canApprovePayroll =
    Boolean(user?.authContextHydrated) &&
    canAccessHrModule(user, 'payroll') &&
    hasAnyPermission(user, ['hrm.payroll.approve', 'hrm.payroll.manage', 'hrm.manage']);

  const request = useSheetStore((s) => s.approvalConfirm);
  const setApprovalConfirm = useSheetStore((s) => s.setApprovalConfirm);

  const [remarks, setRemarks] = useState('');
  const [selectedChecklist, setSelectedChecklist] = useState<string[]>([]);
  const [emailTeam, setEmailTeam] = useState(true);
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const preApprovalQuery = useQuery({
    queryKey: ['paydesk-pre-approval', payrollRunId],
    queryFn: () => paydeskApi.getPreApprovalSummary(payrollRunId || 'latest'),
    enabled: isPayrollMode && canApprovePayroll,
    staleTime: 10_000,
  });

  const payrollSummary = (preApprovalQuery.data || {}) as Record<string, unknown>;
  const payrollRun = (payrollSummary.run as Record<string, unknown> | null | undefined) || null;
  const payrollFunding = (payrollSummary.funding as Record<string, unknown> | undefined) || {};
  const blockedTransfers =
    (payrollSummary.blockedTransfers as Record<string, unknown> | undefined) || {};
  const blockedItems = Array.isArray(blockedTransfers.items)
    ? (blockedTransfers.items as Array<Record<string, unknown>>)
    : [];
  const blockedCount = asNum(blockedTransfers.count, blockedItems.length);

  const payrollCurrency = asStr(payrollRun?.currency ?? payrollSummary.currency, 'INR');
  const payrollNet = asNum(payrollFunding.requiredNet ?? payrollRun?.totalNet, 0);
  const payrollBalance = asNum(payrollFunding.availableBalance, 0);
  const payrollAccountsCount = asNum(payrollFunding.accountsCount, 0);
  const payrollSufficient = payrollFunding.sufficient !== false;
  const payrollShortfall = asNum(payrollFunding.shortfall, 0);
  const payrollHeadcount = asNum(payrollRun?.employeeCount, 0);
  const eligibleTransfers = Math.max(0, payrollHeadcount - blockedCount);
  const pMonth = asNum(payrollRun?.periodMonth, new Date().getMonth() + 1);
  const pYear = asNum(payrollRun?.periodYear, new Date().getFullYear());
  const payrollPeriodLabel = `${MONTH_NAMES[Math.max(0, Math.min(11, pMonth - 1))]} ${pYear}`;

  const actionKind = isPayrollMode ? 'approve' : (request?.action || 'approve');
  const isApprove = actionKind === 'approve';
  const isChanges = actionKind === 'changes';
  const rejectMissingRemarks =
    !isPayrollMode &&
    actionKind === 'reject' &&
    (request?.requireRemarksOnReject ?? true) &&
    !remarks.trim();
  const heroState = isApprove ? 'approved' : isChanges ? 'pending' : 'rejected';

  const title = isPayrollMode
    ? completed
      ? 'Payroll run approved'
      : `Approve ${payrollPeriodLabel} payroll`
    : completed
      ? isApprove
        ? 'Application approved'
        : isChanges
          ? 'Changes requested'
          : 'Application rejected'
      : request?.title || (isApprove ? 'Approve application' : isChanges ? 'Request changes' : 'Reject application');

  const subtitle = isPayrollMode
    ? completed
      ? 'Payroll approval is recorded and synced to treasury & disbursement queues.'
      : 'Verify net disbursement, funding balance, and blocked transfers before confirming.'
    : completed
      ? isApprove
        ? 'The decision has been approved and synced to Master HRMS.'
        : isChanges
          ? 'Revision checklist sent back to the employee.'
          : 'The request was declined and the requester has been notified.'
      : isApprove
        ? 'Confirm approval for this request and optionally include a note.'
        : isChanges
          ? 'Select what needs updating and share guidance for the employee.'
          : 'Review the details below and explain why this request is being declined.';

  const handleClose = () => {
    if (busy) return;
    setApprovalConfirm(null);
    router.back();
  };

  const handleConfirm = async () => {
    if (isPayrollKind) {
      if (!canApprovePayroll || !payrollRunId) {
        void notifyError();
        setErrorMsg('You do not have payroll approval permission.');
        return;
      }
      setBusy(true);
      setErrorMsg(null);
      try {
        await paydeskApi.approveHrPayrollRun(payrollRunId, {
          notifyFinanceTeam: emailTeam,
          remarks: remarks.trim() || undefined,
        });
        void notifySuccess();
        setCompleted(true);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['paydesk-run-approval-chain'] }),
          queryClient.invalidateQueries({ queryKey: ['paydesk-pre-approval'] }),
          queryClient.invalidateQueries({ queryKey: ['paydesk-run-detail'] }),
          queryClient.invalidateQueries({ queryKey: ['paydesk-payroll-home'] }),
        ]);
      } catch (err: unknown) {
        void notifyError();
        setErrorMsg(err instanceof Error ? err.message : 'Unable to approve payroll run.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!request) {
      router.back();
      return;
    }
    if (
      request.action === 'reject' &&
      (request.requireRemarksOnReject ?? true) &&
      !remarks.trim()
    ) {
      setErrorMsg('Please provide a clear reason for rejection.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await request.onConfirm(remarks.trim(), selectedChecklist);
      void notifySuccess();
      setCompleted(true);
    } catch (err: unknown) {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit decision.');
    } finally {
      setBusy(false);
    }
  };

  if (isPayrollKind && !canApprovePayroll) {
    return (
      <BottomSheetFrame
        title="Access Restricted"
        variant="popup"
        heightRatio={0.56}
        onClose={handleClose}
      >
        <View style={styles.restrictedWrap}>
          <EmptyState
            illustration="permissions"
            title="Access Restricted"
            message="Approving payroll runs requires Payroll Approval or Workspace Administrator privileges."
          />
          <AppButton label="Close" variant="outline" onPress={handleClose} />
        </View>
      </BottomSheetFrame>
    );
  }

  return (
    <BottomSheetFrame
      title={title}
      variant="popup"
      heightRatio={completed ? 0.66 : isPayrollMode ? 0.90 : 0.80}
      hideNativeHeader
      onClose={handleClose}
      disableBackdropDismiss={busy}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        {/* Top Carved Liquid Glass Hero Stage with Reanimated Orb + Fanned Docs + Ink Stamp */}
        <ApprovalStatusHero
          state={heroState}
          compact={!completed}
          animationKey={completed ? `done-${heroState}` : `preview-${heroState}`}
          onClose={handleClose}
          closeDisabled={busy}
        />

        {/* Centered Title & Subtitle Cascade */}
        <Animated.View
          key={completed ? 'copy-done' : 'copy-review'}
          entering={reducedMotion ? undefined : FadeInDown.delay(180).duration(300)}
          style={styles.copyCenter}
        >
          <AppText variant="h2" style={styles.centerText}>
            {title}
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.subtitleText}>
            {subtitle}
          </AppText>
        </Animated.View>

        {isPayrollMode ? (
          preApprovalQuery.isLoading ? (
            <AppCard padding={18} style={styles.payrollLoaderCard}>
              <ActivityIndicator size="small" color={theme.brandPrimary} />
              <AppText variant="caption" color={theme.textSecondary}>
                Verifying treasury balance & bank transfer readiness…
              </AppText>
            </AppCard>
          ) : (
            <>
              <PaydeskSectionCard
                title={`${payrollPeriodLabel} Sign-Off Summary`}
                subtitle="Live pre-approval ledger check"
                icon="shield.checkmark"
                statusPill={{
                  label: completed ? 'APPROVED' : payrollSufficient ? 'FUNDED' : 'SHORTFALL',
                  tone: completed ? 'ready' : payrollSufficient ? 'ready' : 'warning',
                }}
                noPadding
              >
                <PaydeskDetailRow
                  title="Net Pay"
                  subtitle={`${payrollHeadcount} employee${payrollHeadcount === 1 ? '' : 's'} in cycle`}
                  icon="banknote"
                  iconTone="ready"
                  value={formatCurrency(payrollNet, payrollCurrency)}
                  showChevron={false}
                />
                <PaydeskDetailRow
                  title="Funding Account"
                  subtitle={
                    payrollAccountsCount > 0
                      ? `${payrollAccountsCount} connected corporate account${payrollAccountsCount === 1 ? '' : 's'}${!payrollSufficient && payrollShortfall > 0 ? ` · Shortfall ${formatCurrency(payrollShortfall, payrollCurrency)}` : ''}`
                      : 'Primary Payroll Account'
                  }
                  icon="building"
                  iconTone={payrollSufficient ? 'pending' : 'warning'}
                  value={
                    payrollBalance > 0
                      ? formatCurrency(payrollBalance, payrollCurrency)
                      : 'Verified'
                  }
                  showChevron={false}
                />
                <PaydeskDetailRow
                  title="Bank Transfers"
                  subtitle={
                    blockedCount > 0
                      ? `${eligibleTransfers} ready · ${blockedCount} blocked`
                      : 'All beneficiaries verified'
                  }
                  icon="creditcard"
                  iconTone={blockedCount > 0 ? 'warning' : 'ready'}
                  value={`${eligibleTransfers}/${payrollHeadcount}`}
                  showChevron={false}
                  showSeparator={false}
                />
              </PaydeskSectionCard>

              {blockedCount > 0 ? (
                <ExplainabilityNote
                  tone="danger"
                  title={`${blockedCount} Blocked Transfer${blockedCount === 1 ? '' : 's'} Detected`}
                  message={
                    blockedItems.length > 0
                      ? `${blockedItems
                          .slice(0, 2)
                          .map(
                            (b) =>
                              `${asStr(b.employeeName, 'Employee')} (${Array.isArray(b.reasons) ? b.reasons.join(', ') : 'Missing bank/hold'})`
                          )
                          .join(' · ')}${blockedCount > 2 ? ` and ${blockedCount - 2} more.` : '.'}`
                      : 'One or more employees have missing bank details or active payout holds.'
                  }
                />
              ) : (
                <ExplainabilityNote
                  tone="success"
                  title="Zero Blocked Transfers"
                  message="All active beneficiary accounts, routing codes, and net salaries passed pre-flight checks."
                />
              )}

              {!completed ? (
                <PaydeskSectionCard noPadding>
                  <PaydeskSettingRow
                    title="Email Finance & Payroll team"
                    subtitle="Send approval receipt and funding summary immediately"
                    icon="envelope"
                    iconTone="pending"
                    value={emailTeam}
                    onValueChange={setEmailTeam}
                    showSeparator={false}
                  />
                </PaydeskSectionCard>
              ) : null}
            </>
          )
        ) : request ? (
          <AppCard padding={14} style={styles.summaryCard}>
            <View style={styles.requesterRow}>
              <TalentoAvatar name={request.requesterName} size={42} />
              <View style={styles.flex}>
                <AppText variant="bodySemiBold">{request.requesterName}</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {request.requestType}
                </AppText>
              </View>
              <AppBadge
                label={completed ? (isApprove ? 'APPROVED' : 'REJECTED') : 'PENDING'}
                tone={completed ? (isApprove ? 'success' : 'danger') : 'warning'}
              />
            </View>
            <AppText variant="body" color={theme.textSecondary}>
              {request.summary}
            </AppText>
          </AppCard>
        ) : null}

        {!completed ? (
          <>
            {request?.profileDiff &&
            (Object.keys(request.profileDiff.newValues || {}).length > 0 ||
              Object.keys(request.profileDiff.oldValues || {}).length > 0) ? (
              <GroupedSection header="Requested Profile Changes" disableViewToggle>
                {Array.from(
                  new Set([
                    ...Object.keys(request.profileDiff.oldValues || {}),
                    ...Object.keys(request.profileDiff.newValues || {}),
                  ])
                ).map((fieldKey, idx, arr) => {
                  const prevVal = request.profileDiff?.oldValues?.[fieldKey];
                  const nextVal = request.profileDiff?.newValues?.[fieldKey];
                  return (
                    <GroupedRow
                      key={fieldKey}
                      title={fieldKey.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim()}
                      subtitle={`${
                        prevVal !== undefined && prevVal !== null && prevVal !== ''
                          ? String(prevVal)
                          : '(Empty)'
                      }  →  ${
                        nextVal !== undefined && nextVal !== null && nextVal !== ''
                          ? String(nextVal)
                          : '(Cleared)'
                      }`}
                      isLast={idx === arr.length - 1}
                    />
                  );
                })}
              </GroupedSection>
            ) : null}

            {request?.action === 'changes' ? (
              <GroupedSection header="What Needs Revision? (Checklist)" disableViewToggle>
                {(request.checklistOptions?.length
                  ? request.checklistOptions
                  : [
                      'Missing or unclear supporting proof',
                      'Incorrect dates, duration, or values',
                      'Need clearer reason or business justification',
                      'Wrong category or field selected',
                    ]
                ).map((opt, idx, arr) => {
                  const checked = selectedChecklist.includes(opt);
                  return (
                    <GroupedRow
                      key={opt}
                      title={opt}
                      onPress={() => {
                        void impactLight();
                        setSelectedChecklist((prev) =>
                          prev.includes(opt) ? prev.filter((item) => item !== opt) : [...prev, opt]
                        );
                      }}
                      trailing={
                        <AppSymbol
                          name={checked ? 'checkmark.circle' : 'circle'}
                          filled={checked}
                          size={20}
                          color={checked ? theme.brandPrimary : theme.textMuted}
                        />
                      }
                      isLast={idx === arr.length - 1}
                    />
                  );
                })}
              </GroupedSection>
            ) : null}

            <GroupedSection
              header={
                isPayrollMode
                  ? 'Approval Sign-Off Note (Optional)'
                  : request?.action === 'changes'
                    ? 'Revision Instructions (Recommended)'
                    : isApprove
                      ? 'Approver Note (Optional)'
                      : 'Rejection Reason (Required)'
              }
              disableViewToggle
            >
              <GroupedRow isLast>
                <TextInput
                  testID="approval-remarks-input"
                  value={remarks}
                  onChangeText={setRemarks}
                  placeholder={
                    isPayrollMode
                      ? 'Add an optional sign-off note for the finance ledger...'
                      : request?.action === 'changes'
                        ? 'Describe what the employee should update...'
                        : isApprove
                          ? 'Add an optional note for the employee...'
                          : 'Explain why this request is being declined (required)...'
                  }
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="default"
                  autoCapitalize="sentences"
                  returnKeyType="done"
                  multiline
                  style={[
                    styles.textarea,
                    {
                      backgroundColor: theme.bgCanvas,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </GroupedRow>
            </GroupedSection>

            {rejectMissingRemarks ? (
              <AppBadge
                label="Please enter a rejection reason before declining."
                tone="warning"
              />
            ) : null}

            {errorMsg ? <AppBadge label={errorMsg} tone="danger" /> : null}

            {/* Native Apple UIGlassContainerEffect merging Cancel & Decision glass pills */}
            <LiquidGlassContainer spacing={14} style={styles.actionRow}>
              <LiquidGlassSurface
                variant="pill"
                glassEffectStyle="regular"
                isInteractive
                style={styles.cancelGlassBtn}
              >
                <SpringPressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                  disabled={busy}
                  onPress={() => {
                    void impactLight();
                    handleClose();
                  }}
                  pressScale={0.96}
                  style={styles.pillHit}
                >
                  <AppText variant="bodySemiBold" color={theme.textPrimary}>
                    Cancel
                  </AppText>
                </SpringPressable>
              </LiquidGlassSurface>

              <LiquidGlassSurface
                variant="pill"
                glassEffectStyle="regular"
                isInteractive
                tintColor={
                  request?.action === 'changes'
                    ? theme.warning
                    : isApprove
                      ? theme.success
                      : theme.danger
                }
                style={[
                  styles.decisionPillBtn,
                  {
                    backgroundColor:
                      request?.action === 'changes'
                        ? theme.warning
                        : isApprove
                          ? theme.success
                          : theme.danger,
                    opacity: rejectMissingRemarks ? 0.5 : 1,
                  },
                ]}
              >
                <SpringPressable
                  testID="approval-confirm-btn"
                  accessibilityRole="button"
                  accessibilityLabel={
                    isPayrollMode
                      ? 'Confirm & Approve Run'
                      : request?.action === 'changes'
                        ? 'Request Changes'
                        : isApprove
                          ? 'Approve'
                          : 'Reject'
                  }
                  disabled={
                    busy ||
                    rejectMissingRemarks ||
                    (isPayrollMode && preApprovalQuery.isLoading)
                  }
                  onPress={() => void handleConfirm()}
                  pressScale={0.96}
                  style={styles.pillHit}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={theme.textOnBrand} />
                  ) : (
                    <AppText variant="bodySemiBold" color={theme.textOnBrand}>
                      {isPayrollMode
                        ? 'Confirm Approval'
                        : request?.action === 'changes'
                          ? 'Send Back'
                          : isApprove
                            ? 'Approve'
                            : 'Reject'}
                    </AppText>
                  )}
                </SpringPressable>
              </LiquidGlassSurface>
            </LiquidGlassContainer>
          </>
        ) : (
          <View style={styles.doneFooter}>
            <AppText variant="caption" color={theme.textMuted} style={styles.helperText}>
              {isPayrollMode
                ? 'This approval is logged in the immutable payroll audit trail.'
                : 'For any questions or revisions, open the Requests audit history at any time.'}
            </AppText>
            <SpringPressable
              accessibilityRole="button"
              accessibilityLabel="Done"
              onPress={() => {
                void impactLight();
                handleClose();
              }}
              pressScale={0.97}
              style={[
                styles.glossyDoneBtn,
                { backgroundColor: theme.textPrimary, borderColor: theme.border },
              ]}
            >
              <AppText variant="bodySemiBold" color={theme.bgCanvas}>
                Done
              </AppText>
            </SpringPressable>
          </View>
        )}
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: 14, paddingBottom: 28, gap: 14 },
  restrictedWrap: { padding: 20, gap: 16, justifyContent: 'center' },
  copyCenter: { alignItems: 'center', gap: 6, paddingHorizontal: 10 },
  centerText: { textAlign: 'center', fontWeight: '700', letterSpacing: -0.35 },
  subtitleText: { textAlign: 'center', lineHeight: 20, maxWidth: 300 },
  summaryCard: { gap: 10 },
  payrollLoaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  requesterRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  textarea: {
    minHeight: 80,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  cancelGlassBtn: {
    flex: 1,
    height: 50,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  decisionPillBtn: {
    flex: 1.35,
    height: 50,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  pillHit: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  doneFooter: {
    gap: 14,
    paddingTop: 4,
  },
  helperText: {
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 14,
  },
  glossyDoneBtn: {
    width: '100%',
    height: 52,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
