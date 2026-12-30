import React, { useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RiskDetailAndTriageModal } from '@/components/copilot/risk-triage-and-planner';
import {
  DailyDigestView,
  type DigestRiskItem,
  VoiceTeammateComposer,
} from '@/components/copilot/voice-teammate-widgets';
import { formatCurrency, formatShortDate, statusTone } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView, SpringPressable } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import {
  type CopilotActionReceipt,
  type CopilotQueryResponse,
  phase3Service,
} from '@/services/phase3.service';
import { useAppStore } from '@/store/app-store';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { concentricRadius, PeekGlassTokens, Radius } from '@/theme/tokens';
import { downloadAuthenticatedPdf } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { isHrUser, isManagerUser } from '@/utils/roles';

type CopilotTabScope = 'assistant' | 'digest' | 'history';

interface ChatTurn {
  id: string;
  prompt: string;
  timestamp: string;
  response?: CopilotQueryResponse;
  error?: string;
  pending?: boolean;
  confirmed?: boolean;
  cancelled?: boolean;
}

const EMPLOYEE_SUGGESTIONS: readonly { label: string; prompt: string; symbol: AppSymbolName }[] = [
  { label: 'Check my leave balance', prompt: 'Check my leave balance', symbol: 'calendar' },
  { label: 'Apply sick leave tomorrow', prompt: 'Apply sick leave tomorrow', symbol: 'clock' },
  { label: 'Show latest payslip', prompt: 'Show latest payslip', symbol: 'creditcard' },
  { label: 'Raise IT ticket for VPN', prompt: 'Raise IT ticket for VPN access issue', symbol: 'lifepreserver' },
];

const MANAGER_HR_SUGGESTIONS: readonly { label: string; prompt: string; symbol: AppSymbolName }[] = [
  { label: 'Pending approvals', prompt: 'Show pending approvals', symbol: 'tray' },
  { label: 'Team attendance today', prompt: 'Team attendance today', symbol: 'person.2' },
];

