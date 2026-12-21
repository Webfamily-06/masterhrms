import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  type PaydeskStatusTone,
  PayRunStagePillBar,
  type PayRunStageKey,
} from '@/components/payroll-ui';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { PdfFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MotionPresence,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ModuleEmailModal } from '@/components/email/ModuleEmailModal';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';

const CHANNEL_OPTIONS: Array<{ key: string; label: string; icon: AppSymbolName }> = [
  { key: 'email', label: 'Email', icon: 'envelope' },
  { key: 'whatsapp', label: 'WhatsApp', icon: 'bubble' },
  { key: 'app_push', label: 'App Push', icon: 'bell' },
];

function deliveryTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'downloaded' || s === 'opened' || s === 'delivered' || s === 'sent') return 'ready';
  if (s === 'bounced' || s === 'failed' || s === 'on_hold') return 'blocked';
  if (s === 'ready') return 'pending';
  return 'warning';
}

export default function PayslipsDistributionHubScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ runId?: string }>();
  const rawRunId = (Array.isArray(params.runId) ? params.runId[0] : params.runId) || 'latest';

  const [selectedChannels, setSelectedChannels] = useState<string[]>(['email', 'app_push']);
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );
  const lastNoticeRef = useRef<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;
  const [dispatchState, setDispatchState] = useState<MorphButtonState>('idle');
  const [emailTargetStub, setEmailTargetStub] = useState<{
    payslipId: string;
    employeeName: string;
    email: string;
  } | null>(null);
  const dispatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (dispatchTimerRef.current) clearTimeout(dispatchTimerRef.current);
    };
  }, []);

  const insightsQuery = useQuery({
    queryKey: ['paydesk-delivery-insights', rawRunId],
    queryFn: () => paydeskApi.getDeliveryInsights(rawRunId),
    staleTime: 15_000,
  });

  const preApprovalQuery = useQuery({
    queryKey: ['paydesk-pre-approval', rawRunId],
    queryFn: () => paydeskApi.getPreApprovalSummary(rawRunId),
    staleTime: 20_000,
  });

  const insightsData = (insightsQuery.data || {}) as Record<string, unknown>;
  const runObj = (insightsData.run as Record<string, unknown> | null | undefined) || null;
  const summary = (insightsData.summary as Record<string, unknown> | undefined) || {};
  const resolvedRunId = asStr(runObj?.id, rawRunId);

  const preApprovalData = (preApprovalQuery.data || {}) as Record<string, unknown>;
  const blockedItems = useMemo(() => {
    const blk = (preApprovalData.blockedTransfers as Record<string, unknown> | undefined) || {};
    return Array.isArray(blk.items) ? (blk.items as Array<Record<string, unknown>>) : [];
  }, [preApprovalData.blockedTransfers]);

  const onHoldEmployeeIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of blockedItems) {
      const reasons = Array.isArray(item.reasons) ? (item.reasons as string[]) : [];
      if (reasons.some((r) => r.toLowerCase().includes('hold'))) {
        set.add(asStr(item.employeeId));
      }
    }
    return set;
  }, [blockedItems]);

  const recipients = useMemo(() => {
    const raw = Array.isArray(insightsData.recipients)
      ? (insightsData.recipients as Array<Record<string, unknown>>)
      : [];
    return raw.map((r, idx) => {
      const empId = asStr(r.employeeId);
      const email = asStr(r.email);
      const bounceReason = asStr(r.bounceReason) || null;
      const isOnHold = onHoldEmployeeIds.has(empId);
      const missingContact = !email;
      return {
        payslipId: asStr(r.payslipId, `ps-${idx}`),
        employeeId: empId,
        employeeCode: asStr(r.employeeCode, '—'),
        employeeName: asStr(r.employeeName, 'Employee'),
        email,
        channel: asStr(r.channel, 'email'),
        status: asStr(r.status, 'ready').toLowerCase(),
        bounceReason,
        isOnHold,
        missingContact,
      };
    });
  }, [insightsData.recipients, onHoldEmployeeIds]);

  const readiness = useMemo(() => {
    const missingCount = recipients.filter((r) => r.missingContact || Boolean(r.bounceReason)).length;
    const onHoldCount = recipients.filter((r) => r.isOnHold).length;
    const readyCount = Math.max(0, recipients.length - missingCount - onHoldCount);
    const sentCount = asNum(summary.sent, 0);
    return { total: recipients.length, readyCount, missingCount, onHoldCount, sentCount };
  }, [recipients, summary.sent]);

  const exceptions = useMemo(
    () => recipients.filter((r) => r.missingContact || r.isOnHold || Boolean(r.bounceReason)),
    [recipients]
  );

  const dispatchMutation = useMutation({
    mutationFn: () =>
      paydeskApi.dispatchRunPayslips(
        resolvedRunId,
        selectedChannels.length > 0 ? selectedChannels : ['email']
      ),
    onMutate: () => {
      if (dispatchTimerRef.current) clearTimeout(dispatchTimerRef.current);
      setDispatchState('loading');
    },
    onSuccess: async (res) => {
      setDispatchState('success');
      dispatchTimerRef.current = setTimeout(() => setDispatchState('idle'), 2400);
      const sent = asNum(res.sentCount, readiness.readyCount);
      const bounced = asNum(res.bouncedCount, 0);
      setNotice({
        tone: bounced > 0 ? 'warning' : 'success',
        text: `Bulk dispatch complete: ${sent} payslip${sent === 1 ? '' : 's'} sent${bounced > 0 ? ` (${bounced} bounced)` : ''}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-delivery-insights'] });
    },
    onError: (err: unknown) => {
      setDispatchState('error');
      dispatchTimerRef.current = setTimeout(() => setDispatchState('idle'), 2600);
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to dispatch payslips.',
      });
    },
  });

  const toggleChannel = (key: string) => {
    setSelectedChannels((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((c) => c !== key)
          : prev
        : [...prev, key]
    );
  };

  const handleSelectStage = (stage: PayRunStageKey) => {
    if (stage === 'payslips') return;
    const routes: Record<PayRunStageKey, string> = {
      prepare: '/hr/payroll/calendar',
      inputs: '/hr/payroll/variable-inputs',
      review: `/hr/payroll/runs/${resolvedRunId || 'latest'}`,
      pay: `/hr/payroll/disbursements?runId=${encodeURIComponent(resolvedRunId || 'latest')}`,
      payslips: '/hr/payroll/payslips',
    };
    router.push(routes[stage] as Href);
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Payslips Hub',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={insightsQuery.isRefetching}
            onRefresh={() => {
              void insightsQuery.refetch();
              void preApprovalQuery.refetch();
            }}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <StaggerReveal index={0}>
          <PayRunStagePillBar
            activeStage="payslips"
            completedStages={['prepare', 'inputs', 'review', 'pay']}
            onSelectStage={handleSelectStage}
          />
        </StaggerReveal>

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

        <SkeletonCrossfade isLoading={insightsQuery.isLoading} skeleton={<PayrollSkeleton />}>
          {insightsQuery.isError ? (
            <ErrorState
              message={
                insightsQuery.error instanceof Error
                  ? insightsQuery.error.message
                  : 'Unable to load payslips distribution hub.'
              }
              onRetry={() => void insightsQuery.refetch()}
            />
          ) : !runObj ? (
            <EmptyState
              title="No Payslips Ready Yet"
              message="Complete and approve a payroll run to generate, brand, and distribute employee payslips."
              illustration="receipts"
              appearance="filled"
              accent="primary"
              backdrop="floor"
              actionLabel="Open Pay Calendar"
              onAction={() => router.push('/hr/payroll/calendar' as Href)}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Readiness KPIs */}
              <StaggerReveal index={1}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Ready"
                    value={String(readiness.readyCount)}
                    subtitle={`${readiness.sentCount} already sent`}
                    icon="checkmark.circle"
                    iconTone="ready"
                    progress={readiness.readyCount}
                    progressMax={Math.max(readiness.total, 1)}
                    progressTone="success"
                  />
                  <PaydeskKpiTile
                    label="Missing Contact"
                    value={String(readiness.missingCount)}
                    subtitle="No email / bounced"
                    icon="exclamationmark.triangle"
                    iconTone={readiness.missingCount > 0 ? 'warning' : 'neutral'}
                  />
                </View>
              </StaggerReveal>
              <StaggerReveal index={2}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="On Hold"
                    value={String(readiness.onHoldCount)}
                    subtitle="Excluded from release"
                    icon="hand.raised"
                    iconTone={readiness.onHoldCount > 0 ? 'blocked' : 'neutral'}
                  />
                  <PaydeskKpiTile
                    label="Total Payslips"
                    value={String(readiness.total)}
                    subtitle={`${asNum(summary.openRatePct, 0).toFixed(0)}% open rate`}
                    iconNode={<PdfFileIcon size={15} />}
                    iconTone="pending"
                  />
                </View>
              </StaggerReveal>

              {/* Quick Links to Template & Delivery Insights */}
              <StaggerReveal index={3}>
                <View style={styles.quickNavRow}>
                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityLabel="Open Payslip Template"
                    onPress={() => router.push('/hr/payroll/payslips/template' as Href)}
                    style={[
                      styles.quickNavCard,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View style={[styles.quickIconBox, { backgroundColor: theme.bgInfoSoft }]}>
                      <PdfFileIcon size={20} />
                    </View>
                    <View style={styles.flexOne}>
                      <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                        Template
                      </AppText>
                      <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                        Branding & fields
                      </AppText>
                    </View>
                    <AppSymbol name="chevron.right" size={13} color={theme.textMuted} />
                  </SpringPressable>

                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityLabel="Open Delivery Insights"
                    onPress={() =>
                      router.push(
                        `/hr/payroll/payslips/insights?runId=${encodeURIComponent(resolvedRunId)}` as Href
                      )
                    }
                    style={[
                      styles.quickNavCard,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View style={[styles.quickIconBox, { backgroundColor: theme.bgSuccessSoft }]}>
                      <AppSymbol name="chart.bar" size={18} color={theme.success} />
                    </View>
                    <View style={styles.flexOne}>
                      <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                        Insights
                      </AppText>
                      <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                        Opens & reminders
                      </AppText>
                    </View>
                    <AppSymbol name="chevron.right" size={13} color={theme.textMuted} />
                  </SpringPressable>
                </View>
              </StaggerReveal>

              {/* Bulk Dispatch Card */}
              <StaggerReveal index={4}>
                <PaydeskSectionCard
                  title="Bulk Dispatch"
                  subtitle="Choose delivery channels and publish payslips to employees"
                  icon="paperplane"
                  statusPill={{
                    label: `${readiness.sentCount}/${readiness.total} sent`,
                    tone:
                      readiness.sentCount >= readiness.total && readiness.total > 0
                        ? 'ready'
                        : 'pending',
                  }}
                >
                  <HatchedBar
                    value={readiness.sentCount}
                    max={Math.max(readiness.total, 1)}
                    tone="primary"
                    height={9}
                  />

                  <View style={styles.channelRow}>
                    {CHANNEL_OPTIONS.map((ch) => {
                      const active = selectedChannels.includes(ch.key);
                      return (
                        <SpringPressable
                          key={ch.key}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => toggleChannel(ch.key)}
                          style={[
                            styles.channelPill,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppSymbol
                            name={ch.icon}
                            size={14}
                            color={active ? theme.textOnBrand : theme.textSecondary}
                          />
                          <AppText
                            variant="captionSemiBold"
                            color={active ? theme.textOnBrand : theme.textSecondary}
                          >
                            {ch.label}
                          </AppText>
                        </SpringPressable>
                      );
                    })}
                  </View>

                  <MorphActionButton
                    state={dispatchState}
                    idleLabel={`Bulk Dispatch (${readiness.readyCount} Ready)`}
                    loadingLabel="Dispatching…"
                    successLabel="Dispatched"
                    errorLabel="Retry Dispatch"
                    icon="paperplane"
                    disabled={readiness.total === 0}
                    onPress={() => dispatchMutation.mutate()}
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Exception Queue */}
              <StaggerReveal index={5}>
                <PaydeskSectionCard
                  title="Exception Queue"
                  subtitle="Missing contacts, bounced emails, and held payouts"
                  icon="exclamationmark.triangle"
                  statusPill={{
                    label: `${exceptions.length} exception${exceptions.length === 1 ? '' : 's'}`,
                    tone: exceptions.length > 0 ? 'warning' : 'ready',
                  }}
                  noPadding
                >
                  {exceptions.length === 0 ? (
                    <View style={styles.emptyPad}>
                      <EmptyState
                        compact
                        title="Zero Delivery Exceptions"
                        message="Every employee in this payroll cycle has a valid contact destination and is cleared for payslip dispatch."
                        illustration="receipts"
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                      />
                    </View>
                  ) : (
                    exceptions.map((ex, idx) => (
                      <PaydeskDetailRow
                        key={ex.payslipId}
                        sharedTag={`payslip-${ex.payslipId}`}
                        title={ex.employeeName}
                        subtitle={
                          ex.isOnHold
                            ? 'Payout placed on hold'
                            : ex.bounceReason || 'Missing recipient email address'
                        }
                        icon="exclamationmark.circle"
                        iconTone="blocked"
                        statusPill={{
                          label: ex.isOnHold ? 'On hold' : 'Missing contact',
                          tone: 'blocked',
                        }}
                        showSeparator={idx < exceptions.length - 1}
                        onPress={() => router.push(`/ess/payslip/${ex.payslipId}` as Href)}
                      />
                    ))
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Payslip Roster Preview */}
              <StaggerReveal index={6}>
                <PaydeskSectionCard
                  title="Cycle Payslips"
                  subtitle="Tap any row to preview the employee payslip view"
                  icon="receipt"
                  noPadding
                >
                  {recipients.length === 0 ? (
                    <View style={styles.emptyPad}>
                      <EmptyState
                        compact
                        title="No Payslips Generated"
                        message="Calculate a payroll run to populate employee payslips."
                        illustration="receipts"
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                      />
                    </View>
                  ) : (
                    recipients.slice(0, 20).map((rec, idx, arr) => (
                      <PaydeskDetailRow
                        key={rec.payslipId}
                        sharedTag={`payslip-${rec.payslipId}`}
                        title={rec.employeeName}
                        subtitle={`${rec.employeeCode} · ${rec.email || 'No email'} · ${rec.channel}`}
                        iconNode={<PdfFileIcon size={20} />}
                        iconTone={deliveryTone(rec.status)}
                        statusPill={{ label: rec.status, tone: deliveryTone(rec.status) }}
                        trailing={
                          rec.email ? (
                            <SpringPressable
                              accessibilityRole="button"
                              accessibilityLabel={`Email payslip to ${rec.employeeName}`}
                              onPress={() =>
                                setEmailTargetStub({
                                  payslipId: rec.payslipId,
                                  employeeName: rec.employeeName,
                                  email: rec.email,
                                })
                              }
                              style={{
                                minWidth: 44,
                                minHeight: 44,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <AppSymbol name="envelope" size={18} color={theme.brandPrimary} />
                            </SpringPressable>
                          ) : undefined
                        }
                        showSeparator={idx < arr.length - 1}
                        onPress={() => router.push(`/ess/payslip/${rec.payslipId}` as Href)}
                      />
                    ))
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>

      <ModuleEmailModal
        visible={Boolean(emailTargetStub)}
        onClose={() => setEmailTargetStub(null)}
        module="payroll"
        lockRecipient={true}
        title={`Email Payslip — ${emailTargetStub?.employeeName || ''}`}
        description="Confidential payslips are locked to the employee's verified email address."
        defaultTo={emailTargetStub?.email || ''}
        defaultSubject={`Confidential Payslip — ${emailTargetStub?.employeeName || 'Employee'}`}
        defaultBody={`Hello ${emailTargetStub?.employeeName || 'Employee'},\n\nPlease find your confidential payslip for this pay cycle attached.`}
        sourceResourceId={emailTargetStub?.payslipId}
        endpoint={
          emailTargetStub
            ? `/api/v1/payroll/suite/payslips/${encodeURIComponent(emailTargetStub.payslipId)}/send`
            : undefined
        }
        extraPayload={{ channel: 'email' }}
        onSent={() => {
          setNotice({ tone: 'success', text: `Confidential payslip emailed to ${emailTargetStub?.employeeName}.` });
          void queryClient.invalidateQueries({ queryKey: ['paydesk-delivery-insights'] });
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
  quickNavRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  quickNavCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickIconBox: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  channelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  channelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emptyPad: {
    padding: Spacing.lg,
  },
});
