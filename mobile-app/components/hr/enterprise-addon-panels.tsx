import React, { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { router as expoRouter, useRouter } from 'expo-router';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { useSheetStore } from '@/store/sheet-store';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, employeeDisplayName, formatCurrency, formatShortDate, statusTone } from '@/components/ess/helpers';
import { MobileMeetingAddonSelector } from '@/components/meetings/MobileMeetingAddonSelector';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { DatePickerField, TimePickerField } from '@/components/ui/picker-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton, DashboardKpiSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import {
  formatDateLongInTimeZone,
  formatTimeShort,
  pad2,
  resolveEffectiveTimeZone,
  toDateKey,
} from '@/utils/calendar';
import { getConferencingReadinessDisplay } from '@/utils/calendar-wave6-helpers';
import {
  asRecordList,
  canFulfillEngagementRedemption,
  canReviewBenefitClaim,
  resolveMeetingProviderForMode,
  type HrMeetingMode,
} from '@/utils/contract-helpers';
import { notifyError, notifySuccess } from '@/utils/haptics';

// ── 1. HR Meetings, Bookings & Conferencing Hub ───────────────────────────────
export function HrMeetingsPanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);

  const [hubTab, setHubTab] = useState<'meetings' | 'bookings' | 'providers'>('meetings');
  const [title, setTitle] = useState('');
  const [defaultStart] = useState(() => {
    const nextHour = new Date(Date.now() + 3600_000);
    nextHour.setMinutes(0, 0, 0);
    return nextHour;
  });
  const [meetingDate, setMeetingDate] = useState(() => toDateKey(defaultStart));
  const [startTime, setStartTime] = useState(() => `${pad2(defaultStart.getHours())}:00`);
  const [endTime, setEndTime] = useState(() => `${pad2((defaultStart.getHours() + 1) % 24)}:00`);
  const [meetingMode, setMeetingMode] = useState<HrMeetingMode>('in_person');
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [externalGuests, setExternalGuests] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const scheduledStartIso = useMemo(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(meetingDate.trim()) && /^\d{2}:\d{2}$/.test(startTime.trim())) {
      const dt = new Date(`${meetingDate.trim()}T${startTime.trim()}:00`);
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
    return defaultStart.toISOString();
  }, [defaultStart, meetingDate, startTime]);

  const meetingsQ = useQuery({
    queryKey: ['hr-meetings-list'],
    queryFn: () => hrmsApi.getHrMeetingsList(),
  });

  const employeesQ = useQuery({
    queryKey: ['hr-meetings-organizers'],
    queryFn: () => hrmsApi.getHrEmployees({ limit: 50 }),
  });

  const providersQ = useQuery({
    queryKey: ['calendar-conferencing-providers'],
    queryFn: () => hrmsApi.getConferencingProviders(),
    retry: 1,
  });

  const bookingTypesQ = useQuery({
    queryKey: ['calendar-booking-types'],
    queryFn: () => hrmsApi.getCalendarBookingTypes(),
    enabled: hubTab === 'bookings',
    retry: 1,
  });

  const bookingAppointmentsQ = useQuery({
    queryKey: ['calendar-booking-appointments'],
    queryFn: () => hrmsApi.getCalendarBookingAppointments(),
    enabled: hubTab === 'bookings',
    retry: 1,
  });

  const currentUserId = user?.id;
  const currentUserEmail = (user?.email || '').trim().toLowerCase();

  const resolvedOrganizerId = useMemo(() => {
    const list = employeesQ.data || [];
    const matched = list.find(
      (emp) =>
        (currentUserId && asStr(emp.userId) === currentUserId) ||
        (currentUserEmail && asStr(emp.email).toLowerCase() === currentUserEmail)
    );
    return asStr(matched?.id || list[0]?.id);
  }, [employeesQ.data, currentUserId, currentUserEmail]);

  const invalidateMeetingQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['hr-meetings-list'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
      queryClient.invalidateQueries({ queryKey: ['ess-my-meetings'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar-booking-appointments'] }),
    ]);
  };

  const liveProviders = useMemo(
    () => (providersQ.data || []).filter((p) => getConferencingReadinessDisplay(p).isLive),
    [providersQ.data]
  );

  const effectiveProviderId = useMemo(() => {
    if (meetingMode === 'in_person') return null;
    const candidateId =
      selectedProviderId && liveProviders.some((p) => p.id === selectedProviderId)
        ? selectedProviderId
        : (liveProviders[0]?.id ?? null);
    if (!candidateId) return null;
    if (candidateId === 'jitsi') return 'jitsi';
    return resolveMeetingProviderForMode(meetingMode, candidateId.replace(/_/g, '-'));
  }, [liveProviders, meetingMode, selectedProviderId]);

  const createMut = useMutation({
    mutationFn: () => {
      if (!resolvedOrganizerId) {
        throw new Error('Unable to resolve an active employee organizer in your workspace.');
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(meetingDate.trim())) {
        throw new Error('Select a valid meeting date.');
      }
      if (!/^\d{2}:\d{2}$/.test(startTime.trim()) || !/^\d{2}:\d{2}$/.test(endTime.trim())) {
        throw new Error('Select valid start and end times.');
      }
      if (meetingMode !== 'in_person' && !effectiveProviderId && !meetingUrl.trim()) {
        throw new Error('Select a configured conferencing provider or enter a verified meeting URL.');
      }
      const startDt = new Date(`${meetingDate.trim()}T${startTime.trim()}:00`);
      if (Number.isNaN(startDt.getTime())) {
        throw new Error('Enter a valid meeting date and start time.');
      }
      return hrmsApi.createHrMeeting({
        title: title.trim(),
        organizerId: resolvedOrganizerId,
        meetingDate: toDateKey(startDt),
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        mode: meetingMode,
        providerId: meetingUrl.trim() ? null : effectiveProviderId,
        meetingUrl: meetingUrl.trim() || undefined,
        scheduledAt: startDt.toISOString(),
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      setTitle('');
      setMeetingUrl('');
      setFeedback('HR meeting scheduled.');
      await invalidateMeetingQueries();
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback(err instanceof Error ? err.message : 'Unable to create meeting.');
    },
  });

  const cancelAppointmentMut = useMutation({
    mutationFn: (id: string) => hrmsApi.cancelCalendarBookingAppointment(id, 'Cancelled by HR admin'),
    onSuccess: async () => {
      void notifySuccess();
      await invalidateMeetingQueries();
    },
    onError: (err) => {
      void notifyError();
      showFloatingNotice({
        title: 'Cancel Failed',
        message: err instanceof Error ? err.message : 'Unable to cancel appointment.',
        tone: 'danger',
      });
    },
  });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        options={[
          { key: 'meetings', label: 'Meetings', count: (meetingsQ.data || []).length },
          { key: 'bookings', label: 'Booking Pages' },
          { key: 'providers', label: 'Video Hub' },
        ]}
        value={hubTab}
        onChange={setHubTab}
      />

      {hubTab === 'meetings' ? (
        <>
          <AppCard padding={14} style={styles.card}>
            <AppText variant="bodySemiBold">Schedule HR / Video Meeting</AppText>
            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>Title</AppText>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Meeting Title *"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]}
              />
            </View>
            <DatePickerField
              label="Meeting Date"
              value={meetingDate}
              onChange={setMeetingDate}
              placeholder="Select meeting date"
            />
            <View style={styles.rowGap}>
              <TimePickerField
                label="Start Time"
                value={startTime}
                onChange={setStartTime}
                style={styles.flex1}
              />
              <TimePickerField
                label="End Time"
                value={endTime}
                onChange={setEndTime}
                style={styles.flex1}
              />
            </View>
            <SegmentedControl
              options={[
                { key: 'in_person', label: 'In Person' },
                { key: 'online', label: 'Online' },
                { key: 'hybrid', label: 'Hybrid' },
              ]}
              value={meetingMode}
              onChange={(m) => setMeetingMode(m as HrMeetingMode)}
            />
            {meetingMode !== 'in_person' ? (
              <MobileMeetingAddonSelector
                title={title || 'HR Meeting'}
                startIso={scheduledStartIso}
                durationMinutes={60}
                meetingLink={meetingUrl}
                onMeetingLinkChange={setMeetingUrl}
                externalGuests={externalGuests}
                onExternalGuestsChange={setExternalGuests}
                sourceModule="hr_meetings"
                onSelectedProviderChange={(id) => setSelectedProviderId(id)}
              />
            ) : null}
            {feedback ? (
              <AppText variant="caption" color={theme.textSecondary}>
                {feedback}
              </AppText>
            ) : null}
            <AppButton
              label={createMut.isPending ? 'Scheduling...' : 'Create Meeting'}
              disabled={!title.trim() || createMut.isPending}
              onPress={() => createMut.mutate()}
            />
          </AppCard>

          {meetingsQ.isLoading ? (
            <ApprovalCardSkeleton />
          ) : meetingsQ.isError ? (
            <ErrorState message="Unable to load HR meetings." onRetry={() => void meetingsQ.refetch()} />
          ) : (meetingsQ.data || []).length === 0 ? (
            <EmptyState
              title="No Scheduled Meetings"
              message="Meetings scheduled in HR or Video hub appear here."
            />
          ) : (
            <GroupedSection header={`Meetings (${(meetingsQ.data || []).length})`}>
              {(meetingsQ.data || []).map((m, idx) => {
                const url = asStr(m.meetingUrl || m.meetingLink).trim();
                const startIso = asStr(m.scheduledAt || m.startTime);
                const tz = resolveEffectiveTimeZone(asStr(m.timezone) || tenant?.timezone);
                const whenLabel = startIso
                  ? [formatDateLongInTimeZone(startIso, tz), formatTimeShort(startIso, tz)]
                      .filter(Boolean)
                      .join(' · ')
                  : formatShortDate(m.scheduledAt || m.startTime);
                return (
                  <GroupedRow
                    key={asStr(m.id, `mt-${idx}`)}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                        <AppSymbol name="video" size={16} color={theme.accentInfo} />
                      </View>
                    }
                    title={asStr(m.title, 'HR Meeting')}
                    subtitle={`${whenLabel} · ${asStr(m.status, 'SCHEDULED')}`}
                    trailing={
                      url ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Join ${asStr(m.title, 'HR Meeting')}`}
                          onPress={() => void Linking.openURL(url)}
                          style={styles.badgeTouchTarget}
                        >
                          <AppBadge label="Join" tone="info" />
                        </Pressable>
                      ) : (
                        <AppBadge label="No Link" tone="neutral" />
                      )
                    }
                    isLast={idx === (meetingsQ.data || []).length - 1}
                  />
                );
              })}
            </GroupedSection>
          )}
        </>
      ) : hubTab === 'bookings' ? (
        <View style={styles.stack}>
          {bookingTypesQ.isLoading ? (
            <ApprovalCardSkeleton count={2} />
          ) : (bookingTypesQ.data || []).length === 0 ? (
            <EmptyState
              title="No Public Booking Types"
              message="Configure appointment booking links from Calendar settings to accept public bookings."
            />
          ) : (
            <GroupedSection header={`Public Booking Links (${(bookingTypesQ.data || []).length})`}>
              {(bookingTypesQ.data || []).map((bt, idx) => {
                const activeTenantId = tenant?.id || tenant?.slug || user?.tenantId || 'default';
                return (
                  <GroupedRow
                    key={bt.id}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                        <AppSymbol name="calendar" size={16} color={theme.brandPrimary} />
                      </View>
                    }
                    title={bt.title}
                    subtitle={`/${bt.slug} · ${bt.durationMinutes}m · ${bt.timezone}`}
                    trailing={
                      <AppBadge label={bt.isActive ? 'Open Page' : 'Paused'} tone={bt.isActive ? 'success' : 'neutral'} />
                    }
                    onPress={() => {
                      router.push(`/book/${encodeURIComponent(activeTenantId)}/${encodeURIComponent(bt.slug)}` as never);
                    }}
                    isLast={idx === (bookingTypesQ.data || []).length - 1}
                  />
                );
              })}
            </GroupedSection>
          )}

          {(bookingAppointmentsQ.data || []).length > 0 ? (
            <GroupedSection header={`Appointments (${(bookingAppointmentsQ.data || []).length})`}>
              {(bookingAppointmentsQ.data || []).map((apt, idx) => (
                <GroupedRow
                  key={apt.id}
                  leading={
                    <View style={[styles.iconTile, { backgroundColor: theme.bgSuccessSoft }]}>
                      <AppSymbol name="clock" size={16} color={theme.success} />
                    </View>
                  }
                  title={`${apt.inviteeName} (${apt.inviteeEmail})`}
                  subtitle={`${apt.dateYmd} ${apt.startTime}–${apt.endTime} · ${apt.status}`}
                  trailing={
                    apt.status !== 'cancelled' ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Cancel appointment for ${apt.inviteeName}`}
                        style={styles.badgeTouchTarget}
                        onPress={() => {
                          useSheetStore.getState().setConfirmAction({
                            title: 'Cancel Appointment',
                            message: `Cancel booking for ${apt.inviteeName}?`,
                            confirmLabel: 'Cancel Booking',
                            cancelLabel: 'Keep',
                            tone: 'danger',
                            icon: 'xmark',
                            onConfirm: async () => {
                              await cancelAppointmentMut.mutateAsync(apt.id);
                              expoRouter.back();
                            },
                          });
                          expoRouter.push('/sheets/confirm-action' as never);
                        }}
                      >
                        <AppBadge label="Cancel" tone="danger" />
                      </Pressable>
                    ) : (
                      <AppBadge label="Cancelled" tone="neutral" />
                    )
                  }
                  isLast={idx === (bookingAppointmentsQ.data || []).length - 1}
                />
              ))}
            </GroupedSection>
          ) : null}
        </View>
      ) : providersQ.isLoading ? (
        <ApprovalCardSkeleton count={2} />
      ) : providersQ.isError ? (
        <ErrorState
          message="Conferencing settings require workspace settings permission."
          onRetry={() => void providersQ.refetch()}
        />
      ) : (
        <GroupedSection header="Conferencing Readiness">
          {(providersQ.data || []).map((p, idx) => {
            const display = getConferencingReadinessDisplay(p);
            const iconBg =
              display.tone === 'success'
                ? theme.bgSuccessSoft
                : display.tone === 'danger'
                  ? theme.bgDangerSoft
                  : display.tone === 'neutral'
                    ? theme.bgSurfaceAlt
                    : theme.bgWarningSoft;
            const iconColor =
              display.tone === 'success'
                ? theme.success
                : display.tone === 'danger'
                  ? theme.danger
                  : display.tone === 'neutral'
                    ? theme.textSecondary
                    : theme.warning;
            const subtitleText = [
              display.subtitle,
              p.connectedAccountEmail ? `Account: ${p.connectedAccountEmail}` : '',
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <GroupedRow
                key={p.id}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: iconBg }]}>
                    <AppSymbol name="video.fill" size={16} color={iconColor} />
                  </View>
                }
                title={p.name}
                subtitle={subtitleText}
                trailing={<AppBadge label={display.badgeLabel} tone={display.tone} />}
                isLast={idx === (providersQ.data || []).length - 1}
              />
            );
          })}
        </GroupedSection>
      )}
    </View>
  );
}

