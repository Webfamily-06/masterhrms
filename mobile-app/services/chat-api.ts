import { Platform } from 'react-native';
import { apiRequest, apiUpload, unwrapData } from '@/services/api';
import { getApiBaseUrl } from '@/services/env';
import { extractAvatarUrl, resolveMediaUrl } from '@/utils/media-url';
import type {
  CallHistoryItem,
  CallType,
  ChatAttachment,
  ChatContact,
  ChatConversation,
  ChatConversationPreference,
  ChatFilePolicy,
  ChatGroup,
  ChatGroupMember,
  ChatGroupRole,
  ChatLocationPayload,
  ChatMessage,
  ChatNotificationLevel,
  ChatOrgTemplateItem,
  ChatOrgTemplateSet,
  ChatParticipantProfile,
  ChatPoll,
  ChatReactionGroup,
  ChatSeenByEntry,
  ChatSharedFile,
  ChatUrlPreview,
  ChatUserPreferences,
  ChatVoiceNote,
  IceServerConfig,
  PusherClientConfig,
  UpcomingMeetingItem,
} from '@/types/chat';

type Rec = Record<string, unknown>;

function asRec(v: unknown): Rec {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {};
}

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}

function asOptStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function asNum(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function asArr<T = Rec>(v: unknown, keys: string[] = ['data', 'items', 'results']): T[] {
  if (Array.isArray(v)) return v as T[];
  const rec = asRec(v);
  for (const k of keys) {
    if (Array.isArray(rec[k])) return rec[k] as T[];
  }
  return [];
}

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

function inferCategory(mime: string, name: string): ChatAttachment['category'] {
  const m = mime.toLowerCase();
  const n = name.toLowerCase();
  if (m.startsWith('image/') || /\.(png|jpe?g|webp|gif|heic|heif)$/.test(n)) return 'image';
  if (m.startsWith('video/') || /\.(mp4|mov|webm|mkv)$/.test(n)) return 'video';
  if (m.startsWith('audio/') || /\.(m4a|aac|mp3|wav|ogg|webm)$/.test(n)) return 'audio';
  if (m.includes('pdf') || /\.(pdf|docx?|xlsx?|pptx?|txt|csv)$/.test(n)) return 'document';
  return 'other';
}

export function normalizeAttachment(raw: unknown): ChatAttachment {
  const r = asRec(raw);
  const name = asStr(r.name || r.fileName || r.originalName, 'Attachment');
  const mimeType = asStr(r.mimeType || r.type || r.contentType, 'application/octet-stream');
  const rawUrl = asStr(r.signedPreviewUrl || r.signedDownloadUrl || r.url || r.fileUrl);
  return {
    id: asOptStr(r.id) ?? undefined,
    mediaId: asOptStr(r.mediaId || r.id) ?? undefined,
    name,
    fileName: asOptStr(r.fileName || r.name) ?? undefined,
    url: resolveMediaUrl(rawUrl) || rawUrl,
    signedDownloadUrl: resolveMediaUrl(asOptStr(r.signedDownloadUrl)),
    signedPreviewUrl: resolveMediaUrl(asOptStr(r.signedPreviewUrl)),
    mimeType,
    size: asNum(r.size || r.fileSize, 0),
    category: inferCategory(mimeType, name),
    deletedForMe: Boolean(r.deletedForMe),
    deletedForEveryone: Boolean(r.deletedForEveryone),
  };
}

export function normalizeMessage(raw: unknown, myUserId?: string | null): ChatMessage {
  const r = asRec(raw);
  const senderId = asStr(r.senderId || r.authorId || asRec(r.sender).id);
  const mine = typeof r.mine === 'boolean' ? r.mine : Boolean(myUserId && senderId && senderId === myUserId);

  const rawReply = r.replyTo ? asRec(r.replyTo) : null;
  const replyTo = rawReply && (rawReply.id || rawReply.content || rawReply.senderName)
    ? {
        id: asStr(rawReply.id),
        senderId: asOptStr(rawReply.senderId),
        senderName: asStr(rawReply.senderName, 'Colleague'),
        senderAvatar: extractAvatarUrl(rawReply),
        content: asStr(rawReply.content || rawReply.text),
        hasAttachment: Boolean(rawReply.hasAttachment || (Array.isArray(rawReply.attachments) && rawReply.attachments.length > 0)),
        hasVoiceNote: Boolean(rawReply.hasVoiceNote || rawReply.voiceNote),
      }
    : null;

  const rawVoice = r.voiceNote ? asRec(r.voiceNote) : null;
  const voiceNote: ChatVoiceNote | null =
    rawVoice && (rawVoice.url || rawVoice.signedUrl || rawVoice.mediaId)
      ? {
          id: asOptStr(rawVoice.id) ?? undefined,
          mediaId: asOptStr(rawVoice.mediaId || rawVoice.id) ?? undefined,
          url: resolveMediaUrl(asOptStr(rawVoice.signedUrl || rawVoice.url)) || asStr(rawVoice.url),
          signedUrl: resolveMediaUrl(asOptStr(rawVoice.signedUrl)),
          duration: asNum(rawVoice.duration, 0),
          size: asNum(rawVoice.size, 0),
          waveform: Array.isArray(rawVoice.waveform) ? (rawVoice.waveform as number[]) : undefined,
          transcript: asOptStr(rawVoice.transcript),
        }
      : null;

  const rawPoll = r.poll ? asRec(r.poll) : null;
  const poll: ChatPoll | null =
    rawPoll && rawPoll.question
      ? {
          question: asStr(rawPoll.question),
          options: asArr(rawPoll.options).map((opt, idx) => {
            const o = asRec(opt);
            const voterIds = Array.isArray(o.voterIds) ? (o.voterIds as string[]) : Array.isArray(o.votes) ? (o.votes as string[]) : [];
            const voteCount = typeof o.votes === 'number' ? o.votes : typeof o.count === 'number' ? o.count : voterIds.length;
            const votedByMe =
              typeof o.votedByMe === 'boolean'
                ? o.votedByMe
                : Boolean(myUserId && voterIds.includes(myUserId));
            return {
              id: asStr(o.id, `opt-${idx}`),
              text: asStr(o.text || o.label),
              votes: voteCount,
              voterIds,
              votedByMe,
            };
          }),
          allowMultiple: Boolean(rawPoll.allowMultiple || rawPoll.multipleChoice),
          isAnonymous: Boolean(rawPoll.isAnonymous || rawPoll.anonymous),
          isClosed: Boolean(rawPoll.isClosed || rawPoll.closed),
          totalVotes: asNum(rawPoll.totalVotes, 0),
        }
      : null;

  const parsedEventMeta =
    typeof r.eventMetadata === 'string'
      ? (() => {
          try {
            return asRec(JSON.parse(r.eventMetadata));
          } catch {
            return null;
          }
        })()
      : r.eventMetadata
        ? asRec(r.eventMetadata)
        : null;

  const rawEventType = asStr(r.eventType || r.systemEventType || parsedEventMeta?.type).toLowerCase();
  const rawLoc = r.location
    ? asRec(r.location)
    : rawEventType === 'location' && parsedEventMeta
      ? parsedEventMeta
      : null;
  let location: ChatLocationPayload | null =
    rawLoc && rawLoc.latitude !== undefined && rawLoc.longitude !== undefined
      ? {
          latitude: asNum(rawLoc.latitude),
          longitude: asNum(rawLoc.longitude),
          placeName: asOptStr(rawLoc.placeName) ?? undefined,
          address: asOptStr(rawLoc.address) ?? undefined,
          accuracyMeters: rawLoc.accuracyMeters !== undefined ? asNum(rawLoc.accuracyMeters) : undefined,
          isLive: Boolean(rawLoc.isLive),
          liveUntil: asOptStr(rawLoc.liveUntil),
        }
      : null;

  // Fallback parser for forwarded or legacy location messages encoded in text:
  // "Location: <place> [13.01869, 80.20676]" or "Live Location (1h): <place> [lat, lng]"
  if (!location) {
    const rawContent = asStr(r.content ?? r.text ?? r.body, '');
    const bracketMatch = rawContent.match(
      /(?:Live\s+Location|Location)[^:]*:\s*(.+?)\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\](?:\s*\(±(\d+)m\))?/i
    );
    if (bracketMatch) {
      const lat = Number(bracketMatch[2]);
      const lng = Number(bracketMatch[3]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        location = {
          latitude: lat,
          longitude: lng,
          placeName: bracketMatch[1].trim() || 'Shared Location',
          address: bracketMatch[1].trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          accuracyMeters: bracketMatch[4] ? Number(bracketMatch[4]) : undefined,
          isLive: /^.*live\s+location/i.test(rawContent),
          liveUntil: null,
        };
      }
    }
  }

  // Normalize reactions (array of groups OR map emoji -> users[])
  const reactions: ChatReactionGroup[] = [];
  const rawReactions =
    typeof r.reactions === 'string'
      ? (() => {
          try {
            return JSON.parse(r.reactions);
          } catch {
            return [];
          }
        })()
      : r.reactions;
  if (Array.isArray(rawReactions)) {
    for (const item of rawReactions) {
      const g = asRec(item);
      const userIds = Array.isArray(g.userIds) ? (g.userIds as string[]) : [];
      const users = asArr(g.users).map((u) => {
        const ur = asRec(u);
        return {
          userId: asStr(ur.userId || ur.id),
          name: asStr(ur.fullName || ur.name, 'Member'),
          avatarUrl: extractAvatarUrl(ur),
        };
      });
      // Backfill any userIds not yet in users[] so count & roster always align
      for (const uid of userIds) {
        if (uid && !users.some((u) => u.userId === uid)) {
          users.push({ userId: uid, name: 'Member', avatarUrl: null });
        }
      }
      const emoji = asStr(g.emoji);
      if (!emoji) continue;
      const count = Math.max(asNum(g.count, 0), userIds.length, users.length);
      if (count <= 0) continue;
      reactions.push({
        emoji,
        count,
        reactedByMe:
          typeof g.reactedByMe === 'boolean'
            ? g.reactedByMe
            : Boolean(myUserId && (userIds.includes(myUserId) || users.some((u) => u.userId === myUserId))),
        users,
      });
    }
  } else if (rawReactions && typeof rawReactions === 'object') {
    for (const [emoji, val] of Object.entries(rawReactions as Rec)) {
      if (!Array.isArray(val) || val.length === 0) continue;
      const users = val.map((entry) => {
        if (typeof entry === 'string') {
          return { userId: entry, name: 'Member', avatarUrl: null };
        }
        const ur = asRec(entry);
        return {
          userId: asStr(ur.userId || ur.id),
          name: asStr(ur.fullName || ur.name, 'Member'),
          avatarUrl: extractAvatarUrl(ur),
        };
      });
      reactions.push({
        emoji,
        count: users.length,
        reactedByMe: Boolean(myUserId && users.some((u) => u.userId === myUserId)),
        users,
      });
    }
  }

  const seenBy: ChatSeenByEntry[] = asArr(r.seenBy).map((s) => {
    const sr = asRec(s);
    return {
      userId: asStr(sr.userId || sr.id),
      name: asStr(sr.name || sr.fullName, 'Member'),
      avatarUrl: extractAvatarUrl(sr),
      readAt: asOptStr(sr.readAt || sr.seenAt),
    };
  });

  const isStarredBy = Array.isArray(r.isStarredBy) ? (r.isStarredBy as string[]) : [];
  const isStarred =
    typeof r.isStarred === 'boolean'
      ? r.isStarred
      : typeof r.starred === 'boolean'
        ? r.starred
        : Boolean(myUserId && isStarredBy.includes(myUserId));

  const editHistory = asArr(r.editHistory).map((e) => {
    const er = asRec(e);
    return {
      content: asStr(er.content || er.previousContent),
      editedAt: asStr(er.editedAt || er.createdAt),
    };
  });

  const urlPreviews: ChatUrlPreview[] = asArr(r.urlPreviews).map((p) => {
    const pr = asRec(p);
    return {
      url: asStr(pr.url),
      title: asOptStr(pr.title) ?? undefined,
      description: asOptStr(pr.description) ?? undefined,
      image: resolveMediaUrl(asOptStr(pr.image)),
      siteName: asOptStr(pr.siteName) ?? undefined,
    };
  });

  const rawStatus = asStr(r.deliveryStatus || r.status, 'sent').toLowerCase();
  const deliveryStatus: ChatMessage['deliveryStatus'] =
    rawStatus === 'pending' ||
    rawStatus === 'sent' ||
    rawStatus === 'delivered' ||
    rawStatus === 'seen' ||
    rawStatus === 'read' ||
    rawStatus === 'scheduled' ||
    rawStatus === 'failed'
      ? (rawStatus as ChatMessage['deliveryStatus'])
      : 'sent';

  return {
    id: asStr(r.id || r._id, `msg-${Date.now()}`),
    clientTempId: asOptStr(r.clientTempId) ?? undefined,
    threadId: asStr(r.threadId || r.conversationId || r.groupId),
    senderId,
    senderName: asStr(r.senderName || r.authorName || asRec(r.sender).name, ''),
    senderAvatar: extractAvatarUrl(r),
    mine,
    content: asStr(r.content ?? r.text ?? r.body, ''),
    createdAt: asStr(r.createdAt || r.sentAt || r.time, new Date().toISOString()),
    updatedAt: asOptStr(r.updatedAt),
    isEdited: Boolean(r.isEdited || editHistory.length > 0),
    editHistory,
    isDeleted: Boolean(r.isDeleted || r.deletedForEveryone),
    isPinned: Boolean(r.isPinned),
    isStarred,
    isSystemEvent: Boolean(r.isSystemEvent),
    systemEventType: asOptStr(r.eventType || r.systemEventType || parsedEventMeta?.type),
    eventMetadata: parsedEventMeta,
    deliveryStatus,
    replyToId: asOptStr(r.replyToId || rawReply?.id),
    replyTo,
    attachments: asArr(r.attachments).map(normalizeAttachment),
    voiceNote,
    poll,
    location,
    urlPreviews,
    reactions,
    seenBy,
    mentions: Array.isArray(r.mentions) ? (r.mentions as string[]) : [],
    threadReplyCount: asNum(r.threadReplyCount || r.replyCount, 0),
    scheduledFor: asOptStr(r.scheduledFor),
    forwardedFrom: asOptStr(r.forwardedFrom || asRec(r.eventMetadata).forwardedFromSender),
  };
}

