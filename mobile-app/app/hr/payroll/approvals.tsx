import React, { useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusDot,
  PaydeskStatusPill,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MotionPresence,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

interface PreflightItem {
  key: string;
  title: string;
  subtitle: string;
  icon: AppSymbolName;
  iconTone: PaydeskStatusTone;
}

const PREFLIGHT_ITEMS: PreflightItem[] = [
  {
    key: 'attendance',
    title: 'Attendance & LOP Verified',
    subtitle: 'Overtime hours, unpaid leave, and shift allowances reconciled',
    icon: 'clock',
    iconTone: 'pending',
  },
  {
    key: 'variables',
    title: 'Variable Inputs Locked',
    subtitle: 'Bonuses, commissions, and ad-hoc deductions validated',
    icon: 'lock',
    iconTone: 'ready',
  },
  {
    key: 'banks',
    title: 'Bank Accounts & Routing Checked',
    subtitle: 'Beneficiary account numbers and routing codes confirmed',
    icon: 'building',
    iconTone: 'warning',
  },
  {
    key: 'statutory',
    title: 'Statutory & Tax Slabs Reconciled',
    subtitle: 'Income tax withholding, social security, and employer totals audited',
    icon: 'shield.checkmark',
    iconTone: 'ready',
  },
  {
    key: 'treasury',
    title: 'Treasury Funding Coverage Verified',
    subtitle: 'Payroll disbursement account balance covers net + statutory',
    icon: 'banknote',
    iconTone: 'pending',
  },
];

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

function mapStepTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'completed' || s === 'approved') return 'ready';
  if (s === 'pending' || s === 'in_progress') return 'pending';
  if (s === 'rejected' || s === 'blocked') return 'blocked';
  return 'neutral';
}

