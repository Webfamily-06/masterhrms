import type { UserSession } from '@/store/app-store';

export type ChatGroupRole = 'owner' | 'admin' | 'moderator' | 'member';

export type ChatActionPermission =
  | 'chat.view'
  | 'chat.send'
  | 'chat.create_group'
  | 'chat.manage_group'
  | 'chat.manage_members'
  | 'chat.delete_messages'
  | 'chat.files'
  | 'chat.calls'
  | 'chat.meetings'
  | 'chat.announcements';

export type ChatNotificationLevel = 'all' | 'mentions' | 'none';
export type ChatDeliveryStatus = 'pending' | 'sent' | 'delivered' | 'seen' | 'read' | 'scheduled' | 'failed';
export type CallType = 'audio' | 'video';

export interface ChatMemberPreview {
  userId: string;
  name: string;
  avatarUrl: string | null;
}

export interface ChatConversation {
  threadId: string;
  type: 'direct' | 'group';
  name: string;
  subtitle: string;
  avatarUrl: string | null;
  targetUserId: string | null;
  groupId: string | null;
  lastMessage: string;
  lastMessageAt: string | null;
  lastMessageSender: string | null;
  lastMessageSenderAvatar: string | null;
  unreadCount: number;
  markedUnread: boolean;
  isPinned: boolean;
  isMuted: boolean;
  mutedUntil: string | null;
  isArchived: boolean;
  isRestricted: boolean;
  isBlocked: boolean;
  isOnline: boolean;
  isAnnouncementOnly: boolean;
  notificationLevel: ChatNotificationLevel;
  disappearingTtlSeconds: number | null;
  memberCount: number;
  memberPreviews: ChatMemberPreview[];
  myRole: ChatGroupRole | null;
}

export interface ChatGroupMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  designation: string;
  department: string;
  avatarUrl: string | null;
  role: ChatGroupRole;
  isOnline: boolean;
  joinedAt: string | null;
}

export interface ChatGroup {
  id: string;
  threadId: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  category: string | null;
  ownerId: string | null;
  isAnnouncementOnly: boolean;
  isArchived: boolean;
  maxMembers: number;
  memberCount: number;
  unreadCount: number;
  isPinned: boolean;
  isMuted: boolean;
  myRole: ChatGroupRole | null;
  inviteToken: string | null;
  inviteExpiresAt: string | null;
  lastMessage: string;
  lastMessageAt: string | null;
  lastMessageSender: string | null;
  lastMessageSenderAvatar: string | null;
  members: ChatGroupMember[];
}

export interface ChatOrgTemplateItem {
  id: string;
  templateType: 'department' | 'branch' | 'project' | 'leadership' | 'hr' | 'management';
  sourceEntityId?: string;
  name: string;
  description?: string;
  memberCount: number;
  existingGroupId?: string | null;
}

export interface ChatOrgTemplateSet {
  departments: ChatOrgTemplateItem[];
  branches: ChatOrgTemplateItem[];
  projects: ChatOrgTemplateItem[];
  cohorts: ChatOrgTemplateItem[];
  special: ChatOrgTemplateItem[];
  templates: ChatOrgTemplateItem[];
}

export interface ChatContact {
  id: string;
  userId: string;
  hasAccount?: boolean;
  employeeId: string | null;
  employeeCode: string;
  name: string;
  email: string;
  phone: string;
  designation: string;
  department: string;
  departmentId: string | null;
  branch: string;
  branchId: string | null;
  managerId: string | null;
  managerName: string | null;
  managerAvatarUrl: string | null;
  avatarUrl: string | null;
  isOnline: boolean;
  statusText: string;
  threadId: string | null;
  lastMessage: string | null;
  time: string | null;
  unread: number;
}

export interface ChatReportingManager {
  id: string;
  userId: string | null;
  employeeCode: string;
  name: string;
  designation: string;
  avatarUrl: string | null;
}

export interface ChatParticipantProfile {
  id: string;
  userId: string;
  employeeId: string | null;
  employeeCode: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  departmentId: string | null;
  branch: string;
  branchId: string | null;
  designation: string;
  reportingManager: ChatReportingManager | null;
  avatarUrl: string | null;
  isOnline: boolean;
  status: string;
  statusText: string;
  employmentType: string;
  joinedAt: string | null;
  bio: string;
}

export interface ChatAttachment {
  id?: string;
  mediaId?: string;
  name: string;
  fileName?: string;
  url: string;
  signedDownloadUrl?: string | null;
  signedPreviewUrl?: string | null;
  mimeType: string;
  size: number;
  category?: 'image' | 'video' | 'audio' | 'document' | 'other';
  deletedForMe?: boolean;
  deletedForEveryone?: boolean;
}

export interface ChatVoiceNote {
  id?: string;
  mediaId?: string;
  url: string;
  signedUrl?: string | null;
  duration: number;
  size?: number;
  waveform?: number[];
  transcript?: string | null;
}

