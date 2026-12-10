import { create } from 'zustand';
import type {
  CallPeerInfo,
  CallSessionState,
  ChatUserPreferences,
  GroupMeetingState,
  InAppNotificationBanner,
  InCallChatMessage,
  IncomingCallPayload,
} from '@/types/chat';

export interface TypingUserEntry {
  userId: string;
  name: string;
  avatarUrl: string | null;
  expiresAt: number;
}

export interface BusyNoticeState {
  targetName: string;
  targetAvatar: string | null;
  reason?: string;
}

export interface CallWaitingNoticeState {
  callId: string;
  requestedByName: string;
  requestedByAvatar: string | null;
  threadId?: string | null;
}

export interface PostCallSummaryState {
  name: string;
  avatarUrl: string | null;
  callType: 'audio' | 'video';
  durationSeconds: number;
  status: string;
  targetUserId?: string | null;
  threadId?: string | null;
}

interface ChatStoreState {
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
  activeThreadId: string | null;
  unreadTotal: number;
  onlineUserIds: Record<string, boolean>;
  typingByThread: Record<string, TypingUserEntry[]>;
  preferences: ChatUserPreferences;
  blockedUserIds: string[];

  incomingCall: IncomingCallPayload | null;
  activeCall: CallSessionState | null;
  activeGroupMeeting: GroupMeetingState | null;
  callMinimized: boolean;
  busyNotice: BusyNoticeState | null;
  callWaitingNotice: CallWaitingNoticeState | null;
  postCallSummary: PostCallSummaryState | null;
  inCallMessages: InCallChatMessage[];
  inCallChatUnread: number;
  inCallChatOpen: boolean;
  inAppNotification: InAppNotificationBanner | null;

  setConnectionStatus: (status: ChatStoreState['connectionStatus']) => void;
  setActiveThreadId: (threadId: string | null) => void;
  setUnreadTotal: (count: number) => void;
  setOnlineUsers: (ids: string[]) => void;
  setUserPresence: (userId: string, online: boolean) => void;
  setTypingUser: (threadId: string, entry: { userId: string; name: string; avatarUrl: string | null }, isTyping: boolean) => void;
  pruneExpiredTyping: () => void;
  setPreferences: (prefs: ChatUserPreferences) => void;
  setBlockedUserIds: (ids: string[]) => void;

  setIncomingCall: (call: IncomingCallPayload | null) => void;
  setActiveCall: (call: CallSessionState | null) => void;
  patchActiveCall: (patch: Partial<CallSessionState>) => void;
  setActiveGroupMeeting: (meeting: GroupMeetingState | null) => void;
  patchActiveGroupMeeting: (patch: Partial<GroupMeetingState>) => void;
  upsertGroupMeetingParticipant: (peer: CallPeerInfo) => void;
  removeGroupMeetingParticipant: (userId: string) => void;
  setCallMinimized: (minimized: boolean) => void;
  setBusyNotice: (notice: BusyNoticeState | null) => void;
  setCallWaitingNotice: (notice: CallWaitingNoticeState | null) => void;
  setPostCallSummary: (summary: PostCallSummaryState | null) => void;
  appendInCallMessage: (msg: InCallChatMessage) => void;
  clearInCallMessages: () => void;
  setInCallChatOpen: (open: boolean) => void;
  setInAppNotification: (banner: InAppNotificationBanner | null) => void;
  resetChatState: () => void;
}

const DEFAULT_PREFS: ChatUserPreferences = {
  activeStatus: true,
  notificationSound: true,
  doNotDisturb: false,
};