// ── 2. Engagement Suite (HR Control) ──────────────────────────────────────────
export function HrEngagementPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const q = useQuery({ queryKey: ['hr-engagement'], queryFn: () => hrmsApi.getHrEngagementOverview() });

  const createSurveyMut = useMutation({
    mutationFn: () => hrmsApi.createHrSurvey({ title: title.trim(), surveyType: 'pulse' }),
    onSuccess: async () => {
      void notifySuccess();
      setTitle('');
      setFeedback('Pulse survey launched.');
      await queryClient.invalidateQueries({ queryKey: ['hr-engagement'] });
    },
    onError: () => void notifyError(),
  });

  const fulfillMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'fulfilled' | 'rejected' }) =>
      hrmsApi.fulfillHrRedemption(id, status),
    onSuccess: () => {
      void notifySuccess();
      setFeedback('Redemption status updated.');
      void queryClient.invalidateQueries({ queryKey: ['hr-engagement'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback(err instanceof Error ? err.message : 'Unable to update redemption.');
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load HR Engagement Suite." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const surveys = Array.isArray(raw.surveys) ? (raw.surveys as Record<string, unknown>[]) : [];
  const redemptions = Array.isArray(raw.redemptions) ? (raw.redemptions as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">Launch Anonymous Pulse Survey</AppText>
        <TextInput value={title} onChangeText={setTitle} placeholder="Survey Title *" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        {feedback ? <AppText variant="caption" color={theme.success}>{feedback}</AppText> : null}
        <AppButton label="Create Survey" disabled={!title.trim() || createSurveyMut.isPending} onPress={() => createSurveyMut.mutate()} />
      </AppCard>

      {surveys.length > 0 ? (
        <GroupedSection header={`Active Surveys (${surveys.length})`}>
          {surveys.map((sv, idx) => (
            <GroupedRow
              key={asStr(sv.id, `sv-${idx}`)}
              icon="chart.bar"
              iconBg={theme.bgBrandSoft}
              iconColor={theme.brandPrimary}
              title={asStr(sv.title)}
              subtitle={`${asStr(sv.surveyType, 'Pulse')} · ${asNum(sv.responseCount, 0)} responses`}
              trailing={<AppBadge label={asStr(sv.status, 'active').toUpperCase()} tone={statusTone(sv.status)} />}
              isLast={idx === surveys.length - 1}
            />
          ))}
        </GroupedSection>
      ) : null}

      {redemptions.length > 0 ? (
        <GroupedSection header="Pending Reward Redemptions">
          {redemptions.slice(0, 10).map((rd, idx) => (
            <AppCard key={asStr(rd.id, `rd-${idx}`)} padding={12} style={styles.card}>
              <AppText variant="bodySemiBold">{asStr(rd.rewardTitle || rd.itemName, 'Reward Redemption')}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>{employeeDisplayName(rd)} · {asStr(rd.status)}</AppText>
              {canFulfillEngagementRedemption(rd.status) ? (
                <View style={styles.rowGap}>
                  <AppButton label="Fulfill" variant="success" style={styles.flex1} disabled={fulfillMut.isPending} onPress={() => fulfillMut.mutate({ id: asStr(rd.id), status: 'fulfilled' })} />
                  <AppButton label="Reject" variant="danger" style={styles.flex1} disabled={fulfillMut.isPending} onPress={() => fulfillMut.mutate({ id: asStr(rd.id), status: 'rejected' })} />
                </View>
              ) : null}
            </AppCard>
          ))}
        </GroupedSection>
      ) : null}
    </View>
  );
}

// ── 3. People Analytics & AI Copilot ──────────────────────────────────────────
export function HrPeopleAiPanel() {
  const theme = useAppTheme();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);

  const q = useQuery({ queryKey: ['hr-people-ai'], queryFn: () => hrmsApi.getHrPeopleAnalyticsOverview() });
  const askMut = useMutation({
    mutationFn: () => hrmsApi.askHrPeopleAnalytics(question.trim()),
    onSuccess: (res) => {
      void notifySuccess();
      setAnswer(asStr(res.answer || res.summary || JSON.stringify(res)));
    },
    onError: (err: unknown) => setAnswer(err instanceof Error ? err.message : 'Unable to query People AI.'),
  });

  if (q.isLoading) return <DashboardKpiSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load People Analytics & AI." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const risks = asRecordList(raw, ['flightRiskWatchlist', 'flightRisks']);

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">Ask People Analytics Copilot</AppText>
        <TextInput value={question} onChangeText={setQuestion} placeholder="e.g. Which department had the highest overtime this month?" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        <AppButton label={askMut.isPending ? 'Analyzing...' : 'Ask Copilot'} disabled={!question.trim() || askMut.isPending} onPress={() => askMut.mutate()} />
        {answer ? <AppText variant="body" color={theme.textPrimary}>{answer}</AppText> : null}
      </AppCard>

      {risks.length === 0 ? (
        <EmptyState title="No Attrition Alerts" message="Workforce flight-risk indicators are currently nominal." />
      ) : (
        <GroupedSection header={`Flight Risk Watchlist (${risks.length})`}>
          {risks.map((rk, idx) => (
            <GroupedRow
              key={asStr(rk.employeeId || rk.id, `rk-${idx}`)}
              icon="exclamationmark.triangle"
              iconBg={theme.bgDangerSoft}
              iconColor={theme.danger}
              title={asStr(rk.employeeName) || employeeDisplayName(rk)}
              subtitle={`${asStr(rk.department || rk.departmentName, 'Workforce')} · Risk ${asNum(rk.riskScore ?? rk.score, 0)}%`}
              isLast={idx === risks.length - 1}
            />
          ))}
        </GroupedSection>
      )}
    </View>
  );
}

// ── 4. AI Agent Governance & Undo ─────────────────────────────────────────────
export function HrAiAgentsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ['hr-ai-agents'], queryFn: () => hrmsApi.getHrAiAgentsOverview() });

  const toggleMut = useMutation({
    mutationFn: ({ key, enabled }: { key: string; enabled: boolean }) => hrmsApi.toggleHrAiAgent(key, enabled),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['hr-ai-agents'] }),
  });

  const undoMut = useMutation({
    mutationFn: (id: string) => hrmsApi.undoHrAiAgentAction(id, 'Reverted via mobile governance'),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['hr-ai-agents'] });
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load AI Agent Governance." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const agents = asRecordList(raw, ['agents']);
  const actions = asRecordList(raw, ['actionLog', 'recentActions', 'actions']);

  return (
    <View style={styles.stack}>
      <GroupedSection header={`Autonomous Agents (${agents.length})`}>
        {agents.map((ag, idx) => {
          const key = asStr(ag.key || ag.id);
          const enabled = Boolean(ag.enabled ?? ag.isActive ?? ag.status === 'Active');
          return (
            <GroupedRow
              key={key || `ag-${idx}`}
              icon="bolt"
              iconBg={theme.bgVioletSoft}
              iconColor={theme.accentViolet}
              title={asStr(ag.name, key)}
              subtitle={asStr(ag.description, 'Policy automation agent')}
              trailing={<Switch value={enabled} onValueChange={(v) => toggleMut.mutate({ key, enabled: v })} />}
              isLast={idx === agents.length - 1}
            />
          );
        })}
      </GroupedSection>

      {actions.length > 0 ? (
        <GroupedSection header="Recent Agent Actions & Undo">
          {actions.slice(0, 12).map((act, idx) => {
            const isUndone = Boolean(act.undoneAt) || asStr(act.status).toLowerCase() === 'undone';
            return (
              <AppCard key={asStr(act.id, `act-${idx}`)} padding={12} style={styles.card}>
                <AppText variant="bodySemiBold">{asStr(act.agentName || act.agentKey, 'AI Agent')}</AppText>
                <AppText variant="caption" color={theme.textSecondary}>{asStr(act.actionText || act.summary || act.action)}</AppText>
                {!isUndone ? (
                  <AppButton label="Undo Action" variant="outline" disabled={undoMut.isPending} onPress={() => undoMut.mutate(asStr(act.id))} />
                ) : (
                  <AppBadge label="REVERTED" tone="neutral" />
                )}
              </AppCard>
            );
          })}
        </GroupedSection>
      ) : null}
    </View>
  );
}

