import React, { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { MobileMeetingAddonSelector } from '@/components/meetings/MobileMeetingAddonSelector';
import { AppText } from '@/components/ui/app-text';
import {
  CanonicalFileIcon,
  ExcelFileIcon,
  resolveCanonicalFileKind,
} from '@/components/ui/file-type-icon';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardInsetSpacer } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { DatePickerField, TimePickerField } from '@/components/ui/picker-fields';
import { ApprovalCardSkeleton, EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getAuthHeaders } from '@/services/api';
import { chatApi } from '@/services/chat-api';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { useChatViewerStore } from '@/store/chat-viewer-store';
import { Radius } from '@/theme/tokens';
import {
  canOverrideSchedulingConflicts,
  type ConflictSummary,
  getDateKeyInTimeZone,
  normalizeCalendarConflicts,
  resolveEffectiveTimeZone,
  zonedWallClockToUtcIso,
} from '@/utils/calendar';
import { notifyError, notifySuccess } from '@/utils/haptics';

type ToolKey =
  | 'poll'
  | 'search'
  | 'starred'
  | 'thread'
  | 'schedule'
  | 'disappearing'
  | 'schedule-meeting'
  | 'export';

const TITLES: Record<ToolKey, string> = {
  poll: 'Create Poll',
  search: 'Global Chat Search',
  starred: 'Starred Messages',
  thread: 'Thread Replies',
  schedule: 'Schedule Message',
  disappearing: 'Disappearing Messages',
  'schedule-meeting': 'Schedule Meeting',
  export: 'Export Conversation',
};