export function normalizeConversation(raw: unknown): ChatConversation {
  const r = asRec(raw);
  const rawType = asStr(r.type || r.kind, 'direct').toLowerCase();
  const isGroup = rawType === 'group' || rawType === 'channel' || Boolean(r.isGroup || r.groupId);
  const threadId = asStr(r.threadId || r.id || r._id);
  const memberPreviews = asArr(r.memberPreviews || r.members).slice(0, 4).map((m) => {
    const mr = asRec(m);
    return {
      userId: asStr(mr.userId || mr.id),
      name: asStr(mr.name || mr.fullName, 'Member'),
      avatarUrl: extractAvatarUrl(mr),
    };
  });
  const rawLevel = asStr(r.notificationLevel, 'all').toLowerCase();
  const notificationLevel: ChatNotificationLevel =
    rawLevel === 'mentions' || rawLevel === 'none' ? rawLevel : 'all';

  return {
    threadId,
    type: isGroup ? 'group' : 'direct',
    name: asStr(r.name || r.title || r.participantName, isGroup ? 'Team Group' : 'Colleague'),
    subtitle: asStr(r.designation || r.role || r.department || r.description, isGroup ? 'Group' : 'Direct'),
    avatarUrl: extractAvatarUrl(r),
    targetUserId: !isGroup
      ? asOptStr(r.targetUserId || r.otherParticipantId || r.participantId || r.userId || r.id)
      : null,
    groupId: isGroup ? asOptStr(r.groupId || r.id || (threadId.startsWith('group_') ? threadId.slice(6) : threadId)) : null,
    lastMessage: asStr(r.lastMessage || r.preview, 'No messages yet'),
    lastMessageAt: asOptStr(r.lastMessageAt || r.lastMessageTime || r.updatedAt || r.time),
    lastMessageSender: asOptStr(r.lastMessageSender),
    lastMessageSenderAvatar: resolveMediaUrl(asOptStr(r.lastMessageSenderAvatar)),
    unreadCount: asNum(r.unreadCount ?? r.unread, 0),
    markedUnread: Boolean(r.markedUnread),
    isPinned: Boolean(r.isPinned),
    isMuted: Boolean(r.isMuted),
    mutedUntil: asOptStr(r.mutedUntil),
    isArchived: Boolean(r.isArchived),
    isRestricted: Boolean(r.isRestricted),
    isBlocked: Boolean(r.isBlocked),
    isOnline: Boolean(r.isOnline || r.online || r.status === 'online'),
    isAnnouncementOnly: Boolean(r.isAnnouncementOnly),
    notificationLevel,
    disappearingTtlSeconds: r.disappearingTtlSeconds ? asNum(r.disappearingTtlSeconds) : null,
    memberCount: asNum(r.memberCount, memberPreviews.length),
    memberPreviews,
    myRole: (asOptStr(r.myRole) as ChatGroupRole | null) ?? null,
  };
}

