import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AttendanceHistoryList } from '@/components/ess/attendance-history-list';
import {
  BreakStopwatchCard,
  LeaveBalanceProgressCard,
  LeaveDetailAndCancelModal,
  MonthlyAttendanceSummaryCard,
} from '@/components/ess/attendance-break-leave-widgets';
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
import { ApiError } from '@/services/api';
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
type AttendanceRangeTab = 'today' | 'week' | 'month';
type HrTimeScope = 'directory' | 'rollcall' | 'approvals';

function formatCheckInClock(iso?: string | null): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatWorkDuration(checkInIso?: string | null, fallbackHours = 0): string {
  if (checkInIso) {
    const start = new Date(checkInIso).getTime();
    if (!Number.isNaN(start)) {
      const mins = Math.max(0, Math.floor((Date.now() - start) / 60_000));
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return `${h}h ${m}m`;
    }
  }
  const totalMins = Math.max(0, Math.round(fallbackHours * 60));
  return `${Math.floor(totalMins / 60)}h ${totalMins % 60}m`;
}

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
  const queueOfflinePunch = useAppStore((s) => s.queueOfflinePunch);
  const isOnline = useAppStore((s) => s.isOnline);
  const setApprovalConfirm = useSheetStore((s) => s.setApprovalConfirm);
  const setApplicationStatus = useSheetStore((s) => s.setApplicationStatus);

  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;

  const [hrView, setHrView] = useState<HrTimeScope>('directory');
  const [empScope, setEmpScope] = useState<EmployeeTimeScope>('attendance');
  const [attendanceRange, setAttendanceRange] = useState<AttendanceRangeTab>('today');
  const [mode, setMode] = useState<(typeof PUNCH_MODES)[number]['key']>(shiftState.mode);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Tap Refresh GPS to acquire live device coordinates');
  const [loading, setLoading] = useState(false);
  const punchInFlightRef = useRef(false);
  const [punchError, setPunchError] = useState<string | null>(null);
  const [punchNotice, setPunchNotice] = useState<string | null>(null);
  const [breakBusy, setBreakBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedLeaveDetail, setSelectedLeaveDetail] = useState<Record<string, unknown> | null>(null);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const setUnreadItems = usePeekGestureStore((s) => s.setUnreadItems);
  const openDraftComposer = usePeekGestureStore((s) => s.openDraftComposer);
  const focusedUnreadId = usePeekGestureStore((s) => s.focusedUnreadId);
  const unreadHopSeq = usePeekGestureStore((s) => s.unreadHopSeq);

  const { data: attendanceStatus, refetch: refetchStatus } = useQuery({
    queryKey: ['me-attendance-status'],
    queryFn: () => hrmsApi.getAttendanceStatus(),
    enabled: !isHrMode && empScope === 'attendance',
  });

  // P4-HR09-011: Hydrate shiftState strictly from authoritative /api/v1/me/attendance/status
  // so web/kiosk clock-outs clear stale local checkedIn state.
  useEffect(() => {
    if (isHrMode || !attendanceStatus || typeof attendanceStatus.isCheckedIn !== 'boolean') return;
    setShiftState({
      checkedIn: attendanceStatus.isCheckedIn,
      checkInTime: typeof attendanceStatus.checkInTime === 'string' ? attendanceStatus.checkInTime : null,
      checkOutTime: typeof attendanceStatus.checkOutTime === 'string' ? attendanceStatus.checkOutTime : null,
    });
  }, [attendanceStatus, isHrMode, setShiftState]);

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

  const weekStripDays = useMemo(() => {
    const now = new Date();
    const dayOfWeek = (now.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const monday = new Date(now);
    monday.setDate(now.getDate() - dayOfWeek);
    const byDate = new Map<string, string>();
    for (const r of records) {
      const iso = asStr(r.date || r.attendanceDate || r.createdAt).slice(0, 10);
      if (iso) byDate.set(iso, asStr(r.status).toLowerCase());
    }
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const todayIso = now.toISOString().slice(0, 10);
    return labels.map((label, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const iso = d.toISOString().slice(0, 10);
      return {
        label,
        dayNum: String(d.getDate()).padStart(2, '0'),
        monthShort: d.toLocaleDateString('en-IN', { month: 'short' }),
        iso,
        isToday: iso === todayIso,
        status: byDate.get(iso) || '',
      };
    });
  }, [records]);

  const summaryCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    for (const r of records) {
      const s = asStr(r.status).toLowerCase();
      if (s === 'present') present += 1;
      else if (s === 'late') late += 1;
      else if (s === 'absent') absent += 1;
    }
    return { present, absent, late };
  }, [records]);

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
  const onBreak = Boolean(
    breakState?.onBreak || breakState?.breakStartedAt || breakState?.activeBreak
  );
  const breakMinutes = Math.floor(
    Number(
      breakState?.totalBreakSeconds ??
        Number(breakState?.totalMinutesToday ?? 0) * 60
    ) / 60
  );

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

  const handlePunch = async (): Promise<boolean> => {
    if (loading || punchInFlightRef.current) return false;
    setPunchError(null);
    setPunchNotice(null);

    // P4-HR09-011: Selfie AI requires live camera capture via SmartPunchPanel; never send selfie_mobile without selfiePhotoUrl.
    if (mode === 'selfie_smart') {
      router.push('/ess/smart-punch' as Href);
      return false;
    }

    punchInFlightRef.current = true;
    setLoading(true);
    const punchType = shiftState.checkedIn ? 'check_out' : 'check_in';
    const captureMode: 'office_gps' | 'field_gps' | 'wfh' =
      mode === 'field_visit' ? 'field_gps' : mode === 'wfh' ? 'wfh' : 'office_gps';
    const nowIso = new Date().toISOString();
    const punchUuid = Crypto.randomUUID();

    try {
      if (!isOnline) {
        await queueOfflinePunch({
          offlineClientUuid: punchUuid,
          punchType,
          captureMode: mode === 'field_visit' ? 'field_gps' : mode === 'wfh' ? 'wfh' : 'offline_sync',
          punchTime: nowIso,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          note: mode === 'wfh' ? 'Work From Home (Offline)' : 'Buffered offline on Attendance tab',
        });
        void notifySuccess();
        setShiftState({
          checkedIn: punchType === 'check_in',
          checkInTime: punchType === 'check_in' ? nowIso : shiftState.checkInTime,
          checkOutTime: punchType === 'check_out' ? nowIso : null,
          mode,
        });
        setPunchNotice('Offline punch buffered locally. It will sync automatically on reconnect.');
        return true;
      }

      const res = await hrmsApi.punchAttendance({
        punchType,
        captureMode,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        note: mode === 'wfh' ? 'Work From Home' : undefined,
        idempotencyKey: `punch-${punchUuid}`,
      });

      // Never mark locally checked-in when server flags punch as unsynced to core attendance
      if (res && res.syncedToCoreAttendance === false) {
        void notifyError();
        setPunchError(
          asStr(
            res.message || res.reason,
            'Punch flagged for verification and not synced to core attendance. Complete verification in Smart Punch.'
          )
        );
        return false;
      }

      void notifySuccess();
      setShiftState({
        checkedIn: punchType === 'check_in',
        checkInTime: punchType === 'check_in' ? nowIso : shiftState.checkInTime,
        checkOutTime: punchType === 'check_out' ? nowIso : null,
        mode,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-attendance-records'] }),
        queryClient.invalidateQueries({ queryKey: ['me-attendance-status'] }),
        queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
      ]);
      return true;
    } catch (err: unknown) {
      const isNetworkFailure =
        (err instanceof ApiError &&
          (err.status === 0 || err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT')) ||
        (err instanceof Error && /network|unable to reach|timed out/i.test(err.message));

      if (isNetworkFailure) {
        await queueOfflinePunch({
          offlineClientUuid: punchUuid,
          punchType,
          captureMode: mode === 'field_visit' ? 'field_gps' : mode === 'wfh' ? 'wfh' : 'offline_sync',
          punchTime: nowIso,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          note: mode === 'wfh' ? 'Work From Home (Offline Fallback)' : 'Queued after network error',
        });
        void notifySuccess();
        setShiftState({
          checkedIn: punchType === 'check_in',
          checkInTime: punchType === 'check_in' ? nowIso : shiftState.checkInTime,
          checkOutTime: punchType === 'check_out' ? nowIso : null,
          mode,
        });
        setPunchNotice('Network unavailable — punch saved to Offline Sync queue for automatic retry.');
        return true;
      }

      void notifyError();
      setPunchError(err instanceof Error ? err.message : 'Unable to record attendance punch.');
      return false;
    } finally {
      punchInFlightRef.current = false;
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
              if (empScope === 'attendance') {
                void refetch();
                void refetchStatus();
                void refetchBreak();
              } else if (empScope === 'requests') void myLeavesQuery.refetch();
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
          {/* ── 1. ATTENDANCE & PUNCH (Reference 6.19.54 PM & 6.20.36 PM) ── */}
          {empScope === 'attendance' ? (
            <>
              {/* 3-Pill Range Switcher: Today | This Week | This Month */}
              <View style={styles.rangePillRow}>
                {(
                  [
                    { key: 'today', label: 'Today' },
                    { key: 'week', label: 'This Week' },
                    { key: 'month', label: 'This Month' },
                  ] as const
                ).map((tab) => {
                  const active = attendanceRange === tab.key;
                  return (
                    <Pressable
                      key={tab.key}
                      testID={`attendance-range-${tab.key}`}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      onPress={() => setAttendanceRange(tab.key)}
                      style={[
                        styles.rangePill,
                        {
                          backgroundColor: active
                            ? theme.mode === 'dark'
                              ? theme.brandPrimary
                              : '#18181B'
                            : theme.bgSurface,
                          borderColor: active ? 'transparent' : theme.border,
                        },
                      ]}
                    >
                      <AppText
                        variant="captionSemiBold"
                        color={active ? '#FFFFFF' : theme.textSecondary}
                      >
                        {tab.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {attendanceRange === 'today' ? (
                <>
                  {/* Concentric Progress Ring Hero Card (Reference 6.19.54 PM) */}
                  <View
                    style={[
                      styles.attHeroCard,
                      {
                        backgroundColor: theme.bgBrandSoft,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View style={styles.attHeroTop}>
                      <CircularProgress
                        progress={shiftState.checkedIn ? 0.72 : 0.14}
                        secondaryProgress={Math.min(1, breakMinutes / 60)}
                        showThumbDot
                        size={132}
                        strokeWidth={11}
                        color={shiftState.checkedIn ? theme.success : theme.brandPrimary}
                      >
                        <AppText variant="micro" color={theme.textSecondary}>
                          {shiftState.checkedIn ? 'Checked In' : 'Ready'}
                        </AppText>
                        <AppText variant="h3" color={theme.textPrimary} tabular>
                          {shiftState.checkedIn ? formatCheckInClock(shiftState.checkInTime) : '--:--'}
                        </AppText>
                        <AppText variant="micro" color={theme.textMuted}>
                          {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                        </AppText>
                      </CircularProgress>

                      <View style={styles.attHeroStatsCol}>
                        <View style={styles.attStatItem}>
                          <AppSymbol name="clock" size={16} color={theme.textSecondary} />
                          <View>
                            <AppText variant="micro" color={theme.textSecondary}>
                              Work Hours
                            </AppText>
                            <AppText variant="h3" color={theme.textPrimary} tabular>
                              {formatWorkDuration(shiftState.checkInTime, 0)}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.attStatItem}>
                          <AppSymbol name="cup.and.saucer" size={16} color={theme.textSecondary} />
                          <View>
                            <AppText variant="micro" color={theme.textSecondary}>
                              Break Time
                            </AppText>
                            <AppText variant="h3" color={theme.textPrimary} tabular>
                              {`${breakMinutes}m`}
                            </AppText>
                          </View>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void handleFetchGps()}
                          style={[styles.gpsMiniPill, { backgroundColor: theme.bgSurface }]}
                        >
                          <AppSymbol name="mappin.and.ellipse" size={13} color={theme.brandPrimary} />
                          <AppText variant="micro" color={theme.brandPrimary} numberOfLines={1}>
                            {coords ? `${coords.lat}, ${coords.lng}` : 'Lock GPS'}
                          </AppText>
                        </Pressable>
                      </View>
                    </View>

                    {/* Compact Punch Mode Chips */}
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
                                backgroundColor: active ? theme.bgSurface : 'rgba(255,255,255,0.55)',
                                borderColor: active ? theme.brandPrimary : theme.border,
                              },
                            ]}
                          >
                            <MasterHrmsAssetIcon name={m.asset} size={16} />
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
                    {punchNotice ? (
                      <AppText variant="captionSemiBold" color={theme.accentInfo}>
                        {punchNotice}
                      </AppText>
                    ) : null}

                    {/* Reference Dark Obsidian Full-Width Pill CTA (Check Out → / Check In →) */}
                    <Pressable
                      testID="attendance-hero-punch-cta"
                      accessibilityRole="button"
                      disabled={loading}
                      onPress={() => void handlePunch()}
                      style={[
                        styles.heroObsidianCta,
                        {
                          backgroundColor:
                            theme.mode === 'dark' ? theme.brandPrimary : '#18181B',
                        },
                      ]}
                    >
                      <View style={styles.flex} />
                      <AppText variant="bodySemiBold" color="#FFFFFF">
                        {loading
                          ? 'Recording...'
                          : mode === 'selfie_smart'
                            ? 'Open Selfie AI Camera'
                            : shiftState.checkedIn
                              ? 'Check Out'
                              : 'Check In'}
                      </AppText>
                      <View style={[styles.flex, styles.alignEnd]}>
                        <AppSymbol name="arrow.right" size={18} color="#FFFFFF" weight="semibold" />
                      </View>
                    </Pressable>
                  </View>

                  {/* 4 Quick Action Tiles: Break | Regularize | Overtime | Logs (Reference 6.19.54 PM) */}
                  <View style={styles.quickAction4Row}>
                    {(
                      [
                        {
                          key: 'break',
                          label: onBreak ? 'End Break' : 'Break',
                          icon: 'cup.and.saucer' as AppSymbolName,
                          onPress: () => void handleToggleBreak(),
                        },
                        {
                          key: 'regularize',
                          label: 'Regularize',
                          icon: 'doc' as AppSymbolName,
                          onPress: () => router.push('/sheets/submit-regularization' as never),
                        },
                        {
                          key: 'overtime',
                          label: 'Overtime',
                          icon: 'clock' as AppSymbolName,
                          onPress: () => router.push('/sheets/submit-regularization?mode=overtime' as never),
                        },
                        {
                          key: 'logs',
                          label: 'Logs',
                          icon: 'chart.bar' as AppSymbolName,
                          onPress: () => setAttendanceRange('month'),
                        },
                      ] as const
                    ).map((tile) => (
                      <Pressable
                        key={tile.key}
                        testID={`att-quick-${tile.key}`}
                        accessibilityRole="button"
                        onPress={tile.onPress}
                        style={[
                          styles.quickTileBox,
                          { backgroundColor: theme.bgSurface, borderColor: theme.border },
                        ]}
                      >
                        <AppSymbol
                          name={tile.icon}
                          size={21}
                          color={tile.key === 'break' && onBreak ? theme.danger : theme.textPrimary}
                          weight="semibold"
                        />
                        <AppText variant="micro" color={theme.textPrimary} numberOfLines={1}>
                          {tile.label}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>

                  {/* This Week 7-Day Dot Strip (Reference 6.19.54 PM) */}
                  <AppCard padding={16} style={styles.heroCard}>
                    <View style={styles.rowBetween}>
                      <AppText variant="cardTitle" color={theme.textPrimary}>
                        This Week
                      </AppText>
                      <Pressable accessibilityRole="button" onPress={() => setAttendanceRange('week')}>
                        <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                          View All
                        </AppText>
                      </Pressable>
                    </View>
                    <View style={styles.weekStripRow}>
                      {weekStripDays.map((d) => {
                        const dotColor =
                          d.status === 'present'
                            ? theme.success
                            : d.status === 'late'
                              ? theme.warning
                              : d.status === 'absent'
                                ? theme.danger
                                : theme.border;
                        return (
                          <View
                            key={d.iso}
                            style={[
                              styles.weekDayCell,
                              d.isToday ? { backgroundColor: theme.bgBrandSoft } : null,
                            ]}
                          >
                            <AppText variant="micro" color={theme.textSecondary}>
                              {d.label}
                            </AppText>
                            <AppText
                              variant="bodySemiBold"
                              color={d.isToday ? theme.brandPrimary : theme.textPrimary}
                              tabular
                            >
                              {d.dayNum}
                            </AppText>
                            <View style={[styles.weekStatusDot, { backgroundColor: dotColor }]} />
                          </View>
                        );
                      })}
                    </View>
                  </AppCard>

                  {/* Attendance Summary 3-Column Strip (Reference 6.19.54 PM) */}
                  <AppCard padding={16} style={styles.heroCard}>
                    <View style={styles.rowBetween}>
                      <AppText variant="cardTitle" color={theme.textPrimary}>
                        Attendance Summary
                      </AppText>
                      <Pressable accessibilityRole="button" onPress={() => setAttendanceRange('month')}>
                        <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                          View All
                        </AppText>
                      </Pressable>
                    </View>
                    <View style={styles.summary3Row}>
                      <View style={styles.summary3Cell}>
                        <View style={styles.summaryDotRow}>
                          <View style={[styles.weekStatusDot, { backgroundColor: theme.success }]} />
                          <AppText variant="micro" color={theme.textSecondary}>Present</AppText>
                        </View>
                        <AppText variant="h2" color={theme.textPrimary} tabular>
                          {String(summaryCounts.present)}
                        </AppText>
                        <AppText variant="micro" color={theme.textMuted}>Days</AppText>
                      </View>
                      <View style={styles.summary3Cell}>
                        <View style={styles.summaryDotRow}>
                          <View style={[styles.weekStatusDot, { backgroundColor: theme.danger }]} />
                          <AppText variant="micro" color={theme.textSecondary}>Absent</AppText>
                        </View>
                        <AppText variant="h2" color={theme.textPrimary} tabular>
                          {String(summaryCounts.absent)}
                        </AppText>
                        <AppText variant="micro" color={theme.textMuted}>Days</AppText>
                      </View>
                      <View style={styles.summary3Cell}>
                        <View style={styles.summaryDotRow}>
                          <View style={[styles.weekStatusDot, { backgroundColor: theme.warning }]} />
                          <AppText variant="micro" color={theme.textSecondary}>Late</AppText>
                        </View>
                        <AppText variant="h2" color={theme.textPrimary} tabular>
                          {String(summaryCounts.late)}
                        </AppText>
                        <AppText variant="micro" color={theme.textMuted}>Days</AppText>
                      </View>
                    </View>
                  </AppCard>

                  <BreakStopwatchCard
                    breakState={breakState}
                    onBreakChanged={() => refetchBreak()}
                  />

                  <SlideToPunch
                    checkedIn={shiftState.checkedIn}
                    loading={loading}
                    onPunch={() => handlePunch()}
                  />
                </>
              ) : attendanceRange === 'week' ? (
                <>
                  <AppCard padding={16} style={styles.heroCard}>
                    <AppText variant="cardTitle" color={theme.textPrimary}>
                      Current Week Roll Call
                    </AppText>
                    <View style={styles.weekStripRow}>
                      {weekStripDays.map((d) => {
                        const dotColor =
                          d.status === 'present'
                            ? theme.success
                            : d.status === 'late'
                              ? theme.warning
                              : d.status === 'absent'
                                ? theme.danger
                                : theme.border;
                        return (
                          <View
                            key={d.iso}
                            style={[
                              styles.weekDayCell,
                              d.isToday ? { backgroundColor: theme.bgBrandSoft } : null,
                            ]}
                          >
                            <AppText variant="micro" color={theme.textSecondary}>
                              {d.label}
                            </AppText>
                            <AppText
                              variant="bodySemiBold"
                              color={d.isToday ? theme.brandPrimary : theme.textPrimary}
                              tabular
                            >
                              {d.dayNum}
                            </AppText>
                            <View style={[styles.weekStatusDot, { backgroundColor: dotColor }]} />
                          </View>
                        );
                      })}
                    </View>
                  </AppCard>

                  <BreakStopwatchCard
                    breakState={breakState}
                    onBreakChanged={() => refetchBreak()}
                  />
                </>
              ) : (
                <MonthlyAttendanceSummaryCard records={records} />
              )}

              <GroupedSection header="Attendance Tools" disableViewToggle>
                <GroupedRow
                  title="Selfie AI Smart Punch"
                  subtitle="Verify face check-in with branch geofence"
                  leading={
                    <MasterHrmsAssetIcon
                      name="camera"
                      size={20}
                      containerSize={36}
                      backgroundColor={theme.bgBrandSoft}
                      radius={Radius.sm}
                    />
                  }
                  onPress={() => router.push('/ess/smart-punch')}
                  showChevron
                />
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

              <LeaveBalanceProgressCard />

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
                            setSelectedLeaveDetail(req);
                          }}
                          isLast={idx === arr.length - 1}
                        />
                      </View>
                    );
                  })}
                </GroupedSection>
              )}

              <LeaveDetailAndCancelModal
                leave={selectedLeaveDetail}
                onClose={() => setSelectedLeaveDetail(null)}
              />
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
  stackGap: { gap: 16 },
  heroCard: { gap: 14 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  alignEnd: { alignItems: 'flex-end' },
  rangePillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rangePill: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  attHeroCard: {
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 16,
  },
  attHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  attHeroStatsCol: {
    flex: 1,
    gap: 10,
  },
  attStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  gpsMiniPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  heroObsidianCta: {
    minHeight: 52,
    borderRadius: Radius.full,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quickAction4Row: {
    flexDirection: 'row',
    gap: 10,
  },
  quickTileBox: {
    flex: 1,
    minHeight: 78,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 2,
  },
  weekStripRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  weekDayCell: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 14,
  },
  weekStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  summary3Row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  summary3Cell: {
    flex: 1,
    gap: 2,
  },
  summaryDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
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
