import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField, TimePickerField } from '@/components/ui/picker-fields';
import { EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/services/api';
import {
  type CalendarReminderPayload,
  type CreateCalendarEventPayload,
  type UpdateCalendarEventPayload,
  hrmsApi,
} from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import {
  buildRRuleString,
  getEventDateKey,
  getSelectedCalendarEventCache,
  normalizeCalendarConflicts,
  pad2,
  parseDateKey,
  parseRRuleToFormState,
  preserveSecondaryReminders,
  RECURRENCE_OPTIONS,
  REMINDER_PRESETS,
  resolveEffectiveTimeZone,
  RRULE_WEEKDAYS,
  toDateKey,
  VISIBILITY_OPTIONS,
  type ConflictSummary,
} from '@/utils/calendar';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

const DEFAULT_SYSTEM_CATEGORIES = [
  'Meetings',
  'Training',
  'Holidays',
  'General Events',
  'Candidate Interviews',
  'Candidate Onboarding',
  'organization',
];

const QUICK_TIME_SLOTS = [
  { label: '09:00–10:00', start: '09:00', end: '10:00' },
  { label: '10:00–11:00', start: '10:00', end: '11:00' },
  { label: '11:30–12:30', start: '11:30', end: '12:30' },
  { label: '14:00–15:00', start: '14:00', end: '15:00' },
  { label: '16:00–17:00', start: '16:00', end: '17:00' },
];

function addDaysToKey(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

export default function CalendarEventFormSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const tenantTimeZone = useAppStore((s) => s.tenant.timezone);
  const hrAccess = useMemo(() => isHrUser(user), [user]);

  const params = useLocalSearchParams<{
    mode?: string;
    eventId?: string;
    initialDate?: string;
  }>();

  const isEditMode = params.mode === 'edit' && Boolean(params.eventId);
  const cachedEditingEvent = useMemo(() => {
    if (!isEditMode) return null;
    const cached = getSelectedCalendarEventCache();
    return cached && cached.id === params.eventId ? cached : null;
  }, [isEditMode, params.eventId]);

  const detailQuery = useQuery({
    queryKey: ['calendar-event-detail', params.eventId],
    enabled: Boolean(isEditMode && params.eventId),
    queryFn: () => hrmsApi.getCalendarEvent(String(params.eventId)),
  });
  const editingEvent = useMemo(
    () => (detailQuery.data ? { ...cachedEditingEvent, ...detailQuery.data } : cachedEditingEvent),
    [cachedEditingEvent, detailQuery.data]
  );

  const initialRRule = useMemo(
    () => parseRRuleToFormState(cachedEditingEvent?.recurrenceRule),
    [cachedEditingEvent?.recurrenceRule]
  );
  const effectiveTimeZone = useMemo(
    () => resolveEffectiveTimeZone(editingEvent?.timezone, tenantTimeZone),
    [editingEvent?.timezone, tenantTimeZone]
  );

  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const defaultDate = useMemo(() => {
    if (editingEvent?.startDate) {
      return getEventDateKey(editingEvent.startDate, editingEvent.allDay, editingEvent.timezone || tenantTimeZone);
    }
    const requested = params.initialDate?.trim();
    if (requested && parseDateKey(requested) && requested >= todayKey) {
      return requested;
    }
    return todayKey;
  }, [editingEvent, tenantTimeZone, params.initialDate, todayKey]);

  const formatHHMMInTz = (iso?: string, fallback = '10:00') => {
    if (!iso) return fallback;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return fallback;
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: effectiveTimeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(d);
      const hh = parts.find((p) => p.type === 'hour')?.value;
      const mm = parts.find((p) => p.type === 'minute')?.value;
      if (hh && mm) return `${hh === '24' ? '00' : hh}:${mm}`;
    } catch {
      // fallback below
    }
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };

  const [title, setTitle] = useState(cachedEditingEvent?.title || '');
  const [date, setDate] = useState(defaultDate);
  const [allDay, setAllDay] = useState(Boolean(cachedEditingEvent?.allDay));
  const [startTime, setStartTime] = useState(() => formatHHMMInTz(cachedEditingEvent?.startDate, '10:00'));
  const [endTime, setEndTime] = useState(() => formatHHMMInTz(cachedEditingEvent?.endDate, '11:00'));
  const [category, setCategory] = useState(cachedEditingEvent?.category || 'Meetings');
  const [location, setLocation] = useState(cachedEditingEvent?.location || '');
  const [meetingLink, setMeetingLink] = useState(cachedEditingEvent?.meetingLink || '');
  const [roomId, setRoomId] = useState(cachedEditingEvent?.roomId || '');
  const [visibility, setVisibility] = useState<'private' | 'team' | 'organization'>(
    (cachedEditingEvent?.visibility as 'private' | 'team' | 'organization') ||
      (hrAccess ? 'organization' : 'team')
  );
  const [description, setDescription] = useState(cachedEditingEvent?.description || '');
  const [recurrenceFreq, setRecurrenceFreq] = useState<'none' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'>(
    initialRRule.recurrenceFreq
  );
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<string[]>(initialRRule.recurrenceWeekdays);
  const [recurrenceEndType, setRecurrenceEndType] = useState<'never' | 'count'>(initialRRule.recurrenceEndType);
  const [recurrenceCount, setRecurrenceCount] = useState(initialRRule.recurrenceCount);
  const [editRecurrenceScope, setEditRecurrenceScope] = useState<'this_occurrence' | 'all_occurrences'>(
    'this_occurrence'
  );

  const [reminderEnabled, setReminderEnabled] = useState(
    cachedEditingEvent ? (cachedEditingEvent.reminders?.length ?? 0) > 0 : true
  );
  const [reminderMinutes, setReminderMinutes] = useState<number>(
    cachedEditingEvent?.reminders?.[0]?.minutesBefore ?? 15
  );
  const [reminderChannel, setReminderChannel] = useState<'both' | 'email' | 'in_app'>(
    cachedEditingEvent?.reminders?.[0]?.channel || 'both'
  );

  const [memberSearch, setMemberSearch] = useState('');
  const [recipientLimit, setRecipientLimit] = useState(25);
  const [selectedShares, setSelectedShares] = useState<Array<{ recipientId: string; permission: 'view' | 'edit' }>>(
    () =>
      Array.isArray(cachedEditingEvent?.shares)
        ? cachedEditingEvent.shares.map((s) => ({
            recipientId: s.recipientId,
            permission: s.permission === 'edit' ? 'edit' : 'view',
          }))
        : []
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<ConflictSummary[] | null>(null);
  const [pendingPayload, setPendingPayload] = useState<CreateCalendarEventPayload | null>(null);

  const hydratedDetailRef = useRef(false);
  useEffect(() => {
    if (!isEditMode || !detailQuery.data || hydratedDetailRef.current) return;
    hydratedDetailRef.current = true;
    const d = detailQuery.data;
    const parsed = parseRRuleToFormState(d.recurrenceRule);
    setRecurrenceFreq(parsed.recurrenceFreq);
    setRecurrenceWeekdays(parsed.recurrenceWeekdays);
    setRecurrenceEndType(parsed.recurrenceEndType);
    setRecurrenceCount(parsed.recurrenceCount);
    if (Array.isArray(d.reminders) && d.reminders.length > 0) {
      setReminderEnabled(true);
      setReminderMinutes(d.reminders[0].minutesBefore ?? 15);
      setReminderChannel(d.reminders[0].channel || 'both');
    }
    if (Array.isArray(d.shares)) {
      setSelectedShares(
        d.shares.map((s) => ({
          recipientId: s.recipientId,
          permission: s.permission === 'edit' ? 'edit' : 'view',
        }))
      );
    }
    if (!cachedEditingEvent) {
      setTitle(d.title || '');
      if (d.startDate) {
        setDate(getEventDateKey(d.startDate, d.allDay, d.timezone || tenantTimeZone));
        setStartTime(formatHHMMInTz(d.startDate, '10:00'));
      }
      if (d.endDate) setEndTime(formatHHMMInTz(d.endDate, '11:00'));
      setAllDay(Boolean(d.allDay));
      setCategory(d.category || 'Meetings');
      setLocation(d.location || '');
      setMeetingLink(d.meetingLink || '');
      setRoomId(d.roomId || '');
      if (d.visibility === 'private' || d.visibility === 'team' || d.visibility === 'organization') {
        setVisibility(d.visibility);
      }
      setDescription(d.description || '');
    }
  }, [isEditMode, detailQuery.data, cachedEditingEvent, tenantTimeZone]);

  const categoriesQuery = useQuery({
    queryKey: ['calendar-categories'],
    queryFn: () => hrmsApi.getCalendarCategories(),
  });

  const roomsQuery = useQuery({
    queryKey: ['calendar-rooms'],
    queryFn: () => hrmsApi.getCalendarRooms(),
  });

  const recipientsQuery = useQuery({
    queryKey: ['calendar-eligible-recipients', memberSearch.trim()],
    queryFn: () => hrmsApi.getCalendarEligibleRecipients(memberSearch.trim() || undefined),
  });

  const availableCategories = useMemo(() => {
    const dbCats = categoriesQuery.data || [];
    const seen = new Set<string>();
    const list: Array<{ name: string; label: string }> = [];
    for (const c of dbCats) {
      const name = String(c.name || '').trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      list.push({ name, label: name });
    }
    if (list.length === 0) {
      for (const fallback of DEFAULT_SYSTEM_CATEGORIES) {
        list.push({ name: fallback, label: fallback === 'organization' ? 'Company Event' : fallback });
      }
    }
    return list;
  }, [categoriesQuery.data]);

  const { visibleRecipients, hasMoreRecipients } = useMemo(() => {
    const all = recipientsQuery.data || [];
    const q = memberSearch.trim().toLowerCase();
    const list = q
      ? all.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            (r.email || '').toLowerCase().includes(q) ||
            (r.department || '').toLowerCase().includes(q)
        )
      : all;
    return {
      visibleRecipients: list.slice(0, recipientLimit),
      hasMoreRecipients: list.length > recipientLimit,
    };
  }, [recipientsQuery.data, memberSearch, recipientLimit]);

  const isRecurringEditTarget = Boolean(
    isEditMode &&
      (editingEvent?.isRecurringInstance ||
        editingEvent?.recurringSeriesId ||
        editingEvent?.recurrenceRule)
  );
  const canOverrideConflicts = Boolean(
    !isEditMode ||
      hrAccess ||
      editingEvent?.userPermission === 'owner' ||
      (user?.id && editingEvent?.userId === user.id)
  );

  const saveMutation = useMutation({
    mutationFn: async (payload: CreateCalendarEventPayload & { recurrenceScope?: 'this_occurrence' | 'all_occurrences' }) => {
      if (isEditMode && params.eventId) {
        const updatePayload: UpdateCalendarEventPayload = {
          ...payload,
          recurrenceScope:
            payload.recurrenceScope || (isRecurringEditTarget ? editRecurrenceScope : undefined),
        };
        return hrmsApi.updateCalendarEvent(params.eventId, updatePayload);
      }
      return hrmsApi.createCalendarEvent(payload);
    },
    onSuccess: async () => {
      notifySuccess();
      setConflicts(null);
      setPendingPayload(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
        isEditMode && params.eventId
          ? queryClient.invalidateQueries({ queryKey: ['calendar-event-detail', params.eventId] })
          : Promise.resolve(),
      ]);
      router.back();
    },
    onError: (err, vars) => {
      notifyError();
      if (err instanceof ApiError && err.status === 409) {
        setConflicts(normalizeCalendarConflicts(err.data));
        setPendingPayload(vars);
        setErrorMsg('Schedule conflict detected. Review below or tap "Schedule Anyway".');
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save calendar event.');
    },
  });

  const toggleShareRecipient = (recipientId: string) => {
    impactLight();
    setSelectedShares((prev) => {
      const exists = prev.find((s) => s.recipientId === recipientId);
      if (exists) return prev.filter((s) => s.recipientId !== recipientId);
      return [...prev, { recipientId, permission: 'view' }];
    });
  };

  const toggleSharePermission = (recipientId: string) => {
    impactLight();
    setSelectedShares((prev) =>
      prev.map((s) =>
        s.recipientId === recipientId
          ? { ...s, permission: s.permission === 'edit' ? 'view' : 'edit' }
          : s
      )
    );
  };

  const buildPayload = (ignoreConflicts = false): CreateCalendarEventPayload | null => {
    setErrorMsg(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg('Please enter an event or meeting title.');
      notifyError();
      return null;
    }

    const parsedDate = parseDateKey(date);
    if (!parsedDate) {
      setErrorMsg('Enter a valid date in YYYY-MM-DD format.');
      notifyError();
      return null;
    }

    const isEditingPast =
      isEditMode &&
      editingEvent?.startDate &&
      toDateKey(new Date(editingEvent.startDate)) < todayKey;
    if (!isEditingPast && date < todayKey) {
      setErrorMsg('Event date cannot be scheduled before today. Pick today or a future date.');
      notifyError();
      return null;
    }

    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!allDay) {
      if (!timeRegex.test(startTime.trim()) || !timeRegex.test(endTime.trim())) {
        setErrorMsg('Enter Start & End Time in 24-hour HH:MM format (e.g. 10:00).');
        notifyError();
        return null;
      }
      if (endTime.trim() <= startTime.trim()) {
        setErrorMsg('End time must be later than start time.');
        notifyError();
        return null;
      }
    }

    const startIso = allDay ? `${date}T00:00:00` : `${date}T${startTime.trim()}:00`;
    const endIso = allDay ? `${date}T23:59:59` : `${date}T${endTime.trim()}:00`;

    const recurrenceRule = buildRRuleString(
      recurrenceFreq,
      recurrenceEndType,
      undefined,
      Number(recurrenceCount) || 10,
      recurrenceWeekdays
    );

    const reminders: CalendarReminderPayload[] = preserveSecondaryReminders(
      reminderEnabled,
      reminderMinutes,
      reminderChannel,
      editingEvent?.reminders
    );

    return {
      title: trimmedTitle,
      startDate: startIso,
      endDate: endIso,
      allDay,
      category: category || 'Meetings',
      location: location.trim() || undefined,
      meetingLink: meetingLink.trim() || undefined,
      roomId: roomId || undefined,
      recurrenceRule,
      description: description.trim() || undefined,
      visibility,
      timezone: effectiveTimeZone,
      sharedWith: selectedShares.length > 0 ? selectedShares : undefined,
      reminders,
      ignoreConflicts,
      ...(isRecurringEditTarget ? { recurrenceScope: editRecurrenceScope } : {}),
    };
  };

  const handleSubmit = () => {
    const payload = buildPayload(false);
    if (!payload) return;
    saveMutation.mutate(payload);
  };

  const handleForceSubmit = () => {
    if (!pendingPayload) return;
    saveMutation.mutate({
      ...pendingPayload,
      ignoreConflicts: true,
      ...(isRecurringEditTarget ? { recurrenceScope: editRecurrenceScope } : {}),
    });
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen
        options={{
          title: isEditMode ? 'Edit Event' : hrAccess ? 'Schedule Event / Meeting' : 'New Calendar Event',
        }}
      />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'cancel',
            icon: 'xmark',
            accessibilityLabel: 'Cancel',
            disabled: saveMutation.isPending,
            onPress: () => router.back(),
          },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'save',
            icon: 'checkmark',
            accessibilityLabel: isEditMode ? 'Save Changes' : 'Create Event',
            disabled: saveMutation.isPending || !title.trim(),
            onPress: handleSubmit,
          },
        ]}
      />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={120}
      >
        {/* 1. Core Event / Meeting Details */}
        <GroupedSection title="Event & Meeting Details">
          <GroupedRow>
            <AppText variant="captionSemiBold">Event Title *</AppText>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Q4 HR Strategy Sync or Team Town Hall"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[
                styles.input,
                { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
              ]}
            />
          </GroupedRow>

          <GroupedRow>
            <AppText variant="captionSemiBold">Category</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {availableCategories.map((cat) => {
                const active = category.toLowerCase() === cat.name.toLowerCase();
                return (
                  <Pressable
                    key={cat.name}
                    onPress={() => {
                      impactLight();
                      setCategory(cat.name);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {cat.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </GroupedRow>

          <GroupedRow>
            <DatePickerField
              testID="calendar-event-date-picker"
              label="Event Date *"
              value={date}
              minDate={todayKey}
              onChange={setDate}
            />
            <View style={styles.chipWrap}>
              {[
                { label: 'Today', key: addDaysToKey(0) },
                { label: 'Tomorrow', key: addDaysToKey(1) },
                { label: '+3 Days', key: addDaysToKey(3) },
                { label: 'Next Week', key: addDaysToKey(7) },
              ].map((preset) => {
                const active = date === preset.key;
                return (
                  <Pressable
                    key={preset.label}
                    onPress={() => {
                      impactLight();
                      setDate(preset.key);
                    }}
                    style={[
                      styles.smallChip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.brandPrimary : theme.textSecondary}>
                      {preset.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>

          <GroupedRow>
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <AppText variant="bodySemiBold">All Day Event</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Spans the entire calendar day
                </AppText>
              </View>
              <Switch
                value={allDay}
                onValueChange={(v) => {
                  impactLight();
                  setAllDay(v);
                }}
                trackColor={{ false: theme.border, true: theme.brandPrimary }}
              />
            </View>
          </GroupedRow>

          {!allDay ? (
            <GroupedRow>
              <AppText variant="captionSemiBold">Time Window (24h HH:MM)</AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {QUICK_TIME_SLOTS.map((slot) => {
                  const active = startTime === slot.start && endTime === slot.end;
                  return (
                    <Pressable
                      key={slot.label}
                      onPress={() => {
                        impactLight();
                        setStartTime(slot.start);
                        setEndTime(slot.end);
                      }}
                      style={[
                        styles.smallChip,
                        {
                          backgroundColor: active ? theme.bgBrandSoft : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.brandPrimary : theme.textSecondary}>
                        {slot.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={styles.rowTwo}>
                <TimePickerField
                  testID="calendar-event-start-time-picker"
                  label="Start Time"
                  value={startTime}
                  onChange={setStartTime}
                  style={styles.flex}
                />
                <TimePickerField
                  testID="calendar-event-end-time-picker"
                  label="End Time"
                  value={endTime}
                  onChange={setEndTime}
                  style={styles.flex}
                />
              </View>
            </GroupedRow>
          ) : null}
        </GroupedSection>

        {/* 2. Venue, Video Link & Room Booking */}
        <GroupedSection title="Location, Video Link & Meeting Room">
          <GroupedRow>
            <AppText variant="captionSemiBold">Location</AppText>
            <TextInput
              value={location}
              onChangeText={setLocation}
              placeholder="e.g. Conference Room B or Main Office"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[
                styles.input,
                { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
              ]}
            />
          </GroupedRow>

          <GroupedRow>
            <AppText variant="captionSemiBold">Meeting Link (Video Conferencing)</AppText>
            <TextInput
              value={meetingLink}
              onChangeText={setMeetingLink}
              placeholder="https://meet.google.com/..."
              placeholderTextColor={theme.textMuted}
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              style={[
                styles.input,
                { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
              ]}
            />
          </GroupedRow>

          {(roomsQuery.data || []).length > 0 ? (
            <GroupedRow>
              <AppText variant="captionSemiBold">Book Meeting Room</AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                <Pressable
                  onPress={() => {
                    impactLight();
                    setRoomId('');
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: !roomId ? theme.brandPrimary : theme.bgCanvas,
                      borderColor: !roomId ? theme.brandPrimary : theme.border,
                    },
                  ]}
                >
                  <AppText variant="captionSemiBold" color={!roomId ? theme.textOnBrand : theme.textSecondary}>
                    No Room
                  </AppText>
                </Pressable>
                {(roomsQuery.data || []).map((room) => {
                  const active = roomId === room.id;
                  return (
                    <Pressable
                      key={room.id}
                      onPress={() => {
                        impactLight();
                        setRoomId(room.id);
                        if (!location.trim() && room.location) {
                          setLocation(`${room.name} (${room.location})`);
                        }
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {room.name}
                        {room.capacity ? ` · ${room.capacity}` : ''}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </GroupedRow>
          ) : null}
        </GroupedSection>

        {/* 3. Visibility, Recurrence & Reminders */}
        <GroupedSection title="Visibility, Repeat & Reminders">
          <GroupedRow>
            <AppText variant="captionSemiBold">Visibility</AppText>
            <View style={styles.chipWrap}>
              {VISIBILITY_OPTIONS.map((opt) => {
                const active = visibility === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => {
                      impactLight();
                      setVisibility(opt.key);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {opt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>

          {isRecurringEditTarget ? (
            <GroupedRow>
              <AppText variant="captionSemiBold">Update Scope (Recurring Series)</AppText>
              <View style={styles.chipWrap}>
                {(
                  [
                    { key: 'this_occurrence' as const, label: 'This occurrence' },
                    { key: 'all_occurrences' as const, label: 'All occurrences' },
                  ] as const
                ).map((opt) => {
                  const active = editRecurrenceScope === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => {
                        impactLight();
                        setEditRecurrenceScope(opt.key);
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {opt.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
          ) : null}

          <GroupedRow>
            <AppText variant="captionSemiBold">Recurrence</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {RECURRENCE_OPTIONS.map((opt) => {
                  const active = recurrenceFreq === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => {
                        impactLight();
                        setRecurrenceFreq(opt.key);
                      }}
                      style={[
                        styles.smallChip,
                        {
                          backgroundColor: active ? theme.bgBrandSoft : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.brandPrimary : theme.textSecondary}>
                        {opt.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {recurrenceFreq === 'WEEKLY' ? (
                <View style={styles.chipWrap}>
                  {RRULE_WEEKDAYS.map((wd) => {
                    const active = recurrenceWeekdays.includes(wd);
                    return (
                      <Pressable
                        key={wd}
                        onPress={() => {
                          impactLight();
                          setRecurrenceWeekdays((prev) =>
                            active ? prev.filter((x) => x !== wd) : [...prev, wd]
                          );
                        }}
                        style={[
                          styles.smallChip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {wd}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {recurrenceFreq !== 'none' ? (
                <View style={styles.rowTwo}>
                  <Pressable
                    onPress={() => setRecurrenceEndType('never')}
                    style={[
                      styles.smallChip,
                      {
                        backgroundColor: recurrenceEndType === 'never' ? theme.bgBrandSoft : theme.bgCanvas,
                        borderColor: recurrenceEndType === 'never' ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="micro"
                      color={recurrenceEndType === 'never' ? theme.brandPrimary : theme.textSecondary}
                    >
                      Continues
                    </AppText>
                  </Pressable>
                  <Pressable
                    onPress={() => setRecurrenceEndType('count')}
                    style={[
                      styles.smallChip,
                      {
                        backgroundColor: recurrenceEndType === 'count' ? theme.bgBrandSoft : theme.bgCanvas,
                        borderColor: recurrenceEndType === 'count' ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="micro"
                      color={recurrenceEndType === 'count' ? theme.brandPrimary : theme.textSecondary}
                    >
                      After N times
                    </AppText>
                  </Pressable>
                  {recurrenceEndType === 'count' ? (
                    <TextInput
                      value={recurrenceCount}
                      onChangeText={setRecurrenceCount}
                      keyboardType="number-pad"
                      style={[
                        styles.countInput,
                        { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                      ]}
                    />
                  ) : null}
                </View>
              ) : null}
            </GroupedRow>

          <GroupedRow>
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <AppText variant="bodySemiBold">Reminder Notification</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {(editingEvent?.reminders?.length ?? 0) > 1
                    ? `Alert attendees before start (+${(editingEvent?.reminders?.length ?? 1) - 1} more preserved)`
                    : 'Alert attendees before start'}
                </AppText>
              </View>
              <Switch
                value={reminderEnabled}
                onValueChange={(v) => {
                  impactLight();
                  setReminderEnabled(v);
                }}
                trackColor={{ false: theme.border, true: theme.brandPrimary }}
              />
            </View>

            {reminderEnabled ? (
              <View style={styles.reminderOptions}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {REMINDER_PRESETS.map((preset) => {
                    const active = reminderMinutes === preset.minutes;
                    return (
                      <Pressable
                        key={preset.minutes}
                        onPress={() => {
                          impactLight();
                          setReminderMinutes(preset.minutes);
                        }}
                        style={[
                          styles.smallChip,
                          {
                            backgroundColor: active ? theme.bgBrandSoft : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.brandPrimary : theme.textSecondary}>
                          {preset.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <View style={styles.chipWrap}>
                  {(
                    [
                      { key: 'both', label: 'Email & In-App' },
                      { key: 'in_app', label: 'In-App' },
                      { key: 'email', label: 'Email' },
                    ] as const
                  ).map((ch) => {
                    const active = reminderChannel === ch.key;
                    return (
                      <Pressable
                        key={ch.key}
                        onPress={() => {
                          impactLight();
                          setReminderChannel(ch.key);
                        }}
                        style={[
                          styles.smallChip,
                          {
                            backgroundColor: active ? theme.bgInfoSoft : theme.bgCanvas,
                            borderColor: active ? theme.accentInfo : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.accentInfo : theme.textSecondary}>
                          {ch.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </GroupedRow>
        </GroupedSection>

        {/* 4. Share / Invite Organization Members */}
        <GroupedSection
          title={`Invite & Share (${selectedShares.length} selected)`}
          footer="Invited colleagues see this event on their calendar and can RSVP."
        >
          <GroupedRow>
            <TextInput
              value={memberSearch}
              onChangeText={setMemberSearch}
              placeholder="Search employees or colleagues..."
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              returnKeyType="search"
              style={[
                styles.input,
                { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
              ]}
            />
          </GroupedRow>
          {recipientsQuery.isLoading ? (
            <GroupedRow>
              <EmployeeRowSkeleton count={3} />
            </GroupedRow>
          ) : recipientsQuery.isError ? (
            <GroupedRow>
              <ErrorState
                message="Unable to load eligible organization invitees."
                onRetry={() => void recipientsQuery.refetch()}
              />
            </GroupedRow>
          ) : (
            visibleRecipients.map((person) => {
            const share = selectedShares.find((s) => s.recipientId === person.id);
            const selected = Boolean(share);
            return (
              <GroupedRow
                key={person.id}
                onPress={() => toggleShareRecipient(person.id)}
              >
                <View style={styles.personRow}>
                  <View
                    style={[
                      styles.checkBadge,
                      {
                        backgroundColor: selected ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: selected ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    {selected ? <AppSymbol name="checkmark" size={12} color={theme.textOnBrand} weight="bold" /> : null}
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="bodySemiBold" numberOfLines={1}>
                      {person.name}
                    </AppText>
                    <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                      {person.department ? `${person.department} · ` : ''}
                      {person.email || ''}
                    </AppText>
                  </View>
                  {selected && share ? (
                    <Pressable
                      onPress={() => toggleSharePermission(person.id)}
                      style={[
                        styles.permBadge,
                        { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo },
                      ]}
                    >
                      <AppText variant="micro" color={theme.accentInfo}>
                        {share.permission === 'edit' ? 'Can Edit' : 'View Only'}
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              </GroupedRow>
            );
          })
          )}
          {hasMoreRecipients ? (
            <GroupedRow onPress={() => setRecipientLimit((prev) => prev + 25)}>
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                Show more organization members...
              </AppText>
            </GroupedRow>
          ) : null}
        </GroupedSection>

        {/* 5. Agenda / Notes */}
        <GroupedSection title="Agenda & Notes">
          <GroupedRow>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              autoCapitalize="sentences"
              placeholder="Optional meeting agenda, talking points, or event notes..."
              placeholderTextColor={theme.textMuted}
              style={[
                styles.textArea,
                { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
              ]}
            />
          </GroupedRow>
        </GroupedSection>

        {errorMsg ? (
          <View style={[styles.alertBox, { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger }]}>
            <AppSymbol name="exclamationmark.triangle" size={16} color={theme.danger} />
            <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex}>
              {errorMsg}
            </AppText>
          </View>
        ) : null}

        {conflicts && conflicts.length > 0 ? (
          <View style={[styles.conflictBox, { backgroundColor: theme.bgWarningSoft, borderColor: theme.warning }]}>
            <AppText variant="bodySemiBold" color={theme.warning}>
              Conflicting Schedule Detected
            </AppText>
            {conflicts.map((c, idx) => (
              <AppText key={idx} variant="caption" color={theme.textPrimary}>
                • {c.title || 'Existing booking'}
                {c.reason ? ` (${c.reason})` : ''}
              </AppText>
            ))}
            {canOverrideConflicts ? (
              <AppButton
                label="Schedule Anyway"
                variant="outline"
                loading={saveMutation.isPending}
                onPress={handleForceSubmit}
              />
            ) : null}
          </View>
        ) : null}

        <AppButton
          label={
            saveMutation.isPending
              ? 'Saving...'
              : isEditMode
                ? 'Save Event Changes'
                : 'Save Event'
          }
          variant="primary"
          loading={saveMutation.isPending}
          onPress={handleSubmit}
        />
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 44 },
  rowTwo: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  countInput: {
    width: 64,
    height: 36,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    fontSize: 13,
    textAlign: 'center',
  },
  textArea: {
    minHeight: 84,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  chipRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  smallChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  reminderOptions: { gap: 10, paddingTop: 4 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkBadge: {
    width: 22,
    height: 22,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  conflictBox: {
    padding: 14,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
});
