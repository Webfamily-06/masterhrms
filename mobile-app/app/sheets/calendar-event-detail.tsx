import React, { useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { useSheetStore } from '@/store/sheet-store';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/services/api';
import {
  type CalendarEventRecord,
  type CalendarRecurrenceScope,
  hrmsApi,
} from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { openSafeUrl } from '@/utils/external-links';
import {
  buildEventIcsContent,
  buildGoogleCalendarUrl,
  cleanCalendarText,
  formatDateLongInTimeZone,
  formatEventTimeRange,
  formatReminderDeliveryDisplay,
  formatReminderLabel,
  getCategoryMeta,
  getSelectedCalendarEventCache,
  isCalendarExplicitDenyError,
  isCompositeReadOnlyEvent,
  resolveEffectiveTimeZone,
  setSelectedCalendarEventCache,
} from '@/utils/calendar';
import { getMeetingLinkProviderLabel } from '@/utils/calendar-wave6-helpers';
import { downloadAuthenticatedFile, downloadTextFile } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type DeleteScope = 'this_occurrence' | 'this_and_following' | 'entire_series';

export default function CalendarEventDetailSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ eventId?: string }>();
  const eventId = typeof params.eventId === 'string' ? params.eventId.trim() : '';

  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);

  const cachedEvent = useMemo(() => {
    const c = getSelectedCalendarEventCache();
    return c && c.id === eventId ? c : null;
  }, [eventId]);

  const isCompositeCached = isCompositeReadOnlyEvent(cachedEvent);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareSearch, setShareSearch] = useState('');
  const [sharePerm, setSharePerm] = useState<'view' | 'edit'>('view');

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelScope, setCancelScope] = useState<CalendarRecurrenceScope>('this_occurrence');
  const [cancelReason, setCancelReason] = useState('');
  const [cancelNote, setCancelNote] = useState('');

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteScope, setDeleteScope] = useState<DeleteScope>('this_occurrence');

  const [exportingIcs, setExportingIcs] = useState(false);
  const [deletedLocally, setDeletedLocally] = useState(false);

  const detailQuery = useQuery<CalendarEventRecord>({
    queryKey: ['calendar-event-detail', eventId],
    queryFn: () => hrmsApi.getCalendarEvent(String(eventId)),
    enabled: Boolean(eventId) && !isCompositeCached && !deletedLocally,
    staleTime: 25_000,
    retry: 1,
  });

  const event = isCompositeCached
    ? cachedEvent
    : detailQuery.data || cachedEvent;

  const isComposite = isCompositeReadOnlyEvent(event);
  const effectiveTz = resolveEffectiveTimeZone(event?.timezone, tenant?.timezone);

  const isOwner = Boolean(
    event &&
      (event.userPermission === 'owner' || (user?.id && event.userId === user.id))
  );
  const canEdit = Boolean(
    event && !isComposite && (isOwner || event.userPermission === 'edit')
  );
  const isRecurring = Boolean(
    event && (event.isRecurringInstance || event.recurringSeriesId || event.recurrenceRule)
  );
  const isCancelled = event?.status === 'cancelled';

  const auditQuery = useQuery({
    queryKey: ['calendar-event-audit-logs', eventId],
    queryFn: async () => {
      try {
        return await hrmsApi.getCalendarAuditLogs(eventId);
      } catch {
        return [];
      }
    },
    enabled: Boolean(eventId) && Boolean(event) && !isComposite && isOwner && !deletedLocally,
    staleTime: 60_000,
    retry: false,
  });

  const recipientsQuery = useQuery({
    queryKey: ['calendar-recipients', shareSearch],
    queryFn: () => hrmsApi.getCalendarEligibleRecipients(shareSearch),
    enabled: shareModalOpen,
    staleTime: 60_000,
  });

  const invalidateCalendarQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-event-detail', eventId] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-event-audit-logs', eventId] }),
    ]);
  };

  const rsvpMutation = useMutation({
    mutationFn: (rsvpStatus: 'pending' | 'accepted' | 'declined' | 'tentative') =>
      hrmsApi.rsvpCalendarEvent(eventId, rsvpStatus),
    onSuccess: async () => {
      await notifySuccess();
      await invalidateCalendarQueries();
    },
    onError: async (err) => {
      await notifyError();
      showFloatingNotice({
        title: 'RSVP Failed',
        message: err instanceof Error ? err.message : 'Unable to update RSVP.',
        tone: 'danger',
      });
    },
  });

  const shareMutation = useMutation({
    mutationFn: (recipientId: string) =>
      hrmsApi.shareCalendarEvent(eventId, recipientId, sharePerm),
    onSuccess: async () => {
      await notifySuccess();
      setShareModalOpen(false);
      await invalidateCalendarQueries();
    },
    onError: async (err) => {
      await notifyError();
      showFloatingNotice({
        title: 'Share Failed',
        message: err instanceof Error ? err.message : 'Could not share event.',
        tone: 'danger',
      });
    },
  });

  const revokeShareMutation = useMutation({
    mutationFn: (recipientId: string) => hrmsApi.revokeCalendarEventShare(eventId, recipientId),
    onSuccess: async () => {
      await notifySuccess();
      await invalidateCalendarQueries();
    },
    onError: async (err) => {
      await notifyError();
      showFloatingNotice({
        title: 'Revoke Failed',
        message: err instanceof Error ? err.message : 'Could not remove attendee.',
        tone: 'danger',
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (recurrenceScope?: CalendarRecurrenceScope) =>
      hrmsApi.cancelCalendarEvent(eventId, {
        ...(isRecurring
          ? {
              recurrenceScope:
                recurrenceScope === 'all_occurrences'
                  ? 'all_occurrences'
                  : recurrenceScope || 'this_occurrence',
              occurrenceDate: event?.originalStartTime || event?.startDate,
            }
          : {}),
        reason: cancelReason.trim() || undefined,
        note: cancelNote.trim() || undefined,
      }),
    onSuccess: async () => {
      await notifySuccess();
      setCancelModalOpen(false);
      await invalidateCalendarQueries();
    },
    onError: async (err) => {
      await notifyError();
      showFloatingNotice({
        title: 'Cancel Failed',
        message: err instanceof Error ? err.message : 'Could not cancel event.',
        tone: 'danger',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (scope?: DeleteScope) =>
      hrmsApi.deleteCalendarEvent(
        eventId,
        isRecurring ? scope || 'this_occurrence' : undefined,
        isRecurring ? event?.originalStartTime || event?.startDate : undefined
      ),
    onSuccess: async () => {
      setDeletedLocally(true);
      await notifySuccess();
      setDeleteModalOpen(false);
      setSelectedCalendarEventCache(null);
      queryClient.removeQueries({ queryKey: ['calendar-event-detail', eventId] });
      queryClient.removeQueries({ queryKey: ['calendar-event-audit-logs', eventId] });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-meetings-list'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-my-meetings'] }),
      ]);
      router.back();
    },
    onError: async (err) => {
      await notifyError();
      showFloatingNotice({
        title: 'Delete Failed',
        message: err instanceof Error ? err.message : 'Could not delete event.',
        tone: 'danger',
      });
    },
  });

  const handleExportIcs = async () => {
    if (!event || exportingIcs) return;
    setExportingIcs(true);
    try {
      const safeName = cleanCalendarText(event.title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40) || 'event';
      const res = isComposite
        ? await downloadTextFile(buildEventIcsContent(event), `${safeName}.ics`, {
            mimeType: 'text/calendar',
            uti: 'com.apple.ical.ics',
          })
        : await downloadAuthenticatedFile(
            `/api/calendar/events/${encodeURIComponent(event.id)}/export/ics`,
            `${safeName}.ics`,
            { mimeType: 'text/calendar', uti: 'com.apple.ical.ics' }
          );
      if (!res.ok) {
        showFloatingNotice({
          title: 'ICS Export Failed',
          message: res.error || 'Unable to export .ics file.',
          tone: 'danger',
        });
      }
    } finally {
      setExportingIcs(false);
    }
  };

  if (!event && detailQuery.isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.bgCanvas, padding: 16 }]}>
        <Stack.Screen options={{ title: 'Event Details' }} />
        <LoadingState message="Loading event details..." />
      </View>
    );
  }

  if (!event) {
    const err = detailQuery.error;
    const isDeny = isCalendarExplicitDenyError(err) || (err instanceof ApiError && err.status === 403);
    const isNotFound = err instanceof ApiError && err.status === 404;

    return (
      <View style={[styles.container, { backgroundColor: theme.bgCanvas, padding: 16 }]}>
        <Stack.Screen options={{ title: 'Event Details' }} />
        <AppCard padding={20} style={{ alignItems: 'center', gap: 10 }}>
          <View style={[styles.statusHeroCircle, { backgroundColor: theme.bgDangerSoft }]}>
            <AppSymbol
              name={isDeny ? 'shield.alert' : 'exclamationmark.triangle'}
              size={28}
              color={theme.danger}
              filled
            />
          </View>
          <AppText variant="cardTitle" style={{ textAlign: 'center' }}>
            {isDeny
              ? 'Access Denied'
              : isNotFound
                ? 'Event Not Found'
                : 'Unable to Load Event'}
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={{ textAlign: 'center' }}>
            {isDeny
              ? 'You do not have permission to view this private or restricted event.'
              : isNotFound
                ? 'This event may have been deleted or removed from your workspace.'
                : err instanceof Error
                  ? err.message
                  : 'Network or server error while loading event details.'}
          </AppText>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <AppButton label="Close" variant="outline" onPress={() => router.back()} />
            {!isDeny && !isNotFound ? (
              <AppButton label="Retry" variant="primary" onPress={() => void detailQuery.refetch()} />
            ) : null}
          </View>
        </AppCard>
      </View>
    );
  }

  const catMeta = getCategoryMeta(event.category, theme, event.sourceDomain);
  const shares = Array.isArray(event.shares) ? event.shares : [];
  const reminders = Array.isArray(event.reminders) ? event.reminders : [];

  return (
    <View style={[styles.container, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Event Details',
        }}
      />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'close',
            icon: 'xmark',
            accessibilityLabel: 'Close Details',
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
              title: 'Edit',
              accessibilityLabel: 'Edit Calendar Event',
              onPress: () => {
                setSelectedCalendarEventCache(event);
                router.push({
                  pathname: '/sheets/calendar-event-form',
                  params: { mode: 'edit', eventId: event.id },
                });
              },
            },
          ]}
        />
      ) : null}

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isFetching}
            onRefresh={() => {
              if (!isComposite) void detailQuery.refetch();
            }}
          />
        }
      >
        {detailQuery.isError && !isComposite ? (
          <ErrorState
            message={
              detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Refresh failed — showing cached event snapshot.'
            }
            onRetry={() => void detailQuery.refetch()}
          />
        ) : null}

        <AppCard padding={16} style={styles.heroCard}>
          <View style={styles.badgeRow}>
            <View style={[styles.badge, { backgroundColor: catMeta.bgSoft }]}>
              <AppText variant="micro" color={catMeta.color}>
                {catMeta.label}
              </AppText>
            </View>
            {isRecurring ? (
              <View style={[styles.badge, { backgroundColor: theme.bgBrandSoft }]}>
                <AppSymbol name="arrow.triangle.2.circlepath" size={12} color={theme.brandPrimary} />
                <AppText variant="micro" color={theme.brandPrimary}>
                  Recurring
                </AppText>
              </View>
            ) : null}
            {isCancelled ? (
              <View style={[styles.badge, { backgroundColor: theme.bgDangerSoft }]}>
                <AppText variant="micro" color={theme.danger}>
                  Cancelled
                </AppText>
              </View>
            ) : null}
            {event.visibility ? (
              <View style={[styles.badge, { backgroundColor: theme.bgSurfaceAlt }]}>
                <AppText variant="micro" color={theme.textSecondary}>
                  {String(event.visibility).toUpperCase()}
                </AppText>
              </View>
            ) : null}
          </View>

          <AppText
            variant="h1"
            style={[
              styles.heroTitle,
              isCancelled ? { textDecorationLine: 'line-through', opacity: 0.7 } : null,
            ]}
          >
            {cleanCalendarText(event.title)}
          </AppText>

          <View style={styles.metaLine}>
            <AppSymbol name="clock" size={16} color={theme.brandPrimary} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodySemiBold">
                {formatDateLongInTimeZone(event.startDate, effectiveTz)}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {formatEventTimeRange(event, effectiveTz)} · {effectiveTz}
              </AppText>
            </View>
          </View>

          {event.organizerName || event.organizerEmail ? (
            <View style={styles.metaLine}>
              <AppSymbol name="person" size={16} color={theme.textMuted} />
              <AppText variant="body" color={theme.textSecondary}>
                Organizer: {event.organizerName || event.organizerEmail}
              </AppText>
            </View>
          ) : null}

          {event.room?.name || event.location ? (
            <View style={styles.metaLine}>
              <AppSymbol name="mappin.and.ellipse" size={16} color={theme.textMuted} />
              <AppText variant="body" color={theme.textSecondary}>
                {[event.room?.name, event.room?.location || event.location].filter(Boolean).join(' · ')}
              </AppText>
            </View>
          ) : null}

          {event.meetingLink ? (
            <View style={[styles.videoBanner, { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo, minHeight: 56 }]}>
              <AppSymbol name="video.fill" size={18} color={theme.accentInfo} />
              <View style={{ flex: 1 }}>
                <AppText variant="captionSemiBold" color={theme.accentInfo}>
                  {getMeetingLinkProviderLabel(event.meetingLink)}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                  {event.meetingLink}
                </AppText>
              </View>
              <AppButton
                label="Join"
                variant="info"
                onPress={() => void openSafeUrl(event.meetingLink || '')}
              />
            </View>
          ) : (
            <View style={styles.metaLine}>
              <AppSymbol name="video.slash" size={16} color={theme.textMuted} />
              <AppText variant="caption" color={theme.textMuted}>
                No conferencing URL attached
              </AppText>
            </View>
          )}

          {event.description ? (
            <AppText variant="body" color={theme.textSecondary} style={{ marginTop: 8 }}>
              {event.description}
            </AppText>
          ) : null}
        </AppCard>

        {isComposite ? (
          <AppCard padding={12} style={{ backgroundColor: theme.bgInfoSoft }}>
            <AppText variant="caption" color={theme.textPrimary}>
              Synced from {event.sourceDomain?.toUpperCase()} module. Manage edits from the source module.
            </AppText>
          </AppCard>
        ) : null}

        {/* RSVP Controls for Invited Attendees */}
        {!isComposite && !isOwner && !isCancelled ? (
          <GroupedSection title="Your Response (RSVP)">
            <View style={styles.rsvpRow}>
              {(['accepted', 'tentative', 'declined'] as const).map((statusOption) => {
                const active = event.userRsvp === statusOption;
                const label =
                  statusOption === 'accepted'
                    ? 'Accept'
                    : statusOption === 'tentative'
                      ? 'Maybe'
                      : 'Decline';
                return (
                  <Pressable
                    key={statusOption}
                    disabled={rsvpMutation.isPending}
                    onPress={() => {
                      void impactLight();
                      rsvpMutation.mutate(statusOption);
                    }}
                    style={[
                      styles.rsvpBtn,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.textOnBrand : theme.textPrimary}
                    >
                      {label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedSection>
        ) : null}

        {/* Reminders & Truthful Channel Delivery Statuses */}
        <GroupedSection title={`Reminders (${reminders.length})`} disableViewToggle>
          {reminders.length === 0 ? (
            <GroupedRow title="No reminders scheduled for this event" />
          ) : (
            reminders.map((rem, idx) => {
              const delivery = formatReminderDeliveryDisplay(rem);
              const toneColor =
                delivery.overallTone === 'success'
                  ? theme.success
                  : delivery.overallTone === 'warning'
                    ? theme.warning
                    : delivery.overallTone === 'error'
                      ? theme.danger
                      : theme.textMuted;
              return (
                <GroupedRow
                  key={rem.id || `rem-view-${idx}`}
                  title={formatReminderLabel(rem, effectiveTz)}
                  subtitle={
                    [
                      `Channel: ${rem.channel === 'in_app' ? 'In-App' : rem.channel === 'email' ? 'Email' : 'Email & In-App'}`,
                      rem.lastError ? `Error: ${rem.lastError}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  }
                  trailing={
                    <View style={[styles.statusBadge, { borderColor: toneColor }]}>
                      <AppText variant="micro" color={toneColor}>
                        {delivery.overallLabel}
                      </AppText>
                    </View>
                  }
                />
              );
            })
          )}
        </GroupedSection>

        {/* Attendees & Inline Share / Revoke */}
        <GroupedSection
          title={`Attendees & Shares (${shares.length})`}
          disableViewToggle
          footer={isOwner ? 'Recipients see updates according to View/Edit permission.' : undefined}
        >
          {shares.length === 0 ? (
            <GroupedRow title="Private / organizer only" />
          ) : (
            shares.map((s) => (
              <GroupedRow
                key={s.recipientId}
                title={s.recipientName || s.recipientEmail || s.recipientId}
                subtitle={`${s.permission === 'edit' ? 'Can Edit' : 'View Only'} · RSVP: ${s.rsvpStatus || 'pending'}`}
                trailing={
                  isOwner && !isComposite ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Revoke access for ${s.recipientName || s.recipientEmail || 'member'}`}
                      disabled={revokeShareMutation.isPending}
                      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                      onPress={() => {
                        useSheetStore.getState().setConfirmAction({
                          title: 'Revoke Access',
                          message: `Remove ${s.recipientName || s.recipientEmail || 'member'} from this event?`,
                          confirmLabel: 'Revoke',
                          cancelLabel: 'Keep',
                          tone: 'danger',
                          icon: 'trash',
                          onConfirm: async () => {
                            await revokeShareMutation.mutateAsync(s.recipientId);
                            router.back();
                          },
                        });
                        router.push('/sheets/confirm-action' as never);
                      }}
                    >
                      <AppSymbol name="trash" size={16} color={theme.danger} />
                    </Pressable>
                  ) : null
                }
              />
            ))
          )}

          {isOwner && !isComposite && !isCancelled ? (
            <View style={{ padding: 12 }}>
              <AppButton
                label="Share With Member"
                variant="soft"
                icon={<AppSymbol name="person.badge.plus" size={16} color={theme.brandPrimary} />}
                onPress={() => setShareModalOpen(true)}
              />
            </View>
          ) : null}
        </GroupedSection>

        {/* Export & Native Calendar Actions */}
        <GroupedSection title="Export & External Links" disableViewToggle>
          <GroupedRow
            title={exportingIcs ? 'Exporting ICS...' : 'Download / Share .ICS File'}
            onPress={() => {
              void handleExportIcs();
            }}
            trailing={<AppSymbol name="square.and.arrow.up" size={18} color={theme.brandPrimary} />}
          />
          <GroupedRow
            title="Add to Google Calendar"
            onPress={() => void openSafeUrl(buildGoogleCalendarUrl(event))}
            trailing={<AppSymbol name="arrow.up.right" size={16} color={theme.textMuted} />}
          />
        </GroupedSection>

        {/* Owner / Authorized Lifecycle Actions */}
        {canEdit && !isComposite ? (
          <View style={styles.actionsCol}>
            {!isCancelled ? (
              <AppButton
                label="Cancel Event"
                variant="outline"
                onPress={() => setCancelModalOpen(true)}
              />
            ) : null}
            <AppButton
              label="Delete Event"
              variant="danger"
              onPress={() => setDeleteModalOpen(true)}
            />
          </View>
        ) : null}

        {/* Audit History for Owners */}
        {(auditQuery.data || []).length > 0 ? (
          <GroupedSection title="Audit Trail" disableViewToggle>
            {(auditQuery.data || []).slice(0, 5).map((log, i) => (
              <GroupedRow
                key={String(log.id || i)}
                title={String(log.action || 'UPDATED')}
                subtitle={
                  log.createdAt
                    ? formatDateLongInTimeZone(String(log.createdAt), effectiveTz)
                    : undefined
                }
              />
            ))}
          </GroupedSection>
        ) : null}
      </ScrollView>

      {/* Inline Share Member Modal */}
      <Modal
        visible={shareModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setShareModalOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}
          onPress={() => setShareModalOpen(false)}
        >
          <Pressable
            style={[styles.modalSheet, { backgroundColor: theme.bgSurface }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHeader}>
              <AppText variant="cardTitle">Share Calendar Event</AppText>
              <Pressable onPress={() => setShareModalOpen(false)} hitSlop={8}>
                <AppSymbol name="xmark.circle.fill" size={22} color={theme.textMuted} />
              </Pressable>
            </View>

            <View style={styles.permToggleRow}>
              {(['view', 'edit'] as const).map((p) => {
                const active = sharePerm === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => setSharePerm(p)}
                    style={[
                      styles.permPill,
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
                      {p === 'edit' ? 'Grant Edit Access' : 'Grant View Only'}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={shareSearch}
              onChangeText={setShareSearch}
              placeholder="Search teammate by name or email..."
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { color: theme.textPrimary, backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
              ]}
            />

            <ScrollView style={{ maxHeight: 320, marginTop: 10 }}>
              {(recipientsQuery.data || [])
                .filter((r) => !shares.some((s) => s.recipientId === r.id))
                .map((r) => (
                  <Pressable
                    key={r.id}
                    disabled={shareMutation.isPending}
                    onPress={() => shareMutation.mutate(r.id)}
                    style={[styles.shareCandidateRow, { borderBottomColor: theme.borderSubtle }]}
                  >
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodySemiBold">{r.name}</AppText>
                      <AppText variant="caption" color={theme.textMuted}>
                        {[r.email, r.department].filter(Boolean).join(' · ')}
                      </AppText>
                    </View>
                    <AppSymbol name="plus.circle" size={20} color={theme.brandPrimary} />
                  </Pressable>
                ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Cancel Scope & Reason Modal */}
      <Modal
        visible={cancelModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCancelModalOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}
          onPress={() => setCancelModalOpen(false)}
        >
          <Pressable
            style={[styles.modalSheet, { backgroundColor: theme.bgSurface }]}
            onPress={(e) => e.stopPropagation()}
          >
            <AppText variant="cardTitle" style={{ marginBottom: 10 }}>
              Cancel Event
            </AppText>

            {isRecurring ? (
              <View style={styles.scopeList}>
                {(['this_occurrence', 'all_occurrences'] as const).map((sc) => {
                  const active = cancelScope === sc;
                  return (
                    <Pressable
                      key={sc}
                      onPress={() => setCancelScope(sc)}
                      style={[
                        styles.scopeOption,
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
                        {sc === 'all_occurrences' ? 'Entire Series (All Occurrences)' : 'Only This Occurrence'}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <TextInput
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="Optional reason (e.g., Rescheduled)"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { color: theme.textPrimary, backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border, marginTop: 8 },
              ]}
            />
            <TextInput
              value={cancelNote}
              onChangeText={setCancelNote}
              placeholder="Optional note to attendees"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { color: theme.textPrimary, backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border, marginTop: 8 },
              ]}
            />

            <View style={styles.modalBtnRow}>
              <AppButton
                label="Keep Event"
                variant="outline"
                onPress={() => setCancelModalOpen(false)}
                style={{ flex: 1 }}
              />
              <AppButton
                label="Confirm Cancel"
                variant="danger"
                loading={cancelMutation.isPending}
                onPress={() => cancelMutation.mutate(isRecurring ? cancelScope : undefined)}
                style={{ flex: 1 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delete 3-Scope Modal */}
      <Modal
        visible={deleteModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDeleteModalOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}
          onPress={() => setDeleteModalOpen(false)}
        >
          <Pressable
            style={[styles.modalSheet, { backgroundColor: theme.bgSurface }]}
            onPress={(e) => e.stopPropagation()}
          >
            <AppText variant="cardTitle" style={{ marginBottom: 8 }}>
              Delete Event
            </AppText>
            <AppText variant="body" color={theme.textSecondary} style={{ marginBottom: 12 }}>
              This permanently removes the event from your workspace calendar.
            </AppText>

            {isRecurring ? (
              <View style={styles.scopeList}>
                {(
                  [
                    { key: 'this_occurrence', label: 'Only this occurrence' },
                    { key: 'this_and_following', label: 'This and following occurrences' },
                    { key: 'entire_series', label: 'Entire recurring series' },
                  ] as const
                ).map((item) => {
                  const active = deleteScope === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => setDeleteScope(item.key)}
                      style={[
                        styles.scopeOption,
                        {
                          backgroundColor: active ? theme.bgDangerSoft : theme.bgSurfaceAlt,
                          borderColor: active ? theme.danger : theme.borderSubtle,
                        },
                      ]}
                    >
                      <AppText
                        variant="captionSemiBold"
                        color={active ? theme.danger : theme.textPrimary}
                      >
                        {item.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.modalBtnRow}>
              <AppButton
                label="Keep"
                variant="outline"
                onPress={() => setDeleteModalOpen(false)}
                style={{ flex: 1 }}
              />
              <AppButton
                label="Delete Permanently"
                variant="danger"
                loading={deleteMutation.isPending}
                onPress={() => deleteMutation.mutate(isRecurring ? deleteScope : undefined)}
                style={{ flex: 1 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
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
  statusHeroCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    gap: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  heroTitle: {
    marginTop: 2,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  videoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  rsvpRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
  },
  rsvpBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  actionsCol: {
    gap: 10,
    marginTop: 6,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: 16,
    paddingBottom: 28,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  permToggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  permPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  shareCandidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scopeList: {
    gap: 8,
  },
  scopeOption: {
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
});
