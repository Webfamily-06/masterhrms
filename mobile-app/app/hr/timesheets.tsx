import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, employeeDisplayName, formatShortDate, statusTone } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  type MorphSegmentOption,
  RollingNumber,
  SpringDraggableCard,
} from '@/components/ui/motion-primitives';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessHrModule } from '@/utils/permissions';
import { isManagerUser } from '@/utils/roles';

type TimesheetFilter = 'pending' | 'approved' | 'rejected' | 'all';

const FILTER_OPTS: readonly MorphSegmentOption<TimesheetFilter>[] = [
  { value: 'pending', label: 'Pending', icon: 'clock' },
  { value: 'approved', label: 'Approved', icon: 'checkmark.circle' },
  { value: 'rejected', label: 'Rejected', icon: 'xmark.circle' },
  { value: 'all', label: 'All', icon: 'list.bullet' },
];

export default function HrTimesheetsApprovalScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const canLockPeriod = canAccessHrModule(user, 'timesheets');
  const allowed = isManagerUser(user) || canLockPeriod;

  const [filter, setFilter] = useState<TimesheetFilter>('pending');
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [lockState, setLockState] = useState<MorphButtonState>('idle');

  const tsQuery = useQuery({
    queryKey: ['hr-team-timesheets', filter],
    queryFn: () =>
      hrmsApi.getTeamTimesheets(
        filter === 'all' ? undefined : { status: filter.toLowerCase() }
      ),
    enabled: allowed,
  });

  const decisionMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      action === 'approve'
        ? hrmsApi.approveTeamTimesheet(id)
        : hrmsApi.rejectTeamTimesheet(id),
    onSuccess: async (_data, vars) => {
      void notifySuccess();
      setFeedback({
        text: `Timesheet entry ${vars.action === 'approve' ? 'approved' : 'rejected'}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['hr-team-timesheets'] });
    },
    onError: (err) => {
      void notifyError();
      setFeedback({
        text: err instanceof Error ? err.message : 'Unable to process timesheet.',
        isError: true,
      });
    },
  });

  const items = useMemo(() => tsQuery.data || [], [tsQuery.data]);
  const summary = useMemo(() => {
    const totalHours = items.reduce(
      (sum, row) => sum + asNum(row.hoursWorked ?? row.hours, 0),
      0
    );
    const pendingCount = items.filter(
      (r) => asStr(r.status, 'PENDING').toUpperCase() === 'PENDING'
    ).length;
    return { count: items.length, totalHours, pendingCount };
  }, [items]);

  const handleLockCurrentMonth = async () => {
    try {
      setLockState('loading');
      setFeedback(null);
      const now = new Date();
      const startDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
      const res = await hrmsApi.lockTimesheetPeriod({ startDate, endDate });
      setLockState('success');
      void notifySuccess();
      setFeedback({
        text:
          typeof res.message === 'string'
            ? res.message
            : 'Timesheet period locked & overtime synced to Payroll.',
      });
      await queryClient.invalidateQueries({ queryKey: ['hr-team-timesheets'] });
      setTimeout(() => setLockState('idle'), 1200);
    } catch (err) {
      setLockState('error');
      void notifyError();
      setFeedback({
        text: err instanceof Error ? err.message : 'Failed to lock period.',
        isError: true,
      });
    }
  };

  if (!allowed) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Timesheet Approvals' }} />
        <View style={styles.padded}>
          <EmptyState
            illustration="permissions"
            title="HR / Manager Access Required"
            message="Timesheet approvals and payroll lock controls require Manager or HR permissions."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Timesheet Approvals' }} />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={tsQuery.isRefetching}
            onRefresh={() => void tsQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <View style={styles.kpiRow}>
          <AppCard padding={12} style={styles.kpiTile}>
            <RollingNumber value={summary.count} variant="h2" color={theme.brandPrimary} />
            <AppText variant="micro" color={theme.textSecondary}>
              Entries
            </AppText>
          </AppCard>
          <AppCard padding={12} style={styles.kpiTile}>
            <RollingNumber
              value={summary.totalHours}
              decimals={1}
              suffix="h"
              variant="h2"
              color={theme.accentInfo}
            />
            <AppText variant="micro" color={theme.textSecondary}>
              Logged Hours
            </AppText>
          </AppCard>
        </View>

        <MorphSegmentedControl
          options={FILTER_OPTS}
          value={filter}
          onChange={(val) => {
            impactLight();
            setFilter(val);
          }}
        />

        {feedback ? (
          <AppCard
            padding={12}
            style={{
              backgroundColor: feedback.isError ? theme.bgDangerSoft : theme.bgSuccessSoft,
              borderColor: feedback.isError ? theme.danger : theme.success,
              borderWidth: StyleSheet.hairlineWidth,
            }}
          >
            <AppText
              variant="captionSemiBold"
              color={feedback.isError ? theme.danger : theme.success}
            >
              {feedback.text}
            </AppText>
          </AppCard>
        ) : null}

        {canLockPeriod ? (
          <MorphActionButton
            state={lockState}
            idleLabel="Lock Current Period & Sync Payroll Overtime"
            loadingLabel="Syncing Payroll..."
            successLabel="Locked & Synced"
            errorLabel="Retry Lock"
            icon="lock"
            onPress={() => void handleLockCurrentMonth()}
          />
        ) : null}

        {tsQuery.isLoading ? (
          <ApprovalCardSkeleton count={4} />
        ) : tsQuery.isError ? (
          <ErrorState
            message="Unable to load team timesheets."
            onRetry={() => void tsQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            illustration="hours-logged"
            title="No Timesheets Found"
            message={`No ${filter.toLowerCase()} timesheet entries right now.`}
          />
        ) : (
          <View style={styles.stack}>
            {items.map((row) => {
              const id = asStr(row.id);
              const empName =
                (row.employee && typeof row.employee === 'object'
                  ? employeeDisplayName(row.employee as Record<string, unknown>)
                  : '') || asStr(row.employeeName, 'Employee');
              const hrs = asNum(row.hoursWorked ?? row.hours, 0);
              const projName = asStr(
                (row.project as Record<string, unknown> | undefined)?.name,
                'General Work'
              );
              const st = asStr(row.status, 'PENDING').toUpperCase();
              const isPending = st === 'PENDING';

              return (
                <SpringDraggableCard
                  key={id}
                  onSwipeRight={
                    isPending && id
                      ? () => decisionMutation.mutate({ id, action: 'approve' })
                      : undefined
                  }
                  onSwipeLeft={
                    isPending && id
                      ? () => decisionMutation.mutate({ id, action: 'reject' })
                      : undefined
                  }
                >
                  <GroupedSection disableViewToggle>
                    <GroupedRow
                      title={`${empName} · ${hrs.toFixed(1)}h`}
                      subtitle={`${formatShortDate(row.date)} · ${projName}${
                        row.description ? ` · ${asStr(row.description)}` : ''
                      }`}
                      leading={
                        <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                          <AppSymbol name="timer" size={18} color={theme.brandPrimary} weight="semibold" />
                        </View>
                      }
                      trailing={<AppBadge label={st} tone={statusTone(st)} />}
                      isLast={!isPending}
                    />
                    {isPending ? (
                      <GroupedRow isLast>
                        <View style={styles.actionRow}>
                          <View style={styles.flex}>
                            <AppButton
                              label="Reject"
                              variant="danger"
                              disabled={decisionMutation.isPending}
                              onPress={() => decisionMutation.mutate({ id, action: 'reject' })}
                            />
                          </View>
                          <View style={styles.flex}>
                            <AppButton
                              label="Approve"
                              variant="primary"
                              disabled={decisionMutation.isPending}
                              onPress={() => decisionMutation.mutate({ id, action: 'approve' })}
                            />
                          </View>
                        </View>
                      </GroupedRow>
                    ) : null}
                  </GroupedSection>
                </SpringDraggableCard>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  padded: { padding: 16 },
  scroll: { padding: 16, paddingBottom: 40, gap: 14 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiTile: { flex: 1, alignItems: 'center', gap: 4 },
  stack: { gap: 12 },
  actionRow: { flexDirection: 'row', gap: 10 },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
