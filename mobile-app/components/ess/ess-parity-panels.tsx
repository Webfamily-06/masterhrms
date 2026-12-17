import React, { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import {
  CanonicalFileIcon,
  DocFileIcon,
  resolveCanonicalFileKind,
} from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { formatDateLongInTimeZone, formatTimeShort, resolveEffectiveTimeZone } from '@/utils/calendar';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { asNum, asStr, formatShortDate, statusTone, todayIsoDate } from './helpers';

// ── 1. My Daily Work Report (Web ESS /me/attendance/daily-report parity) ─────
export function EssDailyReportPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [hours, setHours] = useState('8');
  const [tasksCompleted, setTasksCompleted] = useState('3');
  const [summary, setSummary] = useState('');
  const [blockers, setBlockers] = useState('');
  const [planForTomorrow, setPlanForTomorrow] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const reportsQuery = useQuery({
    queryKey: ['ess-my-daily-reports'],
    queryFn: () => hrmsApi.getMyDailyReports(),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      hrmsApi.submitMyDailyReport({
        date: todayIsoDate(),
        hours: Number(hours) || 8,
        tasksCompleted: Number(tasksCompleted) || 0,
        summary: summary.trim(),
        blockers: blockers.trim(),
        planForTomorrow: planForTomorrow.trim(),
        status: 'submitted',
      }),
    onSuccess: async () => {
      void notifySuccess();
      setSummary('');
      setBlockers('');
      setPlanForTomorrow('');
      setFeedback('Daily work report submitted successfully.');
      await queryClient.invalidateQueries({ queryKey: ['ess-my-daily-reports'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback(err instanceof Error ? err.message : 'Unable to submit report.');
    },
  });

  return (
    <View style={styles.stack}>
      <AppCard style={styles.formCard}>
        <AppText variant="bodySemiBold">Submit Today&apos;s Daily Work Report</AppText>
        <View style={styles.rowGap}>
          <TextInput
            value={hours}
            onChangeText={setHours}
            placeholder="Hours Worked"
            placeholderTextColor={theme.textMuted}
            keyboardType="decimal-pad"
            returnKeyType="next"
            style={[styles.input, styles.flex1, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
          />
          <TextInput
            value={tasksCompleted}
            onChangeText={setTasksCompleted}
            placeholder="Tasks Completed"
            placeholderTextColor={theme.textMuted}
            keyboardType="number-pad"
            returnKeyType="next"
            style={[styles.input, styles.flex1, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
          />
        </View>
        <TextInput
          value={summary}
          onChangeText={setSummary}
          placeholder="Summary of work completed today *"
          placeholderTextColor={theme.textMuted}
          multiline
          style={[styles.textarea, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
        />
        <TextInput
          value={blockers}
          onChangeText={setBlockers}
          placeholder="Blockers or support needed (optional)"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
        />
        <TextInput
          value={planForTomorrow}
          onChangeText={setPlanForTomorrow}
          placeholder="Plan for tomorrow (optional)"
          placeholderTextColor={theme.textMuted}
          returnKeyType="done"
          style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
        />
        {feedback ? (
          <AppText variant="caption" color={theme.brandPrimary}>
            {feedback}
          </AppText>
        ) : null}
        <AppButton
          label={submitMutation.isPending ? 'Submitting...' : 'Submit Daily Report'}
          disabled={!summary.trim() || submitMutation.isPending}
          onPress={() => submitMutation.mutate()}
        />
      </AppCard>

      {reportsQuery.isLoading ? (
        <ApprovalCardSkeleton count={3} />
      ) : reportsQuery.isError ? (
        <ErrorState message="Unable to load daily work reports." onRetry={() => void reportsQuery.refetch()} />
      ) : (reportsQuery.data || []).length === 0 ? (
        <EmptyState
          illustration="hours-logged"
          title="No Daily Reports Yet"
          message="Submit your end-of-day work summary above to keep your manager updated."
        />
      ) : (
        <GroupedSection header="Recent Daily Reports">
          {(reportsQuery.data || []).map((r, idx) => (
            <GroupedRow
              key={asStr(r.id) || String(idx)}
              title={`${formatShortDate(asStr(r.date))} · ${asNum(r.hours, 0)}h (${asNum(r.tasksCompleted, 0)} tasks)`}
              subtitle={asStr(r.summary, 'Daily report entry')}
              trailing={<AppBadge label={asStr(r.status, 'submitted')} tone={statusTone(asStr(r.status, 'submitted'))} />}
              isLast={idx === (reportsQuery.data || []).length - 1}
            />
          ))}
        </GroupedSection>
      )}
    </View>
  );
}

// ── 2. My Meetings & Action Items (Web ESS /me/meetings parity) ──────────────
export function EssMeetingsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const tenant = useAppStore((s) => s.tenant);
  const [subTab, setSubTab] = useState<'meetings' | 'actions'>('meetings');
  const [filterMode, setFilterMode] = useState<'all' | 'upcoming' | 'awaiting'>('all');
  const [rsvpNotes, setRsvpNotes] = useState<Record<string, string>>({});
  const [upcomingThresholdMs] = useState(() => Date.now() - 3600_000);

  const meetingsQuery = useQuery({
    queryKey: ['ess-my-meetings'],
    queryFn: () => hrmsApi.getMyMeetings(),
  });

  const actionItemsQuery = useQuery({
    queryKey: ['ess-my-action-items'],
    queryFn: () => hrmsApi.getMyMeetingActionItems(),
  });

  const rsvpMutation = useMutation({
    mutationFn: ({
      meetingId,
      rsvpStatus,
      notes,
    }: {
      meetingId: string;
      rsvpStatus: 'accepted' | 'declined' | 'tentative';
      notes?: string;
    }) => hrmsApi.rsvpMyMeeting(meetingId, rsvpStatus, notes),
    onSuccess: async () => {
      await notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-my-meetings'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar-events'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] }),
      ]);
    },
    onError: async (err) => {
      await notifyError();
      Alert.alert('RSVP Failed', err instanceof Error ? err.message : 'Unable to save response.');
    },
  });

  const actionStatusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: 'open' | 'not_started' | 'in_progress' | 'completed';
    }) => hrmsApi.updateMyMeetingActionItem(id, status),
    onSuccess: async () => {
      await notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-my-action-items'] });
    },
    onError: async (err) => {
      await notifyError();
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Could not update task status.');
    },
  });

  const meetings = useMemo(() => {
    const raw = meetingsQuery.data || [];
    return raw.filter((m) => {
      const attendees = Array.isArray(m.attendees) ? (m.attendees as Record<string, unknown>[]) : [];
      const myRsvp = asStr(attendees[0]?.rsvpStatus, 'pending').toLowerCase();
      if (filterMode === 'awaiting') {
        return myRsvp === 'pending' && asStr(m.status).toLowerCase() !== 'cancelled';
      }
      if (filterMode === 'upcoming') {
        const dt = new Date(asStr(m.startTime || m.scheduledAt || m.meetingDate)).getTime();
        return Number.isNaN(dt) || dt >= upcomingThresholdMs;
      }
      return true;
    });
  }, [meetingsQuery.data, filterMode, upcomingThresholdMs]);

  const actionItems = useMemo(() => actionItemsQuery.data || [], [actionItemsQuery.data]);

  if (subTab === 'meetings' && meetingsQuery.isLoading) {
    return <ApprovalCardSkeleton count={3} />;
  }
  if (subTab === 'meetings' && meetingsQuery.isError) {
    return <ErrorState message="Unable to load workspace meetings." onRetry={() => void meetingsQuery.refetch()} />;
  }
  if (subTab === 'actions' && actionItemsQuery.isLoading) {
    return <ApprovalCardSkeleton count={3} />;
  }
  if (subTab === 'actions' && actionItemsQuery.isError) {
    return <ErrorState message="Unable to load meeting action items." onRetry={() => void actionItemsQuery.refetch()} />;
  }

  return (
    <View style={styles.stack}>
      <SegmentedControl
        options={[
          { key: 'meetings', label: 'My Meetings', count: (meetingsQuery.data || []).length },
          { key: 'actions', label: 'Action Items', count: actionItems.length },
        ]}
        value={subTab}
        onChange={setSubTab}
      />

      {subTab === 'meetings' ? (
        <>
          <View style={styles.filterPillsRow}>
            {(['all', 'upcoming', 'awaiting'] as const).map((mode) => {
              const active = filterMode === mode;
              const label =
                mode === 'all' ? 'All' : mode === 'upcoming' ? 'Upcoming' : 'Awaiting RSVP';
              return (
                <Pressable
                  key={mode}
                  onPress={() => {
                    void impactLight();
                    setFilterMode(mode);
                  }}
                  style={[
                    styles.filterPillChip,
                    {
                      backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                      borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                    },
                  ]}
                >
                  <AppText
                    variant="captionSemiBold"
                    color={active ? theme.textOnBrand : theme.textSecondary}
                  >
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {meetings.length === 0 ? (
            <EmptyState
              illustration="appointments"
              title="No Meetings Found"
              message="No meetings match this filter yet."
            />
          ) : (
            <View style={styles.stack}>
              {meetings.map((m, idx) => {
                const id = asStr(m.id, String(idx));
                const org = m.organizer as { firstName?: string; lastName?: string } | undefined;
                const organizerLabel = org
                  ? `${org.firstName || ''} ${org.lastName || ''}`.trim()
                  : asStr(m.organizerName);
                const room = m.room as { name?: string; location?: string } | undefined;
                const attendees = Array.isArray(m.attendees)
                  ? (m.attendees as Record<string, unknown>[])
                  : [];
                const myRsvp = asStr(attendees[0]?.rsvpStatus, 'pending').toLowerCase();
                const meetingUrl = asStr(m.meetingUrl || m.meetingLink).trim();
                const agenda = asStr(m.agenda || m.description).trim();
                const isCancelled = asStr(m.status).toLowerCase() === 'cancelled';

                return (
                  <AppCard key={id} style={styles.meetingDetailCard}>
                    <View style={styles.meetingHeaderRow}>
                      <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                        <AppSymbol name="video.fill" size={18} color={theme.accentInfo} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText variant="cardTitle" numberOfLines={2}>
                          {asStr(m.title || m.subject, 'Meeting')}
                        </AppText>
                        <AppText variant="caption" color={theme.textSecondary}>
                          {(() => {
                            const startVal = asStr(m.startTime || m.scheduledAt || m.meetingDate);
                            const tz = resolveEffectiveTimeZone(asStr(m.timezone) || tenant?.timezone);
                            const formattedDate = formatDateLongInTimeZone(startVal, tz) || formatShortDate(startVal);
                            const formattedTime = formatTimeShort(asStr(m.startTime || m.scheduledAt), tz);
                            return [formattedDate, formattedTime].filter(Boolean).join(' · ');
                          })()}
                          {organizerLabel ? ` · Host: ${organizerLabel}` : ''}
                        </AppText>
                      </View>
                      <AppBadge
                        label={asStr(m.status, 'scheduled').toUpperCase()}
                        tone={statusTone(asStr(m.status, 'scheduled'))}
                      />
                    </View>

                    {room?.name || m.location ? (
                      <AppText variant="caption" color={theme.textSecondary}>
                        Location: {[room?.name, room?.location || asStr(m.location)].filter(Boolean).join(' · ')}
                      </AppText>
                    ) : null}

                    {agenda ? (
                      <AppText variant="caption" color={theme.textMuted} numberOfLines={3}>
                        Agenda: {agenda}
                      </AppText>
                    ) : null}

                    {meetingUrl ? (
                      <View style={[styles.joinReadyBar, { backgroundColor: theme.bgSuccessSoft }]}>
                        <AppText variant="captionSemiBold" color={theme.success} style={{ flex: 1 }}>
                          Live Room Ready
                        </AppText>
                        <AppButton
                          label="Join Meeting"
                          variant="info"
                          onPress={() => void Linking.openURL(meetingUrl)}
                        />
                      </View>
                    ) : (
                      <AppText variant="caption" color={theme.textMuted}>
                        No Conferencing Link Configured
                      </AppText>
                    )}

                    {!isCancelled && attendees.length > 0 ? (
                      <View style={styles.rsvpSection}>
                        <TextInput
                          value={rsvpNotes[id] ?? ''}
                          onChangeText={(txt) => setRsvpNotes((p) => ({ ...p, [id]: txt }))}
                          placeholder="Optional RSVP note..."
                          placeholderTextColor={theme.textMuted}
                          style={[
                            styles.input,
                            {
                              height: 38,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                              backgroundColor: theme.bgCanvas,
                            },
                          ]}
                        />
                        <View style={styles.rsvpBtnRow}>
                          {(['accepted', 'tentative', 'declined'] as const).map((statusOpt) => {
                            const active = myRsvp === statusOpt;
                            const label =
                              statusOpt === 'accepted'
                                ? 'Accept'
                                : statusOpt === 'tentative'
                                  ? 'Maybe'
                                  : 'Decline';
                            return (
                              <Pressable
                                key={statusOpt}
                                disabled={rsvpMutation.isPending}
                                onPress={() =>
                                  rsvpMutation.mutate({
                                    meetingId: id,
                                    rsvpStatus: statusOpt,
                                    notes: rsvpNotes[id],
                                  })
                                }
                                style={[
                                  styles.rsvpPillBtn,
                                  {
                                    backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                                    borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                                  },
                                ]}
                              >
                                <AppText
                                  variant="micro"
                                  color={active ? theme.textOnBrand : theme.textPrimary}
                                >
                                  {label}
                                </AppText>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}
                  </AppCard>
                );
              })}
            </View>
          )}
        </>
      ) : actionItems.length === 0 ? (
        <EmptyState
          illustration="appointments"
          title="No Action Items Assigned"
          message="Meeting follow-ups and action items assigned to you appear here."
        />
      ) : (
        <View style={styles.stack}>
          {actionItems.map((item, idx) => {
            const id = asStr(item.id, `ai-${idx}`);
            const st = asStr(item.status, 'open').toLowerCase();
            const mt = item.meeting as { title?: string } | undefined;
            return (
              <AppCard key={id} style={styles.meetingDetailCard}>
                <View style={styles.meetingHeaderRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="cardTitle">{asStr(item.title || item.description, 'Action Item')}</AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {[mt?.title, item.dueDate ? `Due ${formatShortDate(asStr(item.dueDate))}` : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </AppText>
                  </View>
                  <AppBadge label={st.replace('_', ' ').toUpperCase()} tone={statusTone(st)} />
                </View>

                <View style={styles.rsvpBtnRow}>
                  {(['open', 'in_progress', 'completed'] as const).map((nextStatus) => {
                    const active = st === nextStatus;
                    const label =
                      nextStatus === 'open'
                        ? 'Open'
                        : nextStatus === 'in_progress'
                          ? 'In Progress'
                          : 'Completed';
                    return (
                      <Pressable
                        key={nextStatus}
                        disabled={actionStatusMutation.isPending}
                        onPress={() => actionStatusMutation.mutate({ id, status: nextStatus })}
                        style={[
                          styles.rsvpPillBtn,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                            borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                          },
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={active ? theme.textOnBrand : theme.textPrimary}
                        >
                          {label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </AppCard>
            );
          })}
        </View>
      )}
    </View>
  );
}

// ── 3. My Notes (Web ESS /me/notes parity) ───────────────────────────────────
export function EssNotesPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  const notesQuery = useQuery({
    queryKey: ['ess-my-notes'],
    queryFn: () => hrmsApi.getMyNotes(),
  });

  const createMutation = useMutation({
    mutationFn: () => hrmsApi.createMyNote({ title: title.trim(), content: content.trim(), tag: 'general', priority: 'medium' }),
    onSuccess: async () => {
      void notifySuccess();
      setTitle('');
      setContent('');
      await queryClient.invalidateQueries({ queryKey: ['ess-my-notes'] });
    },
    onError: () => void notifyError(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.deleteMyNote(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-my-notes'] });
    },
  });

  const notes = (notesQuery.data || []).filter((n) => !n.isTrash);

  return (
    <View style={styles.stack}>
      <AppCard style={styles.formCard}>
        <AppText variant="bodySemiBold">Quick Note</AppText>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Note title *"
          placeholderTextColor={theme.textMuted}
          returnKeyType="next"
          style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
        />
        <TextInput
          value={content}
          onChangeText={setContent}
          placeholder="Write your notes, meeting minutes, or checklist..."
          placeholderTextColor={theme.textMuted}
          multiline
          style={[styles.textarea, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
        />
        <AppButton
          label={createMutation.isPending ? 'Saving...' : 'Save Note'}
          disabled={!title.trim() || createMutation.isPending}
          onPress={() => createMutation.mutate()}
        />
      </AppCard>

      {notesQuery.isLoading ? (
        <ApprovalCardSkeleton count={3} />
      ) : notesQuery.isError ? (
        <ErrorState message="Unable to load synced notes." onRetry={() => void notesQuery.refetch()} />
      ) : notes.length === 0 ? (
        <EmptyState illustration="notes" title="No Notes Yet" message="Capture work notes and sync them seamlessly with Web ESS." />
      ) : (
        <GroupedSection header="Saved Notes">
          {notes.map((n, idx) => {
            const id = asStr(n.id);
            return (
              <GroupedRow
                key={id || String(idx)}
                title={asStr(n.title, 'Untitled Note')}
                subtitle={asStr(n.content, 'No content')}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: theme.bgWarningSoft }]}>
                    <DocFileIcon size={20} />
                  </View>
                }
                trailing={
                  id ? (
                    <Pressable
                      onPress={() => {
                        impactLight();
                        deleteMutation.mutate(id);
                      }}
                      style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                    >
                      <AppSymbol name="trash" size={14} color={theme.danger} />
                    </Pressable>
                  ) : null
                }
                isLast={idx === notes.length - 1}
              />
            );
          })}
        </GroupedSection>
      )}
    </View>
  );
}

// ── 4. My Personal Files (Web ESS /me/files parity) ──────────────────────────
export function EssFilesPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const filesQuery = useQuery({
    queryKey: ['ess-my-files'],
    queryFn: () => hrmsApi.getMyPersonalFiles(),
  });

  const starMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.toggleStarFile(id),
    onSuccess: async () => {
      void impactLight();
      await queryClient.invalidateQueries({ queryKey: ['ess-my-files'] });
    },
  });

  if (filesQuery.isLoading) return <ApprovalCardSkeleton count={4} />;
  if (filesQuery.isError) {
    return <ErrorState message="Unable to load personal files." onRetry={() => void filesQuery.refetch()} />;
  }
  const files = filesQuery.data || [];

  if (files.length === 0) {
    return (
      <EmptyState
        illustration="folder"
        title="Your Workspace Drive Is Empty"
        message="Files uploaded or shared with you across MasterHRMS appear here."
      />
    );
  }

  return (
    <GroupedSection header="My Files & Shared Drive">
      {files.map((f, idx) => {
        const id = asStr(f.id);
        const isFolder = asStr(f.type).toLowerCase() === 'folder';
        const starred = Boolean(f.isStarred || f.starred);
        const canonicalKind = resolveCanonicalFileKind(
          asStr(f.name || f.filename || f.mimeType),
          isFolder
        );
        return (
          <GroupedRow
            key={id || String(idx)}
            title={asStr(f.name || f.filename, 'File')}
            subtitle={`${asStr(f.category || f.mimeType, isFolder ? 'Folder' : 'Document')} · ${formatShortDate(asStr(f.updatedAt || f.createdAt))}`}
            leading={
              <View style={[styles.iconTile, { backgroundColor: isFolder ? theme.bgWarningSoft : theme.bgBrandSoft }]}>
                {canonicalKind ? (
                  <CanonicalFileIcon kind={canonicalKind} size={22} />
                ) : (
                  <AppSymbol name="doc" size={18} color={theme.brandPrimary} />
                )}
              </View>
            }
            trailing={
              id ? (
                <Pressable onPress={() => starMutation.mutate(id)} style={styles.starBtn}>
                  <AppSymbol name={starred ? 'star.fill' : 'star'} size={18} color={starred ? theme.warning : theme.textMuted} />
                </Pressable>
              ) : null
            }
            isLast={idx === files.length - 1}
          />
        );
      })}
    </GroupedSection>
  );
}

// ── 5. My Feedback & Suggestions (Web ESS /me/feedback parity) ───────────────
export function EssFeedbackPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const listQuery = useQuery({
    queryKey: ['ess-my-feedback'],
    queryFn: () => hrmsApi.getMyFeedback(),
  });

  const submitMutation = useMutation({
    mutationFn: () => hrmsApi.submitMyFeedback({ title: title.trim(), description: description.trim(), isAnonymous: false }),
    onSuccess: async () => {
      void notifySuccess();
      setTitle('');
      setDescription('');
      await queryClient.invalidateQueries({ queryKey: ['ess-my-feedback'] });
    },
    onError: () => void notifyError(),
  });

  const voteMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.voteFeedback(id),
    onSuccess: async () => {
      void impactLight();
      await queryClient.invalidateQueries({ queryKey: ['ess-my-feedback'] });
    },
  });

  const items = listQuery.data || [];

  return (
    <View style={styles.stack}>
      <AppCard style={styles.formCard}>
        <AppText variant="bodySemiBold">Share a Workplace Suggestion</AppText>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Suggestion headline *"
          placeholderTextColor={theme.textMuted}
          returnKeyType="next"
          style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
        />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Describe your idea or improvement..."
          placeholderTextColor={theme.textMuted}
          multiline
          style={[styles.textarea, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
        />
        <AppButton
          label={submitMutation.isPending ? 'Submitting...' : 'Submit Suggestion'}
          disabled={!title.trim() || !description.trim() || submitMutation.isPending}
          onPress={() => submitMutation.mutate()}
        />
      </AppCard>

      {listQuery.isLoading ? (
        <ApprovalCardSkeleton count={3} />
      ) : items.length === 0 ? (
        <EmptyState
          illustration="chat"
          title="No Suggestions Yet"
          message="Share constructive ideas with HR and upvote suggestions from teammates."
        />
      ) : (
        <GroupedSection header="Suggestion Box">
          {items.map((item, idx) => {
            const id = asStr(item.id);
            const votes = asNum(item.votesCount ?? item.upvotes ?? item.votes, 0);
            return (
              <GroupedRow
                key={id || String(idx)}
                title={asStr(item.title, 'Suggestion')}
                subtitle={asStr(item.description, 'Employee feedback')}
                trailing={
                  id ? (
                    <Pressable
                      onPress={() => voteMutation.mutate(id)}
                      style={[styles.voteBtn, { backgroundColor: theme.bgBrandSoft }]}
                    >
                      <AppSymbol name="star" filled size={13} color={theme.brandPrimary} />
                      <AppText variant="micro" color={theme.brandPrimary}>
                        {votes}
                      </AppText>
                    </Pressable>
                  ) : null
                }
                isLast={idx === items.length - 1}
              />
            );
          })}
        </GroupedSection>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  flex1: { flex: 1 },
  formCard: { padding: 14, gap: 10, borderRadius: Radius.lg, borderCurve: 'continuous' },
  rowGap: { flexDirection: 'row', gap: 10 },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textarea: {
    minHeight: 82,
    borderWidth: 1,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBtn: { padding: 8, borderRadius: Radius.sm, borderCurve: 'continuous' },
  starBtn: { padding: 6 },
  voteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  filterPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterPillChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  meetingDetailCard: {
    padding: 14,
    gap: 8,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
  },
  meetingHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  joinReadyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderRadius: Radius.md,
  },
  rsvpSection: {
    gap: 8,
    marginTop: 4,
  },
  rsvpBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  rsvpPillBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
});
