import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HrAttendancePanel, HrEmployeesPanel } from '@/components/hr/operations-panels';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { CircularProgress } from '@/components/ui/circular-progress';
import { DateTileBadge } from '@/components/ui/date-tile-badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { MasterHrmsHeroBanner, MasterHrmsQuickActionRow } from '@/components/ui/masterhrms-page-kit';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { type MasterHrmsAssetKey } from '@/constants/masterhrms-assets';
import { AttendanceLogSkeleton } from '@/components/ui/skeletons';
import { SlideToPunch } from '@/components/ui/slide-to-punch';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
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

export default function AttendanceTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const shiftState = useAppStore((s) => s.shiftState);
  const setShiftState = useAppStore((s) => s.setShiftState);

  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;

  const [hrView, setHrView] = useState<'directory' | 'rollcall'>('directory');
  const [mode, setMode] = useState<(typeof PUNCH_MODES)[number]['key']>(shiftState.mode);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Tap Refresh GPS to acquire live device coordinates');
  const [loading, setLoading] = useState(false);
  const [punchError, setPunchError] = useState<string | null>(null);
  const [breakBusy, setBreakBusy] = useState(false);

  const { data: breakState, refetch: refetchBreak } = useQuery({
    queryKey: ['me-break-state'],
    queryFn: () => hrmsApi.getBreakState(),
    enabled: !isHrMode,
  });

  const { data: records = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['me-attendance-records'],
    queryFn: () => hrmsApi.getAttendanceRecords(),
    enabled: !isHrMode,
  });

  // ── HR WORKSPACE: PEOPLE & LIVE ROLL CALL TAB ──
  if (isHrMode) {
    const canSeeRollCall = canAccessHrModule(user, 'attendance');
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'People' }} />
        <LiquidScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        >
          <OfflineBanner />
          {canSeeRollCall ? (
            <SegmentedControl
              value={hrView}
              onChange={setHrView}
              options={[
                { key: 'directory', label: 'Directory' },
                { key: 'rollcall', label: 'Live Roll Call' },
              ]}
            />
          ) : null}
          {hrView === 'rollcall' && canSeeRollCall ? <HrAttendancePanel /> : <HrEmployeesPanel />}
        </LiquidScrollView>
        <LiquidGlassBackdrop />
      </View>
    );
  }

  // ── EMPLOYEE WORKSPACE: ATTENDANCE TAB ──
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

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Attendance' }} />

      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <OfflineBanner />
        {/* Cloned MasterHRMS Attendance Hero Banner */}
        <MasterHrmsHeroBanner
          asset={shiftState.checkedIn ? 'time' : 'map_marker'}
          title={shiftState.checkedIn ? 'On Duty · Shift Active' : 'Attendance Check-In'}
          subtitle={gpsStatus}
          badgeLabel={shiftState.checkedIn ? 'LIVE' : 'READY'}
          tone={shiftState.checkedIn ? 'success' : 'brand'}
          stats={[
            { label: 'Mode', value: PUNCH_MODES.find((p) => p.key === mode)?.label || 'Office GPS' },
            { label: 'Break', value: onBreak ? `Active (${breakMinutes}m)` : `${breakMinutes}m` },
            { label: 'Logs', value: String(records.length) },
          ]}
        />

        {/* Cloned MasterHRMS Attendance Quick Actions */}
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
              key: 'history',
              label: 'History',
              asset: 'history',
              bg: theme.bgInfoSoft,
              onPress: () => router.push('/ess/timesheet'),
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

        {/* Shift Progress Card */}
        <AppCard padding={16} style={styles.heroCard}>
          <View style={styles.heroRow}>
            <CircularProgress
              progress={shiftState.checkedIn ? 0.65 : 0.12}
              size={76}
              strokeWidth={7}
              color={shiftState.checkedIn ? theme.success : theme.brandPrimary}
            >
              <AppText variant="captionSemiBold" color={shiftState.checkedIn ? theme.success : theme.brandPrimary}>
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
                {coords ? `GPS Verified (${coords.lat}, ${coords.lng})` : 'Tap Refresh GPS to lock location'}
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

        {/* Quick Attendance Self-Service */}
        <GroupedSection header="Attendance Tools" disableViewToggle>
          <GroupedRow
            title="Submit Regularization / WFH"
            subtitle="Correct missed punches or request work-from-home"
            leading={<MasterHrmsAssetIcon name="clipboard" size={20} containerSize={36} backgroundColor={theme.bgWarningSoft} radius={Radius.sm} />}
            onPress={() => router.push('/sheets/submit-regularization' as never)}
            showChevron
          />
          <GroupedRow
            title="Timesheets, Shifts & Policies"
            subtitle="Log project hours and inspect assigned shifts"
            leading={<MasterHrmsAssetIcon name="history" size={20} containerSize={36} backgroundColor={theme.bgInfoSoft} radius={Radius.sm} />}
            onPress={() => router.push('/ess/timesheet')}
            showChevron
            isLast
          />
        </GroupedSection>

        {/* Monthly Logs */}
        {isLoading ? (
          <AttendanceLogSkeleton />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Unable to load attendance logs.'}
            onRetry={() => void refetch()}
          />
        ) : records.length === 0 ? (
          <EmptyState
            illustration="shifts"
            title="No Attendance Records Yet"
            message="Your daily check-ins, shift hours, and overtime logs will appear here."
          />
        ) : (
          <GroupedSection header={`Attendance Logs (${records.length})`}>
            {records.slice(0, 31).map((rec, idx, arr) => {
              const r = rec as Record<string, unknown>;
              const dateLabel = String(r.date || r.attendanceDate || r.createdAt || '').slice(0, 10) || 'Record';
              const inTime = r.checkIn ? String(r.checkIn).slice(11, 16) : '—';
              const outTime = r.checkOut ? String(r.checkOut).slice(11, 16) : '—';
              const status = String(r.status || 'PRESENT').toUpperCase();
              return (
                <GroupedRow
                  key={String(r.id || idx)}
                  title={`In ${inTime}  ·  Out ${outTime}`}
                  subtitle={dateLabel}
                  leading={<DateTileBadge date={dateLabel} size={44} />}
                  trailing={
                    <AppBadge
                      label={status}
                      tone={status.includes('PRESENT') ? 'success' : status.includes('ABSENT') ? 'danger' : 'warning'}
                    />
                  }
                  isLast={idx === arr.length - 1}
                />
              );
            })}
          </GroupedSection>
        )}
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
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 110,
    gap: 14,
  },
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
