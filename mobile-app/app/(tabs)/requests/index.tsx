import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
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
import {
  LiquidGlassBackdrop,
  LiquidGlassContainer,
  LiquidGlassSurface,
} from '@/components/ui/liquid-glass';
import { AnimatedCounter, LiquidScrollView, StaggerReveal } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { MasterHrmsHeroBanner, MasterHrmsQuickActionRow } from '@/components/ui/masterhrms-page-kit';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { ApprovalCardSkeleton, PayrollSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, TeamApprovalItem, TeamApprovalKind } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { usePeekGestureStore } from '@/store/peek-gesture-store';
import { useSheetStore } from '@/store/sheet-store';
import { PeekGlassTokens, Radius } from '@/theme/tokens';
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
  const setApplicationStatus = useSheetStore((s) => s.setApplicationStatus);
  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;

  const [scope, setScope] = useState<'mine' | 'payslips' | 'team'>('mine');
  const [balanceHidden, setBalanceHidden] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const inboxScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const setUnreadItems = usePeekGestureStore((s) => s.setUnreadItems);
  const openDraftComposer = usePeekGestureStore((s) => s.openDraftComposer);
  const focusedUnreadId = usePeekGestureStore((s) => s.focusedUnreadId);
  const unreadHopSeq = usePeekGestureStore((s) => s.unreadHopSeq);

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

  // Sync live pending requests & team approvals into PEEK #4 Next Unread Hop & #7 Pull-to-Peek
  useEffect(() => {
    const leaves = (myLeavesQuery.data || []).map((req, idx) => {
      const rawStatus = asStr(req.status, 'PENDING').toUpperCase();
      const leaveName = asStr(
        (req.leaveType as Record<string, unknown> | undefined)?.name || req.leaveTypeName,
        'Leave Request'
      );
      return {
        id: `leave-${asStr(req.id) || idx}`,
        title: leaveName,
        subtitle: `${formatShortDate(req.startDate)} → ${formatShortDate(req.endDate)} · ${asStr(req.reason, 'Personal')}`,
        status: rawStatus,
        unread: rawStatus.includes('PEND'),
        route: '/(tabs)/requests',
      };
    });
    const team = (teamApprovalsQuery.data || []).map((item, idx) => ({
      id: `team-${String(item.id || idx)}`,
      title: employeeDisplayName(item),
      subtitle: asStr(item.reason || item.title, 'Pending team approval'),
      status: 'PENDING',
      unread: true,
      route: '/(tabs)/requests',
    }));
    setUnreadItems([...team, ...leaves]);
  }, [myLeavesQuery.data, setUnreadItems, teamApprovalsQuery.data]);

  // #4 Next Unread Hop: switch to the matching tab scope & gently scroll down to the focused row
  useEffect(() => {
    if (!focusedUnreadId || unreadHopSeq <= 0) return;
    if (focusedUnreadId.startsWith('team-') && scope !== 'team') {
      setScope('team');
    } else if (focusedUnreadId.startsWith('leave-') && scope !== 'mine') {
      setScope('mine');
    }
    inboxScrollRef.current?.scrollTo({ y: 260, animated: true });
  }, [focusedUnreadId, scope, unreadHopSeq]);

  // ── HR WORKSPACE: UNIFIED APPROVALS TAB ──
  if (isHrMode) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Inbox & Approvals' }} />
        <HeaderToolbar
          placement="right"
          items={[
            {
              key: 'quick-draft',
              icon: 'square.and.pencil',
              accessibilityLabel: 'Compose quick dispatch',
              onPress: () => openDraftComposer('HR Approvals Inbox'),
            },
          ]}
        />
        <LiquidScrollView
          ref={inboxScrollRef as never}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        >
          <OfflineBanner />
          <HrApprovalsPanel />
        </LiquidScrollView>
        <LiquidGlassBackdrop />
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
      requireRemarksOnReject: true,
      onConfirm: async (remarks) => {
        await handleAction(id, action, requestKind, remarks);
      },
    });
    router.push('/sheets/approval-confirm' as Href);
  };

  const handleAction = async (
    id: string,
    action: 'approve' | 'reject',
    requestKind: TeamApprovalKind = 'leave',
    remarks?: string
  ) => {
    setActionError(null);
    try {
      await hrmsApi.actionTeamApproval(id, action, requestKind, remarks);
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
      <Stack.Screen options={{ title: 'Inbox & Requests' }} />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'quick-draft',
            icon: 'square.and.pencil',
            accessibilityLabel: 'Compose quick dispatch',
            onPress: () => openDraftComposer('HR & Manager Inbox'),
          },
          {
            key: 'apply-leave',
            icon: 'plus',
            accessibilityLabel: 'Apply for Leave',
            onPress: () => router.push('/sheets/apply-leave' as never),
          },
        ]}
      />

      <LiquidScrollView
        ref={inboxScrollRef as never}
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
        <OfflineBanner />
        <SegmentedControl
          value={scope}
          onChange={setScope}
          options={[
            { key: 'mine', label: 'My Requests' },
            { key: 'payslips', label: 'My Payslips' },
            { key: 'team', label: 'Approvals', count: (teamApprovalsQuery.data || []).length },
          ]}
        />

        <SwipeTabView
          tabs={['mine', 'payslips', 'team'] as const}
          value={scope}
          onChange={setScope}
          style={{ gap: 14 }}
        >
        {/* ── MY REQUESTS ── */}
        {scope === 'mine' ? (
          <>
            <MasterHrmsHeroBanner
              asset="leave"
              title="Leaves & Requests"
              subtitle="Track applications, approvals & self-service forms"
              badgeLabel={String(new Date().getFullYear())}
              tone="brand"
              stats={[
                { label: 'Pending', value: String(leaveCounts.pending) },
                { label: 'Approved', value: String(leaveCounts.approved) },
                { label: 'Total', value: String(leaveCounts.total) },
              ]}
            />

            <MasterHrmsQuickActionRow
              actions={[
                {
                  key: 'leave',
                  label: 'Leave',
                  asset: 'leave',
                  bg: theme.bgSuccessSoft,
                  onPress: () => router.push('/sheets/apply-leave' as never),
                },
                {
                  key: 'claim',
                  label: 'Expense',
                  asset: 'expense',
                  bg: theme.bgWarningSoft,
                  onPress: () => router.push('/sheets/submit-claim' as never),
                },
                {
                  key: 'reg',
                  label: 'Regularize',
                  asset: 'clipboard',
                  bg: theme.bgInfoSoft,
                  onPress: () => router.push('/sheets/submit-regularization' as never),
                },
                {
                  key: 'loan',
                  label: 'Loans',
                  asset: 'receive_cash',
                  bg: theme.bgVioletSoft,
                  onPress: () => router.push('/ess/expenses?tab=loans' as never),
                },
              ]}
            />

            <GroupedSection header="Quick Request Forms" disableViewToggle>
              <GroupedRow
                title="Attendance Regularization / WFH"
                subtitle="Fix missed check-ins or request WFH"
                leading={<MasterHrmsAssetIcon name="clipboard" size={20} containerSize={36} backgroundColor={theme.bgWarningSoft} radius={Radius.sm} />}
                onPress={() => router.push('/sheets/submit-regularization' as never)}
                showChevron
              />
              <GroupedRow
                title="Profile / Bank Change Request"
                subtitle="Submit verified personal detail updates"
                leading={<MasterHrmsAssetIcon name="profile" size={20} containerSize={36} backgroundColor={theme.bgInfoSoft} radius={Radius.sm} />}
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
                {(myLeavesQuery.data || []).map((req, idx, arr) => {
                  const rawStatus = asStr(req.status, 'PENDING').toUpperCase();
                  const visualState: 'approved' | 'pending' | 'rejected' = rawStatus.includes('APPROV')
                    ? 'approved'
                    : rawStatus.includes('REJECT') || rawStatus.includes('DECLIN') || rawStatus.includes('CANCEL')
                      ? 'rejected'
                      : 'pending';
                  const leaveName = asStr(
                    (req.leaveType as Record<string, unknown> | undefined)?.name || req.leaveTypeName,
                    'Leave'
                  );
                  const dateRange = `${formatShortDate(req.startDate)} → ${formatShortDate(req.endDate)}`;
                  const reasonText = asStr(req.reason, 'Personal');
                  const rowKey = `leave-${asStr(req.id) || idx}`;
                  const isHopFocused = focusedUnreadId === rowKey;
                  return (
                    <View
                      key={rowKey}
                      style={
                        isHopFocused
                          ? [
                              styles.unreadFocusHighlight,
                              {
                                backgroundColor:
                                  theme.mode === 'dark'
                                    ? PeekGlassTokens.cobaltFocusBgDark
                                    : PeekGlassTokens.cobaltFocusBgLight,
                                borderColor: PeekGlassTokens.cobalt,
                              },
                            ]
                          : undefined
                      }
                    >
                    <GroupedRow
                      leading={<DateTileBadge date={asStr(req.startDate)} size={42} />}
                      title={leaveName}
                      subtitle={`${dateRange} · ${reasonText}`}
                      trailing={
                        <AppBadge label={rawStatus} tone={statusTone(req.status)} />
                      }
                      showChevron
                      onPress={() => {
                        setApplicationStatus({
                          state: visualState,
                          title:
                            visualState === 'approved'
                              ? 'Application approved'
                              : visualState === 'rejected'
                                ? 'Application rejected'
                                : 'Application pending',
                          subtitle:
                            visualState === 'approved'
                              ? `${leaveName} (${dateRange}) has been approved.`
                              : visualState === 'rejected'
                                ? `${leaveName} (${dateRange}) could not be approved based on the provided details.`
                                : `We are currently reviewing your ${leaveName.toLowerCase()} request (${dateRange}).`,
                          requestType: leaveName,
                          referenceId: asStr(req.id).slice(0, 8).toUpperCase() || undefined,
                          helperNote:
                            visualState === 'rejected'
                              ? 'For any questions, please reach out to HR or your reporting manager.'
                              : visualState === 'approved'
                                ? 'Your leave balance and attendance calendar have been updated.'
                                : 'You will be notified immediately once your manager responds.',
                          ctaLabel:
                            visualState === 'rejected'
                              ? 'Open Help Center'
                              : 'Done',
                          onCtaPress:
                            visualState === 'rejected'
                              ? () => router.push('/apps/tickets' as Href)
                              : undefined,
                        });
                        router.push('/sheets/application-status' as Href);
                      }}
                      isLast={idx === arr.length - 1}
                    />
                    </View>
                  );
                })}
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
              <MasterHrmsHeroBanner
                asset="salary"
                title="Payroll & Payslips"
                subtitle="Confidential salary statements & tax forms"
                badgeLabel={String(new Date().getFullYear())}
                tone="violet"
                highlightLabel="Latest Net Pay"
                highlightValue={balanceHidden ? '₹ ••,•••' : latestPayslipAmount}
                highlightSub="Tap eye icon to toggle privacy mask"
                masked={balanceHidden}
                onToggleMask={() => setBalanceHidden((v) => !v)}
                stats={[
                  { label: 'Payslips', value: String((payslipsQuery.data || []).length) },
                  { label: 'Latest', value: asStr((payslipsQuery.data || [])[0]?.monthLabel || (payslipsQuery.data || [])[0]?.period, '—') },
                  { label: 'Status', value: asStr((payslipsQuery.data || [])[0]?.status, 'READY').toUpperCase() },
                ]}
              />

              <MasterHrmsQuickActionRow
                actions={[
                  {
                    key: 'payroll',
                    label: 'Tax & CTC',
                    asset: 'salary',
                    bg: theme.bgInfoSoft,
                    onPress: () => router.push('/ess/payroll'),
                  },
                  {
                    key: 'claims',
                    label: 'Expenses',
                    asset: 'expense',
                    bg: theme.bgWarningSoft,
                    onPress: () => router.push('/ess/expenses'),
                  },
                  {
                    key: 'loans',
                    label: 'Loans',
                    asset: 'receive_cash',
                    bg: theme.bgSuccessSoft,
                    onPress: () => router.push('/ess/expenses?tab=loans' as never),
                  },
                  ...(ewaEnabled
                    ? [
                        {
                          key: 'ewa',
                          label: 'EWA',
                          asset: 'money' as const,
                          bg: theme.bgVioletSoft,
                          onPress: () => router.push('/ess/ewa'),
                        },
                      ]
                    : []),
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
                        leading={<MasterHrmsAssetIcon name="file_pdf" size={22} containerSize={38} backgroundColor={theme.bgBrandSoft} radius={Radius.sm} />}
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
                  const rowKey = `team-${id}`;
                  const isHopFocused = focusedUnreadId === rowKey;
                  return (
                    <View
                      key={rowKey}
                      style={
                        isHopFocused
                          ? [
                              styles.unreadFocusHighlight,
                              {
                                backgroundColor:
                                  theme.mode === 'dark'
                                    ? PeekGlassTokens.cobaltFocusBgDark
                                    : PeekGlassTokens.cobaltFocusBgLight,
                                borderColor: PeekGlassTokens.cobalt,
                              },
                            ]
                          : undefined
                      }
                    >
                    <GroupedRow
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
                    </View>
                  );
                })}
              </GroupedSection>
            )}
          </>
        ) : null}
        </SwipeTabView>
      </LiquidScrollView>
      <LiquidGlassBackdrop />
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
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadFocusHighlight: {
    borderWidth: 1.5,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    marginHorizontal: 4,
    marginVertical: 2,
    overflow: 'hidden',
  },
});
