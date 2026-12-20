import React, { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import {
  NativeClosingDealsWidget,
  NativeForecastWidget,
  NativePipelineFunnelWidget,
  NativeQuotaAttainmentWidget,
  NativeRepLeaderboardWidget,
  NativeWinRateWidget,
} from './sales-crm-widgets';
import type { SalesCrmMasterHrmsWidgetsPayload } from './types';

export function NativeSalesCrmMasterHrmsDeck({
  title = 'Live Sales & CRM Pulse',
  mode = 'all',
}: {
  title?: string;
  mode?: 'all' | 'crm' | 'sales';
}) {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const [deckWidth, setDeckWidth] = useState(0);

  const { data, isLoading } = useQuery<SalesCrmMasterHrmsWidgetsPayload>({
    queryKey: ['sales-crm-masterhrms-widgets'],
    queryFn: async () =>
      (await hrmsApi.getSalesCrmMasterHrmsWidgets()) as unknown as SalesCrmMasterHrmsWidgetsPayload,
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const availWidth = deckWidth > 0 ? deckWidth : Math.max(260, Math.floor(width - 32));
  const fullWidth = availWidth;
  const halfWidth = Math.max(128, Math.floor((availWidth - 12) / 2));

  const handleLayout = (e: { nativeEvent: { layout: { width: number } } }) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 0) setDeckWidth((prev) => (prev === w ? prev : w));
  };

  if (isLoading) {
    return (
      <View onLayout={handleLayout} style={styles.section}>
        <View style={styles.pairRow}>
          <View style={[styles.skeletonSmall, { width: halfWidth, backgroundColor: theme.bgSurface }]} />
          <View style={[styles.skeletonSmall, { width: halfWidth, backgroundColor: theme.bgSurface }]} />
        </View>
      </View>
    );
  }

  if (!data) return null;

  const showQuota = Boolean(
    data.quotaAttainment?.periods?.some((p) => Number(p.closed || 0) > 0 || Number(p.target || 0) > 0)
  );
  const showWinRate = Boolean(
    data.winRate?.segments &&
      (Number(data.winRate.segments.All?.total || 0) > 0 ||
        Number(data.winRate.segments.All?.won || 0) > 0)
  );
  const showFunnel = Boolean(
    data.pipelineFunnel?.current?.some((n) => Number(n || 0) > 0) ||
      data.pipelineFunnel?.previous?.some((n) => Number(n || 0) > 0)
  );
  const showClosing = mode !== 'sales' && Boolean(data.closingDeals?.deals?.length);
  const showForecast =
    mode !== 'crm' &&
    Boolean(
      data.forecast &&
        (Number(data.forecast.quota || 0) > 0 ||
          Number(data.forecast.commitEnd || 0) > 0 ||
          data.forecast.closed.some((v) => v > 0))
    );
  const showReps = mode !== 'crm' && Boolean(data.repLeaderboard?.reps?.length);

  if (!showQuota && !showWinRate && !showFunnel && !showClosing && !showForecast && !showReps) {
    return null;
  }

  const pairCount = (showQuota ? 1 : 0) + (showWinRate ? 1 : 0);
  const topWidth = pairCount === 2 ? halfWidth : fullWidth;

  return (
    <View onLayout={handleLayout} style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={[styles.liveDot, { backgroundColor: theme.success }]} />
        <AppText variant="captionSemiBold" color={theme.textPrimary} style={styles.sectionTitle}>
          {title}
        </AppText>
      </View>

      {pairCount > 0 ? (
        <View style={styles.pairRow}>
          {showQuota ? (
            <NativeQuotaAttainmentWidget
              periods={data.quotaAttainment.periods}
              currency={data.currency}
              index={0}
              cardWidth={topWidth}
            />
          ) : null}
          {showWinRate ? (
            <NativeWinRateWidget
              subtitle={data.winRate.subtitle}
              segments={data.winRate.segments}
              index={1}
              cardWidth={topWidth}
            />
          ) : null}
        </View>
      ) : null}

      {showFunnel ? <NativePipelineFunnelWidget data={data.pipelineFunnel} index={2} /> : null}

      {showClosing ? (
        <NativeClosingDealsWidget
          monthLabel={data.closingDeals.monthLabel}
          deals={data.closingDeals.deals}
          currency={data.currency}
          index={3}
        />
      ) : null}

      {showForecast ? (
        <NativeForecastWidget data={data.forecast} currency={data.currency} index={4} />
      ) : null}

      {showReps ? (
        <NativeRepLeaderboardWidget
          subtitle={data.repLeaderboard.subtitle}
          reps={data.repLeaderboard.reps}
          currency={data.currency}
          index={5}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 2,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  pairRow: {
    flexDirection: 'row',
    gap: 12,
  },
  skeletonSmall: {
    height: 196,
    borderRadius: 24,
    borderCurve: 'continuous',
    opacity: 0.55,
  },
});
