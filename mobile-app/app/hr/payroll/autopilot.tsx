import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusPill,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ExcelFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MotionPresence,
  RollingNumber,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

type AutopilotRuleKey =
  | 'autoSyncAttendance'
  | 'autoApplyTaxTables'
  | 'autoVerifyBanks'
  | 'autoPriceOvertime'
  | 'autoAttachReimbursements'
  | 'autoProrateJoinersLeavers'
  | 'autoDraftJournal';

interface AutopilotRuleSpec {
  key: AutopilotRuleKey;
  title: string;
  subtitle: string;
  icon: AppSymbolName;
  iconTone: PaydeskStatusTone;
  etaOffsetMin: number;
  scheduleLabel: string;
}

const AUTOPILOT_RULES: AutopilotRuleSpec[] = [
  {
    key: 'autoSyncAttendance',
    title: 'Sync Attendance & LOP',
    subtitle: 'Import biometric punches, shift logs & unpaid leave deductions',
    icon: 'clock',
    iconTone: 'pending',
    etaOffsetMin: 0,
    scheduleLabel: 'Step 1 · Attendance',
  },
  {
    key: 'autoApplyTaxTables',
    title: 'Apply Statutory Tax Tables',
    subtitle: 'Validate published TDS, EPF, ESIC, PT & LWF slabs automatically',
    icon: 'shield.checkmark',
    iconTone: 'ready',
    etaOffsetMin: 5,
    scheduleLabel: 'Step 2 · Tax & Statutory',
  },
  {
    key: 'autoVerifyBanks',
    title: 'Verify Employee Bank Accounts',
    subtitle: 'Flag missing IFSC codes, invalid accounts & unverified payouts',
    icon: 'building',
    iconTone: 'warning',
    etaOffsetMin: 10,
    scheduleLabel: 'Step 3 · Bank Checks',
  },
  {
    key: 'autoPriceOvertime',
    title: 'Price Approved Overtime',
    subtitle: 'Convert approved overtime hours using active shift multipliers',
    icon: 'timer',
    iconTone: 'pending',
    etaOffsetMin: 15,
    scheduleLabel: 'Step 4 · Overtime Pricing',
  },
  {
    key: 'autoAttachReimbursements',
    title: 'Attach Approved Reimbursements',
    subtitle: 'Pull finance-approved expense claims queued for salary payout',
    icon: 'receipt',
    iconTone: 'ready',
    etaOffsetMin: 20,
    scheduleLabel: 'Step 5 · Expense Claims',
  },
  {
    key: 'autoProrateJoinersLeavers',
    title: 'Prorate Joiners & Leavers',
    subtitle: 'Compute calendar proration for mid-month joiners and exits',
    icon: 'person.badge.plus',
    iconTone: 'pending',
    etaOffsetMin: 25,
    scheduleLabel: 'Step 6 · Proration',
  },
  {
    key: 'autoDraftJournal',
    title: 'Draft Balanced GL Journal',
    subtitle: 'Prepare double-entry debit/credit vouchers across cost centers',
    icon: 'tablecells',
    iconTone: 'neutral',
    etaOffsetMin: 30,
    scheduleLabel: 'Step 7 · GL Journal Draft',
  },
];

function formatExecutedTime(value: unknown): string {
  const raw = asStr(value);
  if (!raw) return 'Just now';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.toISOString().slice(5, 10)} · ${hh}:${mm}`;
}

function logTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'completed' || s === 'passed' || s === 'ok') return 'ready';
  if (s === 'warning' || s === 'flagged') return 'warning';
  if (s === 'failed' || s === 'error') return 'blocked';
  return 'pending';
}

function formatHourSlot(hour: number, addMins: number): string {
  const totalMins = (hour * 60 + addMins) % (24 * 60);
  const hh = Math.floor(totalMins / 60);
  const mm = totalMins % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} UTC`;
}

