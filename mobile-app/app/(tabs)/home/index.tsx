import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, employeeDisplayName, formatShortDate } from '@/components/ess/helpers';
import {
  MasterHrmsAttendanceShiftStrip,
  MasterHrmsMonthlyBreakdownCard,
} from '@/components/ess/masterhrms-dashboard-widgets';
import { PeekDraggableCard } from '@/components/navigation/peek-draggable-card';
import { WorkspaceModeSwitcher } from '@/components/navigation/workspace-mode-switcher';
import { NativeFinanceMasterHrmsDeck } from '@/components/masterhrms-widgets/finance-deck';
import { NativeHrMasterHrmsDeck } from '@/components/masterhrms-widgets/hr-deck';
import { NativeMeMasterHrmsDeck } from '@/components/masterhrms-widgets/me-deck';
import { NativeSalesCrmMasterHrmsDeck } from '@/components/masterhrms-widgets/sales-crm-deck';
import {
  TalentoAvatar,
  TalentoPersonMini,
  TalentoStatusCard,
} from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { DateTileBadge } from '@/components/ui/date-tile-badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { getLiquidGlassStyle, LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  LiquidScrollView,
  MorphSegmentedControl,
  MotionLayoutView,
  RollingNumber,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { DashboardKpiSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import { canUseChatWorkspace } from '@/types/chat';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { usePeekGestureStore } from '@/store/peek-gesture-store';
import { concentricRadius, LayoutGrid, Radius, TalentoStatusColors } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';
import { canAccessHrModule, hasAnyPermission, isCoreModuleEnabled, isWorkspaceAdmin } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

export default function HomeTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const shiftState = useAppStore((s) => s.shiftState);
  const setShiftState = useAppStore((s) => s.setShiftState);
  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;
  const canChat = canUseChatWorkspace(user);
  const chatUnread = useChatStore((s) => s.unreadTotal);

  const [widgetSuite, setWidgetSuite] = useState<'hr' | 'finance' | 'sales'>('hr');
  const homeScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const setHomeScrollY = usePeekGestureStore((s) => s.setHomeScrollY);
  const scrollCommand = usePeekGestureStore((s) => s.scrollCommand);

  // #3 Scroll Rewind: obey programmatic spring-to-top and rewind-to-savedY commands
  useEffect(() => {
    if (!scrollCommand) return;
    homeScrollRef.current?.scrollTo({ y: scrollCommand.targetY, animated: true });
  }, [scrollCommand]);

  const financeEnabled = isCoreModuleEnabled(user, 'finance');
  const salesCrmEnabled =
    isCoreModuleEnabled(user, 'crm') || isCoreModuleEnabled(user, 'commerce');
  const canViewHrDashboard =
    isHrMode &&
    Boolean(user?.authContextHydrated) &&
    (isWorkspaceAdmin(user) ||
      hasAnyPermission(user, [
        'hrm.dashboard.view',
        'hrm.dashboard.manage',
        'hrm.dashboard',
        'hrm.analytics.view',
        'hrm.reports.view',
        'hrm.manage',
      ]));

  // Tier-1 Queries (strictly gated by active workspace mode — zero eager directory fetch!)
  const meDashQuery = useQuery({
    queryKey: ['me-dashboard'],
    queryFn: () => hrmsApi.getDashboard(),
    enabled: !isHrMode,
  });

  const attendanceStatusQuery = useQuery({
    queryKey: ['me-attendance-status'],
    queryFn: () => hrmsApi.getAttendanceStatus(),
    enabled: !isHrMode,
  });

  // P4-HR09-011: Keep shiftState strictly hydrated from authoritative /me/attendance/status
  useEffect(() => {
    if (isHrMode || !attendanceStatusQuery.data || typeof attendanceStatusQuery.data.isCheckedIn !== 'boolean') {
      return;
    }
    setShiftState({
      checkedIn: attendanceStatusQuery.data.isCheckedIn,
      checkInTime:
        typeof attendanceStatusQuery.data.checkInTime === 'string'
          ? attendanceStatusQuery.data.checkInTime
          : null,
      checkOutTime:
        typeof attendanceStatusQuery.data.checkOutTime === 'string'
          ? attendanceStatusQuery.data.checkOutTime
          : null,
    });
  }, [attendanceStatusQuery.data, isHrMode, setShiftState]);

  const hrDashQuery = useQuery({
    queryKey: ['hr-dashboard'],
    queryFn: () => hrmsApi.getHrDashboard(),
    enabled: canViewHrDashboard,
  });

  const hrLiveQuery = useQuery({
    queryKey: ['hr-att-live'],
    queryFn: () => hrmsApi.getHrLiveAttendance(),
    enabled: isHrMode && Boolean(user?.authContextHydrated) && canAccessHrModule(user, 'attendance'),
  });

  const punchMutation = useMutation({
    mutationFn: (punchType: 'check_in' | 'check_out') =>
      hrmsApi.punchAttendance({ punchType, captureMode: 'mobile' }),
    onSuccess: async (_res, punchType) => {
      void notifySuccess();
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      showFloatingNotice({
        title: punchType === 'check_in' ? `Clocked In · ${nowTime}` : `Clocked Out · ${nowTime}`,
        message: punchType === 'check_in' ? 'Shift timer active in Dynamic Island.' : 'Attendance logged for today.',
        tone: 'success',
      });
      setShiftState({
        checkedIn: punchType === 'check_in',
        checkInTime: punchType === 'check_in' ? new Date().toISOString() : shiftState.checkInTime,
        checkOutTime: punchType === 'check_out' ? new Date().toISOString() : null,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['me-masterhrms-widgets'] }),
        queryClient.invalidateQueries({ queryKey: ['me-attendance-records'] }),
        queryClient.invalidateQueries({ queryKey: ['me-attendance-status'] }),
      ]);
    },
    onError: () => {
      void notifyError();
      showFloatingNotice({
        title: 'Punch Failed',
        message: 'Could not sync attendance right now. Check connection or use Offline Sync.',
        tone: 'danger',
      });
    },
  });

  const isCheckedIn =
    attendanceStatusQuery.data && typeof attendanceStatusQuery.data.isCheckedIn === 'boolean'
      ? attendanceStatusQuery.data.isCheckedIn
      : meDashQuery.data?.attendanceToday
        ? Boolean(meDashQuery.data.attendanceToday.checkIn && !meDashQuery.data.attendanceToday.checkOut)
        : shiftState.checkedIn;

  const myAvatarUrl = useMemo(
    () =>
      extractAvatarUrl(user) ||
      extractAvatarUrl(meDashQuery.data?.employee as Record<string, unknown> | undefined),
    [meDashQuery.data?.employee, user]
  );

  // Build real HR live attendance buckets strictly from /api/v1/hr/attendance/live (zero synthetic fallbacks)
  const hrStatusBuckets = useMemo(() => {
    const liveRecords = Array.isArray(hrLiveQuery.data?.todayPunches)
      ? (hrLiveQuery.data?.todayPunches as Record<string, unknown>[])
      : Array.isArray(hrLiveQuery.data?.records)
        ? (hrLiveQuery.data?.records as Record<string, unknown>[])
        : Array.isArray(hrLiveQuery.data?.employees)
          ? (hrLiveQuery.data?.employees as Record<string, unknown>[])
          : [];
    const buckets: Record<string, TalentoPersonMini[]> = {
      not_clocked_in: [],
      clock_in: [],
      leave: [],
      break: [],
      clock_out: [],
      overtime_in: [],
    };
    liveRecords.forEach((rec, idx) => {
      const person: TalentoPersonMini = {
        id: asStr(rec.id || rec.employeeId) || String(idx),
        name: employeeDisplayName(rec),
        role: asStr(rec.designation || rec.department, 'Employee'),
        hours: asNum(rec.workHours, 0),
        avatarUrl: extractAvatarUrl(rec),
      };
      const s = asStr(rec.status).toLowerCase();
      if (s.includes('overtime')) buckets.overtime_in.push(person);
      else if (s.includes('break')) buckets.break.push(person);
      else if (s.includes('leave')) buckets.leave.push(person);
      else if (s.includes('out') || rec.checkOut) buckets.clock_out.push(person);
      else if (s.includes('present') || s.includes('in') || rec.checkIn) buckets.clock_in.push(person);
      else buckets.not_clocked_in.push(person);
    });
    return { buckets, hasLiveRecords: liveRecords.length > 0 };
  }, [hrLiveQuery.data]);

  const unreadNotifs = (meDashQuery.data?.notifications || []).filter((n) => !n.read).length;

  const openStatusDetail = (statusKey: string, title: string) => {
    router.push(
      `/talento/attendance-status?status=${encodeURIComponent(statusKey)}&title=${encodeURIComponent(title)}` as never
    );
  };

  if (isHrMode) {
    const headcount = (hrDashQuery.data?.headcount as Record<string, unknown> | undefined) || {};
    const pendingCount = asNum(
      (hrDashQuery.data?.leaveSummary as Record<string, unknown> | undefined)?.pendingCount ??
        (hrDashQuery.data?.approvals as Record<string, unknown> | undefined)?.pending ??
        (hrDashQuery.data?.metrics as Record<string, unknown> | undefined)?.pendingApprovals,
      0
    );

    const suiteTabs: Array<{ id: 'hr' | 'finance' | 'sales'; label: string }> = [
      { id: 'hr', label: 'HR' },
      ...(financeEnabled ? [{ id: 'finance' as const, label: 'Finance' }] : []),
      ...(salesCrmEnabled ? [{ id: 'sales' as const, label: 'Sales & CRM' }] : []),
    ];

    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'HR Dashboard' }} />
        <HeaderToolbar
          placement="right"
          items={[
            ...(canChat
              ? [
                  {
                    key: 'chat',
                    icon: 'bubble.left.and.bubble.right' as const,
                    filled: chatUnread > 0,
                    accessibilityLabel: chatUnread > 0 ? `Chat (${chatUnread} unread)` : 'Team Chat',
                    onPress: () => router.push('/chat' as never),
                  },
                ]
              : []),
            ...(canAccessHrModule(user, 'organization')
              ? [
                  {
                    key: 'announce',
                    icon: 'megaphone' as const,
                    accessibilityLabel: 'Broadcast Announcement',
                    onPress: () => router.push('/sheets/hr-announcement'),
                  },
                ]
              : []),
            {
              key: 'search',
              icon: 'magnifyingglass',
              accessibilityLabel: 'Global Search',
              onPress: () => router.push('/search' as never),
            },
            {
              key: 'notifications',
              icon: 'bell',
              accessibilityLabel: 'Notifications',
              onPress: () => router.push('/ess/notifications'),
            },
          ]}
        />

        <LiquidScrollView
          ref={homeScrollRef as never}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          onScroll={(e) => setHomeScrollY(e.nativeEvent.contentOffset.y)}
          refreshControl={
            <RefreshControl
              refreshing={(canViewHrDashboard && hrDashQuery.isRefetching) || hrLiveQuery.isRefetching}
              onRefresh={() => {
                if (canViewHrDashboard) void hrDashQuery.refetch();
                if (canAccessHrModule(user, 'attendance')) void hrLiveQuery.refetch();
                void queryClient.invalidateQueries({ queryKey: ['hr-masterhrms-widgets'] });
              }}
            />
          }
        >
          <OfflineBanner />
          <WorkspaceModeSwitcher />

          <SkeletonCrossfade isLoading={canViewHrDashboard && hrDashQuery.isLoading} skeleton={<DashboardKpiSkeleton />}>
            {canViewHrDashboard && hrDashQuery.isError ? (
              <ErrorState
                message="Unable to load HR Dashboard metrics."
                onRetry={() => void hrDashQuery.refetch()}
              />
            ) : (
              <MotionLayoutView style={styles.sectionStack}>
                {/* Reference HR Greeting + Avatar Row */}
                <StaggerReveal index={0}>
                  <View style={styles.greetingRow}>
                    <View style={styles.flex}>
                      <AppText variant="h2" numberOfLines={1}>
                        {`Hello, ${(user?.fullName || 'HR Lead').split(' ')[0]}`}
                      </AppText>
                      <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                        {tenant.name || 'Workspace HR Operations'}
                      </AppText>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Open profile"
                      onPress={() => router.navigate('/(tabs)/profile' as never)}
                    >
                      <TalentoAvatar name={user?.fullName || 'HR'} avatarUrl={myAvatarUrl} size={42} />
                    </Pressable>
                  </View>
                </StaggerReveal>

                {/* 2×2 Editorial KPI Stat Grid with RollingNumber (only when user has HR Dashboard access) */}
                {canViewHrDashboard ? (
                <View style={styles.kpiGrid2x2}>
                  {(
                    [
                      {
                        label: 'Workforce',
                        value: asNum(headcount.total, 0),
                        sub: 'Active staff',
                        icon: 'person.2' as AppSymbolName,
                        bg: theme.bgInfoSoft,
                        fg: theme.accentInfo,
                      },
                      {
                        label: 'Present Today',
                        value: asNum(headcount.presentToday, 0),
                        sub: 'Checked in',
                        icon: 'checkmark.circle' as AppSymbolName,
                        bg: theme.bgSuccessSoft,
                        fg: theme.success,
                      },
                      {
                        label: 'Pending',
                        value: pendingCount,
                        sub: 'Approvals',
                        icon: 'tray' as AppSymbolName,
                        bg: theme.bgWarningSoft,
                        fg: theme.warning,
                      },
                      {
                        label: 'On Leave',
                        value: asNum(headcount.onLeave, hrStatusBuckets.buckets.leave.length),
                        sub: 'Away today',
                        icon: 'calendar' as AppSymbolName,
                        bg: theme.bgVioletSoft,
                        fg: theme.accentViolet,
                      },
                    ] as const
                  ).map((stat, idx) => (
                    <StaggerReveal key={stat.label} index={idx} style={styles.kpiBox}>
                      <AppCard padding={14} style={styles.kpiBoxInner}>
                        <View style={styles.kpiBoxHead}>
                          <AppText variant="captionSemiBold" color={theme.textSecondary}>
                            {stat.label}
                          </AppText>
                          <View style={[styles.kpiMiniIcon, { backgroundColor: stat.bg }]}>
                            <AppSymbol name={stat.icon} size={15} color={stat.fg} weight="semibold" />
                          </View>
                        </View>
                        <RollingNumber value={stat.value} variant="h1" color={theme.textPrimary} />
                        <AppText variant="micro" color={theme.textMuted}>
                          {stat.sub}
                        </AppText>
                      </AppCard>
                    </StaggerReveal>
                  ))}
                </View>
                ) : null}

                {/* 4-Tile Quick Action Bar (Reference UI Strip) */}
                <View style={styles.quickStrip}>
                  {(
                    [
                      ...(canAccessHrModule(user, 'approvals')
                        ? [
                            {
                              label: 'Approvals',
                              icon: 'checkmark.circle' as AppSymbolName,
                              bg: theme.bgSuccessSoft,
                              fg: theme.success,
                              onPress: () => router.navigate('/(tabs)/requests' as never),
                            },
                          ]
                        : []),
                      ...(canAccessHrModule(user, 'attendance')
                        ? [
                            {
                              label: 'Directory',
                              icon: 'person.2' as AppSymbolName,
                              bg: theme.bgInfoSoft,
                              fg: theme.accentInfo,
                              onPress: () => router.navigate('/(tabs)/attendance' as never),
                            },
                          ]
                        : []),
                      {
                        label: 'Schedule',
                        icon: 'calendar' as AppSymbolName,
                        bg: theme.bgVioletSoft,
                        fg: theme.accentViolet,
                        onPress: () => router.push('/sheets/calendar-event-form'),
                      },
                      ...(canAccessHrModule(user, 'organization')
                        ? [
                            {
                              label: 'Broadcast',
                              icon: 'megaphone' as AppSymbolName,
                              bg: theme.bgWarningSoft,
                              fg: theme.warning,
                              onPress: () => router.push('/sheets/hr-announcement'),
                            },
                          ]
                        : []),
                    ] as const
                  ).map((act, idx) => (
                    <StaggerReveal key={act.label} index={idx + 2} style={styles.flex}>
                      <SpringPressable
                        onPress={act.onPress}
                        pressScale={0.94}
                        style={[
                          styles.quickTile,
                          getLiquidGlassStyle(theme, 'card'),
                        ]}
                      >
                        <View style={[styles.quickTileIcon, { backgroundColor: act.bg }]}>
                          <AppSymbol name={act.icon} size={18} color={act.fg} weight="semibold" />
                        </View>
                        <AppText variant="micro" color={theme.textPrimary} numberOfLines={1}>
                          {act.label}
                        </AppText>
                      </SpringPressable>
                    </StaggerReveal>
                  ))}
                </View>

                {suiteTabs.length > 1 ? (
                  <MorphSegmentedControl<'hr' | 'finance' | 'sales'>
                    testID="home-suite-segmented"
                    value={widgetSuite}
                    onChange={setWidgetSuite}
                    options={suiteTabs.map((t) => ({ value: t.id, label: t.label }))}
                  />
                ) : null}

                <SwipeTabView
                  tabs={suiteTabs.map((t) => t.id)}
                  value={widgetSuite}
                  onChange={setWidgetSuite}
                  enabled={suiteTabs.length > 1}
                >
                  {widgetSuite === 'finance' && financeEnabled ? (
                    <NativeFinanceMasterHrmsDeck title="Live Finance & Treasury" />
                  ) : widgetSuite === 'sales' && salesCrmEnabled ? (
                    <NativeSalesCrmMasterHrmsDeck title="Live Sales & CRM Pulse" mode="all" />
                  ) : (
                    <NativeHrMasterHrmsDeck
                      presentToday={asNum(headcount.presentToday, 0)}
                      activeEmployees={asNum(headcount.active ?? headcount.total, 0)}
                    />
                  )}
                </SwipeTabView>

                {hrStatusBuckets.hasLiveRecords ? (
                  <StaggerReveal index={4} layout>
                    <View style={styles.grid2}>
                      <TalentoStatusCard
                        title="Clock In"
                        count={hrStatusBuckets.buckets.clock_in.length}
                        borderColor={TalentoStatusColors.clockIn}
                        people={hrStatusBuckets.buckets.clock_in}
                        onPress={() => openStatusDetail('clock_in', 'Clock In')}
                      />
                      <TalentoStatusCard
                        title="Not Clocked In"
                        count={hrStatusBuckets.buckets.not_clocked_in.length}
                        borderColor={TalentoStatusColors.notClockedIn}
                        people={hrStatusBuckets.buckets.not_clocked_in}
                        onPress={() => openStatusDetail('not_clocked_in', 'Not Clocked In')}
                      />
                      <TalentoStatusCard
                        title="On Leave"
                        count={hrStatusBuckets.buckets.leave.length}
                        borderColor={TalentoStatusColors.leave}
                        people={hrStatusBuckets.buckets.leave}
                        onPress={() => openStatusDetail('leave', 'On Leave')}
                      />
                      <TalentoStatusCard
                        title="Clock Out"
                        count={hrStatusBuckets.buckets.clock_out.length}
                        borderColor={TalentoStatusColors.clockOut}
                        people={hrStatusBuckets.buckets.clock_out}
                        onPress={() => openStatusDetail('clock_out', 'Clock Out')}
                      />
                    </View>
                  </StaggerReveal>
                ) : null}
              </MotionLayoutView>
            )}
          </SkeletonCrossfade>
        </LiquidScrollView>
        <LiquidGlassBackdrop />
      </View>
    );
  }

  // ── EMPLOYEE WORKSPACE HOME ──
  const announcements = meDashQuery.data?.announcements || [];
  const nextHoliday = meDashQuery.data?.nextHoliday;

  const empHomeTitle =
    tenant.name && tenant.name.trim().length <= 18 ? tenant.name.trim() : 'Master HRMS';

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: empHomeTitle }} />
      <HeaderToolbar
        placement="right"
        items={[
          ...(canChat
            ? [
                {
                  key: 'chat',
                  icon: 'bubble.left.and.bubble.right' as const,
                  filled: chatUnread > 0,
                  accessibilityLabel: chatUnread > 0 ? `Chat (${chatUnread} unread)` : 'Team Chat',
                  onPress: () => router.push('/chat' as never),
                },
              ]
            : []),
          {
            key: 'search',
            icon: 'magnifyingglass',
            accessibilityLabel: 'Global Search',
            onPress: () => router.push('/search' as never),
          },
          {
            key: 'notifications',
            icon: unreadNotifs > 0 ? 'bell.badge' : 'bell',
            accessibilityLabel: 'Notifications',
            onPress: () => router.push('/ess/notifications'),
          },
        ]}
      />

      <LiquidScrollView
        ref={homeScrollRef as never}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => setHomeScrollY(e.nativeEvent.contentOffset.y)}
        refreshControl={
          <RefreshControl
            refreshing={meDashQuery.isRefetching}
            onRefresh={() => {
              void meDashQuery.refetch();
              void queryClient.invalidateQueries({ queryKey: ['me-masterhrms-widgets'] });
            }}
          />
        }
      >
        <OfflineBanner />
        <WorkspaceModeSwitcher />

        <SkeletonCrossfade isLoading={meDashQuery.isLoading} skeleton={<DashboardKpiSkeleton />}>
          {meDashQuery.isError ? (
            <ErrorState
              message="Unable to load your dashboard right now."
              onRetry={() => void meDashQuery.refetch()}
            />
          ) : (
            <MotionLayoutView style={styles.sectionStack}>
              {/* Reference 6.19.24 PM Greeting Row + Avatar */}
              <StaggerReveal index={0}>
                <View style={styles.greetingRow}>
                  <View style={styles.flex}>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {new Date().getHours() < 12
                        ? 'Good Morning'
                        : new Date().getHours() < 17
                          ? 'Good Afternoon'
                          : 'Good Evening'}
                    </AppText>
                    <AppText variant="h1" color={theme.textPrimary} numberOfLines={1}>
                      {(user?.fullName || 'Employee').split(' ')[0]}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open profile"
                    onPress={() => router.navigate('/(tabs)/profile' as never)}
                  >
                    <TalentoAvatar
                      name={user?.fullName || 'Employee'}
                      avatarUrl={myAvatarUrl}
                      size={44}
                      online={isCheckedIn}
                    />
                  </Pressable>
                </View>
              </StaggerReveal>

              {/* Reference 6.19.24 PM Dark Obsidian Today's Attendance Hero Card */}
              <StaggerReveal index={1}>
                <PeekDraggableCard
                  item={{
                    id: 'home-shift-status',
                    title: isCheckedIn ? 'Active Shift Status' : 'Daily Attendance Punch',
                    subtitle: meDashQuery.data?.shiftToday
                      ? `${meDashQuery.data.shiftToday.name} · ${meDashQuery.data.shiftToday.startTime}–${meDashQuery.data.shiftToday.endTime}`
                      : `${asNum(meDashQuery.data?.attendanceSummary?.todayHours, 0).toFixed(1)}h logged today`,
                    category: 'Attendance',
                    symbol: 'clock',
                    route: '/(tabs)/attendance',
                  }}
                >
                  <View style={styles.obsidianHeroCard}>
                    <View style={styles.obsidianTopRow}>
                      <AppText variant="bodySemiBold" color="#FFFFFF">
                        Today&apos;s Attendance
                      </AppText>
                      <SpringPressable
                        accessibilityRole="button"
                        accessibilityLabel="Open Attendance screen"
                        onPress={() => router.navigate('/(tabs)/attendance' as never)}
                        style={styles.obsidianArrowCircle}
                      >
                        <AppSymbol name="arrow.right" size={16} color="#111827" weight="semibold" />
                      </SpringPressable>
                    </View>

                    <View style={styles.obsidianStatsRow}>
                      <SpringPressable
                        accessibilityRole="button"
                        disabled={punchMutation.isPending}
                        onPress={() => punchMutation.mutate(isCheckedIn ? 'check_out' : 'check_in')}
                        style={styles.obsidianLeftCol}
                      >
                        <View
                          style={[
                            styles.obsidianClockBadge,
                            { backgroundColor: isCheckedIn ? '#10B981' : '#F5B700' },
                          ]}
                        >
                          <AppSymbol name="clock" size={20} color="#111827" weight="semibold" />
                        </View>
                        <View style={styles.flex}>
                          <AppText variant="h3" color="#FFFFFF" tabular numberOfLines={1}>
                            {isCheckedIn && (meDashQuery.data?.attendanceToday?.checkIn || shiftState.checkInTime)
                              ? new Date(
                                  String(meDashQuery.data?.attendanceToday?.checkIn || shiftState.checkInTime)
                                ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                              : punchMutation.isPending
                                ? 'Punching...'
                                : 'Clock In'}
                          </AppText>
                          <AppText variant="micro" color="rgba(255,255,255,0.72)" numberOfLines={1}>
                            {isCheckedIn ? 'Checked in · Tap to out' : 'Tap to check in'}
                          </AppText>
                        </View>
                      </SpringPressable>

                      <View style={styles.obsidianDivider} />

                      <View style={styles.obsidianRightCol}>
                        <AppText variant="micro" color="rgba(255,255,255,0.72)">
                          Work Hours
                        </AppText>
                        <AppText variant="h3" color="#FFFFFF" tabular>
                          {`${asNum(meDashQuery.data?.attendanceSummary?.todayHours, 0).toFixed(1)}h`}
                        </AppText>
                      </View>
                    </View>
                  </View>
                </PeekDraggableCard>
              </StaggerReveal>

              {/* Reference 6.19.24 PM 3×2 Clean White Module Quick Grid */}
              <StaggerReveal index={2}>
                <View style={styles.quickGrid3x2}>
                  {(
                    [
                      {
                        label: 'Attendance',
                        icon: 'clock' as AppSymbolName,
                        onPress: () => router.navigate('/(tabs)/attendance' as never),
                      },
                      {
                        label: 'Leave',
                        icon: 'calendar' as AppSymbolName,
                        onPress: () => router.push('/sheets/apply-leave' as never),
                      },
                      {
                        label: 'Payslip',
                        icon: 'doc' as AppSymbolName,
                        onPress: () => router.navigate('/(tabs)/pay' as never),
                      },
                      {
                        label: 'Directory',
                        icon: 'person.2' as AppSymbolName,
                        onPress: () => router.push('/ess/people' as never),
                      },
                      {
                        label: 'Expenses',
                        icon: 'creditcard' as AppSymbolName,
                        onPress: () => router.push('/ess/expenses' as never),
                      },
                      {
                        label: 'More',
                        icon: 'square.grid.2x2' as AppSymbolName,
                        onPress: () => router.navigate('/(tabs)/apps' as never),
                      },
                    ] as const
                  ).map((tile) => (
                    <SpringPressable
                      key={tile.label}
                      testID={`home-quick-${tile.label.toLowerCase()}`}
                      accessibilityRole="button"
                      onPress={tile.onPress}
                      pressScale={0.95}
                      style={[
                        styles.quickGrid3Tile,
                        { backgroundColor: theme.bgSurface, borderColor: theme.border },
                      ]}
                    >
                      <AppSymbol name={tile.icon} size={22} color={theme.textPrimary} weight="medium" />
                      <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                        {tile.label}
                      </AppText>
                    </SpringPressable>
                  ))}
                </View>
              </StaggerReveal>

              {/* Employee 2×2 Editorial KPI Grid with RollingNumber */}
              <View style={styles.kpiGrid2x2}>
                {(
                  [
                    {
                      label: 'Today Hours',
                      value: asNum(meDashQuery.data?.attendanceSummary?.todayHours, 0),
                      isHours: true,
                      sub: isCheckedIn ? 'Shift active' : 'Logged today',
                      icon: 'clock' as AppSymbolName,
                      bg: theme.bgInfoSoft,
                      fg: theme.accentInfo,
                    },
                    {
                      label: 'This Week',
                      value: asNum(meDashQuery.data?.attendanceSummary?.weekHours, 0),
                      isHours: true,
                      sub: 'Total worked',
                      icon: 'chart.bar' as AppSymbolName,
                      bg: theme.bgVioletSoft,
                      fg: theme.accentViolet,
                    },
                    {
                      label: 'Leaves Left',
                      value: asNum(meDashQuery.data?.leaveSummary?.available, 0),
                      isHours: false,
                      sub: 'Available days',
                      icon: 'calendar' as AppSymbolName,
                      bg: theme.bgSuccessSoft,
                      fg: theme.success,
                    },
                    {
                      label: 'Pending',
                      value: asNum(
                        meDashQuery.data?.leaveSummary?.pendingRequests ??
                          meDashQuery.data?.metrics?.pendingLeavesCount,
                        0
                      ),
                      isHours: false,
                      sub: 'Open requests',
                      icon: 'tray' as AppSymbolName,
                      bg: theme.bgWarningSoft,
                      fg: theme.warning,
                    },
                  ] as const
                ).map((stat, idx) => (
                  <StaggerReveal key={stat.label} index={idx + 1} style={styles.kpiBox}>
                    <AppCard padding={14} style={styles.kpiBoxInner}>
                      <View style={styles.kpiBoxHead}>
                        <AppText variant="captionSemiBold" color={theme.textSecondary}>
                          {stat.label}
                        </AppText>
                        <View style={[styles.kpiMiniIcon, { backgroundColor: stat.bg }]}>
                          <AppSymbol name={stat.icon} size={15} color={stat.fg} weight="semibold" />
                        </View>
                      </View>
                      {stat.isHours ? (
                        <RollingNumber
                          value={stat.value}
                          decimals={1}
                          suffix="h"
                          variant="h1"
                          color={theme.textPrimary}
                        />
                      ) : (
                        <RollingNumber
                          value={stat.value}
                          variant="h1"
                          color={theme.textPrimary}
                        />
                      )}
                      <AppText variant="micro" color={theme.textMuted}>
                        {stat.sub}
                      </AppText>
                    </AppCard>
                  </StaggerReveal>
                ))}
              </View>

              {/* Cloned MasterHRMS Weekly Shift & Attendance Strip */}
              <MasterHrmsAttendanceShiftStrip dashboard={meDashQuery.data} isCheckedIn={isCheckedIn} />

              {/* Phase 3 Quick Access: HR Super Agent Copilot, Pay/FBP & Alumni Archive */}
              <StaggerReveal index={2}>
                <GroupedSection header="Copilot, Pay & Career" disableViewToggle>
                  <GroupedRow
                    title="HR Super Agent Copilot"
                    subtitle="Check balances, apply leave with preview & 7-day undo"
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                        <AppSymbol name="sparkles" size={18} color={theme.accentInfo} weight="semibold" />
                      </View>
                    }
                    onPress={() => router.navigate('/(tabs)/copilot' as never)}
                    showChevron
                  />
                  <GroupedRow
                    title="Pay, FBP & Multi-Bank Split"
                    subtitle="Payslips, FBP claims & live paycheck bank splitting"
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgSuccessSoft }]}>
                        <AppSymbol name="creditcard" size={18} color={theme.success} weight="semibold" />
                      </View>
                    }
                    onPress={() => router.navigate('/(tabs)/pay' as never)}
                    showChevron
                  />
                  <GroupedRow
                    title="1:1 Coaching & LMS Learning Plans"
                    subtitle="Shared 1:1 action items, SCORM courses & quizzes"
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgVioletSoft }]}>
                        <AppSymbol name="graduationcap" size={18} color={theme.accentViolet} weight="semibold" />
                      </View>
                    }
                    onPress={() => router.push('/learning-plans' as never)}
                    showChevron
                  />
                  <GroupedRow
                    title="Read-Only Alumni Archive"
                    subtitle={
                      ['exited', 'terminated', 'resigned', 'alumni', 'inactive'].includes(
                        asStr((meDashQuery.data?.employee as Record<string, unknown> | undefined)?.status).toLowerCase()
                      )
                        ? 'Exited account · Download Form 16, F&F & relieving letters'
                        : 'Historical payslips, Form 16, F&F & relieving letters'
                    }
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgWarningSoft }]}>
                        <AppSymbol name="archivebox" size={18} color={theme.warning} weight="semibold" />
                      </View>
                    }
                    onPress={() => router.push('/alumni' as never)}
                    showChevron
                    isLast
                  />
                </GroupedSection>
              </StaggerReveal>

              {/* Cloned MasterHRMS Monthly Attendance Snapshot */}
              <MasterHrmsMonthlyBreakdownCard dashboard={meDashQuery.data} />

              {/* Live MasterHRMS Animated Workspace Pulse Widgets */}
              <NativeMeMasterHrmsDeck />

              {nextHoliday ? (
                <StaggerReveal index={5}>
                  <PeekDraggableCard
                    item={{
                      id: `holiday-${nextHoliday.name}`,
                      title: nextHoliday.name,
                      subtitle: formatShortDate(nextHoliday.date),
                      category: 'Upcoming Holiday',
                      symbol: 'calendar',
                      route: '/ess/people?tab=holidays',
                    }}
                  >
                    <GroupedSection header="Upcoming Holiday" disableViewToggle>
                      <GroupedRow
                        title={nextHoliday.name}
                        subtitle={formatShortDate(nextHoliday.date)}
                        leading={<DateTileBadge date={nextHoliday.date} size={42} />}
                        onPress={() => router.push('/ess/people?tab=holidays' as never)}
                        showChevron
                        isLast
                      />
                    </GroupedSection>
                  </PeekDraggableCard>
                </StaggerReveal>
              ) : null}

              {announcements.length > 0 ? (
                <StaggerReveal index={6}>
                  <GroupedSection header="Notice Board & Announcements" disableViewToggle>
                    {announcements.slice(0, 3).map((ann, idx, arr) => (
                      <PeekDraggableCard
                        key={ann.id || String(idx)}
                        item={{
                          id: `announcement-${ann.id || idx}`,
                          title: ann.title,
                          subtitle: ann.summary || ann.content || formatShortDate(ann.publishDate),
                          category: 'Announcement',
                          symbol: 'megaphone',
                          route: '/ess/people?tab=announcements',
                        }}
                      >
                        <GroupedRow
                          title={ann.title}
                          subtitle={ann.summary || ann.content || formatShortDate(ann.publishDate)}
                          leading={
                            <View style={[styles.iconTile, { backgroundColor: theme.bgVioletSoft }]}>
                              <AppSymbol name="megaphone" size={18} color={theme.accentViolet} weight="semibold" />
                            </View>
                          }
                          onPress={() => router.push('/ess/people?tab=announcements' as never)}
                          showChevron
                          isLast={idx === arr.length - 1}
                        />
                      </PeekDraggableCard>
                    ))}
                  </GroupedSection>
                </StaggerReveal>
              ) : null}
            </MotionLayoutView>
          )}
        </SkeletonCrossfade>
      </LiquidScrollView>
      <LiquidGlassBackdrop />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: LayoutGrid.gutter,
    paddingTop: 14,
    paddingBottom: 112,
    gap: 22,
  },
  sectionStack: {
    gap: 22,
  },
  quickPunchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  punchMiddle: {
    flex: 1,
    minWidth: 0,
  },
  punchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
    minWidth: 0,
  },
  punchTitleText: {
    flexShrink: 1,
  },
  noShrink: {
    flexShrink: 0,
  },
  punchPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    flexShrink: 0,
  },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, alignItems: 'center', gap: 4 },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  kpiGrid2x2: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  kpiBox: {
    width: '48.4%',
    minWidth: 0,
    gap: 4,
  },
  kpiBoxHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  kpiBoxInner: {
    gap: 6,
  },
  kpiMiniIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickStrip: {
    flexDirection: 'row',
    gap: 8,
  },
  quickTile: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 7,
  },
  quickTileIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionRow: { flexDirection: 'row', gap: 10 },
  suiteSwitchRow: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    borderCurve: 'continuous',
    gap: 4,
  },
  suitePill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 9,
    borderCurve: 'continuous',
  },
  grid2: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  obsidianHeroCard: {
    backgroundColor: '#18181B',
    borderRadius: 24,
    borderCurve: 'continuous',
    padding: 18,
    gap: 16,
  },
  obsidianTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  obsidianArrowCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  obsidianStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  obsidianLeftCol: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  obsidianClockBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  obsidianDivider: {
    width: 1,
    height: 38,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  obsidianRightCol: {
    flex: 0.9,
    gap: 2,
    alignItems: 'flex-start',
  },
  quickGrid3x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  quickGrid3Tile: {
    width: '31.5%',
    minHeight: 84,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 6,
    paddingVertical: 12,
  },
});
