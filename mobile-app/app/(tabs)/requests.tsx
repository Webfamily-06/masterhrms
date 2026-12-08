import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Plus, X } from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, TeamApprovalItem, TeamApprovalKind } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function asApprovalKind(value: unknown): TeamApprovalKind {
  if (value === 'regularization' || value === 'profile_change') {
    return value;
  }
  return 'leave';
}

export default function RequestsTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [scope, setScope] = useState<'mine' | 'team'>('mine');
  const [statusFilter, setStatusFilter] = useState('All');

  const {
    data: myLeaves = [],
    isLoading: loadingMine,
    isError: errorMine,
    error: mineErr,
    refetch: refetchMine,
  } = useQuery({
    queryKey: ['me-requests'],
    queryFn: () => hrmsApi.getLeaves(),
    enabled: scope === 'mine',
  });

  const {
    data: teamApprovals = [],
    isLoading: loadingTeam,
    isError: errorTeam,
    error: teamErr,
    refetch: refetchTeam,
  } = useQuery<TeamApprovalItem[]>({
    queryKey: ['me-team-approvals'],
    queryFn: () => hrmsApi.getTeamApprovals(),
    enabled: scope === 'team',
  });

  const [actionError, setActionError] = useState<string | null>(null);

  const handleAction = async (
    id: string,
    action: 'approve' | 'reject',
    requestKind: TeamApprovalKind = 'leave'
  ) => {
    setActionError(null);
    try {
      await hrmsApi.actionTeamApproval(id, action, requestKind);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-team-approvals'] }),
        queryClient.invalidateQueries({ queryKey: ['me-leaves'] }),
      ]);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to process approval decision.');
    }
  };

  const filteredMine = myLeaves.filter(
    (r) =>
      statusFilter === 'All' ||
      String(r.status || '').toLowerCase() === statusFilter.toLowerCase()
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <OfflineBanner />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => (scope === 'mine' ? void refetchMine() : void refetchTeam())}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <AppText variant="h1">Requests</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Leave Applications &amp; Team Approvals
            </AppText>
          </View>
          <Pressable
            onPress={() => router.push('/ess/leave')}
            style={[styles.newBtn, { backgroundColor: theme.brandPrimary }]}
          >
            <Plus size={18} color="#FFFFFF" />
            <AppText variant="captionSemiBold" color="#FFFFFF">
              New
            </AppText>
          </Pressable>
        </View>

        <View style={[styles.segment, { backgroundColor: theme.bgSurfaceAlt }]}>
          {[
            ['mine', 'My Requests'],
            ['team', 'Team Approvals'],
          ].map(([key, label]) => {
            const active = scope === key;
            return (
              <Pressable
                key={key}
                onPress={() => setScope(key as 'mine' | 'team')}
                style={[styles.segBtn, active ? { backgroundColor: theme.bgSurface } : undefined]}
              >
                <AppText
                  variant="captionSemiBold"
                  color={active ? theme.brandPrimary : theme.textSecondary}
                >
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {scope === 'mine' ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {['All', 'Pending', 'Approved', 'Rejected'].map((f) => {
                const active = statusFilter === f;
                return (
                  <Pressable
                    key={f}
                    onPress={() => setStatusFilter(f)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.accentInfo : theme.bgSurface,
                        borderColor: active ? theme.accentInfo : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? '#FFFFFF' : theme.textSecondary}>
                      {f}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>

            {loadingMine ? <LoadingState message="Loading your requests..." /> : null}
            {errorMine ? (
              <ErrorState
                message={mineErr instanceof Error ? mineErr.message : 'Unable to load requests.'}
                onRetry={() => void refetchMine()}
              />
            ) : null}
            {!loadingMine && !errorMine && filteredMine.length === 0 ? (
              <EmptyState
                title="No Leave Requests"
                message="You haven't submitted any requests matching this filter yet."
                actionLabel="Apply Leave"
                onAction={() => router.push('/ess/leave')}
              />
            ) : null}
            {!loadingMine &&
              !errorMine &&
              filteredMine.map((item, idx) => (
                <AppCard key={String(item.id || idx)} padding={14} style={styles.reqCard}>
                  <View style={styles.rowBetween}>
                    <AppBadge label={String((item.leaveType as { name?: string })?.name || 'Leave')} tone="info" />
                    <AppBadge
                      label={String(item.status || 'pending').toUpperCase()}
                      tone={
                        String(item.status).toLowerCase() === 'pending'
                          ? 'warning'
                          : String(item.status).toLowerCase() === 'rejected'
                            ? 'danger'
                            : 'success'
                      }
                    />
                  </View>
                  <AppText variant="cardTitle">{String(item.reason || 'Leave Request')}</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {item.startDate ? new Date(String(item.startDate)).toLocaleDateString() : ''} –{' '}
                    {item.endDate ? new Date(String(item.endDate)).toLocaleDateString() : ''}
                  </AppText>
                </AppCard>
              ))}
          </>
        ) : (
          <>
            {loadingTeam ? <LoadingState message="Loading team approvals..." /> : null}
            {errorTeam ? (
              <ErrorState
                message={teamErr instanceof Error ? teamErr.message : 'Unable to load approvals.'}
                onRetry={() => void refetchTeam()}
              />
            ) : null}
            {!loadingTeam && !errorTeam && teamApprovals.length === 0 ? (
              <EmptyState
                title="No Pending Team Approvals"
                message="All team leave and regularization requests are up to date."
              />
            ) : null}
            {actionError ? (
              <AppText variant="caption" color={theme.danger}>
                {actionError}
              </AppText>
            ) : null}
            {!loadingTeam &&
              !errorTeam &&
              teamApprovals.map((item, idx) => {
                const empObj = (item.employee || {}) as Record<string, unknown>;
                const empDisplayName =
                  asStr(item.employeeName) ||
                  [asStr(empObj.firstName), asStr(empObj.lastName)].filter(Boolean).join(' ') ||
                  'Team Member';
                const kind = asApprovalKind(item.requestKind);
                return (
                <AppCard key={String(item.id || idx)} padding={16} style={styles.reqCard}>
                  <View style={styles.rowBetween}>
                    <AppText variant="cardTitle">
                      {empDisplayName}
                    </AppText>
                    <AppBadge label={String(item.status || 'Pending')} tone="warning" />
                  </View>
                  <AppText variant="bodyMedium">{String(item.reason || item.title || item.fieldCategory || 'Approval Request')}</AppText>
                  <View style={styles.actionRow}>
                    <AppButton
                      label="Approve"
                      variant="success"
                      onPress={() => void handleAction(String(item.id ?? ''), 'approve', kind)}
                      icon={<Check size={16} color="#FFFFFF" />}
                      style={styles.flex}
                    />
                    <AppButton
                      label="Reject"
                      variant="outline"
                      onPress={() => void handleAction(String(item.id ?? ''), 'reject', kind)}
                      icon={<X size={16} color={theme.danger} />}
                      style={styles.flex}
                    />
                  </View>
                </AppCard>
                );
              })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  segment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.md,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.sm + 2,
    alignItems: 'center',
  },
  filterRow: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  reqCard: { gap: 8 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
});
