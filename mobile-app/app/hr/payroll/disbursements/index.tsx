import React, { useMemo } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  formatCompactCurrency,
  formatCurrency,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusDot,
  PaydeskStatusPill,
  type PaydeskStatusTone,
  PayRunStagePillBar,
  type PayRunStageKey,
  type SankeyDestination,
  type SankeyFundingAccount,
  SankeySummarySvg,
} from '@/components/payroll-ui';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  RollingNumber,
  SharedElementSource,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { SkeletonCrossfade, WidgetChartSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';

function batchTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s.includes('settled') || s.includes('paid') || s.includes('complet')) return 'ready';
  if (s.includes('process') || s.includes('initiat') || s.includes('sent')) return 'pending';
  if (s.includes('fail') || s.includes('reject')) return 'blocked';
  return 'warning';
}

function mapSankeyStatus(status: string): SankeyDestination['status'] {
  const s = status.toLowerCase();
  if (s.includes('settled') || s.includes('paid') || s.includes('complet')) return 'settled';
  if (s.includes('process') || s.includes('initiat')) return 'processing';
  if (s.includes('fail') || s.includes('warn')) return 'warning';
  return 'ready';
}

export default function BulkDisbursementScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ runId?: string }>();
  const runId = Array.isArray(params.runId) ? params.runId[0] : params.runId;

  const overviewQuery = useQuery({
    queryKey: ['paydesk-disbursement-overview', runId || 'latest'],
    queryFn: () => paydeskApi.getDisbursementOverview(runId),
    staleTime: 15_000,
  });

  const data = (overviewQuery.data || {}) as Record<string, unknown>;
  const accounts = useMemo(
    () =>
      Array.isArray(data.accounts) ? (data.accounts as Array<Record<string, unknown>>) : [],
    [data.accounts]
  );
  const bankSplits = useMemo(
    () =>
      Array.isArray(data.bankSplits) ? (data.bankSplits as Array<Record<string, unknown>>) : [],
    [data.bankSplits]
  );
  const railSplits = useMemo(
    () =>
      Array.isArray(data.railSplits) ? (data.railSplits as Array<Record<string, unknown>>) : [],
    [data.railSplits]
  );
  const scheduleTimeline = useMemo(
    () =>
      Array.isArray(data.scheduleTimeline)
        ? (data.scheduleTimeline as Array<Record<string, unknown>>)
        : [],
    [data.scheduleTimeline]
  );
  const routingRule = (data.routingRule as Record<string, unknown> | undefined) || {};

  const primaryAccount = accounts[0] || null;
  const currency = asStr(primaryAccount?.currency, 'INR');

  const totalBalance = useMemo(
    () => accounts.reduce((acc, a) => acc + asNum(a.balance, 0), 0),
    [accounts]
  );

  const totalDisbursement = useMemo(() => {
    const fromTimeline = scheduleTimeline[0] ? asNum(scheduleTimeline[0].amount, 0) : 0;
    const fromBanks = bankSplits.reduce((acc, b) => acc + asNum(b.amount, 0), 0);
    return fromBanks > 0 ? fromBanks : fromTimeline;
  }, [bankSplits, scheduleTimeline]);

  const totalBeneficiaries = useMemo(() => {
    const fromBanks = bankSplits.reduce((acc, b) => acc + asNum(b.count, 0), 0);
    if (fromBanks > 0) return fromBanks;
    return scheduleTimeline[0] ? asNum(scheduleTimeline[0].beneficiaries, 0) : 0;
  }, [bankSplits, scheduleTimeline]);

  const fundingAccount = useMemo<SankeyFundingAccount>(
    () => ({
      id: asStr(primaryAccount?.id, 'primary-treasury'),
      name: asStr(primaryAccount?.accountName ?? primaryAccount?.bankName, 'Payroll Treasury'),
      bankName: asStr(primaryAccount?.bankName, 'Corporate Bank'),
      mask: asStr(primaryAccount?.accountNumberMasked),
      openingBalance: Math.max(totalBalance, totalDisbursement),
    }),
    [primaryAccount, totalBalance, totalDisbursement]
  );

  const sankeyDestinations = useMemo<SankeyDestination[]>(() => {
    const tones = ['primary', 'success', 'amber', 'neutral'] as const;
    if (bankSplits.length > 0) {
      return bankSplits.slice(0, 5).map((b, idx) => ({
        id: asStr(b.bank, `bank-${idx}`),
        bankName: asStr(b.bank, 'Bank'),
        rail: railSplits[idx] ? asStr(railSplits[idx].rail) : 'NEFT',
        employeeCount: asNum(b.count, 0),
        amount: asNum(b.amount, 0),
        status: 'ready',
        tone: tones[idx % tones.length],
      }));
    }
    return scheduleTimeline.slice(0, 4).map((b, idx) => ({
      id: asStr(b.id, `batch-${idx}`),
      bankName: asStr(b.bankCode ?? b.batchReference, `Batch ${idx + 1}`),
      rail: 'Smart Rail',
      employeeCount: asNum(b.beneficiaries, 0),
      amount: asNum(b.amount, 0),
      status: mapSankeyStatus(asStr(b.status, 'ready')),
      tone: tones[idx % tones.length],
    }));
  }, [bankSplits, railSplits, scheduleTimeline]);

  const handleSelectStage = (stage: PayRunStageKey) => {
    if (stage === 'pay') return;
    const routes: Record<PayRunStageKey, string> = {
      prepare: '/hr/payroll/calendar',
      inputs: '/hr/payroll/variable-inputs',
      review: `/hr/payroll/runs/${runId || 'latest'}`,
      pay: '/hr/payroll/disbursements',
      payslips: `/hr/payroll/payslips${runId ? `?runId=${encodeURIComponent(runId)}` : ''}`,
    };
    router.push(routes[stage] as Href);
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Bulk Disbursement',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => void overviewQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <StaggerReveal index={0}>
          <PayRunStagePillBar
            activeStage="pay"
            completedStages={['prepare', 'inputs', 'review']}
            onSelectStage={handleSelectStage}
          />
        </StaggerReveal>

        <SkeletonCrossfade isLoading={overviewQuery.isLoading} skeleton={<WidgetChartSkeleton />}>
          {overviewQuery.isError ? (
            <ErrorState
              message={
                overviewQuery.error instanceof Error
                  ? overviewQuery.error.message
                  : 'Unable to load disbursement overview.'
              }
              onRetry={() => void overviewQuery.refetch()}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* 4 KPIs */}
              <StaggerReveal index={1}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Disbursement"
                    value={formatCompactCurrency(totalDisbursement, currency)}
                    subtitle={formatCurrency(totalDisbursement, currency)}
                    icon="banknote"
                    iconTone="ready"
                  />
                  <PaydeskKpiTile
                    label="Funding Pool"
                    value={formatCompactCurrency(totalBalance, currency)}
                    subtitle={`${accounts.length} corporate account${accounts.length === 1 ? '' : 's'}`}
                    icon="building"
                    iconTone="pending"
                  />
                </View>
              </StaggerReveal>
              <StaggerReveal index={2}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Beneficiaries"
                    value={String(totalBeneficiaries)}
                    subtitle={`${bankSplits.length || scheduleTimeline.length} bank destination${(bankSplits.length || scheduleTimeline.length) === 1 ? '' : 's'}`}
                    icon="person.2"
                    iconTone="neutral"
                  />
                  <PaydeskKpiTile
                    label="Payout Batches"
                    value={String(scheduleTimeline.length)}
                    subtitle={
                      routingRule.autoPickCheapest
                        ? 'Smart cheapest rail ON'
                        : `Release ${asStr(routingRule.holdUntilTime, '10:00')}`
                    }
                    icon="bolt"
                    iconTone="warning"
                  />
                </View>
              </StaggerReveal>

              {/* Quick Links to Smart Routing & Contractors */}
              <StaggerReveal index={3}>
                <View style={styles.quickNavRow}>
                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityLabel="Open Smart Routing"
                    onPress={() => router.push('/hr/payroll/disbursements/routing' as Href)}
                    style={[
                      styles.quickNavCard,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View style={[styles.quickIconBox, { backgroundColor: theme.bgInfoSoft }]}>
                      <AppSymbol
                        name="arrow.triangle.2.circlepath"
                        size={18}
                        color={theme.accentInfo}
                      />
                    </View>
                    <View style={styles.flexOne}>
                      <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                        Smart Routing
                      </AppText>
                      <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                        Cut-offs & fee rules
                      </AppText>
                    </View>
                    <AppSymbol name="chevron.right" size={13} color={theme.textMuted} />
                  </SpringPressable>

                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityLabel="Open Contractor Payments"
                    onPress={() => router.push('/hr/payroll/contractors' as Href)}
                    style={[
                      styles.quickNavCard,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View style={[styles.quickIconBox, { backgroundColor: theme.bgVioletSoft }]}>
                      <AppSymbol name="briefcase" size={18} color={theme.accentViolet} />
                    </View>
                    <View style={styles.flexOne}>
                      <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                        Contractors
                      </AppText>
                      <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                        194J/194C payouts
                      </AppText>
                    </View>
                    <AppSymbol name="chevron.right" size={13} color={theme.textMuted} />
                  </SpringPressable>
                </View>
              </StaggerReveal>

              {/* Sankey Disbursement Flow */}
              <StaggerReveal index={4}>
                <PaydeskSectionCard
                  title="Multi-Bank Payout Flow"
                  subtitle="Live funding allocation across destination banks"
                  icon="arrow.triangle.2.circlepath"
                >
                  {sankeyDestinations.length > 0 ? (
                    <SankeySummarySvg
                      fundingAccount={fundingAccount}
                      destinations={sankeyDestinations}
                      currency={currency}
                      onSelectDestination={(dest) => {
                        const matchedBatch = scheduleTimeline.find(
                          (b) => asStr(b.id) === dest.id || asStr(b.bankCode) === dest.bankName
                        );
                        if (matchedBatch) {
                          router.push(
                            `/hr/payroll/disbursements/${encodeURIComponent(asStr(matchedBatch.id))}` as Href
                          );
                        }
                      }}
                    />
                  ) : (
                    <EmptyState
                      compact
                      title="No Disbursement Flows Yet"
                      message="Generate a bank disbursement batch from an approved payroll run to visualize multi-bank routing."
                      illustration="bank-accounts"
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                    />
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Per-Bank Batch Cards */}
              <StaggerReveal index={5}>
                <PaydeskSectionCard
                  title="Bank Disbursement Batches"
                  subtitle="Tap any batch for live UTR settlement tracking & retries"
                  icon="creditcard"
                  statusPill={{ label: `${scheduleTimeline.length} batches`, tone: 'neutral' }}
                  actionLabel="Live Latest"
                  onActionPress={() =>
                    router.push(
                      `/hr/payroll/disbursements/${encodeURIComponent(asStr(scheduleTimeline[0]?.id, 'latest'))}` as Href
                    )
                  }
                >
                  {scheduleTimeline.length === 0 ? (
                    <EmptyState
                      compact
                      title="No Bank Batches Queued"
                      message="Approve a payroll run to queue automated NEFT, IMPS, and RTGS transfer batches."
                      illustration="bank-accounts"
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                    />
                  ) : (
                    <View style={styles.batchCardsList}>
                      {scheduleTimeline.map((batch, idx) => {
                        const bId = asStr(batch.id, `batch-${idx}`);
                        const ref = asStr(batch.batchReference, `BATCH-${idx + 1}`);
                        const bankCode = asStr(batch.bankCode, 'MULTI');
                        const amount = asNum(batch.amount, 0);
                        const count = asNum(batch.beneficiaries, 0);
                        const status = asStr(batch.status, 'pending');
                        const tone = batchTone(status);
                        const progressVal =
                          tone === 'ready'
                            ? 100
                            : tone === 'pending'
                              ? 62
                              : tone === 'blocked'
                                ? 25
                                : 15;

                        return (
                          <SharedElementSource
                            key={bId}
                            tag={`batch-${bId}`}
                            borderRadius={Radius.md}
                            accessibilityLabel={`Open live tracking for ${ref}`}
                            onPress={() =>
                              router.push(
                                `/hr/payroll/disbursements/${encodeURIComponent(bId)}` as Href
                              )
                            }
                            style={[
                              styles.batchCard,
                              {
                                backgroundColor: theme.bgSurfaceAlt,
                                borderColor: theme.border,
                              },
                            ]}
                          >
                            <View style={styles.batchTopRow}>
                              <View style={styles.flexOne}>
                                <AppText
                                  variant="bodySemiBold"
                                  color={theme.textPrimary}
                                  numberOfLines={1}
                                >
                                  {bankCode} · {ref}
                                </AppText>
                                <AppText variant="caption" color={theme.textSecondary}>
                                  {count} beneficiar{count === 1 ? 'y' : 'ies'} ·{' '}
                                  {formatShortDate(batch.createdAt)}
                                </AppText>
                              </View>
                              <PaydeskStatusPill
                                label={status.replace(/_/g, ' ')}
                                tone={tone}
                                pulseDot={tone === 'pending'}
                              />
                            </View>
                            <View style={styles.batchBottomRow}>
                              <RollingNumber
                                formatted={formatCurrency(amount, currency)}
                                variant="cardTitle"
                                color={theme.textPrimary}
                              />
                              <View style={styles.trackLink}>
                                <AppText variant="captionSemiBold" color={theme.accentInfo}>
                                  Track live
                                </AppText>
                                <AppSymbol name="chevron.right" size={12} color={theme.accentInfo} />
                              </View>
                            </View>
                            <HatchedBar
                              value={progressVal}
                              max={100}
                              tone={
                                tone === 'ready'
                                  ? 'success'
                                  : tone === 'blocked'
                                    ? 'danger'
                                    : 'primary'
                              }
                              height={7}
                            />
                          </SharedElementSource>
                        );
                      })}
                    </View>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Today's Payout Schedule Timeline */}
              <StaggerReveal index={6}>
                <PaydeskSectionCard
                  title="Today's Payout Schedule"
                  subtitle={`Release window starts ${asStr(routingRule.holdUntilTime, '10:00')} local time`}
                  icon="clock"
                  noPadding
                >
                  {[
                    {
                      id: 'slot-1',
                      title: 'Treasury Liquidity Check & Hold Release',
                      subtitle: `Scheduled at ${asStr(routingRule.holdUntilTime, '10:00')} · Corporate funding sweep`,
                      tone: 'ready' as PaydeskStatusTone,
                      value: asStr(routingRule.holdUntilTime, '10:00'),
                    },
                    {
                      id: 'slot-2',
                      title: 'Instant & Same-Day Rail Dispatch',
                      subtitle: `${railSplits.length > 0 ? railSplits.map((r) => `${asStr(r.rail)} (${asNum(r.count, 0)})`).join(' · ') : 'IMPS / NEFT smart rail queue'}`,
                      tone: 'pending' as PaydeskStatusTone,
                      value: '11:30',
                    },
                    {
                      id: 'slot-3',
                      title: 'UTR Reconciliation & Payslip Unlock',
                      subtitle: 'Automated bank webhook sync and retry escalation',
                      tone: 'neutral' as PaydeskStatusTone,
                      value: '15:30',
                    },
                  ].map((slot, idx, arr) => (
                    <PaydeskDetailRow
                      key={slot.id}
                      title={slot.title}
                      subtitle={slot.subtitle}
                      leading={
                        <PaydeskStatusDot
                          tone={slot.tone}
                          size={10}
                          pulse={slot.tone === 'pending'}
                        />
                      }
                      value={slot.value}
                      showChevron={false}
                      showSeparator={idx < arr.length - 1}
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
  batchCardsList: {
    gap: Spacing.md,
  },
  batchCard: {
    padding: 14,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  batchTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  batchBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  trackLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});