// ── 6. Succession & Skills Matrix ─────────────────────────────────────────────
export function HrSuccessionSkillsPanel() {
  const theme = useAppTheme();
  const q = useQuery({ queryKey: ['hr-succession-skills'], queryFn: () => hrmsApi.getHrSuccessionOverview() });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Succession & Skills." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const roles = Array.isArray(raw.criticalRoles) ? (raw.criticalRoles as Record<string, unknown>[]) : [];
  const skills = Array.isArray(raw.skills) ? (raw.skills as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <GroupedSection header={`Critical Succession Roles (${roles.length})`}>
        {roles.length === 0 ? (
          <EmptyState title="No Critical Roles Configured" message="Add critical roles in Web Succession Studio." />
        ) : (
          roles.map((role, idx) => (
            <GroupedRow
              key={asStr(role.id, `cr-${idx}`)}
              icon="award"
              iconBg={theme.bgBrandSoft}
              iconColor={theme.brandPrimary}
              title={asStr(role.title || role.roleName, 'Critical Role')}
              subtitle={`Bench Depth: ${asNum(role.nominationsCount ?? (Array.isArray(role.nominations) ? role.nominations.length : 0), 0)} candidates`}
              isLast={idx === roles.length - 1}
            />
          ))
        )}
      </GroupedSection>
      {skills.length > 0 ? (
        <GroupedSection header={`Enterprise Skills Taxonomy (${skills.length})`}>
          {skills.slice(0, 20).map((sk, idx) => (
            <GroupedRow
              key={asStr(sk.id, `sk-${idx}`)}
              icon="star"
              iconBg={theme.bgInfoSoft}
              iconColor={theme.accentInfo}
              title={asStr(sk.name)}
              subtitle={asStr(sk.category, 'Core')}
              isLast={idx === Math.min(skills.length, 20) - 1}
            />
          ))}
        </GroupedSection>
      ) : null}
    </View>
  );
}

