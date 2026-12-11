import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { asStr, employeeDisplayName } from '@/components/ess/helpers';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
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
import { isHrUser } from '@/utils/roles';

/**
 * Talento Screens 19–22: Attendance Status Drill-down (Not Clock in yet, Clock In, Leave, Break, Overtime)
 */
export default function TalentoAttendanceStatusScreen() {
  const theme = useAppTheme();
  const user = useAppStore((s) => s.user);
  const canAccessHr = isHrUser(user);
  const { status, title } = useLocalSearchParams<{ status?: string; title?: string }>();
  const statusKey = String(status || 'clock_in');
  const screenTitle = String(title || 'Attendance Status');
  const [search, setSearch] = useState('');

  const hrLiveQuery = useQuery({
    queryKey: ['hr-att-live'],
    queryFn: () => hrmsApi.getHrLiveAttendance(),
    enabled: canAccessHr,
  });

  const dirQuery = useQuery({
    queryKey: ['ess-directory'],
    queryFn: () => hrmsApi.getDirectory(),
  });

  const people = useMemo(() => {
    const liveRecords = Array.isArray(hrLiveQuery.data?.records)
      ? (hrLiveQuery.data?.records as Record<string, unknown>[])
      : Array.isArray(hrLiveQuery.data?.employees)
        ? (hrLiveQuery.data?.employees as Record<string, unknown>[])
        : [];
    const source = liveRecords.length > 0 ? liveRecords : (dirQuery.data || []);
    const q = search.trim().toLowerCase();

    return source
      .filter((item, idx) => {
        if (liveRecords.length > 0) {
          const s = asStr(item.status).toLowerCase();
          if (statusKey === 'clock_in' && !(s.includes('present') || s.includes('in') || item.checkIn)) return false;
          if (statusKey === 'leave' && !s.includes('leave')) return false;
          if (statusKey === 'break' && !s.includes('break')) return false;
          if (statusKey === 'overtime_in' && !s.includes('overtime')) return false;
        } else if (idx >= 12) {
          return false;
        }
        if (!q) return true;
        return `${employeeDisplayName(item)} ${asStr(item.designation)} ${asStr(item.department)}`.toLowerCase().includes(q);
      });
  }, [dirQuery.data, hrLiveQuery.data, search, statusKey]);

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

        {hrLiveQuery.isLoading && dirQuery.isLoading ? (
          <AttendanceLogSkeleton count={5} />
        ) : hrLiveQuery.isError && dirQuery.isError ? (
          <ErrorState
            message={`Unable to load ${screenTitle.toLowerCase()}.`}
            onRetry={() => {
              if (canAccessHr) void hrLiveQuery.refetch();
              void dirQuery.refetch();
            }}
          />
        ) : people.length === 0 ? (
          <EmptyState title={`No Employees in ${screenTitle}`} message="Live status updates appear automatically as staff punch in or out." />
        ) : (
          <GroupedSection header={`${screenTitle} (${people.length})`}>
            {people.map((person, idx) => {
              const name = employeeDisplayName(person);
              const role = asStr(person.designation || person.jobTitle || person.department, 'Employee');
              const checkIn = asStr(person.checkInTime || person.checkIn);
              const phone = asStr(person.phone || person.mobile);
              return (
                <GroupedRow
                  key={asStr(person.id) || String(idx)}
                  title={name}
                  subtitle={checkIn ? `${role} · ${checkIn}` : role}
                  leading={<TalentoAvatar name={name} index={idx} size={38} />}
                  trailing={
                    <View style={styles.trailing}>
                      {phone ? (
                        <Pressable
                          onPress={() => void openPhoneDialer(phone)}
                          style={[styles.callBtn, { backgroundColor: theme.bgBrandSoft }]}
                        >
                          <AppSymbol name="phone" size={14} color={theme.brandPrimary} weight="semibold" />
                        </Pressable>
                      ) : null}
                      <AppBadge
                        label={statusKey.replace(/_/g, ' ').toUpperCase()}
                        tone={statusKey === 'not_clocked_in' ? 'danger' : statusKey === 'clock_in' ? 'info' : 'brand'}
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
  searchInput: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  callBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
