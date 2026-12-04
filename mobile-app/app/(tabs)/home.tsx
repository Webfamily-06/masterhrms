import React, { useEffect, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Bell,
  Cake,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  LifeBuoy,
  MapPin,
  Megaphone,
  Palmtree,
  Send,
  Wallet,
} from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { CircularProgress } from '@/components/ui/circular-progress';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { SlideToPunch } from '@/components/ui/slide-to-punch';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

function formatMinutesHhMm(totalMinutes: number | undefined): string {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}h:${m}m`;
}

function formatTimer(startIso: string | null | undefined, endIso: string | null | undefined, nowMs: number): string {
  if (!startIso) return '00:00:00';
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : nowMs;
  const diff = Math.max(0, Math.floor((end - start) / 1000));
  const h = String(Math.floor(diff / 3600)).padStart(2, '0');
  const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
  const s = String(diff % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function LiveShiftClock({
  checkInIso,
  checkOutIso,
  color,
}: {
  checkInIso: string | null | undefined;
  checkOutIso: string | null | undefined;
  color?: string;
}) {
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    if (!checkInIso || checkOutIso) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [checkInIso, checkOutIso]);

  return (
    <AppText variant="h3" color={color} tabular>
      {formatTimer(checkInIso, checkOutIso, nowTick)}
    </AppText>
  );
}

export default function HomeDashboardScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const shiftState = useAppStore((s) => s.shiftState);
  const setShiftState = useAppStore((s) => s.setShiftState);
  const isOnline = useAppStore((s) => s.isOnline);
  const queueOfflinePunch = useAppStore((s) => s.queueOfflinePunch);

  const [punchLoading, setPunchLoading] = useState(false);
  const [completedTaskIds, setCompletedTaskIds] = useState<Record<string, boolean>>({});
  const [punchFeedback, setPunchFeedback] = useState<string | null>(null);

  const { data: dash, isLoading, isError, error, isRefetching, refetch } = useQuery({
    queryKey: ['me-dashboard'],
    queryFn: () => hrmsApi.getDashboard(),
  });

  const attToday = dash?.attendanceToday || {};
  const checkInIso = shiftState.checkInTime || attToday.checkIn || null;
  const checkOutIso = shiftState.checkOutTime || attToday.checkOut || null;
  const isCheckedIn = Boolean(shiftState.checkedIn || (checkInIso && !checkOutIso));

  const summary = dash?.attendanceSummary || {};
  const leaveSummary = dash?.leaveSummary || {};
  const shift = dash?.shiftToday || null;
  const tasks = dash?.tasks || [];
  const meetings = dash?.meetings || [];
  const announcements =
    dash?.announcements ||
    (dash as unknown as { recentAnnouncements?: NonNullable<typeof dash>['announcements'] } | undefined)
      ?.recentAnnouncements ||
    [];

  const todayHours = Number(summary.todayHours || 0);
  const weekHours = Number(summary.weekHours || 0);
  const monthHours = Number(summary.monthHours || 0);
  const overtimeHours = Number(summary.overtimeMonthHours || 0);
  const todayPct = Math.min(1, todayHours / 9);

  const handlePunch = async () => {
    setPunchLoading(true);
    setPunchFeedback(null);
    const punchType = isCheckedIn ? 'check_out' : 'check_in';
    const nowIso = new Date().toISOString();

    let latitude: number | null = null;
    let longitude: number | null = null;
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
      }
    } catch {
      // Optional GPS coordinates
    }

    try {
      if (!isOnline) {
        await queueOfflinePunch({
          offlineClientUuid: `off-${Date.now()}`,
          punchType,
          captureMode: 'offline_sync',
          punchTime: nowIso,
          latitude,
          longitude,
        });
        setShiftState({
          checkedIn: punchType === 'check_in',
          checkInTime: punchType === 'check_in' ? nowIso : checkInIso,
          checkOutTime: punchType === 'check_out' ? nowIso : null,
        });
        setPunchFeedback(`Offline ${punchType === 'check_in' ? 'Punch In' : 'Punch Out'} saved to sync queue.`);
        return;
      }

      await hrmsApi.punchAttendance({ punchType, captureMode: 'office_gps', latitude, longitude });
      setShiftState({
        checkedIn: punchType === 'check_in',
        checkInTime: punchType === 'check_in' ? nowIso : checkInIso,
        checkOutTime: punchType === 'check_out' ? nowIso : null,
      });
      setPunchFeedback(
        punchType === 'check_in' ? 'Punched In! Have a productive shift.' : 'Punched Out! Shift logged.'
      );
      await queryClient.invalidateQueries({ queryKey: ['me-dashboard'] });
    } catch (err: unknown) {
      setPunchFeedback(err instanceof Error ? err.message : 'Unable to punch right now.');
    } finally {
      setPunchLoading(false);
    }
  };

  const displayName =
    String((dash?.employee?.fullName as string) || user?.fullName || 'Employee');
  const displayRole =
    String((dash?.employee?.designationName as string) || user?.designation || 'Employee');
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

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
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={theme.brandPrimary} />
        }
      >
        {/* 1. Greeting Header */}
        <View style={styles.header}>
          <Pressable onPress={() => router.push('/(tabs)/profile')} style={styles.headerLeft}>
            <View style={[styles.avatar, { backgroundColor: theme.brandPrimary }]}>
              <AppText variant="bodySemiBold" color="#FFFFFF">
                {initials || 'EM'}
              </AppText>
            </View>
            <View style={styles.headerText}>
              <AppText variant="h3" numberOfLines={1}>
                Hi, {displayName.split(' ')[0]}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                {displayRole}{shift ? ` · ${shift.name}` : ''}
              </AppText>
            </View>
          </Pressable>
          <Pressable
            accessibilityLabel="Notifications"
            onPress={() => router.push('/ess/notifications')}
            style={[styles.bellBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <Bell size={20} color={theme.textPrimary} />
          </Pressable>
        </View>

        {isLoading && !dash ? <LoadingState message="Loading live employee dashboard..." /> : null}
        {isError && !dash ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Failed to load dashboard.'}
            onRetry={() => void refetch()}
          />
        ) : null}

        {dash ? (
          <>
            {Number(dash.metrics?.pendingLeavesCount || 0) > 0 ? (
              <Pressable
                onPress={() => router.push('/(tabs)/requests')}
                style={[styles.alertBanner, { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo }]}
              >
                <AppText variant="captionSemiBold" color={theme.accentInfo} style={styles.flex}>
                  You have {dash.metrics?.pendingLeavesCount} pending leave request awaiting approval.
                </AppText>
                <AppText variant="micro" color={theme.accentInfo}>
                  View
                </AppText>
              </Pressable>
            ) : null}

            {/* 3. Hero Live Attendance Card */}
            <AppCard padding={18} elevated style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={styles.heroTopLeft}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    TODAY&apos;S ATTENDANCE
                  </AppText>
                  <AppText variant="cardTitle">
                    {shift ? `${shift.startTime} – ${shift.endTime}` : 'Standard Shift'}
                  </AppText>
                </View>
                <View style={[styles.geoPill, { backgroundColor: theme.bgInfoSoft }]}>
                  <MapPin size={13} color={theme.accentInfo} />
                  <AppText variant="micro" color={theme.accentInfo}>
                    GPS Ready
                  </AppText>
                </View>
              </View>

              <View style={styles.ringRow}>
                <CircularProgress
                  size={128}
                  strokeWidth={9}
                  progress={isCheckedIn ? Math.max(0.1, todayPct) : todayPct}
                  color={
                    attToday.timerColor === 'red'
                      ? theme.danger
                      : attToday.timerColor === 'yellow'
                        ? theme.warning
                        : attToday.timerColor === 'green' || isCheckedIn
                          ? theme.success
                          : theme.brandPrimary
                  }
                >
                  <LiveShiftClock
                    checkInIso={checkInIso}
                    checkOutIso={checkOutIso}
                    color={
                      attToday.timerColor === 'red'
                        ? theme.danger
                        : attToday.timerColor === 'yellow'
                          ? theme.warning
                          : attToday.timerColor === 'green'
                            ? theme.success
                            : theme.textPrimary
                    }
                  />
                  <AppText
                    variant="micro"
                    color={
                      attToday.timerColor === 'red'
                        ? theme.danger
                        : attToday.timerColor === 'yellow'
                          ? theme.warning
                          : isCheckedIn || attToday.timerColor === 'green'
                            ? theme.success
                            : theme.textMuted
                    }
                  >
                    {attToday.punctualityStatus === 'late'
                      ? `LATE (${formatMinutesHhMm(attToday.lateMinutes)})`
                      : attToday.punctualityStatus === 'grace_period'
                        ? `GRACE (${formatMinutesHhMm(attToday.graceUsedMinutes)})`
                        : isCheckedIn || attToday.punctualityStatus === 'on_time'
                          ? 'ON TIME'
                          : 'READY'}
                  </AppText>
                </CircularProgress>

                <View style={styles.ringStats}>
                  <View style={[styles.miniStat, { backgroundColor: theme.bgCanvas }]}>
                    <AppText variant="micro" color={theme.textMuted}>
                      Check In
                    </AppText>
                    <AppText variant="bodySemiBold" tabular>
                      {checkInIso
                        ? new Date(checkInIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : '--:--'}
                    </AppText>
                  </View>
                  <View style={[styles.miniStat, { backgroundColor: theme.bgCanvas }]}>
                    <AppText variant="micro" color={theme.textMuted}>
                      Logged Today
                    </AppText>
                    <AppText variant="bodySemiBold" color={theme.accentInfo} tabular>
                      {todayHours.toFixed(1)} / 9.0 hrs
                    </AppText>
                  </View>
                  {attToday.checkInLocation?.googleMapsUrl ? (
                    <Pressable onPress={() => void Linking.openURL(attToday.checkInLocation!.googleMapsUrl)}>
                      <AppText variant="micro" color={theme.accentInfo} numberOfLines={1}>
                        View Location ({attToday.checkInLocation.latitude.toFixed(3)}, {attToday.checkInLocation.longitude.toFixed(3)})
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {punchFeedback ? (
                <View style={[styles.feedbackPill, { backgroundColor: theme.bgInfoSoft }]}>
                  <AppText variant="captionSemiBold" color={theme.accentInfo}>
                    {punchFeedback}
                  </AppText>
                </View>
              ) : null}

              <SlideToPunch
                testID="home-punch-slider"
                checkedIn={isCheckedIn}
                loading={punchLoading}
                onPunch={() => void handlePunch()}
              />
            </AppCard>

            {/* 4. 4-Metric Horizontal KPI Strip */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kpiStrip}>
              {[
                { label: 'Today Hours', value: `${todayHours.toFixed(1)}h`, cap: '/ 9h', color: theme.brandPrimary, bg: theme.bgBrandSoft },
                { label: 'Week Hours', value: `${weekHours.toFixed(1)}h`, cap: '/ 40h', color: theme.accentInfo, bg: theme.bgInfoSoft },
                { label: 'Month Hours', value: `${monthHours.toFixed(0)}h`, cap: '/ 160h', color: theme.success, bg: theme.bgSuccessSoft },
                { label: 'Overtime', value: `${overtimeHours.toFixed(1)}h`, cap: '/ 20h', color: theme.accentViolet, bg: theme.bgVioletSoft },
              ].map((item) => (
                <AppCard key={item.label} padding={14} style={styles.kpiCard}>
                  <View style={[styles.kpiDot, { backgroundColor: item.bg }]}>
                    <Clock size={16} color={item.color} />
                  </View>
                  <View style={styles.kpiValRow}>
                    <AppText variant="h2" color={item.color} tabular>
                      {item.value}
                    </AppText>
                    <AppText variant="caption" color={theme.textMuted} tabular>
                      {item.cap}
                    </AppText>
                  </View>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                    {item.label}
                  </AppText>
                </AppCard>
              ))}
            </ScrollView>

            {/* 5. Daily Working Hours Breakdown Bar */}
            <AppCard padding={16} style={styles.sectionCard}>
              <View style={styles.cardHeaderRow}>
                <AppText variant="cardTitle">Daily Working Hours Timeline</AppText>
                <AppBadge label={`${Math.round(todayPct * 100)}%`} tone="success" />
              </View>
              <View style={[styles.timelineBar, { backgroundColor: theme.bgSurfaceAlt }]}>
                <View style={[styles.timelineFill, { width: `${Math.max(4, Math.round(todayPct * 100))}%`, backgroundColor: theme.success }]} />
              </View>
              <View style={styles.timelineLabels}>
                {['09:00', '11:00', '01:00', '03:00', '05:00', '07:00'].map((t) => (
                  <AppText key={t} variant="micro" color={theme.textMuted} tabular>
                    {t}
                  </AppText>
                ))}
              </View>
            </AppCard>

            {/* 6. Quick Actions Strip */}
            <View style={styles.quickGrid}>
              {[
                { label: 'Apply Leave', route: '/ess/leave', Icon: Send, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
                { label: 'Regularize', route: '/ess/timesheet', Icon: Clock, bg: theme.bgInfoSoft, fg: theme.accentInfo },
                { label: 'Payslips', route: '/ess/payroll', Icon: FileText, bg: theme.bgSuccessSoft, fg: theme.success },
                { label: 'EWA Pay', route: '/ess/ewa', Icon: Wallet, bg: theme.bgVioletSoft, fg: theme.accentViolet },
                { label: 'Helpdesk', route: '/ess/support', Icon: LifeBuoy, bg: theme.bgWarningSoft, fg: theme.warning },
              ].map(({ label, route, Icon, bg, fg }) => (
                <Pressable
                  key={label}
                  onPress={() => router.push(route as never)}
                  style={[styles.quickBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
                >
                  <View style={[styles.quickIcon, { backgroundColor: bg }]}>
                    <Icon size={18} color={fg} />
                  </View>
                  <AppText variant="micro" color={theme.textPrimary} numberOfLines={1}>
                    {label}
                  </AppText>
                </Pressable>
              ))}
            </View>

            {/* 7 & 8. Attendance Distribution + Leave Summary */}
            <View style={styles.twoCol}>
              <AppCard padding={16} style={styles.colCard}>
                <AppText variant="cardTitle">Attendance Mix</AppText>
                {[
                  ['On Time', summary.distribution?.onTime ?? 0, theme.success],
                  ['Late', summary.distribution?.late ?? 0, theme.warning],
                  ['WFH', summary.distribution?.wfh ?? 0, theme.accentInfo],
                  ['On Leave', summary.distribution?.onLeave ?? 0, theme.brandPrimary],
                ].map(([lbl, val, col]) => (
                  <View key={String(lbl)} style={styles.distRow}>
                    <View style={[styles.distDot, { backgroundColor: String(col) }]} />
                    <AppText variant="caption" color={theme.textSecondary} style={styles.flex}>
                      {lbl}
                    </AppText>
                    <AppText variant="captionSemiBold" tabular>
                      {val}
                    </AppText>
                  </View>
                ))}
              </AppCard>

              <AppCard padding={16} style={styles.colCard}>
                <AppText variant="cardTitle">Leave Summary</AppText>
                <View style={styles.leaveNumbers}>
                  <View>
                    <AppText variant="h2" color={theme.brandPrimary} tabular>
                      {(leaveSummary.available ?? (leaveSummary as unknown as { remaining?: number }).remaining ?? 0)}
                    </AppText>
                    <AppText variant="micro" color={theme.textSecondary}>
                      Available
                    </AppText>
                  </View>
                  <View>
                    <AppText variant="h2" color={theme.accentInfo} tabular>
                      {leaveSummary.taken ?? 0}
                    </AppText>
                    <AppText variant="micro" color={theme.textSecondary}>
                      Taken
                    </AppText>
                  </View>
                </View>
                <AppButton
                  label="Apply Leave"
                  variant="soft"
                  onPress={() => router.push('/ess/leave')}
                  style={styles.smallBtn}
                />
              </AppCard>
            </View>

            {/* 9. My Tasks & Meetings */}
            <AppCard padding={16} style={styles.sectionCard}>
              <View style={styles.cardHeaderRow}>
                <AppText variant="cardTitle">My Tasks</AppText>
                <Pressable onPress={() => router.push('/apps/tasks')}>
                  <AppText variant="captionSemiBold" color={theme.accentInfo}>
                    View All
                  </AppText>
                </Pressable>
              </View>
              {tasks.length === 0 ? (
                <AppText variant="caption" color={theme.textMuted}>
                  No tasks assigned right now.
                </AppText>
              ) : (
                tasks.slice(0, 3).map((t) => {
                  const done = completedTaskIds[t.id] ?? t.completed;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => {
                        const nextDone = !done;
                        setCompletedTaskIds((prev) => ({ ...prev, [t.id]: nextDone }));
                        void hrmsApi.toggleTask(t.id, nextDone)
                          .then(() => queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }))
                          .catch(() => {
                            setCompletedTaskIds((prev) => ({ ...prev, [t.id]: done }));
                          });
                      }}
                      style={[styles.taskRow, { backgroundColor: theme.bgCanvas }]}
                    >
                      {done ? (
                        <CheckCircle2 size={18} color={theme.success} />
                      ) : (
                        <Circle size={18} color={theme.textMuted} />
                      )}
                      <AppText
                        variant="bodyMedium"
                        color={done ? theme.textMuted : theme.textPrimary}
                        style={[styles.flex, done ? styles.strike : undefined]}
                        numberOfLines={1}
                      >
                        {t.title}
                      </AppText>
                      <AppBadge
                        label={done ? 'Done' : t.priority || 'Pending'}
                        tone={done ? 'success' : 'warning'}
                      />
                    </Pressable>
                  );
                })
              )}
            </AppCard>

            <AppCard padding={16} style={styles.sectionCard}>
              <View style={styles.cardHeaderRow}>
                <AppText variant="cardTitle">Meetings Schedule</AppText>
                <Pressable onPress={() => router.push('/apps/calendar')}>
                  <AppText variant="captionSemiBold" color={theme.accentInfo}>
                    Calendar
                  </AppText>
                </Pressable>
              </View>
              {meetings.length === 0 ? (
                <AppText variant="caption" color={theme.textMuted}>
                  No upcoming meetings scheduled.
                </AppText>
              ) : (
                meetings.slice(0, 2).map((m) => (
                  <View key={m.id} style={[styles.meetingRow, { backgroundColor: theme.bgCanvas }]}>
                    <CalendarDays size={18} color={theme.brandPrimary} />
                    <View style={styles.flex}>
                      <AppText variant="bodySemiBold" numberOfLines={1}>
                        {m.title}
                      </AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        {m.timeLabel || (m.startTime ? new Date(m.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Scheduled')}{m.category ? ` · ${m.category}` : ''}
                      </AppText>
                    </View>
                  </View>
                ))
              )}
            </AppCard>

            {/* 10. Team Birthday & Next Holiday */}
            <View style={styles.twoCol}>
              <AppCard padding={14} style={[styles.colCard, { backgroundColor: '#0F172A', borderColor: '#1E293B' }]}>
                <View style={styles.iconTitleRow}>
                  <Cake size={16} color="#FF6B00" />
                  <AppText variant="captionSemiBold" color="#FFFFFF">
                    Team Birthday
                  </AppText>
                </View>
                <AppText variant="bodySemiBold" color="#FFFFFF">
                  {dash.teamBirthday?.fullName || 'No upcoming birthdays'}
                </AppText>
                {dash.teamBirthday ? (
                  <AppText variant="micro" color="#94A3B8">
                    {dash.teamBirthday.isToday ? 'Today!' : `In ${dash.teamBirthday.daysAhead} day(s)`}
                  </AppText>
                ) : null}
              </AppCard>

              <AppCard padding={14} style={[styles.colCard, { backgroundColor: theme.bgWarningSoft, borderColor: theme.warning }]}>
                <View style={styles.iconTitleRow}>
                  <Palmtree size={16} color={theme.warning} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Next Holiday
                  </AppText>
                </View>
                <AppText variant="bodySemiBold">
                  {dash.nextHoliday?.name || 'No upcoming holiday'}
                </AppText>
                {dash.nextHoliday?.date ? (
                  <AppText variant="micro" color={theme.textSecondary}>
                    {new Date(dash.nextHoliday.date).toLocaleDateString()}
                  </AppText>
                ) : null}
              </AppCard>
            </View>

            {/* 11. Company Announcements */}
            <AppCard padding={16} style={styles.sectionCard}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.iconTitleRow}>
                  <Megaphone size={18} color={theme.brandPrimary} />
                  <AppText variant="cardTitle">Announcements</AppText>
                </View>
                <Pressable onPress={() => router.push('/ess/people')}>
                  <AppText variant="captionSemiBold" color={theme.accentInfo}>
                    Directory
                  </AppText>
                </Pressable>
              </View>
              {announcements.length === 0 ? (
                <AppText variant="caption" color={theme.textMuted}>
                  No active company announcements.
                </AppText>
              ) : (
                announcements.map((a) => (
                  <View key={a.id} style={[styles.annRow, { borderColor: theme.borderSubtle }]}>
                    <AppText variant="bodySemiBold">{a.title}</AppText>
                    {a.summary || a.content ? (
                      <AppText variant="caption" color={theme.textSecondary}>
                        {a.summary || a.content}
                      </AppText>
                    ) : null}
                  </View>
                ))
              )}
            </AppCard>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 1 },
  bellBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  heroCard: {
    gap: 14,
    borderRadius: Radius.xl,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroTopLeft: { gap: 2 },
  geoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  ringRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  ringStats: {
    flex: 1,
    gap: 10,
  },
  miniStat: {
    padding: 10,
    borderRadius: Radius.md,
    gap: 2,
  },
  feedbackPill: {
    padding: 10,
    borderRadius: Radius.md,
  },
  kpiStrip: {
    gap: 10,
    paddingRight: 8,
  },
  kpiCard: {
    width: 138,
    gap: 8,
  },
  kpiDot: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  sectionCard: {
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelineBar: {
    height: 14,
    borderRadius: Radius.full,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  timelineFill: { height: 14, borderRadius: Radius.full },
  timelineLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  quickBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 6,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 12,
  },
  colCard: {
    flex: 1,
    gap: 10,
  },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  distDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  leaveNumbers: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  smallBtn: {
    minHeight: 40,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: Radius.md,
  },
  strike: {
    textDecorationLine: 'line-through',
  },
  meetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: Radius.md,
  },
  iconTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  annRow: {
    paddingTop: 8,
    borderTopWidth: 1,
    gap: 3,
  },
});
