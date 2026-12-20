import React, { useCallback, useState } from 'react';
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
  const [deckWidth, setDeckWidth] = useState(0);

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

  const showBalance = Boolean(
    data.accountBalance &&
      (Math.abs(Number(data.accountBalance.balance || 0)) > 0 ||
        Math.abs(Number(data.accountBalance.monthDelta || 0)) > 0)
  );
  const showGoal = Boolean(
    data.savingsGoal &&
      (Number(data.savingsGoal.saved || 0) > 0 || Number(data.savingsGoal.goal || 0) > 0)
  );
  const showCashFlow = Boolean(
    data.cashFlow?.months?.some((m) => Number(m.inflow || 0) > 0 || Number(m.outflow || 0) > 0)
  );
  const showSpending = Boolean(
    data.spending &&
      ([...(data.spending.month || []), ...(data.spending.week || [])].some(
        (row) =>
          Number(row.travel || 0) +
            Number(row.meals || 0) +
            Number(row.software || 0) +
            Number(row.office || 0) >
          0
      ))
  );
  const showBills = Boolean(data.upcomingBills?.bills && data.upcomingBills.bills.length > 0);

  if (!showBalance && !showGoal && !showCashFlow && !showSpending && !showBills) {
    return null;
  }

  const pairCount = (showBalance ? 1 : 0) + (showGoal ? 1 : 0);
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
          {showBalance ? (
            <NativeAccountBalanceWidget
              data={data.accountBalance}
              currency={data.currency}
              index={0}
              cardWidth={topWidth}
            />
          ) : null}
          {showGoal ? (
            <NativeSavingsGoalWidget
              data={data.savingsGoal}
              currency={data.currency}
              index={1}
              cardWidth={topWidth}
              onContribute={handleContribute}
            />
          ) : null}
        </View>
      ) : null}

      {showCashFlow ? (
        <NativeCashFlowWidget
          subtitle={data.cashFlow.subtitle}
          months={data.cashFlow.months}
          currency={data.currency}
          index={2}
        />
      ) : null}

      {showSpending ? (
        <NativeSpendingWidget data={data.spending} currency={data.currency} index={3} />
      ) : null}

      {showBills ? (
        <NativeUpcomingBillsWidget
          subtitle={data.upcomingBills.subtitle}
          bills={data.upcomingBills.bills}
          currency={data.currency}
          index={4}
          onPayBill={handlePayBill}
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
