import React, { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { showFloatingNotice } from '@/store/floating-dock-store';
import * as Clipboard from 'expo-clipboard';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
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
import { pickProofAttachment } from '@/utils/attachment-picker';
import { formatDateLongInTimeZone, formatTimeShort, resolveEffectiveTimeZone } from '@/utils/calendar';
import { downloadAuthenticatedFile } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { isAddonEnabled } from '@/utils/permissions';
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
          <View style={styles.flex1}>
            <AppInput
              label="Hours Worked"
              value={hours}
              onChangeText={setHours}
              placeholder="8"
              keyboardType="decimal-pad"
              returnKeyType="next"
              suffixText="hrs"
            />
          </View>
          <View style={styles.flex1}>
            <AppInput
              label="Tasks Completed"
              value={tasksCompleted}
              onChangeText={setTasksCompleted}
              placeholder="3"
              keyboardType="number-pad"
              returnKeyType="next"
            />
          </View>
        </View>
        <AppInput
          label="Work Summary"
          required
          variant="multiline"
          value={summary}
          onChangeText={setSummary}
          placeholder="Summary of work completed today"
        />
        <AppInput
          label="Blockers / Support Needed"
          value={blockers}
          onChangeText={setBlockers}
          placeholder="Optional"
        />
        <AppInput
          label="Plan for Tomorrow"
          value={planForTomorrow}
          onChangeText={setPlanForTomorrow}
          placeholder="Optional"
          returnKeyType="done"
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
      showFloatingNotice({
        title: 'RSVP Failed',
        message: err instanceof Error ? err.message : 'Unable to save response.',
        tone: 'danger',
      });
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
      showFloatingNotice({
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Could not update task status.',
        tone: 'danger',
      });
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
                        <AppInput
                          value={rsvpNotes[id] ?? ''}
                          onChangeText={(txt) => setRsvpNotes((p) => ({ ...p, [id]: txt }))}
                          placeholder="Optional RSVP note..."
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
  const [tag, setTag] = useState<'general' | 'work' | 'urgent' | 'idea'>('general');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewFilter, setViewFilter] = useState<'active' | 'starred' | 'trash'>('active');

  const notesQuery = useQuery({
    queryKey: ['ess-my-notes'],
    queryFn: () => hrmsApi.getMyNotes(),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: title.trim(),
        content: content.trim(),
        tag,
        priority,
      };
      if (editingId) {
        return hrmsApi.updateMyNote(editingId, payload);
      }
      return hrmsApi.createMyNote(payload);
    },
    onSuccess: async () => {
      void notifySuccess();
      setEditingId(null);
      setTitle('');
      setContent('');
      setTag('general');
      setPriority('medium');
      await queryClient.invalidateQueries({ queryKey: ['ess-my-notes'] });
    },
    onError: () => void notifyError(),
  });

  const patchNoteMutation = useMutation({
    mutationFn: (vars: {
      id: string;
      patch: { isPinned?: boolean; isStarred?: boolean; isTrash?: boolean };
    }) => hrmsApi.updateMyNote(vars.id, vars.patch),
    onSuccess: async () => {
      void impactLight();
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

  const notes = useMemo(() => {
    const all = notesQuery.data || [];
    const filtered = all.filter((n) => {
      const trashed = Boolean(n.isTrash);
      if (viewFilter === 'trash') return trashed;
      if (trashed) return false;
      if (viewFilter === 'starred') return Boolean(n.isStarred);
      return true;
    });
    return [...filtered].sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));
  }, [notesQuery.data, viewFilter]);

  return (
    <View style={styles.stack}>
      <AppCard style={styles.formCard}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="bodySemiBold">{editingId ? 'Edit Note' : 'Quick Note'}</AppText>
          {editingId ? (
            <Pressable
              onPress={() => {
                setEditingId(null);
                setTitle('');
                setContent('');
              }}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}
            >
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>Cancel Edit</AppText>
            </Pressable>
          ) : null}
        </View>
        <AppInput
          label="Note Title"
          required
          value={title}
          onChangeText={setTitle}
          placeholder="Note title"
          returnKeyType="next"
        />
        <AppInput
          label="Content"
          variant="multiline"
          value={content}
          onChangeText={setContent}
          placeholder="Write your notes, meeting minutes, or checklist..."
        />
        <View style={styles.filterPillsRow}>
          {(['general', 'work', 'urgent', 'idea'] as const).map((t) => {
            const active = tag === t;
            return (
              <Pressable
                key={t}
                onPress={() => setTag(t)}
                style={[
                  styles.filterPillChip,
                  {
                    minHeight: 44,
                    justifyContent: 'center',
                    backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                    borderColor: active ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                  #{t}
                </AppText>
              </Pressable>
            );
          })}
          {(['low', 'medium', 'high'] as const).map((pr) => {
            const active = priority === pr;
            return (
              <Pressable
                key={pr}
                onPress={() => setPriority(pr)}
                style={[
                  styles.filterPillChip,
                  {
                    minHeight: 44,
                    justifyContent: 'center',
                    backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                    borderColor: active ? theme.accentInfo : theme.border,
                  },
                ]}
              >
                <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                  {pr.toUpperCase()}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <AppButton
          label={saveMutation.isPending ? 'Saving...' : editingId ? 'Update Note' : 'Save Note'}
          disabled={!title.trim() || saveMutation.isPending}
          onPress={() => saveMutation.mutate()}
        />
      </AppCard>

      <SegmentedControl
        value={viewFilter}
        onChange={setViewFilter}
        options={[
          { key: 'active', label: 'Active' },
          { key: 'starred', label: 'Starred' },
          { key: 'trash', label: 'Trash' },
        ]}
      />

      {notesQuery.isLoading ? (
        <ApprovalCardSkeleton count={3} />
      ) : notesQuery.isError ? (
        <ErrorState message="Unable to load synced notes." onRetry={() => void notesQuery.refetch()} />
      ) : notes.length === 0 ? (
        <EmptyState
          illustration="notes"
          title={viewFilter === 'trash' ? 'Trash Is Empty' : 'No Notes Yet'}
          message={
            viewFilter === 'trash'
              ? 'Deleted notes appear here so you can restore or remove them permanently.'
              : 'Capture work notes and sync them seamlessly with Web ESS.'
          }
        />
      ) : (
        <GroupedSection header={viewFilter === 'trash' ? 'Trashed Notes' : 'Saved Notes'}>
          {notes.map((n, idx) => {
            const id = asStr(n.id);
            const isPinned = Boolean(n.isPinned);
            const isStarred = Boolean(n.isStarred);
            const noteTag = asStr(n.tag, 'general');
            const notePriority = asStr(n.priority, 'medium').toUpperCase();
            return (
              <GroupedRow
                key={id || String(idx)}
                title={`${isPinned ? 'Pinned · ' : ''}${asStr(n.title, 'Untitled Note')}`}
                subtitle={`#${noteTag} · ${notePriority} · ${asStr(n.content, 'No content')}`}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: isPinned ? theme.bgBrandSoft : theme.bgWarningSoft }]}>
                    <DocFileIcon size={20} />
                  </View>
                }
                trailing={
                  id ? (
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      {viewFilter !== 'trash' ? (
                        <>
                          <Pressable
                            accessibilityLabel="Pin note"
                            onPress={() =>
                              patchNoteMutation.mutate({ id, patch: { isPinned: !isPinned } })
                            }
                            style={[styles.miniBtn, { backgroundColor: isPinned ? theme.bgBrandSoft : theme.bgCanvas }]}
                          >
                            <AppSymbol name="pin" filled={isPinned} size={14} color={isPinned ? theme.brandPrimary : theme.textMuted} />
                          </Pressable>
                          <Pressable
                            accessibilityLabel="Star note"
                            onPress={() =>
                              patchNoteMutation.mutate({ id, patch: { isStarred: !isStarred } })
                            }
                            style={[styles.miniBtn, { backgroundColor: isStarred ? theme.bgWarningSoft : theme.bgCanvas }]}
                          >
                            <AppSymbol name={isStarred ? 'star.fill' : 'star'} size={14} color={isStarred ? theme.warning : theme.textMuted} />
                          </Pressable>
                          <Pressable
                            accessibilityLabel="Edit note"
                            onPress={() => {
                              setEditingId(id);
                              setTitle(asStr(n.title));
                              setContent(asStr(n.content));
                              setTag((noteTag as typeof tag) || 'general');
                              setPriority((notePriority.toLowerCase() as typeof priority) || 'medium');
                            }}
                            style={[styles.miniBtn, { backgroundColor: theme.bgInfoSoft }]}
                          >
                            <AppSymbol name="pencil" size={14} color={theme.accentInfo} />
                          </Pressable>
                          <Pressable
                            accessibilityLabel="Move note to trash"
                            onPress={() =>
                              patchNoteMutation.mutate({ id, patch: { isTrash: true } })
                            }
                            style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                          >
                            <AppSymbol name="trash" size={14} color={theme.danger} />
                          </Pressable>
                        </>
                      ) : (
                        <>
                          <Pressable
                            accessibilityLabel="Restore note"
                            onPress={() =>
                              patchNoteMutation.mutate({ id, patch: { isTrash: false } })
                            }
                            style={[styles.miniBtn, { backgroundColor: theme.bgSuccessSoft }]}
                          >
                            <AppSymbol name="arrow.uturn.backward" size={14} color={theme.success} />
                          </Pressable>
                          <Pressable
                            accessibilityLabel="Delete permanently"
                            onPress={() => deleteMutation.mutate(id)}
                            style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                          >
                            <AppSymbol name="xmark" size={14} color={theme.danger} />
                          </Pressable>
                        </>
                      )}
                    </View>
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
  const [driveView, setDriveView] = useState<'my' | 'shared-with-me' | 'starred' | 'trash'>('my');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; name: string }>>([]);
  const [searchText, setSearchText] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [driveBanner, setDriveBanner] = useState<string | null>(null);

  const currentFolder = folderStack[folderStack.length - 1] || null;
  const currentParentId = driveView === 'my' ? (currentFolder?.id || 'root') : undefined;

  const usageQuery = useQuery({
    queryKey: ['ess-files-usage'],
    queryFn: () => hrmsApi.getFilesUsageMe(),
    retry: false,
  });

  const filesQuery = useQuery({
    queryKey: ['ess-my-files', driveView, currentParentId, searchText],
    queryFn: () =>
      hrmsApi.getMyPersonalFiles({
        view: driveView === 'starred' ? 'my' : driveView,
        starred: driveView === 'starred',
        parentId: currentParentId,
        search: searchText,
      }),
  });

  const invalidateDrive = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['ess-my-files'] }),
      queryClient.invalidateQueries({ queryKey: ['ess-files-usage'] }),
    ]);
  };

  const starMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.toggleStarFile(id),
    onSuccess: async () => {
      void impactLight();
      await invalidateDrive();
    },
  });

  const folderMutation = useMutation({
    mutationFn: () => hrmsApi.createFileFolder(newFolderName.trim(), currentFolder?.id || null),
    onSuccess: async () => {
      void notifySuccess();
      setNewFolderName('');
      setDriveBanner('Folder created.');
      await invalidateDrive();
    },
    onError: (err: unknown) => {
      void notifyError();
      setDriveBanner(err instanceof Error ? err.message : 'Unable to create folder.');
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      const picked = await pickProofAttachment();
      if (!picked) return null;
      return hrmsApi.uploadPersonalFile(
        {
          uri: picked.uri || picked.dataUrl,
          name: picked.name || `upload-${Date.now()}`,
          mimeType: picked.mimeType,
          sizeBytes: picked.size,
        },
        currentFolder?.id || null
      );
    },
    onSuccess: async (res) => {
      if (!res) return;
      void notifySuccess();
      setDriveBanner('File uploaded to your workspace drive.');
      await invalidateDrive();
    },
    onError: (err: unknown) => {
      void notifyError();
      setDriveBanner(err instanceof Error ? err.message : 'Upload failed.');
    },
  });

  const renameMutation = useMutation({
    mutationFn: () => hrmsApi.renameFileNode(renameId!, renameValue.trim()),
    onSuccess: async () => {
      void notifySuccess();
      setRenameId(null);
      setRenameValue('');
      setDriveBanner('Item renamed.');
      await invalidateDrive();
    },
    onError: (err: unknown) => setDriveBanner(err instanceof Error ? err.message : 'Rename failed.'),
  });

  const nodeActionMutation = useMutation({
    mutationFn: async (vars: { id: string; kind: 'trash' | 'restore' | 'purge' | 'share' }) => {
      if (vars.kind === 'trash') return hrmsApi.trashFileNode(vars.id);
      if (vars.kind === 'restore') return hrmsApi.restoreFileNode(vars.id);
      if (vars.kind === 'purge') return hrmsApi.purgeFileNode(vars.id);
      return hrmsApi.createFilePublicLink(vars.id);
    },
    onSuccess: async (res, vars) => {
      void notifySuccess();
      if (vars.kind === 'share') {
        const token = asStr(res?.token || (res?.data as Record<string, unknown> | undefined)?.token);
        const shareUrl = asStr(res?.url || (res?.data as Record<string, unknown> | undefined)?.url || token);
        if (shareUrl) {
          await Clipboard.setStringAsync(shareUrl);
          setDriveBanner('Public share link copied to clipboard.');
        } else {
          setDriveBanner('Public share link created.');
        }
      } else {
        setDriveBanner(
          vars.kind === 'trash' ? 'Moved to Trash.' : vars.kind === 'restore' ? 'Restored from Trash.' : 'Deleted permanently.'
        );
      }
      await invalidateDrive();
    },
    onError: (err: unknown) => setDriveBanner(err instanceof Error ? err.message : 'Drive action failed.'),
  });

  const files = filesQuery.data || [];
  const usage = usageQuery.data || {};
  const formattedUsed = asStr(usage.formattedUsed, '');
  const formattedQuota = asStr(usage.formattedQuota, '');
  const percentUsed = asNum(usage.percentUsed, 0);

  return (
    <View style={styles.stack}>
      {formattedUsed && formattedQuota ? (
        <AppCard padding={12} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <AppText variant="captionSemiBold">Drive Storage Quota</AppText>
            <AppText variant="caption" color={theme.textSecondary} tabular>
              {formattedUsed} / {formattedQuota} ({percentUsed}%)
            </AppText>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.bgCanvas, overflow: 'hidden' }}>
            <View
              style={{
                width: `${Math.min(100, Math.max(2, percentUsed))}%`,
                height: '100%',
                backgroundColor: percentUsed > 85 ? theme.danger : theme.brandPrimary,
              }}
            />
          </View>
        </AppCard>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPillsRow}>
        {(
          [
            ['my', 'My Drive'],
            ['shared-with-me', 'Shared With Me'],
            ['starred', 'Starred'],
            ['trash', 'Trash'],
          ] as const
        ).map(([k, lbl]) => {
          const active = driveView === k;
          return (
            <Pressable
              key={k}
              onPress={() => {
                setDriveView(k);
                setFolderStack([]);
              }}
              style={[
                styles.filterPillChip,
                {
                  minHeight: 44,
                  justifyContent: 'center',
                  backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                  borderColor: active ? theme.brandPrimary : theme.border,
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

      <AppCard style={styles.formCard}>
        <AppInput
          variant="search"
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search files & folders..."
          clearable
          onClear={() => setSearchText('')}
        />
        {driveView === 'my' ? (
          <View style={{ gap: 8 }}>
            <View style={styles.rowGap}>
              <View style={styles.flex1}>
                <AppInput
                  value={newFolderName}
                  onChangeText={setNewFolderName}
                  placeholder="New folder name..."
                />
              </View>
              <AppButton
                label={folderMutation.isPending ? '...' : 'New Folder'}
                variant="outline"
                disabled={!newFolderName.trim() || folderMutation.isPending}
                onPress={() => folderMutation.mutate()}
              />
            </View>
            <AppButton
              label={uploadMutation.isPending ? 'Uploading...' : 'Upload File Here'}
              variant="primary"
              loading={uploadMutation.isPending}
              onPress={() => uploadMutation.mutate()}
            />
          </View>
        ) : null}
        {currentFolder && driveView === 'my' ? (
          <Pressable
            onPress={() => setFolderStack((prev) => prev.slice(0, -1))}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
          >
            <AppSymbol name="arrow.left" size={14} color={theme.brandPrimary} />
            <AppText variant="captionSemiBold" color={theme.brandPrimary}>
              Back from /{currentFolder.name}
            </AppText>
          </Pressable>
        ) : null}
        {driveBanner ? (
          <AppText variant="caption" color={theme.brandPrimary}>{driveBanner}</AppText>
        ) : null}
      </AppCard>

      {renameId ? (
        <AppCard style={styles.formCard}>
          <AppText variant="captionSemiBold">Rename Item</AppText>
          <View style={styles.rowGap}>
            <View style={styles.flex1}>
              <AppInput
                value={renameValue}
                onChangeText={setRenameValue}
                placeholder="New name"
              />
            </View>
            <AppButton
              label="Save"
              disabled={!renameValue.trim() || renameMutation.isPending}
              onPress={() => renameMutation.mutate()}
            />
            <AppButton label="Cancel" variant="outline" onPress={() => setRenameId(null)} />
          </View>
        </AppCard>
      ) : null}

      {filesQuery.isLoading ? (
        <ApprovalCardSkeleton count={4} />
      ) : filesQuery.isError ? (
        <ErrorState message="Unable to load personal files." onRetry={() => void filesQuery.refetch()} />
      ) : files.length === 0 ? (
        <EmptyState
          illustration="folder"
          title={driveView === 'trash' ? 'Trash Is Empty' : 'Folder Is Empty'}
          message="Create a folder or upload files directly from this device."
        />
      ) : (
        <GroupedSection header={currentFolder ? `Folder · ${currentFolder.name}` : 'Files & Folders'}>
          {files.map((f, idx) => {
            const id = asStr(f.id);
            const nodeName = asStr(f.name || f.filename, 'File');
            const isFolder = asStr(f.type).toLowerCase() === 'folder';
            const starred = Boolean(f.isStarred || f.starred);
            const canonicalKind = resolveCanonicalFileKind(
              asStr(f.name || f.filename || f.mimeType),
              isFolder
            );
            return (
              <GroupedRow
                key={id || String(idx)}
                title={nodeName}
                subtitle={`${asStr(f.category || f.mimeType, isFolder ? 'Folder' : 'Document')} · ${formatShortDate(asStr(f.updatedAt || f.createdAt))}`}
                onPress={
                  isFolder && id && driveView === 'my'
                    ? () => setFolderStack((prev) => [...prev, { id, name: nodeName }])
                    : !isFolder && id
                      ? () =>
                          void downloadAuthenticatedFile(
                            `/api/v1/files/nodes/${encodeURIComponent(id)}/download`,
                            nodeName
                          )
                      : undefined
                }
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
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      {driveView !== 'trash' ? (
                        <>
                          {!isFolder ? (
                            <Pressable
                              accessibilityLabel="Copy public share link"
                              onPress={() => nodeActionMutation.mutate({ id, kind: 'share' })}
                              style={[styles.miniBtn, { backgroundColor: theme.bgInfoSoft }]}
                            >
                              <AppSymbol name="link" size={14} color={theme.accentInfo} />
                            </Pressable>
                          ) : null}
                          <Pressable
                            accessibilityLabel="Rename item"
                            onPress={() => {
                              setRenameId(id);
                              setRenameValue(nodeName);
                            }}
                            style={[styles.miniBtn, { backgroundColor: theme.bgCanvas }]}
                          >
                            <AppSymbol name="pencil" size={14} color={theme.textSecondary} />
                          </Pressable>
                          <Pressable onPress={() => starMutation.mutate(id)} style={styles.starBtn}>
                            <AppSymbol name={starred ? 'star.fill' : 'star'} size={16} color={starred ? theme.warning : theme.textMuted} />
                          </Pressable>
                          <Pressable
                            accessibilityLabel="Move to trash"
                            onPress={() => nodeActionMutation.mutate({ id, kind: 'trash' })}
                            style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                          >
                            <AppSymbol name="trash" size={14} color={theme.danger} />
                          </Pressable>
                        </>
                      ) : (
                        <>
                          <Pressable
                            accessibilityLabel="Restore item"
                            onPress={() => nodeActionMutation.mutate({ id, kind: 'restore' })}
                            style={[styles.miniBtn, { backgroundColor: theme.bgSuccessSoft }]}
                          >
                            <AppSymbol name="arrow.uturn.backward" size={14} color={theme.success} />
                          </Pressable>
                          <Pressable
                            accessibilityLabel="Purge permanently"
                            onPress={() => nodeActionMutation.mutate({ id, kind: 'purge' })}
                            style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                          >
                            <AppSymbol name="xmark" size={14} color={theme.danger} />
                          </Pressable>
                        </>
                      )}
                    </View>
                  ) : null
                }
                isLast={idx === files.length - 1}
              />
            );
          })}
        </GroupedSection>
      )}
    </View>
  );
}

// ── 5. My Feedback & Suggestions (Web ESS /me/feedback parity) ───────────────
export function EssFeedbackPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const suggestionBoxEntitled = isAddonEnabled(user, 'suggestion-box');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['ess-suggestion-categories'],
    queryFn: () => hrmsApi.getSuggestionBoxCategories(),
    enabled: suggestionBoxEntitled,
  });

  const listQuery = useQuery({
    queryKey: ['ess-my-feedback'],
    queryFn: () => hrmsApi.getMyFeedback(),
    enabled: suggestionBoxEntitled,
  });

  const categories = useMemo(
    () => (categoriesQuery.data || []).filter((c) => c.isActive !== false),
    [categoriesQuery.data]
  );

  const effectiveCategoryId = useMemo(() => {
    if (selectedCategoryId && categories.some((c) => asStr(c.id) === selectedCategoryId)) {
      return selectedCategoryId;
    }
    return asStr(categories[0]?.id);
  }, [categories, selectedCategoryId]);

  const submitMutation = useMutation({
    mutationFn: () => {
      if (!effectiveCategoryId) {
        throw new Error('Please select a suggestion category before submitting.');
      }
      return hrmsApi.submitMyFeedback({
        title: title.trim(),
        description: description.trim(),
        categoryId: effectiveCategoryId,
        isAnonymous,
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      setTitle('');
      setDescription('');
      setSubmitError(null);
      await queryClient.invalidateQueries({ queryKey: ['ess-my-feedback'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit suggestion.');
    },
  });

  const voteMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.voteFeedback(id),
    onSuccess: async () => {
      void impactLight();
      await queryClient.invalidateQueries({ queryKey: ['ess-my-feedback'] });
    },
  });

  if (!suggestionBoxEntitled) {
    return (
      <EmptyState
        illustration="chat"
        title="Suggestion Box Not Enabled"
        message="Ask your workspace administrator to enable the Suggestion Box add-on to share and upvote workplace ideas."
      />
    );
  }

  const items = listQuery.data || [];

  return (
    <View style={styles.stack}>
      <AppCard style={styles.formCard}>
        <AppText variant="bodySemiBold">Share a Workplace Suggestion</AppText>
        <View style={{ gap: 6 }}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            Category *
          </AppText>
          {categoriesQuery.isLoading ? (
            <AppText variant="caption" color={theme.textMuted}>
              Loading categories...
            </AppText>
          ) : categories.length === 0 ? (
            <AppText variant="caption" color={theme.danger}>
              No active suggestion categories configured by HR yet.
            </AppText>
          ) : (
            <View style={styles.filterPillsRow}>
              {categories.map((cat, idx) => {
                const catId = asStr(cat.id);
                const active = catId === effectiveCategoryId;
                return (
                  <Pressable
                    key={catId || String(idx)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      void impactLight();
                      setSelectedCategoryId(catId);
                    }}
                    style={[
                      styles.filterPillChip,
                      {
                        minHeight: 44,
                        justifyContent: 'center',
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.textOnBrand : theme.textPrimary}
                    >
                      {asStr(cat.name, 'General')}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
        <AppInput
          label="Headline"
          required
          value={title}
          onChangeText={setTitle}
          placeholder="Suggestion headline"
          returnKeyType="next"
        />
        <AppInput
          label="Description"
          required
          variant="multiline"
          value={description}
          onChangeText={setDescription}
          placeholder="Describe your idea or improvement..."
        />
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: isAnonymous }}
          onPress={() => {
            void impactLight();
            setIsAnonymous((prev) => !prev);
          }}
          style={{
            minHeight: 44,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <View style={styles.flex1}>
            <AppText variant="bodySemiBold">Submit Anonymously</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Hide your identity from other employees and moderators
            </AppText>
          </View>
          <Switch
            value={isAnonymous}
            onValueChange={setIsAnonymous}
            trackColor={{ false: theme.border, true: theme.brandPrimary }}
          />
        </Pressable>
        {submitError ? (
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
              {submitError}
            </AppText>
          </View>
        ) : null}
        <AppButton
          label={submitMutation.isPending ? 'Submitting...' : 'Submit Suggestion'}
          disabled={!title.trim() || !description.trim() || !effectiveCategoryId || submitMutation.isPending}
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
    height: 46,
    borderWidth: 1,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    fontSize: 16,
  },
  textarea: {
    minHeight: 82,
    borderWidth: 1,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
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
  miniBtn: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  starBtn: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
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
