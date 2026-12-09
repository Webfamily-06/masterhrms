import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { CircularProgress } from '@/components/ui/circular-progress';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { SlideToPunch } from '@/components/ui/slide-to-punch';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

const PUNCH_MODES: readonly {
  key: 'office_gps' | 'selfie_smart' | 'field_visit' | 'wfh';
  label: string;
  symbol: AppSymbolName;
}[] = [
  { key: 'office_gps', label: 'Office GPS', symbol: 'mappin.and.ellipse' },
  { key: 'selfie_smart', label: 'Selfie AI', symbol: 'camera' },
  { key: 'field_visit', label: 'Field Visit', symbol: 'safari' },
  { key: 'wfh', label: 'WFH', symbol: 'house' },
];

export default function AttendanceTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const shiftState = useAppStore((s) => s.shiftState);
  const setShiftState = useAppStore((s) => s.setShiftState);
  const [mode, setMode] = useState<(typeof PUNCH_MODES)[number]['key']>(shiftState.mode);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Tap Refresh GPS to acquire live device coordinates');
  const [loading, setLoading] = useState(false);
  const [punchError, setPunchError] = useState<string | null>(null);
  const [breakBusy, setBreakBusy] = useState(false);

  const { data: breakState, refetch: refetchBreak } = useQuery({
    queryKey: ['me-break-state'],
    queryFn: () => hrmsApi.getBreakState(),
  });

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
      await refetchBreak();
    } catch (err: unknown) {
      setPunchError(err instanceof Error ? err.message : 'Unable to update break state.');
    } finally {
      setBreakBusy(false);
    }
  };

  const { data: records = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['me-attendance-records'],
    queryFn: () => hrmsApi.getAttendanceRecords(),
  });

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
        captureMode: mode === 'selfie_smart' ? 'selfie_mobile' : mode === 'field_visit' ? 'field_gps' : 'office_gps',
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      });
      setShiftState({
        checkedIn: punchType === 'check_in',
        checkInTime: punchType === 'check_in' ? new Date().toISOString() : shiftState.checkInTime,
        checkOutTime: punchType === 'check_out' ? new Date().toISOString() : null,
        mode,
      });
      await queryClient.invalidateQueries({ queryKey: ['me-attendance-records'] });
    } catch (err: unknown) {
      setPunchError(err instanceof Error ? err.message : 'Unable to record attendance punch.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Attendance' }} />
      <OfflineBanner />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.topHeader}>
          <AppText variant="caption" color={theme.textSecondary}>
            GPS Geofence · Selfie AI · Field Visits · Records
          </AppText>
          <AppBadge label={shiftState.checkedIn ? 'On Shift' : 'Off Shift'} tone={shiftState.checkedIn ? 'success' : 'brand'} />
        </View>

        <View style={styles.modeGrid}>
          {PUNCH_MODES.map(({ key, label, symbol }) => {
            const active = mode === key;
            return (
              <Pressable
                key={key}
                onPress={() => setMode(key)}
                style={[
                  styles.modePill,
                  {
                    backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                    borderColor: active ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppSymbol
                  name={symbol}
                  size={15}
                  color={active ? theme.textOnBrand : theme.textSecondary}
                  weight="semibold"
                  filled={active}
                />
                <AppText variant="micro" color={active ? theme.textOnBrand : theme.textPrimary}>
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <AppCard padding={16} style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <AppSymbol name="mappin.and.ellipse" size={18} color={theme.accentInfo} weight="semibold" />
              <AppText variant="cardTitle">Location Verification</AppText>
            </View>
            <Pressable onPress={() => void handleFetchGps()}>
              <AppText variant="captionSemiBold" color={theme.accentInfo}>
                Refresh GPS
              </AppText>
            </Pressable>
          </View>
          <View style={[styles.mapMock, { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo }]}>
            <View style={[styles.geoCircle, { borderColor: theme.accentInfo }]}>
              <View style={[styles.geoCenter, { backgroundColor: theme.brandPrimary }]} />
            </View>
            <View style={styles.flex}>
              <AppText variant="bodySemiBold">
                {coords ? 'Device Coordinates Locked' : 'GPS Standby'}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary} tabular>
                {gpsStatus}
              </AppText>
            </View>
          </View>
        </AppCard>

        <AppCard padding={18} elevated style={styles.punchCard}>
          <CircularProgress
            size={132}
            strokeWidth={10}
            progress={shiftState.checkedIn ? 0.65 : 0.15}
            color={shiftState.checkedIn ? theme.success : theme.brandPrimary}
          >
            <AppText variant="h2" tabular>
              {shiftState.checkedIn ? 'Active' : 'Ready'}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary}>
              {mode.replace('_', ' ').toUpperCase()}
            </AppText>
          </CircularProgress>

          {punchError ? (
            <AppText variant="captionSemiBold" color={theme.danger} selectable>
              {punchError}
            </AppText>
          ) : null}

          <SlideToPunch
            checkedIn={shiftState.checkedIn}
            loading={loading}
            onPunch={() => void handlePunch()}
          />

          {shiftState.checkedIn ? (
            <AppButton
              label={onBreak ? `End Break (${breakMinutes}m logged)` : `Start Break (${breakMinutes}m today)`}
              variant={onBreak ? 'info' : 'outline'}
              loading={breakBusy}
              onPress={() => void handleToggleBreak()}
            />
          ) : null}

          {mode === 'selfie_smart' ? (
            <AppButton
              label="Open Smart Selfie & Field Punch"
              variant="info"
              onPress={() => router.push('/ess/smart-punch')}
              icon={<AppSymbol name="camera" size={17} color={theme.textOnBrand} weight="semibold" />}
            />
          ) : null}
        </AppCard>

        {isLoading ? <LoadingState message="Loading attendance records..." /> : null}
        {isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Unable to fetch attendance records.'}
            onRetry={() => void refetch()}
          />
        ) : null}
        {!isLoading && !isError && records.length === 0 ? (
          <EmptyState
            title="No Attendance Records Yet"
            message="Your check-in and check-out logs will appear here once synced."
          />
        ) : null}
        {!isLoading && !isError && records.length > 0 ? (
          <AppCard padding={16} style={styles.card}>
            <AppText variant="cardTitle">Recent Attendance Logs</AppText>
            {records.slice(0, 8).map((rec, idx) => (
              <View key={String(rec.id || idx)} style={[styles.logRow, { backgroundColor: theme.bgCanvas }]}>
                <View style={[styles.logDot, { backgroundColor: theme.success }]} />
                <AppText variant="captionSemiBold" style={styles.flex}>
                  {rec.date ? new Date(String(rec.date)).toLocaleDateString() : 'Shift'} ·{' '}
                  {String(rec.status || 'recorded').toUpperCase()}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} tabular>
                  {rec.hours ? `${Number(rec.hours).toFixed(1)}h` : '--'}
                </AppText>
              </View>
            ))}
          </AppCard>
        ) : null}

        <View style={styles.linkRow}>
          <Pressable
            onPress={() => router.push('/ess/timesheet')}
            style={[styles.linkCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppSymbol name="tablecells" size={20} color={theme.accentInfo} weight="medium" />
            <AppText variant="captionSemiBold">Timesheet &amp; Regularize</AppText>
          </Pressable>
          <Pressable
            onPress={() => router.push('/ess/smart-punch')}
            style={[styles.linkCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppSymbol name="shield.checkmark" size={20} color={theme.brandPrimary} weight="medium" filled />
            <AppText variant="captionSemiBold">Shift Roster &amp; Policies</AppText>
          </Pressable>
        </View>
      </ScrollView>
    </View>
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
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modeGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  modePill: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  card: { gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mapMock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  geoCircle: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  geoCenter: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderCurve: 'continuous',
  },
  punchCard: {
    alignItems: 'center',
    gap: 16,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  logDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  linkRow: {
    flexDirection: 'row',
    gap: 10,
  },
  linkCard: {
    flex: 1,
    padding: 14,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
});
