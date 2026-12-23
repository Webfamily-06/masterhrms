import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AttendanceHistoryList } from '@/components/ess/attendance-history-list';
import {
  asStr,
  employeeDisplayName,
  formatShortDate,
  statusTone,
} from '@/components/ess/helpers';
import {
  HrApprovalsPanel,
  HrAttendancePanel,
  HrEmployeesPanel,
} from '@/components/hr/operations-panels';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { CircularProgress } from '@/components/ui/circular-progress';
import { DateTileBadge } from '@/components/ui/date-tile-badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { MasterHrmsHeroBanner, MasterHrmsQuickActionRow } from '@/components/ui/masterhrms-page-kit';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { type MasterHrmsAssetKey } from '@/constants/masterhrms-assets';
import { ApprovalCardSkeleton, AttendanceLogSkeleton } from '@/components/ui/skeletons';
import { SlideToPunch } from '@/components/ui/slide-to-punch';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type TeamApprovalItem, type TeamApprovalKind } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { usePeekGestureStore } from '@/store/peek-gesture-store';
import { useSheetStore } from '@/store/sheet-store';
import { concentricRadius, LayoutGrid, PeekGlassTokens, Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';
import { canAccessHrModule } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

const PUNCH_MODES: readonly {
  key: 'office_gps' | 'selfie_smart' | 'field_visit' | 'wfh';
  label: string;
  symbol: AppSymbolName;
  asset: MasterHrmsAssetKey;
}[] = [
  { key: 'office_gps', label: 'Office GPS', symbol: 'mappin.and.ellipse', asset: 'map_marker' },
  { key: 'selfie_smart', label: 'Selfie AI', symbol: 'camera', asset: 'camera' },
  { key: 'field_visit', label: 'Field Visit', symbol: 'safari', asset: 'visit' },
  { key: 'wfh', label: 'WFH', symbol: 'house', asset: 'business_building' },
];

type EmployeeTimeScope = 'attendance' | 'requests' | 'approvals';
type HrTimeScope = 'directory' | 'rollcall' | 'approvals';

function asApprovalKind(value: unknown): TeamApprovalKind {
  if (value === 'regularization' || value === 'profile_change') return value;
  return 'leave';
}

export default function AttendanceTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const shiftState = useAppStore((s) => s.shiftState);
  const setShiftState = useAppStore((s) => s.setShiftState);
  const setApprovalConfirm = useSheetStore((s) => s.setApprovalConfirm);
  const setApplicationStatus = useSheetStore((s) => s.setApplicationStatus);

  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;

  const [hrView, setHrView] = useState<HrTimeScope>('directory');
  const [empScope, setEmpScope] = useState<EmployeeTimeScope>('attendance');
  const [mode, setMode] = useState<(typeof PUNCH_MODES)[number]['key']>(shiftState.mode);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Tap Refresh GPS to acquire live device coordinates');
  const [loading, setLoading] = useState(false);
  const [punchError, setPunchError] = useState<string | null>(null);
  const [breakBusy, setBreakBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const setUnreadItems = usePeekGestureStore((s) => s.setUnreadItems);
  const openDraftComposer = usePeekGestureStore((s) => s.openDraftComposer);
  const focusedUnreadId = usePeekGestureStore((s) => s.focusedUnreadId);
  const unreadHopSeq = usePeekGestureStore((s) => s.unreadHopSeq);

  const { data: breakState, refetch: refetchBreak } = useQuery({
    queryKey: ['me-break-state'],
    queryFn: () => hrmsApi.getBreakState(),
    enabled: !isHrMode && empScope === 'attendance',
  });

  const {
    data: records = [],
    isLoading,
    isError,
    error,
    isRefetching: attendanceRefetching,
    refetch,
  } = useQuery({
    queryKey: ['me-attendance-records'],
    queryFn: () => hrmsApi.getAttendanceRecords({ scope: 'all', limit: 400 }),
    enabled: !isHrMode && empScope === 'attendance',
  });

  const myLeavesQuery = useQuery({
    queryKey: ['me-requests'],
    queryFn: () => hrmsApi.getLeaves(),
    enabled: !isHrMode,
  });

  const teamApprovalsQuery = useQuery<TeamApprovalItem[]>({
    queryKey: ['me-team-approvals'],
    queryFn: () => hrmsApi.getTeamApprovals(),
    enabled: !isHrMode,
  });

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
    if (isHrMode) return;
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
        route: '/(tabs)/attendance',
      };
    });
    const team = (teamApprovalsQuery.data || []).map((item, idx) => ({
      id: `team-${String(item.id || idx)}`,
      title: employeeDisplayName(item),
      subtitle: asStr(item.reason || item.title, 'Pending team approval'),
      status: 'PENDING',
      unread: true,
      route: '/(tabs)/attendance',
    }));
    setUnreadItems([...team, ...leaves]);
  }, [isHrMode, myLeavesQuery.data, setUnreadItems, teamApprovalsQuery.data]);

  // #4 Next Unread Hop: jump to matching segment when retapping Time tab
  useEffect(() => {
    if (isHrMode || !focusedUnreadId || unreadHopSeq <= 0) return;
    if (focusedUnreadId.startsWith('team-') && empScope !== 'approvals') {
      setEmpScope('approvals');
    } else if (focusedUnreadId.startsWith('leave-') && empScope !== 'requests') {
      setEmpScope('requests');
    }
    scrollRef.current?.scrollTo({ y: 220, animated: true });
  }, [empScope, focusedUnreadId, isHrMode, unreadHopSeq]);

  // ── HR WORKSPACE: PEOPLE, LIVE ROLL CALL & APPROVALS TAB ──
  if (isHrMode) {
    const canSeeRollCall = canAccessHrModule(user, 'attendance');
    const hrOptions: Array<{ key: HrTimeScope; label: string }> = [
      { key: 'directory', label: 'Directory' },
      ...(canSeeRollCall ? [{ key: 'rollcall' as const, label: 'Roll Call' }] : []),
      { key: 'approvals', label: 'Approvals' },
    ];
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Time & People' }} />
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
          ref={scrollRef as never}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        >
          <OfflineBanner />
          <SegmentedControl<HrTimeScope>
            value={hrView}
            onChange={setHrView}
            options={hrOptions}
          />
          <SwipeTabView
            tabs={hrOptions.map((o) => o.key)}
            value={hrView}
            onChange={setHrView}
            enabled={hrOptions.length > 1}
          >
            {hrView === 'rollcall' && canSeeRollCall ? (
              <HrAttendancePanel />
            ) : hrView === 'approvals' ? (
              <HrApprovalsPanel />
            ) : (
              <HrEmployeesPanel />
            )}
          </SwipeTabView>
        </LiquidScrollView>
        <LiquidGlassBackdrop />
      </View>
    );
  }

  // ── EMPLOYEE WORKSPACE: UNIFIED TIME (ATTENDANCE + LEAVE & REQUESTS + APPROVALS) ──
  const onBreak = Boolean(breakState?.breakStartedAt);
  const breakMinutes = Math.floor(Number(breakState?.totalBreakSeconds || 0) / 60);

  const handleToggleBreak = async () => {
    setBreakBusy(true);
    try {
      if (onBreak) {
        await hrmsApi.endBreak();
      } else {
        await hrmsApi.startBreak();
      }
      void notifySuccess();
      await refetchBreak();
    } catch (err: unknown) {
      void notifyError();
      setPunchError(err instanceof Error ? err.message : 'Unable to update break state.');
    } finally {
      setBreakBusy(false);
    }
  };

  const handleFetchGps = async () => {
    setPunchError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatus('Location permission denied');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({
        lat: Number(loc.coords.latitude.toFixed(4)),
        lng: Number(loc.coords.longitude.toFixed(4)),
      });
      setGpsStatus(`Locked (${loc.coords.latitude.toFixed(4)}, ${loc.coords.longitude.toFixed(4)})`);
    } catch {
      setGpsStatus('Unable to read GPS coordinates');
    }
  };

  const handlePunch = async () => {
    setLoading(true);
    setPunchError(null);
    const punchType = shiftState.checkedIn ? 'check_out' : 'check_in';
    try {
      await hrmsApi.punchAttendance({
        punchType,
        captureMode:
          mode === 'selfie_smart'
            ? 'selfie_mobile'
            : mode === 'field_visit'
              ? 'field_gps'
              : 'office_gps',
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      });
      void notifySuccess();
      setShiftState({
        checkedIn: punchType === 'check_in',
        checkInTime: punchType === 'check_in' ? new Date().toISOString() : shiftState.checkInTime,
        checkOutTime: punchType === 'check_out' ? new Date().toISOString() : null,
        mode,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-attendance-records'] }),
        queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
      ]);
    } catch (err: unknown) {
      void notifyError();
      setPunchError(err instanceof Error ? err.message : 'Unable to record attendance punch.');
    } finally {
      setLoading(false);
    }
  };

  const handleApprovalAction = async (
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
        await handleApprovalAction(id, action, requestKind, remarks);
      },
    });
    router.push('/sheets/approval-confirm' as Href);
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Time & Requests' }} />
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
        ref={scrollRef as never}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              attendanceRefetching ||
              myLeavesQuery.isRefetching ||
              teamApprovalsQuery.isRefetching
            }
            onRefresh={() => {
              if (empScope === 'attendance') void refetch();
              else if (empScope === 'requests') void myLeavesQuery.refetch();
              else void teamApprovalsQuery.refetch();
            }}
          />
        }
      >
        <OfflineBanner />

        <SegmentedControl<EmployeeTimeScope>
          value={empScope}
          onChange={setEmpScope}
          options={[
            { key: 'attendance', label: 'Attendance' },
            { key: 'requests', label: 'Requests', count: leaveCounts.pending },
            { key: 'approvals', label: 'Approvals', count: (teamApprovalsQuery.data || []).length },
          ]}
        />

        <SwipeTabView
          tabs={['attendance', 'requests', 'approvals'] as const}
          value={empScope}
          onChange={setEmpScope}
          style={styles.stackGap}
        >
          {/* ── 1. ATTENDANCE & PUNCH ── */}
          {empScope === 'attendance' ? (
            <>
              <MasterHrmsHeroBanner
                asset={shiftState.checkedIn ? 'time' : 'map_marker'}
                title={shiftState.checkedIn ? 'On Duty · Shift Active' : 'Attendance Check-In'}
                subtitle={gpsStatus}
                badgeLabel={shiftState.checkedIn ? 'Checked In' : undefined}
                tone={shiftState.checkedIn ? 'success' : 'brand'}
                stats={[
                  { label: 'Mode', value: PUNCH_MODES.find((p) => p.key === mode)?.label || 'Office GPS' },
                  { label: 'Break', value: onBreak ? `Active (${breakMinutes}m)` : `${breakMinutes}m` },
                  { label: 'Logs', value: String(records.length) },
                ]}
              />

              <MasterHrmsQuickActionRow
                actions={[
                  {
                    key: 'selfie',
                    label: 'Selfie AI',
                    asset: 'camera',
                    bg: theme.bgBrandSoft,
                    onPress: () => router.push('/ess/smart-punch'),
                  },
                  {
                    key: 'leave',
                    label: 'Apply Leave',
                    asset: 'leave',
                    bg: theme.bgSuccessSoft,
                    onPress: () => router.push('/sheets/apply-leave' as never),
                  },
                  {
                    key: 'regularize',
                    label: 'Regularize',
                    asset: 'clipboard',
                    bg: theme.bgWarningSoft,
                    onPress: () => router.push('/sheets/submit-regularization' as never),
                  },
                  {
                    key: 'offline',
                    label: 'Sync',
                    asset: 'location_routes',
                    bg: theme.bgVioletSoft,
                    onPress: () => router.push('/offline'),
                  },
                ]}
              />

              <AppCard padding={16} style={styles.heroCard}>
                <View style={styles.heroRow}>
                  <CircularProgress
                    progress={shiftState.checkedIn ? 0.65 : 0.12}
                    size={76}
                    strokeWidth={7}
                    color={shiftState.checkedIn ? theme.success : theme.brandPrimary}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={shiftState.checkedIn ? theme.success : theme.brandPrimary}
                    >
                      {shiftState.checkedIn ? 'ON' : 'IDLE'}
                    </AppText>
                  </CircularProgress>
                  <View style={styles.flex}>
                    <AppBadge
                      label={shiftState.checkedIn ? 'SHIFT ACTIVE' : 'NOT CLOCKED IN'}
                      tone={shiftState.checkedIn ? 'success' : 'warning'}
                    />
                    <AppText variant="h3" style={styles.mt4}>
                      {shiftState.checkedIn ? 'Slide to Clock Out' : 'Slide to Clock In'}
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                      {coords
                        ? `GPS Verified (${coords.lat}, ${coords.lng})`
                        : 'Tap Refresh GPS to lock location'}
                    </AppText>
                  </View>
                </View>

                <View style={styles.modeGrid}>
                  {PUNCH_MODES.map((m) => {
                    const active = mode === m.key;
                    return (
                      <Pressable
                        key={m.key}
                        onPress={() => setMode(m.key)}
                        style={[
                          styles.modeChip,
                          {
                            backgroundColor: active ? theme.bgBrandSoft : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <MasterHrmsAssetIcon name={m.asset} size={17} />
                        <AppText
                          variant="micro"
                          color={active ? theme.brandPrimary : theme.textSecondary}
                          numberOfLines={1}
                        >
                          {m.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                {punchError ? (
                  <AppText variant="caption" color={theme.danger}>
                    {punchError}
                  </AppText>
                ) : null}

                <SlideToPunch
                  checkedIn={shiftState.checkedIn}
                  loading={loading}
                  onPunch={() => void handlePunch()}
                />

                <View style={styles.rowGap}>
                  <AppButton
                    label="Refresh GPS"
                    variant="outline"
                    onPress={() => void handleFetchGps()}
                    style={styles.flex}
                  />
                  <AppButton
                    label={onBreak ? `End Break (${breakMinutes}m)` : `Start Break (${breakMinutes}m)`}
                    variant={onBreak ? 'danger' : 'soft'}
                    loading={breakBusy}
                    onPress={() => void handleToggleBreak()}
                    style={styles.flex}
                  />
                </View>
              </AppCard>

              <GroupedSection header="Attendance Tools" disableViewToggle>
                <GroupedRow
                  title="Submit Regularization / WFH"
                  subtitle="Correct missed punches or request work-from-home"
                  leading={
                    <MasterHrmsAssetIcon
                      name="clipboard"
                      size={20}
                      containerSize={36}
                      backgroundColor={theme.bgWarningSoft}
                      radius={Radius.sm}
                    />
                  }
                  onPress={() => router.push('/sheets/submit-regularization' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Timesheets, Shifts & Policies"
                  subtitle="Log project hours and inspect assigned shifts"
                  leading={
                    <MasterHrmsAssetIcon
                      name="history"
                      size={20}
                      containerSize={36}
                      backgroundColor={theme.bgInfoSoft}
                      radius={Radius.sm}
                    />
                  }
                  onPress={() => router.push('/ess/timesheet')}
                  showChevron
                  isLast
                />
              </GroupedSection>

              {isLoading ? (
                <AttendanceLogSkeleton />
              ) : isError ? (
                <ErrorState
                  message={error instanceof Error ? error.message : 'Unable to load attendance logs.'}
                  onRetry={() => void refetch()}
                />
              ) : (
                <AttendanceHistoryList
                  records={records}
                  showStatusFilter
                  emptyTitle="No Attendance Records Yet"
                  emptyMessage="Your daily check-ins, shift hours, and overtime logs will appear here."
                />
              )}
            </>
          ) : null}

          {/* ── 2. LEAVE & SELF-SERVICE REQUESTS (Absorbed from legacy requests tab) ── */}
          {empScope === 'requests' ? (
            <>
              <MasterHrmsHeroBanner
                asset="leave"
                title="Leaves & Requests"
                subtitle="Track leave applications, WFH & self-service forms"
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
                    key: 'profile-change',
                    label: 'Profile Req',
                    asset: 'profile',
                    bg: theme.bgVioletSoft,
                    onPress: () => router.push('/sheets/profile-change-request' as never),
                  },
                ]}
              />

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
                  message="Tap Leave above or ask Copilot to submit your first leave request."
                />
              ) : (
                <GroupedSection header="My Leave Applications" disableViewToggle>
                  {(myLeavesQuery.data || []).map((req, idx, arr) => {
                    const rawStatus = asStr(req.status, 'PENDING').toUpperCase();
                    const visualState: 'approved' | 'pending' | 'rejected' = rawStatus.includes('APPROV')
                      ? 'approved'
                      : rawStatus.includes('REJECT') ||
                          rawStatus.includes('DECLIN') ||
                          rawStatus.includes('CANCEL')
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
                          trailing={<AppBadge label={rawStatus} tone={statusTone(req.status)} />}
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
                              ctaLabel: visualState === 'rejected' ? 'Open Help Center' : 'Done',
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

          {/* ── 3. MANAGER TEAM APPROVALS ── */}
          {empScope === 'approvals' ? (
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
                <GroupedSection header="Pending Team Approvals" disableViewToggle>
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
  mt4: { marginTop: 4 },
  scroll: {
    paddingHorizontal: LayoutGrid.gutter,
    paddingTop: 14,
    paddingBottom: 112,
    gap: 20,
  },
  stackGap: { gap: 20 },
  heroCard: { gap: 14 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  modeChip: {
    width: '48.4%',
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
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
