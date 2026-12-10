import React from 'react';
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

  const { data, isLoading } = useQuery<SalesCrmMasterHrmsWidgetsPayload>({
    queryKey: ['sales-crm-masterhrms-widgets'],
    queryFn: async () =>
      (await hrmsApi.getSalesCrmMasterHrmsWidgets()) as unknown as SalesCrmMasterHrmsWidgetsPayload,
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const halfWidth = Math.max(140, Math.floor((width - 32 - 12) / 2));

  if (isLoading || !data || !data.pipelineFunnel) {
    return (
      <View style={styles.section}>
        <View style={styles.pairRow}>
          <View style={[styles.skeletonSmall, { width: halfWidth, backgroundColor: theme.bgSurface }]} />
          <View style={[styles.skeletonSmall, { width: halfWidth, backgroundColor: theme.bgSurface }]} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={[styles.liveDot, { backgroundColor: theme.success }]} />
        <AppText variant="label" color={theme.textPrimary} style={styles.sectionTitle}>
          {title}
        </AppText>
      </View>

      <View style={styles.pairRow}>
        <NativeQuotaAttainmentWidget
          periods={data.quotaAttainment.periods}
          currency={data.currency}
          index={0}
          cardWidth={halfWidth}
        />
        <NativeWinRateWidget
          subtitle={data.winRate.subtitle}
          segments={data.winRate.segments}
          index={1}
          cardWidth={halfWidth}
        />
      </View>

      <NativePipelineFunnelWidget data={data.pipelineFunnel} index={2} />

      {mode !== 'sales' ? (
        <NativeClosingDealsWidget
          monthLabel={data.closingDeals.monthLabel}
          deals={data.closingDeals.deals}
          currency={data.currency}
          index={3}
        />
      ) : null}

      {mode !== 'crm' ? (
        <>
          <NativeForecastWidget data={data.forecast} currency={data.currency} index={4} />
          <NativeRepLeaderboardWidget
            subtitle={data.repLeaderboard.subtitle}
            reps={data.repLeaderboard.reps}
            currency={data.currency}
            index={5}
          />
        </>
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