export interface ChatPollOption {
  id: string;
  text: string;
  votes: number;
  voterIds?: string[];
  votedByMe?: boolean;
}

export interface ChatPoll {
  question: string;
  options: ChatPollOption[];
  allowMultiple?: boolean;
  isAnonymous?: boolean;
  isClosed?: boolean;
  totalVotes?: number;
}

export interface ChatLocationPayload {
  latitude: number;
  longitude: number;
  placeName?: string;
  address?: string;
  accuracyMeters?: number;
  isLive?: boolean;
  liveUntil?: string | null;
}

export interface ChatUrlPreview {
  url: string;
  title?: string;
  description?: string;
  image?: string | null;
  siteName?: string;
}

export interface ChatReactionUser {
  userId: string;
  name: string;
  avatarUrl: string | null;
}

export interface ChatReactionGroup {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  users: ChatReactionUser[];
}

export interface ChatSeenByEntry {
  userId: string;
  name: string;
  avatarUrl: string | null;
  readAt: string | null;
}

export interface ChatReplySnapshot {
  id: string;
  senderId?: string | null;
  senderName: string;
  senderAvatar: string | null;
  content: string;
  hasAttachment?: boolean;
  hasVoiceNote?: boolean;
}

export interface ChatEditHistoryEntry {
  content: string;
  editedAt: string;
}

export interface ChatMessage {
  id: string;
  clientTempId?: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  mine: boolean;
  content: string;
  createdAt: string;
  updatedAt?: string | null;
  isEdited: boolean;
  editHistory: ChatEditHistoryEntry[];
  isDeleted: boolean;
  isPinned: boolean;
  isStarred: boolean;
  isSystemEvent: boolean;
  systemEventType?: string | null;
  eventMetadata?: Record<string, unknown> | null;
  deliveryStatus: ChatDeliveryStatus;
  replyToId: string | null;
  replyTo: ChatReplySnapshot | null;
  attachments: ChatAttachment[];
  voiceNote: ChatVoiceNote | null;
  poll: ChatPoll | null;
  location: ChatLocationPayload | null;
  urlPreviews: ChatUrlPreview[];
  reactions: ChatReactionGroup[];
  seenBy: ChatSeenByEntry[];
  mentions: string[];
  threadReplyCount: number;
  scheduledFor?: string | null;
  forwardedFrom?: string | null;
}

export interface ChatSharedFile {
  id: string;
  mediaId?: string;
  messageId: string;
  threadId: string;
  name: string;
  url: string;
  signedDownloadUrl?: string | null;
  signedPreviewUrl?: string | null;
  mimeType: string;
  size: number;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  createdAt: string;
}

export interface ChatUserPreferences {
  activeStatus: boolean;
  notificationSound: boolean;
  doNotDisturb: boolean;
  updatedAt?: string;
}

export interface ChatConversationPreference {
  threadId: string;
  isMuted: boolean;
  mutedUntil: string | null;
  isArchived: boolean;
  isRestricted: boolean;
  markedUnread: boolean;
  notificationLevel: ChatNotificationLevel;
}

export interface ChatFilePolicy {
  prohibitedExtensions: string[];
  maxFileSizeBytes: number;
  maxAttachmentsPerMessage: number;
  allowedCategories: string[];
}

export interface CallHistoryItem {
  id: string;
  callSessionId: string;
  threadId: string | null;
  callType: CallType;
  direction: 'incoming' | 'outgoing' | 'group';
  status: string;
  durationSeconds: number;
  startedAt: string;
  endedAt: string | null;
  contactId: string | null;
  contactName: string;
  contactAvatarUrl: string | null;
  callerId: string | null;
  callerName: string;
  callerAvatarUrl: string | null;
  receiverId: string | null;
  receiverName: string;
  receiverAvatarUrl: string | null;
  isGroupCall: boolean;
  groupId: string | null;
  groupName: string | null;
}

export interface IncomingCallPayload {
  callId: string;
  callType: CallType;
  isGroupCall: boolean;
  callerId: string;
  callerName: string;
  callerAvatar: string | null;
  groupId?: string | null;
  groupName?: string | null;
  groupAvatarUrl?: string | null;
  threadId?: string | null;
  receivedAt: number;
  expiresAt?: string | null;
  isMidCallInvite?: boolean;
}

export interface CallPeerInfo {
  userId: string;
  name: string;
  avatarUrl: string | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  isSpeaking: boolean;
  isHost?: boolean;
  reconnecting?: boolean;
  status?: 'invited' | 'joined' | 'reconnecting';
}

