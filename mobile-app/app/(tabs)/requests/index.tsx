import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  asNum,
  asStr,
  employeeDisplayName,
  formatCurrency,
  formatShortDate,
  statusTone,
} from '@/components/ess/helpers';
import { HrApprovalsPanel } from '@/components/hr/operations-panels';
import { TalentoAvatar, TalentoBalanceHeroCard } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { DateTileBadge } from '@/components/ui/date-tile-badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { getLiquidGlassStyle, LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { AnimatedCounter, LiquidScrollView, StaggerReveal } from '@/components/ui/motion-primitives';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton, PayrollSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, TeamApprovalItem, TeamApprovalKind } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';
import { canAccessEssModule } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

function asApprovalKind(value: unknown): TeamApprovalKind {
  if (value === 'regularization' || value === 'profile_change') return value;
  return 'leave';
}

export default function PayrollAndRequestsTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const setApprovalConfirm = useSheetStore((s) => s.setApprovalConfirm);
  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;

  const [scope, setScope] = useState<'mine' | 'payslips' | 'team'>('mine');
  const [balanceHidden, setBalanceHidden] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);

  const myLeavesQuery = useQuery({
    queryKey: ['me-requests'],
    queryFn: () => hrmsApi.getLeaves(),
    enabled: !isHrMode && scope === 'mine',
  });

  const payslipsQuery = useQuery({
    queryKey: ['ess-payslips'],
    queryFn: () => hrmsApi.getPayslips(),
    enabled: !isHrMode && scope === 'payslips',
    staleTime: 0, // Financial privacy: always refresh sensitive pay data
  });

  const teamApprovalsQuery = useQuery<TeamApprovalItem[]>({
    queryKey: ['me-team-approvals'],
    queryFn: () => hrmsApi.getTeamApprovals(),
    enabled: !isHrMode && scope === 'team',
  });

  const latestPayslipAmount = useMemo(() => {
    const list = payslipsQuery.data || [];
    if (list.length === 0) return '—';
    const latest = list[0];
    const net = asNum(latest.netPay ?? latest.netSalary, 0);
    return formatCurrency(net);
  }, [payslipsQuery.data]);

  const leaveCounts = useMemo(() => {
    const list = myLeavesQuery.data || [];
    let pending = 0;
    let approved = 0;
    for (const req of list) {
      const st = asStr(req.status).toUpperCase();
      if (st.includes('APPROV')) approved += 1;
      else if (st.includes('PEND')) pending += 1;
    }
    return { total: list.length, pending, approved };
  }, [myLeavesQuery.data]);

  // ── HR WORKSPACE: UNIFIED APPROVALS TAB ──
  if (isHrMode) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <LiquidGlassBackdrop />
        <Stack.Screen options={{ title: 'Approvals' }} />
        <OfflineBanner />
        <KeyboardAwareScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.scroll}
        >
          <HrApprovalsPanel />
        </KeyboardAwareScrollView>
      </View>
    );
  }

  // ── EMPLOYEE WORKSPACE: REQUESTS, OWN PAYSLIPS & TEAM APPROVALS ──
  const openTeamApprovalConfirm = (
    item: TeamApprovalItem,
    id: string,
    action: 'approve' | 'reject',
    requestKind: TeamApprovalKind = 'leave'
  ) => {
    setApprovalConfirm({
      title: action === 'approve' ? 'Approve Team Request' : 'Reject Team Request',
      requesterName: employeeDisplayName(item),
      requestType: requestKind.replace('_', ' ').toUpperCase(),
      summary: asStr(item.reason || item.title, 'Pending team approval'),
      action,
      onConfirm: async () => {
        await handleAction(id, action, requestKind);
      },
    });
    router.push('/sheets/approval-confirm' as Href);
  };

  const handleAction = async (
    id: string,
    action: 'approve' | 'reject',
    requestKind: TeamApprovalKind = 'leave'
  ) => {
    setActionError(null);
    try {
      await hrmsApi.actionTeamApproval(id, action, requestKind);
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-team-approvals'] }),
        queryClient.invalidateQueries({ queryKey: ['me-requests'] }),
      ]);
    } catch (err: unknown) {
      void notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to process approval decision.');
    }
  };

  const ewaEnabled = canAccessEssModule(user, 'ewa');

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Requests' }} />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'apply-leave',
            icon: 'plus',
            accessibilityLabel: 'Apply for Leave',
            onPress: () => router.push('/sheets/apply-leave' as never),
          },
        ]}
      />

      <OfflineBanner />

      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              payslipsQuery.isRefetching ||
              myLeavesQuery.isRefetching ||
              teamApprovalsQuery.isRefetching
            }
            onRefresh={() => {
              if (scope === 'mine') void myLeavesQuery.refetch();
              else if (scope === 'payslips') void payslipsQuery.refetch();
              else void teamApprovalsQuery.refetch();
            }}
          />
        }
      >
        <SegmentedControl
          value={scope}
          onChange={setScope}
          options={[
            { key: 'mine', label: 'My Requests' },
            { key: 'payslips', label: 'My Payslips' },
            { key: 'team', label: 'Approvals', count: (teamApprovalsQuery.data || []).length },
          ]}
        />

        {/* ── MY REQUESTS ── */}
        {scope === 'mine' ? (
          <>
            <View style={styles.summaryPair}>
              <StaggerReveal index={0} style={styles.flex}>
                <View
                  style={[
                    styles.summaryTile,
                    getLiquidGlassStyle(theme, 'card'),
                  ]}
                >
                  <View style={styles.summaryTopRow}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Pending
                    </AppText>
                    <View style={[styles.summaryIconBadge, { backgroundColor: theme.bgWarningSoft }]}>
                      <AppSymbol name="clock" size={14} color={theme.warning} weight="semibold" />
                    </View>
                  </View>
                  <AnimatedCounter value={leaveCounts.pending} variant="h2" color={theme.textPrimary} />
                  <AppText variant="micro" color={theme.textMuted}>
                    Awaiting decision
                  </AppText>
                </View>
              </StaggerReveal>
              <StaggerReveal index={1} style={styles.flex}>
                <View
                  style={[
                    styles.summaryTile,
                    getLiquidGlassStyle(theme, 'card'),
                  ]}
                >
                  <View style={styles.summaryTopRow}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Approved
                    </AppText>
                    <View style={[styles.summaryIconBadge, { backgroundColor: theme.bgSuccessSoft }]}>
                      <AppSymbol name="checkmark.circle" size={14} color={theme.success} weight="semibold" />
                    </View>
                  </View>
                  <AnimatedCounter value={leaveCounts.approved} variant="h2" color={theme.textPrimary} />
                  <AppText variant="micro" color={theme.textMuted}>
                    {`${leaveCounts.total} total requests`}
                  </AppText>
                </View>
              </StaggerReveal>
            </View>

            <View style={styles.quickActionRow}>
              <AppButton
                label="Apply Leave"
                variant="primary"
                onPress={() => router.push('/sheets/apply-leave' as never)}
                style={styles.flex}
              />
              <AppButton
                label="Submit Claim"
                variant="outline"
                onPress={() => router.push('/sheets/submit-claim' as never)}
                style={styles.flex}
              />
            </View>

            <GroupedSection header="Quick Request Forms" disableViewToggle>
              <GroupedRow
                title="Attendance Regularization / WFH"
                subtitle="Fix missed check-ins or request WFH"
                onPress={() => router.push('/sheets/submit-regularization' as never)}
                showChevron
              />
              <GroupedRow
                title="Profile / Bank Change Request"
                subtitle="Submit verified personal detail updates"
                onPress={() => router.push('/sheets/profile-change-request' as never)}
                showChevron
                isLast
              />
            </GroupedSection>

            {myLeavesQuery.isLoading ? (
              <ApprovalCardSkeleton count={3} />
            ) : myLeavesQuery.isError ? (
              <ErrorState
                message="Unable to load leave requests."
                onRetry={() => void myLeavesQuery.refetch()}
              />
            ) : (myLeavesQuery.data || []).length === 0 ? (
              <EmptyState
                illustration="leave-requests"
                title="No Leave Requests"
                message="Tap Apply Leave above to submit your first leave request."
              />
            ) : (
              <GroupedSection header="My Leave Applications">
                {(myLeavesQuery.data || []).map((req, idx, arr) => (
                  <GroupedRow
                    key={asStr(req.id) || String(idx)}
                    leading={<DateTileBadge date={asStr(req.startDate)} size={42} />}
                    title={asStr(
                      (req.leaveType as Record<string, unknown> | undefined)?.name || req.leaveTypeName,
                      'Leave'
                    )}
                    subtitle={`${formatShortDate(req.startDate)} → ${formatShortDate(req.endDate)} · ${asStr(req.reason, 'Personal')}`}
                    trailing={
                      <AppBadge label={asStr(req.status, 'PENDING').toUpperCase()} tone={statusTone(req.status)} />
                    }
                    isLast={idx === arr.length - 1}
                  />
                ))}
              </GroupedSection>
            )}
          </>
        ) : null}

        {/* ── MY PAYSLIPS (Employee's Own Confidential Payslips Only — Zero Colleague Salaries!) ── */}
        {scope === 'payslips' ? (
          payslipsQuery.isLoading ? (
            <PayrollSkeleton />
          ) : payslipsQuery.isError ? (
            <ErrorState
              message="Unable to load your payslips."
              onRetry={() => void payslipsQuery.refetch()}
            />
          ) : (
            <>
              <TalentoBalanceHeroCard
                label="Latest Net Pay"
                amountText={latestPayslipAmount}
                hidden={balanceHidden}
                onToggleHidden={() => setBalanceHidden((v) => !v)}
                actions={[
                  ...(ewaEnabled
                    ? [{ key: 'ewa', label: 'EWA', symbol: 'wallet' as const, onPress: () => router.push('/ess/ewa') }]
                    : []),
                  { key: 'payslips', label: 'Tax & CTC', symbol: 'creditcard', onPress: () => router.push('/ess/payroll') },
                  { key: 'expenses', label: 'Claims', symbol: 'receipt', onPress: () => router.push('/ess/expenses') },
                ]}
              />

              {(payslipsQuery.data || []).length === 0 ? (
                <EmptyState
                  illustration="receipts"
                  title="No Published Payslips Yet"
                  message="Your monthly payslips will appear here once HR finalizes payroll."
                />
              ) : (
                <GroupedSection header="My Published Payslips">
                  {(payslipsQuery.data || []).map((slip, idx, arr) => {
                    const net = asNum(slip.netPay ?? slip.netSalary, 0);
                    return (
                      <GroupedRow
                        key={asStr(slip.id) || String(idx)}
                        title={asStr(slip.monthLabel || slip.period || slip.title, 'Monthly Payslip')}
                        subtitle={formatShortDate(slip.payDate || slip.createdAt)}
                        trailing={
                          <View style={styles.trailingCol}>
                            <AppText variant="bodySemiBold" tabular>
                              {balanceHidden ? '₹ ••,•••' : formatCurrency(net)}
                            </AppText>
                            <AppBadge
                              label={asStr(slip.status, 'PAID').toUpperCase()}
                              tone={statusTone(slip.status)}
                            />
                          </View>
                        }
                        onPress={() => router.push('/ess/payroll')}
                        showChevron
                        isLast={idx === arr.length - 1}
                      />
                    );
                  })}
                </GroupedSection>
              )}
            </>
          )
        ) : null}

        {/* ── MANAGER TEAM APPROVALS ── */}
        {scope === 'team' ? (
          <>
            {actionError ? (
              <AppText variant="captionSemiBold" color={theme.danger}>
                {actionError}
              </AppText>
            ) : null}
            {teamApprovalsQuery.isLoading ? (
              <ApprovalCardSkeleton count={3} />
            ) : teamApprovalsQuery.isError ? (
              <ErrorState
                message="Unable to load team approvals."
                onRetry={() => void teamApprovalsQuery.refetch()}
              />
            ) : (teamApprovalsQuery.data || []).length === 0 ? (
              <EmptyState
                illustration="assignments"
                title="All Caught Up"
                message="No pending team requests awaiting your decision."
              />
            ) : (
              <GroupedSection header="Pending Team Approvals">
                {(teamApprovalsQuery.data || []).map((item, idx, arr) => {
                  const id = String(item.id || idx);
                  const kind = asApprovalKind(item.requestKind);
                  return (
                    <GroupedRow
                      key={id}
                      title={employeeDisplayName(item)}
                      subtitle={`${kind.replace('_', ' ').toUpperCase()} · ${asStr(item.reason || item.title, 'Pending approval')}`}
                      leading={
                        <TalentoAvatar
                          name={employeeDisplayName(item)}
                          avatarUrl={extractAvatarUrl(item)}
                          index={idx}
                          size={36}
                        />
                      }
                      trailing={
                        <View style={styles.actionRow}>
                          <Pressable
                            accessibilityLabel="Approve"
                            onPress={() => openTeamApprovalConfirm(item, id, 'approve', kind)}
                            style={[styles.iconActionBtn, { backgroundColor: theme.bgSuccessSoft }]}
                          >
                            <AppSymbol name="checkmark" size={14} color={theme.success} weight="semibold" />
                          </Pressable>
                          <Pressable
                            accessibilityLabel="Reject"
                            onPress={() => openTeamApprovalConfirm(item, id, 'reject', kind)}
                            style={[styles.iconActionBtn, { backgroundColor: theme.bgDangerSoft }]}
                          >
                            <AppSymbol name="xmark" size={14} color={theme.danger} weight="semibold" />
                          </Pressable>
                        </View>
                      }
                      isLast={idx === arr.length - 1}
                    />
                  );
                })}
              </GroupedSection>
            )}
          </>
        ) : null}
      </LiquidScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 110,
    gap: 14,
  },
  quickActionRow: { flexDirection: 'row', gap: 10 },
  summaryPair: { flexDirection: 'row', gap: 10 },
  summaryTile: {
    flex: 1,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 6,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trailingCol: { alignItems: 'flex-end', gap: 4 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