export default function ChatPowerToolsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const userId = user?.id ?? null;
  const orgTimeZone = resolveEffectiveTimeZone(tenant?.timezone);
  const allowConflictOverride = canOverrideSchedulingConflicts(user);
  const params = useLocalSearchParams<{ tool?: string; threadId?: string; messageId?: string }>();

  const [tool, setTool] = useState<ToolKey>((params.tool as ToolKey) || 'search');
  const [activeMessageId, setActiveMessageId] = useState(params.messageId || '');
  const threadId = params.threadId || '';
  const [feedback, setFeedback] = useState<string | null>(null);

  // Poll state
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState(['', '']);
  const [allowMulti, setAllowMulti] = useState(false);
  const [isAnon, setIsAnon] = useState(false);

  // Search state
  const [searchQ, setSearchQ] = useState('');

  // Thread reply state
  const [threadDraft, setThreadDraft] = useState('');

  // Schedule message state
  const [schedText, setSchedText] = useState('');
  const [schedOffsetHrs, setSchedOffsetHrs] = useState(1);

  // Disappearing TTL state
  const [ttl, setTtl] = useState<number | null>(null);

  // Schedule meeting state (unified Calendar Meeting flow)
  const [meetTitle, setMeetTitle] = useState('');
  const [meetDate, setMeetDate] = useState(() => getDateKeyInTimeZone(new Date(), orgTimeZone, false));
  const [meetEndDate, setMeetEndDate] = useState(() => getDateKeyInTimeZone(new Date(), orgTimeZone, false));
  const [meetStart, setMeetStart] = useState('10:00');
  const [meetEnd, setMeetEnd] = useState('11:00');
  const [meetAgenda, setMeetAgenda] = useState('');
  const [meetLocation, setMeetLocation] = useState('');
  const [meetLink, setMeetLink] = useState('');
  const [meetExternalGuests, setMeetExternalGuests] = useState('');
  const [meetRoomId, setMeetRoomId] = useState('');
  const [meetVisibility, setMeetVisibility] = useState<'team' | 'organization' | 'private'>('team');
  const [meetReminderMins, setMeetReminderMins] = useState<number>(15);
  const [meetAttendees, setMeetAttendees] = useState<string[]>([]);
  const [meetConflicts, setMeetConflicts] = useState<ConflictSummary[]>([]);

  const searchQuery = useQuery({
    queryKey: ['chat-global-search', searchQ],
    queryFn: () => chatApi.globalSearch({ q: searchQ.trim() }, userId),
    enabled: tool === 'search' && searchQ.trim().length >= 2,
  });

  const starredQuery = useQuery({
    queryKey: ['chat-starred'],
    queryFn: () => chatApi.getStarredMessages(userId),
    enabled: tool === 'starred',
  });

  const threadQuery = useQuery({
    queryKey: ['chat-thread', activeMessageId],
    queryFn: () => chatApi.getMessageThread(activeMessageId, userId),
    enabled: tool === 'thread' && Boolean(activeMessageId),
  });

  const scheduledQuery = useQuery({
    queryKey: ['chat-scheduled'],
    queryFn: () => chatApi.getScheduledMessages(userId),
    enabled: tool === 'schedule',
  });

  const contactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => chatApi.getContacts(),
    enabled: tool === 'schedule-meeting',
  });

  const roomsQuery = useQuery({
    queryKey: ['calendar-rooms'],
    queryFn: () => hrmsApi.getCalendarRooms(),
    enabled: tool === 'schedule-meeting',
  });

  const pollMutation = useMutation({
    mutationFn: () =>
      chatApi.sendMessage(
        {
          threadId,
          content: pollQ.trim(),
          poll: {
            question: pollQ.trim(),
            options: pollOpts.map((o) => o.trim()).filter(Boolean),
            allowMultiple: allowMulti,
            isAnonymous: isAnon,
          },
        },
        userId
      ),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-messages', threadId] });
      router.back();
    },
    onError: (e) => setFeedback(e instanceof Error ? e.message : 'Unable to create poll.'),
  });

  const replyThreadMutation = useMutation({
    mutationFn: () => chatApi.replyMessageThread(activeMessageId, threadDraft.trim(), userId),
    onSuccess: () => {
      setThreadDraft('');
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-thread', activeMessageId] });
    },
  });

  const scheduleMsgMutation = useMutation({
    mutationFn: () =>
      chatApi.scheduleMessage({
        threadId,
        content: schedText.trim(),
        scheduledFor: new Date(Date.now() + schedOffsetHrs * 3600000).toISOString(),
      }),
    onSuccess: () => {
      setSchedText('');
      setFeedback('Message scheduled.');
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-scheduled'] });
    },
    onError: (e) => setFeedback(e instanceof Error ? e.message : 'Failed to schedule message.'),
  });

  const scheduleMeetingMutation = useMutation<Record<string, unknown>, Error, boolean>({
    mutationFn: (ignoreConflicts = false) => {
      const startIso = zonedWallClockToUtcIso(meetDate, meetStart, orgTimeZone);
      const endIso = zonedWallClockToUtcIso(meetEndDate || meetDate, meetEnd, orgTimeZone);
      if (new Date(startIso).getTime() >= new Date(endIso).getTime()) {
        throw new Error('End date & time must be later than start date & time.');
      }
      return chatApi.scheduleMeeting({
        title: meetTitle.trim(),
        meetingDate: meetDate,
        startDate: startIso,
        endDate: endIso,
        startTime: meetStart,
        endTime: meetEnd,
        timezone: orgTimeZone,
        agenda: meetAgenda.trim() || undefined,
        description: meetAgenda.trim() || undefined,
        location: meetLocation.trim() || undefined,
        meetingLink: meetLink.trim() || undefined,
        roomId: meetRoomId || undefined,
        visibility: meetVisibility,
        attendeeEmployeeIds: meetAttendees,
        reminders:
          meetReminderMins > 0
            ? [{ channel: 'both', minutesBefore: meetReminderMins }]
            : [],
        ignoreConflicts,
      });
    },
    onSuccess: () => {
      void notifySuccess();
      setFeedback(null);
      setMeetConflicts([]);
      void queryClient.invalidateQueries({ queryKey: ['chat-upcoming-meetings'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar-composite-events'] });
      void queryClient.invalidateQueries({ queryKey: ['hr-meetings'] });
      router.back();
    },
    onError: (e) => {
      void notifyError();
      const parsed = normalizeCalendarConflicts(e);
      if (parsed.length > 0) {
        setMeetConflicts(parsed);
        setFeedback('Scheduling conflict detected for attendees or meeting room.');
        return;
      }
      setFeedback(e instanceof Error ? e.message : 'Unable to schedule meeting.');
    },
  });

  const handleExport = async (format: 'xlsx' | 'csv' | 'json') => {
    try {
      const url = chatApi.getExportUrl(threadId, format);
      if (Platform.OS === 'web') {
        await Linking.openURL(url);
        return;
      }
      const headers = await getAuthHeaders();
      const target = new FileSystem.File(FileSystem.Paths.cache, `chat-export-${Date.now()}.${format}`);
      const downloaded = await FileSystem.File.downloadFileAsync(url, target, { headers });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(downloaded.uri);
      }
      void notifySuccess();
      setFeedback(`Exported .${format} transcript.`);
    } catch (e) {
      void notifyError();
      setFeedback(e instanceof Error ? e.message : 'Export failed.');
    }
  };

  return (
    <View
      style={[
        styles.safe,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      {Platform.OS !== 'ios' ? <LiquidGlassBackdrop /> : null}
      <Stack.Screen options={{ title: TITLES[tool] || 'Chat Tools' }} />
      <HeaderToolbar
        placement="left"
        items={[
          { key: 'close', icon: 'xmark', accessibilityLabel: 'Close', onPress: () => router.back() },
        ]}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {feedback ? (
          <View style={[styles.banner, { backgroundColor: theme.bgBrandSoft }]}>
            <AppText variant="micro" color={theme.brandPrimary}>{feedback}</AppText>
          </View>
        ) : null}

        {/* 1. CREATE POLL */}
        {tool === 'poll' ? (
          <View style={styles.stack}>
            <TextInput
              value={pollQ}
              onChangeText={setPollQ}
              placeholder="Ask a question..."
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {pollOpts.map((opt, idx) => (
              <View key={idx} style={styles.rowGap}>
                <TextInput
                  value={opt}
                  onChangeText={(v) => setPollOpts((prev) => prev.map((x, i) => (i === idx ? v : x)))}
                  placeholder={`Option ${idx + 1}`}
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, styles.flex, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
                />
                {pollOpts.length > 2 ? (
                  <Pressable onPress={() => setPollOpts((p) => p.filter((_, i) => i !== idx))}>
                    <AppSymbol name="xmark.circle.fill" size={20} color={theme.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            ))}
            {pollOpts.length < 6 ? (
              <Pressable onPress={() => setPollOpts((p) => [...p, ''])} style={styles.linkBtn}>
                <AppSymbol name="plus.circle.fill" size={16} color={theme.brandPrimary} />
                <AppText variant="micro" color={theme.brandPrimary}>Add Option</AppText>
              </Pressable>
            ) : null}
            <View style={[styles.switchRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
              <AppText variant="body" style={styles.flex}>Allow Multiple Answers</AppText>
              <Switch value={allowMulti} onValueChange={setAllowMulti} />
            </View>
            <View style={[styles.switchRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
              <AppText variant="body" style={styles.flex}>Anonymous Voting</AppText>
              <Switch value={isAnon} onValueChange={setIsAnon} />
            </View>
            <Pressable
              disabled={!pollQ.trim() || pollOpts.filter((o) => o.trim()).length < 2 || pollMutation.isPending}
              onPress={() => pollMutation.mutate()}
              style={[styles.primaryBtn, { backgroundColor: theme.brandPrimary }]}
            >
              <AppText variant="captionSemiBold" color={theme.textOnBrand}>
                {pollMutation.isPending ? 'Creating...' : 'Send Poll'}
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {/* 2. GLOBAL SEARCH (Messages & Files WITH Employee Avatars) */}
        {tool === 'search' ? (
          <View style={styles.stack}>
            <TextInput
              value={searchQ}
              onChangeText={setSearchQ}
              placeholder="Search across all messages & files..."
              placeholderTextColor={theme.textMuted}
              autoFocus
              style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {searchQuery.isLoading ? <EmployeeRowSkeleton count={3} /> : null}
            {searchQuery.isError ? (
              <ErrorState
                message="Unable to search chat messages and files."
                onRetry={() => void searchQuery.refetch()}
              />
            ) : null}
            {(searchQuery.data?.messages || []).map((m) => (
              <Pressable
                key={m.id}
                onPress={() =>
                  router.replace({ pathname: '/chat/[threadId]' as never, params: { threadId: m.threadId } })
                }
                style={[styles.cardRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
              >
                <UserAvatar name={m.senderName || 'Member'} avatarUrl={m.senderAvatar} size={38} />
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold">{m.senderName || 'Colleague'}</AppText>
                  <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>{m.content}</AppText>
                </View>
              </Pressable>
            ))}
            {(searchQuery.data?.files || []).map((f, fIdx, allFiles) => (
              <Pressable
                key={f.id}
                onPress={() => {
                  useChatViewerStore.getState().openGallery({
                    threadId: f.threadId || '',
                    items: allFiles.map((file, idx) => ({
                      key: `${file.messageId || file.id}:${idx}`,
                      messageId: file.messageId || '',
                      attachmentIndex: 0,
                      attachment: {
                        id: file.id,
                        name: file.name,
                        url: file.url,
                        signedPreviewUrl: file.url,
                        signedDownloadUrl: file.url,
                        mimeType: file.mimeType,
                        size: file.size,
                        category: file.mimeType.startsWith('image/')
                          ? 'image'
                          : file.mimeType.startsWith('video/')
                            ? 'video'
                            : 'document',
                      },
                      senderName: file.senderName,
                      senderAvatar: file.senderAvatar,
                      createdAt: file.createdAt,
                      mine: false,
                      canDeleteEveryone: false,
                      reactions: [],
                    })),
                    initialIndex: fIdx,
                  });
                  router.push('/chat/attachment-viewer' as never);
                }}
                style={[styles.cardRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
              >
                <UserAvatar name={f.senderName} avatarUrl={f.senderAvatar} size={38} />
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold" numberOfLines={1}>{f.name}</AppText>
                  <AppText variant="micro" color={theme.textMuted}>{`Shared by ${f.senderName}`}</AppText>
                </View>
                {(() => {
                  const fileKind = resolveCanonicalFileKind(f.name || f.mimeType);
                  return fileKind ? (
                    <CanonicalFileIcon kind={fileKind} size={22} />
                  ) : (
                    <AppSymbol name="doc" size={18} color={theme.brandPrimary} />
                  );
                })()}
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* 3. STARRED MESSAGES */}
        {tool === 'starred' ? (
          starredQuery.isLoading ? (
            <ApprovalCardSkeleton count={3} />
          ) : starredQuery.isError ? (
            <ErrorState
              message="Unable to load starred messages."
              onRetry={() => void starredQuery.refetch()}
            />
          ) : (starredQuery.data || []).length === 0 ? (
            <EmptyState title="No Starred Messages" message="Long-press any message and tap Star to bookmark it here." />
          ) : (
            <View style={styles.stack}>
              {(starredQuery.data || []).map((m) => (
                <View key={m.id} style={[styles.cardCol, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                  <View style={styles.rowGap}>
                    <UserAvatar name={m.senderName || 'Member'} avatarUrl={m.senderAvatar} size={34} />
                    <AppText variant="captionSemiBold" style={styles.flex}>{m.senderName}</AppText>
                    <Pressable
                      onPress={async () => {
                        await chatApi.toggleStarMessage(m.id);
                        void queryClient.invalidateQueries({ queryKey: ['chat-starred'] });
                      }}
                    >
                      <AppSymbol name="star.fill" size={16} color={theme.warning} />
                    </Pressable>
                  </View>
                  <AppText variant="body">{m.content || 'Attachment'}</AppText>
                  <Pressable
                    onPress={() => {
                      setActiveMessageId(m.id);
                      setTool('thread');
                    }}
                  >
                    <AppText variant="micro" color={theme.brandPrimary}>Open Thread Replies →</AppText>
                  </Pressable>
                </View>
              ))}
            </View>
          )
        ) : null}

        {/* 4. THREAD REPLIES */}
        {tool === 'thread' ? (
          <View style={styles.stack}>
            {threadQuery.data?.root ? (
              <View style={[styles.cardCol, { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary }]}>
                <View style={styles.rowGap}>
                  <UserAvatar name={threadQuery.data.root.senderName} avatarUrl={threadQuery.data.root.senderAvatar} size={32} />
                  <AppText variant="captionSemiBold">{threadQuery.data.root.senderName}</AppText>
                </View>
                <AppText variant="body">{threadQuery.data.root.content}</AppText>
              </View>
            ) : null}
            {(threadQuery.data?.replies || []).map((r) => (
              <View key={r.id} style={[styles.cardRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                <UserAvatar name={r.senderName} avatarUrl={r.senderAvatar} size={32} />
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold">{r.senderName}</AppText>
                  <AppText variant="body">{r.content}</AppText>
                </View>
              </View>
            ))}
            <View style={styles.rowGap}>
              <TextInput
                value={threadDraft}
                onChangeText={setThreadDraft}
                placeholder="Reply in thread..."
                placeholderTextColor={theme.textMuted}
                style={[styles.input, styles.flex, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <Pressable
                disabled={!threadDraft.trim() || replyThreadMutation.isPending}
                onPress={() => replyThreadMutation.mutate()}
                style={[styles.sendPill, { backgroundColor: theme.brandPrimary }]}
              >
                <AppSymbol name="paperplane.fill" size={16} color={theme.textOnBrand} />
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* 5. SCHEDULE MESSAGE */}
        {tool === 'schedule' ? (
          <View style={styles.stack}>
            <TextInput
              value={schedText}
              onChangeText={setSchedText}
              placeholder="Write scheduled message..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.input, styles.multiline, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <View style={styles.chipsRow}>
              {[
                [1, '+1 Hour'],
                [3, '+3 Hours'],
                [24, 'Tomorrow'],
              ].map(([hrs, lbl]) => {
                const active = schedOffsetHrs === hrs;
                return (
                  <Pressable
                    key={String(hrs)}
                    onPress={() => setSchedOffsetHrs(Number(hrs))}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {String(lbl)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              disabled={!schedText.trim() || scheduleMsgMutation.isPending}
              onPress={() => scheduleMsgMutation.mutate()}
              style={[styles.primaryBtn, { backgroundColor: theme.brandPrimary }]}
            >
              <AppText variant="captionSemiBold" color={theme.textOnBrand}>Schedule Message</AppText>
            </Pressable>

            <AppText variant="micro" color={theme.textMuted}>PENDING SCHEDULED</AppText>
            {(scheduledQuery.data || []).map((m) => (
              <View key={m.id} style={[styles.cardRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                <View style={styles.flex}>
                  <AppText variant="body">{m.content}</AppText>
                  <AppText variant="micro" color={theme.textMuted}>
                    {m.scheduledFor ? new Date(m.scheduledFor).toLocaleString() : 'Scheduled'}
                  </AppText>
                </View>
                <Pressable
                  onPress={async () => {
                    await chatApi.cancelScheduledMessage(m.id);
                    void queryClient.invalidateQueries({ queryKey: ['chat-scheduled'] });
                  }}
                >
                  <AppSymbol name="trash" size={16} color={theme.danger} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {/* 6. DISAPPEARING MESSAGES */}
        {tool === 'disappearing' ? (
          <View style={styles.stack}>
            {[
              { label: 'Off', val: null },
              { label: '1 Hour', val: 3600 },
              { label: '24 Hours', val: 86400 },
              { label: '7 Days', val: 604800 },
              { label: '30 Days', val: 2592000 },
            ].map((opt) => (
              <Pressable
                key={opt.label}
                onPress={async () => {
                  setTtl(opt.val);
                  await chatApi.setDisappearingTtl(threadId, opt.val);
                  void notifySuccess();
                  setFeedback(`Disappearing timer set to ${opt.label}.`);
                }}
                style={[styles.cardRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
              >
                <AppText variant="body" style={styles.flex}>{opt.label}</AppText>
                <AppSymbol
                  name={ttl === opt.val ? 'checkmark.circle.fill' : 'circle'}
                  size={20}
                  color={ttl === opt.val ? theme.brandPrimary : theme.textMuted}
                />
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* 7. SCHEDULE MEETING */}
        {tool === 'schedule-meeting' ? (
          <View style={styles.stack}>
            <TextInput
              testID="meeting-title-input"
              value={meetTitle}
              onChangeText={setMeetTitle}
              placeholder="Meeting title *"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <View style={styles.rowGap}>
              <DatePickerField
                testID="meeting-date-picker"
                label="Start Date"
                value={meetDate}
                onChange={(nextVal) => {
                  setMeetDate(nextVal);
                  if (!meetEndDate || meetEndDate < nextVal) setMeetEndDate(nextVal);
                  setMeetConflicts([]);
                }}
                style={styles.flex}
              />
              <DatePickerField
                testID="meeting-end-date-picker"
                label="End Date"
                value={meetEndDate}
                onChange={(nextVal) => {
                  setMeetEndDate(nextVal);
                  setMeetConflicts([]);
                }}
                style={styles.flex}
              />
            </View>
            <View style={styles.rowGap}>
              <TimePickerField
                testID="meeting-start-time-picker"
                label="Start Time (12h)"
                value={meetStart}
                onChange={(v) => {
                  setMeetStart(v);
                  setMeetConflicts([]);
                }}
                style={styles.flex}
              />
              <TimePickerField
                testID="meeting-end-time-picker"
                label="End Time (12h)"
                value={meetEnd}
                onChange={(v) => {
                  setMeetEnd(v);
                  setMeetConflicts([]);
                }}
                style={styles.flex}
              />
            </View>
            <View style={[styles.cardRow, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle }]}>
              <AppSymbol name="globe" size={16} color={theme.brandPrimary} />
              <AppText variant="caption" color={theme.textSecondary} style={styles.flex}>
                Organization Timezone
              </AppText>
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                {orgTimeZone}
              </AppText>
            </View>
            <TextInput
              value={meetLocation}
              onChangeText={setMeetLocation}
              placeholder="Location (e.g. Boardroom or Remote)"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <MobileMeetingAddonSelector
              title={meetTitle || 'Chat Team Sync'}
              startIso={zonedWallClockToUtcIso(meetDate, meetStart, orgTimeZone)}
              durationMinutes={60}
              meetingLink={meetLink}
              onMeetingLinkChange={setMeetLink}
              externalGuests={meetExternalGuests}
              onExternalGuestsChange={setMeetExternalGuests}
              sourceModule="chat"
            />
            {(roomsQuery.data || []).length > 0 ? (
              <>
                <AppText variant="micro" color={theme.textMuted}>MEETING ROOM</AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                  <Pressable
                    onPress={() => {
                      setMeetRoomId('');
                      setMeetConflicts([]);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: !meetRoomId ? theme.bgBrandSoft : theme.bgSurface,
                        borderColor: !meetRoomId ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="caption" color={!meetRoomId ? theme.brandPrimary : theme.textSecondary}>
                      Virtual Only
                    </AppText>
                  </Pressable>
                  {(roomsQuery.data || []).map((room) => {
                    const selected = meetRoomId === room.id;
                    return (
                      <Pressable
                        key={room.id}
                        onPress={() => {
                          setMeetRoomId(room.id);
                          setMeetConflicts([]);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected ? theme.bgBrandSoft : theme.bgSurface,
                            borderColor: selected ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="caption" color={selected ? theme.brandPrimary : theme.textSecondary}>
                          {room.name}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}
            <AppText variant="micro" color={theme.textMuted}>VISIBILITY & REMINDER</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {(['team', 'organization', 'private'] as const).map((vis) => {
                const active = meetVisibility === vis;
                return (
                  <Pressable
                    key={vis}
                    onPress={() => setMeetVisibility(vis)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="caption" color={active ? theme.brandPrimary : theme.textSecondary}>
                      {vis.charAt(0).toUpperCase() + vis.slice(1)}
                    </AppText>
                  </Pressable>
                );
              })}
              {[15, 30, 0].map((mins) => {
                const active = meetReminderMins === mins;
                return (
                  <Pressable
                    key={`rem-${mins}`}
                    onPress={() => setMeetReminderMins(mins)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="caption" color={active ? theme.brandPrimary : theme.textSecondary}>
                      {mins > 0 ? `${mins}m alert` : 'No alert'}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
            <TextInput
              value={meetAgenda}
              onChangeText={setMeetAgenda}
              placeholder="Agenda / Description (optional)"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              returnKeyType="done"
              style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <AppText variant="micro" color={theme.textMuted}>
              ATTENDEES ({meetAttendees.length} SELECTED)
            </AppText>
            {(contactsQuery.data || []).slice(0, 20).map((c) => {
              const idKey = c.employeeId || c.userId;
              const picked = meetAttendees.includes(idKey);
              return (
                <Pressable
                  key={c.userId}
                  onPress={() => {
                    setMeetConflicts([]);
                    setMeetAttendees((prev) =>
                      prev.includes(idKey) ? prev.filter((x) => x !== idKey) : [...prev, idKey]
                    );
                  }}
                  style={[styles.cardRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
                >
                  <UserAvatar name={c.name} avatarUrl={c.avatarUrl} size={34} />
                  <AppText variant="body" style={styles.flex}>{c.name}</AppText>
                  <AppSymbol name={picked ? 'checkmark.circle.fill' : 'circle'} size={19} color={picked ? theme.brandPrimary : theme.textMuted} />
                </Pressable>
              );
            })}
            {meetConflicts.length > 0 ? (
              <View style={[styles.cardCol, { backgroundColor: theme.bgWarningSoft, borderColor: theme.warning }]}>
                <AppText variant="captionSemiBold" color={theme.warning}>
                  Scheduling Conflict Detected
                </AppText>
                {meetConflicts.slice(0, 3).map((cf, idx) => (
                  <AppText key={`cf-${idx}`} variant="caption" color={theme.textSecondary}>
                    • {cf.title || 'Existing schedule'}
                    {cf.reason ? ` (${cf.reason})` : ''}
                  </AppText>
                ))}
                {allowConflictOverride ? (
                  <AppButton
                    label="Schedule Anyway"
                    variant="outline"
                    loading={scheduleMeetingMutation.isPending}
                    onPress={() => scheduleMeetingMutation.mutate(true)}
                  />
                ) : null}
              </View>
            ) : null}
            <AppButton
              testID="schedule-meeting-submit-btn"
              label={scheduleMeetingMutation.isPending ? 'Scheduling...' : 'Schedule Calendar Meeting'}
              variant="primary"
              loading={scheduleMeetingMutation.isPending}
              disabled={!meetTitle.trim() || !meetDate}
              onPress={() => scheduleMeetingMutation.mutate(false)}
            />
          </View>
        ) : null}

        {/* 8. EXPORT TRANSCRIPT */}
        {tool === 'export' ? (
          <View style={styles.stack}>
            {(
              [
                ['xlsx', 'Excel Workbook (.xlsx)'],
                ['csv', 'Comma Separated (.csv)'],
                ['json', 'Structured JSON (.json)'],
              ] as const
            ).map(([fmt, lbl]) => {
              const isSpreadsheet = fmt === 'xlsx' || fmt === 'csv';
              return (
                <Pressable
                  key={fmt}
                  onPress={() => void handleExport(fmt)}
                  style={[styles.cardRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
                >
                  {isSpreadsheet ? (
                    <ExcelFileIcon size={22} />
                  ) : (
                    <AppSymbol name="arrow.down.circle" size={20} color={theme.brandPrimary} />
                  )}
                  <AppText variant="body" style={styles.flex}>{lbl}</AppText>
                  <AppSymbol
                    name={isSpreadsheet ? 'chevron.right' : 'square.and.arrow.up'}
                    size={16}
                    color={theme.textMuted}
                  />
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <KeyboardInsetSpacer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, gap: 12, paddingBottom: 40 },
  stack: { gap: 10 },
  banner: { padding: 10, borderRadius: Radius.md },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  multiline: { height: 96, textAlignVertical: 'top', paddingTop: 10 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  primaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: Radius.md,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardCol: {
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  sendPill: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsRow: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