export default function CopilotTabScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const { capture, tab } = useLocalSearchParams<{ capture?: string; tab?: string }>();
  const user = useAppStore((s) => s.user);
  const canSeeTeamChips = isHrUser(user) || isManagerUser(user);

  const [scope, setScope] = useState<CopilotTabScope>(() =>
    tab === 'digest' ? 'digest' : tab === 'history' ? 'history' : 'assistant'
  );
  const [selectedDigestRisk, setSelectedDigestRisk] = useState<DigestRiskItem | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [confirmingTurnId, setConfirmingTurnId] = useState<string | null>(null);
  const [undoingActionId, setUndoingActionId] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const suggestionChips = useMemo(
    () => (canSeeTeamChips ? [...EMPLOYEE_SUGGESTIONS, ...MANAGER_HR_SUGGESTIONS] : EMPLOYEE_SUGGESTIONS),
    [canSeeTeamChips]
  );

  // Live Daily Digest (projects, overdue/due-soon tasks, open RAID risks)
  const digestQuery = useQuery({
    queryKey: ['ai-daily-digest'],
    queryFn: () => hrmsApi.getAiDailyDigest(),
  });

  // 7-day reversible action history ledger
  const actionsQuery = useQuery({
    queryKey: ['phase3-copilot-actions'],
    queryFn: () => phase3Service.listCopilotActions(),
  });

  const queryMutation = useMutation({
    mutationFn: (vars: { turnId: string; prompt: string }) =>
      phase3Service.queryCopilot({
        message: vars.prompt,
        mode: 'preview',
        channel: 'mobile',
      }),
    onSuccess: (res, vars) => {
      void notifySuccess();
      setTurns((prev) =>
        prev.map((t) =>
          t.id === vars.turnId ? { ...t, pending: false, response: res } : t
        )
      );
      if (res.receipt) {
        void queryClient.invalidateQueries({ queryKey: ['phase3-copilot-actions'] });
      }
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    },
    onError: (err: unknown, vars) => {
      void notifyError();
      const message = err instanceof Error ? err.message : 'Unable to reach HR Super Agent.';
      setTurns((prev) =>
        prev.map((t) =>
          t.id === vars.turnId ? { ...t, pending: false, error: message } : t
        )
      );
    },
  });

  const confirmExecuteMutation = useMutation({
    mutationFn: (vars: { turnId: string; prompt: string }) =>
      phase3Service.queryCopilot({
        message: vars.prompt,
        mode: 'execute',
        channel: 'mobile',
      }),
    onMutate: (vars) => {
      setConfirmingTurnId(vars.turnId);
    },
    onSuccess: async (res, vars) => {
      void notifySuccess();
      setConfirmingTurnId(null);
      setTurns((prev) =>
        prev.map((t) =>
          t.id === vars.turnId
            ? { ...t, confirmed: true, response: res }
            : t
        )
      );
      showFloatingNotice({
        title: 'Action Executed',
        message: res.receipt?.summary || res.reply,
        tone: 'success',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['phase3-copilot-actions'] }),
        queryClient.invalidateQueries({ queryKey: ['me-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setConfirmingTurnId(null);
      showFloatingNotice({
        title: 'Execution Failed',
        message: err instanceof Error ? err.message : 'Could not confirm action.',
        tone: 'danger',
      });
    },
  });

  const undoMutation = useMutation({
    mutationFn: (actionId: string) =>
      phase3Service.undoCopilotAction(actionId, 'Reversed from mobile Copilot tab'),
    onMutate: (actionId) => {
      setUndoingActionId(actionId);
    },
    onSuccess: async (res) => {
      void notifySuccess();
      setUndoingActionId(null);
      showFloatingNotice({
        title: 'Action Reversed',
        message: res.message || res.reply || 'Reverted within the 7-day safety window.',
        tone: 'info',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['phase3-copilot-actions'] }),
        queryClient.invalidateQueries({ queryKey: ['me-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setUndoingActionId(null);
      showFloatingNotice({
        title: 'Undo Failed',
        message: err instanceof Error ? err.message : 'Unable to reverse this action.',
        tone: 'danger',
      });
    },
  });

  const handleSendPrompt = (rawPrompt?: string) => {
    const prompt = (rawPrompt ?? '').trim();
    if (!prompt || queryMutation.isPending) return;
    impactLight();
    const turnId = `turn-${Date.now()}`;
    setTurns((prev) => [
      ...prev,
      {
        id: turnId,
        prompt,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        pending: true,
      },
    ]);
    queryMutation.mutate({ turnId, prompt });
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const handleDownloadPayslipFromCopilot = async (pdfUrl: string, label: string) => {
    const result = await downloadAuthenticatedPdf(pdfUrl, `Payslip_${label}.pdf`);
    if (result.ok) {
      void notifySuccess();
      showFloatingNotice({ title: 'Payslip Ready', message: result.fileName, tone: 'success' });
    } else {
      void notifyError();
      showFloatingNotice({
        title: 'Download Failed',
        message: result.error || 'Could not download payslip.',
        tone: 'danger',
      });
    }
  };

  const receipts = actionsQuery.data?.actions || [];
  const activeReversibleCount = receipts.filter(
    (r) => r.status === 'executed' && new Date(r.reversibleUntil).getTime() > Date.now()
  ).length;
  const digestCounts = digestQuery.data?.counts;
  const digestUpdates = digestQuery.data?.updates || [];
  const riskCount = digestCounts?.highRisks ?? 0;
  const updateCount = digestUpdates.length;
  const dueTodayCount = (digestCounts?.dueSoonTasks ?? 0) + (digestCounts?.overdueTasks ?? 0);

  return (
    <KeyboardAvoidingView
      style={[styles.safe, { backgroundColor: theme.bgCanvas }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      <Stack.Screen options={{ title: 'HR Copilot' }} />

      {scope !== 'assistant' ? (
        <View style={styles.topControls}>
          <OfflineBanner />
          <SegmentedControl<CopilotTabScope>
            value={scope}
            onChange={setScope}
            options={[
              { key: 'assistant', label: 'Teammate' },
              {
                key: 'digest',
                label: 'Digest',
                count: riskCount || undefined,
              },
              { key: 'history', label: 'Undo', count: activeReversibleCount },
            ]}
          />
        </View>
      ) : null}

      {scope === 'assistant' ? (
        <>
          <LiquidScrollView
            ref={scrollRef as never}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.scrollAssistant}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <OfflineBanner />

            {/* Reference Project/AI — Main.png Hero Header: AI Orb + Eyebrow + Question + History Icon */}
            <View style={styles.aiHeroHeader}>
              <View style={[styles.aiOrbHero, { backgroundColor: theme.brandPrimary, borderColor: theme.bgBrandSoft }]}>
                <View style={styles.aiOrbHeroInner}>
                  <AppSymbol name="sparkles" size={22} color="#FFFFFF" weight="semibold" />
                </View>
              </View>
              <View style={styles.flex}>
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  Your AI teammate
                </AppText>
                <AppText variant="h2" color={theme.textPrimary} numberOfLines={1}>
                  What changed today?
                </AppText>
              </View>
              <SpringPressable
                testID="copilot-history-btn"
                accessibilityRole="button"
                accessibilityLabel="Open 7-day reversible action history"
                onPress={() => {
                  impactLight();
                  setScope('history');
                }}
                style={[styles.historyCircleBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
              >
                <AppSymbol name="arrow.uturn.backward" size={18} color={theme.textPrimary} weight="semibold" />
                {activeReversibleCount > 0 ? (
                  <View style={[styles.historyDot, { backgroundColor: theme.brandPrimary }]} />
                ) : null}
              </SpringPressable>
            </View>

            {/* Reference Tappable Today's Digest Banner Card */}
            <SpringPressable
              testID="copilot-todays-digest-card"
              accessibilityRole="button"
              accessibilityLabel="Open Today's Digest"
              onPress={() => {
                impactLight();
                setScope('digest');
              }}
              style={[
                styles.digestSummaryCard,
                {
                  backgroundColor: theme.bgBrandSoft,
                  borderColor: theme.brandPrimary,
                },
              ]}
            >
              <View style={styles.flex}>
                <AppText variant="cardTitle" color={theme.textPrimary}>
                  Today&apos;s digest
                </AppText>
                <View style={styles.digestMetricsRow}>
                  <View style={styles.digestMetricItem}>
                    <AppSymbol name="exclamationmark.triangle" size={13} color={theme.warning} />
                    <AppText variant="caption" color={theme.textSecondary} tabular>
                      {`${riskCount} risks`}
                    </AppText>
                  </View>
                  <View style={styles.digestMetricItem}>
                    <AppSymbol name="checkmark.circle" size={13} color={theme.success} />
                    <AppText variant="caption" color={theme.textSecondary} tabular>
                      {`${updateCount} updates`}
                    </AppText>
                  </View>
                  <View style={styles.digestMetricItem}>
                    <AppSymbol name="clock" size={13} color={theme.textSecondary} />
                    <AppText variant="caption" color={theme.textSecondary} tabular>
                      {`${dueTodayCount} due soon`}
                    </AppText>
                  </View>
                </View>
              </View>
              <AppSymbol name="chevron.right" size={16} color={theme.textSecondary} weight="semibold" />
            </SpringPressable>

            {/* Reference Quick Prompt Pills ("Today" + Count + "See all") */}
            <View style={styles.sectionBlock}>
              <View style={styles.rowBetween}>
                <View style={styles.rowCenterGap}>
                  <AppText variant="h3" color={theme.textPrimary}>
                    Today
                  </AppText>
                  <View style={[styles.countPill, { backgroundColor: theme.bgSurfaceAlt }]}>
                    <AppText variant="micro" color={theme.textSecondary} tabular>
                      {String(suggestionChips.length)}
                    </AppText>
                  </View>
                </View>
                <SpringPressable
                  accessibilityRole="button"
                  onPress={() => {
                    impactLight();
                    setScope('digest');
                  }}
                >
                  <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                    See all
                  </AppText>
                </SpringPressable>
              </View>

              <View style={styles.chipWrap}>
                {suggestionChips.map((chip) => (
                  <SpringPressable
                    key={chip.label}
                    testID={`copilot-chip-${chip.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                    accessibilityRole="button"
                    onPress={() => handleSendPrompt(chip.prompt)}
                    style={[
                      styles.suggestionChip,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      {chip.label}
                    </AppText>
                  </SpringPressable>
                ))}
              </View>
            </View>

            {/* Reference Recent Captures & Activity Feed (visible cleanly before/above active chat) */}
            {turns.length === 0 ? (
              <View style={styles.sectionBlock}>
                <View style={styles.rowBetween}>
                  <View style={styles.rowCenterGap}>
                    <AppText variant="h3" color={theme.textPrimary}>
                      Recent activity
                    </AppText>
                    <View style={[styles.countPill, { backgroundColor: theme.bgSurfaceAlt }]}>
                      <AppText variant="micro" color={theme.textSecondary} tabular>
                        {String(receipts.length + digestUpdates.length)}
                      </AppText>
                    </View>
                  </View>
                  <SpringPressable
                    accessibilityRole="button"
                    onPress={() => {
                      impactLight();
                      setScope('history');
                    }}
                  >
                    <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                      See all
                    </AppText>
                  </SpringPressable>
                </View>

                <AppCard padding={6} style={styles.recentFeedCard}>
                  {receipts.length === 0 && digestUpdates.length === 0 ? (
                    <View style={styles.recentRow}>
                      <View style={[styles.recentIconCircle, { backgroundColor: theme.bgSurfaceAlt }]}>
                        <AppSymbol name="mic" size={16} color={theme.textSecondary} />
                      </View>
                      <View style={styles.flex}>
                        <AppText variant="bodySemiBold" numberOfLines={1}>
                          Ready for your first standup or HR ask
                        </AppText>
                        <AppText variant="caption" color={theme.textSecondary}>
                          Write actions preview first with 7-day reversible Undo.
                        </AppText>
                      </View>
                    </View>
                  ) : (
                    <>
                      {receipts.slice(0, 2).map((rec, idx) => (
                        <SpringPressable
                          key={rec.id}
                          accessibilityRole="button"
                          onPress={() => setScope('history')}
                          style={[
                            styles.recentRow,
                            idx > 0
                              ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }
                              : null,
                          ]}
                        >
                          <View style={[styles.recentIconCircle, { backgroundColor: theme.bgSurfaceAlt }]}>
                            <AppSymbol name="sparkles" size={16} color={theme.brandPrimary} />
                          </View>
                          <View style={styles.flex}>
                            <AppText variant="bodySemiBold" numberOfLines={1}>
                              {rec.summary}
                            </AppText>
                            <View style={styles.rowCenterGap}>
                              <View
                                style={[
                                  styles.statusDot,
                                  {
                                    backgroundColor:
                                      rec.status === 'executed' ? theme.success : theme.textMuted,
                                  },
                                ]}
                              />
                              <AppText variant="caption" color={theme.textSecondary}>
                                {`${rec.status === 'executed' ? 'Applied' : 'Reversed'} · ${formatShortDate(rec.createdAt)}`}
                              </AppText>
                            </View>
                          </View>
                        </SpringPressable>
                      ))}
                      {digestUpdates.slice(0, 2).map((upd, idx) => (
                        <SpringPressable
                          key={upd.id}
                          accessibilityRole="button"
                          onPress={() => setScope('digest')}
                          style={[
                            styles.recentRow,
                            receipts.length > 0 || idx > 0
                              ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }
                              : null,
                          ]}
                        >
                          <View style={[styles.recentIconCircle, { backgroundColor: theme.bgSurfaceAlt }]}>
                            <AppSymbol name="mic" size={16} color={theme.textSecondary} />
                          </View>
                          <View style={styles.flex}>
                            <AppText variant="bodySemiBold" numberOfLines={1}>
                              {`"${upd.title}"`}
                            </AppText>
                            <View style={styles.rowCenterGap}>
                              <View
                                style={[
                                  styles.statusDot,
                                  {
                                    backgroundColor:
                                      upd.status === 'done' ? theme.success : theme.warning,
                                  },
                                ]}
                              />
                              <AppText variant="caption" color={theme.textSecondary}>
                                {`${upd.projectName} · ${upd.status.replace(/_/g, ' ')}`}
                              </AppText>
                            </View>
                          </View>
                        </SpringPressable>
                      ))}
                    </>
                  )}
                </AppCard>
              </View>
            ) : null}

            {/* Conversation Stream */}
            {turns.map((turn) => {
              const res = turn.response;
              const preview = res?.preview;
              const balances = res?.data?.balances;
              const payslip = res?.data?.payslip;
              const receipt = res?.receipt;

              return (
                <View key={turn.id} style={styles.turnWrap}>
                  {/* User Bubble */}
                  <View style={[styles.userBubble, { backgroundColor: theme.brandPrimary }]}>
                    <AppText variant="body" color={theme.textOnBrand}>
                      {turn.prompt}
                    </AppText>
                    <AppText variant="micro" color={theme.textOnBrand} style={styles.bubbleTime}>
                      {turn.timestamp}
                    </AppText>
                  </View>

                  {/* Assistant Response Card (Flat AppCard — Zero Nesting) */}
                  <AppCard padding={14} style={styles.cardGap}>
                    <View style={styles.rowBetween}>
                      <View style={styles.rowCenterGap}>
                        <AppSymbol name="sparkles" size={15} color={PeekGlassTokens.cobalt} />
                        <AppText variant="captionSemiBold" color={PeekGlassTokens.cobalt}>
                          HR Super Agent
                        </AppText>
                      </View>
                      {res?.intent ? (
                        <AppBadge
                          label={res.intent.replace(/_/g, ' ').toUpperCase()}
                          tone={res.requiresConfirmation ? 'warning' : 'info'}
                        />
                      ) : null}
                    </View>

                    {turn.pending ? (
                      <AppText variant="body" color={theme.textSecondary}>
                        Checking workspace records...
                      </AppText>
                    ) : turn.error ? (
                      <AppText variant="body" color={theme.danger}>
                        {turn.error}
                      </AppText>
                    ) : res ? (
                      <>
                        <AppText variant="body" color={theme.textPrimary}>
                          {res.reply}
                        </AppText>

                        {/* Leave Balances Structured Breakdown */}
                        {Array.isArray(balances) && balances.length > 0 ? (
                          <View style={styles.structuredList}>
                            {balances.slice(0, 6).map((bal) => (
                              <View
                                key={bal.leaveTypeId}
                                style={[
                                  styles.structuredRow,
                                  { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                                ]}
                              >
                                <View style={styles.flex}>
                                  <AppText variant="bodySemiBold">{bal.leaveTypeName}</AppText>
                                  <AppText variant="caption" color={theme.textSecondary}>
                                    Used {bal.used}d · Pending {bal.pending}d
                                  </AppText>
                                </View>
                                <AppBadge label={`${bal.remaining}d left`} tone="success" />
                              </View>
                            ))}
                          </View>
                        ) : null}

                        {/* Latest Payslip Quick Card */}
                        {payslip ? (
                          <View
                            style={[
                              styles.structuredRow,
                              { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                            ]}
                          >
                            <View style={styles.flex}>
                              <AppText variant="bodySemiBold">
                                Payslip {payslip.periodYear}-{String(payslip.periodMonth).padStart(2, '0')}
                              </AppText>
                              <AppText variant="caption" color={theme.textSecondary}>
                                Gross {formatCurrency(payslip.grossSalary)} · Net {formatCurrency(payslip.netSalary)}
                              </AppText>
                            </View>
                            <SpringPressable
                              accessibilityRole="button"
                              onPress={() =>
                                void handleDownloadPayslipFromCopilot(
                                  payslip.downloadPdfUrl ||
                                    payslip.pdfDownloadUrl ||
                                    `/api/v1/me/payroll/payslips/${payslip.id}/download/pdf`,
                                  `${payslip.periodYear}_${payslip.periodMonth}`
                                )
                              }
                              style={[styles.miniBtn, { backgroundColor: theme.bgInfoSoft }]}
                            >
                              <AppSymbol name="arrow.down.circle" size={16} color={theme.accentInfo} />
                              <AppText variant="captionSemiBold" color={theme.accentInfo}>
                                PDF
                              </AppText>
                            </SpringPressable>
                          </View>
                        ) : null}

                        {/* Dry-Run Preview Card + 1-Tap Confirm */}
                        {res.requiresConfirmation && preview && !turn.confirmed && !turn.cancelled ? (
                          <View
                            testID={`copilot-preview-${turn.id}`}
                            style={[
                              styles.previewBox,
                              {
                                backgroundColor: theme.bgWarningSoft,
                                borderColor: theme.warning,
                              },
                            ]}
                          >
                            <View style={styles.rowBetween}>
                              <AppText variant="captionSemiBold" color={theme.warning}>
                                DRY-RUN PREVIEW
                              </AppText>
                              <AppBadge
                                label={`${preview.reversibleWindowDays ?? 7}-Day Undo`}
                                tone="info"
                              />
                            </View>

                            {preview.action === 'apply_leave' ? (
                              <View style={styles.previewMeta}>
                                <AppText variant="bodySemiBold">
                                  {preview.leaveTypeName || 'Leave'} · {preview.days ?? 1} day(s)
                                </AppText>
                                <AppText variant="caption" color={theme.textSecondary}>
                                  {preview.startDate} to {preview.endDate}
                                  {preview.projectedBalanceAfter !== null &&
                                  preview.projectedBalanceAfter !== undefined
                                    ? ` · Projected balance: ${preview.projectedBalanceAfter}d`
                                    : ''}
                                </AppText>
                              </View>
                            ) : (
                              <View style={styles.previewMeta}>
                                <AppText variant="bodySemiBold">
                                  {preview.subject || 'Support Ticket'}
                                </AppText>
                                <AppText variant="caption" color={theme.textSecondary}>
                                  {preview.category || 'HR Policies'} · Priority:{' '}
                                  {String(preview.priority || 'medium').toUpperCase()}
                                </AppText>
                              </View>
                            )}

                            {Array.isArray(preview.warnings) && preview.warnings.length > 0 ? (
                              <AppText variant="caption" color={theme.danger}>
                                {preview.warnings.join(' · ')}
                              </AppText>
                            ) : null}

                            <View style={styles.twoCol}>
                              <AppButton
                                testID={`copilot-confirm-${turn.id}`}
                                label={confirmingTurnId === turn.id ? 'Confirming...' : 'Confirm'}
                                variant="success"
                                loading={confirmingTurnId === turn.id}
                                onPress={() =>
                                  confirmExecuteMutation.mutate({
                                    turnId: turn.id,
                                    prompt: turn.prompt,
                                  })
                                }
                                icon={
                                  <AppSymbol
                                    name="checkmark"
                                    size={15}
                                    color={theme.textOnBrand}
                                    weight="semibold"
                                  />
                                }
                                style={styles.flex}
                              />
                              <AppButton
                                label="Cancel"
                                variant="outline"
                                onPress={() =>
                                  setTurns((prev) =>
                                    prev.map((t) =>
                                      t.id === turn.id ? { ...t, cancelled: true } : t
                                    )
                                  )
                                }
                                style={styles.flex}
                              />
                            </View>
                          </View>
                        ) : null}

                        {turn.cancelled ? (
                          <AppText variant="caption" color={theme.textMuted}>
                            Preview cancelled. No changes were saved.
                          </AppText>
                        ) : null}

                        {/* Executed Receipt with Inline Undo */}
                        {receipt ? (
                          <View
                            style={[
                              styles.structuredRow,
                              { backgroundColor: theme.bgSuccessSoft, borderColor: theme.success },
                            ]}
                          >
                            <View style={styles.flex}>
                              <AppText variant="captionSemiBold" color={theme.success}>
                                Executed · Reversible until {formatShortDate(receipt.reversibleUntil)}
                              </AppText>
                              <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                                {receipt.summary}
                              </AppText>
                            </View>
                            {receipt.status === 'executed' ? (
                              <SpringPressable
                                accessibilityRole="button"
                                disabled={undoingActionId === receipt.id}
                                onPress={() => undoMutation.mutate(receipt.id)}
                                style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                              >
                                <AppSymbol name="arrow.uturn.backward" size={14} color={theme.danger} />
                                <AppText variant="captionSemiBold" color={theme.danger}>
                                  Undo
                                </AppText>
                              </SpringPressable>
                            ) : null}
                          </View>
                        ) : null}
                      </>
                    ) : null}
                  </AppCard>
                </View>
              );
            })}
          </LiquidScrollView>

          {/* Single Unified Bottom Floating Composer (Reference Project/AI — Main.png) */}
          <View style={styles.floatingComposerHost}>
            <VoiceTeammateComposer
              autoFocusCapture={capture === 'voice'}
              asking={queryMutation.isPending}
              onAskCopilot={(prompt) => handleSendPrompt(prompt)}
              onApplied={() => {
                void queryClient.invalidateQueries({ queryKey: ['ai-daily-digest'] });
                void queryClient.invalidateQueries({ queryKey: ['mobile-projects'] });
              }}
            />
          </View>
        </>
      ) : scope === 'digest' ? (
        /* ── DAILY DIGEST & RISK TRIAGE ── */
        <LiquidScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.scrollHistory}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={digestQuery.isRefetching}
              onRefresh={() => void digestQuery.refetch()}
            />
          }
        >
          <DailyDigestView
            digest={digestQuery.data}
            loading={digestQuery.isLoading}
            onRefresh={() => void digestQuery.refetch()}
            onSelectRisk={(risk) => setSelectedDigestRisk(risk)}
          />
        </LiquidScrollView>
      ) : (
        /* ── 7-DAY REVERSIBLE UNDO HISTORY LEDGER ── */
        <LiquidScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.scrollHistory}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={actionsQuery.isRefetching}
              onRefresh={() => void actionsQuery.refetch()}
            />
          }
        >
          {actionsQuery.isLoading ? (
            <ApprovalCardSkeleton count={3} />
          ) : actionsQuery.isError ? (
            <ErrorState
              message="Unable to load 7-day Copilot action ledger."
              onRetry={() => void actionsQuery.refetch()}
            />
          ) : receipts.length === 0 ? (
            <EmptyState
              illustration="assignments"
              title="No Executed Copilot Actions"
              message="Write actions executed via HR Super Agent appear here with 1-tap 7-day Undo."
              actionLabel="Ask Copilot"
              onAction={() => setScope('assistant')}
            />
          ) : (
            receipts.map((item: CopilotActionReceipt) => {
              const canUndo =
                item.status === 'executed' &&
                new Date(item.reversibleUntil).getTime() > Date.now();
              return (
                <AppCard key={item.id} padding={14} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <View style={styles.rowCenterGap}>
                      <AppBadge label={item.channel.toUpperCase()} tone="info" />
                      <AppBadge
                        label={item.status.toUpperCase()}
                        tone={item.status === 'undone' ? 'neutral' : statusTone(item.status)}
                      />
                    </View>
                    <AppText variant="micro" color={theme.textMuted}>
                      {formatShortDate(item.createdAt)}
                    </AppText>
                  </View>

                  <AppText variant="bodySemiBold">{item.summary}</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {item.entityType} ·{' '}
                    {item.status === 'undone'
                      ? `Reversed on ${formatShortDate(item.undoneAt)}`
                      : `Reversible until ${formatShortDate(item.reversibleUntil)}`}
                  </AppText>

                  {canUndo ? (
                    <AppButton
                      testID={`copilot-undo-${item.id}`}
                      label={undoingActionId === item.id ? 'Reversing Action...' : 'Undo Action'}
                      variant="danger"
                      loading={undoingActionId === item.id}
                      onPress={() => undoMutation.mutate(item.id)}
                      icon={
                        <AppSymbol
                          name="arrow.uturn.backward"
                          size={16}
                          color={theme.textOnBrand}
                          weight="semibold"
                        />
                      }
                    />
                  ) : null}
                </AppCard>
              );
            })
          )}
        </LiquidScrollView>
      )}
      <RiskDetailAndTriageModal
        risk={selectedDigestRisk}
        visible={Boolean(selectedDigestRisk)}
        onClose={() => setSelectedDigestRisk(null)}
        onTriaged={() => {
          void queryClient.invalidateQueries({ queryKey: ['ai-daily-digest'] });
          void queryClient.invalidateQueries({ queryKey: ['mobile-projects'] });
        }}
      />
      <LiquidGlassBackdrop />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topControls: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 10,
  },
  scrollAssistant: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
    gap: 16,
  },
  aiHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  aiOrbHero: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 5,
  },
  aiOrbHeroInner: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  historyDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  digestSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  digestMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 6,
  },
  digestMetricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sectionBlock: {
    gap: 10,
  },
  countPill: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentFeedCard: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  recentIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  floatingComposerHost: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 14,
  },
  scrollHistory: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 112,
    gap: 12,
  },
  cardGap: { gap: 10 },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroBadge: {
    width: 44,
    height: 44,
    borderRadius: concentricRadius(Radius.xl, 16),
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestionChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  turnWrap: {
    gap: 8,
  },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '86%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    gap: 4,
  },
  bubbleTime: {
    opacity: 0.78,
    alignSelf: 'flex-end',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowCenterGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  structuredList: {
    gap: 8,
  },
  structuredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  previewBox: {
    padding: 12,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: 1,
    gap: 10,
  },
  previewMeta: {
    gap: 3,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  miniBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
