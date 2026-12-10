import React, { useCallback } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import {
  NativeAttritionWidget,
  NativeEnpsWidget,
  NativeLeaveRequestWidget,
  NativeOnboardingWidget,
  NativeOpenRolesWidget,
  NativeOrgChartWidget,
  NativePayrollRunWidget,
  NativeWhosOutWidget,
} from './hr-widgets';
import { NativeWorkforcePulseWidget } from './me-widgets';
import type { HrMasterHrmsWidgetsPayload, MasterHrmsOnboardingTask } from './types';

export function NativeHrMasterHrmsDeck({
  presentToday = 0,
  activeEmployees = 0,
}: {
  presentToday?: number;
  activeEmployees?: number;
}) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();

  const { data, isLoading } = useQuery<HrMasterHrmsWidgetsPayload>({
    queryKey: ['hr-masterhrms-widgets'],
    queryFn: async () => (await hrmsApi.getHrMasterHrmsWidgets()) as unknown as HrMasterHrmsWidgetsPayload,
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const handleLeaveDecision = useCallback(
    async (leaveId: string, action: 'approve' | 'reject') => {
      await hrmsApi.decideMasterHrmsLeave(leaveId, action);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-masterhrms-widgets'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-dashboard'] }),
      ]);
    },
    [queryClient]
  );

  const handlePayrollApprove = useCallback(
    async (runId: string) => {
      await hrmsApi.approveMasterHrmsPayroll(runId, false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-masterhrms-widgets'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-dashboard'] }),
      ]);
    },
    [queryClient]
  );

  const handlePayrollReopen = useCallback(
    async (runId: string) => {
      await hrmsApi.approveMasterHrmsPayroll(runId, true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-masterhrms-widgets'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-dashboard'] }),
      ]);
    },
    [queryClient]
  );

  const handleNudge = useCallback(async (task: MasterHrmsOnboardingTask, hireName: string) => {
    await hrmsApi.sendMasterHrmsOnboardingNudge({
      taskId: task.id,
      taskName: task.name,
      owner: task.owner,
      ownerUserId: task.ownerUserId,
      hireName,
    });
  }, []);

  // Horizontal padding 16*2 + 12 gap between two 1x1 cards
  const halfWidth = Math.max(140, Math.floor((width - 32 - 12) / 2));

  if (isLoading || !data || !data.whosOut) {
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
          Live People Operations
        </AppText>
      </View>

      {/* Row 1: Who's Out (1x1) + Payroll Run Hold-to-Approve (1x1) */}
      <View style={styles.pairRow}>
        <NativeWhosOutWidget data={data.whosOut} index={0} cardWidth={halfWidth} />
        <NativePayrollRunWidget
          data={data.payrollRun}
          index={1}
          cardWidth={halfWidth}
          onApprove={handlePayrollApprove}
          onReopen={handlePayrollReopen}
        />
      </View>

      {/* Row 2: Leave Requests + 7-day Shift Cover (2x1) */}
      <NativeLeaveRequestWidget data={data.leaveRequests} index={2} onDecision={handleLeaveDecision} />

      {/* Row 3: New Hire Onboarding Track + Nudge (2x1) */}
      <NativeOnboardingWidget data={data.onboarding} index={3} onNudge={handleNudge} />

      {/* Row 4: Open Roles Pipeline (2x1) */}
      <NativeOpenRolesWidget data={data.openRoles} index={4} />

      {/* Row 5: eNPS Gauge (1x1) + Live Workforce Activity Rings (1x1) */}
      <View style={styles.pairRow}>
        <NativeEnpsWidget data={data.enps} index={5} cardWidth={halfWidth} />
        <NativeWorkforcePulseWidget
          presentToday={presentToday}
          activeEmployees={activeEmployees || data.whosOut.staffCount}
          onLeaveToday={data.whosOut.pages[0]?.people.length || 0}
          pendingApprovals={data.leaveRequests.queue.length}
          index={6}
          cardWidth={halfWidth}
        />
      </View>

      <NativeAttritionWidget data={data.attrition} index={7} />

      {/* Row 6: Interactive Org Chart Tree (2x2) */}
      <NativeOrgChartWidget data={data.orgChart} index={8} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
    marginBottom: 16,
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
