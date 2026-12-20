import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AttachmentsGrid } from '@/components/chat/attachments-grid';
import { ChatComposer } from '@/components/chat/chat-composer';
import { MessageBubble } from '@/components/chat/message-bubble';
import {
  ChatEmojiPicker,
  MessageActionSheet,
  MessageRosterSheet,
} from '@/components/chat/message-context-sheets';
import { VoiceNotePlayer } from '@/components/chat/voice-note-controls';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardInsetSpacer } from '@/components/ui/keyboard-aware-scroll-view';
import { ChatThreadSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { chatRealtime } from '@/services/chat-realtime';
import { useAppStore } from '@/store/app-store';
import { useChatStore, type TypingUserEntry } from '@/store/chat-store';
import { type ChatViewerItem, useChatViewerStore } from '@/store/chat-viewer-store';
import { Radius } from '@/theme/tokens';

const EMPTY_TYPING: TypingUserEntry[] = [];
import {
  canClosePoll,
  canDeleteForEveryone,
  canPostInGroup,
  type ChatAttachment,
  type ChatMessage,
  type ChatVoiceNote,
} from '@/types/chat';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

function formatDayLabel(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const now = new Date();
  if (dt.toDateString() === now.toDateString()) return 'Today';
  const yest = new Date(now.getTime() - 86400000);
  if (dt.toDateString() === yest.toDateString()) return 'Yesterday';
  return dt.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ChatThreadScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    threadId: string;
    name?: string;
    type?: string;
    avatarUrl?: string;
    targetUserId?: string;
    groupId?: string;
  }>();

  const threadId = String(params.threadId || '');
  const isGroup = params.type === 'group' || threadId.startsWith('group_');
  const groupId = params.groupId || (threadId.startsWith('group_') ? threadId.slice(6) : '');
  const targetUserId = params.targetUserId || '';

  const user = useAppStore((s) => s.user);
  const myUserId = user?.id ?? null;
  const onlineUserIds = useChatStore((s) => s.onlineUserIds);
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  const typingUsers = useChatStore((s) => s.typingByThread[threadId] ?? EMPTY_TYPING);
  const blockedUserIds = useChatStore((s) => s.blockedUserIds);

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [contextMsg, setContextMsg] = useState<ChatMessage | null>(null);
  const [emojiTargetMsg, setEmojiTargetMsg] = useState<ChatMessage | null>(null);
  const [rosterState, setRosterState] = useState<{
    mode: 'reactions' | 'seenBy' | 'editHistory';
    msg: ChatMessage;
  } | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchIdx, setSearchMatchIdx] = useState(0);
  const [pinIndex, setPinIndex] = useState(0);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [scrollNavMode, setScrollNavMode] = useState<'none' | 'to-bottom' | 'to-top'>('none');

  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<{
    scrollToEnd: (opts?: { animated?: boolean }) => void;
    scrollToOffset?: (opts: { offset: number; animated?: boolean }) => void;
  } | null>(null);
  const stickToBottomRef = useRef(true);
  const lastTailIdRef = useRef<string | null>(null);

  const scrollToLatest = useCallback((animated: boolean) => {
    requestAnimationFrame(() => {
      try {
        listRef.current?.scrollToEnd({ animated });
      } catch {
        // ignore before initial layout
      }
    });
  }, []);

  const scrollToTop = useCallback((animated: boolean) => {
    requestAnimationFrame(() => {
      try {
        listRef.current?.scrollToOffset?.({ offset: 0, animated });
      } catch {
        // ignore before initial layout
      }
    });
  }, []);

  // Join realtime room & mark read
  useEffect(() => {
    if (!threadId) return;
    useChatStore.getState().setActiveThreadId(threadId);
    chatRealtime.joinThread(threadId);
    chatRealtime.emitRead(threadId);
    return () => {
      chatRealtime.emitTyping(threadId, false);
      chatRealtime.leaveThread(threadId);
      if (useChatStore.getState().activeThreadId === threadId) {
        useChatStore.getState().setActiveThreadId(null);
      }
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [threadId]);

  const groupQuery = useQuery({
    queryKey: ['chat-group', groupId],
    queryFn: () => chatApi.getGroup(groupId),
    enabled: isGroup && Boolean(groupId),
  });

  const messagesQuery = useQuery({
    queryKey: ['chat-messages', threadId],
    queryFn: async () => {
      const res = await chatApi.getMessages(threadId, { limit: 25, markRead: true }, myUserId);
      setHasMore(res.hasMore);
      setNextCursor(res.nextCursor);
      return res.messages;
    },
    enabled: Boolean(threadId),
    refetchInterval: connectionStatus === 'connected' ? 12000 : 3000,
  });

  const pinnedQuery = useQuery({
    queryKey: ['chat-pinned', threadId],
    queryFn: () => chatApi.getPinnedMessages(threadId, myUserId),
    enabled: Boolean(threadId),
  });

  const threadSearchQuery = useQuery({
    queryKey: ['chat-thread-search', threadId, searchQuery],
    queryFn: () => chatApi.searchThreadMessages(threadId, searchQuery.trim(), myUserId),
    enabled: searchOpen && searchQuery.trim().length >= 2,
  });

  const messages = useMemo(() => messagesQuery.data || [], [messagesQuery.data]);
  const pinnedList = pinnedQuery.data || [];
  const headerTitle = groupQuery.data?.name || params.name || (isGroup ? 'Group Chat' : 'Conversation');
  const headerAvatar = groupQuery.data?.avatarUrl || params.avatarUrl || null;
  const peerOnline = !isGroup && Boolean(targetUserId && onlineUserIds[targetUserId]);

  useEffect(() => {
    stickToBottomRef.current = true;
    lastTailIdRef.current = null;
  }, [threadId]);

  useEffect(() => {
    const tailId = messages.length > 0 ? messages[messages.length - 1].id : null;
    if (!tailId) return;
    const isInitial = lastTailIdRef.current === null;
    if (isInitial || (tailId !== lastTailIdRef.current && stickToBottomRef.current)) {
      lastTailIdRef.current = tailId;
      scrollToLatest(!isInitial);
      if (isInitial) {
        const t = setTimeout(() => scrollToLatest(false), 260);
        return () => clearTimeout(t);
      }
    }
  }, [messages, scrollToLatest]);
  const searchMatches = threadSearchQuery.data || [];
  const highlightedId =
    searchOpen && searchMatches.length > 0
      ? searchMatches[searchMatchIdx % searchMatches.length]?.id
      : null;

  const isBlocked = !isGroup && Boolean(targetUserId && blockedUserIds.includes(targetUserId));
  const isAnnouncementLocked =
    isGroup &&
    Boolean(groupQuery.data?.isAnnouncementOnly) &&
    !canPostInGroup(user, true, groupQuery.data?.myRole);

  const loadOlderMessages = useCallback(async () => {
    if (!hasMore || loadingOlder || !nextCursor || !threadId) return;
    setLoadingOlder(true);
    try {
      const res = await chatApi.getMessages(
        threadId,
        { limit: 25, before: nextCursor, markRead: false },
        myUserId
      );
      setHasMore(res.hasMore);
      setNextCursor(res.nextCursor);
      if (res.messages.length > 0) {
        queryClient.setQueryData<ChatMessage[]>(['chat-messages', threadId], (prev = []) => {
          const existing = new Set(prev.map((m) => m.id));
          const older = res.messages.filter((m) => !existing.has(m.id));
          return [...older, ...prev];
        });
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [hasMore, loadingOlder, myUserId, nextCursor, queryClient, threadId]);

  const sendMutation = useMutation({
    mutationFn: async (payload: {
      content?: string;
      attachments?: ChatAttachment[];
      voiceNote?: ChatVoiceNote;
      mentions?: string[];
      clientTempId: string;
    }) =>
      chatApi.sendMessage(
        {
          threadId,
          groupId: isGroup ? groupId : undefined,
          recipientId: !isGroup ? targetUserId : undefined,
          content: payload.content,
          attachments: payload.attachments,
          voiceNote: payload.voiceNote,
          replyToId: replyTo?.id,
          mentions: payload.mentions,
          clientTempId: payload.clientTempId,
        },
        myUserId
      ),
    onMutate: async (vars) => {
      setInlineError(null);
      const optimistic: ChatMessage = {
        id: vars.clientTempId,
        clientTempId: vars.clientTempId,
        threadId,
        senderId: myUserId || 'me',
        senderName: user?.fullName || 'You',
        senderAvatar: user?.avatarUrl || null,
        mine: true,
        content: vars.content || '',
        createdAt: new Date().toISOString(),
        isEdited: false,
        editHistory: [],
        isDeleted: false,
        isPinned: false,
        isStarred: false,
        isSystemEvent: false,
        deliveryStatus: 'pending',
        replyToId: replyTo?.id || null,
        replyTo: replyTo
          ? {
              id: replyTo.id,
              senderId: replyTo.senderId,
              senderName: replyTo.senderName || 'Colleague',
              senderAvatar: replyTo.senderAvatar,
              content: replyTo.content,
            }
          : null,
        attachments: vars.attachments || [],
        voiceNote: vars.voiceNote || null,
        poll: null,
        location: null,
        urlPreviews: [],
        reactions: [],
        seenBy: [],
        mentions: vars.mentions || [],
        threadReplyCount: 0,
      };
      queryClient.setQueryData<ChatMessage[]>(['chat-messages', threadId], (prev = []) => [
        ...prev,
        optimistic,
      ]);
      stickToBottomRef.current = true;
      scrollToLatest(true);
      setDraft('');
      setReplyTo(null);
      return { tempId: vars.clientTempId };
    },
    onSuccess: (saved, _vars, ctx) => {
      queryClient.setQueryData<ChatMessage[]>(['chat-messages', threadId], (prev = []) =>
        prev.map((m) => (m.id === ctx?.tempId || m.clientTempId === ctx?.tempId ? saved : m))
      );
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    },
    onError: (err, _vars, ctx) => {
      void notifyError();
      setInlineError(err instanceof Error ? err.message : 'Message failed to send.');
      queryClient.setQueryData<ChatMessage[]>(['chat-messages', threadId], (prev = []) =>
        prev.map((m) => (m.id === ctx?.tempId ? { ...m, deliveryStatus: 'failed' } : m))
      );
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      chatApi.editMessage(id, content, myUserId),
    onSuccess: (updated) => {
      setEditingMsg(null);
      setDraft('');
      void notifySuccess();
      queryClient.setQueryData<ChatMessage[]>(['chat-messages', threadId], (prev = []) =>
        prev.map((m) => (m.id === updated.id ? updated : m))
      );
    },
  });

  const handleSendText = () => {
    const text = draft.trim();
    if (!text) return;
    if (editingMsg) {
      editMutation.mutate({ id: editingMsg.id, content: text });
      return;
    }
    chatRealtime.emitTyping(threadId, false);
    sendMutation.mutate({
      content: text,
      clientTempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    });
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    chatRealtime.emitTyping(threadId, val.trim().length > 0);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      chatRealtime.emitTyping(threadId, false);
    }, 2200);
  };

  const handleToggleReaction = useCallback(
    async (msg: ChatMessage, emoji: string, mode: 'toggle' | 'replace' = 'toggle') => {
      void impactLight();
      try {
        const cachedList =
          queryClient.getQueryData<ChatMessage[]>(['chat-messages', threadId]) || [];
        const latestMsg = cachedList.find((m) => m.id === msg.id) || msg;
        const alreadyMine = latestMsg.reactions.some(
          (r) => r.emoji === emoji && r.reactedByMe
        );

        let updated: ChatMessage | null = null;
        if (alreadyMine) {
          // Removing own reaction
          updated = await chatApi.reactMessage(latestMsg.id, emoji, myUserId);
        } else {
          // Changing reaction: remove prior own emoji(s) first when replacing
          if (mode === 'replace') {
            const previousOwn = latestMsg.reactions.filter(
              (r) => r.reactedByMe && r.emoji !== emoji
            );
            for (const prevRx of previousOwn) {
              updated = await chatApi.reactMessage(latestMsg.id, prevRx.emoji, myUserId);
            }
          }
          updated = await chatApi.reactMessage(latestMsg.id, emoji, myUserId);
        }

        if (updated) {
          const finalMsg = updated;
          queryClient.setQueryData<ChatMessage[]>(['chat-messages', threadId], (prev = []) =>
            prev.map((m) => (m.id === finalMsg.id ? finalMsg : m))
          );
        }
      } catch {
        void notifyError();
      }
    },
    [myUserId, queryClient, threadId]
  );

  const handleDeleteAttachment = useCallback(
    async (messageId: string, attIndex: number, scope: 'me' | 'everyone'): Promise<boolean> => {
      try {
        await chatApi.deleteAttachment(messageId, attIndex, scope);
        void notifySuccess();
        // Optimistically update cache so the deleted attachment vanishes immediately for User-B & User-A
        queryClient.setQueryData<ChatMessage[]>(['chat-messages', threadId], (prev = []) =>
          prev.map((m) => {
            if (m.id !== messageId) return m;
            if (scope === 'me') {
              return {
                ...m,
                attachments: m.attachments.map((att, idx) =>
                  idx === attIndex ? { ...att, deletedForMe: true } : att
                ),
              };
            }
            return {
              ...m,
              attachments: m.attachments.filter((_, idx) => idx !== attIndex),
            };
          })
        );
        void queryClient.invalidateQueries({ queryKey: ['chat-messages', threadId] });
        return true;
      } catch {
        void notifyError();
        return false;
      }
    },
    [queryClient, threadId]
  );

  const threadMediaItems = useMemo<ChatViewerItem[]>(() => {
    const items: ChatViewerItem[] = [];
    for (const m of messages) {
      if (m.isDeleted || !Array.isArray(m.attachments) || m.attachments.length === 0) continue;
      const canDelAll = canDeleteForEveryone(user, m, isGroup, groupQuery.data?.myRole);
      m.attachments.forEach((att, idx) => {
        if (!att || att.deletedForMe || att.deletedForEveryone) return;
        if (att.category !== 'image' && att.category !== 'video') return;
        items.push({
          key: `${m.id}:${idx}`,
          messageId: m.id,
          attachmentIndex: idx,
          attachment: att,
          senderName: m.senderName || (m.mine ? 'You' : headerTitle),
          senderAvatar: m.senderAvatar,
          createdAt: m.createdAt,
          mine: m.mine,
          canDeleteEveryone: canDelAll,
          reactions: m.reactions,
        });
      });
    }
    return items;
  }, [groupQuery.data?.myRole, headerTitle, isGroup, messages, user]);

  const openAttachmentViewer = useCallback(
    (msg: ChatMessage, attIndex: number) => {
      const att = msg.attachments[attIndex];
      if (!att || att.deletedForMe || att.deletedForEveryone) return;

      const reactFromViewer = async (messageId: string, emoji: string) => {
        const cached = queryClient.getQueryData<ChatMessage[]>(['chat-messages', threadId]) || [];
        const target = cached.find((x) => x.id === messageId) || msg;
        await handleToggleReaction(target, emoji);
        const refreshed = queryClient.getQueryData<ChatMessage[]>(['chat-messages', threadId]) || [];
        const latest = refreshed.find((x) => x.id === messageId);
        return latest ? latest.reactions : null;
      };

      const isVisualMedia = att.category === 'image' || att.category === 'video';
      if (isVisualMedia && threadMediaItems.length > 0) {
        const foundIdx = threadMediaItems.findIndex(
          (it) => it.messageId === msg.id && it.attachmentIndex === attIndex
        );
        const itemsToOpen =
          foundIdx >= 0
            ? threadMediaItems
            : [
                {
                  key: `${msg.id}:${attIndex}`,
                  messageId: msg.id,
                  attachmentIndex: attIndex,
                  attachment: att,
                  senderName: msg.senderName || (msg.mine ? 'You' : headerTitle),
                  senderAvatar: msg.senderAvatar,
                  createdAt: msg.createdAt,
                  mine: msg.mine,
                  canDeleteEveryone: canDeleteForEveryone(user, msg, isGroup, groupQuery.data?.myRole),
                  reactions: msg.reactions,
                },
              ];
        useChatViewerStore.getState().openGallery({
          threadId,
          items: itemsToOpen,
          initialIndex: foundIdx >= 0 ? foundIdx : 0,
          onToggleReaction: reactFromViewer,
          onDeleteAttachment: handleDeleteAttachment,
        });
      } else {
        useChatViewerStore.getState().openGallery({
          threadId,
          items: [
            {
              key: `${msg.id}:${attIndex}`,
              messageId: msg.id,
              attachmentIndex: attIndex,
              attachment: att,
              senderName: msg.senderName || (msg.mine ? 'You' : headerTitle),
              senderAvatar: msg.senderAvatar,
              createdAt: msg.createdAt,
              mine: msg.mine,
              canDeleteEveryone: canDeleteForEveryone(user, msg, isGroup, groupQuery.data?.myRole),
              reactions: msg.reactions,
            },
          ],
          initialIndex: 0,
          onToggleReaction: reactFromViewer,
          onDeleteAttachment: handleDeleteAttachment,
        });
      }

      router.push('/chat/attachment-viewer' as never);
    },
    [
      groupQuery.data?.myRole,
      handleDeleteAttachment,
      handleToggleReaction,
      headerTitle,
      isGroup,
      queryClient,
      router,
      threadId,
      threadMediaItems,
      user,
    ]
  );

  const handleVotePoll = useCallback(
    async (msg: ChatMessage, optionId: string) => {
      void impactLight();
      try {
        await chatApi.votePoll(msg.id, optionId);
        void queryClient.invalidateQueries({ queryKey: ['chat-messages', threadId] });
      } catch {
        void notifyError();
      }
    },
    [queryClient, threadId]
  );

  const handleClosePoll = useCallback(
    async (msg: ChatMessage) => {
      try {
        await chatApi.closePoll(msg.id);
        void notifySuccess();
        void queryClient.invalidateQueries({ queryKey: ['chat-messages', threadId] });
      } catch {
        void notifyError();
      }
    },
    [queryClient, threadId]
  );

  const handleDelete = async (msg: ChatMessage, mode: 'me' | 'everyone') => {
    setContextMsg(null);
    try {
      await chatApi.deleteMessage(msg.id, mode);
      void notifySuccess();
      if (mode === 'me') {
        queryClient.setQueryData<ChatMessage[]>(['chat-messages', threadId], (prev = []) =>
          prev.filter((m) => m.id !== msg.id)
        );
      } else {
        void queryClient.invalidateQueries({ queryKey: ['chat-messages', threadId] });
      }
    } catch {
      void notifyError();
    }
  };

  const openInfo = () => {
    router.push({
      pathname: '/chat/info/[threadId]' as never,
      params: {
        threadId,
        type: isGroup ? 'group' : 'direct',
        name: headerTitle,
        avatarUrl: headerAvatar || '',
        targetUserId,
        groupId,
      },
    });
  };

  const startCall = (callType: 'audio' | 'video') => {
    router.push({
      pathname: '/chat/pre-call' as never,
      params: {
        targetUserId,
        targetName: headerTitle,
        targetAvatar: headerAvatar || '',
        callType,
        threadId,
        groupId: isGroup ? groupId : '',
      },
    });
  };

  const activePinned = pinnedList.length > 0 ? pinnedList[pinIndex % pinnedList.length] : null;

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: headerTitle }} />

      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'audio-call',
            icon: 'phone',
            accessibilityLabel: 'Voice call',
            onPress: () => startCall('audio'),
          },
          {
            key: 'video-call',
            icon: 'video',
            accessibilityLabel: 'Video call',
            onPress: () => startCall('video'),
          },
          {
            key: 'search',
            icon: 'magnifyingglass',
            accessibilityLabel: 'Search in conversation',
            onPress: () => setSearchOpen((v) => !v),
          },
          {
            key: 'options',
            icon: 'ellipsis.circle',
            accessibilityLabel: 'Conversation options',
            onPress: () =>
              router.push({
                pathname: '/chat/preferences' as never,
                params: {
                  scope: 'thread',
                  threadId,
                  targetUserId,
                  targetName: headerTitle,
                  targetAvatar: headerAvatar || '',
                },
              }),
          },
        ]}
      />

      {/* Clickable Thread Peer / Group Profile Strip (actions live cleanly in native HeaderToolbar above) */}
      <Pressable
        onPress={openInfo}
        accessibilityRole="button"
        accessibilityLabel={`Open ${headerTitle} details`}
        style={({ pressed }) => [
          styles.peerStrip,
          {
            backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <View style={styles.peerInfoTap}>
          <UserAvatar
            name={headerTitle}
            avatarUrl={headerAvatar}
            isGroup={isGroup}
            online={peerOnline}
            size={36}
          />
          <View style={styles.flex}>
            <AppText variant="cardTitle" numberOfLines={1}>
              {headerTitle}
            </AppText>
            <AppText
              variant="micro"
              color={peerOnline ? theme.success : theme.textMuted}
              numberOfLines={1}
            >
              {typingUsers.length > 0
                ? `${typingUsers.map((t) => t.name).join(', ')} typing...`
                : isGroup
                  ? `${groupQuery.data?.memberCount || 0} members · Tap for info`
                  : peerOnline
                    ? 'Online · Tap for profile'
                    : 'Tap for profile'}
            </AppText>
          </View>
        </View>
        <AppSymbol name="chevron.right" size={14} color={theme.textMuted} weight="semibold" />
      </Pressable>

      {/* In-Thread Search Bar */}
      {searchOpen ? (
        <View style={[styles.topBanner, { backgroundColor: theme.bgSurface, borderBottomColor: theme.border }]}>
          <AppSymbol name="magnifyingglass" size={15} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={(t) => {
              setSearchQuery(t);
              setSearchMatchIdx(0);
            }}
            placeholder="Search messages in thread..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
            autoFocus
          />
          {searchMatches.length > 0 ? (
            <View style={styles.searchNav}>
              <AppText variant="micro" color={theme.textMuted} tabular>
                {`${(searchMatchIdx % searchMatches.length) + 1}/${searchMatches.length}`}
              </AppText>
              <Pressable onPress={() => setSearchMatchIdx((i) => Math.max(0, i - 1))}>
                <AppSymbol name="chevron.up" size={16} color={theme.textPrimary} />
              </Pressable>
              <Pressable onPress={() => setSearchMatchIdx((i) => i + 1)}>
                <AppSymbol name="chevron.down" size={16} color={theme.textPrimary} />
              </Pressable>
            </View>
          ) : null}
          <Pressable onPress={() => { setSearchOpen(false); setSearchQuery(''); }}>
            <AppSymbol name="xmark.circle.fill" size={18} color={theme.textMuted} />
          </Pressable>
        </View>
      ) : null}

      {/* Pinned Messages Banner */}
      {activePinned ? (
        <Pressable
          onPress={() => setPinIndex((i) => i + 1)}
          style={[styles.topBanner, { backgroundColor: theme.bgSurface, borderBottomColor: theme.border }]}
        >
          <AppSymbol name="pin.fill" size={14} color={theme.brandPrimary} />
          <View style={styles.flex}>
            <AppText variant="micro" color={theme.brandPrimary}>
              {`Pinned (${(pinIndex % pinnedList.length) + 1}/${pinnedList.length})`}
            </AppText>
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
              {activePinned.content || 'Pinned message'}
            </AppText>
          </View>
        </Pressable>
      ) : null}

      {/* Messages Feed + Floating Top/Bottom Scroll Button */}
      {messagesQuery.isLoading ? (
        <ChatThreadSkeleton />
      ) : messagesQuery.isError ? (
        <ErrorState
          message={messagesQuery.error instanceof Error ? messagesQuery.error.message : 'Unable to load thread.'}
          onRetry={() => void messagesQuery.refetch()}
        />
      ) : (
        <View style={styles.feedWrap}>
          <FlashList
            ref={listRef as never}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.msgList}
            onContentSizeChange={() => {
              if (stickToBottomRef.current && messages.length > 0) {
                scrollToLatest(false);
              }
            }}
            onScroll={(e) => {
              const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
              const distanceFromBottom =
                contentSize.height - (contentOffset.y + layoutMeasurement.height);
              stickToBottomRef.current = distanceFromBottom < 140;
              if (distanceFromBottom > 140) {
                setScrollNavMode('to-bottom');
              } else if (
                contentOffset.y > 220 &&
                contentSize.height > layoutMeasurement.height + 220
              ) {
                setScrollNavMode('to-top');
              } else {
                setScrollNavMode('none');
              }
            }}
            scrollEventThrottle={100}
          ListHeaderComponent={
            hasMore ? (
              <Pressable
                onPress={() => void loadOlderMessages()}
                disabled={loadingOlder}
                style={[styles.loadMoreBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
              >
                <AppText variant="micro" color={theme.brandPrimary}>
                  {loadingOlder ? 'Loading older messages...' : 'Load older messages'}
                </AppText>
              </Pressable>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              title="Start the Conversation"
              message="Send a message, voice note, poll, location, or attachment below."
            />
          }
          renderItem={({ item, index }) => {
            const prev = index > 0 ? messages[index - 1] : null;
            const curDay = formatDayLabel(item.createdAt);
            const prevDay = prev ? formatDayLabel(prev.createdAt) : '';
            const showDateDivider = curDay && curDay !== prevDay ? curDay : null;

            return (
              <MessageBubble
                message={item}
                isGroup={isGroup}
                showDateDivider={showDateDivider}
                highlighted={highlightedId === item.id}
                canClosePoll={canClosePoll(user, item, groupQuery.data?.myRole)}
                onReply={(m) => {
                  setEditingMsg(null);
                  setReplyTo(m);
                }}
                onLongPress={(m) => setContextMsg(m)}
                onToggleReaction={(m, em) => void handleToggleReaction(m, em)}
                onOpenReactions={(m) => setRosterState({ mode: 'reactions', msg: m })}
                onOpenSeenBy={(m) => setRosterState({ mode: 'seenBy', msg: m })}
                onOpenEditHistory={(m) => setRosterState({ mode: 'editHistory', msg: m })}
                onVotePoll={(m, optId) => void handleVotePoll(m, optId)}
                onClosePoll={(m) => void handleClosePoll(m)}
                onCallBack={(ct) => startCall(ct)}
                onOpenThread={(m) =>
                  router.push({
                    pathname: '/chat/power-tools' as never,
                    params: { tool: 'thread', messageId: m.id, threadId },
                  })
                }
                onRetryFailed={(m) =>
                  sendMutation.mutate({
                    content: m.content,
                    attachments: m.attachments,
                    voiceNote: m.voiceNote || undefined,
                    clientTempId: m.id,
                  })
                }
                renderAttachments={(m) => (
                  <AttachmentsGrid
                    messageId={m.id}
                    attachments={m.attachments}
                    mine={m.mine}
                    canDeleteEveryone={canDeleteForEveryone(user, m, isGroup, groupQuery.data?.myRole)}
                    onOpenAttachment={(attIndex) => openAttachmentViewer(m, attIndex)}
                    onLongPress={() => setContextMsg(m)}
                    onDeleteAttachment={(attIndex, scope) => {
                      void handleDeleteAttachment(m.id, attIndex, scope);
                    }}
                  />
                )}
                renderVoiceNote={(m) =>
                  m.voiceNote ? (
                    <VoiceNotePlayer messageId={m.id} voiceNote={m.voiceNote} mine={m.mine} />
                  ) : null
                }
              />
            );
          }}
        />
          {scrollNavMode !== 'none' ? (
            <Pressable
              testID="chat-scroll-fab"
              accessibilityRole="button"
              accessibilityLabel={
                scrollNavMode === 'to-bottom' ? 'Scroll to latest messages' : 'Scroll to top'
              }
              onPress={() => {
                void impactLight();
                if (scrollNavMode === 'to-bottom') {
                  stickToBottomRef.current = true;
                  setScrollNavMode('none');
                  scrollToLatest(true);
                } else {
                  stickToBottomRef.current = false;
                  setScrollNavMode('to-bottom');
                  scrollToTop(true);
                }
              }}
              style={[
                styles.scrollFab,
                {
                  backgroundColor: theme.bgSurface,
                  borderColor: theme.border,
                },
              ]}
            >
              <AppSymbol
                name={scrollNavMode === 'to-bottom' ? 'chevron.down' : 'chevron.up'}
                size={18}
                color={theme.brandPrimary}
              />
            </Pressable>
          ) : null}
        </View>
      )}

      {/* Typing Indicator Strip WITH Employee Avatars */}
      {typingUsers.length > 0 ? (
        <View style={[styles.typingBar, { backgroundColor: theme.bgCanvas }]}>
          <View style={styles.typingAvatars}>
            {typingUsers.slice(0, 3).map((t) => (
              <UserAvatar key={t.userId} name={t.name} avatarUrl={t.avatarUrl} size={22} />
            ))}
          </View>
          <AppText variant="micro" color={theme.textMuted}>
            {`${typingUsers.map((t) => t.name).join(', ')} ${typingUsers.length === 1 ? 'is' : 'are'} typing...`}
          </AppText>
        </View>
      ) : null}

      {inlineError ? (
        <View style={styles.errorRow}>
          <AppText variant="micro" color={theme.danger}>
            {inlineError}
          </AppText>
        </View>
      ) : null}

      {/* Blocked / Announcement Lock Banners OR Composer */}
      {isBlocked ? (
        <View style={[styles.lockBanner, { backgroundColor: theme.bgSurface, borderTopColor: theme.border }]}>
          <AppText variant="caption" color={theme.textSecondary} style={styles.flex}>
            You blocked this colleague. Unblock to send messages.
          </AppText>
          <Pressable
            onPress={async () => {
              const res = await chatApi.setUserBlocked(targetUserId, false);
              useChatStore.getState().setBlockedUserIds(res.blockedUserIds);
              void notifySuccess();
            }}
            style={[styles.unblockBtn, { backgroundColor: theme.brandPrimary }]}
          >
            <AppText variant="micro" color={theme.textOnBrand}>
              Unblock
            </AppText>
          </Pressable>
        </View>
      ) : isAnnouncementLocked ? (
        <View style={[styles.lockBanner, { backgroundColor: theme.bgSurface, borderTopColor: theme.border }]}>
          <AppSymbol name="megaphone.fill" size={16} color={theme.accentViolet} />
          <AppText variant="caption" color={theme.textSecondary}>
            Only group admins and moderators can post in this announcement group.
          </AppText>
        </View>
      ) : (
        <ChatComposer
          threadId={threadId}
          isGroup={isGroup}
          groupMembers={groupQuery.data?.members || []}
          draft={draft}
          onChangeDraft={handleDraftChange}
          replyTo={replyTo}
          editingMsg={editingMsg}
          onClearContext={() => {
            setReplyTo(null);
            setEditingMsg(null);
          }}
          sending={sendMutation.isPending || editMutation.isPending}
          onSendMessage={({ content, attachments, mentions }) => {
            if (editingMsg) {
              editMutation.mutate({ id: editingMsg.id, content });
              return;
            }
            chatRealtime.emitTyping(threadId, false);
            sendMutation.mutate({
              content,
              attachments,
              mentions,
              clientTempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            });
          }}
          onSendVoiceNote={(voiceNote) => {
            sendMutation.mutate({
              content: '',
              voiceNote,
              clientTempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            });
          }}
        />
      )}
      <KeyboardInsetSpacer />

      {/* Action Sheets & Rosters */}
      <MessageActionSheet
        message={
          contextMsg
            ? messages.find((m) => m.id === contextMsg.id) || contextMsg
            : null
        }
        canEdit={Boolean(contextMsg?.mine && contextMsg.content && !contextMsg.isDeleted)}
        canDeleteEveryone={
          contextMsg ? canDeleteForEveryone(user, contextMsg, isGroup, groupQuery.data?.myRole) : false
        }
        onClose={() => setContextMsg(null)}
        onReact={(em) => {
          if (contextMsg) void handleToggleReaction(contextMsg, em, 'replace');
          setContextMsg(null);
        }}
        onOpenFullEmoji={() => {
          setEmojiTargetMsg(contextMsg);
          setContextMsg(null);
        }}
        onReply={() => {
          if (contextMsg) setReplyTo(contextMsg);
          setContextMsg(null);
        }}
        onCopy={() => {
          if (contextMsg?.content) void Clipboard.setStringAsync(contextMsg.content);
          void notifySuccess();
          setContextMsg(null);
        }}
        onEdit={() => {
          if (contextMsg) {
            setEditingMsg(contextMsg);
            setDraft(contextMsg.content);
          }
          setContextMsg(null);
        }}
        onToggleStar={async () => {
          if (!contextMsg) return;
          const m = contextMsg;
          setContextMsg(null);
          await chatApi.toggleStarMessage(m.id);
          void notifySuccess();
          void queryClient.invalidateQueries({ queryKey: ['chat-messages', threadId] });
        }}
        onTogglePin={async () => {
          if (!contextMsg) return;
          const m = contextMsg;
          setContextMsg(null);
          await chatApi.togglePinMessage(m.id, myUserId);
          void notifySuccess();
          void queryClient.invalidateQueries({ queryKey: ['chat-messages', threadId] });
          void queryClient.invalidateQueries({ queryKey: ['chat-pinned', threadId] });
        }}
        onOpenThread={() => {
          const m = contextMsg;
          setContextMsg(null);
          if (m) {
            router.push({
              pathname: '/chat/power-tools' as never,
              params: { tool: 'thread', messageId: m.id, threadId },
            });
          }
        }}
        onForward={() => {
          const m = contextMsg;
          setContextMsg(null);
          if (m) {
            router.push({ pathname: '/chat/forward' as never, params: { messageId: m.id } });
          }
        }}
        onDeleteMe={() => contextMsg && void handleDelete(contextMsg, 'me')}
        onDeleteEveryone={() => contextMsg && void handleDelete(contextMsg, 'everyone')}
      />

      <ChatEmojiPicker
        visible={Boolean(emojiTargetMsg)}
        onClose={() => setEmojiTargetMsg(null)}
        onSelect={(em) => {
          if (emojiTargetMsg) void handleToggleReaction(emojiTargetMsg, em, 'replace');
          setEmojiTargetMsg(null);
        }}
      />

      <MessageRosterSheet
        mode={rosterState?.mode || null}
        message={
          rosterState
            ? messages.find((m) => m.id === rosterState.msg.id) || rosterState.msg
            : null
        }
        currentUserId={myUserId}
        onToggleReaction={(emoji) => {
          if (rosterState?.msg) void handleToggleReaction(rosterState.msg, emoji, 'toggle');
        }}
        onChangeReaction={(emoji) => {
          if (rosterState?.msg) void handleToggleReaction(rosterState.msg, emoji, 'replace');
        }}
        onClose={() => setRosterState(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  peerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  peerInfoTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  peerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  peerActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, fontSize: 16, minHeight: 44 },
  searchNav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  feedWrap: { flex: 1, position: 'relative' },
  scrollFab: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 12,
  },
  msgList: { paddingHorizontal: 12, paddingVertical: 12 },
  loadMoreBtn: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  typingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  typingAvatars: { flexDirection: 'row', gap: 4 },
  errorRow: { paddingHorizontal: 14, paddingBottom: 4 },
  lockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  unblockBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.md,
  },
  composerWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  replyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderRadius: Radius.md,
    borderLeftWidth: 3,
  },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 112,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