export const useChatStore = create<ChatStoreState>((set) => ({
  connectionStatus: 'disconnected',
  activeThreadId: null,
  unreadTotal: 0,
  onlineUserIds: {},
  typingByThread: {},
  preferences: DEFAULT_PREFS,
  blockedUserIds: [],

  incomingCall: null,
  activeCall: null,
  activeGroupMeeting: null,
  callMinimized: false,
  busyNotice: null,
  callWaitingNotice: null,
  postCallSummary: null,
  inCallMessages: [],
  inCallChatUnread: 0,
  inCallChatOpen: false,
  inAppNotification: null,

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setActiveThreadId: (activeThreadId) => set({ activeThreadId }),
  setUnreadTotal: (unreadTotal) => set({ unreadTotal: Math.max(0, unreadTotal) }),

  setOnlineUsers: (ids) => {
    const map: Record<string, boolean> = {};
    for (const id of ids) {
      if (id) map[id] = true;
    }
    set({ onlineUserIds: map });
  },

  setUserPresence: (userId, online) =>
    set((s) => {
      const next = { ...s.onlineUserIds };
      if (online) next[userId] = true;
      else delete next[userId];
      return { onlineUserIds: next };
    }),

  setTypingUser: (threadId, entry, isTyping) =>
    set((s) => {
      const list = (s.typingByThread[threadId] || []).filter(
        (item) => item.userId !== entry.userId && item.expiresAt > Date.now()
      );
      if (isTyping) {
        list.push({ ...entry, expiresAt: Date.now() + 4500 });
      }
      return {
        typingByThread: {
          ...s.typingByThread,
          [threadId]: list,
        },
      };
    }),

  pruneExpiredTyping: () =>
    set((s) => {
      const now = Date.now();
      let changed = false;
      const next: Record<string, TypingUserEntry[]> = {};
      for (const [tid, list] of Object.entries(s.typingByThread)) {
        const alive = list.filter((x) => x.expiresAt > now);
        if (alive.length !== list.length) changed = true;
        if (alive.length > 0) next[tid] = alive;
      }
      return changed ? { typingByThread: next } : s;
    }),

  setPreferences: (preferences) => set({ preferences }),
  setBlockedUserIds: (blockedUserIds) => set({ blockedUserIds }),

  setIncomingCall: (incomingCall) => set({ incomingCall }),
  setActiveCall: (activeCall) =>
    set((s) => {
      const sameCall = Boolean(activeCall && s.activeCall && activeCall.callId === s.activeCall.callId);
      return {
        activeCall,
        callMinimized: false,
        inCallMessages: sameCall ? s.inCallMessages : [],
        inCallChatUnread: sameCall ? s.inCallChatUnread : 0,
        inCallChatOpen: sameCall ? s.inCallChatOpen : false,
      };
    }),
  patchActiveCall: (patch) =>
    set((s) => (s.activeCall ? { activeCall: { ...s.activeCall, ...patch } } : s)),

  setActiveGroupMeeting: (activeGroupMeeting) =>
    set((s) => {
      const sameMeet = Boolean(
        activeGroupMeeting && s.activeGroupMeeting && activeGroupMeeting.callId === s.activeGroupMeeting.callId
      );
      return {
        activeGroupMeeting,
        callMinimized: false,
        inCallMessages: sameMeet ? s.inCallMessages : [],
        inCallChatUnread: sameMeet ? s.inCallChatUnread : 0,
        inCallChatOpen: sameMeet ? s.inCallChatOpen : false,
      };
    }),
  patchActiveGroupMeeting: (patch) =>
    set((s) => (s.activeGroupMeeting ? { activeGroupMeeting: { ...s.activeGroupMeeting, ...patch } } : s)),

  upsertGroupMeetingParticipant: (peer) =>
    set((s) => {
      if (!s.activeGroupMeeting) return s;
      const idx = s.activeGroupMeeting.participants.findIndex((p) => p.userId === peer.userId);
      const participants = [...s.activeGroupMeeting.participants];
      if (idx >= 0) participants[idx] = { ...participants[idx], ...peer };
      else participants.push(peer);
      return { activeGroupMeeting: { ...s.activeGroupMeeting, participants } };
    }),

  removeGroupMeetingParticipant: (userId) =>
    set((s) => {
      if (!s.activeGroupMeeting) return s;
      return {
        activeGroupMeeting: {
          ...s.activeGroupMeeting,
          participants: s.activeGroupMeeting.participants.filter((p) => p.userId !== userId),
        },
      };
    }),

  setCallMinimized: (callMinimized) => set({ callMinimized }),
  setBusyNotice: (busyNotice) => set({ busyNotice }),
  setCallWaitingNotice: (callWaitingNotice) => set({ callWaitingNotice }),
  setPostCallSummary: (postCallSummary) => set({ postCallSummary }),

  appendInCallMessage: (msg) =>
    set((s) => {
      if (s.inCallMessages.some((m) => m.id === msg.id)) return s;
      return {
        inCallMessages: [...s.inCallMessages, msg],
        inCallChatUnread: !msg.mine && !s.inCallChatOpen ? s.inCallChatUnread + 1 : s.inCallChatUnread,
      };
    }),

  clearInCallMessages: () => set({ inCallMessages: [], inCallChatUnread: 0, inCallChatOpen: false }),

  setInCallChatOpen: (open) =>
    set((s) => ({
      inCallChatOpen: open,
      inCallChatUnread: open ? 0 : s.inCallChatUnread,
    })),

  setInAppNotification: (inAppNotification) => set({ inAppNotification }),

  resetChatState: () =>
    set({
      connectionStatus: 'disconnected',
      activeThreadId: null,
      unreadTotal: 0,
      onlineUserIds: {},
      typingByThread: {},
      preferences: DEFAULT_PREFS,
      blockedUserIds: [],
      incomingCall: null,
      activeCall: null,
      activeGroupMeeting: null,
      callMinimized: false,
      busyNotice: null,
      callWaitingNotice: null,
      postCallSummary: null,
      inCallMessages: [],
      inCallChatUnread: 0,
      inCallChatOpen: false,
      inAppNotification: null,
    }),
}));