export default function PayrollApprovalsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ runId?: string }>();
  const rawRunId = (Array.isArray(params.runId) ? params.runId[0] : params.runId) || 'latest';

  const [preflight, setPreflight] = useState<Record<string, boolean>>({
    attendance: true,
    variables: true,
    banks: false,
    statutory: true,
    treasury: false,
  });
  const [commentText, setCommentText] = useState('');
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );
  const lastNoticeRef = useRef<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;

  const chainQuery = useQuery({
    queryKey: ['paydesk-run-approval-chain', rawRunId],
    queryFn: () => paydeskApi.getRunApprovalChain(rawRunId),
    staleTime: 15_000,
  });

  const summaryQuery = useQuery({
    queryKey: ['paydesk-pre-approval', rawRunId],
    queryFn: () => paydeskApi.getPreApprovalSummary(rawRunId),
    staleTime: 15_000,
  });

  const commentsQuery = useQuery({
    queryKey: ['paydesk-run-comments', rawRunId],
    queryFn: () => paydeskApi.getRunComments(rawRunId),
    staleTime: 10_000,
  });

  const chainData = (chainQuery.data || {}) as Record<string, unknown>;
  const summaryData = (summaryQuery.data || {}) as Record<string, unknown>;
  const runObj = (summaryData.run as Record<string, unknown> | null | undefined) || null;
  const funding = (summaryData.funding as Record<string, unknown> | undefined) || {};
  const blocked = (summaryData.blockedTransfers as Record<string, unknown> | undefined) || {};
  const resolvedRunId = asStr(runObj?.id ?? chainData.runId, rawRunId);

  const currency = asStr(runObj?.currency ?? summaryData.currency, 'INR');
  const periodMonth = asNum(runObj?.periodMonth, new Date().getMonth() + 1);
  const periodYear = asNum(runObj?.periodYear, new Date().getFullYear());
  const periodLabel = `${MONTH_NAMES[Math.max(0, Math.min(11, periodMonth - 1))]} ${periodYear}`;
  const approvalStatus = asStr(chainData.approvalStatus ?? runObj?.approvalStatus, 'calculated');
  const requiresDual = Boolean(chainData.requiresDualApproval ?? summaryData.requiresDualApproval);

  const requiredNet = asNum(funding.requiredNet ?? runObj?.totalNet, 0);
  const requiredStatutory = asNum(funding.requiredStatutory, 0);
  const totalRequired = asNum(funding.totalRequired, requiredNet + requiredStatutory);
  const availableBalance = asNum(funding.availableBalance, 0);
  const shortfall = asNum(funding.shortfall, 0);
  const fundingSufficient = funding.sufficient !== false;
  const blockedCount = asNum(blocked.count, 0);
  const headcount = asNum(runObj?.employeeCount, 0);
  const totalGross = asNum(runObj?.totalGross, 0);

  // Ensure a clear 3-tier approval chain view
  const approvalTiers = useMemo(() => {
    const rawSteps = Array.isArray(chainData.steps)
      ? (chainData.steps as Array<Record<string, unknown>>)
      : [];
    const normalized = rawSteps.map((s, idx) => ({
      step: asNum(s.step, idx + 1),
      role: asStr(s.role, `Tier ${idx + 1} Approver`),
      status: asStr(s.status, 'waiting'),
      actor: asStr(s.actor, 'Assigned Approver'),
      actedAt: s.actedAt ? formatShortDate(s.actedAt) : null,
      optional: false,
    }));

    if (normalized.length < 3) {
      normalized.push({
        step: 3,
        role: 'Tier 3 · Executive / CFO Co-Sign',
        status: requiresDual ? 'waiting' : 'optional',
        actor: requiresDual ? 'Executive Approver (Required)' : 'Threshold not triggered',
        actedAt: null,
        optional: !requiresDual,
      });
    }
    return normalized.slice(0, 3);
  }, [chainData.steps, requiresDual]);

  const comments = useMemo(() => {
    const raw = Array.isArray(commentsQuery.data) ? commentsQuery.data : [];
    return raw.map((c, idx) => ({
      id: asStr(c.id, `comment-${idx}`),
      authorName: asStr(c.authorName, 'Payroll Reviewer'),
      authorRole: asStr(c.authorRole, 'HR / Finance'),
      message: asStr(c.message),
      createdAt: formatShortDate(c.createdAt, 'Just now'),
    }));
  }, [commentsQuery.data]);

  const commentMutation = useMutation({
    mutationFn: (message: string) => paydeskApi.addRunComment(resolvedRunId, { message }),
    onSuccess: async () => {
      notifySuccess();
      setCommentText('');
      setNotice({ tone: 'success', text: 'Approver comment posted to audit thread.' });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-run-comments', rawRunId] });
      if (resolvedRunId !== rawRunId) {
        await queryClient.invalidateQueries({ queryKey: ['paydesk-run-comments', resolvedRunId] });
      }
    },
    onError: (err: unknown) => {
      notifyError();
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to post comment.',
      });
    },
  });

  const checkedCount = useMemo(
    () => PREFLIGHT_ITEMS.filter((item) => preflight[item.key]).length,
    [preflight]
  );

  const handlePostComment = () => {
    const trimmed = commentText.trim();
    if (!trimmed) {
      notifyError();
      setNotice({ tone: 'warning', text: 'Type a comment before posting.' });
      return;
    }
    commentMutation.mutate(trimmed);
  };

  const isLoading = chainQuery.isLoading || summaryQuery.isLoading;
  const isError = chainQuery.isError && summaryQuery.isError;
  const isAlreadyApproved = ['approved', 'outputs_generated', 'closed'].includes(
    approvalStatus.toLowerCase()
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Payroll Approvals',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={chainQuery.isRefetching || summaryQuery.isRefetching}
            onRefresh={() => {
              void chainQuery.refetch();
              void summaryQuery.refetch();
              void commentsQuery.refetch();
            }}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={
                lastNoticeRef.current.tone === 'success'
                  ? 'success'
                  : lastNoticeRef.current.tone === 'warning'
                    ? 'warning'
                    : 'danger'
              }
              message={lastNoticeRef.current.text}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={isLoading} skeleton={<PayrollSkeleton />}>
          {isError ? (
            <ErrorState
              message={
                summaryQuery.error instanceof Error
                  ? summaryQuery.error.message
                  : 'Unable to load approval workflow.'
              }
              onRetry={() => {
                void chainQuery.refetch();
                void summaryQuery.refetch();
              }}
            />
          ) : !runObj ? (
            <EmptyState
              title="No Payroll Run Pending Approval"
              message="Calculate a payroll run first to review its 3-tier approval chain and treasury readiness."
              illustration="assignments"
              appearance="filled"
              accent="primary"
              backdrop="floor"
              actionLabel="View Pay Calendar"
              onAction={() => router.push('/hr/payroll/calendar' as Href)}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Financial Summary */}
              <StaggerReveal index={0}>
                <PaydeskSectionCard
                  title={`${periodLabel} Financial Summary`}
                  subtitle={`${headcount} employees · ${requiresDual ? 'Dual-approver policy active' : 'Standard sign-off'}`}
                  icon="banknote"
                  statusPill={{
                    label: approvalStatus.replace(/_/g, ' ').toUpperCase(),
                    tone: mapStepTone(approvalStatus),
                    pulse: !isAlreadyApproved,
                  }}
                >
                  <View style={styles.kpiRow}>
                    <PaydeskKpiTile
                      label="Net Disbursement"
                      value={formatCompactCurrency(requiredNet, currency)}
                      subtitle={formatCurrency(requiredNet, currency)}
                      icon="banknote"
                      iconTone="ready"
                    />
                    <PaydeskKpiTile
                      label="Statutory & Tax"
                      value={formatCompactCurrency(requiredStatutory, currency)}
                      subtitle={`Gross ${formatCompactCurrency(totalGross, currency)}`}
                      icon="shield.checkmark"
                      iconTone="pending"
                    />
                  </View>

                  <View style={styles.fundingBox}>
                    <View style={styles.fundingTop}>
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                        Treasury Funding Coverage
                      </AppText>
                      <AppText
                        variant="captionSemiBold"
                        color={fundingSufficient ? theme.success : theme.danger}
                        tabular
                      >
                        {availableBalance > 0
                          ? `${formatCompactCurrency(availableBalance, currency)} / ${formatCompactCurrency(totalRequired, currency)}`
                          : 'Balance synced at bank release'}
                      </AppText>
                    </View>
                    <HatchedBar
                      value={
                        availableBalance > 0
                          ? Math.min(availableBalance, totalRequired)
                          : totalRequired
                      }
                      max={Math.max(totalRequired, 1)}
                      tone={fundingSufficient ? 'success' : 'danger'}
                      height={9}
                    />
                  </View>

                  <MotionPresence visible={blockedCount > 0 || (!fundingSufficient && shortfall > 0)}>
                    {blockedCount > 0 ? (
                      <ExplainabilityNote
                        tone="danger"
                        title={`${blockedCount} Blocked Transfer${blockedCount === 1 ? '' : 's'}`}
                        message="Some employees are missing bank/IFSC details or are placed on hold. Review them in the run register or confirm partial release."
                        actionLabel="Inspect Register"
                        onActionPress={() =>
                          router.push(
                            `/hr/payroll/runs/${encodeURIComponent(resolvedRunId)}` as Href
                          )
                        }
                      />
                    ) : !fundingSufficient && shortfall > 0 ? (
                      <ExplainabilityNote
                        tone="warning"
                        title={`Funding Shortfall: ${formatCurrency(shortfall, currency)}`}
                        message="Connected payroll bank accounts fall short of total net + statutory liability."
                      />
                    ) : null}
                  </MotionPresence>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* 3-Tier Approval Chain */}
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="3-Tier Approval Chain"
                  subtitle="Maker-checker governance & executive co-approval"
                  icon="person.check"
                  statusPill={{
                    label: `${approvalTiers.filter((t) => t.status === 'completed').length}/3 signed`,
                    tone: isAlreadyApproved ? 'ready' : 'pending',
                  }}
                >
                  <View style={styles.chainList}>
                    {approvalTiers.map((tier, idx) => {
                      const tone = mapStepTone(tier.status);
                      const isLast = idx === approvalTiers.length - 1;
                      return (
                        <View key={`tier-${tier.step}`} style={styles.tierRow}>
                          <View style={styles.tierRailCol}>
                            <PaydeskStatusDot
                              tone={tone}
                              size={12}
                              pulse={tier.status === 'pending' || tier.status === 'in_progress'}
                            />
                            {!isLast ? (
                              <View
                                style={[
                                  styles.tierConnector,
                                  {
                                    backgroundColor:
                                      tier.status === 'completed' ? theme.success : theme.border,
                                  },
                                ]}
                              />
                            ) : null}
                          </View>
                          <View style={styles.tierContent}>
                            <View style={styles.tierTopLine}>
                              <AppText
                                variant="bodySemiBold"
                                color={theme.textPrimary}
                                style={styles.flexOne}
                              >
                                Tier {tier.step} · {tier.role}
                              </AppText>
                              <PaydeskStatusPill
                                label={tier.status.replace(/_/g, ' ')}
                                tone={tone}
                                showDot={false}
                              />
                            </View>
                            <AppText variant="caption" color={theme.textSecondary}>
                              {tier.actor}
                              {tier.actedAt ? ` · ${tier.actedAt}` : ''}
                            </AppText>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Interactive Pre-flight Checklist */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Pre-Flight Checklist"
                  subtitle="Confirm each control prior to final payroll sign-off"
                  icon="checklist"
                  statusPill={{
                    label: `${checkedCount}/${PREFLIGHT_ITEMS.length} verified`,
                    tone: checkedCount === PREFLIGHT_ITEMS.length ? 'ready' : 'warning',
                  }}
                  noPadding
                >
                  <View style={styles.preflightProgressWrap}>
                    <HatchedBar
                      value={checkedCount}
                      max={PREFLIGHT_ITEMS.length}
                      tone={checkedCount === PREFLIGHT_ITEMS.length ? 'success' : 'primary'}
                      height={8}
                    />
                  </View>
                  {PREFLIGHT_ITEMS.map((item, idx) => (
                    <PaydeskSettingRow
                      key={item.key}
                      title={item.title}
                      subtitle={item.subtitle}
                      icon={item.icon}
                      iconTone={preflight[item.key] ? 'ready' : item.iconTone}
                      value={Boolean(preflight[item.key])}
                      onValueChange={(next) =>
                        setPreflight((prev) => ({ ...prev, [item.key]: next }))
                      }
                      showSeparator={idx < PREFLIGHT_ITEMS.length - 1}
                    />
                  ))}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Threaded Approver Comments */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Approver Thread"
                  subtitle="Audited notes shared between HR Operations and Finance"
                  icon="bubble.and.bubble"
                  statusPill={{
                    label: `${comments.length} note${comments.length === 1 ? '' : 's'}`,
                    tone: 'neutral',
                  }}
                >
                  {comments.length === 0 ? (
                    <EmptyState
                      compact
                      title="No Reviewer Notes Yet"
                      message="Leave a sign-off note, exception justification, or variance remark for the finance audit trail."
                      illustration="conversations"
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                    />
                  ) : (
                    <View style={styles.commentList}>
                      {comments.map((c) => (
                        <View
                          key={c.id}
                          style={[
                            styles.commentBubble,
                            { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
                          ]}
                        >
                          <View style={styles.commentMetaRow}>
                            <AppText variant="captionSemiBold" color={theme.textPrimary}>
                              {c.authorName}
                            </AppText>
                            <AppText variant="micro" color={theme.textMuted}>
                              {c.authorRole} · {c.createdAt}
                            </AppText>
                          </View>
                          <AppText variant="body" color={theme.textSecondary}>
                            {c.message}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  )}

                  <View style={styles.commentComposer}>
                    <TextInput
                      value={commentText}
                      onChangeText={setCommentText}
                      placeholder="Add an approver note or sign-off remark..."
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      keyboardType="default"
                      autoCapitalize="sentences"
                      returnKeyType="send"
                      onSubmitEditing={handlePostComment}
                      style={[
                        styles.commentInput,
                        {
                          backgroundColor: theme.bgSurfaceAlt,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                    <SpringPressable
                      accessibilityRole="button"
                      accessibilityLabel="Post comment"
                      disabled={commentMutation.isPending}
                      onPress={handlePostComment}
                      style={[
                        styles.sendBtn,
                        {
                          backgroundColor: theme.brandPrimary,
                          opacity: commentMutation.isPending ? 0.55 : 1,
                        },
                      ]}
                    >
                      <AppSymbol name="paperplane" size={16} color={theme.textOnBrand} filled />
                    </SpringPressable>
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Primary CTA */}
              <StaggerReveal index={4}>
                {isAlreadyApproved ? (
                  <PaydeskSectionCard
                    title="Run Approved"
                    subtitle="Ready for bank disbursement and payslip release"
                    icon="checkmark.circle"
                    statusPill={{ label: 'APPROVED', tone: 'ready' }}
                    noPadding
                  >
                    <PaydeskDetailRow
                      title="Proceed to Bulk Disbursement"
                      subtitle="Review bank batches and release transfers"
                      icon="banknote"
                      iconTone="ready"
                      onPress={() =>
                        router.push(
                          `/hr/payroll/disbursements?runId=${encodeURIComponent(resolvedRunId)}` as Href
                        )
                      }
                    />
                    <PaydeskDetailRow
                      title="Open Payslips Hub"
                      subtitle="Dispatch payslips and inspect delivery insights"
                      icon="paperplane"
                      iconTone="pending"
                      showSeparator={false}
                      onPress={() =>
                        router.push(
                          `/hr/payroll/payslips?runId=${encodeURIComponent(resolvedRunId)}` as Href
                        )
                      }
                    />
                  </PaydeskSectionCard>
                ) : (
                  <AppButton
                    label="Approve & Confirm Run"
                    variant="success"
                    icon={
                      <AppSymbol
                        name="shield.checkmark"
                        size={18}
                        color={theme.textOnBrand}
                        filled
                      />
                    }
                    onPress={() => {
                      impactLight();
                      router.push(
                        `/sheets/approval-confirm?kind=payroll&id=${encodeURIComponent(resolvedRunId)}` as Href
                      );
                    }}
                  />
                )}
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
    paddingBottom: 44,
    gap: Spacing.lg,
  },
  contentStack: {
    gap: Spacing.lg,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  fundingBox: {
    gap: 8,
  },
  fundingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  chainList: {
    gap: 4,
  },
  tierRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  tierRailCol: {
    alignItems: 'center',
    width: 18,
    paddingTop: 4,
  },
  tierConnector: {
    width: 2,
    flex: 1,
    minHeight: 26,
    marginVertical: 4,
    borderRadius: Radius.full,
  },
  tierContent: {
    flex: 1,
    paddingBottom: 14,
    gap: 3,
  },
  tierTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  flexOne: {
    flex: 1,
  },
  preflightProgressWrap: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 4,
  },
  commentList: {
    gap: Spacing.sm,
  },
  commentBubble: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 4,
  },
  commentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  commentComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: 4,
  },
  commentInput: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontFamily: FontFamily.regular,
    fontSize: 14,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
