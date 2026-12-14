import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  HatchedBar,
  type HatchedBarSegment,
  PaydeskDetailRow,
  PaydeskSectionCard,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SharedElementDestination,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { DetailHeroSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { Radius, Spacing } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

type QueueStatusFilter = 'all' | 'queued' | 'sent' | 'processing' | 'settled' | 'failed';

interface TrackingItem {
  id: string;
  employeeId: string;
  beneficiaryName: string;
  accountNumberMasked: string;
  ifscCode: string;
  bankCode: string;
  amount: number;
  rail: string;
  utrNumber: string;
  rawStatus: string;
  bucket: Exclude<QueueStatusFilter, 'all'>;
  failureReason: string | null;
  retryCount: number;
}

function classifyBucket(rawStatus: string): Exclude<QueueStatusFilter, 'all'> {
  const s = rawStatus.toLowerCase();
  if (['settled', 'paid', 'completed', 'success'].includes(s)) return 'settled';
  if (['failed', 'returned', 'rejected'].includes(s)) return 'failed';
  if (['processing', 'in_transit'].includes(s)) return 'processing';
  if (['sent', 'initiated', 'dispatched'].includes(s)) return 'sent';
  return 'queued';
}

function bucketTone(bucket: Exclude<QueueStatusFilter, 'all'>): PaydeskStatusTone {
  switch (bucket) {
    case 'settled':
      return 'ready';
    case 'failed':
      return 'blocked';
    case 'processing':
    case 'sent':
      return 'pending';
    case 'queued':
    default:
      return 'warning';
  }
}

export default function DisbursementLiveTrackingScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const batchIdParam = (Array.isArray(params.id) ? params.id[0] : params.id) || 'latest';

  const [statusFilter, setStatusFilter] = useState<QueueStatusFilter>('all');
  const [retryingItemId, setRetryingItemId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const lastNoticeRef = useRef<{ tone: 'success' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;

  const trackingQuery = useQuery({
    queryKey: ['paydesk-batch-tracking', batchIdParam],
    queryFn: () => paydeskApi.getBatchTracking(batchIdParam),
    staleTime: 8_000,
  });

  const data = (trackingQuery.data || {}) as Record<string, unknown>;
  const batch = (data.batch as Record<string, unknown> | null | undefined) || null;
  const stats = (data.stats as Record<string, unknown> | undefined) || {};
  const resolvedBatchId = asStr(batch?.id, batchIdParam);
  const currency = asStr(batch?.currency, 'INR');

  const items = useMemo<TrackingItem[]>(() => {
    const raw = Array.isArray(data.items)
      ? (data.items as Array<Record<string, unknown>>)
      : [];
    return raw.map((item, idx) => {
      const ifsc = asStr(item.ifscCode, 'BANK');
      const rawStatus = asStr(item.status, 'queued');
      return {
        id: asStr(item.id, `item-${idx}`),
        employeeId: asStr(item.employeeId),
        beneficiaryName: asStr(item.beneficiaryName, 'Beneficiary'),
        accountNumberMasked: asStr(item.accountNumberMasked, '••••'),
        ifscCode: ifsc,
        bankCode: ifsc.slice(0, 4).toUpperCase() || 'BANK',
        amount: asNum(item.amount, 0),
        rail: asStr(item.rail, 'NEFT'),
        utrNumber: asStr(item.utrNumber),
        rawStatus,
        bucket: classifyBucket(rawStatus),
        failureReason: asStr(item.failureReason) || null,
        retryCount: asNum(item.retryCount, 0),
      };
    });
  }, [data.items]);

  const events = useMemo(() => {
    const raw = Array.isArray(data.events)
      ? (data.events as Array<Record<string, unknown>>)
      : [];
    return raw.slice(0, 10).map((e, idx) => ({
      id: asStr(e.id, `ev-${idx}`),
      status: asStr(e.status, 'event'),
      message: asStr(e.message, 'Disbursement update'),
      rail: asStr(e.rail),
      utrNumber: asStr(e.utrNumber),
      occurredAt: formatShortDate(e.occurredAt, 'Just now'),
    }));
  }, [data.events]);

  const retryMutation = useMutation({
    mutationFn: (itemId: string) => paydeskApi.retryDisbursementItem(resolvedBatchId, itemId),
    onMutate: (itemId) => {
      setRetryingItemId(itemId);
      setNotice(null);
    },
    onSuccess: async (res) => {
      notifySuccess();
      const ev = (res.event as Record<string, unknown> | undefined) || {};
      setNotice({
        tone: 'success',
        text: asStr(ev.message, 'Transfer re-queued via fallback payment rail.'),
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-batch-tracking', batchIdParam] });
    },
    onError: (err: unknown) => {
      notifyError();
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to retry disbursement item.',
      });
    },
    onSettled: () => {
      setRetryingItemId(null);
    },
  });

  const bucketCounts = useMemo(() => {
    const c = { all: items.length, queued: 0, sent: 0, processing: 0, settled: 0, failed: 0 };
    for (const item of items) {
      c[item.bucket] += 1;
    }
    return c;
  }, [items]);

  const progressPct = asNum(
    stats.progressPct,
    items.length > 0 ? Math.round((bucketCounts.settled / items.length) * 100) : 0
  );

  const bankProgress = useMemo(() => {
    const map = new Map<
      string,
      { bankCode: string; total: number; settled: number; failed: number; amount: number }
    >();
    for (const item of items) {
      const cur = map.get(item.bankCode) || {
        bankCode: item.bankCode,
        total: 0,
        settled: 0,
        failed: 0,
        amount: 0,
      };
      cur.total += 1;
      if (item.bucket === 'settled') cur.settled += 1;
      if (item.bucket === 'failed') cur.failed += 1;
      cur.amount += item.amount;
      map.set(item.bankCode, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [items]);

  const filteredItems = useMemo(() => {
    if (statusFilter === 'all') return items;
    return items.filter((item) => item.bucket === statusFilter);
  }, [items, statusFilter]);

  const compositionSegments = useMemo<HatchedBarSegment[]>(
    () => [
      { id: 'seg-settled', value: bucketCounts.settled, tone: 'success' },
      { id: 'seg-proc', value: bucketCounts.processing + bucketCounts.sent, tone: 'primary' },
      { id: 'seg-queued', value: bucketCounts.queued, tone: 'amber' },
      { id: 'seg-failed', value: bucketCounts.failed, tone: 'danger' },
    ],
    [bucketCounts]
  );

  const filterTabs: Array<{ key: QueueStatusFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: bucketCounts.all },
    { key: 'queued', label: 'Queued', count: bucketCounts.queued },
    { key: 'sent', label: 'Sent', count: bucketCounts.sent },
    { key: 'processing', label: 'Processing', count: bucketCounts.processing },
    { key: 'settled', label: 'Settled', count: bucketCounts.settled },
    { key: 'failed', label: 'Failed', count: bucketCounts.failed },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Live Tracking',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={trackingQuery.isRefetching}
            onRefresh={() => void trackingQuery.refetch()}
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

        <SkeletonCrossfade isLoading={trackingQuery.isLoading} skeleton={<DetailHeroSkeleton />}>
          {trackingQuery.isError ? (
            <ErrorState
              message={
                trackingQuery.error instanceof Error
                  ? trackingQuery.error.message
                  : 'Unable to load live batch tracking.'
              }
              onRetry={() => void trackingQuery.refetch()}
            />
          ) : !batch ? (
            <EmptyState
              title="No Active Disbursement Batch"
              message="Once a payroll disbursement batch is generated, live settlement progress and UTR numbers appear here."
              illustration="bank-accounts"
              appearance="filled"
              accent="primary"
              backdrop="floor"
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Live % Settled Hero (Shared Element Destination) */}
              <SharedElementDestination tag={`batch-${resolvedBatchId}`}>
                <PaydeskSectionCard
                  title={asStr(batch.batchReference, 'Disbursement Batch')}
                  subtitle={`${asStr(batch.bankCode, 'Corporate Bank')} · ${formatCurrency(asNum(batch.totalDisbursementAmount, 0), currency)}`}
                  icon="bolt"
                  statusPill={{
                    label: progressPct >= 100 ? 'SETTLED' : 'LIVE FEED',
                    tone: progressPct >= 100 ? 'ready' : 'pending',
                    pulse: progressPct < 100,
                  }}
                >
                  <View style={styles.heroMetricRow}>
                    <RollingNumber
                      formatted={`${progressPct}%`}
                      variant="display"
                      color={theme.textPrimary}
                    />
                    <View style={styles.heroRightStats}>
                      <AppText variant="captionSemiBold" color={theme.success} tabular>
                        {bucketCounts.settled} of {bucketCounts.all} settled
                      </AppText>
                      <AppText variant="micro" color={theme.textSecondary} tabular>
                        {bucketCounts.processing + bucketCounts.sent} in flight ·{' '}
                        {bucketCounts.failed} failed
                      </AppText>
                    </View>
                  </View>

                  <HatchedBar
                    value={progressPct}
                    max={100}
                    tone={bucketCounts.failed > 0 && progressPct < 100 ? 'amber' : 'success'}
                    height={12}
                  />

                  <HatchedBar
                    segments={compositionSegments}
                    max={Math.max(bucketCounts.all, 1)}
                    height={8}
                  />
                </PaydeskSectionCard>
              </SharedElementDestination>

              {/* Per-Bank Settlement Progress Cards */}
              {bankProgress.length > 0 ? (
                <StaggerReveal index={1}>
                  <PaydeskSectionCard
                    title="Per-Bank Settlement Progress"
                    subtitle="Grouped by beneficiary bank clearing code"
                    icon="building"
                  >
                    <View style={styles.bankList}>
                      {bankProgress.map((bp) => {
                        const pct = bp.total > 0 ? Math.round((bp.settled / bp.total) * 100) : 0;
                        return (
                          <View
                            key={bp.bankCode}
                            style={[
                              styles.bankProgressCard,
                              {
                                backgroundColor: theme.bgSurfaceAlt,
                                borderColor: theme.borderSubtle,
                              },
                            ]}
                          >
                            <View style={styles.bankTopRow}>
                              <AppText variant="bodySemiBold" color={theme.textPrimary}>
                                {bp.bankCode}
                              </AppText>
                              <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                                {formatCompactCurrency(bp.amount, currency)} · {pct}%
                              </AppText>
                            </View>
                            <HatchedBar
                              value={bp.settled}
                              max={Math.max(bp.total, 1)}
                              tone={bp.failed > 0 ? 'danger' : 'success'}
                              height={8}
                            />
                            <AppText variant="micro" color={theme.textMuted} tabular>
                              {bp.settled}/{bp.total} settled
                              {bp.failed > 0 ? ` · ${bp.failed} failed` : ''}
                            </AppText>
                          </View>
                        );
                      })}
                    </View>
                  </PaydeskSectionCard>
                </StaggerReveal>
              ) : null}

              {/* Filterable Status Queue */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Transfer Queue"
                  subtitle="Filter by settlement state or retry failed payouts in 1 tap"
                  icon="list.bullet"
                  statusPill={{ label: `${filteredItems.length} items`, tone: 'neutral' }}
                  noPadding
                >
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterRow}
                  >
                    {filterTabs.map((tab) => {
                      const active = statusFilter === tab.key;
                      return (
                        <SpringPressable
                          key={tab.key}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => setStatusFilter(tab.key)}
                          style={[
                            styles.filterPill,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionSemiBold"
                            color={active ? theme.textOnBrand : theme.textSecondary}
                          >
                            {tab.label}
                          </AppText>
                          <AppText
                            variant="micro"
                            color={active ? theme.textOnBrand : theme.textMuted}
                            tabular
                          >
                            {tab.count}
                          </AppText>
                        </SpringPressable>
                      );
                    })}
                  </ScrollView>

                  <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

                  {filteredItems.length === 0 ? (
                    <View style={styles.emptyPad}>
                      <EmptyState
                        compact
                        title="No Transfers in This State"
                        message="Select another queue filter to view all bank disbursement items."
                        illustration="queries"
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                        actionLabel="Show All"
                        onAction={() => setStatusFilter('all')}
                      />
                    </View>
                  ) : (
                    <MotionLayoutView>
                      {filteredItems.map((item, idx) => {
                        const tone = bucketTone(item.bucket);
                        const isRetrying = retryingItemId === item.id;
                        return (
                          <View key={item.id}>
                            <PaydeskDetailRow
                              title={item.beneficiaryName}
                              subtitle={`${item.bankCode} ${item.accountNumberMasked} · ${item.rail}${item.utrNumber ? ` · UTR ${item.utrNumber}` : ''}${item.failureReason ? ` · ${item.failureReason}` : ''}`}
                              icon={
                                item.bucket === 'failed' ? 'exclamationmark.circle' : 'creditcard'
                              }
                              iconTone={tone}
                              value={formatCurrency(item.amount, currency)}
                              showChevron={false}
                              statusPill={{ label: item.bucket, tone }}
                              trailing={
                                item.bucket === 'failed' ? (
                                  <SpringPressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Retry transfer for ${item.beneficiaryName}`}
                                    disabled={isRetrying}
                                    onPress={() => retryMutation.mutate(item.id)}
                                    style={[
                                      styles.retryBtn,
                                      {
                                        backgroundColor: theme.bgDangerSoft,
                                        borderColor: theme.danger,
                                      },
                                    ]}
                                  >
                                    {isRetrying ? (
                                      <ActivityIndicator size="small" color={theme.danger} />
                                    ) : (
                                      <>
                                        <AppSymbol
                                          name="arrow.clockwise"
                                          size={12}
                                          color={theme.danger}
                                          weight="semibold"
                                        />
                                        <AppText variant="micro" color={theme.danger}>
                                          Retry
                                        </AppText>
                                      </>
                                    )}
                                  </SpringPressable>
                                ) : undefined
                              }
                              showSeparator={idx < filteredItems.length - 1}
                            />
                          </View>
                        );
                      })}
                    </MotionLayoutView>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Settlement Event Feed */}
              {events.length > 0 ? (
                <StaggerReveal index={3}>
                  <PaydeskSectionCard
                    title="Webhook & Rail Events"
                    subtitle="Latest bank gateway acknowledgements"
                    icon="clock"
                    noPadding
                  >
                    {events.map((ev, idx) => (
                      <PaydeskDetailRow
                        key={ev.id}
                        title={ev.message}
                        subtitle={`${ev.rail || 'Bank Rail'}${ev.utrNumber ? ` · ${ev.utrNumber}` : ''}`}
                        value={ev.occurredAt}
                        showChevron={false}
                        showSeparator={idx < events.length - 1}
                      />
                    ))}
                  </PaydeskSectionCard>
                </StaggerReveal>
              ) : null}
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
  heroMetricRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  heroRightStats: {
    alignItems: 'flex-end',
    gap: 2,
  },
  bankList: {
    gap: Spacing.sm,
  },
  bankProgressCard: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  bankTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  emptyPad: {
    padding: Spacing.lg,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
