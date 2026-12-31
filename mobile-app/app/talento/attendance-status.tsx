import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { asStr, employeeDisplayName } from '@/components/ess/helpers';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { AttendanceLogSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { openPhoneDialer } from '@/utils/external-links';
import { canAccessHrModule } from '@/utils/permissions';

/**
 * Talento Screens 19–22: Attendance Status Drill-down (Not Clock in yet, Clock In, Leave, Break, Clock Out, Overtime)
 */
export default function TalentoAttendanceStatusScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const canViewLiveAttendance =
    Boolean(user?.authContextHydrated) && canAccessHrModule(user, 'attendance');
  const { status, title } = useLocalSearchParams<{ status?: string; title?: string }>();
  const statusKey = String(status || 'clock_in');
  const screenTitle = String(title || 'Attendance Status');
  const [search, setSearch] = useState('');

  const hrLiveQuery = useQuery({
    queryKey: ['hr-att-live'],
    queryFn: () => hrmsApi.getHrLiveAttendance(),
    enabled: canViewLiveAttendance,
  });

  const people = useMemo(() => {
    const liveRecords = Array.isArray(hrLiveQuery.data?.todayPunches)
      ? (hrLiveQuery.data?.todayPunches as Record<string, unknown>[])
      : Array.isArray(hrLiveQuery.data?.records)
        ? (hrLiveQuery.data?.records as Record<string, unknown>[])
        : Array.isArray(hrLiveQuery.data?.employees)
          ? (hrLiveQuery.data?.employees as Record<string, unknown>[])
          : [];
    const q = search.trim().toLowerCase();

    return liveRecords.filter((item) => {
      const s = asStr(item.status).toLowerCase();
      const hasCheckIn = Boolean(item.checkIn || item.checkInTime);
      const hasCheckOut = Boolean(item.checkOut || item.checkOutTime);

      const isOvertime = s.includes('overtime');
      const isBreak = s.includes('break');
      const isLeave = s.includes('leave');
      const isClockOut = !isOvertime && !isBreak && !isLeave && (s.includes('out') || hasCheckOut);
      const isClockIn =
        !isOvertime &&
        !isBreak &&
        !isLeave &&
        !isClockOut &&
        (s.includes('present') || s.includes('in') || hasCheckIn);
      const isNotClockedIn = !isOvertime && !isBreak && !isLeave && !isClockOut && !isClockIn;

      if (statusKey === 'clock_in' && !isClockIn) return false;
      if (statusKey === 'not_clocked_in' && !isNotClockedIn) return false;
      if (statusKey === 'clock_out' && !isClockOut) return false;
      if (statusKey === 'leave' && !isLeave) return false;
      if (statusKey === 'break' && !isBreak) return false;
      if (statusKey === 'overtime_in' && !isOvertime) return false;

      if (!q) return true;
      return `${employeeDisplayName(item)} ${asStr(item.designation)} ${asStr(item.department)}`
        .toLowerCase()
        .includes(q);
    });
  }, [hrLiveQuery.data, search, statusKey]);

  if (!canViewLiveAttendance) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: screenTitle }} />
        <View style={styles.restrictedWrap}>
          <EmptyState
            illustration="permissions"
            title="Access Restricted"
            message="Viewing live organization attendance rosters requires HR Attendance permissions."
          />
          <AppButton label="Back to Home" variant="outline" onPress={() => router.replace('/(tabs)/home')} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: screenTitle }} />
      <KeyboardAwareScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={`Search inside ${screenTitle}...`}
          placeholderTextColor={theme.textMuted}
          autoComplete="off"
          textContentType="none"
          autoCapitalize="none"
          returnKeyType="search"
          style={[styles.searchInput, { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary }]}
        />

        {hrLiveQuery.isLoading ? (
          <AttendanceLogSkeleton count={5} />
        ) : hrLiveQuery.isError ? (
          <ErrorState
            message={`Unable to load ${screenTitle.toLowerCase()}.`}
            onRetry={() => {
              void hrLiveQuery.refetch();
            }}
          />
        ) : people.length === 0 ? (
          <EmptyState
            title={`No Employees in ${screenTitle}`}
            message="Live attendance records appear automatically as staff punch in or out."
          />
        ) : (
          <GroupedSection header={`${screenTitle} (${people.length})`}>
            {people.map((person, idx) => {
              const name = employeeDisplayName(person);
              const role = asStr(person.designation || person.jobTitle || person.department, 'Employee');
              const checkIn = asStr(person.checkInTime || person.checkIn);
              const checkOut = asStr(person.checkOutTime || person.checkOut);
              const timeMeta = checkOut ? `Out ${checkOut}` : checkIn ? `In ${checkIn}` : '';
              const phone = asStr(person.phone || person.mobile);
              return (
                <GroupedRow
                  key={asStr(person.id || person.employeeId) || String(idx)}
                  title={name}
                  subtitle={timeMeta ? `${role} · ${timeMeta}` : role}
                  leading={<TalentoAvatar name={name} index={idx} size={38} />}
                  trailing={
                    <View style={styles.trailing}>
                      {phone ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Call ${name}`}
                          onPress={() => void openPhoneDialer(phone)}
                          style={[styles.callBtn, { backgroundColor: theme.bgBrandSoft }]}
                        >
                          <AppSymbol name="phone" size={14} color={theme.brandPrimary} weight="semibold" />
                        </Pressable>
                      ) : null}
                      <AppBadge
                        label={statusKey.replace(/_/g, ' ').toUpperCase()}
                        tone={
                          statusKey === 'not_clocked_in'
                            ? 'danger'
                            : statusKey === 'clock_in'
                              ? 'info'
                              : statusKey === 'clock_out'
                                ? 'success'
                                : 'brand'
                        }
                      />
                    </View>
                  }
                  isLast={idx === people.length - 1}
                />
              );
            })}
          </GroupedSection>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 40, gap: 12 },
  restrictedWrap: { flex: 1, padding: 20, justifyContent: 'center', gap: 16 },
  searchInput: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  callBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