// ── 7. Compensation Planning ──────────────────────────────────────────────────
export function HrCompensationPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [selectedCycleId, setSelectedCycleId] = useState<string>('');
  const cyclesQ = useQuery({ queryKey: ['hr-comp-cycles'], queryFn: () => hrmsApi.getHrCompensationCycles() });
  const activeCycleId = selectedCycleId || asStr(cyclesQ.data?.[0]?.id);
  const wbQ = useQuery({
    queryKey: ['hr-comp-workbench', activeCycleId],
    queryFn: () => hrmsApi.getHrCompensationWorkbench(activeCycleId),
    enabled: Boolean(activeCycleId),
  });

  const approveAllMut = useMutation({
    mutationFn: () => hrmsApi.approveAllCompensationProposals(activeCycleId),
    onSuccess: () => {
      void notifySuccess();
      showFloatingNotice({
        title: 'Proposals Approved',
        message: 'All eligible compensation proposals in this cycle have been approved.',
        tone: 'success',
      });
      void queryClient.invalidateQueries({ queryKey: ['hr-comp-workbench', activeCycleId] });
    },
    onError: (err: unknown) => {
      void notifyError();
      showFloatingNotice({
        title: 'Approval Failed',
        message: err instanceof Error ? err.message : 'Unable to approve compensation proposals.',
        tone: 'danger',
      });
    },
  });

  if (cyclesQ.isLoading) return <ApprovalCardSkeleton />;
  if (cyclesQ.isError) return <ErrorState message="Unable to load Compensation Cycles." onRetry={() => void cyclesQ.refetch()} />;

  const cycles = cyclesQ.data || [];
  const wb = (wbQ.data || {}) as Record<string, unknown>;
  const proposals = Array.isArray(wb.proposals) ? (wb.proposals as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      {cycles.length > 0 ? (
        <SegmentedControl
          scrollable
          options={cycles.map((c) => ({ key: asStr(c.id), label: asStr(c.name, 'Cycle') }))}
          value={activeCycleId}
          onChange={setSelectedCycleId}
        />
      ) : (
        <EmptyState title="No Compensation Cycles" message="Create an increment cycle in HR Compensation Planning." />
      )}
      {activeCycleId && proposals.length > 0 ? (
        <AppButton
          label={approveAllMut.isPending ? 'Approving...' : 'Approve All Cycle Proposals'}
          variant="primary"
          disabled={approveAllMut.isPending}
          onPress={() => {
            useSheetStore.getState().setConfirmAction({
              title: 'Approve All Proposals',
              message: `Approve all ${proposals.length} compensation proposal${proposals.length === 1 ? '' : 's'} in this cycle? This updates employee revision records.`,
              confirmLabel: 'Approve All',
              cancelLabel: 'Cancel',
              tone: 'warning',
              icon: 'checkmark.circle',
              onConfirm: async () => {
                await approveAllMut.mutateAsync();
                expoRouter.back();
              },
            });
            expoRouter.push('/sheets/confirm-action' as never);
          }}
        />
      ) : null}
      {proposals.map((p, idx) => (
        <AppCard key={asStr(p.id, `cp-${idx}`)} padding={12} style={styles.card}>
          <View style={styles.rowBetween}>
            <AppText variant="bodySemiBold">{employeeDisplayName(p)}</AppText>
            <AppBadge label={asStr(p.status, 'DRAFT').toUpperCase()} tone={statusTone(p.status)} />
          </View>
          <AppText variant="caption" color={theme.textSecondary}>
            Current: {formatCurrency(asNum(p.currentCtc, 0))} {'->'} Proposed: {formatCurrency(asNum(p.proposedCtc, 0))} ({asNum(p.incrementPct, 0)}%)
          </AppText>
        </AppCard>
      ))}
    </View>
  );
}

