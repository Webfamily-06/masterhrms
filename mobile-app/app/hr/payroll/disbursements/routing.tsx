import React, { useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  CutoffClockSvg,
  type CutoffRailWindow,
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  getStatutoryLabels,
  HatchedBar,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MotionPresence,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { SkeletonCrossfade, WidgetChartSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

const HOLD_WINDOWS = ['09:00', '10:00', '12:00', '14:30', '16:00'] as const;
const INSTANT_LIMITS = [100000, 200000, 500000, 1000000] as const;

export default function DisbursementSmartRoutingScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const lastNoticeRef = useRef<{ tone: 'success' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;
  const [selectedRailInfo, setSelectedRailInfo] = useState<string | null>(null);

  const rulesQuery = useQuery({
    queryKey: ['paydesk-routing-rules'],
    queryFn: () => paydeskApi.getRoutingRules(),
    staleTime: 15_000,
  });

  const previewQuery = useQuery({
    queryKey: ['paydesk-routing-preview'],
    queryFn: () => paydeskApi.previewRouting({}),
    staleTime: 15_000,
  });

  const updateMutation = useMutation({
    mutationFn: (patch: Record<string, unknown>) => paydeskApi.updateRoutingRules(patch),
    onSuccess: async () => {
      notifySuccess();
      setNotice({ tone: 'success', text: 'Smart routing rules saved and fee savings refreshed.' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['paydesk-routing-rules'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-routing-preview'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-disbursement-overview'] }),
      ]);
    },
    onError: (err: unknown) => {
      notifyError();
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to update routing rules.',
      });
    },
  });

  const rule = (rulesQuery.data || {}) as Record<string, unknown>;
  const preview = (previewQuery.data || {}) as Record<string, unknown>;
  const currency = asStr(rule.currency ?? preview.currency, 'INR');
  const statutory = getStatutoryLabels(asStr(rule.countryCode, 'IN'));

  const autoPickCheapest = Boolean(rule.autoPickCheapest);
  const fallbackToSameDay = rule.fallbackToSameDay !== false;
  const instantRailLimit = asNum(rule.instantRailLimit, 500000);
  const instantFee = asNum(rule.instantFee, 5);
  const sameDayFee = asNum(rule.sameDayFee, 2.5);
  const nextDayFee = asNum(rule.nextDayFee, 0);
  const holdUntilTime = asStr(rule.holdUntilTime, '10:00');

  const estimatedSavings = asNum(preview.estimatedSavings, 0);
  const totalFees = asNum(preview.totalFees, 0);
  const totalBeneficiaries = asNum(preview.totalBeneficiaries, 0);
  const totalAmount = asNum(preview.totalAmount, 0);
  const maxFee = Math.max(instantFee, sameDayFee, nextDayFee, 1);

  const previewRails = useMemo(() => {
    const raw = Array.isArray(preview.rails)
      ? (preview.rails as Array<Record<string, unknown>>)
      : [];
    return raw.map((r, idx) => ({
      rail: asStr(r.rail, `Rail ${idx + 1}`),
      count: asNum(r.count, 0),
      amount: asNum(r.amount, 0),
      fees: asNum(r.fees, 0),
    }));
  }, [preview.rails]);

  const cutoffRails = useMemo<CutoffRailWindow[]>(
    () => [
      {
        id: 'instant',
        name: statutory.paymentRails.instant.split(' ')[0] || 'Instant',
        railType: 'instant',
        startHour: 6,
        cutoffHour: 18,
        settlementLabel: '24/7 real-time (< 30s)',
        feeLabel: `${formatCurrency(instantFee, currency)} / txn`,
        recommended: !autoPickCheapest,
      },
      {
        id: 'same_day',
        name: statutory.paymentRails.sameDay.split(' ')[0] || 'Same-day',
        railType: 'same_day',
        startHour: 6,
        cutoffHour: 15.5,
        settlementLabel: 'Same business day clearing',
        feeLabel: `${formatCurrency(sameDayFee, currency)} / txn`,
      },
      {
        id: 'next_day',
        name: statutory.paymentRails.nextDay.split(' ')[0] || 'Batch',
        railType: 'next_day',
        startHour: 6,
        cutoffHour: 17,
        settlementLabel: 'Zero-fee batch settlement',
        feeLabel: `${formatCurrency(nextDayFee, currency)} / txn`,
        recommended: autoPickCheapest,
      },
    ],
    [autoPickCheapest, currency, instantFee, nextDayFee, sameDayFee, statutory.paymentRails]
  );

  const isLoading = rulesQuery.isLoading && previewQuery.isLoading;

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Smart Routing',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={rulesQuery.isRefetching || previewQuery.isRefetching}
            onRefresh={() => {
              void rulesQuery.refetch();
              void previewQuery.refetch();
            }}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={lastNoticeRef.current.tone === 'success' ? 'success' : 'danger'}
              message={lastNoticeRef.current.text}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={isLoading} skeleton={<WidgetChartSkeleton />}>
          {rulesQuery.isError ? (
            <ErrorState
              message={
                rulesQuery.error instanceof Error
                  ? rulesQuery.error.message
                  : 'Unable to load smart routing rules.'
              }
              onRetry={() => void rulesQuery.refetch()}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Fee Savings Hero Card */}
              <StaggerReveal index={0}>
                <PaydeskSectionCard
                  title="Smart Fee Optimizer"
                  subtitle="Projected savings vs. routing every transfer over Instant rail"
                  icon="bolt"
                  statusPill={{
                    label: autoPickCheapest ? 'OPTIMIZED' : 'SPEED FIRST',
                    tone: autoPickCheapest ? 'ready' : 'pending',
                  }}
                >
                  <View style={styles.kpiRow}>
                    <PaydeskKpiTile
                      label="Est. Savings"
                      value={formatCurrency(estimatedSavings, currency)}
                      subtitle={`${totalBeneficiaries} beneficiaries modeled`}
                      icon="chart.line.downtrend"
                      iconTone="ready"
                    />
                    <PaydeskKpiTile
                      label="Est. Rail Fees"
                      value={formatCurrency(totalFees, currency)}
                      subtitle={`Batch ${formatCompactCurrency(totalAmount, currency)}`}
                      icon="banknote"
                      iconTone="pending"
                    />
                  </View>

                  <ExplainabilityNote
                    tone="success"
                    message={
                      selectedRailInfo ||
                      (autoPickCheapest
                        ? 'Auto-pick cheapest rail routes standard transfers over zero-fee NEFT while preserving same-day fallback.'
                        : `Instant rail handles transfers up to ${formatCompactCurrency(instantRailLimit, currency)} with high-value RTGS routing above threshold.`)
                    }
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Bank Cut-Off Clock */}
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="Bank Cut-Off Clock"
                  subtitle="Tap a rail row to inspect clearing window and transaction cost"
                  icon="clock"
                >
                  <CutoffClockSvg
                    rails={cutoffRails}
                    onSelectRail={(r) =>
                      setSelectedRailInfo(
                        `${r.name}: ${r.settlementLabel} (${r.feeLabel || 'standard'}).`
                      )
                    }
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Fee Comparison Hatched Bars */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Rail Fee Comparison"
                  subtitle="Unit transaction fee & routed beneficiary split"
                  icon="chart.bar"
                >
                  {[
                    {
                      key: 'instant',
                      label: statutory.paymentRails.instant,
                      fee: instantFee,
                      tone: 'amber' as const,
                      split: previewRails.find((r) => r.rail === 'IMPS'),
                    },
                    {
                      key: 'same_day',
                      label: statutory.paymentRails.sameDay,
                      fee: sameDayFee,
                      tone: 'primary' as const,
                      split: previewRails.find((r) => r.rail === 'RTGS'),
                    },
                    {
                      key: 'next_day',
                      label: statutory.paymentRails.nextDay,
                      fee: nextDayFee,
                      tone: 'success' as const,
                      split: previewRails.find((r) => r.rail === 'NEFT'),
                    },
                  ].map((item) => (
                    <View key={item.key} style={styles.feeRowBlock}>
                      <View style={styles.feeTopRow}>
                        <AppText variant="bodySemiBold" color={theme.textPrimary}>
                          {item.label}
                        </AppText>
                        <View style={styles.feeRight}>
                          {item.split && item.split.count > 0 ? (
                            <PaydeskStatusPill
                              label={`${item.split.count} txns`}
                              tone="neutral"
                              showDot={false}
                            />
                          ) : null}
                          <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                            {formatCurrency(item.fee, currency)} / txn
                          </AppText>
                        </View>
                      </View>
                      <HatchedBar
                        value={Math.max(item.fee, 0.25)}
                        max={maxFee}
                        tone={item.tone}
                        height={9}
                      />
                    </View>
                  ))}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Routing Rule Switches */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Routing Policies"
                  subtitle="Persisted instantly for upcoming disbursement batches"
                  icon="slider.horizontal.3"
                  noPadding
                >
                  <PaydeskSettingRow
                    title="Auto-Pick Cheapest Rail"
                    subtitle="Automatically select lowest-fee clearing rail before cut-off"
                    icon="bolt"
                    iconTone="ready"
                    value={autoPickCheapest}
                    disabled={updateMutation.isPending}
                    onValueChange={(next) => updateMutation.mutate({ autoPickCheapest: next })}
                  />
                  <PaydeskSettingRow
                    title="Fallback to Same-Day Rail"
                    subtitle="Automatically reroute failed instant transfers to same-day clearing"
                    icon="arrow.triangle.2.circlepath"
                    iconTone="pending"
                    value={fallbackToSameDay}
                    disabled={updateMutation.isPending}
                    onValueChange={(next) => updateMutation.mutate({ fallbackToSameDay: next })}
                    showSeparator
                  />

                  {/* Hold Until Time Picker */}
                  <View style={styles.policyPickerBlock}>
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      Hold Batch Release Until
                    </AppText>
                    <View style={styles.chipRow}>
                      {HOLD_WINDOWS.map((timeStr) => {
                        const active = holdUntilTime === timeStr;
                        return (
                          <SpringPressable
                            key={timeStr}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            disabled={updateMutation.isPending}
                            onPress={() => updateMutation.mutate({ holdUntilTime: timeStr })}
                            style={[
                              styles.choiceChip,
                              {
                                backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                                borderColor: active ? theme.brandPrimary : theme.border,
                              },
                            ]}
                          >
                            <AppText
                              variant="captionSemiBold"
                              color={active ? theme.textOnBrand : theme.textSecondary}
                              tabular
                            >
                              {timeStr}
                            </AppText>
                          </SpringPressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

                  {/* Instant Rail Cap */}
                  <View style={styles.policyPickerBlock}>
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      Instant Rail Per-Transfer Cap
                    </AppText>
                    <View style={styles.chipRow}>
                      {INSTANT_LIMITS.map((cap) => {
                        const active = Math.abs(instantRailLimit - cap) < 1;
                        return (
                          <SpringPressable
                            key={cap}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            disabled={updateMutation.isPending}
                            onPress={() => updateMutation.mutate({ instantRailLimit: cap })}
                            style={[
                              styles.choiceChip,
                              {
                                backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                                borderColor: active ? theme.brandPrimary : theme.border,
                              },
                            ]}
                          >
                            <AppText
                              variant="captionSemiBold"
                              color={active ? theme.textOnBrand : theme.textSecondary}
                              tabular
                            >
                              {formatCompactCurrency(cap, currency)}
                            </AppText>
                          </SpringPressable>
                        );
                      })}
                    </View>
                  </View>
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
  feeRowBlock: {
    gap: 6,
  },
  feeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  feeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  policyPickerBlock: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    gap: 10,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
});