export function normalizeGroup(raw: unknown): ChatGroup {
  const r = asRec(raw);
  const id = asStr(r.id || r.groupId);
  const members: ChatGroupMember[] = asArr(r.members).map((m) => {
    const mr = asRec(m);
    const roleRaw = asStr(mr.role, 'member').toLowerCase();
    const role: ChatGroupRole =
      roleRaw === 'owner' || roleRaw === 'admin' || roleRaw === 'moderator' ? roleRaw : 'member';
    return {
      id: asStr(mr.id || mr.userId),
      userId: asStr(mr.userId || mr.id),
      name: asStr(mr.name || mr.fullName, 'Member'),
      email: asStr(mr.email),
      designation: asStr(mr.designation || mr.title),
      department: asStr(mr.department),
      avatarUrl: extractAvatarUrl(mr),
      role,
      isOnline: Boolean(mr.isOnline || mr.online || mr.status === 'online'),
      joinedAt: asOptStr(mr.joinedAt || mr.createdAt),
    };
  });

  return {
    id,
    threadId: asStr(r.threadId, id.startsWith('group_') ? id : `group_${id}`),
    name: asStr(r.name, 'Group'),
    description: asStr(r.description),
    avatarUrl: extractAvatarUrl(r),
    category: asOptStr(r.category),
    ownerId: asOptStr(r.ownerId || r.createdById),
    isAnnouncementOnly: Boolean(r.isAnnouncementOnly),
    isArchived: Boolean(r.isArchived),
    maxMembers: asNum(r.maxMembers, 250),
    memberCount: asNum(r.memberCount, members.length),
    unreadCount: asNum(r.unreadCount, 0),
    isPinned: Boolean(r.isPinned),
    isMuted: Boolean(r.isMuted),
    myRole: (asOptStr(r.myRole) as ChatGroupRole | null) ?? null,
    inviteToken: asOptStr(r.inviteToken),
    inviteExpiresAt: asOptStr(r.inviteExpiresAt),
    lastMessage: asStr(r.lastMessage, 'No messages yet'),
    lastMessageAt: asOptStr(r.lastMessageAt || r.updatedAt),
    lastMessageSender: asOptStr(r.lastMessageSender),
    lastMessageSenderAvatar: resolveMediaUrl(asOptStr(r.lastMessageSenderAvatar)),
    members,
  };
}

export function normalizeContact(raw: unknown): ChatContact {
  const r = asRec(raw);
  return {
    id: asStr(r.id || r.userId || r.employeeId),
    userId: asStr(r.userId || r.id),
    hasAccount: Boolean(r.userId),
    employeeId: asOptStr(r.employeeId),
    employeeCode: asStr(r.employeeCode),
    name: asStr(r.name || r.fullName, 'Employee'),
    email: asStr(r.email),
    phone: asStr(r.phone),
    designation: asStr(r.designation || r.title),
    department: asStr(r.department, 'General'),
    departmentId: asOptStr(r.departmentId),
    branch: asStr(r.branch),
    branchId: asOptStr(r.branchId),
    managerId: asOptStr(r.managerId),
    managerName: asOptStr(r.managerName),
    managerAvatarUrl: resolveMediaUrl(asOptStr(r.managerAvatarUrl)),
    avatarUrl: extractAvatarUrl(r),
    isOnline: Boolean(r.isOnline || r.online || r.status === 'online'),
    statusText: asStr(r.statusText),
    threadId: asOptStr(r.threadId),
    lastMessage: asOptStr(r.lastMessage),
    time: asOptStr(r.time),
    unread: asNum(r.unread, 0),
  };
}

export function normalizeCallHistory(raw: unknown): CallHistoryItem {
  const r = asRec(raw);
  const rawDir = asStr(r.direction, 'outgoing').toLowerCase();
  const direction: CallHistoryItem['direction'] =
    rawDir === 'incoming' || rawDir === 'group' ? rawDir : 'outgoing';
  const contactAvatar =
    resolveMediaUrl(asOptStr(r.contactAvatarUrl)) ||
    resolveMediaUrl(asOptStr(r.callerAvatarUrl)) ||
    resolveMediaUrl(asOptStr(r.receiverAvatarUrl)) ||
    extractAvatarUrl(r);
  return {
    id: asStr(r.id || r.callSessionId),
    callSessionId: asStr(r.callSessionId || r.id),
    threadId: asOptStr(r.threadId),
    callType: asStr(r.callType, 'audio').toLowerCase() === 'video' ? 'video' : 'audio',
    direction,
    status: asStr(r.status, 'completed'),
    durationSeconds: asNum(r.durationSeconds || r.duration, 0),
    startedAt: asStr(r.startedAt || r.createdAt, new Date().toISOString()),
    endedAt: asOptStr(r.endedAt),
    contactId: asOptStr(r.contactId || r.receiverId || r.callerId),
    contactName: asStr(r.contactName || r.groupName || r.receiverName || r.callerName, 'Colleague'),
    contactAvatarUrl: contactAvatar,
    callerId: asOptStr(r.callerId),
    callerName: asStr(r.callerName, 'Colleague'),
    callerAvatarUrl: resolveMediaUrl(asOptStr(r.callerAvatarUrl)),
    receiverId: asOptStr(r.receiverId),
    receiverName: asStr(r.receiverName, 'Colleague'),
    receiverAvatarUrl: resolveMediaUrl(asOptStr(r.receiverAvatarUrl)),
    isGroupCall: Boolean(r.isGroupCall || r.groupId),
    groupId: asOptStr(r.groupId),
    groupName: asOptStr(r.groupName),
  };
}

// ── Complete 100-Endpoint Master HRMS Chat & Calling API Client ──────────────

