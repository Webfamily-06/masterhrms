import React, { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { NativeOnboardingWidget, NativeWhosOutWidget } from './hr-widgets';
import { NativeAttendanceRingsWidget, NativeNextPayrollWidget } from './me-widgets';
import type { MeMasterHrmsWidgetsPayload } from './types';

export function NativeMeMasterHrmsDeck() {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const [deckWidth, setDeckWidth] = useState(0);

  const { data, isLoading } = useQuery<MeMasterHrmsWidgetsPayload>({
    queryKey: ['me-masterhrms-widgets'],
    queryFn: async () => (await hrmsApi.getMeMasterHrmsWidgets()) as unknown as MeMasterHrmsWidgetsPayload,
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

  // Hide any Live Workspace Pulse widget whose live data is 0 / empty
  const showActivityRings = Boolean(
    data.activityRings &&
      (data.activityRings.primaryPct > 0 ||
        data.activityRings.streak > 0 ||
        data.activityRings.rings.some((r) => Number(r.value) > 0))
  );

  const showTeamWhosOut = Boolean(
    data.teamWhosOut &&
      Array.isArray(data.teamWhosOut.pages) &&
      data.teamWhosOut.pages.some((p) => (p.people?.length || 0) > 0)
  );

  const showNextPayroll = Boolean(
    data.nextPayroll &&
      data.nextPayroll.hasPayslip &&
      (Number(data.nextPayroll.netSalary || 0) > 0 || Number(data.nextPayroll.grossSalary || 0) > 0)
  );

  const showMyTrack = Boolean(data.myTrack && Number(data.myTrack.totalCount || 0) > 0);

  if (!showActivityRings && !showTeamWhosOut && !showNextPayroll && !showMyTrack) {
    return null;
  }

  const pairPayrollWithRings = showActivityRings && !showTeamWhosOut && showNextPayroll;
  const pairCount =
    (showActivityRings ? 1 : 0) +
    (showTeamWhosOut ? 1 : 0) +
    (pairPayrollWithRings ? 1 : 0);
  const topCardWidth = pairCount === 2 ? halfWidth : fullWidth;

  return (
    <View onLayout={handleLayout} style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={[styles.liveDot, { backgroundColor: theme.success }]} />
        <AppText variant="captionSemiBold" color={theme.textPrimary} style={styles.sectionTitle}>
          Live Workspace Pulse
        </AppText>
      </View>

      {pairCount > 0 ? (
        <View style={styles.pairRow}>
          {showActivityRings ? (
            <NativeAttendanceRingsWidget data={data.activityRings} index={0} cardWidth={topCardWidth} />
          ) : null}
          {showTeamWhosOut ? (
            <NativeWhosOutWidget data={data.teamWhosOut} title="Team Out" index={1} cardWidth={topCardWidth} />
          ) : null}
          {pairPayrollWithRings ? (
            <NativeNextPayrollWidget data={data.nextPayroll} index={1} cardWidth={topCardWidth} />
          ) : null}
        </View>
      ) : null}

      {showNextPayroll && !pairPayrollWithRings ? (
        <NativeNextPayrollWidget data={data.nextPayroll} index={2} cardWidth={fullWidth} />
      ) : null}

      {showMyTrack ? (
        <NativeOnboardingWidget data={data.myTrack} titleSuffix="work track" index={3} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
    marginBottom: 4,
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