export interface CallSessionState {
  callId: string;
  callType: CallType;
  direction: 'outgoing' | 'incoming';
  status: 'ringing' | 'connecting' | 'connected' | 'reconnecting' | 'ended';
  threadId: string | null;
  targetUserId: string;
  targetName: string;
  targetAvatar: string | null;
  startedAt: number | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  isOnHold: boolean;
  remoteOnHold: boolean;
  isFrontCamera: boolean;
  networkQuality: 'excellent' | 'good' | 'poor';
  rttMs: number | null;
  reconnectingCountdown: number | null;
  extraPeers: CallPeerInfo[];
  isScreenSharing: boolean;
  remoteScreenSharing: boolean;
  remoteScreenShareName?: string | null;
}

export interface GroupMeetingState {
  callId: string;
  groupId: string;
  groupName: string;
  groupAvatarUrl: string | null;
  callType: CallType;
  creatorId: string;
  isHost: boolean;
  startedAt: number;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing?: boolean;
  isSpeakerOn: boolean;
  isFrontCamera: boolean;
  spotlightUserId: string | null;
  participants: CallPeerInfo[];
}

export interface InCallChatMessage {
  id: string;
  callId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  content: string;
  createdAt: string;
  mine: boolean;
}

export interface InAppNotificationBanner {
  id: string;
  threadId: string;
  senderName: string;
  senderAvatar: string | null;
  body: string;
  createdAt: number;
}

export interface UpcomingMeetingItem {
  id: string;
  title: string;
  meetingDate: string;
  startTime: string;
  endTime: string;
  agenda: string;
  joinUrl: string | null;
  organizerName: string;
  organizerAvatar: string | null;
  attendees: Array<{ id: string; userId?: string; name: string; avatarUrl: string | null }>;
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface PusherClientConfig {
  enabled: boolean;
  key: string | null;
  cluster: string | null;
  authEndpoint?: string;
  socketIoEnabled?: boolean;
}

// ── RBAC & Group Permission Helpers (Mirroring server/src/services/chat.service.ts) ──

function normalizeRoles(user: UserSession | null | undefined): string[] {
  return (user?.roles || []).map((r) => String(r).toLowerCase().trim());
}

export function isTenantOrHrAdmin(user: UserSession | null | undefined): boolean {
  if (!user) return false;
  const roles = normalizeRoles(user);
  if (roles.some((r) => r === 'super_admin' || r === 'superadmin' || r === 'super admin')) {
    return false;
  }
  return roles.some((r) =>
    ['tenant_admin', 'workspace_admin', 'admin', 'owner', 'hr_admin', 'hr_manager'].includes(r)
  );
}

/**
 * Super Admin is strictly prohibited from accessing the mobile app (including Chat).
 * All authenticated tenant members (HR, Tenant Admin, Manager, Employee) have access.
 */
export function canUseChatWorkspace(user: UserSession | null | undefined): boolean {
  if (!user) return false;
  const roles = normalizeRoles(user);
  const isSuperAdmin = roles.some(
    (r) => r === 'super_admin' || r === 'superadmin' || r === 'super admin'
  );
  return !isSuperAdmin;
}

export function hasChatActionPermission(
  user: UserSession | null | undefined,
  action: ChatActionPermission,
  permissions?: string[]
): boolean {
  if (!canUseChatWorkspace(user)) return false;
  const permList = (permissions || []).map((p) => p.toLowerCase().trim());
  if (permList.includes(`!${action}`)) return false;
  if (action === 'chat.announcements') {
    return (
      isTenantOrHrAdmin(user) ||
      permList.includes('*') ||
      permList.includes('chat.announcements') ||
      permList.includes('hrm.announcements.manage')
    );
  }
  return true;
}

export function canManageGroup(
  user: UserSession | null | undefined,
  myRole: ChatGroupRole | null | undefined
): boolean {
  return myRole === 'owner' || myRole === 'admin' || isTenantOrHrAdmin(user);
}

export function canPostInGroup(
  user: UserSession | null | undefined,
  isAnnouncementOnly: boolean,
  myRole: ChatGroupRole | null | undefined
): boolean {
  if (!isAnnouncementOnly) return true;
  return myRole === 'owner' || myRole === 'admin' || myRole === 'moderator' || isTenantOrHrAdmin(user);
}

export function canDeleteForEveryone(
  user: UserSession | null | undefined,
  msg: { senderId: string; mine?: boolean },
  isGroup: boolean,
  myRole?: ChatGroupRole | null
): boolean {
  if (msg.mine || (user?.id && msg.senderId === user.id)) return true;
  if (!isGroup) return false;
  return myRole === 'owner' || myRole === 'admin' || myRole === 'moderator' || isTenantOrHrAdmin(user);
}

export function canClosePoll(
  user: UserSession | null | undefined,
  msg: { senderId: string; mine?: boolean },
  myRole?: ChatGroupRole | null
): boolean {
  if (msg.mine || (user?.id && msg.senderId === user.id)) return true;
  return myRole === 'owner' || myRole === 'admin' || isTenantOrHrAdmin(user);
}
