import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, MessageSquare, Search, Send, Users } from 'lucide-react-native';
import { AppText } from '@/components/ui/app-text';
import { AppCard } from '@/components/ui/app-card';
import { AppBadge } from '@/components/ui/badge';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

interface ChatThread {
  id: string;
  name: string;
  role: string;
  lastMessage: string;
  time: string;
  unread: number;
  online: boolean;
  type: 'direct' | 'group' | 'channel';
}

interface ChatMessage {
  id: string;
  text: string;
  mine: boolean;
  senderName: string;
  time: string;
}

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function formatShortTime(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function normalizeThread(row: Record<string, unknown>, idx: number): ChatThread {
  const id = asStr(row.threadId) || asStr(row.id) || asStr(row._id) || `thread-${idx}`;
  const rawType = asStr(row.type || row.kind).toLowerCase();
  const type: ChatThread['type'] = rawType === 'group' || rawType === 'channel' ? (rawType as 'group' | 'channel') : 'direct';
  const unreadRaw = typeof row.unreadCount === 'number' ? row.unreadCount : typeof row.unread === 'number' ? row.unread : 0;
  return {
    id,
    name: asStr(row.name) || asStr(row.title) || asStr(row.participantName, 'Team Conversation'),
    role: asStr(row.role) || asStr(row.department, type === 'direct' ? 'Colleague' : 'Group Channel'),
    lastMessage: asStr(row.lastMessage) || asStr(row.preview, 'No messages yet'),
    time: formatShortTime(row.lastMessageTime || row.lastMessageAt || row.updatedAt || row.time),
    unread: unreadRaw,
    online: Boolean(row.online || row.isOnline),
    type,
  };
}

function normalizeMessage(row: Record<string, unknown>, myUserId: string | null, idx: number): ChatMessage {
  const senderId = asStr(row.senderId) || asStr(row.authorId);
  const mine = typeof row.mine === 'boolean' ? row.mine : Boolean(myUserId && senderId && senderId === myUserId);
  return {
    id: asStr(row.id) || asStr(row._id) || `msg-${idx}`,
    text: asStr(row.content) || asStr(row.text) || asStr(row.body),
    mine,
    senderName: asStr(row.senderName) || asStr(row.authorName, ''),
    time: formatShortTime(row.createdAt || row.sentAt || row.time),
  };
}

export default function ChatAppScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const currentUserId = useAppStore((s) => s.user?.id ?? null);

  const [filter, setFilter] = useState<'all' | 'direct' | 'group'>('all');
  const [search, setSearch] = useState('');
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);

  const {
    data: rawChats = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['app-chats'],
    queryFn: () => hrmsApi.getChats(),
  });

  const threads = useMemo(
    () => (Array.isArray(rawChats) ? rawChats.map((row, idx) => normalizeThread(row, idx)) : []),
    [rawChats]
  );

  const totalUnread = useMemo(
    () => threads.reduce((acc, item) => acc + item.unread, 0),
    [threads]
  );

  const filtered = useMemo(
    () =>
      threads.filter((c) => {
        const matchTab =
          filter === 'all' ||
          (filter === 'direct' && c.type === 'direct') ||
          (filter === 'group' && (c.type === 'group' || c.type === 'channel'));
        const q = search.trim().toLowerCase();
        const matchQuery =
          !q || c.name.toLowerCase().includes(q) || c.lastMessage.toLowerCase().includes(q);
        return matchTab && matchQuery;
      }),
    [threads, filter, search]
  );

  const {
    data: rawMessages = [],
    isLoading: messagesLoading,
    isError: messagesError,
    error: messagesErrObj,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: ['app-chat-messages', activeThread?.id],
    queryFn: () => hrmsApi.getChatMessages(activeThread!.id),
    enabled: Boolean(activeThread?.id),
  });

  const threadMessages = useMemo(
    () =>
      Array.isArray(rawMessages)
        ? rawMessages.map((row, idx) => normalizeMessage(row, currentUserId, idx))
        : [],
    [rawMessages, currentUserId]
  );

  const sendMutation = useMutation({
    mutationFn: async ({ threadId, content }: { threadId: string; content: string }) =>
      hrmsApi.sendChatMessage(threadId, content),
    onSuccess: async () => {
      setDraft('');
      setSendError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['app-chat-messages', activeThread?.id] }),
        queryClient.invalidateQueries({ queryKey: ['app-chats'] }),
      ]);
    },
    onError: (err: unknown) => {
      setSendError(err instanceof Error ? err.message : 'Unable to send message.');
    },
  });

  const handleSend = () => {
    if (!activeThread || !draft.trim() || sendMutation.isPending) return;
    setSendError(null);
    sendMutation.mutate({ threadId: activeThread.id, content: draft.trim() });
  };

  if (activeThread) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <View style={[styles.threadHeader, { borderBottomColor: theme.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to conversations"
            onPress={() => {
              setActiveThread(null);
              setSendError(null);
            }}
            style={[styles.backBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </Pressable>
          <View style={styles.flex}>
            <AppText variant="h3" numberOfLines={1}>
              {activeThread.name}
            </AppText>
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
              {activeThread.online ? 'Online' : activeThread.role}
            </AppText>
          </View>
          <AppBadge label={activeThread.type.toUpperCase()} tone="info" />
        </View>

        {messagesLoading ? (
          <View style={styles.listContent}>
            <LoadingState message="Loading conversation..." />
          </View>
        ) : messagesError ? (
          <View style={styles.listContent}>
            <ErrorState
              message={messagesErrObj instanceof Error ? messagesErrObj.message : 'Unable to load messages.'}
              onRetry={() => void refetchMessages()}
            />
          </View>
        ) : (
          <FlatList
            data={threadMessages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.msgList}
            ListEmptyComponent={
              <EmptyState
                title="No Messages Yet"
                message="Start the conversation by sending a message below."
              />
            }
            renderItem={({ item }) => (
              <View
                style={[
                  styles.bubble,
                  {
                    alignSelf: item.mine ? 'flex-end' : 'flex-start',
                    backgroundColor: item.mine ? theme.brandPrimary : theme.bgSurface,
                    borderColor: item.mine ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                {!item.mine && item.senderName ? (
                  <AppText variant="micro" color={theme.accentInfo}>
                    {item.senderName}
                  </AppText>
                ) : null}
                <AppText variant="body" color={item.mine ? '#FFFFFF' : theme.textPrimary}>
                  {item.text}
                </AppText>
                {item.time ? (
                  <AppText
                    variant="micro"
                    color={item.mine ? 'rgba(255,255,255,0.75)' : theme.textMuted}
                  >
                    {item.time}
                  </AppText>
                ) : null}
              </View>
            )}
          />
        )}

        {sendError ? (
          <View style={styles.errorBanner}>
            <AppText variant="caption" color={theme.danger}>
              {sendError}
            </AppText>
          </View>
        ) : null}

        <View style={[styles.composer, { backgroundColor: theme.bgSurface, borderTopColor: theme.border }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message..."
            placeholderTextColor={theme.textMuted}
            style={[styles.composerInput, { backgroundColor: theme.bgCanvas, color: theme.textPrimary }]}
            onSubmitEditing={handleSend}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            onPress={handleSend}
            disabled={sendMutation.isPending}
            style={[styles.sendBtn, { backgroundColor: theme.brandPrimary, opacity: sendMutation.isPending ? 0.6 : 1 }]}
          >
            <Send size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <ScreenHeader
        title="Team Chat"
        subtitle="Direct Messages & Channels"
        rightSlot={
          <AppBadge
            label={totalUnread > 0 ? `${totalUnread} Unread` : `${threads.length} Threads`}
            tone={totalUnread > 0 ? 'brand' : 'info'}
          />
        }
      />

      <View style={styles.pad}>
        <View style={[styles.searchBar, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <Search size={18} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search colleagues or channels..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
        </View>

        <View style={styles.tabsRow}>
          {[
            ['all', 'All'],
            ['direct', 'Direct'],
            ['group', 'Groups'],
          ].map(([k, lbl]) => {
            const active = filter === k;
            return (
              <Pressable
                key={k}
                onPress={() => setFilter(k as typeof filter)}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? theme.accentInfo : theme.bgSurface,
                    borderColor: active ? theme.accentInfo : theme.border,
                  },
                ]}
              >
                <AppText variant="micro" color={active ? '#FFFFFF' : theme.textSecondary}>
                  {lbl}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isLoading ? (
        <View style={styles.listContent}>
          <LoadingState message="Loading conversations..." />
        </View>
      ) : isError ? (
        <View style={styles.listContent}>
          <ErrorState
            message={error instanceof Error ? error.message : 'Unable to load chat conversations.'}
            onRetry={() => void refetch()}
          />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              title="No Conversations Found"
              message="Once colleagues or HR channels send a message, threads appear here."
              actionLabel="Refresh"
              onAction={() => void refetch()}
            />
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => setActiveThread(item)}>
              <AppCard padding={14} style={styles.threadCard}>
                <View style={styles.threadRow}>
                  <View
                    style={[
                      styles.avatar,
                      { backgroundColor: item.type === 'group' ? theme.bgVioletSoft : theme.bgInfoSoft },
                    ]}
                  >
                    {item.type === 'group' ? (
                      <Users size={20} color={theme.accentViolet} />
                    ) : (
                      <MessageSquare size={20} color={theme.accentInfo} />
                    )}
                  </View>
                  <View style={styles.flex}>
                    <View style={styles.rowBetween}>
                      <AppText variant="cardTitle">{item.name}</AppText>
                      {item.time ? (
                        <AppText variant="micro" color={theme.textMuted}>
                          {item.time}
                        </AppText>
                      ) : null}
                    </View>
                    <View style={styles.rowBetween}>
                      <AppText variant="caption" color={theme.textSecondary} numberOfLines={1} style={styles.flex}>
                        {item.lastMessage}
                      </AppText>
                      {item.unread > 0 ? (
                        <View style={[styles.unreadDot, { backgroundColor: theme.brandPrimary }]}>
                          <AppText variant="micro" color="#FFFFFF" tabular>
                            {item.unread}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
              </AppCard>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  pad: { paddingHorizontal: 16, gap: 10 },
  threadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, height: '100%' },
  tabsRow: { flexDirection: 'row', gap: 8 },
  tabChip: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
  },
  listContent: { padding: 16, gap: 10 },
  threadCard: {},
  threadRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  unreadDot: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgList: { padding: 16, gap: 10 },
  bubble: {
    maxWidth: '80%',
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 4,
  },
  errorBanner: { paddingHorizontal: 16, paddingBottom: 6 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
  },
  composerInput: {
    flex: 1,
    height: 44,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