// ── 8. HR Benefits & ESOP ─────────────────────────────────────────────────────
export function HrBenefitsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ['hr-benefits-overview'], queryFn: () => hrmsApi.getHrBenefitsOverview() });
  const reviewMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      hrmsApi.reviewHrBenefitClaim(id, status),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['hr-benefits-overview'] });
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load HR Benefits & ESOP." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const plans = Array.isArray(raw.plans) ? (raw.plans as Record<string, unknown>[]) : [];
  const claims = Array.isArray(raw.claims) ? (raw.claims as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <GroupedSection header={`Active Benefit Plans (${plans.length})`}>
        {plans.map((pl, idx) => (
          <GroupedRow
            key={asStr(pl.id, `bp-${idx}`)}
            icon="shield.checkmark"
            iconBg={theme.bgSuccessSoft}
            iconColor={theme.success}
            title={asStr(pl.name, 'Benefit Plan')}
            subtitle={`${asStr(pl.insurerName || pl.provider, 'Corporate')} · ${asStr(pl.planType || pl.category, 'Health')}`}
            isLast={idx === plans.length - 1}
          />
        ))}
      </GroupedSection>
      {claims.map((cl, idx) => {
        const enrollmentObj = (cl.enrollment as Record<string, unknown> | undefined) || {};
        const planObj = (enrollmentObj.benefitPlan as Record<string, unknown> | undefined) || {};
        return (
          <AppCard key={asStr(cl.id, `bc-${idx}`)} padding={12} style={styles.card}>
            <View style={styles.rowBetween}>
              <AppText variant="bodySemiBold">{employeeDisplayName(cl)}</AppText>
              <AppBadge label={asStr(cl.status, 'SUBMITTED').toUpperCase()} tone={statusTone(cl.status)} />
            </View>
            <AppText variant="caption" color={theme.textSecondary}>
              {formatCurrency(asNum(cl.claimedAmount ?? cl.amount, 0))} · {asStr(planObj.name || cl.planName, 'Benefit Claim')}
            </AppText>
            {canReviewBenefitClaim(cl.status) ? (
              <View style={styles.rowGap}>
                <AppButton label="Approve" variant="success" style={styles.flex1} disabled={reviewMut.isPending} onPress={() => reviewMut.mutate({ id: asStr(cl.id), status: 'approved' })} />
                <AppButton label="Reject" variant="danger" style={styles.flex1} disabled={reviewMut.isPending} onPress={() => reviewMut.mutate({ id: asStr(cl.id), status: 'rejected' })} />
              </View>
            ) : null}
          </AppCard>
        );
      })}
    </View>
  );
}

// ── 9. Exit 2.0 & Alumni ──────────────────────────────────────────────────────
export function HrExitIntelligencePanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ['hr-exit-intel'], queryFn: () => hrmsApi.getHrExitIntelligenceOverview() });
  const boomMut = useMutation({
    mutationFn: ({ id, boomerangStatus }: { id: string; boomerangStatus: string }) =>
      hrmsApi.updateHrBoomerangStatus(id, boomerangStatus),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['hr-exit-intel'] }),
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Exit 2.0 & Alumni." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const records = Array.isArray(raw.records) ? (raw.records as Record<string, unknown>[]) : [];

  return records.length === 0 ? (
    <EmptyState title="No Exit 2.0 Records" message="Alumni and exit-intelligence profiles appear here." />
  ) : (
    <View style={styles.stack}>
      {records.map((rec, idx) => (
        <AppCard key={asStr(rec.id, `ex-${idx}`)} padding={12} style={styles.card}>
          <View style={styles.rowBetween}>
            <AppText variant="bodySemiBold">{employeeDisplayName(rec)}</AppText>
            <AppBadge label={asStr(rec.boomerangStatus, 'eligible').toUpperCase()} tone="violet" />
          </View>
          <AppText variant="caption" color={theme.textSecondary}>{asStr(rec.exitReason, 'Voluntary')} · Last Day {formatShortDate(rec.lastWorkingDay)}</AppText>
          <AppButton
            label="Mark Boomerang Priority"
            variant="soft"
            onPress={() => boomMut.mutate({ id: asStr(rec.id), boomerangStatus: 'priority' })}
          />
        </AppCard>
      ))}
    </View>
  );
}

