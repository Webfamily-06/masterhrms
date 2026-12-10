import React, { useCallback } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import {
  NativeAccountBalanceWidget,
  NativeCashFlowWidget,
  NativeSavingsGoalWidget,
  NativeSpendingWidget,
  NativeUpcomingBillsWidget,
} from './finance-widgets';
import type { FinanceMasterHrmsWidgetsPayload, MasterHrmsUpcomingBillItem } from './types';

export function NativeFinanceMasterHrmsDeck({
  title = 'Live Finance & Treasury Pulse',
}: {
  title?: string;
}) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();

  const { data, isLoading } = useQuery<FinanceMasterHrmsWidgetsPayload>({
    queryKey: ['finance-masterhrms-widgets'],
    queryFn: async () =>
      (await hrmsApi.getFinanceMasterHrmsWidgets()) as unknown as FinanceMasterHrmsWidgetsPayload,
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const handlePayBill = useCallback(
    async (bill: MasterHrmsUpcomingBillItem) => {
      await hrmsApi.payMasterHrmsBill(bill.id, bill.kind);
      await queryClient.invalidateQueries({ queryKey: ['finance-masterhrms-widgets'] });
    },
    [queryClient]
  );

  const handleContribute = useCallback(
    async (goalId: string, amount: number) => {
      await hrmsApi.contributeMasterHrmsGoal(goalId, amount);
      await queryClient.invalidateQueries({ queryKey: ['finance-masterhrms-widgets'] });
    },
    [queryClient]
  );

  const halfWidth = Math.max(140, Math.floor((width - 32 - 12) / 2));

  if (isLoading || !data || !data.accountBalance) {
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
        <NativeAccountBalanceWidget
          data={data.accountBalance}
          currency={data.currency}
          index={0}
          cardWidth={halfWidth}
        />
        <NativeSavingsGoalWidget
          data={data.savingsGoal}
          currency={data.currency}
          index={1}
          cardWidth={halfWidth}
          onContribute={handleContribute}
        />
      </View>

      <NativeCashFlowWidget
        subtitle={data.cashFlow.subtitle}
        months={data.cashFlow.months}
        currency={data.currency}
        index={2}
      />

      <NativeSpendingWidget data={data.spending} currency={data.currency} index={3} />

      <NativeUpcomingBillsWidget
        subtitle={data.upcomingBills.subtitle}
        bills={data.upcomingBills.bills}
        currency={data.currency}
        index={4}
        onPayBill={handlePayBill}
      />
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
