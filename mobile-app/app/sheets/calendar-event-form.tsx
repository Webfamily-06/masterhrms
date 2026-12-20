import React, { useMemo, useState } from 'react';
import {
  Alert,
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
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField, TimePickerField } from '@/components/ui/picker-fields';
import { EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { CalendarTimeZoneModal } from '@/components/calendar/calendar-filter-sheet';
import { CalendarReminderEditor } from '@/components/calendar/calendar-reminder-editor';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/services/api';
import {
  type CalendarEventRecord,
  type CalendarRecurrencePreviewOccurrence,
  type CalendarRecurrenceScope,
  type CalendarReminderPayload,
  type CalendarShareItem,
  type ConferencingProviderSummary,
  type CreateCalendarEventPayload,
  hrmsApi,
  type UpdateCalendarEventPayload,
} from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import {
  buildRRuleString,
  type CalendarEventFieldErrors,
  canOverrideSchedulingConflicts,
  type ConflictSummary,
  formatDateLongInTimeZone,
  formatTimeInTimeZone,
  getDateKeyInTimeZone,
  getSelectedCalendarEventCache,
  getTimeHmInTimeZone,
  isCalendarExplicitDenyError,
  isValidIanaTimeZone,
  normalizeCalendarConflicts,
  normalizeCategoryBucket,
  parseRRuleDetails,
  resolveEffectiveTimeZone,
  toDateKey,
  validateCalendarEventDraft,
  zonedWallClockToUtcIso,
} from '@/utils/calendar';
import { getConferencingReadinessDisplay } from '@/utils/calendar-wave6-helpers';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

interface CalendarFormDraftState {
  title: string;
  description: string;
  category: string;
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  visibility: 'private' | 'team' | 'organization';
  timezone: string;
  location: string;
  roomId: string;
  meetingLink: string;
  recurrenceFreq: 'none' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  recurrenceInterval: number;
  recurrenceEndType: 'never' | 'until' | 'count';
  recurrenceUntil: string;
  recurrenceCount: number;
  recurrenceWeekdays: string[];
  shares: CalendarShareItem[];
  reminders: CalendarReminderPayload[];
}

const WEEKDAY_CODES: { code: string; label: string }[] = [
  { code: 'SU', label: 'Su' },
  { code: 'MO', label: 'Mo' },
  { code: 'TU', label: 'Tu' },
  { code: 'WE', label: 'We' },
  { code: 'TH', label: 'Th' },
  { code: 'FR', label: 'Fr' },
  { code: 'SA', label: 'Sa' },
];

const RECURRENCE_FREQS: { value: CalendarFormDraftState['recurrenceFreq']; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'YEARLY', label: 'Yearly' },
];

const RECURRENCE_SCOPES: { value: CalendarRecurrenceScope; label: string; hint: string }[] = [
  { value: 'this_occurrence', label: 'This occurrence', hint: 'Only this scheduled instance' },
  { value: 'this_and_following', label: 'This & following', hint: 'Splits series from this date forward' },
  { value: 'entire_series', label: 'Entire series', hint: 'Applies across all occurrences' },
];

function buildDraftFromParamsOrEvent(
  eventRecord: CalendarEventRecord | null,
  tenantTz: string | null | undefined,
  defaultDate?: string,
  defaultStartTime?: string,
  defaultEndTime?: string
): CalendarFormDraftState {
  const defaultTz = resolveEffectiveTimeZone(eventRecord?.timezone, tenantTz);
  if (eventRecord) {
    const startKey = getDateKeyInTimeZone(eventRecord.startDate, defaultTz, eventRecord.allDay);
    const endKey = eventRecord.endDate
      ? getDateKeyInTimeZone(eventRecord.endDate, defaultTz, eventRecord.allDay)
      : startKey;
    const parsedRec = parseRRuleDetails(eventRecord.recurrenceRule);
    const vis =
      eventRecord.visibility === 'private' || eventRecord.visibility === 'organization'
        ? eventRecord.visibility
        : 'team';
    return {
      title: eventRecord.title || '',
      description: eventRecord.description || '',
      category: eventRecord.category || 'Meetings',
      date: startKey,
      endDate: endKey >= startKey ? endKey : startKey,
      startTime: eventRecord.allDay ? '09:00' : getTimeHmInTimeZone(eventRecord.startDate, defaultTz),
      endTime: eventRecord.allDay
        ? '17:00'
        : eventRecord.endDate
          ? getTimeHmInTimeZone(eventRecord.endDate, defaultTz)
          : '11:00',
      allDay: Boolean(eventRecord.allDay),
      visibility: vis,
      timezone: defaultTz,
      location: eventRecord.location || '',
      roomId: eventRecord.roomId || '',
      meetingLink: eventRecord.meetingLink || '',
      recurrenceFreq: parsedRec.recurrenceFreq,
      recurrenceInterval: parsedRec.recurrenceInterval,
      recurrenceEndType: parsedRec.recurrenceEndType,
      recurrenceUntil: parsedRec.recurrenceUntil,
      recurrenceCount: parsedRec.recurrenceCount,
      recurrenceWeekdays: parsedRec.recurrenceWeekdays,
      shares: Array.isArray(eventRecord.shares) ? eventRecord.shares : [],
      reminders:
        Array.isArray(eventRecord.reminders) && eventRecord.reminders.length > 0
          ? eventRecord.reminders
          : [],
    };
  }

  const today = toDateKey(new Date());
  const chosenDate = defaultDate && /^\d{4}-\d{2}-\d{2}$/.test(defaultDate) ? defaultDate : today;
  const startKey = chosenDate < today ? today : chosenDate;
  return {
    title: '',
    description: '',
    category: 'Meetings',
    date: startKey,
    endDate: startKey,
    startTime: defaultStartTime && /^\d{2}:\d{2}$/.test(defaultStartTime) ? defaultStartTime : '10:00',
    endTime: defaultEndTime && /^\d{2}:\d{2}$/.test(defaultEndTime) ? defaultEndTime : '11:00',
    allDay: false,
    visibility: 'team',
    timezone: resolveEffectiveTimeZone(null, tenantTz),
    location: '',
    roomId: '',
    meetingLink: '',
    recurrenceFreq: 'none',
    recurrenceInterval: 1,
    recurrenceEndType: 'never',
    recurrenceUntil: '',
    recurrenceCount: 10,
    recurrenceWeekdays: [],
    shares: [],
    reminders: [
      {
        id: `rem-init-${Date.now()}`,
        minutesBefore: 15,
        channel: 'both',
        customScheduledAt: null,
        customLabel: null,
      },
    ],
  };
}

