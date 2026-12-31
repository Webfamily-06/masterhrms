import React, { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { chatApi, normalizeMessage } from '@/services/chat-api';
import { chatRealtime } from '@/services/chat-realtime';
import {
  consumePendingAndroidCallIntent,
  consumePendingAndroidNotificationActions,
  dismissIncomingCallLocalNotification,
  presentChatMessageLocalNotification,
  presentIncomingCallLocalNotification,
  registerDevicePushToken,
  subscribeNativeNotificationActions,
  subscribePushNotificationTaps,
  type NativeNotificationActionEvent,
} from '@/services/push-notifications';
import { webrtcEngine } from '@/services/webrtc-engine';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import { canUseChatWorkspace, type ChatMessage } from '@/types/chat';
import { impactLight } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';

export function ChatRealtimeProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const queryClientRef = useRef(queryClient);
  const routerRef = useRef(router);
  useEffect(() => {
    queryClientRef.current = queryClient;
    routerRef.current = router;
  }, [queryClient, router]);

  const canChat = Boolean(token && user?.id && canUseChatWorkspace(user));
  const tenantId = user?.tenantId || '';
  const userId = user?.id || '';

  useEffect(() => {
    if (!canChat || !token || !userId) {
      chatRealtime.disconnect();
      useChatStore.getState().resetChatState();
      return;
    }

    let cancelled = false;

    const syncBootstrap = async () => {
      try {
        const [onlineIds, prefs, blocks, conversations, pending] = await Promise.all([
          chatApi.getPresence(true).catch(() => null),
          chatApi.getUserPreferences().catch(() => null),
          chatApi.getBlocks().catch(() => null),
          chatApi.getConversations({ filter: 'all' }).catch(() => null),
          chatApi.getPendingCalls().catch(() => null),
        ]);
        if (cancelled) return;
        const store = useChatStore.getState();
        if (onlineIds) store.setOnlineUsers(onlineIds);
        if (prefs) store.setPreferences(prefs);
        if (blocks) store.setBlockedUserIds(blocks);
        if (conversations) {
          const totalUnread = conversations.reduce((acc, c) => acc + (c.unreadCount || (c.markedUnread ? 1 : 0)), 0);
          store.setUnreadTotal(totalUnread);
          queryClientRef.current.setQueryData(['chat-conversations', 'all'], conversations);
        }

        // Recover any ringing incoming call
        if (pending && (pending.hasPendingCall || pending.hasPendingGroupCall)) {
          const d = (pending.hasPendingGroupCall ? pending.groupCallData : pending.data) as Record<string, unknown> | undefined;
          if (d && typeof d.callId === 'string' && !store.activeCall && !store.activeGroupMeeting) {
            const recoveredCallType =
              String(d.callType || 'audio').toLowerCase() === 'video' ? 'video' : 'audio';
            const recoveredIsGroup = Boolean(pending.hasPendingGroupCall || d.groupId);
            const recoveredCallerName = String(d.callerName || d.groupName || 'Colleague');
            const recoveredGroupName = typeof d.groupName === 'string' ? d.groupName : null;
            const recoveredThreadId = typeof d.threadId === 'string' ? d.threadId : null;
            store.setIncomingCall({
              callId: d.callId,
              callType: recoveredCallType,
              isGroupCall: recoveredIsGroup,
              callerId: String(d.callerId || ''),
              callerName: recoveredCallerName,
              callerAvatar: extractAvatarUrl(d),
              groupId: typeof d.groupId === 'string' ? d.groupId : null,
              groupName: recoveredGroupName,
              groupAvatarUrl: typeof d.groupAvatarUrl === 'string' ? d.groupAvatarUrl : null,
              threadId: recoveredThreadId,
              receivedAt: Date.now(),
              expiresAt: typeof d.expiresAt === 'string' ? d.expiresAt : null,
            });
            void presentIncomingCallLocalNotification({
              callId: d.callId,
              callerName: recoveredCallerName,
              callType: recoveredCallType,
              isGroupCall: recoveredIsGroup,
              groupName: recoveredGroupName,
              threadId: recoveredThreadId,
            });
          }
        }
      } catch {
        // Silent bootstrap fallback
      }
    };

    const backfillActiveThread = async () => {
      const activeTid = useChatStore.getState().activeThreadId;
      if (!activeTid) return;
      try {
        const cached = queryClientRef.current.getQueryData<ChatMessage[]>(['chat-messages', activeTid]);
        const latest = cached && cached.length > 0 ? cached[cached.length - 1] : null;
        if (!latest?.id) {
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-messages', activeTid] });
          return;
        }
        const { messages: newer } = await chatApi.getMessages(
          activeTid,
          { after: latest.id, markRead: true },
          userId
        );
        if (newer.length > 0) {
          queryClientRef.current.setQueryData<ChatMessage[]>(['chat-messages', activeTid], (prev = []) => {
            const seen = new Set(prev.map((m) => m.id));
            const merged = [...prev];
            for (const m of newer) {
              if (!seen.has(m.id)) merged.push(m);
            }
            return merged;
          });
        }
      } catch {
        void queryClientRef.current.invalidateQueries({ queryKey: ['chat-messages', activeTid] });
      }
    };

    const recoverPendingCallsAndIntent = async () => {
      try {
        const nativeIntent = await consumePendingAndroidCallIntent();
        if (nativeIntent?.callId) {
          const store = useChatStore.getState();
          const pending = await chatApi.getPendingCalls().catch(() => null);
          const d = (pending?.hasPendingGroupCall ? pending?.groupCallData : pending?.data) as
            | Record<string, unknown>
            | undefined;
          const incomingPayload = {
            callId: nativeIntent.callId,
            callType: (String(nativeIntent.callType || d?.callType || 'audio').toLowerCase() === 'video'
              ? 'video'
              : 'audio') as 'audio' | 'video',
            isGroupCall: Boolean(pending?.hasPendingGroupCall || d?.groupId),
            callerId: String(d?.callerId || ''),
            callerName: String(nativeIntent.callerName || d?.callerName || 'Colleague'),
            callerAvatar: d ? extractAvatarUrl(d) : null,
            groupId: typeof d?.groupId === 'string' ? d.groupId : null,
            groupName: typeof d?.groupName === 'string' ? d.groupName : null,
            groupAvatarUrl: typeof d?.groupAvatarUrl === 'string' ? d.groupAvatarUrl : null,
            threadId: nativeIntent.threadId || (typeof d?.threadId === 'string' ? d.threadId : null),
            receivedAt: Date.now(),
          };

          if (nativeIntent.action === 'HANGUP') {
            if (store.activeCall) {
              await webrtcEngine.hangupDirectCall();
            } else if (store.activeGroupMeeting) {
              await webrtcEngine.leaveGroupMeeting(false);
            }
            return;
          }
          if (nativeIntent.action === 'DECLINE') {
            await webrtcEngine.rejectIncomingCall(incomingPayload);
            return;
          }
          if (nativeIntent.action === 'ACCEPT' && !store.activeCall && !store.activeGroupMeeting) {
            await webrtcEngine.acceptIncomingCall(incomingPayload);
            return;
          }
          if (!store.activeCall && !store.activeGroupMeeting) {
            store.setIncomingCall(incomingPayload);
          }
        }
      } catch {
        // ignore intent recovery error
      }
    };

    void chatRealtime.connect({ token, userId, tenantId: tenantId || 'default' });
    void syncBootstrap();
    void recoverPendingCallsAndIntent();
    void registerDevicePushToken({ requestPermissions: true }).catch(() => {});

    // Lightweight 5s pending-call safety poll when Pusher/Socket is not connected so neither User-A nor User-B ever misses a call
    const pendingCallGuard = setInterval(() => {
      if (cancelled) return;
      const store = useChatStore.getState();
      if (store.activeCall || store.activeGroupMeeting || store.incomingCall) return;
      if (chatRealtime.isSocketConnected() || chatRealtime.isPusherConnected()) return;
      void chatApi
        .getPendingCalls()
        .then((pending) => {
          if (cancelled || !pending || (!pending.hasPendingCall && !pending.hasPendingGroupCall)) return;
          const s = useChatStore.getState();
          if (s.activeCall || s.activeGroupMeeting || s.incomingCall) return;
          const d = (pending.hasPendingGroupCall ? pending.groupCallData : pending.data) as
            | Record<string, unknown>
            | undefined;
          if (!d || typeof d.callId !== 'string') return;
          const recoveredCallType = String(d.callType || 'audio').toLowerCase() === 'video' ? 'video' : 'audio';
          const recoveredIsGroup = Boolean(pending.hasPendingGroupCall || d.groupId);
          const recoveredCallerName = String(d.callerName || d.groupName || 'Colleague');
          const recoveredGroupName = typeof d.groupName === 'string' ? d.groupName : null;
          const recoveredThreadId = typeof d.threadId === 'string' ? d.threadId : null;
          s.setIncomingCall({
            callId: d.callId,
            callType: recoveredCallType,
            isGroupCall: recoveredIsGroup,
            callerId: String(d.callerId || ''),
            callerName: recoveredCallerName,
            callerAvatar: extractAvatarUrl(d),
            groupId: typeof d.groupId === 'string' ? d.groupId : null,
            groupName: recoveredGroupName,
            groupAvatarUrl: typeof d.groupAvatarUrl === 'string' ? d.groupAvatarUrl : null,
            threadId: recoveredThreadId,
            receivedAt: Date.now(),
          });
          if (!s.preferences.doNotDisturb) {
            void presentIncomingCallLocalNotification({
              callId: d.callId,
              callerName: recoveredCallerName,
              callType: recoveredCallType,
              isGroupCall: recoveredIsGroup,
              groupName: recoveredGroupName,
              threadId: recoveredThreadId,
            });
          }
        })
        .catch(() => {});
    }, 5000);
    const proxyRouter = {
      push: (href: never) => routerRef.current.push(href),
      replace: (href: never) => routerRef.current.replace?.(href),
    };
    const unsubPushTap = subscribePushNotificationTaps(proxyRouter, {
      onAcceptIncomingCall: () => {
        const inc = useChatStore.getState().incomingCall;
        if (inc) void webrtcEngine.acceptIncomingCall(inc);
      },
      onDeclineIncomingCall: () => {
        const inc = useChatStore.getState().incomingCall;
        if (inc) void webrtcEngine.rejectIncomingCall(inc);
      },
      onResumeActiveCall: () => {
        useChatStore.getState().setCallMinimized(false);
      },
    });

    const handleNativeNotificationAction = async (ev: NativeNotificationActionEvent) => {
      try {
        if (ev.action === 'CALL_HANGUP') {
          const s = useChatStore.getState();
          if (s.activeCall) {
            await webrtcEngine.hangupDirectCall();
          } else if (s.activeGroupMeeting) {
            await webrtcEngine.leaveGroupMeeting(false);
          }
          return;
        }
        if (ev.action === 'CHAT_REPLY' && ev.threadId && ev.text) {
          await chatApi.sendMessage({ threadId: ev.threadId, content: ev.text }, userId);
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-messages', ev.threadId] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-conversations'] });
          return;
        }
        if (ev.action === 'CHAT_MARK_READ' && ev.threadId) {
          chatRealtime.emitRead(ev.threadId);
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-conversations'] });
        }
      } catch {
        // non-blocking native action handler
      }
    };

    const drainNativeActions = async () => {
      const queued = await consumePendingAndroidNotificationActions();
      for (const item of queued) {
        await handleNativeNotificationAction(item);
      }
    };

    const unsubNativeActions = subscribeNativeNotificationActions((ev) => {
      void handleNativeNotificationAction(ev);
    });
    void drainNativeActions();

    const unsubStatus = chatRealtime.onStatus((st) => useChatStore.getState().setConnectionStatus(st));

    const typingPrune = setInterval(() => {
      useChatStore.getState().pruneExpiredTyping();
    }, 1500);

    const invalidateCalendarSurface = (eventId?: string) => {
      void queryClientRef.current.invalidateQueries({ queryKey: ['calendar-events'] });
      void queryClientRef.current.invalidateQueries({ queryKey: ['calendar-composite-events'] });
      if (eventId) {
        void queryClientRef.current.invalidateQueries({ queryKey: ['calendar-event-detail', eventId] });
      }
    };

    const unsubs: (() => void)[] = [
      unsubStatus,
      unsubPushTap,
      unsubNativeActions,

      chatRealtime.on('__reconnected', () => {
        void backfillActiveThread();
        void syncBootstrap();
        invalidateCalendarSurface();
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-my-meetings'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-my-action-items'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['hr-meetings-list'] });
      }),
      chatRealtime.on('__foreground_resume', () => {
        void backfillActiveThread();
        void syncBootstrap();
        void recoverPendingCallsAndIntent();
        void drainNativeActions();
        invalidateCalendarSurface();
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-my-meetings'] });
      }),
      chatRealtime.on('__network_restored', () => {
        void backfillActiveThread();
        void syncBootstrap();
      }),

      chatRealtime.on('presence:update', (data) => {
        const uid = typeof data.userId === 'string' ? data.userId : '';
        if (!uid) return;
        useChatStore.getState().setUserPresence(uid, data.status === 'online');
      }),

      chatRealtime.on('chat:typing', (data) => {
        const tid = typeof data.threadId === 'string' ? data.threadId : '';
        const uid = typeof data.userId === 'string' ? data.userId : '';
        if (!tid || !uid || uid === userId) return;
        useChatStore.getState().setTypingUser(
          tid,
          {
            userId: uid,
            name: typeof data.name === 'string' ? data.name : 'Colleague',
            avatarUrl: extractAvatarUrl(data),
          },
          Boolean(data.isTyping)
        );
      }),

      chatRealtime.on('chat:message', (data) => {
        const inner =
          data.message && typeof data.message === 'object'
            ? (data.message as Record<string, unknown>)
            : data;
        const rawMsg: Record<string, unknown> = {
          ...(typeof data.threadId === 'string' ? { threadId: data.threadId } : {}),
          ...inner,
        };
        const msg = normalizeMessage(rawMsg, userId);
        if (!msg.threadId) return;

        queryClientRef.current.setQueryData<ChatMessage[]>(['chat-messages', msg.threadId], (prev = []) => {
          const exists = prev.some(
            (m) => m.id === msg.id || (msg.clientTempId && m.clientTempId === msg.clientTempId)
          );
          if (exists) {
            return prev.map((m) =>
              m.id === msg.id || (msg.clientTempId && m.clientTempId === msg.clientTempId) ? msg : m
            );
          }
          return [...prev, msg];
        });

        const store = useChatStore.getState();
        if (!msg.mine) {
          chatRealtime.emitDelivered(msg.threadId, [msg.id]);
          const isAppForeground = AppState.currentState === 'active';
          if (store.activeThreadId === msg.threadId && isAppForeground) {
            chatRealtime.emitRead(msg.threadId);
          } else {
            store.setUnreadTotal(store.unreadTotal + 1);
            const previewText =
              msg.content?.trim() ||
              (msg.location ? 'Shared a location' : msg.voiceNote ? 'Sent a voice note' : msg.attachments.length > 0 ? 'Sent an attachment' : 'New message');
            if (!store.preferences.doNotDisturb) {
              if (store.preferences.notificationSound) {
                impactLight();
              }
              if (isAppForeground) {
                store.setInAppNotification({
                  id: msg.id,
                  threadId: msg.threadId,
                  senderName: msg.senderName || 'Colleague',
                  senderAvatar: msg.senderAvatar,
                  body: previewText,
                  createdAt: Date.now(),
                });
              } else {
                void presentChatMessageLocalNotification({
                  threadId: msg.threadId,
                  senderName: msg.senderName || 'Colleague',
                  body: previewText,
                  messageId: msg.id,
                  selfName: useAppStore.getState().user?.fullName || 'You',
                });
              }
            }
          }
        }
        void queryClientRef.current.invalidateQueries({ queryKey: ['chat-conversations'] });
      }),

      chatRealtime.on('chat:system_event', (data) => {
        const tid = typeof data.threadId === 'string' ? data.threadId : '';
        if (tid) {
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-messages', tid] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-group-activity'] });
        }
        void queryClientRef.current.invalidateQueries({ queryKey: ['chat-conversations'] });
      }),

      chatRealtime.on('chat:read', (data) => {
        const tid = typeof data.threadId === 'string' ? data.threadId : '';
        if (tid) {
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-messages', tid] });
        }
        void queryClientRef.current.invalidateQueries({ queryKey: ['chat-conversations'] });
      }),

      chatRealtime.on('chat:delivered', (data) => {
        const tid = typeof data.threadId === 'string' ? data.threadId : '';
        if (tid) {
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-messages', tid] });
        }
      }),

      chatRealtime.on('chat:reaction', (data) => {
        const tid =
          (typeof data.threadId === 'string' && data.threadId) ||
          useChatStore.getState().activeThreadId ||
          '';
        const msgId = typeof data.id === 'string' ? data.id : typeof data.messageId === 'string' ? data.messageId : '';
        if (tid && msgId && Array.isArray(data.reactions)) {
          const normalized = normalizeMessage({ id: msgId, threadId: tid, reactions: data.reactions }, userId);
          queryClientRef.current.setQueryData<ChatMessage[]>(['chat-messages', tid], (prev = []) =>
            prev.map((m) => (m.id === msgId ? { ...m, reactions: normalized.reactions } : m))
          );
        } else if (tid) {
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-messages', tid] });
        }
      }),

      ...[
        'chat:message_edited',
        'chat:message_deleted',
        'chat:message:deleted',
        'chat:message:updated',
        'chat:message_pinned',
        'chat:poll_updated',
        'chat:thread:reply',
      ].map((evt) =>
        chatRealtime.on(evt, (data) => {
          const tid =
            (typeof data.threadId === 'string' && data.threadId) ||
            useChatStore.getState().activeThreadId ||
            '';
          if (tid) {
            void queryClientRef.current.invalidateQueries({ queryKey: ['chat-messages', tid] });
            void queryClientRef.current.invalidateQueries({ queryKey: ['chat-pinned', tid] });
          }
          void queryClientRef.current.invalidateQueries({ queryKey: ['chat-conversations'] });
        })
      ),

      ...['chat:group_created', 'chat:group_updated', 'chat:group_deleted', 'chat:room_revoked', 'chat:preference_updated', 'chat:conversation_pinned'].map(
        (evt) =>
          chatRealtime.on(evt, () => {
            void queryClientRef.current.invalidateQueries({ queryKey: ['chat-conversations'] });
            void queryClientRef.current.invalidateQueries({ queryKey: ['chat-groups'] });
          })
      ),

      chatRealtime.on('chat:block_updated', (data) => {
        if (Array.isArray(data.blockedUserIds)) {
          useChatStore.getState().setBlockedUserIds(data.blockedUserIds as string[]);
        }
        void queryClientRef.current.invalidateQueries({ queryKey: ['chat-conversations'] });
      }),

      chatRealtime.on('meeting:upcoming:sync', () => {
        void queryClientRef.current.invalidateQueries({ queryKey: ['chat-upcoming-meetings'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['hr-meetings-list'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-my-meetings'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-my-action-items'] });
        invalidateCalendarSurface();
      }),

      chatRealtime.on('calendar:reminder-due', (data) => {
        const eventId = typeof data.eventId === 'string' ? data.eventId : undefined;
        invalidateCalendarSurface(eventId);
        void queryClientRef.current.invalidateQueries({ queryKey: ['notifications'] });
      }),

      ...[
        'calendar:event-shared',
        'calendar:event-updated',
        'calendar:event-cancelled',
        'calendar:rsvp-updated',
      ].map((evt) =>
        chatRealtime.on(evt, (data) => {
          const eventId = typeof data.eventId === 'string' ? data.eventId : undefined;
          invalidateCalendarSurface(eventId);
        })
      ),

      ...[
        'calendar:event-deleted',
        'calendar:deleted',
        'calendar:event-revoked',
        'calendar:event-unshared',
      ].map((evt) =>
        chatRealtime.on(evt, () => {
          invalidateCalendarSurface();
        })
      ),

      chatRealtime.on('calendar:synced', (data) => {
        const eventId = typeof data.eventId === 'string' ? data.eventId : undefined;
        invalidateCalendarSurface(eventId);
        void queryClientRef.current.invalidateQueries({ queryKey: ['calendar-booking-appointments'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['calendar-public-booking-slots'] });
      }),

      chatRealtime.on('leave:updated', () => {
        invalidateCalendarSurface();
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-leave-overview'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['me-leaves'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['hr-unified-inbox'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-dashboard'] });
      }),

      // GAP-M030 & P1-NOTIF-009: Cross-device notification, broadcast, maintenance, punch, settings & SOS realtime sync
      ...[
        'notification:new',
        'notification:ack',
        'notification:read',
        'notification:unread',
        'notification:read-all',
        'notification:dismissed',
        'notification:deleted',
        'notification:cleared',
      ].map((evt) =>
        chatRealtime.on(evt, () => {
          void queryClientRef.current.invalidateQueries({ queryKey: ['ess-notifications'] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['platform-active-popups'] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['platform-active-broadcasts'] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['hr-unified-inbox'] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['ess-dashboard'] });
        })
      ),

      ...['popup:new', 'maintenance:updated', 'announcement:published'].map((evt) =>
        chatRealtime.on(evt, () => {
          void queryClientRef.current.invalidateQueries({ queryKey: ['platform-active-popups'] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['platform-active-broadcasts'] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['ess-notifications'] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['ess-dashboard'] });
        })
      ),

      chatRealtime.on('punch:new', () => {
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-dashboard'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-attendance'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['hr-unified-inbox'] });
      }),

      chatRealtime.on('settings.updated', () => {
        void queryClientRef.current.invalidateQueries({ queryKey: ['paydesk-notification-prefs'] });
        void queryClientRef.current.invalidateQueries({ queryKey: ['ess-dashboard'] });
      }),

      ...['field:sos:triggered', 'field:sos:updated'].map((evt) =>
        chatRealtime.on(evt, () => {
          void queryClientRef.current.invalidateQueries({ queryKey: ['hr-field-sos'] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['ess-notifications'] });
          void queryClientRef.current.invalidateQueries({ queryKey: ['hr-unified-inbox'] });
        })
      ),

      // ── Incoming 1:1 & Group Calls ──
      ...['call:incoming', 'call.incoming'].map((evt) =>
        chatRealtime.on(evt, (data) => {
          const callId = typeof data.callId === 'string' ? data.callId : '';
          if (!callId) return;
          const store = useChatStore.getState();
          if (store.activeCall || store.activeGroupMeeting) {
            store.setCallWaitingNotice({
              callId,
              requestedByName: String(data.callerName || 'Colleague'),
              requestedByAvatar: extractAvatarUrl(data),
              threadId: typeof data.threadId === 'string' ? data.threadId : null,
            });
            return;
          }
          const incomingCallType =
            String(data.callType || data.type || 'audio').toLowerCase() === 'video' ? 'video' : 'audio';
          const incomingCallerName = String(data.callerName || 'Colleague');
          const incomingThreadId = typeof data.threadId === 'string' ? data.threadId : null;
          store.setIncomingCall({
            callId,
            callType: incomingCallType,
            isGroupCall: false,
            callerId: String(data.callerId || data.fromUserId || ''),
            callerName: incomingCallerName,
            callerAvatar: extractAvatarUrl(data),
            threadId: incomingThreadId,
            receivedAt: Date.now(),
            isMidCallInvite: Boolean(data.isAdditionalParticipant || data.isMidCallInvite),
          });
          if (!store.preferences.doNotDisturb) {
            void presentIncomingCallLocalNotification({
              callId,
              callerName: incomingCallerName,
              callType: incomingCallType,
              isGroupCall: false,
              threadId: incomingThreadId,
            });
          }
        })
      ),

      chatRealtime.on('group-call:incoming', (data) => {
        const callId = typeof data.callId === 'string' ? data.callId : '';
        if (!callId) return;
        const store = useChatStore.getState();
        if (store.activeCall || store.activeGroupMeeting) return;
        const groupCallType =
          String(data.callType || 'video').toLowerCase() === 'audio' ? 'audio' : 'video';
        const groupCallerName = String(data.callerName || 'Colleague');
        const groupTitle = typeof data.groupName === 'string' ? data.groupName : 'Group Meeting';
        store.setIncomingCall({
          callId,
          callType: groupCallType,
          isGroupCall: true,
          callerId: String(data.callerId || ''),
          callerName: groupCallerName,
          callerAvatar: extractAvatarUrl(data),
          groupId: typeof data.groupId === 'string' ? data.groupId : null,
          groupName: groupTitle,
          groupAvatarUrl: typeof data.groupAvatarUrl === 'string' ? data.groupAvatarUrl : null,
          receivedAt: Date.now(),
        });
        if (!store.preferences.doNotDisturb) {
          void presentIncomingCallLocalNotification({
            callId,
            callerName: groupCallerName,
            callType: groupCallType,
            isGroupCall: true,
            groupName: groupTitle,
          });
        }
      }),

      ...['call:cancelled', 'call.cancelled', 'call:timeout', 'call.timeout', 'call:answered_elsewhere', 'call.answered_elsewhere'].map(
        (evt) =>
          chatRealtime.on(evt, (data) => {
            const callId = typeof data.callId === 'string' ? data.callId : '';
            const store = useChatStore.getState();
            void dismissIncomingCallLocalNotification(callId || store.incomingCall?.callId);
            if (store.incomingCall && (!callId || store.incomingCall.callId === callId)) {
              store.setIncomingCall(null);
            }
          })
      ),

      chatRealtime.on('call:busy', (data) => {
        useChatStore.getState().setBusyNotice({
          targetName: String(data.targetName || data.requestedByName || 'Colleague'),
          targetAvatar: extractAvatarUrl(data),
          reason: typeof data.reason === 'string' ? data.reason : 'User is currently on another call.',
        });
      }),
    ];

    return () => {
      cancelled = true;
      clearInterval(typingPrune);
      clearInterval(pendingCallGuard);
      for (const u of unsubs) {
        try {
          u();
        } catch {
          // ignore
        }
      }
    };
  }, [canChat, token, userId, tenantId]);

  return <>{children}</>;
}