// ── 10. Pre-boarding & KYC/BGV ────────────────────────────────────────────────
export function HrPreboardingPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ['hr-preboarding'], queryFn: () => hrmsApi.getHrPreboardingCases() });

  const orderBgvMut = useMutation({
    mutationFn: (id: string) => hrmsApi.orderHrPreboardingBgv(id, 'AuthBridge'),
    onSuccess: () => {
      void notifySuccess();
      showFloatingNotice({
        title: 'BGV Ordered',
        message: 'Background verification request has been submitted.',
        tone: 'success',
      });
      void queryClient.invalidateQueries({ queryKey: ['hr-preboarding'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      showFloatingNotice({
        title: 'BGV Order Failed',
        message: err instanceof Error ? err.message : 'Unable to order BGV.',
        tone: 'danger',
      });
    },
  });

  const convertMut = useMutation({
    mutationFn: (id: string) => hrmsApi.convertHrPreboardingEmployee(id),
    onSuccess: () => {
      void notifySuccess();
      showFloatingNotice({
        title: 'Candidate Converted',
        message: 'Candidate has been converted to an active employee record.',
        tone: 'success',
      });
      void queryClient.invalidateQueries({ queryKey: ['hr-preboarding'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      showFloatingNotice({
        title: 'Conversion Failed',
        message: err instanceof Error ? err.message : 'Unable to convert candidate.',
        tone: 'danger',
      });
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Preboarding Cases." onRetry={() => void q.refetch()} />;

  const list = q.data || [];
  return list.length === 0 ? (
    <EmptyState title="No Active Preboarding Cases" message="Offered candidates entering KYC/BGV appear here." />
  ) : (
    <View style={styles.stack}>
      {list.map((c, idx) => {
        const id = asStr(c.id, `pb-${idx}`);
        const candidateName = asStr(c.candidateName || employeeDisplayName(c), 'Candidate');
        return (
          <AppCard key={id} padding={12} style={styles.card}>
            <View style={styles.rowBetween}>
              <AppText variant="bodySemiBold">{candidateName}</AppText>
              <AppBadge label={asStr(c.status, 'IN_PROGRESS').toUpperCase()} tone={statusTone(c.status)} />
            </View>
            <AppText variant="caption" color={theme.textSecondary}>{asStr(c.email)} · BGV: {asStr(c.bgvStatus, 'Pending')}</AppText>
            <View style={styles.rowGap}>
              <AppButton
                label="Order BGV"
                variant="outline"
                style={styles.flex1}
                disabled={orderBgvMut.isPending}
                onPress={() => {
                  useSheetStore.getState().setConfirmAction({
                    title: 'Order Background Verification',
                    message: `Submit an AuthBridge BGV check for ${candidateName}?`,
                    confirmLabel: 'Order BGV',
                    cancelLabel: 'Cancel',
                    tone: 'primary',
                    icon: 'shield.checkmark',
                    onConfirm: async () => {
                      await orderBgvMut.mutateAsync(id);
                      expoRouter.back();
                    },
                  });
                  expoRouter.push('/sheets/confirm-action' as never);
                }}
              />
              <AppButton
                label="Convert to Staff"
                variant="success"
                style={styles.flex1}
                disabled={convertMut.isPending}
                onPress={() => {
                  useSheetStore.getState().setConfirmAction({
                    title: 'Convert Candidate to Staff',
                    message: `Convert ${candidateName} into an active employee record? This provisions employee onboarding state.`,
                    confirmLabel: 'Convert to Staff',
                    cancelLabel: 'Cancel',
                    tone: 'warning',
                    icon: 'person.2',
                    onConfirm: async () => {
                      await convertMut.mutateAsync(id);
                      expoRouter.back();
                    },
                  });
                  expoRouter.push('/sheets/confirm-action' as never);
                }}
              />
            </View>
          </AppCard>
        );
      })}
    </View>
  );
}

// ── 11. HR Field Operations Monitoring & SOS ──────────────────────────────────
export function HrFieldOpsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'live' | 'sos' | 'devices'>('live');
  const [sosNotesById, setSosNotesById] = useState<Record<string, string>>({});
  const liveQ = useQuery({ queryKey: ['hr-field-live'], queryFn: () => hrmsApi.getHrFieldMonitoringLive(), enabled: tab === 'live' });
  const sosQ = useQuery({
    queryKey: ['hr-field-sos'],
    queryFn: () => hrmsApi.getHrFieldSosAlerts(),
    enabled: tab === 'sos',
    refetchInterval: 15_000,
  });
  const devQ = useQuery({ queryKey: ['hr-field-devices'], queryFn: () => hrmsApi.getHrFieldDevices(), enabled: tab === 'devices' });

  const resolveMut = useMutation({
    mutationFn: (params: { id: string; status: 'acknowledged' | 'resolved' | 'open'; resolutionNotes?: string }) =>
      hrmsApi.resolveHrFieldSos(params.id, {
        status: params.status,
        resolutionNotes: params.resolutionNotes,
      }),
    onSuccess: (_data, vars) => {
      void notifySuccess();
      if (vars.status === 'resolved' || vars.status === 'open') {
        setSosNotesById((prev) => {
          const next = { ...prev };
          delete next[vars.id];
          return next;
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['hr-field-sos'] });
    },
    onError: () => {
      void notifyError();
    },
  });

  const liveAgents = useMemo(() => {
    const raw = (liveQ.data || {}) as Record<string, unknown>;
    return asRecordList(raw, ['cards', 'agents', 'live']);
  }, [liveQ.data]);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        options={[
          { key: 'live', label: 'Live Agents' },
          { key: 'sos', label: 'SOS Alerts' },
          { key: 'devices', label: 'Devices' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'live' ? (
        liveQ.isLoading ? <ApprovalCardSkeleton /> : liveQ.isError ? (
          <ErrorState message="Unable to load live field monitoring." onRetry={() => void liveQ.refetch()} />
        ) : liveAgents.length === 0 ? (
          <EmptyState title="No Active Field Agents" message="Field visit check-ins and GPS breadcrumbs appear here." />
        ) : (
          <GroupedSection header={`Live Field Agents (${liveAgents.length})`}>
            {liveAgents.map((a, idx) => (
              <GroupedRow
                key={asStr(a.employeeId || a.id, `fa-${idx}`)}
                icon="mappin.and.ellipse"
                iconBg={theme.bgBrandSoft}
                iconColor={theme.brandPrimary}
                title={asStr(a.name) || employeeDisplayName(a)}
                subtitle={`${asStr(a.address || a.siteName || a.locationLabel || a.department, 'In Field')} · ${formatShortDate(a.lastSeenAt || a.lastPingAt)}`}
                isLast={idx === liveAgents.length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : tab === 'sos' ? (
        sosQ.isLoading ? <ApprovalCardSkeleton /> : sosQ.isError ? (
          <ErrorState message="Unable to load SOS alerts." onRetry={() => void sosQ.refetch()} />
        ) : (sosQ.data || []).length === 0 ? (
          <EmptyState title="No SOS Alerts" message="Emergency field SOS alerts will appear here immediately." />
        ) : (
          (sosQ.data || []).map((al, idx) => {
            const alertId = asStr(al.id, `sos-${idx}`);
            const statusStr = asStr(al.status, 'open').toLowerCase();
            const empName = asStr(al.employeeName) || employeeDisplayName(al);
            const empPhone = asStr(al.employeePhone || al.phone);
            const lat = typeof al.latitude === 'number' && Number.isFinite(al.latitude) ? al.latitude : null;
            const lng = typeof al.longitude === 'number' && Number.isFinite(al.longitude) ? al.longitude : null;
            const noteVal = sosNotesById[alertId] ?? asStr(al.resolutionNotes, '');

            return (
              <AppCard key={alertId} padding={14} style={styles.card}>
                <View style={styles.rowBetween}>
                  <AppText variant="bodySemiBold">{empName}</AppText>
                  <AppBadge label={statusStr.toUpperCase()} tone={statusTone(statusStr)} />
                </View>
                <AppText variant="caption" color={theme.textSecondary}>
                  {asStr(al.message || al.address || al.locationLabel, 'SOS Triggered')}
                </AppText>
                {asStr(al.address) ? (
                  <AppText variant="micro" color={theme.textMuted}>
                    Location: {asStr(al.address)}
                  </AppText>
                ) : null}

                {/* GPS Map & Direct Call CTAs */}
                {lat !== null && lng !== null || empPhone ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {lat !== null && lng !== null ? (
                      <AppButton
                        label="Open GPS Map"
                        variant="outline"
                        style={{ flex: 1, minHeight: 44 }}
                        onPress={() => {
                          const mapUrl = `https://maps.google.com/?q=${encodeURIComponent(`${lat},${lng}`)}`;
                          void Linking.openURL(mapUrl).catch(() => {});
                        }}
                      />
                    ) : null}
                    {empPhone ? (
                      <AppButton
                        label="Call Employee"
                        variant="soft"
                        style={{ flex: 1, minHeight: 44 }}
                        onPress={() => {
                          void Linking.openURL(`tel:${encodeURIComponent(empPhone)}`).catch(() => {});
                        }}
                      />
                    ) : null}
                  </View>
                ) : null}

                {statusStr !== 'resolved' ? (
                  <>
                    <TextInput
                      value={noteVal}
                      onChangeText={(txt) =>
                        setSosNotesById((prev) => ({ ...prev, [alertId]: txt }))
                      }
                      placeholder="Add resolution / dispatch notes..."
                      placeholderTextColor={theme.textMuted}
                      style={{
                        minHeight: 44,
                        borderRadius: Radius.md,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: theme.border,
                        backgroundColor: theme.bgCanvas,
                        color: theme.textPrimary,
                        paddingHorizontal: 12,
                        fontSize: 16,
                      }}
                    />
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {statusStr === 'open' ? (
                        <AppButton
                          label="Acknowledge"
                          variant="outline"
                          style={{ flex: 1, minHeight: 44 }}
                          disabled={resolveMut.isPending}
                          onPress={() =>
                            resolveMut.mutate({
                              id: alertId,
                              status: 'acknowledged',
                              resolutionNotes: noteVal.trim() || undefined,
                            })
                          }
                        />
                      ) : null}
                      <AppButton
                        label="Resolve SOS"
                        variant="danger"
                        style={{ flex: 1, minHeight: 44 }}
                        disabled={resolveMut.isPending}
                        onPress={() =>
                          resolveMut.mutate({
                            id: alertId,
                            status: 'resolved',
                            resolutionNotes: noteVal.trim() || undefined,
                          })
                        }
                      />
                    </View>
                  </>
                ) : (
                  <View style={{ gap: 8 }}>
                    {asStr(al.resolutionNotes) ? (
                      <AppText variant="micro" color={theme.textSecondary}>
                        Notes: {asStr(al.resolutionNotes)}
                      </AppText>
                    ) : null}
                    <AppButton
                      label="Reopen SOS"
                      variant="outline"
                      style={{ minHeight: 44 }}
                      disabled={resolveMut.isPending}
                      onPress={() =>
                        resolveMut.mutate({
                          id: alertId,
                          status: 'open',
                        })
                      }
                    />
                  </View>
                )}
              </AppCard>
            );
          })
        )
      ) : devQ.isLoading ? (
        <ApprovalCardSkeleton />
      ) : devQ.isError ? (
        <ErrorState message="Unable to load registered devices." onRetry={() => void devQ.refetch()} />
      ) : (devQ.data || []).length === 0 ? (
        <EmptyState title="No Bound Field Devices" message="Registered employee devices appear here." />
      ) : (
        <GroupedSection header="Registered Field Devices">
          {(devQ.data || []).map((d, idx) => (
            <GroupedRow
              key={asStr(d.id, `fd-${idx}`)}
              icon="phone"
              iconBg={theme.bgInfoSoft}
              iconColor={theme.accentInfo}
              title={asStr(d.deviceName || d.model, 'Mobile Device')}
              subtitle={`${employeeDisplayName(d)} · ${asStr(d.status, 'active')}`}
              isLast={idx === (devQ.data || []).length - 1}
            />
          ))}
        </GroupedSection>
      )}
    </View>
  );
}

// ── 12. Plant Operations ──────────────────────────────────────────────────────
export function HrPlantOpsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [visitorName, setVisitorName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [purpose, setPurpose] = useState('');
  const [checkinError, setCheckinError] = useState<string | null>(null);

  const q = useQuery({ queryKey: ['hr-plant-ops'], queryFn: () => hrmsApi.getHrPlantOpsOverview() });
  const checkinMut = useMutation({
    mutationFn: () => {
      const cleanName = visitorName.trim();
      const cleanPhone = phone.trim();
      const cleanPurpose = purpose.trim();
      if (!cleanName || !cleanPhone || !cleanPurpose) {
        throw new Error('Visitor name, phone number, and purpose of visit are required.');
      }
      return hrmsApi.checkinHrVisitor({
        visitorName: cleanName,
        companyName: companyName.trim() || undefined,
        phone: cleanPhone,
        purpose: cleanPurpose,
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      setVisitorName('');
      setCompanyName('');
      setPhone('');
      setPurpose('');
      setCheckinError(null);
      await queryClient.invalidateQueries({ queryKey: ['hr-plant-ops'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setCheckinError(err instanceof Error ? err.message : 'Unable to check in visitor.');
    },
  });
  const checkoutMut = useMutation({
    mutationFn: (id: string) => hrmsApi.checkoutHrVisitor(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['hr-plant-ops'] }),
    onError: (err: unknown) => {
      void notifyError();
      setCheckinError(err instanceof Error ? err.message : 'Unable to check out visitor.');
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Plant Operations." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const visitors = Array.isArray(raw.visitors) ? (raw.visitors as Record<string, unknown>[]) : [];
  const canSubmitVisitor = Boolean(visitorName.trim() && phone.trim() && purpose.trim()) && !checkinMut.isPending;

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">Gate Visitor Check-In</AppText>
        <View style={styles.fieldGroup}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>Visitor Full Name *</AppText>
          <TextInput value={visitorName} onChangeText={setVisitorName} placeholder="Visitor Full Name *" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        </View>
        <View style={styles.fieldGroup}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>Phone Number *</AppText>
          <TextInput value={phone} onChangeText={setPhone} placeholder="Phone Number *" keyboardType="phone-pad" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        </View>
        <View style={styles.fieldGroup}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>Purpose of Visit *</AppText>
          <TextInput value={purpose} onChangeText={setPurpose} placeholder="Purpose of Visit (e.g. Audit, Delivery) *" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        </View>
        <View style={styles.fieldGroup}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>Company / Organization</AppText>
          <TextInput value={companyName} onChangeText={setCompanyName} placeholder="Company / Organization" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        </View>
        {checkinError ? (
          <View
            style={{
              padding: 10,
              borderRadius: Radius.md,
              backgroundColor: theme.bgDangerSoft,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: theme.danger,
            }}
          >
            <AppText variant="captionSemiBold" color={theme.danger}>
              {checkinError}
            </AppText>
          </View>
        ) : null}
        <AppButton
          label={checkinMut.isPending ? 'Checking In...' : 'Check In Visitor'}
          loading={checkinMut.isPending}
          disabled={!canSubmitVisitor}
          onPress={() => checkinMut.mutate()}
        />
      </AppCard>
      {visitors.map((v, idx) => {
        const isCheckedOut = Boolean(v.checkedOutAt || v.checkOutAt || asStr(v.status).toLowerCase() === 'checked_out');
        return (
          <AppCard key={asStr(v.id, `vis-${idx}`)} padding={12} style={styles.card}>
            <View style={styles.rowBetween}>
              <AppText variant="bodySemiBold">{asStr(v.visitorName, 'Visitor')}</AppText>
              <AppBadge label={isCheckedOut ? 'CHECKED OUT' : 'ON SITE'} tone={isCheckedOut ? 'neutral' : 'success'} />
            </View>
            <AppText variant="caption" color={theme.textSecondary}>
              {[asStr(v.companyName, 'Guest'), asStr(v.phone), asStr(v.purpose)].filter(Boolean).join(' · ')}
            </AppText>
            {!isCheckedOut ? (
              <AppButton label="Check Out Visitor" variant="outline" onPress={() => checkoutMut.mutate(asStr(v.id))} />
            ) : null}
          </AppCard>
        );
      })}
    </View>
  );
}

// ── 13. WhatsApp ESS Bot Admin ────────────────────────────────────────────────
export function HrWhatsappBotPanel() {
  const theme = useAppTheme();
  const user = useAppStore((s) => s.user);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [simMessage, setSimMessage] = useState('leave balance');
  const [simReply, setSimReply] = useState<string | null>(null);
  const [simError, setSimError] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['hr-wa-bot'], queryFn: () => hrmsApi.getHrWhatsappBotOverview() });

  const overview = (q.data || {}) as Record<string, unknown>;
  const employees = useMemo(() => asRecordList(overview, ['employees']), [overview]);

  const effectiveEmployeeId = useMemo(() => {
    if (selectedEmployeeId && employees.some((e) => asStr(e.id) === selectedEmployeeId)) {
      return selectedEmployeeId;
    }
    const selfMatch = employees.find(
      (e) =>
        (user?.employeeCode && asStr(e.employeeCode) === user.employeeCode) ||
        (user?.id && asStr(e.userId) === user.id)
    );
    return asStr(selfMatch?.id || employees[0]?.id);
  }, [employees, selectedEmployeeId, user?.employeeCode, user?.id]);

  const simMut = useMutation({
    mutationFn: () => {
      if (!effectiveEmployeeId) {
        throw new Error('Select an employee before running a WhatsApp bot simulation.');
      }
      return hrmsApi.simulateHrWhatsappBot(effectiveEmployeeId, simMessage.trim());
    },
    onSuccess: (res) => {
      void notifySuccess();
      setSimError(null);
      setSimReply(asStr(res.replyText || res.reply || JSON.stringify(res)));
    },
    onError: (err: unknown) => {
      void notifyError();
      setSimReply(null);
      setSimError(err instanceof Error ? err.message : 'Unable to simulate WhatsApp bot command.');
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load WhatsApp ESS Bot." onRetry={() => void q.refetch()} />;

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">WhatsApp ESS Bot Simulator</AppText>
        <View style={styles.fieldGroup}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            Simulate As Employee
          </AppText>
          {employees.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {employees.slice(0, 20).map((emp, idx) => {
                const empId = asStr(emp.id, `wa-emp-${idx}`);
                const active = effectiveEmployeeId === empId;
                return (
                  <Pressable
                    key={empId}
                    onPress={() => setSelectedEmployeeId(empId)}
                    style={[
                      styles.selectorChip,
                      {
                        borderColor: active ? theme.brandPrimary : theme.border,
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurface,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textPrimary}
                    >
                      {employeeDisplayName(emp)}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <AppText variant="caption" color={theme.warning}>
              No active employees available to simulate.
            </AppText>
          )}
        </View>
        <TextInput value={simMessage} onChangeText={setSimMessage} placeholder="Test bot prompt..." placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        <AppButton
          label={simMut.isPending ? 'Running Test...' : 'Run Bot Test'}
          disabled={!effectiveEmployeeId || !simMessage.trim() || simMut.isPending}
          onPress={() => simMut.mutate()}
        />
        {simError ? <AppText variant="caption" color={theme.danger}>{simError}</AppText> : null}
        {simReply ? <AppText variant="body" color={theme.textPrimary}>{simReply}</AppText> : null}
      </AppCard>
    </View>
  );
}

// ── 14. Enterprise Integrations ───────────────────────────────────────────────
export function HrEnterpriseIntegrationsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['hr-ent-integ'], queryFn: () => hrmsApi.getHrEnterpriseIntegrationsOverview() });

  const exportMut = useMutation({
    mutationFn: (exportType: string) => hrmsApi.triggerHrEnterpriseExport(exportType),
    onSuccess: async (_res, exportType) => {
      void notifySuccess();
      setFeedback(`Triggered ${exportType} integration export.`);
      await queryClient.invalidateQueries({ queryKey: ['hr-ent-integ'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback(err instanceof Error ? err.message : 'Unable to trigger integration export.');
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Enterprise Integrations." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const configs = asRecordList(raw, ['integrations', 'configs']);
  const jobs = asRecordList(raw, ['jobs']);

  return (
    <View style={styles.stack}>
      {feedback ? <AppCard padding={10}><AppText variant="caption" color={theme.success}>{feedback}</AppText></AppCard> : null}
      <GroupedSection header={`Enterprise Connectors (${configs.length})`}>
        {configs.map((cf, idx) => (
          <GroupedRow
            key={asStr(cf.integrationKey || cf.key || cf.id, `cf-${idx}`)}
            icon="server"
            iconBg={theme.bgInfoSoft}
            iconColor={theme.accentInfo}
            title={asStr(cf.displayName || cf.name || cf.integrationKey || cf.key, 'Connector')}
            subtitle={`Category: ${asStr(cf.category, 'integration').toUpperCase()} · Status: ${asStr(cf.status, 'sandbox')}`}
            isLast={idx === configs.length - 1}
          />
        ))}
      </GroupedSection>
      <View style={styles.stack}>
        <AppButton
          label="Generate Bank H2H NEFT Batch"
          variant="primary"
          loading={exportMut.isPending}
          onPress={() => exportMut.mutate('bank_h2h_neft')}
        />
        <AppButton
          label="Export TallyPrime Payroll XML"
          variant="soft"
          disabled={exportMut.isPending}
          onPress={() => exportMut.mutate('tally_payroll_xml')}
        />
        <AppButton
          label="Export Zoho Books Journal CSV"
          variant="soft"
          disabled={exportMut.isPending}
          onPress={() => exportMut.mutate('zoho_books_csv')}
        />
        <AppButton
          label="Send ChatOps Approval Test Card"
          variant="outline"
          disabled={exportMut.isPending}
          onPress={() => exportMut.mutate('chatops_test')}
        />
      </View>
      {jobs.length > 0 ? (
        <GroupedSection header={`Recent Export Batches (${jobs.length})`}>
          {jobs.slice(0, 10).map((job, idx, arr) => (
            <GroupedRow
              key={asStr(job.id, `job-${idx}`)}
              icon="doc"
              iconBg={theme.bgSuccessSoft}
              iconColor={theme.success}
              title={asStr(job.exportType || job.integrationKey, 'Export Batch')}
              subtitle={`Period ${asStr(job.periodLabel, 'Current')} · ${asNum(job.recordCount, 0)} records · ${asStr(job.status, 'generated').toUpperCase()}`}
              isLast={idx === arr.length - 1}
            />
          ))}
        </GroupedSection>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  card: { gap: 10 },
  fieldGroup: { gap: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowGap: { flexDirection: 'row', gap: 8 },
  chipRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  selectorChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeTouchTarget: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: { flex: 1 },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, minHeight: 44, fontSize: 16 },
  iconTile: { width: 34, height: 34, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
});
