import React, { useMemo, useRef, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { DatePickerField } from '@/components/ui/picker-fields';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { CalendarTimeZoneModal } from '@/components/calendar/calendar-filter-sheet';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/services/api';
import {
  hrmsApi,
  type PublicBookingConfirmation,
  type PublicBookingSlotItem,
} from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import {
  formatDateLongInTimeZone,
  formatTimeInTimeZone,
  getDateKeyInTimeZone,
  resolveDeviceTimeZone,
  resolveEffectiveTimeZone,
  validatePublicBookingForm,
} from '@/utils/calendar';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

async function shareIcsContent(icsText: string, fileName: string): Promise<void> {
  if (!icsText) return;
  if (Platform.OS === 'web') {
    const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }
  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) throw new Error('Device cache directory unavailable.');
  const path = `${baseDir}${fileName}`;
  await FileSystem.writeAsStringAsync(path, icsText, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(path, {
      mimeType: 'text/calendar',
      UTI: 'com.apple.ical.ics',
      dialogTitle: 'Add Booking to Calendar',
    });
  } else {
    showFloatingNotice({
      title: 'Saved Invite',
      message: `Calendar invite written to ${fileName}`,
      tone: 'success',
    });
  }
}

export default function PublicBookingScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tenantId?: string; slug?: string }>();
  const tenantId = typeof params.tenantId === 'string' ? params.tenantId.trim() : '';
  const slug = typeof params.slug === 'string' ? params.slug.trim() : '';

  const [tzOverride, setTzOverride] = useState<string | null>(null);
  const [tzModalOpen, setTzModalOpen] = useState(false);

  const initialToday = useMemo(
    () => getDateKeyInTimeZone(new Date(), resolveDeviceTimeZone(), false),
    []
  );
  const [selectedDateYmd, setSelectedDateYmd] = useState(initialToday);
  const [selectedSlot, setSelectedSlot] = useState<PublicBookingSlotItem | null>(null);

  const [inviteeName, setInviteeName] = useState('');
  const [inviteeEmail, setInviteeEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    dateYmd?: string;
    startTime?: string;
    inviteeName?: string;
    inviteeEmail?: string;
  }>({});
  const [submitBannerError, setSubmitBannerError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<PublicBookingConfirmation | null>(null);
  const [cancelledSuccess, setCancelledSuccess] = useState(false);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelTokenInput, setCancelTokenInput] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  const submitLockRef = useRef(false);

  const metaQuery = useQuery({
    queryKey: ['calendar-public-booking-meta', tenantId, slug],
    queryFn: () => hrmsApi.getPublicBookingMetadata(tenantId, slug),
    enabled: Boolean(tenantId && slug),
    staleTime: 60_000,
    retry: 1,
  });

  const displayTimeZone = useMemo(
    () => resolveEffectiveTimeZone(tzOverride, metaQuery.data?.timezone || resolveDeviceTimeZone()),
    [tzOverride, metaQuery.data?.timezone]
  );

  const slotsQuery = useQuery({
    queryKey: ['calendar-public-booking-slots', tenantId, slug, selectedDateYmd],
    queryFn: () => hrmsApi.getPublicBookingSlots(tenantId, slug, selectedDateYmd),
    enabled: Boolean(tenantId && slug && metaQuery.data?.isActive && /^\d{4}-\d{2}-\d{2}$/.test(selectedDateYmd)),
    staleTime: 20_000,
    retry: 1,
  });

  const bookMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createPublicBooking(tenantId, slug, {
        dateYmd: selectedDateYmd,
        startTime: selectedSlot?.startTime || '',
        inviteeName: inviteeName.trim(),
        inviteeEmail: inviteeEmail.trim(),
        notes: notes.trim() || undefined,
      }),
    onSuccess: async (res) => {
      submitLockRef.current = false;
      await notifySuccess();
      setConfirmation(res);
      setCancelledSuccess(false);
      setSubmitBannerError(null);
      if (res?.cancelToken) {
        setCancelTokenInput(res.cancelToken);
      }
      await slotsQuery.refetch();
    },
    onError: async (err) => {
      submitLockRef.current = false;
      await notifyError();
      const apiErr = err instanceof ApiError ? err : null;
      const code = String(apiErr?.code || '').toUpperCase();
      if (
        apiErr?.status === 409 ||
        code === 'SLOT_ALREADY_BOOKED' ||
        code === 'DUPLICATE_BOOKING' ||
        code === 'HOST_CALENDAR_CONFLICT' ||
        code === 'SLOT_IN_PAST'
      ) {
        setSelectedSlot(null);
        await slotsQuery.refetch();
        setSubmitBannerError(
          apiErr?.message || 'That slot is no longer available. Open slots have been refreshed.'
        );
        return;
      }
      if (apiErr?.status === 429) {
        setSubmitBannerError('Too many requests submitted. Please wait a moment before trying again.');
        return;
      }
      if (apiErr?.status === 422 || code === 'PROVIDER_NOT_CONFIGURED') {
        setSubmitBannerError(
          apiErr?.message || 'Conferencing provider for this booking link is not configured.'
        );
        return;
      }
      setSubmitBannerError(
        err instanceof Error ? err.message : 'Unable to confirm booking right now.'
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      hrmsApi.cancelPublicBooking(tenantId, cancelTokenInput.trim(), cancelReason.trim() || undefined),
    onSuccess: async () => {
      await notifySuccess();
      setCancelModalOpen(false);
      setCancelledSuccess(true);
      await slotsQuery.refetch();
    },
    onError: async (err) => {
      await notifyError();
      showFloatingNotice({
        title: 'Cancellation Failed',
        message: err instanceof Error ? err.message : 'Invalid or expired cancellation token.',
        tone: 'danger',
      });
    },
  });

  const handleBookSubmit = () => {
    if (submitLockRef.current || bookMutation.isPending) return;
    setSubmitBannerError(null);
    const errors = validatePublicBookingForm({
      dateYmd: selectedDateYmd,
      startTime: selectedSlot?.startTime || '',
      inviteeName,
      inviteeEmail,
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const msg = Object.values(errors).find(Boolean);
      if (msg) setSubmitBannerError(msg);
      return;
    }
    submitLockRef.current = true;
    bookMutation.mutate();
  };

  const weekdaySummary = useMemo(() => {
    const wa = metaQuery.data?.weeklyAvailability || {};
    return WEEKDAY_KEYS.filter((k) => Array.isArray(wa[k]) && wa[k].length > 0)
      .map((k) => k.toUpperCase())
      .join(', ');
  }, [metaQuery.data?.weeklyAvailability]);

  if (!tenantId || !slug) {
    return (
      <View style={[styles.container, { backgroundColor: theme.bgCanvas, padding: 16 }]}>
        <Stack.Screen options={{ title: 'Booking Link' }} />
        <ErrorState
          message="Invalid booking link parameters. Verify the workspace ID and slug URL."
          onRetry={() => router.back()}
        />
      </View>
    );
  }

  if (metaQuery.isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.bgCanvas, padding: 16 }]}>
        <Stack.Screen options={{ title: 'Book Appointment' }} />
        <LoadingState message="Loading booking availability..." />
      </View>
    );
  }

  if (metaQuery.isError || !metaQuery.data) {
    const apiErr = metaQuery.error instanceof ApiError ? metaQuery.error : null;
    return (
      <View style={[styles.container, { backgroundColor: theme.bgCanvas, padding: 16 }]}>
        <Stack.Screen options={{ title: 'Book Appointment' }} />
        <AppCard padding={20} style={{ alignItems: 'center', gap: 10 }}>
          <AppSymbol name="exclamationmark.triangle" size={30} color={theme.danger} />
          <AppText variant="cardTitle" style={{ textAlign: 'center' }}>
            {apiErr?.status === 404 ? 'Booking Page Not Found' : 'Booking Unavailable'}
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={{ textAlign: 'center' }}>
            {apiErr?.message || 'This public scheduling page is unavailable or inactive.'}
          </AppText>
          <AppButton label="Retry" variant="primary" onPress={() => void metaQuery.refetch()} />
        </AppCard>
      </View>
    );
  }

  const meta = metaQuery.data;

  return (
    <View style={[styles.container, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: meta.title || 'Book Appointment' }} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={slotsQuery.isFetching}
            onRefresh={() => {
              void metaQuery.refetch();
              void slotsQuery.refetch();
            }}
          />
        }
      >
        <AppCard padding={16} style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                {meta.workspaceName || 'MasterHRMS Workspace'}
              </AppText>
              <AppText variant="h1">{meta.title}</AppText>
            </View>
            <AppBadge label={`${meta.durationMinutes} min`} tone="brand" />
          </View>

          {meta.description ? (
            <AppText variant="body" color={theme.textSecondary}>
              {meta.description}
            </AppText>
          ) : null}

          <View style={styles.metaPillsRow}>
            {meta.hostName ? (
              <AppBadge label={`Host: ${meta.hostName}`} tone="neutral" />
            ) : null}
            {meta.conferenceProvider ? (
              <AppBadge label={`Video: ${meta.conferenceProvider}`} tone="info" />
            ) : null}
            {weekdaySummary ? (
              <AppBadge label={`Open: ${weekdaySummary}`} tone="success" />
            ) : null}
          </View>

          <Pressable
            onPress={() => setTzModalOpen(true)}
            style={[
              styles.tzSelectorRow,
              { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
            ]}
          >
            <AppSymbol name="globe" size={16} color={theme.brandPrimary} />
            <View style={{ flex: 1 }}>
              <AppText variant="micro" color={theme.textMuted}>
                DISPLAY TIMEZONE (HOST: {meta.timezone})
              </AppText>
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                {displayTimeZone}
              </AppText>
            </View>
            <AppSymbol name="chevron.right" size={16} color={theme.textMuted} />
          </Pressable>
        </AppCard>

        {cancelledSuccess ? (
          <AppCard padding={16} style={{ backgroundColor: theme.bgWarningSoft, gap: 8 }}>
            <AppText variant="cardTitle" color={theme.textPrimary}>
              Appointment Cancelled
            </AppText>
            <AppText variant="body" color={theme.textSecondary}>
              Your booking has been cancelled and the time slot has been released.
            </AppText>
            <AppButton
              label="Book Another Slot"
              variant="primary"
              onPress={() => {
                setConfirmation(null);
                setCancelledSuccess(false);
              }}
            />
          </AppCard>
        ) : confirmation ? (
          <AppCard padding={16} style={styles.confirmationCard}>
            <View style={styles.confirmHeaderRow}>
              <AppSymbol name="checkmark.circle.fill" size={28} color={theme.success} filled />
              <AppText variant="h2" color={theme.textPrimary}>
                Booking Confirmed
              </AppText>
            </View>

            <AppText variant="body" color={theme.textSecondary}>
              {formatDateLongInTimeZone(`${confirmation.booking.dateYmd}T12:00:00Z`, confirmation.booking.timezone)} ·{' '}
              {confirmation.booking.startTime} – {confirmation.booking.endTime} ({confirmation.booking.timezone})
            </AppText>
            <AppText variant="caption" color={theme.textMuted}>
              Confirmed for {confirmation.booking.inviteeName} ({confirmation.booking.inviteeEmail})
            </AppText>

            {confirmation.joinUrl ? (
              <AppButton
                label="Join Video Meeting"
                variant="info"
                onPress={() => void Linking.openURL(confirmation.joinUrl || '')}
              />
            ) : null}

            {confirmation.ics ? (
              <AppButton
                label="Download / Share .ICS Invite"
                variant="soft"
                icon={<AppSymbol name="square.and.arrow.up" size={16} color={theme.brandPrimary} />}
                onPress={() =>
                  void shareIcsContent(
                    confirmation.ics || '',
                    `booking-${confirmation.booking.dateYmd}.ics`
                  )
                }
              />
            ) : null}

            {confirmation.cancelToken ? (
              <View style={[styles.tokenBox, { backgroundColor: theme.bgSurfaceAlt }]}>
                <AppText variant="micro" color={theme.textMuted}>
                  CANCELLATION TOKEN
                </AppText>
                <AppText variant="caption" selectable>
                  {confirmation.cancelToken}
                </AppText>
                <AppButton
                  label="Cancel This Booking"
                  variant="danger"
                  onPress={() => {
                    setCancelTokenInput(confirmation.cancelToken || '');
                    setCancelModalOpen(true);
                  }}
                />
              </View>
            ) : null}
          </AppCard>
        ) : !meta.isActive ? (
          <AppCard padding={18}>
            <AppText variant="cardTitle">Booking Link Paused</AppText>
            <AppText variant="body" color={theme.textSecondary} style={{ marginTop: 4 }}>
              This booking type is currently inactive and not accepting new appointments.
            </AppText>
          </AppCard>
        ) : (
          <>
            <AppCard padding={14} style={styles.sectionCard}>
              <AppText variant="cardTitle">1. Select Date & Open Slot</AppText>

              <DatePickerField
                label="Appointment Date"
                value={selectedDateYmd}
                minDate={initialToday}
                onChange={(nextDate) => {
                  setSelectedDateYmd(nextDate);
                  setSelectedSlot(null);
                }}
              />

              {slotsQuery.isLoading ? (
                <LoadingState message="Checking open slots..." />
              ) : slotsQuery.isError ? (
                <ErrorState
                  message={
                    slotsQuery.error instanceof Error
                      ? slotsQuery.error.message
                      : 'Failed to load slots for this date.'
                  }
                  onRetry={() => void slotsQuery.refetch()}
                />
              ) : slotsQuery.data?.dailyLimitReached ? (
                <AppText variant="caption" color={theme.warning}>
                  Daily booking capacity reached for {selectedDateYmd}. Please choose another day.
                </AppText>
              ) : (slotsQuery.data?.slots || []).length === 0 ? (
                <AppText variant="caption" color={theme.textMuted}>
                  No open slots available on {selectedDateYmd}. Try another weekday.
                </AppText>
              ) : (
                <View style={styles.slotsGrid}>
                  {(slotsQuery.data?.slots || []).map((slot) => {
                    const active = selectedSlot?.startTime === slot.startTime;
                    const displaySlotTime = slot.startIso
                      ? formatTimeInTimeZone(slot.startIso, displayTimeZone)
                      : slot.startTime;
                    return (
                      <Pressable
                        key={slot.startTime}
                        onPress={() => {
                          void impactLight();
                          setSelectedSlot(slot);
                          setFieldErrors((p) => ({ ...p, startTime: undefined }));
                        }}
                        style={[
                          styles.slotPill,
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
                          {displaySlotTime}
                        </AppText>
                        <AppText
                          variant="micro"
                          color={active ? theme.textOnBrand : theme.textMuted}
                        >
                          {slot.startTime} host
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {fieldErrors.startTime ? (
                <AppText variant="caption" color={theme.danger}>
                  {fieldErrors.startTime}
                </AppText>
              ) : null}
            </AppCard>

            <AppCard padding={14} style={styles.sectionCard}>
              <AppText variant="cardTitle">2. Your Information</AppText>

              {submitBannerError ? (
                <View style={[styles.errBanner, { backgroundColor: theme.bgDangerSoft }]}>
                  <AppSymbol name="exclamationmark.triangle" size={16} color={theme.danger} />
                  <AppText variant="caption" color={theme.danger} style={{ flex: 1 }}>
                    {submitBannerError}
                  </AppText>
                </View>
              ) : null}

              <TextInput
                value={inviteeName}
                onChangeText={(txt) => {
                  setInviteeName(txt);
                  if (fieldErrors.inviteeName) setFieldErrors((p) => ({ ...p, inviteeName: undefined }));
                }}
                placeholder="Your Full Name *"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    color: theme.textPrimary,
                    backgroundColor: theme.bgSurfaceAlt,
                    borderColor: fieldErrors.inviteeName ? theme.danger : theme.border,
                  },
                ]}
              />
              {fieldErrors.inviteeName ? (
                <AppText variant="caption" color={theme.danger}>
                  {fieldErrors.inviteeName}
                </AppText>
              ) : null}

              <TextInput
                value={inviteeEmail}
                onChangeText={(txt) => {
                  setInviteeEmail(txt);
                  if (fieldErrors.inviteeEmail) setFieldErrors((p) => ({ ...p, inviteeEmail: undefined }));
                }}
                placeholder="Your Email Address *"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
                style={[
                  styles.input,
                  {
                    color: theme.textPrimary,
                    backgroundColor: theme.bgSurfaceAlt,
                    borderColor: fieldErrors.inviteeEmail ? theme.danger : theme.border,
                  },
                ]}
              />
              {fieldErrors.inviteeEmail ? (
                <AppText variant="caption" color={theme.danger}>
                  {fieldErrors.inviteeEmail}
                </AppText>
              ) : null}

              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Topics or questions you'd like to discuss (optional)"
                placeholderTextColor={theme.textMuted}
                multiline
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

              <AppButton
                label={bookMutation.isPending ? 'Confirming Booking...' : 'Confirm Booking'}
                variant="primary"
                loading={bookMutation.isPending}
                onPress={handleBookSubmit}
              />

              <Pressable
                onPress={() => setCancelModalOpen(true)}
                style={{ alignSelf: 'center', marginTop: 4, paddingVertical: 6 }}
              >
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Have a cancellation token? Cancel existing booking
                </AppText>
              </Pressable>
            </AppCard>
          </>
        )}
      </ScrollView>

      <CalendarTimeZoneModal
        visible={tzModalOpen}
        value={displayTimeZone}
        tenantTimeZone={meta.timezone}
        title="Your Display Timezone"
        onSelect={setTzOverride}
        onClose={() => setTzModalOpen(false)}
      />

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
            <AppText variant="cardTitle" style={{ marginBottom: 8 }}>
              Cancel Appointment
            </AppText>
            <TextInput
              value={cancelTokenInput}
              onChangeText={setCancelTokenInput}
              placeholder="Cancellation token *"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              style={[
                styles.input,
                { color: theme.textPrimary, backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
              ]}
            />
            <TextInput
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="Reason (optional)"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { color: theme.textPrimary, backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border, marginTop: 8 },
              ]}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <AppButton
                label="Keep"
                variant="outline"
                onPress={() => setCancelModalOpen(false)}
                style={{ flex: 1 }}
              />
              <AppButton
                label="Cancel Slot"
                variant="danger"
                loading={cancelMutation.isPending}
                disabled={!cancelTokenInput.trim() || cancelMutation.isPending}
                onPress={() => cancelMutation.mutate()}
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
  heroCard: {
    gap: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  metaPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tzSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionCard: {
    gap: 10,
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotPill: {
    width: '31%',
    minWidth: 96,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  errBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: Radius.md,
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
    minHeight: 74,
    textAlignVertical: 'top',
  },
  confirmationCard: {
    gap: 10,
  },
  confirmHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tokenBox: {
    padding: 10,
    borderRadius: Radius.md,
    gap: 6,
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
});
