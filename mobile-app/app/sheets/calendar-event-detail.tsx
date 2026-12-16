import React, { useMemo, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { EmptyState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import {
  buildGoogleCalendarUrl,
  cleanCalendarText,
  formatEventTimeRange,
  formatShortDate,
  getCategoryMeta,
  getSelectedCalendarEventCache,
  resolveEffectiveTimeZone,
  setSelectedCalendarEventCache,
} from '@/utils/calendar';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

const RSVP_OPTIONS = [
  { key: 'accepted' as const, label: 'Accept', icon: 'checkmark.circle' as const },
  { key: 'tentative' as const, label: 'Maybe', icon: 'clock' as const },
  { key: 'declined' as const, label: 'Decline', icon: 'xmark.circle' as const },
];

export default function CalendarEventDetailSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const tenantTimeZone = useAppStore((s) => s.tenant.timezone);
  const hrAccess = useMemo(() => isHrUser(user), [user]);
  const { eventId } = useLocalSearchParams<{ eventId?: string }>();

  const [cachedEvent, setCachedEvent] = useState(() => {
    const cached = getSelectedCalendarEventCache();
    return cached && (!eventId || cached.id === eventId) ? cached : null;
  });
  const isCachedComposite = Boolean(
    cachedEvent?.sourceDomain && cachedEvent.sourceDomain !== 'calendar'
  );
  const detailQuery = useQuery({
    queryKey: ['calendar-event-detail', eventId],
    enabled: Boolean(eventId) && (!cachedEvent || !isCachedComposite),
    queryFn: () => hrmsApi.getCalendarEvent(String(eventId)),
  });
  const event = useMemo(
    () => (detailQuery.data ? { ...cachedEvent, ...detailQuery.data } : cachedEvent),
    [cachedEvent, detailQuery.data]
  );
  const setEvent = setCachedEvent;

  const [confirmAction, setConfirmAction] = useState<'cancel' | 'delete' | null>(null);
  const [recurrenceScope, setRecurrenceScope] = useState<'this_occurrence' | 'all_occurrences'>('this_occurrence');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const isNativeCalendarEvent = !event?.sourceDomain || event.sourceDomain === 'calendar';
  const isRecurringEvent = Boolean(
    event?.isRecurringInstance || event?.recurringSeriesId || event?.recurrenceRule
  );
  const isOwner = Boolean(
    event && (event.userPermission === 'owner' || (user?.id && event.userId === user.id))
  );
  const canEdit = useMemo(() => {
    if (!event || !isNativeCalendarEvent) return false;
    if (hrAccess) return true;
    if (event.userPermission === 'owner' || event.userPermission === 'edit') return true;
    return Boolean(user?.id && event.userId === user.id);
  }, [event, isNativeCalendarEvent, hrAccess, user?.id]);

  const canDeleteOrCancel = useMemo(() => {
    if (!event || !isNativeCalendarEvent) return false;
    if (hrAccess) return true;
    if (event.userPermission === 'owner') return true;
    return Boolean(user?.id && event.userId === user.id);
  }, [event, isNativeCalendarEvent, hrAccess, user?.id]);

  const invalidateCalendar = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
    ]);
  };

  const rsvpMutation = useMutation({
    mutationFn: (rsvpStatus: 'accepted' | 'tentative' | 'declined') =>
      hrmsApi.rsvpCalendarEvent(String(event?.id || ''), rsvpStatus),
    onSuccess: async (_res, rsvpStatus) => {
      notifySuccess();
      setErrorMsg(null);
      setStatusFeedback(`RSVP updated to ${rsvpStatus}.`);
      setEvent((prev) => {
        if (!prev) return prev;
        const next = { ...prev, userRsvp: rsvpStatus };
        setSelectedCalendarEventCache(next);
        return next;
      });
      await invalidateCalendar();
    },
    onError: (err) => {
      notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update RSVP.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      hrmsApi.cancelCalendarEvent(
        String(event?.id || ''),
        isRecurringEvent ? recurrenceScope : undefined
      ),
    onSuccess: async () => {
      notifySuccess();
      setConfirmAction(null);
      setStatusFeedback('Event cancelled.');
      setEvent((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
      await Promise.all([
        invalidateCalendar(),
        queryClient.invalidateQueries({ queryKey: ['calendar-event-detail', eventId] }),
      ]);
    },
    onError: (err) => {
      notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel event.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      hrmsApi.deleteCalendarEvent(
        String(event?.id || ''),
        isRecurringEvent
          ? recurrenceScope === 'all_occurrences'
            ? 'entire_series'
            : 'this_occurrence'
          : undefined,
        event?.originalStartTime || event?.startDate
      ),
    onSuccess: async () => {
      notifySuccess();
      setSelectedCalendarEventCache(null);
      await invalidateCalendar();
      router.back();
    },
    onError: (err) => {
      notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete event.');
    },
  });

  if (!event) {
    return (
      <View
        style={[
          styles.root,
          Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
        ]}
      >
        <Stack.Screen options={{ title: 'Event Details' }} />
        <EmptyState
          illustration="appointments"
          title={detailQuery.isLoading ? 'Loading Event...' : 'Event Not Found'}
          message={
            detailQuery.isLoading
              ? 'Fetching calendar event details...'
              : 'Return to the calendar to pick an event or schedule a new meeting.'
          }
          actionLabel="Close"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const meta = getCategoryMeta(event.category, theme, event.sourceDomain);
  const isCancelled = event.status === 'cancelled';

  const handleOpenEdit = () => {
    setSelectedCalendarEventCache(event);
    router.replace({
      pathname: '/sheets/calendar-event-form',
      params: { mode: 'edit', eventId: event.id },
    });
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: meta.label }} />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'close',
            icon: 'xmark',
            accessibilityLabel: 'Close',
            onPress: () => router.back(),
          },
        ]}
      />
      {canEdit ? (
        <HeaderToolbar
          placement="right"
          items={[
            {
              key: 'edit',
              icon: 'pencil',
              accessibilityLabel: 'Edit Event',
              onPress: handleOpenEdit,
            },
          ]}
        />
      ) : null}

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {/* Header Summary */}
        <View
          style={[
            styles.heroCard,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          <View style={styles.badgeRow}>
            <View style={[styles.catBadge, { backgroundColor: meta.bgSoft }]}>
              <AppSymbol name={meta.icon} size={13} color={meta.color} filled />
              <AppText variant="micro" color={meta.color}>
                {event.category || meta.label}
              </AppText>
            </View>
            {event.status ? (
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: isCancelled
                      ? theme.bgDangerSoft
                      : event.status === 'tentative'
                        ? theme.bgWarningSoft
                        : theme.bgSuccessSoft,
                  },
                ]}
              >
                <AppText
                  variant="micro"
                  color={
                    isCancelled
                      ? theme.danger
                      : event.status === 'tentative'
                        ? theme.warning
                        : theme.success
                  }
                >
                  {event.status.toUpperCase()}
                </AppText>
              </View>
            ) : null}
          </View>

          <AppText
            variant="title"
            style={isCancelled ? styles.cancelledTitle : undefined}
          >
            {cleanCalendarText(event.title)}
          </AppText>

          <View style={styles.metaLine}>
            <AppSymbol name="calendar" size={15} color={theme.textSecondary} />
            <AppText variant="body" color={theme.textSecondary}>
              {formatShortDate(event.startDate)}
            </AppText>
          </View>
          <View style={styles.metaLine}>
            <AppSymbol name="clock" size={15} color={theme.textSecondary} />
            <AppText variant="body" color={theme.textSecondary}>
              {formatEventTimeRange(event)} · {resolveEffectiveTimeZone(event.timezone, tenantTimeZone)}
            </AppText>
          </View>
        </View>

        {/* Venue, Meeting Link & Details */}
        <GroupedSection title="Schedule Information">
          {event.location ? (
            <GroupedRow>
              <View style={styles.infoRow}>
                <AppSymbol name="mappin.and.ellipse" size={16} color={theme.brandPrimary} />
                <View style={styles.flex}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    Location
                  </AppText>
                  <AppText variant="bodySemiBold">{event.location}</AppText>
                </View>
              </View>
            </GroupedRow>
          ) : null}

          {event.room?.name ? (
            <GroupedRow>
              <View style={styles.infoRow}>
                <AppSymbol name="building" size={16} color={theme.accentInfo} />
                <View style={styles.flex}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    Booked Meeting Room
                  </AppText>
                  <AppText variant="bodySemiBold">
                    {event.room.name}
                    {event.room.location ? ` · ${event.room.location}` : ''}
                  </AppText>
                </View>
              </View>
            </GroupedRow>
          ) : null}

          {event.meetingLink ? (
            <GroupedRow
              onPress={() => {
                impactLight();
                const url = /^https?:\/\//i.test(event.meetingLink || '')
                  ? String(event.meetingLink)
                  : `https://${event.meetingLink}`;
                void Linking.openURL(url).catch(() => {});
              }}
              trailing={<AppSymbol name="chevron.right" size={14} color={theme.textMuted} />}
            >
              <View style={styles.infoRow}>
                <AppSymbol name="video" size={16} color={theme.accentInfo} filled />
                <View style={styles.flex}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    Video Meeting Link
                  </AppText>
                  <AppText variant="bodySemiBold" color={theme.accentInfo} numberOfLines={1}>
                    {event.meetingLink}
                  </AppText>
                </View>
              </View>
            </GroupedRow>
          ) : null}

          <GroupedRow>
            <View style={styles.infoRow}>
              <AppSymbol name="person.2" size={16} color={theme.textSecondary} />
              <View style={styles.flex}>
                <AppText variant="micro" color={theme.textSecondary}>
                  Visibility & Source
                </AppText>
                <AppText variant="bodySemiBold">
                  {event.visibility
                    ? `${event.visibility.charAt(0).toUpperCase()}${event.visibility.slice(1)}`
                    : 'Workspace'}
                  {event.sourceDomain && event.sourceDomain !== 'calendar'
                    ? ` · Synced from ${event.sourceDomain}`
                    : ' · Calendar Event'}
                </AppText>
              </View>
            </View>
          </GroupedRow>

          {event.recurrenceRule ? (
            <GroupedRow>
              <View style={styles.infoRow}>
                <AppSymbol name="arrow.triangle.2.circlepath" size={16} color={theme.accentViolet} />
                <View style={styles.flex}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    Recurrence
                  </AppText>
                  <AppText variant="bodySemiBold">{event.recurrenceRule}</AppText>
                </View>
              </View>
            </GroupedRow>
          ) : null}

          {event.shares && event.shares.length > 0 ? (
            <GroupedRow>
              <View style={styles.infoRow}>
                <AppSymbol name="person.2" size={16} color={theme.brandPrimary} />
                <View style={styles.flex}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    Invited Attendees ({event.shares.length})
                  </AppText>
                  {event.shares.map((s, idx) => (
                    <AppText key={s.id || s.recipientId || idx} variant="caption">
                      {s.recipientName || s.recipientEmail || s.recipientId}
                      {s.rsvpStatus ? ` · ${s.rsvpStatus}` : ''}
                    </AppText>
                  ))}
                </View>
              </View>
            </GroupedRow>
          ) : null}

          {event.description ? (
            <GroupedRow>
              <AppText variant="micro" color={theme.textSecondary}>
                Notes & Agenda
              </AppText>
              <AppText variant="body">{event.description}</AppText>
            </GroupedRow>
          ) : null}
        </GroupedSection>

        {/* RSVP for Invited Attendees (Organizers are auto-confirmed) */}
        {isNativeCalendarEvent && !isCancelled && !isOwner ? (
          <GroupedSection title="Your Response (RSVP)">
            <GroupedRow>
              <View style={styles.rsvpRow}>
                {RSVP_OPTIONS.map((opt) => {
                  const active = event.userRsvp === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      disabled={rsvpMutation.isPending}
                      onPress={() => {
                        impactLight();
                        rsvpMutation.mutate(opt.key);
                      }}
                      style={[
                        styles.rsvpBtn,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppSymbol
                        name={opt.icon}
                        size={15}
                        color={active ? theme.textOnBrand : theme.textSecondary}
                        filled={active}
                      />
                      <AppText
                        variant="captionSemiBold"
                        color={active ? theme.textOnBrand : theme.textPrimary}
                      >
                        {opt.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
          </GroupedSection>
        ) : null}

        {statusFeedback ? (
          <View style={[styles.feedbackBox, { backgroundColor: theme.bgSuccessSoft, borderColor: theme.success }]}>
            <AppSymbol name="checkmark.circle" size={16} color={theme.success} filled />
            <AppText variant="captionSemiBold" color={theme.success} style={styles.flex}>
              {statusFeedback}
            </AppText>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={[styles.feedbackBox, { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger }]}>
            <AppSymbol name="exclamationmark.triangle" size={16} color={theme.danger} />
            <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex}>
              {errorMsg}
            </AppText>
          </View>
        ) : null}

        {/* Save to Device / Google Calendar (Android & iOS) */}
        {!isCancelled ? (
          <View style={styles.actionStack}>
            <AppButton
              label="Add to Google Calendar"
              variant="outline"
              onPress={async () => {
                impactLight();
                try {
                  await Linking.openURL(buildGoogleCalendarUrl(event));
                } catch {
                  notifyError();
                  setErrorMsg('Unable to open Google Calendar.');
                }
              }}
            />
          </View>
        ) : null}

        {/* Owner / HR Actions */}
        {canEdit || canDeleteOrCancel ? (
          <View style={styles.actionStack}>
            {isRecurringEvent ? (
              <View style={styles.confirmRow}>
                {(
                  [
                    { key: 'this_occurrence' as const, label: 'This occurrence' },
                    { key: 'all_occurrences' as const, label: 'All occurrences' },
                  ] as const
                ).map((opt) => {
                  const active = recurrenceScope === opt.key;
                  return (
                    <AppButton
                      key={opt.key}
                      label={opt.label}
                      variant={active ? 'primary' : 'outline'}
                      onPress={() => setRecurrenceScope(opt.key)}
                      style={styles.flex}
                    />
                  );
                })}
              </View>
            ) : null}

            {canEdit ? (
              <AppButton label="Edit Event" variant="primary" onPress={handleOpenEdit} />
            ) : null}

            {canDeleteOrCancel && !isCancelled ? (
              confirmAction === 'cancel' ? (
                <View style={styles.confirmRow}>
                  <AppButton
                    label="Keep Event"
                    variant="outline"
                    onPress={() => setConfirmAction(null)}
                    style={styles.flex}
                  />
                  <AppButton
                    label={cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancel'}
                    variant="danger"
                    loading={cancelMutation.isPending}
                    onPress={() => cancelMutation.mutate()}
                    style={styles.flex}
                  />
                </View>
              ) : (
                <AppButton
                  label="Cancel Event"
                  variant="outline"
                  onPress={() => {
                    impactLight();
                    setConfirmAction('cancel');
                  }}
                />
              )
            ) : null}

            {canDeleteOrCancel ? (
              confirmAction === 'delete' ? (
                <View style={styles.confirmRow}>
                  <AppButton
                    label="Keep"
                    variant="outline"
                    onPress={() => setConfirmAction(null)}
                    style={styles.flex}
                  />
                  <AppButton
                    label={deleteMutation.isPending ? 'Deleting...' : 'Confirm Delete'}
                    variant="danger"
                    loading={deleteMutation.isPending}
                    onPress={() => deleteMutation.mutate()}
                    style={styles.flex}
                  />
                </View>
              ) : (
                <AppButton
                  label="Delete Permanently"
                  variant="danger"
                  onPress={() => {
                    impactLight();
                    setConfirmAction('delete');
                  }}
                />
              )
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  heroCard: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 10,
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  catBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  cancelledTitle: {
    textDecorationLine: 'line-through',
    opacity: 0.7,
  },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rsvpRow: { flexDirection: 'row', gap: 8 },
  rsvpBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionStack: { gap: 10 },
  confirmRow: { flexDirection: 'row', gap: 10 },
});