export const chatApi = {
  // 1. Policy, Presence & Global Preferences
  async getFilePolicy(): Promise<ChatFilePolicy> {
    const res = asRec(await apiRequest('/api/chat/file-policy'));
    return {
      prohibitedExtensions: Array.isArray(res.prohibitedExtensions) ? (res.prohibitedExtensions as string[]) : [],
      maxFileSizeBytes: asNum(res.maxFileSizeBytes, 30 * 1024 * 1024),
      maxAttachmentsPerMessage: asNum(res.maxAttachmentsPerMessage, 10),
      allowedCategories: Array.isArray(res.allowedCategories) ? (res.allowedCategories as string[]) : [],
    };
  },

  async getPresence(passive = false): Promise<string[]> {
    const res = asRec(await apiRequest(`/api/chat/presence${qs({ passive: passive ? 1 : undefined })}`));
    return Array.isArray(res.onlineUserIds) ? (res.onlineUserIds as string[]) : [];
  },

  async updatePresence(status: 'online' | 'offline'): Promise<string[]> {
    const res = asRec(await apiRequest('/api/chat/presence', { method: 'POST', body: { status } }));
    return Array.isArray(res.onlineUserIds) ? (res.onlineUserIds as string[]) : [];
  },

  async getUserPreferences(): Promise<ChatUserPreferences> {
    const res = asRec(await apiRequest('/api/chat/user-preferences'));
    const p = asRec(res.preferences || res);
    return {
      activeStatus: p.activeStatus !== false,
      notificationSound: p.notificationSound !== false,
      doNotDisturb: Boolean(p.doNotDisturb),
      updatedAt: asOptStr(p.updatedAt) ?? undefined,
    };
  },

  async updateUserPreferences(patch: Partial<ChatUserPreferences>): Promise<ChatUserPreferences> {
    const res = asRec(await apiRequest('/api/chat/user-preferences', { method: 'PATCH', body: patch }));
    const p = asRec(res.preferences || res);
    return {
      activeStatus: p.activeStatus !== false,
      notificationSound: p.notificationSound !== false,
      doNotDisturb: Boolean(p.doNotDisturb),
      updatedAt: asOptStr(p.updatedAt) ?? undefined,
    };
  },

  // 2. Contacts & Participant Profile
  async getParticipantProfile(id: string): Promise<ChatParticipantProfile> {
    const res = asRec(await apiRequest(`/api/chat/participant/${encodeURIComponent(id)}`));
    const mgr = res.reportingManager ? asRec(res.reportingManager) : null;
    return {
      id: asStr(res.id, id),
      userId: asStr(res.userId, id),
      employeeId: asOptStr(res.employeeId),
      employeeCode: asStr(res.employeeCode),
      name: asStr(res.name, 'Employee'),
      email: asStr(res.email),
      phone: asStr(res.phone),
      department: asStr(res.department),
      departmentId: asOptStr(res.departmentId),
      branch: asStr(res.branch),
      branchId: asOptStr(res.branchId),
      designation: asStr(res.designation),
      reportingManager: mgr && mgr.name
        ? {
            id: asStr(mgr.id),
            userId: asOptStr(mgr.userId),
            employeeCode: asStr(mgr.employeeCode),
            name: asStr(mgr.name),
            designation: asStr(mgr.designation),
            avatarUrl: extractAvatarUrl(mgr),
          }
        : null,
      avatarUrl: extractAvatarUrl(res),
      isOnline: Boolean(res.isOnline || res.status === 'online'),
      status: asStr(res.status, 'offline'),
      statusText: asStr(res.statusText),
      employmentType: asStr(res.employmentType),
      joinedAt: asOptStr(res.joinedAt),
      bio: asStr(res.bio),
    };
  },

  async getContacts(params?: { search?: string; departmentId?: string; branchId?: string; page?: number; limit?: number }): Promise<ChatContact[]> {
    const res = await apiRequest(`/api/chat/contacts${qs({
      search: params?.search,
      departmentId: params?.departmentId,
      branchId: params?.branchId,
      page: params?.page,
      limit: params?.limit,
    })}`);
    return asArr(res, ['contacts', 'data', 'items']).map(normalizeContact);
  },

  // 3. Conversations, Preferences, Pinning, Blocks & Reports
  async getConversations(params?: {
    filter?: 'all' | 'unread' | 'archived' | 'muted' | 'groups' | 'direct';
    includeArchived?: boolean;
    page?: number;
    limit?: number;
  }): Promise<ChatConversation[]> {
    const res = await apiRequest(`/api/chat/conversations${qs({
      filter: params?.filter,
      includeArchived: params?.includeArchived ? 'true' : undefined,
      page: params?.page,
      limit: params?.limit,
    })}`);
    return asArr(res, ['conversations', 'threads', 'data', 'items']).map(normalizeConversation);
  },

  async createDirectConversation(targetUserId: string): Promise<{
    threadId: string;
    targetUserId: string;
    name: string;
    avatarUrl: string | null;
    designation: string;
    department: string;
  }> {
    const res = asRec(await apiRequest('/api/chat/conversations/direct', {
      method: 'POST',
      body: { targetUserId },
    }));
    return {
      threadId: asStr(res.threadId),
      targetUserId: asStr(res.targetUserId || res.otherParticipantId || targetUserId),
      name: asStr(res.name || res.title, 'Colleague'),
      avatarUrl: extractAvatarUrl(res),
      designation: asStr(res.designation),
      department: asStr(res.department),
    };
  },

  async getConversationPreferences(): Promise<ChatConversationPreference[]> {
    const res = await apiRequest('/api/chat/conversations/preferences');
    return asArr(res, ['preferences', 'data']).map((p) => {
      const r = asRec(p);
      return {
        threadId: asStr(r.threadId),
        isMuted: Boolean(r.isMuted),
        mutedUntil: asOptStr(r.mutedUntil),
        isArchived: Boolean(r.isArchived),
        isRestricted: Boolean(r.isRestricted),
        markedUnread: Boolean(r.markedUnread),
        notificationLevel: (asStr(r.notificationLevel, 'all') as ChatNotificationLevel),
      };
    });
  },

  async updateConversationPreferences(
    threadId: string,
    patch: {
      isMuted?: boolean;
      durationHours?: number | null;
      mutedUntil?: string | null;
      isArchived?: boolean;
      markedUnread?: boolean;
      notificationLevel?: ChatNotificationLevel;
      isRestricted?: boolean;
    }
  ): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/conversations/${encodeURIComponent(threadId)}/preferences`, {
        method: 'PATCH',
        body: patch,
      })
    );
  },

  async getBlocks(): Promise<string[]> {
    const res = asRec(await apiRequest('/api/chat/blocks'));
    return Array.isArray(res.blockedUserIds) ? (res.blockedUserIds as string[]) : [];
  },

  async setUserBlocked(targetUserId: string, blocked: boolean): Promise<{ isBlocked: boolean; blockedUserIds: string[] }> {
    const res = blocked
      ? asRec(await apiRequest(`/api/chat/users/${encodeURIComponent(targetUserId)}/block`, { method: 'POST', body: { blocked: true } }))
      : asRec(await apiRequest(`/api/chat/users/${encodeURIComponent(targetUserId)}/block`, { method: 'DELETE' }));
    return {
      isBlocked: Boolean(res.isBlocked),
      blockedUserIds: Array.isArray(res.blockedUserIds) ? (res.blockedUserIds as string[]) : [],
    };
  },

  async reportUser(targetUserId: string, payload: { threadId?: string; reason: string; details?: string }): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/users/${encodeURIComponent(targetUserId)}/report`, {
        method: 'POST',
        body: payload,
      })
    );
  },

  async togglePinConversation(threadId: string): Promise<{ isPinned: boolean }> {
    const res = asRec(await apiRequest(`/api/chat/conversations/${encodeURIComponent(threadId)}/pin`, { method: 'POST' }));
    return { isPinned: Boolean(res.isPinned) };
  },

  async getPinnedConversations(): Promise<string[]> {
    const res = await apiRequest('/api/chat/conversations/pinned');
    return Array.isArray(res) ? (res as string[]) : asArr<string>(res, ['pinned', 'data']);
  },

  // 4. Groups & HRMS Org Templates
  async getGroups(params?: { search?: string; includeArchived?: boolean }): Promise<ChatGroup[]> {
    const res = await apiRequest(`/api/chat/groups${qs({
      search: params?.search,
      includeArchived: params?.includeArchived ? 'true' : undefined,
    })}`);
    return asArr(res, ['groups', 'data']).map(normalizeGroup);
  },

  async createGroup(payload: {
    name: string;
    description?: string;
    avatarUrl?: string | null;
    memberIds: string[];
    category?: string;
    isAnnouncementOnly?: boolean;
    maxMembers?: number;
  }): Promise<ChatGroup> {
    const res = await apiRequest('/api/chat/groups', { method: 'POST', body: payload });
    return normalizeGroup(unwrapData(res, res));
  },

  async getOrgGroupTemplates(): Promise<ChatOrgTemplateSet> {
    const res = asRec(await apiRequest('/api/chat/hrms/group-templates'));
    const mapItems = (arr: unknown, fallbackType: ChatOrgTemplateItem['templateType']): ChatOrgTemplateItem[] =>
      asArr(arr).map((item, idx) => {
        const r = asRec(item);
        return {
          id: asStr(r.id || r.sourceEntityId, `${fallbackType}-${idx}`),
          templateType: (asStr(r.templateType, fallbackType) as ChatOrgTemplateItem['templateType']),
          sourceEntityId: asOptStr(r.sourceEntityId || r.id) ?? undefined,
          name: asStr(r.name || r.label, 'Org Group'),
          description: asOptStr(r.description) ?? undefined,
          memberCount: asNum(r.memberCount ?? r.count, 0),
          existingGroupId: asOptStr(r.existingGroupId),
        };
      });
    return {
      departments: mapItems(res.departments, 'department'),
      branches: mapItems(res.branches, 'branch'),
      projects: mapItems(res.projects, 'project'),
      cohorts: mapItems(res.cohorts, 'leadership'),
      special: mapItems(res.special, 'hr'),
      templates: mapItems(res.templates, 'department'),
    };
  },

  async createGroupFromOrg(payload: {
    templateType: ChatOrgTemplateItem['templateType'];
    sourceEntityId?: string;
    name?: string;
    description?: string;
    syncMembers?: boolean;
    isAnnouncementOnly?: boolean;
  }): Promise<{ created: boolean; syncedAddedCount: number; group: ChatGroup }> {
    const res = asRec(await apiRequest('/api/chat/hrms/groups/from-org', { method: 'POST', body: payload }));
    return {
      created: Boolean(res.created),
      syncedAddedCount: asNum(res.syncedAddedCount, 0),
      group: normalizeGroup(res.group || res),
    };
  },

  async getGroup(groupId: string): Promise<ChatGroup> {
    const res = await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}`);
    return normalizeGroup(unwrapData(res, res));
  },

  async getGroupMembers(groupId: string, params?: { search?: string; page?: number; limit?: number }): Promise<{
    members: ChatGroupMember[];
    total: number;
  }> {
    const res = asRec(
      await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/members${qs({
        search: params?.search,
        page: params?.page,
        limit: params?.limit,
      })}`)
    );
    const members = asArr(res.members).map((m) => {
      const mr = asRec(m);
      return {
        id: asStr(mr.id || mr.userId),
        userId: asStr(mr.userId || mr.id),
        name: asStr(mr.name || mr.fullName, 'Member'),
        email: asStr(mr.email),
        designation: asStr(mr.designation),
        department: asStr(mr.department),
        avatarUrl: extractAvatarUrl(mr),
        role: (asStr(mr.role, 'member') as ChatGroupRole),
        isOnline: Boolean(mr.isOnline || mr.status === 'online'),
        joinedAt: asOptStr(mr.joinedAt),
      };
    });
    return { members, total: asNum(res.total, members.length) };
  },

  async updateGroup(
    groupId: string,
    patch: { name?: string; description?: string; avatarUrl?: string | null; isAnnouncementOnly?: boolean; maxMembers?: number }
  ): Promise<ChatGroup> {
    const res = await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}`, { method: 'PATCH', body: patch });
    return normalizeGroup(unwrapData(res, res));
  },

  async archiveGroup(groupId: string, isArchived = true): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/archive`, { method: 'POST', body: { isArchived } }));
  },

  async deleteGroup(groupId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}`, { method: 'DELETE' }));
  },

  async addGroupMembers(groupId: string, memberIds: string[]): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/members`, { method: 'POST', body: { memberIds } }));
  },

  async removeGroupMember(groupId: string, userId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' }));
  },

  async updateGroupMemberRole(groupId: string, userId: string, role: ChatGroupRole): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}/role`, {
        method: 'PATCH',
        body: { role },
      })
    );
  },

  async transferGroupOwnership(groupId: string, newOwnerId: string): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/transfer-ownership`, {
        method: 'POST',
        body: { newOwnerId },
      })
    );
  },

  async leaveGroup(groupId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/leave`, { method: 'POST' }));
  },

  async muteGroup(groupId: string, payload: { isMuted?: boolean; durationHours?: number }): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/mute`, { method: 'POST', body: payload }));
  },

  async createInviteLink(groupId: string, expiresInHours = 72): Promise<{ inviteToken: string; inviteExpiresAt: string | null }> {
    const res = asRec(
      await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/invite-link`, {
        method: 'POST',
        body: { expiresInHours },
      })
    );
    return { inviteToken: asStr(res.inviteToken), inviteExpiresAt: asOptStr(res.inviteExpiresAt) };
  },

  async revokeInviteLink(groupId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/invite-link`, { method: 'DELETE' }));
  },

  async joinGroupByInvite(inviteCode: string): Promise<{ alreadyMember: boolean; group: ChatGroup }> {
    const res = asRec(
      await apiRequest('/api/chat/groups/join-by-invite', {
        method: 'POST',
        body: { inviteCode },
      })
    );
    return { alreadyMember: Boolean(res.alreadyMember), group: normalizeGroup(res.group || res) };
  },

  async getGroupActivity(groupId: string, myUserId?: string | null): Promise<ChatMessage[]> {
    const res = await apiRequest(`/api/chat/groups/${encodeURIComponent(groupId)}/activity`);
    return asArr(res, ['activity', 'messages', 'data']).map((m) => normalizeMessage(m, myUserId));
  },

  // 5. Messaging, Uploads, Search & Location
  async uploadAttachments(
    files: Array<{ uri: string; name: string; type: string; file?: Blob | File }>,
    threadId?: string,
    options?: { onProgress?: (percent: number) => void }
  ): Promise<ChatAttachment[]> {
    const EXT_MIME_MAP: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      gif: 'image/gif',
      heic: 'image/heic',
      heif: 'image/heif',
      avif: 'image/avif',
      bmp: 'image/bmp',
      mp4: 'video/mp4',
      mov: 'video/quicktime',
      m4v: 'video/mp4',
      '3gp': 'video/3gpp',
      webm: 'video/webm',
      mkv: 'video/x-matroska',
      avi: 'video/x-msvideo',
      m4a: 'audio/mp4',
      aac: 'audio/aac',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      ogg: 'audio/ogg',
      opus: 'audio/ogg',
      caf: 'audio/x-caf',
      amr: 'audio/amr',
      flac: 'audio/flac',
      pdf: 'application/pdf',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xls: 'application/vnd.ms-excel',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ppt: 'application/vnd.ms-powerpoint',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      txt: 'text/plain',
      csv: 'text/csv',
      rtf: 'application/rtf',
      zip: 'application/zip',
    };
    const MIME_EXT_MAP: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/heic': 'heic',
      'image/heif': 'heif',
      'video/mp4': 'mp4',
      'video/quicktime': 'mov',
      'video/webm': 'webm',
      'video/3gpp': '3gp',
      'audio/mp4': 'm4a',
      'audio/m4a': 'm4a',
      'audio/x-m4a': 'm4a',
      'audio/aac': 'aac',
      'audio/mpeg': 'mp3',
      'audio/wav': 'wav',
      'audio/webm': 'webm',
      'audio/ogg': 'ogg',
      'audio/amr': 'amr',
      'audio/3gpp': '3gp',
      'application/pdf': 'pdf',
      'text/plain': 'txt',
      'text/csv': 'csv',
    };

    const formData = new FormData();
    if (threadId) formData.append('threadId', threadId);
    for (let idx = 0; idx < files.length; idx++) {
      const f = files[idx];
      const rawUri = (f.uri || '').trim();
      const normalizedUri =
        Platform.OS !== 'web' && rawUri.startsWith('/') ? `file://${rawUri}` : rawUri;

      let fileName = (f.name || '').trim();
      const existingExt = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() || '' : '';
      let mimeType = (f.type || '').trim().toLowerCase();
      if ((!mimeType || mimeType === 'application/octet-stream') && existingExt && EXT_MIME_MAP[existingExt]) {
        mimeType = EXT_MIME_MAP[existingExt];
      }
      if (!fileName) {
        const inferredExt = MIME_EXT_MAP[mimeType] || 'bin';
        fileName = `attachment-${Date.now()}-${idx}.${inferredExt}`;
      } else if (!existingExt && MIME_EXT_MAP[mimeType]) {
        fileName = `${fileName}.${MIME_EXT_MAP[mimeType]}`;
      }
      if (!mimeType) {
        mimeType = 'application/octet-stream';
      }

      if (f.file) {
        formData.append('files', f.file, fileName);
      } else if (Platform.OS === 'web') {
        const resp = await fetch(normalizedUri);
        const blob = await resp.blob();
        const typedBlob =
          blob.type || !mimeType ? blob : new Blob([blob], { type: mimeType });
        formData.append('files', typedBlob, fileName);
      } else {
        formData.append(
          'files',
          {
            uri: normalizedUri,
            name: fileName,
            type: mimeType,
          } as unknown as Blob
        );
      }
    }
    const res = asRec(
      await apiUpload('/api/chat/upload', formData, {
        onProgress: options?.onProgress,
        timeoutMs: 120000,
      })
    );
    const list = asArr(res.files || res.data);
    if (list.length > 0) return list.map(normalizeAttachment);
    if (res.url || res.mediaId) return [normalizeAttachment(res)];
    throw new Error('Server did not return uploaded attachment metadata.');
  },

  async getUrlPreview(url: string): Promise<ChatUrlPreview | null> {
    const res = asRec(await apiRequest(`/api/chat/url-preview${qs({ url })}`));
    const p = asRec(res.preview);
    if (!p.url && !p.title) return null;
    return {
      url: asStr(p.url, url),
      title: asOptStr(p.title) ?? undefined,
      description: asOptStr(p.description) ?? undefined,
      image: resolveMediaUrl(asOptStr(p.image)),
      siteName: asOptStr(p.siteName) ?? undefined,
    };
  },

  async getMessages(
    threadId: string,
    params?: { limit?: number; before?: string; after?: string; markRead?: boolean },
    myUserId?: string | null
  ): Promise<{ messages: ChatMessage[]; nextCursor: string | null; hasMore: boolean; seenBy: ChatSeenByEntry[] }> {
    const res = asRec(
      await apiRequest(`/api/chat/conversations/${encodeURIComponent(threadId)}/messages${qs({
        limit: params?.limit ?? 25,
        before: params?.before,
        after: params?.after,
        markRead: params?.markRead === false ? 'false' : undefined,
      })}`)
    );
    const messages = asArr(res, ['messages', 'items', 'data']).map((m) => normalizeMessage(m, myUserId));
    const seenBy = asArr(res.seenBy).map((s) => {
      const sr = asRec(s);
      return {
        userId: asStr(sr.userId || sr.id),
        name: asStr(sr.name, 'Member'),
        avatarUrl: extractAvatarUrl(sr),
        readAt: asOptStr(sr.readAt || sr.seenAt),
      };
    });
    return {
      messages,
      nextCursor: asOptStr(res.nextCursor),
      hasMore: Boolean(res.hasMore),
      seenBy,
    };
  },

  async getPinnedMessages(threadId: string, myUserId?: string | null): Promise<ChatMessage[]> {
    const res = await apiRequest(`/api/chat/messages/${encodeURIComponent(threadId)}/pinned`);
    return asArr(res, ['messages', 'data']).map((m) => normalizeMessage(m, myUserId));
  },

  async getThreadFiles(
    threadId: string,
    params?: { type?: 'all' | 'media' | 'documents'; search?: string; page?: number; limit?: number }
  ): Promise<ChatSharedFile[]> {
    const res = await apiRequest(`/api/chat/messages/${encodeURIComponent(threadId)}/files${qs({
      type: params?.type,
      search: params?.search,
      page: params?.page,
      limit: params?.limit,
    })}`);
    return asArr(res, ['files', 'data']).map((f) => {
      const r = asRec(f);
      return {
        id: asStr(r.id || r.mediaId),
        mediaId: asOptStr(r.mediaId || r.id) ?? undefined,
        messageId: asStr(r.messageId),
        threadId: asStr(r.threadId, threadId),
        name: asStr(r.name || r.fileName, 'File'),
        url: resolveMediaUrl(asOptStr(r.signedPreviewUrl || r.signedDownloadUrl || r.url)) || asStr(r.url),
        signedDownloadUrl: resolveMediaUrl(asOptStr(r.signedDownloadUrl)),
        signedPreviewUrl: resolveMediaUrl(asOptStr(r.signedPreviewUrl)),
        mimeType: asStr(r.mimeType, 'application/octet-stream'),
        size: asNum(r.size, 0),
        senderId: asStr(r.senderId),
        senderName: asStr(r.senderName, 'Member'),
        senderAvatar: extractAvatarUrl(r),
        createdAt: asStr(r.createdAt),
      };
    });
  },

  async globalSearch(
    params: { q: string; threadId?: string; senderId?: string; hasAttachment?: boolean; page?: number; limit?: number },
    myUserId?: string | null
  ): Promise<{ messages: ChatMessage[]; files: ChatSharedFile[]; total: number }> {
    const res = asRec(
      await apiRequest(`/api/chat/search${qs({
        q: params.q,
        threadId: params.threadId,
        senderId: params.senderId,
        hasAttachment: params.hasAttachment ? 'true' : undefined,
        page: params.page,
        limit: params.limit ?? 30,
      })}`)
    );
    const messages = asArr(res.messages || res.results).map((m) => normalizeMessage(m, myUserId));
    const files = asArr(res.files).map((f) => {
      const r = asRec(f);
      return {
        id: asStr(r.id || r.mediaId),
        mediaId: asOptStr(r.mediaId || r.id) ?? undefined,
        messageId: asStr(r.messageId),
        threadId: asStr(r.threadId),
        name: asStr(r.name || r.fileName, 'File'),
        url: resolveMediaUrl(asOptStr(r.signedPreviewUrl || r.signedDownloadUrl || r.url)) || asStr(r.url),
        signedDownloadUrl: resolveMediaUrl(asOptStr(r.signedDownloadUrl)),
        signedPreviewUrl: resolveMediaUrl(asOptStr(r.signedPreviewUrl)),
        mimeType: asStr(r.mimeType, 'application/octet-stream'),
        size: asNum(r.size, 0),
        senderId: asStr(r.senderId),
        senderName: asStr(r.senderName, 'Member'),
        senderAvatar: extractAvatarUrl(r),
        createdAt: asStr(r.createdAt),
      };
    });
    return { messages, files, total: asNum(res.total, messages.length) };
  },

  async searchThreadMessages(threadId: string, query: string, myUserId?: string | null): Promise<ChatMessage[]> {
    const res = await apiRequest(`/api/chat/messages/${encodeURIComponent(threadId)}/search${qs({ q: query })}`);
    return asArr(res, ['results', 'messages', 'data']).map((m) => normalizeMessage(m, myUserId));
  },

  async sendMessage(
    payload: {
      threadId?: string;
      groupId?: string;
      recipientId?: string;
      content?: string;
      attachments?: ChatAttachment[];
      replyToId?: string;
      voiceNote?: ChatVoiceNote;
      poll?: { question: string; options: string[]; allowMultiple?: boolean; isAnonymous?: boolean };
      location?: ChatLocationPayload;
      urlPreviews?: ChatUrlPreview[];
      clientTempId?: string;
      mentions?: string[];
    },
    myUserId?: string | null
  ): Promise<ChatMessage> {
    const res = await apiRequest('/api/chat/messages', { method: 'POST', body: payload });
    return normalizeMessage(unwrapData(res, res), myUserId);
  },

  async searchLocation(q: string): Promise<Array<{ latitude: number; longitude: number; placeName: string; address: string }>> {
    const res = await apiRequest(`/api/chat/location/search${qs({ q })}`);
    return asArr(res, ['results', 'data']).map((r) => ({
      latitude: asNum(r.latitude),
      longitude: asNum(r.longitude),
      placeName: asStr(r.placeName, 'Location'),
      address: asStr(r.address),
    }));
  },

  async reverseGeocode(lat: number, lng: number): Promise<{ placeName: string; address: string }> {
    const res = asRec(await apiRequest(`/api/chat/location/reverse${qs({ lat, lng })}`));
    return { placeName: asStr(res.placeName, 'Current Location'), address: asStr(res.address) };
  },

  async editMessage(messageId: string, content: string, myUserId?: string | null): Promise<ChatMessage> {
    const res = await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}`, {
      method: 'PATCH',
      body: { content },
    });
    return normalizeMessage(unwrapData(res, res), myUserId);
  },

  async forwardBatch(messageId: string, targetThreadIds: string[]): Promise<{ forwardedCount: number; failedCount: number }> {
    const res = asRec(
      await apiRequest('/api/chat/messages/forward-batch', {
        method: 'POST',
        body: { messageId, targetThreadIds },
      })
    );
    return { forwardedCount: asNum(res.forwardedCount), failedCount: asNum(res.failedCount) };
  },

  async togglePinMessage(messageId: string, myUserId?: string | null): Promise<ChatMessage> {
    const res = await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/pin`, { method: 'POST' });
    return normalizeMessage(unwrapData(res, res), myUserId);
  },

  async reactMessage(messageId: string, emoji: string, myUserId?: string | null): Promise<ChatMessage> {
    const res = await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/react`, {
      method: 'POST',
      body: { emoji },
    });
    return normalizeMessage(unwrapData(res, res), myUserId);
  },

  async votePoll(messageId: string, optionId: string): Promise<ChatPoll> {
    const res = asRec(
      await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/poll/vote`, {
        method: 'POST',
        body: { optionId },
      })
    );
    return (res.poll || res) as unknown as ChatPoll;
  },

  async closePoll(messageId: string): Promise<ChatPoll> {
    const res = asRec(await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/poll/close`, { method: 'POST' }));
    return (res.poll || res) as unknown as ChatPoll;
  },

  async acknowledgeDelivered(threadId: string, messageIds: string[]): Promise<Rec> {
    return asRec(await apiRequest('/api/chat/messages/delivered', { method: 'POST', body: { threadId, messageIds } }));
  },

  async markThreadRead(threadId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/conversations/${encodeURIComponent(threadId)}/read`, { method: 'POST' }));
  },

  async deleteMessage(messageId: string, mode: 'me' | 'everyone'): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}${qs({ mode, forEveryone: mode === 'everyone' ? 'true' : undefined })}`, {
        method: 'DELETE',
      })
    );
  },

  // 6. Chat Extensions (Attachments delete, Star, Schedule, Disappearing, Threads, Transcribe, Export, Meetings)
  async deleteAttachment(messageId: string, index: number, scope: 'me' | 'everyone'): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/attachments/${index}${qs({ scope })}`, {
        method: 'DELETE',
      })
    );
  },

  async getStarredMessages(myUserId?: string | null): Promise<ChatMessage[]> {
    const res = await apiRequest('/api/chat/messages/starred');
    return asArr(res, ['messages', 'data']).map((m) => normalizeMessage(m, myUserId));
  },

  async toggleStarMessage(messageId: string): Promise<{ starred: boolean }> {
    const res = asRec(await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/star`, { method: 'POST' }));
    return { starred: Boolean(res.starred) };
  },

  async getScheduledMessages(myUserId?: string | null): Promise<ChatMessage[]> {
    const res = await apiRequest('/api/chat/messages/scheduled');
    return asArr(res, ['messages', 'data']).map((m) => normalizeMessage(m, myUserId));
  },

  async scheduleMessage(payload: {
    threadId: string;
    content: string;
    scheduledFor: string;
    attachments?: ChatAttachment[];
  }): Promise<ChatMessage> {
    const res = await apiRequest('/api/chat/messages/schedule', { method: 'POST', body: payload });
    return normalizeMessage(unwrapData(res, res));
  },

  async cancelScheduledMessage(messageId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/messages/scheduled/${encodeURIComponent(messageId)}`, { method: 'DELETE' }));
  },

  async setDisappearingTtl(threadId: string, ttlSeconds: number | null): Promise<{ disappearingTtlSeconds: number | null }> {
    const res = asRec(
      await apiRequest(`/api/chat/conversations/${encodeURIComponent(threadId)}/disappearing`, {
        method: 'PATCH',
        body: { ttlSeconds },
      })
    );
    return { disappearingTtlSeconds: res.disappearingTtlSeconds ? asNum(res.disappearingTtlSeconds) : null };
  },

  async getMessageThread(messageId: string, myUserId?: string | null): Promise<{ root: ChatMessage | null; replies: ChatMessage[] }> {
    const res = asRec(await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/thread`));
    return {
      root: res.root ? normalizeMessage(res.root, myUserId) : null,
      replies: asArr(res.replies).map((m) => normalizeMessage(m, myUserId)),
    };
  },

  async replyMessageThread(messageId: string, content: string, myUserId?: string | null): Promise<ChatMessage> {
    const res = await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/thread`, {
      method: 'POST',
      body: { content },
    });
    return normalizeMessage(unwrapData(res, res), myUserId);
  },

  async saveVoiceTranscript(messageId: string, transcript: string): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/transcribe`, {
        method: 'POST',
        body: { transcript },
      })
    );
  },

  getExportUrl(threadId: string, format: 'xlsx' | 'csv' | 'json'): string {
    return `${getApiBaseUrl()}/api/chat/conversations/${encodeURIComponent(threadId)}/export${qs({ format })}`;
  },

  async getUpcomingMeetings(): Promise<UpcomingMeetingItem[]> {
    const res = await apiRequest('/api/chat/upcoming-meetings');
    return asArr(res, ['meetings', 'data']).map((m) => {
      const r = asRec(m);
      return {
        id: asStr(r.id),
        title: asStr(r.title, 'Meeting'),
        meetingDate: asStr(r.meetingDate || r.date),
        startTime: asStr(r.startTime),
        endTime: asStr(r.endTime),
        agenda: asStr(r.agenda),
        joinUrl: asOptStr(r.joinUrl || r.meetingLink),
        organizerName: asStr(r.organizerName, 'Organizer'),
        organizerAvatar: resolveMediaUrl(asOptStr(r.organizerAvatar || r.organizerAvatarUrl)),
        attendees: asArr(r.attendees).map((a) => {
          const ar = asRec(a);
          return {
            id: asStr(ar.id || ar.userId),
            userId: asOptStr(ar.userId) ?? undefined,
            name: asStr(ar.name, 'Attendee'),
            avatarUrl: extractAvatarUrl(ar),
          };
        }),
      };
    });
  },

  async scheduleMeeting(payload: {
    title: string;
    meetingDate?: string;
    startDate?: string;
    endDate?: string;
    startTime?: string;
    endTime?: string;
    timezone?: string;
    location?: string;
    roomId?: string;
    meetingLink?: string;
    visibility?: 'private' | 'team' | 'organization';
    attendeeEmployeeIds?: string[];
    attendeeUserIds?: string[];
    sharedWith?: Array<{ recipientId: string; permission?: string }>;
    reminders?: Array<{ channel?: string; minutesBefore?: number }>;
    agenda?: string;
    description?: string;
    ignoreConflicts?: boolean;
  }): Promise<Rec> {
    return asRec(await apiRequest('/api/chat/schedule-meeting', { method: 'POST', body: payload }));
  },

  // 7. Call History & 1:1 WebRTC Calls (/api/chat/calls & /api/calls/*)
  async getCallHistory(params?: {
    search?: string;
    callType?: string;
    direction?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ calls: CallHistoryItem[]; total: number }> {
    const res = asRec(
      await apiRequest(`/api/chat/calls${qs({
        search: params?.search,
        callType: params?.callType && params.callType !== 'all' ? params.callType : undefined,
        direction: params?.direction && params.direction !== 'all' ? params.direction : undefined,
        status: params?.status && params.status !== 'all' ? params.status : undefined,
        page: params?.page ?? 1,
        limit: params?.limit ?? 50,
      })}`)
    );
    const calls = asArr(res.calls || res.data).map(normalizeCallHistory);
    return { calls, total: asNum(res.total, calls.length) };
  },

  async logCallSession(payload: Rec): Promise<Rec> {
    return asRec(await apiRequest('/api/chat/calls', { method: 'POST', body: payload }));
  },

  async deleteCallHistory(id: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/calls/${encodeURIComponent(id)}`, { method: 'DELETE' }));
  },

  async bulkDeleteCallHistory(ids: string[]): Promise<Rec> {
    return asRec(await apiRequest('/api/chat/calls/bulk-delete', { method: 'POST', body: { ids } }));
  },

  async getPendingCalls(): Promise<Rec> {
    return asRec(await apiRequest('/api/calls/pending'));
  },

  async inviteCall(payload: {
    targetUserId: string;
    callType: CallType;
    callId?: string;
    threadId?: string | null;
  }): Promise<Rec> {
    return asRec(await apiRequest('/api/calls/invite', { method: 'POST', body: payload }));
  },

  async sendCallSignal(callId: string, targetUserId: string, signal: unknown): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/calls/${encodeURIComponent(callId)}/signal`, {
        method: 'POST',
        body: { targetUserId, toUserId: targetUserId, signal },
      })
    );
  },

  async sendCallMediaState(callId: string, payload: { type: string; active: boolean; targetUserId?: string }): Promise<Rec> {
    return asRec(await apiRequest(`/api/calls/${encodeURIComponent(callId)}/media-state`, { method: 'POST', body: payload }));
  },

  async getCallSignals(callId: string, after?: string): Promise<Rec> {
    const qs = after ? `?after=${encodeURIComponent(after)}` : '';
    return asRec(await apiRequest(`/api/calls/${encodeURIComponent(callId)}/signals${qs}`));
  },

  async sendCallChatMessage(callId: string, content: string, clientTempId?: string): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/calls/${encodeURIComponent(callId)}/chat`, {
        method: 'POST',
        body: { content, clientTempId },
      })
    );
  },

  async getCallStatus(callId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/calls/${encodeURIComponent(callId)}/status`));
  },

  async acceptCall(callId: string, deviceId?: string): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/calls/${encodeURIComponent(callId)}/accept`, {
        method: 'POST',
        headers: deviceId ? { 'x-device-id': deviceId } : undefined,
      })
    );
  },

  async rejectCall(callId: string, reason?: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/calls/${encodeURIComponent(callId)}/reject`, { method: 'POST', body: { reason } }));
  },

  async cancelCall(callId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/calls/${encodeURIComponent(callId)}/cancel`, { method: 'POST' }));
  },

  async endCall(callId: string, payload?: { reason?: string; durationSeconds?: number }): Promise<Rec> {
    return asRec(await apiRequest(`/api/calls/${encodeURIComponent(callId)}/end`, { method: 'POST', body: payload || {} }));
  },

  async reconnectCall(callId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/calls/${encodeURIComponent(callId)}/reconnect`, { method: 'POST' }));
  },

  async heartbeatCall(callId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/calls/${encodeURIComponent(callId)}/heartbeat`, { method: 'POST' }));
  },

  async inviteColleagueToCall(callId: string, targetUserId: string): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/calls/${encodeURIComponent(callId)}/invite-colleague`, {
        method: 'POST',
        body: { targetUserId },
      })
    );
  },

  async acceptCallInvitation(callId: string, deviceId?: string): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/calls/${encodeURIComponent(callId)}/accept-invitation`, {
        method: 'POST',
        body: { deviceId },
      })
    );
  },

  async getIceServers(): Promise<IceServerConfig[]> {
    try {
      const res = asRec(await apiRequest('/api/calls/ice-servers'));
      const data = asRec(res.data || res);
      if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
        return data.iceServers as IceServerConfig[];
      }
    } catch {
      // fall back to free public STUN
    }
    return [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  },

  // 8. Multi-Participant Group Meetings (/api/chat/meetings/*)
  async getMeetingConfig(): Promise<{ iceServers: IceServerConfig[]; mode: string }> {
    const res = asRec(await apiRequest('/api/chat/meetings/config'));
    return {
      iceServers: Array.isArray(res.iceServers) ? (res.iceServers as IceServerConfig[]) : [],
      mode: asStr(res.mode, 'webrtc-mesh'),
    };
  },

  async startGroupMeeting(payload: { groupId: string; callId: string; callType: CallType; invitedUserIds?: string[] }): Promise<Rec> {
    return asRec(await apiRequest('/api/chat/meetings/start', { method: 'POST', body: payload }));
  },

  async joinGroupMeeting(callId: string, groupId?: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/meetings/${encodeURIComponent(callId)}/join`, { method: 'POST', body: { groupId } }));
  },

  async signalGroupMeeting(callId: string, targetUserId: string, signal: unknown): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/meetings/${encodeURIComponent(callId)}/signal`, {
        method: 'POST',
        body: { targetUserId, toUserId: targetUserId, signal },
      })
    );
  },

  async sendGroupMeetingMediaState(
    callId: string,
    patch: { isMuted?: boolean; isCameraOff?: boolean; isScreenSharing?: boolean; isSpeaking?: boolean }
  ): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/meetings/${encodeURIComponent(callId)}/media-state`, { method: 'POST', body: patch }));
  },

  async inviteToGroupMeeting(callId: string, userIds: string[]): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/meetings/${encodeURIComponent(callId)}/invite`, {
        method: 'POST',
        body: { userIds, targetUserIds: userIds },
      })
    );
  },

  async leaveGroupMeeting(callId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/meetings/${encodeURIComponent(callId)}/leave`, { method: 'POST' }));
  },

  async removeGroupMeetingParticipant(callId: string, targetUserId: string): Promise<Rec> {
    return asRec(
      await apiRequest(`/api/chat/meetings/${encodeURIComponent(callId)}/remove`, {
        method: 'POST',
        body: { targetUserId },
      })
    );
  },

  async getGroupMeetingParticipants(callId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/meetings/${encodeURIComponent(callId)}/participants`));
  },

  async endGroupMeeting(callId: string): Promise<Rec> {
    return asRec(await apiRequest(`/api/chat/meetings/${encodeURIComponent(callId)}/end`, { method: 'POST' }));
  },

  // 9. Pusher Config
  async getPusherConfig(): Promise<PusherClientConfig> {
    try {
      const res = asRec(await apiRequest('/api/pusher/config'));
      const d = asRec(res.data || res);
      const key = asOptStr(d.key);
      const cluster = asOptStr(d.cluster);
      const socketIoEnabled =
        typeof d.socketIoEnabled === 'boolean'
          ? d.socketIoEnabled
          : typeof res.socketIoEnabled === 'boolean'
            ? res.socketIoEnabled
            : true;
      return {
        enabled: Boolean(d.enabled && key && cluster),
        key,
        cluster,
        authEndpoint: `${getApiBaseUrl()}/api/pusher/auth`,
        socketIoEnabled,
      };
    } catch {
      return { enabled: false, key: null, cluster: null, socketIoEnabled: true };
    }
  },
};
