import React from 'react';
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

  const { data, isLoading } = useQuery<MeMasterHrmsWidgetsPayload>({
    queryKey: ['me-masterhrms-widgets'],
    queryFn: async () => (await hrmsApi.getMeMasterHrmsWidgets()) as unknown as MeMasterHrmsWidgetsPayload,
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const halfWidth = Math.max(140, Math.floor((width - 32 - 12) / 2));

  if (isLoading || !data || !data.activityRings) {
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
          Live Workspace Pulse
        </AppText>
      </View>

      {/* Row 1: Activity Rings (1x1) + Team Out (1x1) */}
      <View style={styles.pairRow}>
        <NativeAttendanceRingsWidget data={data.activityRings} index={0} cardWidth={halfWidth} />
        <NativeWhosOutWidget data={data.teamWhosOut} title="Team Out" index={1} cardWidth={halfWidth} />
      </View>

      {/* Row 2: Next Payroll (1x1 full-width paired if track empty, or compact card) */}
      <NativeNextPayrollWidget data={data.nextPayroll} index={2} />

      {/* Row 3: Personal Work Track if assigned tasks exist */}
      {data.myTrack.totalCount > 0 ? (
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
