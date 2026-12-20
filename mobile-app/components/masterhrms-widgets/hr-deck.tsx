import React, { useCallback, useState } from 'react';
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
  const [deckWidth, setDeckWidth] = useState(0);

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

  // Hide any Live People Operations widget whose real data is 0 / empty
  const showWhosOut = Boolean(
    data.whosOut &&
      Array.isArray(data.whosOut.pages) &&
      data.whosOut.pages.some((p) => (p.people?.length || 0) > 0)
  );
  const showPayrollRun = Boolean(
    data.payrollRun &&
      (Number(data.payrollRun.netAmount || 0) > 0 ||
        Number(data.payrollRun.grossAmount || 0) > 0 ||
        Boolean(data.payrollRun.runId))
  );
  const showLeaveRequests = Boolean(
    data.leaveRequests && (data.leaveRequests.queue?.length || 0) > 0
  );
  const showOnboarding = Boolean(
    data.onboarding && data.onboarding.hasHire && Number(data.onboarding.totalCount || 0) > 0
  );
  const showOpenRoles = Boolean(
    data.openRoles &&
      (Number(data.openRoles.openReqs || 0) > 0 || (data.openRoles.roles?.length || 0) > 0)
  );
  const showEnps = Boolean(data.enps && Number(data.enps.totalReplies || 0) > 0);
  const totalStaff = activeEmployees || data.whosOut?.staffCount || 0;
  const showWorkforcePulse = presentToday > 0 || (data.leaveRequests?.queue?.length || 0) > 0;
  const showAttrition = Boolean(
    data.attrition &&
      (data.attrition.all.values.some((v) => v > 0) ||
        data.attrition.voluntary.values.some((v) => v > 0))
  );
  const showOrgChart = Boolean(
    data.orgChart &&
      ((data.orgChart.teams?.length || 0) > 0 || Number(data.orgChart.totals?.people || 0) > 0)
  );

  const anyVisible =
    showWhosOut ||
    showPayrollRun ||
    showLeaveRequests ||
    showOnboarding ||
    showOpenRoles ||
    showEnps ||
    showWorkforcePulse ||
    showAttrition ||
    showOrgChart;

  if (!anyVisible) return null;

  const row1Count = (showWhosOut ? 1 : 0) + (showPayrollRun ? 1 : 0);
  const row1Width = row1Count === 2 ? halfWidth : fullWidth;

  const row5Count = (showEnps ? 1 : 0) + (showWorkforcePulse ? 1 : 0);
  const row5Width = row5Count === 2 ? halfWidth : fullWidth;

  return (
    <View onLayout={handleLayout} style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={[styles.liveDot, { backgroundColor: theme.success }]} />
        <AppText variant="captionSemiBold" color={theme.textPrimary} style={styles.sectionTitle}>
          Live People Operations
        </AppText>
      </View>

      {row1Count > 0 ? (
        <View style={styles.pairRow}>
          {showWhosOut ? (
            <NativeWhosOutWidget data={data.whosOut} index={0} cardWidth={row1Width} />
          ) : null}
          {showPayrollRun ? (
            <NativePayrollRunWidget
              data={data.payrollRun}
              index={1}
              cardWidth={row1Width}
              onApprove={handlePayrollApprove}
              onReopen={handlePayrollReopen}
            />
          ) : null}
        </View>
      ) : null}

      {showLeaveRequests ? (
        <NativeLeaveRequestWidget data={data.leaveRequests} index={2} onDecision={handleLeaveDecision} />
      ) : null}

      {showOnboarding ? (
        <NativeOnboardingWidget data={data.onboarding} index={3} onNudge={handleNudge} />
      ) : null}

      {showOpenRoles ? <NativeOpenRolesWidget data={data.openRoles} index={4} /> : null}

      {row5Count > 0 ? (
        <View style={styles.pairRow}>
          {showEnps ? <NativeEnpsWidget data={data.enps} index={5} cardWidth={row5Width} /> : null}
          {showWorkforcePulse ? (
            <NativeWorkforcePulseWidget
              presentToday={presentToday}
              activeEmployees={totalStaff}
              onLeaveToday={data.whosOut?.pages?.[0]?.people?.length || 0}
              pendingApprovals={data.leaveRequests?.queue?.length || 0}
              index={6}
              cardWidth={row5Width}
            />
          ) : null}
        </View>
      ) : null}

      {showAttrition ? <NativeAttritionWidget data={data.attrition} index={7} /> : null}

      {showOrgChart ? <NativeOrgChartWidget data={data.orgChart} index={8} /> : null}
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