function CalendarEventFormBody({
  isEditMode,
  eventId,
  editingEvent,
  initialDraft,
}: {
  isEditMode: boolean;
  eventId: string;
  editingEvent: CalendarEventRecord | null;
  initialDraft: CalendarFormDraftState;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);

  const [draft, setDraft] = useState<CalendarFormDraftState>(() => initialDraft);
  const [recurrenceScope, setRecurrenceScope] = useState<CalendarRecurrenceScope>('this_occurrence');
  const [fieldErrors, setFieldErrors] = useState<CalendarEventFieldErrors>({});
  const [formBannerError, setFormBannerError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<ConflictSummary[]>([]);
  const [proactiveCleanMsg, setProactiveCleanMsg] = useState<string | null>(null);
  const [checkingConflicts, setCheckingConflicts] = useState(false);

  const [tzModalOpen, setTzModalOpen] = useState(false);
  const [tzEdited, setTzEdited] = useState(false);
  const [recipientQuery, setRecipientQuery] = useState('');

  const effectiveTimeZone =
    !isEditMode && !tzEdited && tenant?.timezone && isValidIanaTimeZone(tenant.timezone)
      ? tenant.timezone
      : draft.timezone;
  const [recipientLimit, setRecipientLimit] = useState(25);

  const [previewOccurrences, setPreviewOccurrences] = useState<CalendarRecurrencePreviewOccurrence[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [selectedProviderId, setSelectedProviderId] = useState('zoom');
  const [provisioningVideo, setProvisioningVideo] = useState(false);
  const [videoNotice, setVideoNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const isRecurringTarget = Boolean(
    isEditMode &&
      (editingEvent?.isRecurringInstance ||
        editingEvent?.recurringSeriesId ||
        editingEvent?.recurrenceRule)
  );

  // Authoritative override check: only roles/permissions authorized on backend
  const canOverrideConflicts = useMemo(() => canOverrideSchedulingConflicts(user), [user]);

  const categoriesQuery = useQuery({
    queryKey: ['calendar-categories'],
    queryFn: () => hrmsApi.getCalendarCategories(),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const roomsQuery = useQuery({
    queryKey: ['calendar-rooms'],
    queryFn: () => hrmsApi.getCalendarRooms(),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const recipientsQuery = useQuery({
    queryKey: ['calendar-recipients', recipientQuery],
    queryFn: () => hrmsApi.getCalendarEligibleRecipients(recipientQuery),
    staleTime: 60_000,
    retry: 1,
  });

  const providersQuery = useQuery<ConferencingProviderSummary[]>({
    queryKey: ['calendar-conferencing-providers'],
    queryFn: async () => {
      try {
        const list = await hrmsApi.getConferencingProviders();
        return list.length > 0
          ? list
          : [
              {
                id: 'zoom',
                name: 'Zoom Meetings',
                configured: false,
                enabled: false,
                oauthConnected: false,
                isSimulated: false,
                readiness: 'unconfigured',
              },
            ];
      } catch {
        return [
          {
            id: 'zoom',
            name: 'Zoom Meetings',
            configured: false,
            enabled: false,
            oauthConnected: false,
            isSimulated: false,
            readiness: 'unconfigured',
          },
        ];
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const selectedProvider = useMemo(() => {
    const list = providersQuery.data || [];
    return list.find((p) => p.id === selectedProviderId) || list[0] || null;
  }, [providersQuery.data, selectedProviderId]);

  const effectiveSelectedProviderId = selectedProvider?.id || selectedProviderId;

  const selectedProviderReadiness = useMemo(
    () => (selectedProvider ? getConferencingReadinessDisplay(selectedProvider) : null),
    [selectedProvider]
  );

  const categoryOptions = useMemo(() => {
    const names = new Set<string>(['Meetings', 'Training', 'Holidays', 'Leave', 'Birthdays', 'General']);
    for (const c of categoriesQuery.data || []) {
      if (c?.name) names.add(normalizeCategoryBucket(c.name));
    }
    if (draft.category) names.add(normalizeCategoryBucket(draft.category));
    return Array.from(names);
  }, [categoriesQuery.data, draft.category]);

  const displayedRecipients = useMemo(
    () => (recipientsQuery.data || []).slice(0, recipientLimit),
    [recipientsQuery.data, recipientLimit]
  );

  const toggleShareRecipient = (
    recipientId: string,
    recipientName?: string,
    recipientEmail?: string,
    recipientAvatarUrl?: string
  ) => {
    void impactLight();
    setDraft((prev) => {
      const exists = prev.shares.some((s) => s.recipientId === recipientId);
      if (exists) {
        return {
          ...prev,
          shares: prev.shares.filter((s) => s.recipientId !== recipientId),
        };
      }
      return {
        ...prev,
        shares: [
          ...prev.shares,
          {
            recipientId,
            recipientName: recipientName || recipientEmail || 'Teammate',
            recipientEmail: recipientEmail || null,
            recipientAvatarUrl: recipientAvatarUrl || null,
            permission: 'view',
          },
        ],
      };
    });
  };

  const toggleSharePermission = (recipientId: string) => {
    void impactLight();
    setDraft((prev) => ({
      ...prev,
      shares: prev.shares.map((s) =>
        s.recipientId === recipientId
          ? { ...s, permission: s.permission === 'edit' ? 'view' : 'edit' }
          : s
      ),
    }));
  };

  const buildPayloadTimestamps = () => {
    const effectiveEndDate = draft.endDate || draft.date;
    if (draft.allDay) {
      return {
        startDate: `${draft.date}T00:00:00.000Z`,
        endDate: `${effectiveEndDate}T23:59:59.000Z`,
      };
    }
    return {
      startDate: zonedWallClockToUtcIso(draft.date, draft.startTime || '10:00', effectiveTimeZone),
      endDate: zonedWallClockToUtcIso(effectiveEndDate, draft.endTime || '11:00', effectiveTimeZone),
    };
  };

  const handleCheckConflicts = async () => {
    setFormBannerError(null);
    setConflicts([]);
    setProactiveCleanMsg(null);
    setCheckingConflicts(true);
    try {
      const { startDate, endDate } = buildPayloadTimestamps();
      const data = await hrmsApi.checkCalendarConflicts({
        startDate,
        endDate,
        attendeeIds: draft.shares.map((s) => s.recipientId),
        roomId: draft.roomId || undefined,
        excludeEventId: isEditMode ? eventId : undefined,
      });
      const parsed = normalizeCalendarConflicts({ conflicts: data });
      if (parsed.length > 0 && (data.hasConflict || data.hasConflicts)) {
        setConflicts(parsed);
      } else {
        setProactiveCleanMsg('No attendee or room scheduling conflicts detected.');
      }
    } catch (err) {
      setFormBannerError(err instanceof Error ? err.message : 'Unable to check availability.');
    } finally {
      setCheckingConflicts(false);
    }
  };

  const handlePreviewRecurrence = async () => {
    const rrule = buildRRuleString(
      draft.recurrenceFreq,
      draft.recurrenceEndType,
      draft.recurrenceUntil,
      draft.recurrenceCount,
      draft.recurrenceWeekdays,
      draft.recurrenceInterval
    );
    if (!rrule) return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const startIso = zonedWallClockToUtcIso(
        draft.date,
        draft.allDay ? '00:00' : draft.startTime || '10:00',
        effectiveTimeZone
      );
      const list = await hrmsApi.previewCalendarRecurrence({
        startDate: startIso,
        recurrenceRule: rrule,
        recurrenceEndType: draft.recurrenceEndType,
        recurrenceCount: draft.recurrenceEndType === 'count' ? draft.recurrenceCount : undefined,
        recurrenceUntil: draft.recurrenceEndType === 'until' ? draft.recurrenceUntil : undefined,
        maxOccurrences: 6,
        timezone: effectiveTimeZone,
      });
      setPreviewOccurrences(list);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Failed to preview recurrence.');
      setPreviewOccurrences([]);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleProvisionVideo = async () => {
    if (!draft.title.trim()) {
      Alert.alert('Title Required', 'Enter an event title before generating a video link.');
      return;
    }
    setProvisioningVideo(true);
    setVideoNotice(null);
    try {
      const { startDate, endDate } = buildPayloadTimestamps();
      const sMs = new Date(startDate).getTime();
      const eMs = new Date(endDate).getTime();
      const durationMinutes = Math.max(
        15,
        Math.min(1440, Math.round(((Number.isNaN(eMs) ? sMs + 3600_000 : eMs) - sMs) / 60_000) || 60)
      );
      const result = await hrmsApi.provisionConferencingRoom({
        providerId: effectiveSelectedProviderId,
        title: draft.title.trim(),
        startIso: startDate,
        durationMinutes,
      });
      if (result.joinUrl && !result.isSimulated) {
        setDraft((prev) => ({ ...prev, meetingLink: result.joinUrl || '' }));
        setVideoNotice({
          tone: 'info',
          text: `Live ${result.providerName || selectedProvider?.name || effectiveSelectedProviderId} room link attached.`,
        });
      } else {
        setVideoNotice({
          tone: 'error',
          text: 'Provider Not Configured — server did not return a live meeting URL.',
        });
      }
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      const code = String(apiErr?.code || '').toUpperCase();
      setVideoNotice({
        tone: 'error',
        text:
          code === 'ADDON_NOT_ENTITLED'
            ? 'Add-on Required: Activate this conferencing add-on in Web Add-on Marketplace.'
            : code === 'PROVIDER_TOKEN_EXPIRED' || code === 'NEEDS_RECONNECT'
              ? 'Reconnect Required: Provider OAuth token expired. Reconnect in Web Settings.'
              : code === 'PROVIDER_NOT_CONNECTED' || code === 'ACCOUNT_NOT_CONNECTED'
                ? 'Provider Not Configured: Connect your provider OAuth account in Web Settings.'
                : code === 'PROVIDER_NOT_CONFIGURED'
                  ? 'Provider Not Configured: Live credentials or OAuth are not set up for this workspace.'
                  : err instanceof Error
                    ? err.message
                    : 'Unable to provision conferencing room.',
      });
    } finally {
      setProvisioningVideo(false);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async (ignoreConflicts: boolean) => {
      const { startDate, endDate } = buildPayloadTimestamps();
      const rrule = buildRRuleString(
        draft.recurrenceFreq,
        draft.recurrenceEndType,
        draft.recurrenceUntil,
        draft.recurrenceCount,
        draft.recurrenceWeekdays,
        draft.recurrenceInterval
      );

      const payload: CreateCalendarEventPayload = {
        title: draft.title.trim(),
        startDate,
        endDate,
        allDay: draft.allDay,
        category: draft.category,
        visibility: draft.visibility,
        timezone: resolveEffectiveTimeZone(effectiveTimeZone, tenant?.timezone),
        description: draft.description.trim() || undefined,
        location: draft.location.trim() || undefined,
        roomId: draft.roomId || undefined,
        meetingLink: draft.meetingLink.trim() || undefined,
        recurrenceRule: rrule,
        recurrenceEndType: rrule ? draft.recurrenceEndType : undefined,
        recurrenceUntil: rrule && draft.recurrenceEndType === 'until' ? draft.recurrenceUntil : undefined,
        recurrenceCount: rrule && draft.recurrenceEndType === 'count' ? draft.recurrenceCount : undefined,
        sharedWith:
          draft.shares.length > 0
            ? draft.shares.map((s) => ({ recipientId: s.recipientId, permission: s.permission }))
            : undefined,
        reminders: draft.reminders.map((r) => ({
          ...(r.id && !r.id.startsWith('rem-') ? { id: r.id } : {}),
          minutesBefore: r.minutesBefore,
          channel: r.channel || 'both',
          customScheduledAt: r.customScheduledAt ?? null,
          ...(r.customLabel ? { customLabel: r.customLabel } : {}),
        })),
        ignoreConflicts,
      };

      if (isEditMode) {
        const updatePayload: UpdateCalendarEventPayload = {
          ...payload,
          ...(isRecurringTarget
            ? {
                recurrenceScope,
                occurrenceDate: editingEvent?.originalStartTime || editingEvent?.startDate,
              }
            : {}),
        };
        return hrmsApi.updateCalendarEvent(eventId, updatePayload);
      }
      return hrmsApi.createCalendarEvent(payload);
    },
    onSuccess: async () => {
      await notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar-event-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-meetings-list'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-my-meetings'] }),
      ]);
      router.back();
    },
    onError: async (err) => {
      await notifyError();
      if (err instanceof ApiError && err.status === 409) {
        setConflicts(normalizeCalendarConflicts(err.data));
        return;
      }
      setFormBannerError(
        err instanceof Error ? err.message : 'Unable to save calendar event.'
      );
    },
  });

  const handleSubmit = (ignoreConflicts = false) => {
    setFormBannerError(null);
    setConflicts([]);
    const errors = validateCalendarEventDraft({
      title: draft.title,
      date: draft.date,
      endDate: draft.endDate,
      startTime: draft.startTime,
      endTime: draft.endTime,
      allDay: draft.allDay,
      timezone: effectiveTimeZone,
      minDateYmd: isEditMode ? undefined : toDateKey(new Date()),
      recurrenceFreq: draft.recurrenceFreq,
      recurrenceEndType: draft.recurrenceEndType,
      recurrenceUntil: draft.recurrenceUntil,
      recurrenceCount: draft.recurrenceCount,
      reminders: draft.reminders,
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstErr = Object.values(errors).find(Boolean);
      if (firstErr) setFormBannerError(firstErr);
      return;
    }
    saveMutation.mutate(ignoreConflicts);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: isEditMode ? 'Edit Event' : 'New Event',
        }}
      />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'close',
            icon: 'xmark',
            accessibilityLabel: 'Cancel',
            onPress: () => router.back(),
          },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'save',
            title: saveMutation.isPending ? 'Saving...' : 'Save',
            variant: 'done',
            disabled: saveMutation.isPending,
            accessibilityLabel: 'Save Calendar Event',
            onPress: () => handleSubmit(false),
          },
        ]}
      />

      <KeyboardAwareScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {formBannerError ? (
          <View
            style={[
              styles.alertCard,
              { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
            ]}
          >
            <AppSymbol name="exclamationmark.triangle" size={18} color={theme.danger} />
            <AppText variant="body" color={theme.danger} style={{ flex: 1 }}>
              {formBannerError}
            </AppText>
          </View>
        ) : null}

        {conflicts.length > 0 ? (
          <View
            style={[
              styles.alertCardCol,
              { backgroundColor: theme.bgWarningSoft, borderColor: theme.warning },
            ]}
          >
            <View style={styles.alertHeadRow}>
              <AppSymbol name="exclamationmark.triangle" size={18} color={theme.warning} />
              <AppText variant="cardTitle" color={theme.textPrimary}>
                Scheduling Conflict Detected
              </AppText>
            </View>
            {conflicts.map((c, idx) => (
              <AppText key={`cf-${idx}`} variant="caption" color={theme.textSecondary}>
                • {c.title}
                {c.reason ? ` (${c.reason})` : ''}
              </AppText>
            ))}
            {canOverrideConflicts ? (
              <AppButton
                label="Schedule Anyway (Override)"
                variant="danger"
                loading={saveMutation.isPending}
                onPress={() => handleSubmit(true)}
                style={{ marginTop: 6 }}
              />
            ) : (
              <AppText variant="caption" color={theme.textMuted}>
                Choose a free slot or remove conflicting resources before saving.
              </AppText>
            )}
          </View>
        ) : null}

        {proactiveCleanMsg ? (
          <View
            style={[
              styles.alertCard,
              { backgroundColor: theme.bgSuccessSoft, borderColor: theme.success },
            ]}
          >
            <AppSymbol name="checkmark.circle.fill" size={18} color={theme.success} />
            <AppText variant="captionSemiBold" color={theme.success} style={{ flex: 1 }}>
              {proactiveCleanMsg}
            </AppText>
          </View>
        ) : null}

        <AppCard padding={14} style={styles.formSectionCard}>
          <AppText variant="cardTitle">Event Basics</AppText>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>Title *</AppText>
            <TextInput
              value={draft.title}
              onChangeText={(txt) => {
                setDraft((p) => ({ ...p, title: txt }));
                if (fieldErrors.title) setFieldErrors((fe) => ({ ...fe, title: undefined }));
              }}
              placeholder="e.g., Weekly Product Sync"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  color: theme.textPrimary,
                  backgroundColor: theme.bgSurfaceAlt,
                  borderColor: fieldErrors.title ? theme.danger : theme.border,
                },
              ]}
            />
            {fieldErrors.title ? (
              <AppText variant="caption" color={theme.danger}>
                {fieldErrors.title}
              </AppText>
            ) : null}
          </View>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>Description</AppText>
            <TextInput
              value={draft.description}
              onChangeText={(txt) => setDraft((p) => ({ ...p, description: txt }))}
              placeholder="Agenda, objectives, or dial-in notes..."
              placeholderTextColor={theme.textMuted}
              multiline
              numberOfLines={3}
              style={[
                styles.input,
                styles.textarea,
                {
                  color: theme.textPrimary,
                  backgroundColor: theme.bgSurfaceAlt,
                  borderColor: theme.border,
                },
              ]}
            />
          </View>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>Category</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {categoryOptions.map((cat) => {
                const active = draft.category.toLowerCase() === cat.toLowerCase();
                return (
                  <Pressable
                    key={cat}
                    onPress={() => {
                      void impactLight();
                      setDraft((p) => ({ ...p, category: cat }));
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textSecondary}
                    >
                      {cat}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>Visibility</AppText>
            <View style={styles.segmentRow}>
              {(['team', 'private', 'organization'] as const).map((vis) => {
                const active = draft.visibility === vis;
                return (
                  <Pressable
                    key={vis}
                    onPress={() => {
                      void impactLight();
                      setDraft((p) => ({ ...p, visibility: vis }));
                    }}
                    style={[
                      styles.segmentPill,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.textOnBrand : theme.textSecondary}
                    >
                      {vis.charAt(0).toUpperCase() + vis.slice(1)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </AppCard>

        <AppCard padding={14} style={styles.formSectionCard}>
          <AppText variant="cardTitle">Schedule, Multi-Day & Timezone</AppText>

          <View style={styles.inlineSwitchRow}>
            <AppText variant="bodySemiBold">All-Day Event</AppText>
            <Switch
              value={draft.allDay}
              onValueChange={(v) => setDraft((p) => ({ ...p, allDay: v }))}
              trackColor={{ true: theme.brandPrimary, false: theme.border }}
            />
          </View>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>Date Span</AppText>
            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <DatePickerField
                  label="Start Date"
                  value={draft.date}
                  minDate={isEditMode ? undefined : toDateKey(new Date())}
                  onChange={(nextStart) => {
                    setDraft((p) => ({
                      ...p,
                      date: nextStart,
                      endDate: p.endDate < nextStart ? nextStart : p.endDate,
                    }));
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <DatePickerField
                  label="End Date"
                  value={draft.endDate}
                  minDate={draft.date}
                  onChange={(nextEnd) => setDraft((p) => ({ ...p, endDate: nextEnd }))}
                />
              </View>
            </View>
            {fieldErrors.date || fieldErrors.endDate ? (
              <AppText variant="caption" color={theme.danger}>
                {fieldErrors.date || fieldErrors.endDate}
              </AppText>
            ) : null}
          </View>

          {!draft.allDay ? (
            <View style={styles.fieldBlock}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Times (Overnight Supported)
              </AppText>
              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <TimePickerField
                    label="Start Time"
                    value={draft.startTime}
                    onChange={(v) => setDraft((p) => ({ ...p, startTime: v }))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <TimePickerField
                    label="End Time"
                    value={draft.endTime}
                    onChange={(v) => setDraft((p) => ({ ...p, endTime: v }))}
                  />
                </View>
              </View>
              {fieldErrors.time ? (
                <AppText variant="caption" color={theme.danger}>
                  {fieldErrors.time}
                </AppText>
              ) : null}
            </View>
          ) : null}

          <Pressable
            onPress={() => setTzModalOpen(true)}
            style={[
              styles.inlineSwitchRow,
              {
                paddingVertical: 10,
                paddingHorizontal: 12,
                borderRadius: Radius.md,
                backgroundColor: theme.bgSurfaceAlt,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <AppText variant="bodySemiBold">Organization Timezone</AppText>
            <View style={styles.tzRight}>
              <AppText variant="captionSemiBold" color={theme.brandPrimary} numberOfLines={1}>
                {effectiveTimeZone}
              </AppText>
              <AppSymbol name="chevron.right" size={14} color={theme.textMuted} />
            </View>
          </Pressable>
          {fieldErrors.timezone ? (
            <AppText variant="caption" color={theme.danger}>
              {fieldErrors.timezone}
            </AppText>
          ) : null}
        </AppCard>

        <AppCard padding={14} style={styles.formSectionCard}>
          <AppText variant="cardTitle">Location, Room & Video Conferencing</AppText>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>Physical Location</AppText>
            <TextInput
              value={draft.location}
              onChangeText={(txt) => setDraft((p) => ({ ...p, location: txt }))}
              placeholder="e.g., Floor 4 HQ, Conf Bridge, etc."
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { color: theme.textPrimary, backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
              ]}
            />
          </View>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>Meeting Room</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <Pressable
                onPress={() => setDraft((p) => ({ ...p, roomId: '' }))}
                style={[
                  styles.chip,
                  {
                    backgroundColor: !draft.roomId ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                    borderColor: !draft.roomId ? theme.brandPrimary : theme.borderSubtle,
                  },
                ]}
              >
                <AppText
                  variant="captionSemiBold"
                  color={!draft.roomId ? theme.brandPrimary : theme.textSecondary}
                >
                  No Room
                </AppText>
              </Pressable>
              {(roomsQuery.data || []).map((room) => {
                const active = draft.roomId === room.id;
                return (
                  <Pressable
                    key={room.id}
                    onPress={() => setDraft((p) => ({ ...p, roomId: room.id }))}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textSecondary}
                    >
                      {room.name}
                      {room.capacity ? ` (${room.capacity})` : ''}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>Video Conferencing</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {(providersQuery.data || []).map((prov: ConferencingProviderSummary) => {
                const active = effectiveSelectedProviderId === prov.id;
                const display = getConferencingReadinessDisplay(prov);
                return (
                  <Pressable
                    key={prov.id}
                    onPress={() => {
                      setSelectedProviderId(prov.id);
                      setVideoNotice(null);
                    }}
                    style={[
                      styles.chip,
                      {
                        minHeight: 44,
                        justifyContent: 'center',
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textSecondary}
                    >
                      {prov.name}
                      {display.chipSuffix}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>

            {selectedProviderReadiness && !selectedProviderReadiness.isLive ? (
              <AppText
                variant="caption"
                color={
                  selectedProviderReadiness.tone === 'danger'
                    ? theme.danger
                    : selectedProviderReadiness.tone === 'warning'
                      ? theme.warning
                      : theme.textSecondary
                }
                style={{ marginTop: 4 }}
              >
                {selectedProviderReadiness.badgeLabel}: {selectedProviderReadiness.subtitle}
              </AppText>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <AppButton
                label="Provision Room Link"
                variant="soft"
                loading={provisioningVideo}
                icon={<AppSymbol name="video.fill" size={14} color={theme.brandPrimary} />}
                onPress={() => {
                  void handleProvisionVideo();
                }}
                style={{ flex: 1 }}
              />
            </View>

            {videoNotice ? (
              <AppText
                variant="caption"
                color={videoNotice.tone === 'error' ? theme.danger : theme.accentInfo}
                style={{ marginTop: 6 }}
              >
                {videoNotice.text}
              </AppText>
            ) : null}

            <TextInput
              value={draft.meetingLink}
              onChangeText={(txt) => setDraft((p) => ({ ...p, meetingLink: txt }))}
              placeholder="https://meet.jit.si/... or paste verified meeting URL"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              keyboardType="url"
              style={[
                styles.input,
                {
                  color: theme.textPrimary,
                  backgroundColor: theme.bgSurfaceAlt,
                  borderColor: theme.border,
                  marginTop: 8,
                },
              ]}
            />
          </View>
        </AppCard>

        <AppCard padding={14} style={styles.formSectionCard}>
          <AppText variant="cardTitle">Recurrence Engine</AppText>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>Repeat Frequency</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {RECURRENCE_FREQS.map((freq) => {
                const active = draft.recurrenceFreq === freq.value;
                return (
                  <Pressable
                    key={freq.value}
                    onPress={() => {
                      void impactLight();
                      setDraft((p) => ({ ...p, recurrenceFreq: freq.value }));
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textSecondary}
                    >
                      {freq.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {draft.recurrenceFreq !== 'none' ? (
            <>
              <View style={styles.inlineSwitchRow}>
                <AppText variant="bodySemiBold">Every ({draft.recurrenceInterval})</AppText>
                <View style={styles.stepperRow}>
                  <Pressable
                    onPress={() =>
                      setDraft((p) => ({
                        ...p,
                        recurrenceInterval: Math.max(1, p.recurrenceInterval - 1),
                      }))
                    }
                    style={[styles.stepperBtn, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border }]}
                  >
                    <AppText variant="cardTitle">-</AppText>
                  </Pressable>
                  <AppText variant="cardTitle" tabular style={{ minWidth: 28, textAlign: 'center' }}>
                    {draft.recurrenceInterval}
                  </AppText>
                  <Pressable
                    onPress={() =>
                      setDraft((p) => ({
                        ...p,
                        recurrenceInterval: Math.min(365, p.recurrenceInterval + 1),
                      }))
                    }
                    style={[styles.stepperBtn, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border }]}
                  >
                    <AppText variant="cardTitle">+</AppText>
                  </Pressable>
                </View>
              </View>

              {draft.recurrenceFreq === 'WEEKLY' ? (
                <View style={styles.fieldBlock}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Repeat On Days</AppText>
                  <View style={styles.chipRow}>
                    {WEEKDAY_CODES.map((wd) => {
                      const active = draft.recurrenceWeekdays.includes(wd.code);
                      return (
                        <Pressable
                          key={wd.code}
                          onPress={() => {
                            void impactLight();
                            setDraft((p) => ({
                              ...p,
                              recurrenceWeekdays: active
                                ? p.recurrenceWeekdays.filter((x) => x !== wd.code)
                                : [...p.recurrenceWeekdays, wd.code],
                            }));
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                              borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionSemiBold"
                            color={active ? theme.textOnBrand : theme.textSecondary}
                          >
                            {wd.label}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              <View style={styles.fieldBlock}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Ends</AppText>
                <View style={styles.segmentRow}>
                  {(['never', 'until', 'count'] as const).map((endT) => {
                    const active = draft.recurrenceEndType === endT;
                    return (
                      <Pressable
                        key={endT}
                        onPress={() => setDraft((p) => ({ ...p, recurrenceEndType: endT }))}
                        style={[
                          styles.segmentPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                            borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          color={active ? theme.textOnBrand : theme.textSecondary}
                        >
                          {endT === 'never' ? 'Never' : endT === 'until' ? 'On Date' : 'After Count'}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                {draft.recurrenceEndType === 'until' ? (
                  <View style={{ marginTop: 8 }}>
                    <DatePickerField
                      label="Repeat Until"
                      value={draft.recurrenceUntil || draft.date}
                      minDate={draft.date}
                      onChange={(nextUntil) => setDraft((p) => ({ ...p, recurrenceUntil: nextUntil }))}
                    />
                  </View>
                ) : null}

                {draft.recurrenceEndType === 'count' ? (
                  <TextInput
                    value={String(draft.recurrenceCount)}
                    onChangeText={(txt) => {
                      const n = Number.parseInt(txt.replace(/\D/g, ''), 10);
                      setDraft((p) => ({
                        ...p,
                        recurrenceCount: Number.isFinite(n) ? Math.min(500, n) : 1,
                      }));
                    }}
                    keyboardType="number-pad"
                    placeholder="Number of occurrences (1–500)"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.input,
                      {
                        color: theme.textPrimary,
                        backgroundColor: theme.bgSurfaceAlt,
                        borderColor: theme.border,
                        marginTop: 8,
                      },
                    ]}
                  />
                ) : null}

                {fieldErrors.recurrence ? (
                  <AppText variant="caption" color={theme.danger} style={{ marginTop: 4 }}>
                    {fieldErrors.recurrence}
                  </AppText>
                ) : null}

                <AppButton
                  label="Preview Upcoming Dates"
                  variant="soft"
                  loading={previewLoading}
                  onPress={() => {
                    void handlePreviewRecurrence();
                  }}
                  style={{ marginTop: 8 }}
                />

                {previewError ? (
                  <AppText variant="caption" color={theme.danger} style={{ marginTop: 4 }}>
                    {previewError}
                  </AppText>
                ) : null}

                {previewOccurrences.length > 0 ? (
                  <View style={[styles.previewBox, { backgroundColor: theme.bgSurfaceAlt }]}>
                    {previewOccurrences.map((occ, idx) => (
                      <AppText key={`occ-${idx}`} variant="caption" color={theme.textSecondary}>
                        {idx + 1}. {formatDateLongInTimeZone(occ.startDate, effectiveTimeZone)} ·{' '}
                        {formatTimeInTimeZone(occ.startDate, effectiveTimeZone)}
                      </AppText>
                    ))}
                  </View>
                ) : null}
              </View>
            </>
          ) : null}

          {isRecurringTarget ? (
            <View style={styles.fieldBlock}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Apply Series Changes To
              </AppText>
              <View style={styles.scopeCol}>
                {RECURRENCE_SCOPES.map((sc) => {
                  const active = recurrenceScope === sc.value;
                  return (
                    <Pressable
                      key={sc.value}
                      onPress={() => setRecurrenceScope(sc.value)}
                      style={[
                        styles.scopeCard,
                        {
                          backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                          borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                        },
                      ]}
                    >
                      <AppText
                        variant="captionSemiBold"
                        color={active ? theme.brandPrimary : theme.textPrimary}
                      >
                        {sc.label}
                      </AppText>
                      <AppText variant="micro" color={theme.textMuted}>
                        {sc.hint}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </AppCard>

        <AppCard padding={14} style={styles.formSectionCard}>
          <CalendarReminderEditor
            reminders={draft.reminders}
            eventDate={draft.date}
            eventStartTime={draft.allDay ? '09:00' : draft.startTime}
            eventTimeZone={effectiveTimeZone}
            errorText={fieldErrors.reminders}
            onChange={(nextReminders) => setDraft((p) => ({ ...p, reminders: nextReminders }))}
          />
        </AppCard>

        <AppCard padding={14} style={styles.formSectionCard}>
          <AppText variant="cardTitle">Attendees & Sharing</AppText>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>
              Search Workspace Members
            </AppText>
            <TextInput
              value={recipientQuery}
              onChangeText={(txt) => {
                setRecipientQuery(txt);
                setRecipientLimit(25);
              }}
              placeholder="Search name or email..."
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { color: theme.textPrimary, backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
              ]}
            />

            {draft.shares.length > 0 ? (
              <View style={styles.selectedSharesList}>
                {draft.shares.map((s) => (
                  <View
                    key={s.recipientId}
                    style={[
                      styles.shareRowChip,
                      { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                        {s.recipientName || s.recipientEmail || 'Workspace Member'}
                      </AppText>
                      <AppText variant="micro" color={theme.textMuted} numberOfLines={1}>
                        {s.recipientEmail || 'Workspace user'}
                      </AppText>
                    </View>
                    <Pressable
                      onPress={() => toggleSharePermission(s.recipientId)}
                      style={[styles.permTogglePill, { backgroundColor: theme.bgSurface }]}
                    >
                      <AppText variant="micro" color={theme.brandPrimary}>
                        {s.permission === 'edit' ? 'Can Edit' : 'View Only'}
                      </AppText>
                    </Pressable>
                    <Pressable onPress={() => toggleShareRecipient(s.recipientId)} hitSlop={8}>
                      <AppSymbol name="xmark.circle.fill" size={18} color={theme.danger} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            {recipientsQuery.isLoading ? (
              <EmployeeRowSkeleton />
            ) : (
              <View style={styles.recipientPickerList}>
                {displayedRecipients.map((r) => {
                  const selected = draft.shares.some((s) => s.recipientId === r.id);
                  return (
                    <Pressable
                      key={r.id}
                      onPress={() =>
                        toggleShareRecipient(r.id, r.name, r.email, r.avatarUrl)
                      }
                      style={[
                        styles.recipientRow,
                        {
                          borderBottomColor: theme.borderSubtle,
                          backgroundColor: selected ? theme.bgBrandSoft : 'transparent',
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <AppText variant="bodySemiBold">{r.name}</AppText>
                        <AppText variant="caption" color={theme.textMuted}>
                          {[r.email, r.department].filter(Boolean).join(' · ')}
                        </AppText>
                      </View>
                      <AppSymbol
                        name={selected ? 'checkmark.circle.fill' : 'plus.circle'}
                        size={20}
                        color={selected ? theme.brandPrimary : theme.textMuted}
                      />
                    </Pressable>
                  );
                })}
                {(recipientsQuery.data || []).length > displayedRecipients.length ? (
                  <AppButton
                    label="Load More Members"
                    variant="outline"
                    onPress={() => setRecipientLimit((n) => n + 25)}
                    style={{ marginTop: 8 }}
                  />
                ) : null}
              </View>
            )}
          </View>
        </AppCard>

        <View style={styles.footerActionCol}>
          <AppButton
            label={checkingConflicts ? 'Checking Availability...' : 'Check Attendee & Room Availability'}
            variant="outline"
            loading={checkingConflicts}
            icon={<AppSymbol name="calendar.badge.clock" size={16} color={theme.brandPrimary} />}
            onPress={() => {
              void handleCheckConflicts();
            }}
          />

          <AppButton
            label={
              saveMutation.isPending
                ? isEditMode
                  ? 'Updating Event...'
                  : 'Creating Event...'
                : isEditMode
                  ? 'Save Changes'
                  : 'Create Event'
            }
            variant="primary"
            loading={saveMutation.isPending}
            onPress={() => handleSubmit(false)}
          />
        </View>
      </KeyboardAwareScrollView>

      <CalendarTimeZoneModal
        visible={tzModalOpen}
        value={effectiveTimeZone}
        tenantTimeZone={tenant?.timezone}
        title="Event IANA Timezone"
        onSelect={(tz) => {
          setTzEdited(true);
          setDraft((p) => ({ ...p, timezone: tz }));
        }}
        onClose={() => setTzModalOpen(false)}
      />
    </View>
  );
}

export default function CalendarEventFormSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const tenant = useAppStore((s) => s.tenant);
  const params = useLocalSearchParams<{
    mode?: string;
    eventId?: string;
    defaultDate?: string;
    defaultStartTime?: string;
    defaultEndTime?: string;
  }>();

  const isEditMode = params.mode === 'edit' && Boolean(params.eventId);
  const eventId = typeof params.eventId === 'string' ? params.eventId : '';
  const cachedEvent = useMemo(() => {
    const cached = getSelectedCalendarEventCache();
    return cached && cached.id === eventId ? cached : null;
  }, [eventId]);

  const detailQuery = useQuery({
    queryKey: ['calendar-event-detail', eventId],
    queryFn: () => hrmsApi.getCalendarEvent(String(params.eventId)),
    enabled: isEditMode && Boolean(params.eventId),
    staleTime: 30_000,
    retry: 1,
  });

  const activeEvent = detailQuery.data || cachedEvent;
  const initialDraft = useMemo(
    () =>
      buildDraftFromParamsOrEvent(
        activeEvent,
        tenant?.timezone,
        params.defaultDate,
        params.defaultStartTime,
        params.defaultEndTime
      ),
    [
      activeEvent,
      tenant?.timezone,
      params.defaultDate,
      params.defaultStartTime,
      params.defaultEndTime,
    ]
  );

  if (isEditMode && !activeEvent && detailQuery.isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.bgCanvas, padding: 16 }]}>
        <LoadingState message="Loading event configuration..." />
      </View>
    );
  }

  if (isEditMode && !activeEvent && detailQuery.isError) {
    const deny = isCalendarExplicitDenyError(detailQuery.error);
    return (
      <View style={[styles.container, { backgroundColor: theme.bgCanvas, padding: 16 }]}>
        <ErrorState
          message={
            deny
              ? 'You do not have permission to edit this event.'
              : detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Could not load event for editing.'
          }
          onRetry={() => {
            if (deny) router.back();
            else void detailQuery.refetch();
          }}
        />
      </View>
    );
  }

  const formKey = isEditMode
    ? `edit-${eventId}-${detailQuery.data ? 'hydrated' : 'cached'}`
    : `create-${params.defaultDate || ''}-${params.defaultStartTime || ''}`;

  return (
    <CalendarEventFormBody
      key={formKey}
      isEditMode={isEditMode}
      eventId={eventId}
      editingEvent={activeEvent}
      initialDraft={initialDraft}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 48,
    gap: 14,
  },
  formSectionCard: {
    gap: 12,
  },
  fieldBlock: {
    gap: 6,
  },
  inlineSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  alertCardCol: {
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 6,
  },
  alertHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    fontSize: 16,
  },
  textarea: {
    minHeight: 82,
    textAlignVertical: 'top',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tzRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 185,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: Radius.md,
    gap: 4,
  },
  scopeCol: {
    gap: 8,
  },
  scopeCard: {
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 2,
  },
  selectedSharesList: {
    gap: 6,
    marginTop: 8,
  },
  shareRowChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  permTogglePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  recipientPickerList: {
    marginTop: 8,
    gap: 4,
  },
  recipientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
  },
  footerActionCol: {
    gap: 10,
    marginTop: 6,
  },
});
