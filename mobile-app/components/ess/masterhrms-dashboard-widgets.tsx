import React, { useMemo, useState } from 'react';
import { type ColorValue, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { asNum } from '@/components/ess/helpers';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { getLiquidGlassStyle } from '@/components/ui/liquid-glass';
import {
  MotionLayoutView,
  RollingNumber,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { type MasterHrmsAssetKey } from '@/constants/masterhrms-assets';
import { useAppTheme } from '@/hooks/use-app-theme';
import { type DashboardPayload } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { canUseChatWorkspace } from '@/types/chat';
import { impactLight } from '@/utils/haptics';
import { canAccessEssModule, isCoreModuleEnabled, type EssMobileModuleKey } from '@/utils/permissions';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function getGreetingInfo(): { greeting: string; subtitle: string; asset: MasterHrmsAssetKey } {
  const hour = new Date().getHours();
  if (hour < 12) {
    return { greeting: 'Good Morning', subtitle: 'Ready for a productive workday', asset: 'sun' };
  }
  if (hour < 17) {
    return { greeting: 'Good Afternoon', subtitle: 'Keep your shift momentum going', asset: 'sun' };
  }
  if (hour < 21) {
    return { greeting: 'Good Evening', subtitle: 'Wrap up your tasks & timesheet', asset: 'moon' };
  }
  return { greeting: 'Good Night', subtitle: 'Rest well for tomorrow’s shift', asset: 'moon' };
}

function formatClockTime(iso?: string | null): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    const trimmed = String(iso).trim();
    return trimmed.length >= 5 ? trimmed.slice(0, 5) : '--:--';
  }
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * 1. MasterHRMS Greeting & Offline Sync Status Banner
 * Clones MasterHRMS HomeScreen greeting card + MasterHRMS 2.0 Cloud Sync pill.
 */
export function MasterHrmsGreetingSyncCard({
  dashboard,
}: {
  dashboard?: DashboardPayload;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const isOnline = useAppStore((s) => s.isOnline);
  const offlineQueue = useAppStore((s) => s.offlineQueue);

  const { greeting, subtitle, asset } = useMemo(() => getGreetingInfo(), []);
  const firstName = (user?.fullName || 'Team Member').trim().split(' ')[0];
  const pendingCount = offlineQueue.length;

  const syncTone: 'success' | 'warning' | 'danger' = !isOnline
    ? 'danger'
    : pendingCount > 0
      ? 'warning'
      : 'success';
  const syncLabel = !isOnline
    ? 'Offline'
    : pendingCount > 0
      ? `${pendingCount} Pending`
      : 'Synced';
  const syncBg =
    syncTone === 'danger'
      ? theme.bgDangerSoft
      : syncTone === 'warning'
        ? theme.bgWarningSoft
        : theme.bgSuccessSoft;
  const syncFg =
    syncTone === 'danger'
      ? theme.danger
      : syncTone === 'warning'
        ? theme.warning
        : theme.success;

  const birthday = dashboard?.teamBirthday;

  return (
    <StaggerReveal index={0}>
      <AppCard padding={18} style={styles.greetingCard}>
        <View style={styles.greetingRow}>
          <MasterHrmsAssetIcon
            name={asset}
            size={28}
            containerSize={46}
            backgroundColor={theme.bgBrandSoft}
            radius={12}
          />
          <View style={styles.flex}>
            <AppText variant="cardTitle" color={theme.textPrimary} numberOfLines={1}>
              {`${greeting}, ${firstName}`}
            </AppText>
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
              {dashboard?.shiftToday
                ? `${dashboard.shiftToday.name} · ${dashboard.shiftToday.startTime}–${dashboard.shiftToday.endTime}`
                : subtitle}
            </AppText>
          </View>
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel={`Sync status ${syncLabel}`}
            onPress={() => {
              impactLight();
              router.push('/offline');
            }}
            pressScale={0.94}
            style={[styles.syncPill, { backgroundColor: syncBg }]}
          >
            <View style={[styles.syncDot, { backgroundColor: syncFg }]} />
            <AppText variant="micro" color={syncFg}>
              {syncLabel}
            </AppText>
          </SpringPressable>
        </View>

        {birthday ? (
          <View style={[styles.birthdayStrip, { backgroundColor: theme.bgSurfaceAlt }]}>
            <MasterHrmsAssetIcon name="team" size={18} />
            <AppText variant="captionSemiBold" color={theme.textPrimary} style={styles.flex} numberOfLines={2}>
              {birthday.isToday
                ? `Wish ${birthday.fullName} a Happy Birthday today!`
                : `${birthday.fullName}'s birthday is in ${birthday.daysAhead ?? 1} day(s)`}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/ess/people?tab=kudos' as never)}
              style={[styles.miniPillBtn, { backgroundColor: theme.bgSurface }]}
            >
              <AppText variant="micro" color={theme.brandPrimary}>
                Celebrate
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </AppCard>
    </StaggerReveal>
  );
}

/**
 * 2. MasterHRMS Attendance Mode & Weekly Shift Schedule Strip
 * Clones MasterHRMS AttendanceComponent + AttendanceTypeWidget + Weekly Shift Bar.
 */
export function MasterHrmsAttendanceShiftStrip({
  dashboard,
  isCheckedIn,
}: {
  dashboard?: DashboardPayload;
  isCheckedIn: boolean;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const todayDow = (new Date().getDay() + 6) % 7; // Mon=0 .. Sun=6
  const att = dashboard?.attendanceToday;

  const punctualityMeta = useMemo(() => {
    const p = att?.punctualityStatus;
    if (p === 'on_time') return { label: 'ON TIME', tone: 'success' as const };
    if (p === 'grace_period') return { label: 'GRACE', tone: 'warning' as const };
    if (p === 'late') return { label: `LATE ${asNum(att?.lateMinutes, 0)}m`, tone: 'danger' as const };
    if (isCheckedIn) return { label: 'ON DUTY', tone: 'success' as const };
    return null;
  }, [att?.lateMinutes, att?.punctualityStatus, isCheckedIn]);

  return (
    <StaggerReveal index={1}>
      <AppCard padding={18} style={styles.sectionCard}>
        <View style={styles.rowBetween}>
          <View style={styles.rowGap}>
            <MasterHrmsAssetIcon
              name="time"
              size={22}
              containerSize={36}
              backgroundColor={theme.bgSurfaceAlt}
              radius={8}
            />
            <View style={styles.flex}>
              <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                Weekly Shift & Attendance
              </AppText>
              <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                {`In ${formatClockTime(att?.checkIn)} · Out ${formatClockTime(att?.checkOut)}`}
              </AppText>
            </View>
          </View>
          {punctualityMeta ? (
            <AppBadge label={punctualityMeta.label} tone={punctualityMeta.tone} />
          ) : null}
        </View>

        {/* Mon-Sun Workday Pill Strip */}
        <View style={styles.weekRow}>
          {WEEKDAYS.map((day, idx) => {
            const isToday = idx === todayDow;
            const isWeekend = idx >= 5;
            const isPast = idx < todayDow;
            return (
              <View
                key={day}
                style={[
                  styles.dayPill,
                  {
                    backgroundColor: isToday
                      ? theme.brandPrimary
                      : isWeekend
                        ? theme.bgCanvas
                        : theme.bgSurfaceAlt,
                    borderColor: isToday ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText
                  variant="micro"
                  color={isToday ? theme.textOnBrand : isWeekend ? theme.textMuted : theme.textSecondary}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {day}
                </AppText>
                <View
                  style={[
                    styles.dayDot,
                    {
                      backgroundColor: isToday
                        ? theme.textOnBrand
                        : isWeekend
                          ? theme.border
                          : isPast
                            ? theme.success
                            : theme.accentInfo,
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>

        {/* 3 Direct MasterHRMS Attendance Shortcuts */}
        <View style={styles.attActionRow}>
          <SpringPressable
            onPress={() => {
              impactLight();
              router.push('/ess/smart-punch');
            }}
            pressScale={0.95}
            style={[styles.attActionBtn, { backgroundColor: theme.bgBrandSoft }]}
          >
            <MasterHrmsAssetIcon name="camera" size={16} />
            <AppText
              variant="micro"
              color={theme.brandPrimary}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.76}
            >
              Selfie / Visit
            </AppText>
          </SpringPressable>
          <SpringPressable
            onPress={() => {
              impactLight();
              router.push('/ess/timesheet');
            }}
            pressScale={0.95}
            style={[styles.attActionBtn, { backgroundColor: theme.bgInfoSoft }]}
          >
            <MasterHrmsAssetIcon name="history" size={16} />
            <AppText
              variant="micro"
              color={theme.accentInfo}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.76}
            >
              History
            </AppText>
          </SpringPressable>
          <SpringPressable
            onPress={() => {
              impactLight();
              router.push('/sheets/submit-regularization' as never);
            }}
            pressScale={0.95}
            style={[styles.attActionBtn, { backgroundColor: theme.bgVioletSoft }]}
          >
            <MasterHrmsAssetIcon name="clipboard" size={16} />
            <AppText
              variant="micro"
              color={theme.accentViolet}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.76}
            >
              Regularize
            </AppText>
          </SpringPressable>
        </View>
      </AppCard>
    </StaggerReveal>
  );
}

/**
 * 3. MasterHRMS Monthly Attendance Breakdown Widget
 * Live from GET /api/v1/me/dashboard attendanceSummary.distribution.
 */
export function MasterHrmsMonthlyBreakdownCard({
  dashboard,
}: {
  dashboard?: DashboardPayload;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const summary = dashboard?.attendanceSummary;
  const dist = summary?.distribution;

  const onTime = asNum(dist?.onTime, 0);
  const late = asNum(dist?.late, 0);
  const wfh = asNum(dist?.wfh, 0);
  const onLeave = asNum(dist?.onLeave, 0);
  const absent = asNum(dist?.absent, 0);
  const monthHours = asNum(summary?.monthHours, 0);
  const overtimeHours = asNum(summary?.overtimeMonthHours, 0);
  const totalDays = onTime + late + wfh + onLeave + absent;

  const metrics: Array<{ label: string; value: number; color: ColorValue; bg: ColorValue }> = [
    { label: 'On Time', value: onTime, color: theme.success, bg: theme.bgSuccessSoft },
    { label: 'Late', value: late, color: theme.warning, bg: theme.bgWarningSoft },
    { label: 'WFH', value: wfh, color: theme.accentInfo, bg: theme.bgInfoSoft },
    { label: 'Leave', value: onLeave, color: theme.accentViolet, bg: theme.bgVioletSoft },
    { label: 'Absent', value: absent, color: theme.danger, bg: theme.bgDangerSoft },
  ];

  return (
    <StaggerReveal index={2}>
      <SpringPressable
        onPress={() => {
          impactLight();
          router.push('/ess/timesheet');
        }}
        pressScale={0.985}
      >
        <AppCard padding={14} style={styles.sectionCard}>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <MasterHrmsAssetIcon
                name="chart"
                size={22}
                containerSize={36}
                backgroundColor={theme.bgSuccessSoft}
                radius={Radius.sm}
              />
              <View style={styles.flex}>
                <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                  Monthly Attendance Snapshot
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  {`${monthHours.toFixed(1)}h logged · ${overtimeHours.toFixed(1)}h OT`}
                </AppText>
              </View>
            </View>
            <AppSymbol name="chevron.right" size={14} color={theme.textMuted} weight="semibold" />
          </View>

          {totalDays > 0 ? (
            <View style={[styles.progressTrack, { backgroundColor: theme.bgCanvas }]}>
              {metrics
                .filter((m) => m.value > 0)
                .map((m) => {
                  const segmentFlex = m.value;
                  return (
                    <View
                      key={m.label}
                      style={[
                        styles.progressSegment,
                        {
                          flex: segmentFlex,
                          backgroundColor: m.color,
                        },
                      ]}
                    />
                  );
                })}
            </View>
          ) : null}

          <View style={styles.distRow}>
            {metrics.map((m) => (
              <View key={m.label} style={[styles.distChip, { backgroundColor: m.bg }]}>
                <RollingNumber value={m.value} variant="bodySemiBold" color={m.color} />
                <AppText
                  variant="micro"
                  color={theme.textSecondary}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
                  {m.label}
                </AppText>
              </View>
            ))}
          </View>
        </AppCard>
      </SpringPressable>
    </StaggerReveal>
  );
}

interface QuickModuleTile {
  key: string;
  label: string;
  asset: MasterHrmsAssetKey;
  route: string;
  tintBg: ColorValue;
  essKey?: EssMobileModuleKey;
  requiresChat?: boolean;
}

/**
 * 4. MasterHRMS 3-Column 3D Employee Modules Launcher Grid
 * Clones MasterHRMS HomeScreen._buildModernModulesGrid() & WidgetsComponent
 * using the cloned 3D PNG assets merged seamlessly into MasterHRMS Liquid Glass tiles.
 */
export function MasterHrmsModulesQuickGrid() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const canChat = canUseChatWorkspace(user);
  const [expanded, setExpanded] = useState(false);

  const tiles = useMemo(() => {
    const all: QuickModuleTile[] = [
      { key: 'leave', label: 'Leaves', asset: 'leave', route: '/ess/leave', tintBg: theme.bgSuccessSoft, essKey: 'leave' },
      { key: 'expense', label: 'Expenses', asset: 'expense', route: '/ess/expenses', tintBg: theme.bgWarningSoft, essKey: 'expenses' },
      { key: 'loan', label: 'Loans', asset: 'receive_cash', route: '/ess/expenses?tab=loans', tintBg: theme.bgInfoSoft, essKey: 'expenses' },
      { key: 'payroll', label: 'Payroll', asset: 'salary', route: '/ess/payroll', tintBg: theme.bgVioletSoft, essKey: 'payroll' },
      { key: 'smart-punch', label: 'Field Visit', asset: 'visit', route: '/ess/smart-punch', tintBg: theme.bgBrandSoft, essKey: 'smart-punch' },
      { key: 'history', label: 'Attendance', asset: 'history', route: '/ess/timesheet', tintBg: theme.bgInfoSoft, essKey: 'timesheet' },
      { key: 'regularize', label: 'Regularize', asset: 'clipboard', route: '/sheets/submit-regularization', tintBg: theme.bgWarningSoft, essKey: 'timesheet' },
      { key: 'documents', label: 'Documents', asset: 'file_doc', route: '/ess/documents', tintBg: theme.bgBrandSoft, essKey: 'documents' },
      { key: 'digital-id', label: 'Digital ID', asset: 'profile', route: '/sheets/qr-badge', tintBg: theme.bgInfoSoft },
      { key: 'policies', label: 'HR Policies', asset: 'shield', route: '/ess/documents?tab=policies', tintBg: theme.bgVioletSoft, essKey: 'documents' },
      { key: 'assets', label: 'My Assets', asset: 'boxes', route: '/ess/assets', tintBg: theme.bgSuccessSoft, essKey: 'assets' },
      { key: 'holidays', label: 'Holidays', asset: 'sun', route: '/ess/people?tab=holidays', tintBg: theme.bgWarningSoft, essKey: 'people' },
      { key: 'calendar', label: 'Calendar', asset: 'calendar', route: '/apps/calendar', tintBg: theme.bgBrandSoft },
      ...(isCoreModuleEnabled(user, 'projects')
        ? [{ key: 'projects', label: 'Projects', asset: 'boxes' as MasterHrmsAssetKey, route: '/apps/projects', tintBg: theme.bgVioletSoft }]
        : []),
      { key: 'notices', label: 'Notices', asset: 'signboard', route: '/ess/people?tab=announcements', tintBg: theme.bgSuccessSoft, essKey: 'people' },
      { key: 'disciplinary', label: 'Lifecycle', asset: 'mobile_security_lock', route: '/ess/lifecycle', tintBg: theme.bgDangerSoft, essKey: 'lifecycle' },
      { key: 'my-profile', label: 'My Profile', asset: 'team', route: '/sheets/my-profile', tintBg: theme.bgInfoSoft },
      { key: 'chat', label: 'Team Chat', asset: 'chat', route: '/chat', tintBg: theme.bgVioletSoft, requiresChat: true },
      { key: 'offline', label: 'Sync Queue', asset: 'location_routes', route: '/offline', tintBg: theme.bgWarningSoft },
    ];
    return all.filter((item) => {
      if (item.requiresChat && !canChat) return false;
      if (item.essKey && !canAccessEssModule(user, item.essKey)) return false;
      return true;
    });
  }, [canChat, theme, user]);

  const visibleTiles = expanded ? tiles : tiles.slice(0, 9);

  return (
    <MotionLayoutView style={styles.gridWrap}>
      <View style={styles.rowBetween}>
        <View>
          <AppText variant="cardTitle" color={theme.textPrimary}>
            Employee Modules
          </AppText>
          <AppText variant="micro" color={theme.textSecondary}>
            All self-service tools & records
          </AppText>
        </View>
        {tiles.length > 9 ? (
          <SpringPressable
            accessibilityRole="button"
            onPress={() => {
              impactLight();
              setExpanded((prev) => !prev);
            }}
            pressScale={0.94}
            style={[styles.expandPill, { backgroundColor: theme.bgBrandSoft }]}
          >
            <AppText variant="micro" color={theme.brandPrimary}>
              {expanded ? 'Show Less' : `All ${tiles.length}`}
            </AppText>
          </SpringPressable>
        ) : null}
      </View>

      <MotionLayoutView style={styles.grid3}>
        {visibleTiles.map((tile, idx) => (
          <StaggerReveal key={tile.key} index={Math.min(idx, 6)} layout style={styles.grid3Item}>
            <SpringPressable
              testID={`home-module-${tile.key}`}
              accessibilityRole="button"
              accessibilityLabel={`Open ${tile.label}`}
              onPress={() => {
                impactLight();
                router.push(tile.route as never);
              }}
              pressScale={0.94}
              style={[styles.moduleTile, getLiquidGlassStyle(theme, 'card')]}
            >
              <MasterHrmsAssetIcon
                name={tile.asset}
                size={26}
                containerSize={44}
                backgroundColor={tile.tintBg}
                radius={8}
              />
              <AppText
                variant="micro"
                color={theme.textPrimary}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
                style={styles.tileLabel}
              >
                {tile.label}
              </AppText>
            </SpringPressable>
          </StaggerReveal>
        ))}
        {visibleTiles.length % 3 === 2 ? <View style={styles.grid3Item} /> : null}
      </MotionLayoutView>
    </MotionLayoutView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  greetingCard: { gap: 10 },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    flexShrink: 0,
  },
  syncDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  birthdayStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  miniPillBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  sectionCard: { gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayPill: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 2,
    borderRadius: 8,
    borderCurve: 'continuous',
    gap: 4,
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  attActionRow: {
    flexDirection: 'row',
    gap: 6,
  },
  attActionBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  progressTrack: {
    height: 7,
    borderRadius: Radius.full,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  progressSegment: {
    height: '100%',
    borderRadius: Radius.full,
  },
  distRow: {
    flexDirection: 'row',
    gap: 5,
  },
  distChip: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 3,
    borderRadius: 8,
    borderCurve: 'continuous',
    gap: 2,
  },
  gridWrap: {
    width: '100%',
    gap: 10,
  },
  expandPill: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid3: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  grid3Item: {
    width: '31.5%',
    minWidth: 0,
  },
  moduleTile: {
    width: '100%',
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    paddingHorizontal: 4,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  tileLabel: {
    textAlign: 'center',
  },
});