export default function PayrollAutopilotScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [optimisticConfig, setOptimisticConfig] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );
  const lastNoticeRef = useRef<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;
  const [runBtnState, setRunBtnState] = useState<MorphButtonState>('idle');
  const runTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (runTimerRef.current) clearTimeout(runTimerRef.current);
    };
  }, []);

  const autopilotQuery = useQuery({
    queryKey: ['paydesk-autopilot'],
    queryFn: () => paydeskApi.getAutopilot(),
    staleTime: 20_000,
  });

  const updateMutation = useMutation({
    mutationFn: (patch: Record<string, unknown>) => paydeskApi.updateAutopilot(patch),
    onSuccess: async () => {
      notifySuccess();
      setOptimisticConfig({});
      await queryClient.invalidateQueries({ queryKey: ['paydesk-autopilot'] });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-payroll-home'] });
    },
    onError: (err: unknown) => {
      notifyError();
      setOptimisticConfig({});
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to save autopilot setting.',
      });
    },
  });

  const runNowMutation = useMutation({
    mutationFn: () => paydeskApi.runAutopilotNow(),
    onMutate: () => {
      if (runTimerRef.current) clearTimeout(runTimerRef.current);
      setRunBtnState('loading');
    },
    onSuccess: async (res) => {
      const completedCount = asNum(res.completedCount, 0);
      const warningCount = asNum(res.warningCount, 0);
      const savedMin = asNum(res.totalSavedMinutes, 0);
      setRunBtnState('success');
      runTimerRef.current = setTimeout(() => setRunBtnState('idle'), 2200);
      setNotice({
        tone: warningCount > 0 ? 'warning' : 'success',
        text: `Autopilot check finished: ${completedCount} passed${warningCount > 0 ? `, ${warningCount} warning${warningCount === 1 ? '' : 's'}` : ''} · +${savedMin} mins saved.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-autopilot'] });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-payroll-home'] });
    },
    onError: (err: unknown) => {
      setRunBtnState('error');
      runTimerRef.current = setTimeout(() => setRunBtnState('idle'), 2600);
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to run autopilot check right now.',
      });
    },
  });

  const data = (autopilotQuery.data || {}) as Record<string, unknown>;
  const serverConfig = (data.config as Record<string, unknown> | undefined) || {};
  const logs = useMemo(
    () => (Array.isArray(data.logs) ? (data.logs as Array<Record<string, unknown>>) : []),
    [data.logs]
  );

  const getBool = (key: string, fallback = true): boolean => {
    if (key in optimisticConfig) return optimisticConfig[key];
    if (typeof serverConfig[key] === 'boolean') return serverConfig[key] as boolean;
    return fallback;
  };

  const masterEnabled = getBool('enabled', false);
  const scheduleHour = asNum(serverConfig.scheduleHour, 6);
  const varianceThreshold = asNum(serverConfig.variancePauseThresholdPct, 15);
  const totalSavedMinutes = asNum(data.totalSavedMinutes, 0);
  const hoursSaved = (totalSavedMinutes / 60).toFixed(1);

  const enabledRuleCount = AUTOPILOT_RULES.reduce(
    (acc, rule) => acc + (getBool(rule.key, true) ? 1 : 0),
    0
  );
  const autoPreparedPct = Math.round((enabledRuleCount / AUTOPILOT_RULES.length) * 100);

  const handleToggle = (key: string, next: boolean) => {
    setNotice(null);
    setOptimisticConfig((prev) => ({ ...prev, [key]: next }));
    updateMutation.mutate({ [key]: next });
  };

  const upcomingSteps = useMemo(
    () =>
      AUTOPILOT_RULES.map((rule) => ({
        ...rule,
        active: getBool(rule.key, true),
        timeLabel: formatHourSlot(scheduleHour, rule.etaOffsetMin),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheduleHour, serverConfig, optimisticConfig]
  );

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Payroll Autopilot', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={autopilotQuery.isRefetching}
            onRefresh={() => void autopilotQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <SkeletonCrossfade isLoading={autopilotQuery.isLoading} skeleton={<PayrollSkeleton />}>
          {autopilotQuery.isError ? (
            <ErrorState
              message="Unable to load Payroll Autopilot configuration."
              onRetry={() => void autopilotQuery.refetch()}
            />
          ) : (
            <View style={styles.contentStack}>
              <MotionPresence visible={Boolean(notice)}>
                {lastNoticeRef.current ? (
                  <ExplainabilityNote
                    tone={lastNoticeRef.current.tone}
                    message={lastNoticeRef.current.text}
                    actionLabel="Dismiss"
                    onActionPress={() => setNotice(null)}
                  />
                ) : null}
              </MotionPresence>

              {/* Auto-Prepared Hero Card */}
              <StaggerReveal index={0}>
                <PaydeskSectionCard
                  title="Auto-Prepared Payroll"
                  subtitle={`Runs daily at ${formatHourSlot(scheduleHour, 0)} · Pause guardrail ±${varianceThreshold}%`}
                  icon="bolt"
                  statusPill={{
                    label: masterEnabled ? 'ACTIVE' : 'PAUSED',
                    tone: masterEnabled ? 'ready' : 'neutral',
                    pulse: masterEnabled,
                  }}
                >
                  <View style={styles.heroTopRow}>
                    <View style={styles.heroPctWrap}>
                      <RollingNumber
                        formatted={`${autoPreparedPct}%`}
                        variant="display"
                        color={theme.textPrimary}
                      />
                      <AppText variant="caption" color={theme.textSecondary}>
                        {enabledRuleCount} of {AUTOPILOT_RULES.length} pre-run checks automated
                      </AppText>
                    </View>

                    <PaydeskStatusPill
                      icon="clock"
                      size="md"
                      tone={totalSavedMinutes > 0 ? 'ready' : 'pending'}
                      label={`${hoursSaved}h saved`}
                    />
                  </View>

                  <HatchedBar
                    value={autoPreparedPct}
                    max={100}
                    tone={
                      autoPreparedPct >= 80
                        ? 'success'
                        : autoPreparedPct >= 50
                          ? 'primary'
                          : 'amber'
                    }
                    height={10}
                    accessibilityLabel={`Auto-prepared ${autoPreparedPct} percent`}
                  />

                  <View style={[styles.masterToggleBox, { borderColor: theme.borderSubtle }]}>
                    <PaydeskSettingRow
                      title="Enable Payroll Autopilot"
                      subtitle="Run pre-cycle verification automatically before cutoff"
                      icon="bolt"
                      iconTone={masterEnabled ? 'ready' : 'neutral'}
                      value={masterEnabled}
                      disabled={updateMutation.isPending}
                      onValueChange={(next) => handleToggle('enabled', next)}
                      showSeparator={false}
                    />
                  </View>

                  <MorphActionButton
                    state={runBtnState}
                    idleLabel="Run Autopilot Check"
                    loadingLabel="Running Checks…"
                    successLabel="Checks Passed"
                    errorLabel="Retry Checks"
                    icon="bolt"
                    onPress={() => {
                      setNotice(null);
                      runNowMutation.mutate();
                    }}
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Hours Saved + Guardrail KPIs */}
              <StaggerReveal index={1}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Hours Saved"
                    value={`${hoursSaved} hrs`}
                    subtitle={`${totalSavedMinutes} mins total`}
                    icon="timer"
                    iconTone="ready"
                    progress={Math.min(100, Math.round((totalSavedMinutes / 240) * 100))}
                    progressTone="success"
                  />
                  <PaydeskKpiTile
                    label="Checks Logged"
                    value={String(logs.length)}
                    subtitle={`±${varianceThreshold}% pause limit`}
                    icon="shield.checkmark"
                    iconTone="pending"
                    progress={autoPreparedPct}
                    progressTone="primary"
                  />
                </View>
              </StaggerReveal>

              {/* Today's Automation Log */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Today's Automation Log"
                  subtitle="Live execution trail from recent pre-run checks"
                  icon="checklist"
                  statusPill={{
                    label: `${logs.length} runs`,
                    tone: logs.length > 0 ? 'ready' : 'neutral',
                  }}
                  noPadding={logs.length > 0}
                >
                  {logs.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="audit-logs"
                      title="No Automation Logs Yet"
                      message="Trigger an instant Autopilot Check to validate attendance, banks, and tax rules."
                      actionLabel="Run Check Now"
                      onAction={() => runNowMutation.mutate()}
                    />
                  ) : (
                    logs.slice(0, 12).map((log, idx) => {
                      const status = asStr(log.status, 'completed');
                      const savedMin = asNum(log.savedMinutes, 0);
                      const tone = logTone(status);
                      return (
                        <PaydeskDetailRow
                          key={asStr(log.id) || String(idx)}
                          title={asStr(log.title, 'Autopilot Check')}
                          subtitle={`${asStr(log.detail, 'Automated check completed')} · ${formatExecutedTime(log.executedAt)}`}
                          icon={
                            tone === 'ready'
                              ? 'checkmark.circle'
                              : tone === 'warning'
                                ? 'exclamationmark.triangle'
                                : 'exclamationmark.circle'
                          }
                          iconTone={tone}
                          value={savedMin > 0 ? `+${savedMin}m` : undefined}
                          valueTone="ready"
                          statusPill={{ label: status.toUpperCase(), tone }}
                          showSeparator={idx < Math.min(logs.length, 12) - 1}
                        />
                      );
                    })
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* What Runs Next Timeline */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="What Runs Next"
                  subtitle={`Next scheduled window: ${formatHourSlot(scheduleHour, 0)}`}
                  icon="calendar.badge.clock"
                >
                  <View style={styles.timelineList}>
                    {upcomingSteps.map((step, idx) => {
                      const isLast = idx === upcomingSteps.length - 1;
                      return (
                        <View key={step.key} style={styles.timelineRow}>
                          <View style={styles.timelineRail}>
                            <View
                              style={[
                                styles.timelineDot,
                                {
                                  backgroundColor: step.active ? theme.success : theme.bgSurfaceAlt,
                                  borderColor: step.active ? theme.success : theme.border,
                                },
                              ]}
                            />
                            {!isLast ? (
                              <View
                                style={[
                                  styles.timelineConnector,
                                  {
                                    backgroundColor: step.active
                                      ? theme.border
                                      : theme.borderSubtle,
                                  },
                                ]}
                              />
                            ) : null}
                          </View>

                          <View style={styles.timelineBody}>
                            <View style={styles.timelineHead}>
                              <AppText
                                variant="bodySemiBold"
                                color={step.active ? theme.textPrimary : theme.textMuted}
                                numberOfLines={1}
                                style={styles.flexShrink}
                              >
                                {step.title}
                              </AppText>
                              <AppText variant="micro" color={theme.textMuted} tabular>
                                {step.timeLabel}
                              </AppText>
                            </View>
                            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                              {step.active ? step.scheduleLabel : 'Paused — toggle below to include'}
                            </AppText>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* 7 Automation Toggle Switches */}
              <StaggerReveal index={4}>
                <PaydeskSectionCard
                  title="Automation Rules"
                  subtitle="Choose which steps Paydesk prepares automatically"
                  icon="slider.horizontal.3"
                  noPadding
                >
                  {AUTOPILOT_RULES.map((rule, idx) => (
                    <PaydeskSettingRow
                      key={rule.key}
                      title={rule.title}
                      subtitle={rule.subtitle}
                      icon={rule.key === 'autoDraftJournal' ? undefined : rule.icon}
                      iconNode={
                        rule.key === 'autoDraftJournal' ? <ExcelFileIcon size={18} /> : undefined
                      }
                      iconTone={rule.iconTone}
                      value={getBool(rule.key, true)}
                      disabled={updateMutation.isPending}
                      onValueChange={(next) => handleToggle(rule.key, next)}
                      showSeparator={idx < AUTOPILOT_RULES.length - 1}
                    />
                  ))}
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
  scroll: {
    padding: Spacing.lg,
    paddingBottom: 36,
    gap: Spacing.md,
  },
  contentStack: {
    gap: Spacing.md,
  },
  flexShrink: {
    flexShrink: 1,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  heroPctWrap: {
    gap: 2,
    flexShrink: 1,
  },
  masterToggleBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timelineList: {
    gap: 0,
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 12,
    minHeight: 46,
  },
  timelineRail: {
    width: 14,
    alignItems: 'center',
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    marginTop: 5,
  },
  timelineConnector: {
    width: 1.5,
    flex: 1,
    marginVertical: 3,
    borderRadius: Radius.full,
  },
  timelineBody: {
    flex: 1,
    minWidth: 0,
    paddingBottom: 12,
    gap: 2,
  },
  timelineHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
