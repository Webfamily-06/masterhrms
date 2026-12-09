import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

interface CalendarEventItem {
  id: string;
  title: string;
  category: string;
  dateKey: string;
  timeLabel: string;
  location: string;
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildCurrentWeek() {
  const today = new Date();
  return Array.from({ length: 6 }, (_, offset) => {
    const dt = new Date(today);
    dt.setDate(today.getDate() + offset);
    return {
      key: toDateKey(dt),
      label: dt.toLocaleDateString([], { weekday: 'short' }),
      dayNum: String(dt.getDate()).padStart(2, '0'),
    };
  });
}

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function formatTimeRange(startRaw: unknown, endRaw: unknown): string {
  if (typeof startRaw !== 'string' || !startRaw.trim()) return 'Scheduled';
  const start = new Date(startRaw);
  if (Number.isNaN(start.getTime())) return startRaw;
  const startStr = start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (typeof endRaw === 'string' && endRaw.trim()) {
    const end = new Date(endRaw);
    if (!Number.isNaN(end.getTime())) {
      return `${startStr} - ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
  }
  return startStr;
}

function normalizeEvent(row: Record<string, unknown>, idx: number): CalendarEventItem {
  const startRaw = row.startDate || row.startAt || row.date;
  const endRaw = row.endDate || row.endAt;
  const dt = typeof startRaw === 'string' ? new Date(startRaw) : null;
  const dateKey = dt && !Number.isNaN(dt.getTime()) ? toDateKey(dt) : '';
  return {
    id: asStr(row.id) || asStr(row._id) || `ev-${idx}`,
    title: asStr(row.title) || asStr(row.name, 'Calendar Event'),
    category: asStr(row.category || row.type, 'meeting').toLowerCase(),
    dateKey,
    timeLabel: asStr(row.time) || formatTimeRange(startRaw, endRaw),
    location: asStr(row.location, 'Workspace'),
  };
}

export default function CalendarAppScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const weekDays = useMemo(() => buildCurrentWeek(), []);

  const [selectedDay, setSelectedDay] = useState(weekDays[0]?.key || toDateKey(new Date()));
  const [category, setCategory] = useState('all');
  const [newTitle, setNewTitle] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const monthSubtitle = useMemo(
    () => new Date().toLocaleDateString([], { month: 'long', year: 'numeric' }),
    []
  );

  const {
    data: rawEvents = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['app-calendar'],
    queryFn: () => hrmsApi.getCalendarEvents(),
  });

  const events = useMemo(
    () => (Array.isArray(rawEvents) ? rawEvents.map((row, idx) => normalizeEvent(row, idx)) : []),
    [rawEvents]
  );

  const filteredEvents = useMemo(
    () =>
      events.filter((ev) => {
        const matchCat = category === 'all' || ev.category === category;
        const matchDate = !ev.dateKey || ev.dateKey === selectedDay;
        return matchCat && matchDate;
      }),
    [events, category, selectedDay]
  );

  const createMutation = useMutation({
    mutationFn: async (title: string) => {
      const start = new Date(`${selectedDay}T10:00:00`);
      const end = new Date(`${selectedDay}T10:30:00`);
      return hrmsApi.createCalendarEvent({
        title,
        startDate: Number.isNaN(start.getTime()) ? new Date().toISOString() : start.toISOString(),
        endDate: Number.isNaN(end.getTime()) ? new Date(Date.now() + 1800000).toISOString() : end.toISOString(),
        category: category === 'all' ? 'meeting' : category,
      });
    },
    onSuccess: async () => {
      notifySuccess();
      setNewTitle('');
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-calendar'] });
    },
    onError: (err: unknown) => {
      notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to create calendar event.');
    },
  });

  const handleAddEvent = () => {
    if (!newTitle.trim() || createMutation.isPending) return;
    setActionError(null);
    createMutation.mutate(newTitle.trim());
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Calendar & Meetings' }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="caption" color={theme.textSecondary}>
            {`${monthSubtitle} · Synced with HRMS`}
          </AppText>
          <AppBadge label={`${filteredEvents.length} Events`} tone="brand" />
        </View>
        <AppCard padding={14}>
          <View style={styles.weekRow}>
            {weekDays.map((d) => {
              const active = selectedDay === d.key;
              return (
                <Pressable
                  key={d.key}
                  onPress={() => setSelectedDay(d.key)}
                  style={[
                    styles.dayCell,
                    {
                      backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                      borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                    },
                  ]}
                >
                  <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                    {d.label}
                  </AppText>
                  <AppText variant="h3" color={active ? theme.textOnBrand : theme.textPrimary} tabular>
                    {d.dayNum}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </AppCard>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {[
            ['all', 'All'],
            ['meeting', 'Meetings'],
            ['training', 'Training'],
            ['holiday', 'Holidays'],
          ].map(([k, lbl]) => {
            const active = category === k;
            return (
              <Pressable
                key={k}
                onPress={() => setCategory(k)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.accentInfo : theme.bgSurface,
                    borderColor: active ? theme.accentInfo : theme.border,
                  },
                ]}
              >
                <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                  {lbl}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <AppCard padding={14} style={styles.quickAdd}>
          <TextInput
            value={newTitle}
            onChangeText={setNewTitle}
            placeholder="Schedule meeting or event..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="sentences"
            returnKeyType="done"
            onSubmitEditing={handleAddEvent}
            style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
          />
          <AppButton
            label={createMutation.isPending ? 'Saving...' : 'Schedule'}
            variant="primary"
            loading={createMutation.isPending}
            onPress={handleAddEvent}
            icon={<AppSymbol name="plus" size={16} color={theme.textOnBrand}  weight="medium" />}
            style={styles.addBtn}
          />
        </AppCard>

        {actionError ? (
          <AppText variant="caption" color={theme.danger}>
            {actionError}
          </AppText>
        ) : null}

        {isLoading ? (
          <LoadingState message="Loading calendar agenda..." />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Unable to load calendar events.'}
            onRetry={() => void refetch()}
          />
        ) : filteredEvents.length === 0 ? (
          <EmptyState
            title="No Events Scheduled"
            message="No meetings, trainings, or holidays are scheduled for the selected date."
          />
        ) : (
          <GroupedSection title="Scheduled Agenda">
            {filteredEvents.map((ev) => (
              <GroupedRow key={ev.id}>
                <View style={styles.rowBetween}>
                  <AppBadge label={ev.category.toUpperCase()} tone={ev.category === 'meeting' ? 'info' : 'violet'} />
                  <AppText variant="captionSemiBold" color={theme.brandPrimary} tabular>
                    {ev.timeLabel}
                  </AppText>
                </View>
                <AppText variant="cardTitle">{ev.title}</AppText>
                <View style={styles.rowBetween}>
                  <View style={styles.locRow}>
                    <AppSymbol name="mappin.and.ellipse" size={14} color={theme.textMuted} weight="medium" />
                    <AppText variant="caption" color={theme.textSecondary}>
                      {ev.location}
                    </AppText>
                  </View>
                  <AppSymbol name="calendar" size={16} color={theme.textMuted} weight="medium" />
                </View>
              </GroupedRow>
            ))}
          </GroupedSection>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  weekRow: { flexDirection: 'row', gap: 8 },
  dayCell: {
    flex: 1,
    minHeight: 58,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  filterRow: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickAdd: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: {
    flex: 1,
    height: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  addBtn: { minHeight: 46 },
  eventCard: { gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
