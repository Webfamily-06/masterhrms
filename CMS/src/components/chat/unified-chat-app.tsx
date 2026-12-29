"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

/**
 * UNIFIED CHAT & CALLING MODULE
 *
 * ARCHITECTURE BOUNDARIES & CAPABILITIES:
 * 1. WebRTC 1-to-1 Calling: Real-time peer-to-peer audio and video calling powered
 *    by RTCPeerConnection with STUN candidate discovery.
 * 2. Multi-Transport Realtime:
 *    - Socket.IO: Primary in-app transport for low-latency chat messaging, presence,
 *      and WebRTC signaling (offers, answers, ICE candidates).
 *    - Pusher: High-availability secondary/fallback transport for call invitations,
 *      missed calls, background notifications, and offline event delivery.
 * 3. Group & Multi-Participant Calling Architecture:
 *    - 1-to-1 and multi-party meetings use peer-to-peer WebRTC Mesh with backend-resolved ICE config.
 * 4. NAT Traversal (Configurable TURN + Google STUN Fallback):
 *    - Resolves ICE servers from authenticated `GET /api/calls/ice-servers` (cached client-side)
 *      combining Google STUN with optional TURN/TURNS relay credentials (`TURN_URL` / `TURN_SERVER_URLS`).
 *    - Falls back cleanly to public Google STUN servers when TURN is unset.
 * 5. Mobile Picture-in-Picture (PiP):
 *    - Handled via HTML5 Video element requestPictureInPicture API where supported by
 *      mobile browsers; full OS-level background PiP requires native React Native / Swift / Kotlin wrappers.
 */

export function cleanPersonName(name: string): string {
  if (!name) return "User";
  return name
    .replace(/\s*\([^)]*(admin|administrator|manager|employee|owner|leader|supervisor|tester|user|staff|hr)[^)]*\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

import React, { useState, useEffect, useRef, useMemo, useCallback, useContext } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, API_BASE } from "@/lib/api";
import { getSocketClient } from "@/lib/socket";
import { useCurrentProfile, useSession } from "@/lib/session";
import { useWorkspaceSettings } from "@/context/workspace-settings-context";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  canOverrideSchedulingConflicts,
  getDateKeyInTimeZone,
  getSelectableTimeZones,
  isValidIanaTimeZone,
  normalizeConflictPayload,
  resolveEffectiveTimeZone,
  zonedWallClockToIso,
  type CalendarConflictInfo,
} from "@/lib/calendar-helpers";
import {
  MultiParticipantMeetingDialog,
  IncomingGroupMeetingDialog,
  type ActiveMeetingState,
  type MeetingParticipant,
} from "./multi-participant-meeting-dialog";
import { WhatsAppAttachmentsGrid } from "./whatsapp-attachments-grid";
import {
  CanonicalFileIcon,
  FolderIcon,
  resolveCanonicalFileKind,
} from "@/components/ui/document-export-icons";
import {
  UpcomingMeetingsSyncBar,
  ScheduleMessageDialog,
  DisappearingMessagesDialog,
  StarredMessagesDialog,
  downloadChatExport,
} from "./chat-power-tools";
import {
  ChatPreferencesPopover,
  ThreadActionsPopover,
  type UserChatPreferencesState,
} from "./chat-preferences-popover";
import { LocationPickerDialog, type ChatLocationPayload } from "./location-picker-dialog";
import { LocationMessageCard, parseLocationFromMessage } from "./location-message-card";
import {
  MeetingAddonSelector,
  DEFAULT_MEETING_CONTROLS,
  type MeetingAddonProviderId,
  type MeetingControlsState,
} from "@/components/meetings/MeetingAddonSelector";

const FALLBACK_STUN_ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];
const ICE_SERVERS_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedIceServersEntry: { servers: RTCIceServer[]; expiresAt: number } | null = null;
let inflightIceServersPromise: Promise<RTCIceServer[]> | null = null;

async function getCachedWebRtcIceServers(): Promise<RTCIceServer[]> {
  const now = Date.now();
  if (cachedIceServersEntry && cachedIceServersEntry.expiresAt > now) {
    return cachedIceServersEntry.servers;
  }
  if (inflightIceServersPromise) {
    return inflightIceServersPromise;
  }
  inflightIceServersPromise = (async () => {
    try {
      const iceRes: any = await api.get("/calls/ice-servers");
      const fetched = iceRes?.iceServers || iceRes?.data?.iceServers;
      if (Array.isArray(fetched) && fetched.length > 0) {
        cachedIceServersEntry = {
          servers: fetched,
          expiresAt: Date.now() + ICE_SERVERS_CACHE_TTL_MS,
        };
        return fetched;
      }
    } catch {
      // Fall back cleanly to public Google STUN servers
    } finally {
      inflightIceServersPromise = null;
    }
    return FALLBACK_STUN_ICE_SERVERS;
  })();
  return inflightIceServersPromise;
}

export function resolveChatAttachmentUrl(rawUrl?: string | null): string {
  if (!rawUrl) return "";
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }
  if (trimmed.startsWith("/uploads/")) {
    const apiUploadsPath = `/api${trimmed}`;
    if (typeof API_BASE === "string" && API_BASE.startsWith("http")) {
      const origin = API_BASE.replace(/\/api\/?$/, "");
      return `${origin}${apiUploadsPath}`;
    }
    return apiUploadsPath;
  }
  if (trimmed.startsWith("/api/") && typeof API_BASE === "string" && API_BASE.startsWith("http")) {
    const origin = API_BASE.replace(/\/api\/?$/, "");
    return `${origin}${trimmed}`;
  }
  return trimmed;
}

function registerActiveMediaStream(stream: MediaStream | null | undefined) {
  if (!stream || typeof window === "undefined") return;
  if (!(window as any).__HRMS_ACTIVE_MEDIA_STREAMS__) {
    (window as any).__HRMS_ACTIVE_MEDIA_STREAMS__ = new Set<MediaStream>();
  }
  (window as any).__HRMS_ACTIVE_MEDIA_STREAMS__.add(stream);
}

function stopAllTrackedHardwareStreams() {
  if (typeof window === "undefined") return;
  const verified = (window as any).__HRMS_VERIFIED_CALLEE_STREAM__;
  if (verified?.stream) {
    try {
      verified.stream.getTracks().forEach((t: MediaStreamTrack) => t.stop());
    } catch {}
    (window as any).__HRMS_VERIFIED_CALLEE_STREAM__ = null;
  }
  const set: Set<MediaStream> | undefined = (window as any).__HRMS_ACTIVE_MEDIA_STREAMS__;
  if (set && typeof set.forEach === "function") {
    set.forEach((s) => {
      try {
        s.getTracks().forEach((t) => t.stop());
      } catch {}
    });
    set.clear();
  }
}
import {
  AdaptiveVideoGrid,
  type GridParticipant,
  getDeterministicInitials,
  getDeterministicAvatarColor,
} from "@/components/calling/adaptive-video-grid";
import { ScreenShareStage } from "@/components/calling/screen-share-stage";
import { EmptyState } from "@/components/system-states/empty-state";
import { DreamsVideoCallScreen } from "@/components/calling/dreams-video-call-screen";
import { DreamsVoiceCallScreen } from "@/components/calling/dreams-voice-call-screen";
import { InCallInviteModal } from "@/components/calling/in-call-invite-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Search,
  Settings,
  Plus,
  MapPin,
  Star,
  CalendarClock,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Camera,
  FlipHorizontal,
  ScreenShare,
  Info as InfoIcon,
  MoreVertical,
  Paperclip,
  Send,
  Smile,
  SmilePlus,
  ChevronUp,
  ChevronDown,
  UserPlus,
  Users,
  MessageSquare,
  User,
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Filter,
  Check,
  CheckCheck,
  Download,
  Trash2,
  X,
  AlertCircle,
  RefreshCw,
  RotateCw,
  Mail,
  Building,
  Briefcase,
  Eye,
  Clock,
  Pin,
  CornerUpLeft,
  Share2,
  BarChart2,
  Edit3,
  Copy,
  ThumbsUp,
  Heart,
  Play,
  Pause,
  Volume2,
  File as FileIcon,
  ExternalLink,
  HelpCircle,
  Square,
  CheckSquare,
  Bell,
  BellOff,
  LogOut,
  Shield,
  UserMinus,
  ZoomIn,
  ZoomOut,
  Image as ImageIcon,
  Upload,
  RotateCcw,
  Ban,
  ShieldBan,
  ArrowDown,
  Maximize2,
  Minimize2,
  Signal,
  Sliders,
  VolumeX,
  Radio,
  Tv,
  Lock as LockIcon,
  PhoneForwarded,
  Activity,
  Sparkles,
  ShieldCheck,
  GripHorizontal,
  PictureInPicture2,
} from "lucide-react";
import { toast } from "sonner";
import { sanitizeSafeHref, sanitizeSafeMediaUrl } from "@/lib/html-sanitizer";
import { cn } from "@/lib/utils";
import { IncomingCallContext } from "@/context/incoming-call-context";
import { MediaPickerModal, MediaFileItem } from "@/components/media/media-picker-modal";
import { AnimatedFileUpload } from "@/components/file-upload";
import { EmojiPicker } from "./emoji-picker";

export type ChatMode = "chats" | "groups" | "contacts" | "calls";

export interface ChatMessageAttachment {
  id?: string;
  mediaId?: string;
  name: string;
  originalName?: string;
  size: number;
  mimeType: string;
  url: string;
  signedPreviewUrl?: string;
  signedDownloadUrl?: string;
  path?: string;
  folder?: string;
}

export type AttachmentSendState =
  | "selected"
  | "uploading"
  | "uploaded"
  | "sending"
  | "sent"
  | "delivered"
  | "seen"
  | "failed";

export interface ComposerAttachmentItem {
  id: string;
  file?: File;
  mediaFile?: MediaFileItem;
  name: string;
  size: number;
  mimeType: string;
  previewUrl?: string;
  isUploaded?: boolean;
  uploadProgress?: number;
  state?: AttachmentSendState;
  error?: string;
  serverUrl?: string;
  mediaId?: string;
}

export interface ChatMessageUrlPreview {
  url: string;
  title?: string;
  description?: string;
  image?: string;
  siteName?: string;
}

export interface ChatMessageVoiceNote {
  url: string;
  signedUrl?: string;
  mediaId?: string;
  durationSeconds: number;
  size?: number;
}

export interface ChatMessagePollOption {
  id: string;
  text: string;
  votes?: string[];
  voteCount?: number;
  hasVoted?: boolean;
}

export interface ChatMessagePoll {
  question: string;
  options: ChatMessagePollOption[];
  isClosed?: boolean;
  allowMultiple?: boolean;
  isMultiSelect?: boolean;
  isAnonymous?: boolean;
  totalVotes?: number;
  createdAt?: string;
}

export interface ChatMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string | null;
  content: string;
  types?: "sent" | "received";
  time?: string;
  createdAt?: string;
  status?: "pending" | "sent" | "delivered" | "read" | "failed";
  deliveryStatus?: "sent" | "delivered" | "seen";
  isOptimistic?: boolean;
  clientTempId?: string;
  isSystemEvent?: boolean;
  eventType?: string;
  eventMetadata?: any;
  mentions?: string[];
  attachments?: ChatMessageAttachment[];
  replyToId?: string;
  replyTo?: {
    id: string;
    senderName: string;
    content: string;
  } | null;
  isPinned?: boolean;
  pinnedAt?: string;
  pinnedById?: string;
  isEdited?: boolean;
  editedAt?: string;
  editHistory?: Array<{ content: string; editedAt: string }>;
  seenBy?: Array<{ userId: string; name: string; readAt?: string }>;
  isDeletedForEveryone?: boolean;
  isForwarded?: boolean;
  forwardedFromSender?: string | null;
  reactions?: Record<string, string[]>;
  urlPreviews?: ChatMessageUrlPreview[];
  voiceNote?: ChatMessageVoiceNote;
  poll?: ChatMessagePoll;
}

export interface ConversationSummaryItem {
  threadId: string;
  type: "direct" | "group";
  title: string;
  avatarUrl?: string | null;
  avatarLetter: string;
  avatarColor: string;
  memberPreviews?: Array<{ userId: string; fullName: string; avatarUrl?: string | null }>;
  lastMessage: string;
  lastMessageTime: string;
  lastEventType?: string | null;
  lastEventMetadata?: any;
  unreadCount: number;
  status?: "online" | "offline";
  otherParticipantId?: string;
  groupId?: string;
  isPinned?: boolean;
  isMuted?: boolean;
  isRestricted?: boolean;
  isBlocked?: boolean;
  isArchived?: boolean;
  disappearingTtlSeconds?: number;
  markedUnread?: boolean;
  notificationLevel?: "all" | "mentions" | "none";
  mutedUntil?: string | null;
  isAnnouncementOnly?: boolean;
  ownerId?: string;
}

export interface ContactItem {
  id: string;
  userId?: string;
  employeeId?: string | null;
  employeeCode?: string | null;
  branch?: string | null;
  managerName?: string | null;
  name: string;
  avatarLetter: string;
  avatarColor: string;
  avatarUrl?: string | null;
  status: "online" | "offline";
  statusText?: string;
  email?: string;
  phone?: string;
  designation?: string;
  department?: string;
  unreadCount?: number;
  lastMessage?: string;
  time?: string | null;
}

export interface ParticipantProfile {
  id: string;
  userId?: string;
  employeeId?: string | null;
  employeeCode?: string | null;
  branch?: string | null;
  managerName?: string | null;
  name: string;
  email: string;
  phone?: string | null;
  department?: string | null;
  designation?: string;
  avatarUrl?: string | null;
  status?: "online" | "offline";
  statusText?: string;
  employmentType?: string | null;
  joinedAt?: string | null;
  bio?: string | null;
}

export interface GroupItem {
  id: string;
  name: string;
  description?: string;
  category?: string;
  isAnnouncementOnly?: boolean;
  isArchived?: boolean;
  inviteToken?: string | null;
  avatarLetter: string;
  avatarColor: string;
  avatarUrl?: string | null;
  memberCount: number;
  ownerId?: string;
  isPinned?: boolean;
  isMuted?: boolean;
  members: Array<{
    id: string;
    userId: string;
    role: string;
    name: string;
    email?: string;
    avatarUrl?: string | null;
    department?: string | null;
    designation?: string;
    isMuted?: boolean;
  }>;
  createdById: string;
  lastMessage?: string;
  lastMessageSender?: string;
  time?: string;
  unreadCount?: number;
}

export interface ReactionParticipant {
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
}

export interface NormalizedReaction {
  emoji: string;
  count: number;
  userIds: string[];
  users: ReactionParticipant[];
  hasReacted: boolean;
}

export function normalizeReactions(reactions: any, currentUserId?: string): NormalizedReaction[] {
  if (!reactions) return [];
  if (Array.isArray(reactions)) {
    return reactions
      .filter((r) => r && typeof r.emoji === "string")
      .map((r) => {
        const uids: string[] = Array.isArray(r.userIds) ? r.userIds : [];
        const rawUsers: any[] = Array.isArray(r.users) ? r.users : [];
        const users: ReactionParticipant[] = rawUsers.map((u) => ({
          userId: u.userId || u.id || "",
          fullName: u.fullName || u.name || "Colleague",
          avatarUrl: u.avatarUrl || null,
        }));
        return {
          emoji: r.emoji,
          count: uids.length || (typeof r.count === "number" ? r.count : users.length),
          userIds: uids,
          users,
          hasReacted: Boolean(currentUserId && uids.includes(currentUserId)),
        };
      })
      .filter((r) => r.count > 0);
  }
  if (typeof reactions === "object") {
    const list: NormalizedReaction[] = [];
    for (const [key, val] of Object.entries(reactions)) {
      if (!val) continue;
      if (typeof val === "object" && val !== null && "emoji" in val) {
        const r = val as any;
        const uids: string[] = Array.isArray(r.userIds) ? r.userIds : [];
        const rawUsers: any[] = Array.isArray(r.users) ? r.users : [];
        list.push({
          emoji: r.emoji,
          count: uids.length || (typeof r.count === "number" ? r.count : 0),
          userIds: uids,
          users: rawUsers,
          hasReacted: Boolean(currentUserId && uids.includes(currentUserId)),
        });
      } else if (Array.isArray(val)) {
        list.push({
          emoji: key,
          count: val.length,
          userIds: val,
          users: [],
          hasReacted: Boolean(currentUserId && val.includes(currentUserId)),
        });
      } else if (typeof val === "number") {
        list.push({
          emoji: key,
          count: val,
          userIds: [],
          users: [],
          hasReacted: false,
        });
      }
    }
    return list.filter((r) => r.count > 0);
  }
  return [];
}

// Consistent date separator helper: Today, Yesterday, or DD/MM/YYYY
export function getDateGroupLabel(dateString?: string | null): string {
  if (!dateString) return "Today";
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "Today";
    const now = new Date();
    const isToday =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    if (isToday) return "Today";

    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      d.getDate() === yesterday.getDate() &&
      d.getMonth() === yesterday.getMonth() &&
      d.getFullYear() === yesterday.getFullYear();
    if (isYesterday) return "Yesterday";

    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return "Today";
  }
}

// Format raw server message into ChatMessageItem
export function formatMessageItem(m: any, currentUserId: string): ChatMessageItem {
  const isDeleted = Boolean(m.isDeletedForEveryone);
  const rawPoll = typeof m.poll === "string" ? JSON.parse(m.poll) : m.poll;
  const rawReactions = typeof m.reactions === "string" ? JSON.parse(m.reactions) : m.reactions;
  const rawAttachments = typeof m.attachments === "string" ? JSON.parse(m.attachments) : m.attachments;
  const rawVoiceNote = typeof m.voiceNote === "string" ? JSON.parse(m.voiceNote) : m.voiceNote;

  return {
    id: m.id,
    senderId: m.senderId,
    senderName: m.senderName || "User",
    senderAvatar: m.senderAvatar || m.senderAvatarUrl || m.avatarUrl || null,
    content: isDeleted ? "This message was deleted" : (m.content || ""),
    types: m.senderId === currentUserId ? "sent" : "received",
    time: m.createdAt
      ? formatTime12hInTz(m.createdAt) || "Now"
      : "Now",
    createdAt: m.createdAt,
    status: m.deliveryStatus || m.status || "delivered",
    deliveryStatus: m.deliveryStatus || (m.status === "read" ? "seen" : "delivered"),
    clientTempId: m.clientTempId,
    isSystemEvent: m.isSystemEvent || false,
    eventType: m.eventType,
    eventMetadata: m.eventMetadata,
    mentions: m.mentions,
    attachments: isDeleted
      ? []
      : (rawAttachments || []).map((att: any) => ({
          ...att,
          url: resolveChatAttachmentUrl(att.signedPreviewUrl || att.url),
          signedPreviewUrl: resolveChatAttachmentUrl(att.signedPreviewUrl || att.url),
          signedDownloadUrl: resolveChatAttachmentUrl(
            att.signedDownloadUrl || att.signedPreviewUrl || att.url
          ),
        })),
    replyToId: m.replyToId,
    replyTo: m.replyTo,
    isPinned: m.isPinned || false,
    pinnedAt: m.pinnedAt,
    pinnedById: m.pinnedById,
    isEdited: m.isEdited || false,
    editedAt: m.editedAt,
    editHistory: Array.isArray(m.editHistory) ? m.editHistory : [],
    seenBy: Array.isArray(m.seenBy) ? m.seenBy : [],
    isDeletedForEveryone: isDeleted,
    isForwarded: Boolean(m.isForwarded || m.eventMetadata?.isForwarded || m.replyTo?.isForwarded),
    forwardedFromSender: m.forwardedFromSender || m.eventMetadata?.forwardedFromSender || null,
    reactions: isDeleted ? {} : (rawReactions || {}),
    urlPreviews: isDeleted ? [] : (m.urlPreviews || []),
    voiceNote: isDeleted
      ? undefined
      : rawVoiceNote
      ? {
          ...rawVoiceNote,
          url: resolveChatAttachmentUrl(rawVoiceNote.signedUrl || rawVoiceNote.url),
          signedUrl: rawVoiceNote.signedUrl
            ? resolveChatAttachmentUrl(rawVoiceNote.signedUrl)
            : undefined,
        }
      : undefined,
    poll: isDeleted ? undefined : rawPoll,
  };
}

export interface CallLogItem {
  id: string;
  callSessionId?: string | null;
  callerId?: string | null;
  receiverId?: string | null;
  callerName: string;
  callerEmail?: string | null;
  callerPhone: string;
  callerAvatarUrl?: string | null;
  receiverName?: string | null;
  receiverAvatarUrl?: string | null;
  callType: string;
  direction?: "incoming" | "outgoing" | string;
  status: "completed" | "missed" | "rejected" | "cancelled" | "failed" | string;
  durationSeconds: number;
  callTime: string;
  startedAt?: string | null;
  endedAt?: string | null;
  notes?: string | null;
  contactName?: string;
  contactAvatarUrl?: string | null;
  otherUserId?: string;
  computedDirection?: "incoming" | "outgoing" | string;
  totalCalls?: number;
  avgCallSeconds?: number;
  avgWaitSeconds?: number;
}

interface UnifiedChatAppProps {
  initialMode?: ChatMode;
  workspacePrefix?: string;
  onModeChange?: (mode: ChatMode) => void;
}

const SOFT_AVATAR_PALETTES = [
  "bg-amber-400 text-slate-900",
  "bg-teal-300 text-slate-900",
  "bg-violet-300 text-slate-900",
  "bg-sky-300 text-slate-900",
  "bg-rose-300 text-slate-900",
  "bg-emerald-300 text-slate-900",
];

function getAvatarColor(name: string): string {
  const clean = (name || "U").trim();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) | 0;
  }
  return SOFT_AVATAR_PALETTES[Math.abs(hash) % SOFT_AVATAR_PALETTES.length];
}

function getTwoLetterInitials(name?: string | null): string {
  const cleaned = cleanPersonName(name || "User");
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase() || "U";
}

function formatTime12hInTz(
  dateInput: Date | string | number,
  timeZone?: string | null,
  includeSeconds = false
): string {
  try {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return "";
    const tz = timeZone && isValidIanaTimeZone(timeZone) ? timeZone : undefined;
    return d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      ...(includeSeconds ? { second: "2-digit" } : {}),
      hour12: true,
      ...(tz ? { timeZone: tz } : {}),
    });
  } catch {
    return "";
  }
}

function formatDateTime12hInTz(
  dateInput: Date | string | number,
  timeZone?: string | null
): string {
  try {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return "";
    const tz = timeZone && isValidIanaTimeZone(timeZone) ? timeZone : undefined;
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      ...(tz ? { timeZone: tz } : {}),
    });
  } catch {
    return "";
  }
}

function formatDateTimeDivider(dateString?: string | null, timeZone?: string | null): string {
  if (!dateString) return "Today";
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return getDateGroupLabel(dateString);
    const day = String(d.getDate()).padStart(2, "0");
    const month = d.toLocaleDateString("en-GB", { month: "long" });
    const year = d.getFullYear();
    const time = formatTime12hInTz(d, timeZone);
    return `${day} ${month} ${year} - ${time}`;
  } catch {
    return getDateGroupLabel(dateString);
  }
}

function formatDuration(seconds: number) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || Number.isNaN(seconds) || seconds <= 0) {
    return "00:00";
  }
  const safe = Math.floor(seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

function fmtCallDate(d: string | null | undefined) {
  if (!d) return "-";
  try {
    const date = new Date(d);
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(d);
  }
}

function formatFileSize(bytes: number) {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ─────────────────────────────────────────────────────────────────────────────
// WHATSAPP-STYLE INLINE VOICE NOTE PLAYER (NO "Infinity:NaN" SUBTEXT)
// ─────────────────────────────────────────────────────────────────────────────
const WHATSAPP_WAVEFORM_HEIGHTS = [
  32, 54, 72, 44, 86, 62, 38, 78, 92, 52, 68, 84, 46, 74,
  90, 58, 42, 80, 66, 48, 88, 60, 40, 76, 56, 70, 45, 34,
];

function VoiceNotePlayer({ voiceNote, isSent = false }: { voiceNote: ChatMessageVoiceNote; isSent?: boolean }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() => {
    const d = Number(voiceNote.durationSeconds);
    return Number.isFinite(d) && d > 0 ? d : 0;
  });
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioSrc, setAudioSrc] = useState(() =>
    resolveChatAttachmentUrl(voiceNote.signedUrl || voiceNote.url)
  );
  const retriedFallbackRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    retriedFallbackRef.current = false;
    setAudioSrc(resolveChatAttachmentUrl(voiceNote.signedUrl || voiceNote.url));
  }, [voiceNote.signedUrl, voiceNote.url]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => toast.error("Could not play voice message"));
    }
  };

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const safeKnownDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : Number.isFinite(Number(voiceNote.durationSeconds)) && Number(voiceNote.durationSeconds) > 0
      ? Number(voiceNote.durationSeconds)
      : 0;

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current) return;
    const seekBase = safeKnownDuration > 0 ? safeKnownDuration : 1;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(rect.width, 1)));
    const seekTime = pct * seekBase;
    if (Number.isFinite(seekTime)) {
      audioRef.current.currentTime = seekTime;
      setCurrentTime(seekTime);
    }
  };

  const progressPct =
    safeKnownDuration > 0 && Number.isFinite(currentTime)
      ? Math.max(0, Math.min(100, (currentTime / safeKnownDuration) * 100))
      : 0;

  return (
    <div
      data-testid="voice-note-player"
      className="flex items-center gap-2.5 py-1 min-w-[210px] sm:min-w-[240px] select-none"
    >
      <audio
        ref={audioRef}
        src={audioSrc}
        preload="metadata"
        onLoadedMetadata={() => {
          const d = audioRef.current?.duration;
          if (typeof d === "number" && Number.isFinite(d) && !Number.isNaN(d) && d > 0) {
            setDuration(Math.round(d));
          }
        }}
        onDurationChange={() => {
          const d = audioRef.current?.duration;
          if (typeof d === "number" && Number.isFinite(d) && !Number.isNaN(d) && d > 0) {
            setDuration(Math.round(d));
          }
        }}
        onTimeUpdate={() => {
          const t = audioRef.current?.currentTime || 0;
          if (Number.isFinite(t)) setCurrentTime(t);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => {
          setIsPlaying(false);
          const fallbackId = (voiceNote as any)?.mediaId || (voiceNote as any)?.id;
          if (!retriedFallbackRef.current && fallbackId && !audioSrc.includes("sig=")) {
            retriedFallbackRef.current = true;
            setAudioSrc(resolveChatAttachmentUrl(`/api/chat/attachments/${encodeURIComponent(fallbackId)}/download?inline=1`));
          }
        }}
      />
      <Button aria-label="Pause"
        type="button"
        size="icon"
        variant="ghost"
        data-testid="voice-note-play-btn"
        onClick={togglePlay}
        className={cn(
          "size-9 rounded-full flex-shrink-0 shadow-2xs transition-transform active:scale-95",
          "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400"
        )}
      >
        {isPlaying ? <Pause className="size-4" /> : <Play className="size-4 fill-current ml-0.5" />}
      </Button>

      {/* Interactive WhatsApp Waveform Scrubber */}
      <div
        onClick={handleSeek}
        data-testid="voice-note-waveform"
        className="flex-1 flex items-center gap-[2px] h-7 cursor-pointer px-0.5"
        title="Click waveform to seek"
      >
        {WHATSAPP_WAVEFORM_HEIGHTS.map((barH, idx) => {
          const barThreshold = ((idx + 1) / WHATSAPP_WAVEFORM_HEIGHTS.length) * 100;
          const isPlayed = progressPct >= barThreshold || (isPlaying && idx === 0);
          return (
            <span
              key={idx}
              style={{ height: `${Math.max(24, barH)}%` }}
              className={cn(
                "flex-1 min-w-[2px] max-w-[3.5px] rounded-full transition-colors duration-100",
                isPlayed ? "bg-emerald-500" : "bg-muted-foreground/35"
              )}
            />
          );
        })}
      </div>

      {/* Speed Pill + Mic Indicator */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <button
          type="button"
          onClick={cycleSpeed}
          className="text-[10px] px-1.5 py-0.5 rounded-full font-sans font-bold cursor-pointer transition-colors bg-muted hover:bg-muted/80 text-foreground/80"
          title="Playback speed"
        >
          {playbackRate}x
        </button>
        <Mic className="size-3.5 flex-shrink-0 text-emerald-500" />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN UNIFIED CHAT APP
// ─────────────────────────────────────────────────────────────────────────────
export function UnifiedChatApp({
  initialMode = "chats",
  workspacePrefix,
  onModeChange,
}: UnifiedChatAppProps) {
  const queryClient = useQueryClient();
  const session = useSession();
  const currentUser = session?.user;
  const currentUserId = currentUser?.id || "";
  const { data: profile } = useCurrentProfile(currentUser);
  const { tenant: wsTenant, system: wsSystem } = useWorkspaceSettings();
  const tenantDefaultTimezone = useMemo(
    () =>
      resolveEffectiveTimeZone(
        wsTenant?.timezone || profile?.tenant?.timezone || wsSystem?.defaultTimezone,
        "UTC"
      ),
    [wsTenant?.timezone, profile?.tenant?.timezone, wsSystem?.defaultTimezone]
  );
  const allowConflictOverride = useMemo(
    () => canOverrideSchedulingConflicts(currentUser, profile),
    [currentUser, profile]
  );
  const incomingCallCtx = useContext(IncomingCallContext);
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(false);

  // Active chat mode: personal chats, groups, directory contacts, or call logs
  const [mode, setMode] = useState<ChatMode>(initialMode);
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const handleModeSelect = (newMode: ChatMode) => {
    setMode(newMode);
    if (newMode === "calls") setMobilePane("chat");
    if (newMode === "chats" || newMode === "groups" || newMode === "contacts") setMobilePane("list");
    onModeChange?.(newMode);
    if (workspacePrefix && typeof window !== "undefined") {
      const target =
        newMode === "chats"
          ? `${workspacePrefix}/chat`
          : newMode === "groups"
          ? `${workspacePrefix}/chat/groups`
          : newMode === "contacts"
          ? `${workspacePrefix}/chat/contacts`
          : `${workspacePrefix}/chat/calls`;
      if (window.location.pathname !== target) {
        window.history.pushState({}, "", target);
      }
    }
  };

  // UI state
  const [activeThreadId, setActiveThreadId] = useState<string>("");
  const [activeThreadTitle, setActiveThreadTitle] = useState<string>("");
  const [activeThreadType, setActiveThreadType] = useState<"direct" | "group">("direct");
  const [activeTargetUserId, setActiveTargetUserId] = useState<string>("");
  const [activeGroupId, setActiveGroupId] = useState<string>("");

  const [searchQuery, setSearchQuery] = useState("");
  const [filterFilter, setFilterFilter] = useState<"all" | "unread" | "archived">("all");
  const [contactDepartmentFilter, setContactDepartmentFilter] = useState("all");
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [newGroupIsAnnouncementOnly, setNewGroupIsAnnouncementOnly] = useState(false);
  const [groupCreateTab, setGroupCreateTab] = useState<"custom" | "org">("custom");
  const [selectedOrgTemplateKey, setSelectedOrgTemplateKey] = useState("");
  const [joinInviteOpen, setJoinInviteOpen] = useState(false);
  const [joinInviteToken, setJoinInviteToken] = useState("");
  const [activeInviteToken, setActiveInviteToken] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  // Small screens intentionally show one workspace pane at a time, matching
  // the familiar chat-list → conversation → details flow. Deep-links (?threadId=...) open directly into chat.
  const [mobilePane, setMobilePane] = useState<"list" | "chat" | "details">(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("threadId")) {
      return "chat";
    }
    return "list";
  });
  const [infoTab, setInfoTab] = useState<"info" | "members" | "activity" | "files">("info");
  const [sharedFilesSearch, setSharedFilesSearch] = useState("");

  // Pagination & Cursor infinite scroll state
  const [olderMessages, setOlderMessages] = useState<ChatMessageItem[]>([]);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [oldestCursor, setOldestCursor] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // In-conversation search state
  const [inThreadSearchOpen, setInThreadSearchOpen] = useState(false);
  const [inThreadSearchQuery, setInThreadSearchQuery] = useState("");
  const [inThreadMatchIdx, setInThreadMatchIdx] = useState(0);

  // Live Call Recording State (MediaRecorder WebM capture)
  const [isCallRecording, setIsCallRecording] = useState(false);
  const [callRecordingSeconds, setCallRecordingSeconds] = useState(0);
  const callRecorderRef = useRef<MediaRecorder | null>(null);
  const callRecordedChunksRef = useRef<Blob[]>([]);
  const callRecordingTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Mention autocomplete state
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [selectedMentionIndex, setSelectedMentionIndex] = useState(0);

  // Real-time typing indicators
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // New Chat Dialog
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState("");

  // Group creation & member management dialogs
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDescription, setNewGroupDescription] = useState("");
  const [newGroupMemberSearch, setNewGroupMemberSearch] = useState("");
  const [selectedGroupMemberIds, setSelectedGroupMemberIds] = useState<string[]>([]);
  const [groupFormError, setGroupFormError] = useState("");

  // Group Profile Editing, Role Assignment, Ownership Transfer & Safety
  const [editGroupOpen, setEditGroupOpen] = useState(false);
  const [isEditingGroupSidebar, setIsEditingGroupSidebar] = useState(false);
  const [editGroupName, setEditGroupName] = useState("");
  const [editGroupDescription, setEditGroupDescription] = useState("");
  const [editGroupAvatarUrl, setEditGroupAvatarUrl] = useState("");

  const [transferOwnershipOpen, setTransferOwnershipOpen] = useState(false);
  const [selectedNewOwnerId, setSelectedNewOwnerId] = useState("");
  const [leaveGroupOpen, setLeaveGroupOpen] = useState(false);

  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [selectedAddMemberId, setSelectedAddMemberId] = useState("");
  const [selectedAddMemberIds, setSelectedAddMemberIds] = useState<string[]>([]);
  const [addMemberSearch, setAddMemberSearch] = useState("");
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [isSendingLocation, setIsSendingLocation] = useState(false);
  const [scheduleMsgOpen, setScheduleMsgOpen] = useState(false);
  const [disappearOpen, setDisappearOpen] = useState(false);
  const [starredOpen, setStarredOpen] = useState(false);
  const [isPushUpdating, setIsPushUpdating] = useState(false);
  const [isTranscribingVoice, setIsTranscribingVoice] = useState(false);

  // Pre-Call Permission & Device Check Modal State
  const [preCallModalOpen, setPreCallModalOpen] = useState(false);
  const [preCallType, setPreCallType] = useState<"audio" | "video">("audio");
  const [preCallTarget, setPreCallTarget] = useState<{
    targetUserId: string;
    name: string;
    phone?: string;
    email?: string;
    avatarUrl?: string | null;
  } | null>(null);
  const [preCallPermissionState, setPreCallPermissionState] = useState<"checking" | "granted" | "denied">("checking");
  const [preCallErrorReason, setPreCallErrorReason] = useState<"denied" | "not_found" | null>(null);
  const [preCallMicMuted, setPreCallMicMuted] = useState(false);
  const [preCallVideoOff, setPreCallVideoOff] = useState(false);
  const [preCallStream, setPreCallStream] = useState<MediaStream | null>(null);
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoInputDevices, setVideoInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioInputId, setSelectedAudioInputId] = useState("");
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState("");
  const preCallVideoRef = useRef<HTMLVideoElement | null>(null);

  // Screen Sharing & Camera Switch State
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const originalVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const iceCandidateQueueRef = useRef<RTCIceCandidateInit[]>([]);
  const [localStreamState, setLocalStreamState] = useState<MediaStream | null>(null);
  const [remoteStreamState, setRemoteStreamState] = useState<MediaStream | null>(null);
  const [screenStreamState, setScreenStreamState] = useState<MediaStream | null>(null);
  // Ephemeral in-call Room Chat messages — strictly scoped to the active callId and wiped on call end/start
  const [inCallRoomMessages, setInCallRoomMessages] = useState<
    Array<{
      id: string;
      senderId?: string;
      senderName: string;
      senderAvatar?: string | null;
      content: string;
      time: string;
      isLocal?: boolean;
    }>
  >([]);

  // Web Audio API Ringtone Refs
  const ringtoneContextRef = useRef<AudioContext | null>(null);
  const ringtoneIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const userChatPreferencesRef = useRef<UserChatPreferencesState>({
    activeStatus: true,
    notificationSound: true,
    doNotDisturb: false,
  });

  // Message Actions: Reply, Edit, Forward, Delete
  const [replyingToMessage, setReplyingToMessage] = useState<ChatMessageItem | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessageItem | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [forwardMessage, setForwardMessage] = useState<ChatMessageItem | null>(null);
  const [forwardTargetThreadId, setForwardTargetThreadId] = useState("");
  const [forwardTab, setForwardTab] = useState<"personal" | "group">("personal");
  const [forwardSearch, setForwardSearch] = useState("");
  const [selectedForwardThreadIds, setSelectedForwardThreadIds] = useState<string[]>([]);
  const [isForwarding, setIsForwarding] = useState(false);
  const isInitialScrollDoneRef = useRef<{ [threadId: string]: boolean }>({});

  // File Attachments & Drag-and-Drop & Media Library Integration
  const [pendingAttachments, setPendingAttachments] = useState<File[]>([]);
  const [composerAttachments, setComposerAttachments] = useState<ComposerAttachmentItem[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const chatFileInputRef = useRef<HTMLInputElement>(null);
  const chatImageInputRef = useRef<HTMLInputElement>(null);

  // In-App Attachment Viewer Modal State (Images, PDFs & Office Documents)
  const [activeViewer, setActiveViewer] = useState<{
    items: Array<{ url: string; name: string; size?: number; mimeType?: string }>;
    currentIndex: number;
    zoom: number;
  } | null>(null);

  // Media Library Picker Modal State & Chat File Dropzone Modal State
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaPickerPurpose, setMediaPickerPurpose] = useState<"composer" | "newGroup" | "editGroup">("composer");
  const [fileDropModalOpen, setFileDropModalOpen] = useState(false);

  // Group Avatar Selection & Upload State
  const [newGroupAvatarUrl, setNewGroupAvatarUrl] = useState<string>("");
  const [newGroupAvatarMediaId, setNewGroupAvatarMediaId] = useState<string>("");
  const [isUploadingGroupAvatar, setIsUploadingGroupAvatar] = useState(false);
  const [editGroupAvatarMediaId, setEditGroupAvatarMediaId] = useState<string>("");

  // Poll Creation Dialog
  const [createPollOpen, setCreatePollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [pollIsAnonymous, setPollIsAnonymous] = useState(false);

  // Voice Note Recording & Preview (WhatsApp Flow)
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isVoicePaused, setIsVoicePaused] = useState(false);
  const [voiceDuration, setVoiceDuration] = useState(0);
  const [voiceWaveformBars, setVoiceWaveformBars] = useState<number[]>(() => Array(24).fill(18));
  const [voicePreviewBlob, setVoicePreviewBlob] = useState<Blob | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [isPlayingVoicePreview, setIsPlayingVoicePreview] = useState(false);
  const voicePreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const voiceWaveAudioCtxRef = useRef<AudioContext | null>(null);
  const voiceWaveRafRef = useRef<number | null>(null);

  // Emoji Popovers
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<string | null>(null);

  // Desktop Context Menu & Mobile Long-press / Swipe Gestures
  const [contextMenuMessage, setContextMenuMessage] = useState<any | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  useEffect(() => {
    if (!contextMenuMessage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setContextMenuMessage(null);
        setContextMenuPos(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contextMenuMessage]);

  const handleContextMenu = (e: React.MouseEvent, msg: any) => {
    e.preventDefault();
    if (msg.isDeletedForEveryone) return;
    setContextMenuMessage(msg);
    setContextMenuPos({ x: e.clientX, y: e.clientY });
  };

  const handleTouchStart = (e: React.TouchEvent, msg: any) => {
    if (msg.isDeletedForEveryone) return;
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
  };

  const handleTouchEnd = (e: React.TouchEvent, msg: any) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;
    const deltaTime = Date.now() - touchStartRef.current.time;

    // Mobile horizontal swipe-to-reply (> 60px rightward with minimal vertical deviation)
    if (deltaX > 60 && Math.abs(deltaY) < 40) {
      setReplyingToMessage(msg);
      toast.info(`Replying to ${msg.senderName || "message"}`);
    } else if (deltaTime > 500 && Math.abs(deltaX) < 15 && Math.abs(deltaY) < 15) {
      // Mobile long-press: open context action menu
      setContextMenuMessage(msg);
      setContextMenuPos({ x: touch.clientX, y: touch.clientY });
    }
    touchStartRef.current = null;
  };

  // ──────────────────────────────────────────────────────────────────────────
  // WebRTC REAL CALLING STATE & REFS
  // ──────────────────────────────────────────────────────────────────────────
  const [activeCallModalOpen, setActiveCallModalOpen] = useState(false);
  const [activeCallType, setActiveCallType] = useState<"audio" | "video">("audio");
  const [activeCallTargetName, setActiveCallTargetName] = useState("");
  const [activeCallTargetPhone, setActiveCallTargetPhone] = useState("");
  const [activeCallTargetEmail, setActiveCallTargetEmail] = useState("");
  const [activeCallTargetId, setActiveCallTargetId] = useState("");
  const [activeCallTargetAvatar, setActiveCallTargetAvatar] = useState<string | null>(null);
  const [activeCallId, setActiveCallId] = useState("");
  const [activeCallRole, setActiveCallRole] = useState<"caller" | "callee">("caller");
  const [callStatus, setCallStatus] = useState<"calling" | "ringing" | "connected" | "ended">("calling");
  const [callDurationSeconds, setCallDurationSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [remoteIsVideoOff, setRemoteIsVideoOff] = useState(false);
  const [remoteIsScreenSharing, setRemoteIsScreenSharing] = useState(false);
  const [isOnHold, setIsOnHold] = useState(false);
  const [remoteIsOnHold, setRemoteIsOnHold] = useState(false);
  const [remoteHoldByName, setRemoteHoldByName] = useState<string | null>(null);
  const preHoldTrackStateRef = useRef<{ wasMuted: boolean; wasVideoOff: boolean } | null>(null);
  const [pipDragPos, setPipDragPos] = useState<{ x: number; y: number } | null>(null);
  const pipBoxRef = useRef<HTMLDivElement | null>(null);
  const pipDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const osPipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const osPipVideoRef = useRef<HTMLVideoElement | null>(null);
  const osPipTimerRef = useRef<any>(null);

  // Phase C1 Authoritative Reconnect & Call Summary State
  const [peerReconnecting, setPeerReconnecting] = useState<{
    userId: string;
    graceSecondsRemaining: number;
  } | null>(null);

  const [callSummary, setCallSummary] = useState<{
    callId: string;
    targetName: string;
    targetAvatar?: string | null;
    targetId: string;
    targetEmail?: string;
    callType: "audio" | "video";
    durationSeconds: number;
    startedAt: Date;
    endedAt: Date;
    endReason: string;
    networkQuality: string;
    networkRttMs: number;
  } | null>(null);

  // Incoming call state (for callee)
  const [incomingCall, setIncomingCall] = useState<{
    callId: string;
    fromUserId: string;
    type: "audio" | "video";
    callerName: string;
    callerPhone?: string;
    callerEmail?: string;
    callerAvatarUrl?: string;
    threadId?: string;
  } | null>(null);

  // WebRTC DOM Media Element Refs
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const activeCallIdRef = useRef<string>("");
  const activeCallRoleRef = useRef<"caller" | "callee">("caller");
  const activeCallTargetIdRef = useRef<string>("");
  const activeCallTargetNameRef = useRef<string>("");
  const callStatusRef = useRef<"calling" | "ringing" | "connected" | "ended">("calling");
  const pendingCallSignalsRef = useRef<Map<string, any[]>>(new Map());
  const processedCallSignalIdsRef = useRef<Set<string>>(new Set());
  const seenPollSignalIdsRef = useRef<Set<string>>(new Set());
  const lastSignalCursorRef = useRef<string | undefined>(undefined);
  const lastPolledCallIdRef = useRef<string | null>(null);
  const acceptedOfferSentForCallRef = useRef<string>("");
  const meshPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const meshCandidateQueuesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const meshRemoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());

  useEffect(() => {
    activeCallIdRef.current = activeCallId;
  }, [activeCallId]);

  useEffect(() => {
    activeCallRoleRef.current = activeCallRole;
  }, [activeCallRole]);

  useEffect(() => {
    activeCallTargetIdRef.current = activeCallTargetId;
  }, [activeCallTargetId]);

  useEffect(() => {
    activeCallTargetNameRef.current = activeCallTargetName;
  }, [activeCallTargetName]);

  useEffect(() => {
    callStatusRef.current = callStatus;
  }, [callStatus]);

  // Audio Output & Speaker Selection
  const [audioOutputDevices, setAudioOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioOutputId, setSelectedAudioOutputId] = useState("");

  // Live Audio Level Visualizer (Web Audio API AnalyserNode)
  const [micVolumeLevel, setMicVolumeLevel] = useState<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Network Quality Monitoring (WebRTC Stats)
  const [networkQuality, setNetworkQuality] = useState<"excellent" | "good" | "poor">("excellent");
  const [networkRttMs, setNetworkRttMs] = useState<number>(35);

  // Active Speaker & Meeting View Modes
  const [remoteIsSpeaking, setRemoteIsSpeaking] = useState(false);
  const [localIsSpeaking, setLocalIsSpeaking] = useState(false);
  const [viewMode, setViewMode] = useState<"speaker" | "grid">("speaker");
  const [isCallFullscreen, setIsCallFullscreen] = useState(false);
  const [isCallMinimized, setIsCallMinimized] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);

  // In-Call Settings & Add Participant
  const [inCallSettingsOpen, setInCallSettingsOpen] = useState(false);
  const [inCallAddParticipantOpen, setInCallAddParticipantOpen] = useState(false);
  const [inCallParticipantSearch, setInCallParticipantSearch] = useState("");
  const [invitedParticipants, setInvitedParticipants] = useState<Array<{
    id: string;
    name: string;
    avatarUrl?: string;
    status: "invited" | "ringing" | "connected";
  }>>([]);
  const [additionalParticipants, setAdditionalParticipants] = useState<GridParticipant[]>([]);

  // Busy & Call Waiting Handlers
  const [busyStateData, setBusyStateData] = useState<{
    callId: string;
    targetName: string;
    targetUserId: string;
    reason: string;
  } | null>(null);
  const [callWaitingNotice, setCallWaitingNotice] = useState<{
    callId: string;
    requestedBy: string;
    requestedByName: string;
    reason: string;
  } | null>(null);

  // Multi-Participant Group Meeting States
  const [activeMeeting, setActiveMeeting] = useState<ActiveMeetingState | null>(null);
  const [isMeetingOpen, setIsMeetingOpen] = useState<boolean>(false);
  const [meetingParticipants, setMeetingParticipants] = useState<MeetingParticipant[]>([]);
  const [meetingIsMuted, setMeetingIsMuted] = useState<boolean>(false);
  const [meetingIsVideoOff, setMeetingIsVideoOff] = useState<boolean>(false);
  const [meetingIsScreenSharing, setMeetingIsScreenSharing] = useState<boolean>(false);
  const [incomingGroupMeeting, setIncomingGroupMeeting] = useState<{
    callId: string;
    groupId: string;
    groupName: string;
    callType: "audio" | "video";
    callerId: string;
    callerName: string;
    callerAvatar?: string | null;
    eventId?: string;
  } | null>(null);
  const meetingLocalStreamRef = useRef<MediaStream | null>(null);
  const meetingScreenStreamRef = useRef<MediaStream | null>(null);
  const handledGroupEventsRef = useRef<Set<string>>(new Set());

  // Mark Chat App mounted & guarantee hardware media release on unmount
  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as any).__HRMS_CHAT_APP_MOUNTED__ = true;
    }
    return () => {
      if (typeof window !== "undefined") {
        (window as any).__HRMS_CHAT_APP_MOUNTED__ = false;
      }
      stopAllTrackedHardwareStreams();
    };
  }, []);

  // Test Speaker Playback Chime
  const testSpeakerSound = useCallback(() => {
    try {
      if (typeof window === "undefined") return;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.15); // E5
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
      toast.success("Playing test chime through audio output");
    } catch (err: any) {
      toast.error("Audio test error: " + err.message);
    }
  }, []);

  // Audio output device switch
  const setAudioOutputDevice = async (deviceId: string) => {
    setSelectedAudioOutputId(deviceId);
    try {
      const audioEl = remoteAudioRef.current;
      if (audioEl && (audioEl as any).setSinkId) {
        await (audioEl as any).setSinkId(deviceId);
        toast.success("Speaker output switched successfully");
      }
    } catch (err: any) {
      console.warn("setSinkId error:", err);
      toast.error("Could not switch audio output device: " + err.message);
    }
  };

  // Cross-Tab & Outside-App Picture-in-Picture (Desktop Document PiP + Mobile/Safari Video & Audio Canvas PiP)
  const togglePictureInPicture = useCallback(async () => {
    try {
      if (typeof window === "undefined") return;

      const docPip = (window as any).documentPictureInPicture;
      if (docPip?.window) {
        try {
          docPip.window.close();
        } catch {}
        toast.info("Picture-in-Picture closed");
        return;
      }

      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        toast.info("Picture-in-Picture exited");
        return;
      }

      // 1. Desktop Chromium Document Picture-in-Picture (works across browser tabs & over other OS apps)
      if (docPip?.requestWindow) {
        try {
          const pipWindow = await docPip.requestWindow({ width: 340, height: 240 });
          pipWindow.document.body.style.cssText =
            "margin:0;background:#020617;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;overflow:hidden;";
          const root = pipWindow.document.createElement("div");
          root.style.cssText =
            "display:flex;flex-direction:column;justify-content:space-between;height:100vh;padding:12px;box-sizing:border-box;background:linear-gradient(180deg,#0f172a 0%,#020617 100%);";

          const mediaStage = pipWindow.document.createElement("div");
          mediaStage.style.cssText =
            "position:relative;flex:1;border-radius:12px;overflow:hidden;background:#0f172a;border:1px solid rgba(148,163,184,0.2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;";

          const rStream = remoteStreamRef.current;
          const hasLiveVideo =
            activeCallType === "video" &&
            !!rStream &&
            rStream.getVideoTracks().some((t) => t.enabled && t.readyState === "live") &&
            !remoteIsVideoOff;

          if (hasLiveVideo && rStream) {
            const vid = pipWindow.document.createElement("video");
            vid.srcObject = rStream;
            vid.autoplay = true;
            vid.playsInline = true;
            vid.muted = true; // main page <audio> plays unmuted audio
            vid.style.cssText = "width:100%;height:100%;object-fit:cover;";
            mediaStage.appendChild(vid);
            vid.play().catch(() => {});
          } else {
            const avatarCircle = pipWindow.document.createElement("div");
            avatarCircle.style.cssText =
              "width:52px;height:52px;border-radius:999px;background:#4f46e5;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px;box-shadow:0 6px 20px rgba(79,70,229,0.4);";
            avatarCircle.textContent = (activeCallTargetName || "C").slice(0, 2).toUpperCase();
            const peerTitle = pipWindow.document.createElement("div");
            peerTitle.style.cssText = "font-size:13px;font-weight:700;color:#f8fafc;";
            peerTitle.textContent = activeCallTargetName || "Colleague";
            mediaStage.appendChild(avatarCircle);
            mediaStage.appendChild(peerTitle);
          }

          const badge = pipWindow.document.createElement("div");
          badge.style.cssText =
            "position:absolute;top:8px;left:8px;background:rgba(2,6,23,0.78);color:#34d399;padding:2px 8px;border-radius:999px;font-size:11px;font-family:monospace;border:1px solid rgba(52,211,153,0.35);";
          badge.textContent =
            remoteIsOnHold || isOnHold
              ? "ON HOLD"
              : `${formatDuration(callDurationSeconds)} • ${activeCallType === "video" ? "Video" : "Audio"}`;
          mediaStage.appendChild(badge);

          const footer = pipWindow.document.createElement("div");
          footer.style.cssText =
            "display:flex;align-items:center;justify-content:space-between;padding-top:10px;gap:8px;";

          const nameSpan = pipWindow.document.createElement("div");
          nameSpan.style.cssText =
            "font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px;";
          nameSpan.textContent = activeCallTargetName || "MasterHRMS Call";

          const btnGroup = pipWindow.document.createElement("div");
          btnGroup.style.cssText = "display:flex;gap:6px;";

          const focusBtn = pipWindow.document.createElement("button");
          focusBtn.textContent = "Open";
          focusBtn.style.cssText =
            "background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:5px 10px;font-size:11px;font-weight:600;cursor:pointer;";
          focusBtn.onclick = () => {
            window.focus();
            setIsCallMinimized(false);
            pipWindow.close();
          };

          const hangBtn = pipWindow.document.createElement("button");
          hangBtn.textContent = "End";
          hangBtn.style.cssText =
            "background:#e11d48;color:#fff;border:none;border-radius:8px;padding:5px 12px;font-size:11px;font-weight:700;cursor:pointer;";
          hangBtn.onclick = () => {
            pipWindow.close();
            window.dispatchEvent(new CustomEvent("hrms:active-call-hangup"));
          };

          btnGroup.appendChild(focusBtn);
          btnGroup.appendChild(hangBtn);
          footer.appendChild(nameSpan);
          footer.appendChild(btnGroup);
          root.appendChild(mediaStage);
          root.appendChild(footer);
          pipWindow.document.body.appendChild(root);

          setIsCallMinimized(true);
          toast.success("Floating Picture-in-Picture window opened");
          return;
        } catch (docPipErr) {
          console.warn("Document PiP fallback:", docPipErr);
        }
      }

      // 2. Native HTMLVideoElement PiP (Mobile Chrome/Android, iOS Safari, Desktop Safari/Firefox)
      const directVideoEl = remoteVideoRef.current || localVideoRef.current;
      const hasLiveDirectVideo =
        activeCallType === "video" &&
        !!directVideoEl &&
        !!(directVideoEl.srcObject as MediaStream | null)
          ?.getVideoTracks()
          .some((t) => t.enabled && t.readyState === "live");

      if (hasLiveDirectVideo && directVideoEl) {
        if (typeof (directVideoEl as any).webkitSetPresentationMode === "function") {
          const cur = (directVideoEl as any).webkitPresentationMode;
          const next = cur === "picture-in-picture" ? "inline" : "picture-in-picture";
          (directVideoEl as any).webkitSetPresentationMode(next);
          setIsCallMinimized(next === "picture-in-picture");
          toast.success("Picture-in-Picture activated");
          return;
        }
        if (document.pictureInPictureEnabled && directVideoEl.requestPictureInPicture) {
          await directVideoEl.requestPictureInPicture();
          setIsCallMinimized(true);
          toast.success("Picture-in-Picture activated");
          return;
        }
      }

      // 3. Dynamic Canvas-Stream <video> PiP so Audio Calls & Camera-Off Calls ALSO float outside the app!
      let canvas = osPipCanvasRef.current;
      if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.width = 360;
        canvas.height = 200;
        osPipCanvasRef.current = canvas;
      }
      const drawAudioPipFrame = () => {
        const ctx = canvas!.getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(0, 0, canvas!.width, canvas!.height);
        ctx.fillStyle = "#4f46e5";
        ctx.beginPath();
        ctx.arc(180, 70, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 22px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText((activeCallTargetName || "C").slice(0, 2).toUpperCase(), 180, 70);
        ctx.font = "bold 16px system-ui, sans-serif";
        ctx.fillText(activeCallTargetName || "Colleague", 180, 128);
        ctx.fillStyle = remoteIsOnHold || isOnHold ? "#f59e0b" : "#34d399";
        ctx.font = "13px monospace";
        ctx.fillText(
          remoteIsOnHold || isOnHold
            ? "Call On Hold"
            : `${activeCallType === "video" ? "Video" : "Audio"} Call • ${formatDuration(callDurationSeconds)}`,
          180,
          158
        );
      };
      drawAudioPipFrame();
      if (osPipTimerRef.current) clearInterval(osPipTimerRef.current);
      osPipTimerRef.current = setInterval(drawAudioPipFrame, 1000);

      let pipVid = osPipVideoRef.current;
      if (!pipVid) {
        pipVid = document.createElement("video");
        pipVid.muted = true;
        pipVid.playsInline = true;
        pipVid.autoplay = true;
        pipVid.style.cssText =
          "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;bottom:0;right:0;";
        document.body.appendChild(pipVid);
        osPipVideoRef.current = pipVid;
      }

      if (typeof (canvas as any).captureStream === "function") {
        const cStream = (canvas as any).captureStream(5);
        pipVid.srcObject = cStream;
        await pipVid.play().catch(() => {});
        if (typeof (pipVid as any).webkitSetPresentationMode === "function") {
          (pipVid as any).webkitSetPresentationMode("picture-in-picture");
          setIsCallMinimized(true);
          toast.success("Picture-in-Picture activated");
          return;
        }
        if (document.pictureInPictureEnabled && pipVid.requestPictureInPicture) {
          await pipVid.requestPictureInPicture();
          setIsCallMinimized(true);
          toast.success("Picture-in-Picture activated");
          return;
        }
      }

      setIsCallMinimized((prev) => !prev);
      toast.info(!isCallMinimized ? "Switched to draggable Picture-in-Picture" : "Restored call screen");
    } catch (err: any) {
      console.warn("PiP fallback to draggable in-app widget:", err);
      setIsCallMinimized(true);
      toast.info("Switched to draggable Picture-in-Picture");
    }
  }, [
    activeCallTargetName,
    activeCallType,
    callDurationSeconds,
    isCallMinimized,
    isOnHold,
    remoteIsOnHold,
    remoteIsVideoOff,
  ]);

  // Expose OS PiP trigger globally + register MediaSession automatic PiP on tab switch
  useEffect(() => {
    if (typeof window === "undefined") return;
    (window as any).__HRMS_TOGGLE_OS_PIP__ = togglePictureInPicture;
    const nav = navigator as any;
    if (activeCallModalOpen && callStatus === "connected" && nav?.mediaSession?.setActionHandler) {
      try {
        nav.mediaSession.setActionHandler("enterpictureinpicture", () => {
          togglePictureInPicture();
        });
      } catch {}
    }
    return () => {
      if ((window as any).__HRMS_TOGGLE_OS_PIP__ === togglePictureInPicture) {
        delete (window as any).__HRMS_TOGGLE_OS_PIP__;
      }
    };
  }, [activeCallModalOpen, callStatus, togglePictureInPicture]);

  // Reset Hold & close OS PiP whenever active call closes
  useEffect(() => {
    if (!activeCallModalOpen) {
      setIsOnHold(false);
      setRemoteIsOnHold(false);
      setRemoteHoldByName(null);
      preHoldTrackStateRef.current = null;
      if (osPipTimerRef.current) {
        clearInterval(osPipTimerRef.current);
        osPipTimerRef.current = null;
      }
      if (typeof window !== "undefined") {
        (window as any).__HRMS_ACTIVE_CALL_SNAPSHOT__ = null;
        try {
          const docPip = (window as any).documentPictureInPicture;
          if (docPip?.window) docPip.window.close();
        } catch {}
        if (typeof document !== "undefined" && document.pictureInPictureElement) {
          document.exitPictureInPicture().catch(() => {});
        }
      }
    }
  }, [activeCallModalOpen]);

  // Mobile Back button support when User Profile / Details drawer is open (Issue 8)
  useEffect(() => {
    if (typeof window === "undefined" || mobilePane !== "details") return;
    const pushedState = { hrmsChatDetailsDrawer: true };
    try {
      window.history.pushState(pushedState, "");
    } catch {}
    const onPopState = () => {
      setMobilePane("chat");
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, [mobilePane]);

  // Draggable in-app PiP box pointer handlers (Issue 6)
  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("a")) return;
    const el = pipBoxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    pipDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pipDragPos ? pipDragPos.x : rect.left,
      originY: pipDragPos ? pipDragPos.y : rect.top,
    };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pipDragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const el = pipBoxRef.current;
    const w = el?.offsetWidth || 250;
    const h = el?.offsetHeight || 100;
    const nextX = Math.max(8, Math.min(window.innerWidth - w - 8, st.originX + (e.clientX - st.startX)));
    const nextY = Math.max(8, Math.min(window.innerHeight - h - 8, st.originY + (e.clientY - st.startY)));
    setPipDragPos({ x: nextX, y: nextY });
  };

  const handlePipPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pipDragRef.current?.pointerId === e.pointerId) {
      pipDragRef.current = null;
      try {
        pipBoxRef.current?.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  // Fullscreen
  const toggleFullscreenCall = () => {
    try {
      if (!document.fullscreenElement && !(document as any).webkitFullscreenElement) {
        const docEl = document.documentElement as any;
        if (docEl.requestFullscreen) {
          docEl.requestFullscreen().catch(() => {});
        } else if (docEl.webkitRequestFullscreen) {
          docEl.webkitRequestFullscreen();
        } else {
          const videoEl = (remoteVideoRef.current || localVideoRef.current) as any;
          if (videoEl?.webkitEnterFullscreen) {
            videoEl.webkitEnterFullscreen();
          }
        }
        setIsCallFullscreen(true);
      } else {
        const doc = document as any;
        if (doc.exitFullscreen) {
          doc.exitFullscreen().catch(() => {});
        } else if (doc.webkitExitFullscreen) {
          doc.webkitExitFullscreen();
        }
        setIsCallFullscreen(false);
      }
    } catch (err) {
      console.warn("Fullscreen toggle error:", err);
    }
  };

  // Real-time WebRTC Network Quality Monitor
  useEffect(() => {
    if (!activeCallModalOpen || !peerConnectionRef.current) return;
    const interval = setInterval(async () => {
      try {
        const pc = peerConnectionRef.current;
        if (!pc) return;
        const stats = await pc.getStats();
        stats.forEach((report) => {
          if (report.type === "candidate-pair" && report.state === "succeeded") {
            const rtt = report.currentRoundTripTime ? Math.round(report.currentRoundTripTime * 1000) : 35;
            setNetworkRttMs(rtt);
            if (rtt < 80) setNetworkQuality("excellent");
            else if (rtt < 200) setNetworkQuality("good");
            else setNetworkQuality("poor");
          }
        });
      } catch {}
    }, 2000);
    return () => clearInterval(interval);
  }, [activeCallModalOpen]);

  useEffect(() => {
    activeCallIdRef.current = activeCallId;
  }, [activeCallId]);

  // Peer Reconnecting Countdown (30-second grace window)
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (peerReconnecting && peerReconnecting.graceSecondsRemaining > 0) {
      timer = setInterval(() => {
        setPeerReconnecting((prev) => {
          if (!prev || prev.graceSecondsRemaining <= 1) {
            return null;
          }
          return { ...prev, graceSecondsRemaining: prev.graceSecondsRemaining - 1 };
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [peerReconnecting]);

  const mediaConstraints = useCallback((video: boolean): MediaStreamConstraints => ({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      ...(selectedAudioInputId ? { deviceId: { ideal: selectedAudioInputId } } : {}),
    },
    video: video
      ? {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
          ...(selectedVideoDeviceId ? { deviceId: { ideal: selectedVideoDeviceId } } : {}),
        }
      : false,
  }), [selectedAudioInputId, selectedVideoDeviceId]);

  const acquireCallMediaStream = useCallback(
    async (video: boolean): Promise<MediaStream> => {
      try {
        return await navigator.mediaDevices.getUserMedia(mediaConstraints(video));
      } catch (err: any) {
        if (
          err?.name === "OverconstrainedError" ||
          err?.name === "ConstraintNotSatisfiedError" ||
          err?.name === "NotFoundError"
        ) {
          return await navigator.mediaDevices.getUserMedia({ audio: true, video });
        }
        throw err;
      }
    },
    [mediaConstraints]
  );

  // Synthesize standard telephone ringtone via Web Audio API (440Hz + 480Hz dual tone)
  const startRingtone = useCallback(() => {
    try {
      const prefs = userChatPreferencesRef.current;
      if (prefs.doNotDisturb || !prefs.notificationSound) return;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!ringtoneContextRef.current || ringtoneContextRef.current.state === "closed") {
        ringtoneContextRef.current = new AudioCtx();
      }
      const ctx = ringtoneContextRef.current;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }

      const ringBurst = () => {
        if (!ringtoneContextRef.current || ringtoneContextRef.current.state === "closed") return;
        try {
          const now = ctx.currentTime;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          osc1.type = "sine";
          osc1.frequency.setValueAtTime(440, now);
          osc2.type = "sine";
          osc2.frequency.setValueAtTime(480, now);

          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.2, now + 0.05);
          gain.gain.setValueAtTime(0.2, now + 1.8);
          gain.gain.linearRampToValueAtTime(0, now + 2.0);

          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(ctx.destination);

          osc1.start(now);
          osc2.start(now);
          osc1.stop(now + 2.0);
          osc2.stop(now + 2.0);
        } catch {}
      };

      ringBurst();
      if (ringtoneIntervalRef.current) clearInterval(ringtoneIntervalRef.current);
      ringtoneIntervalRef.current = setInterval(ringBurst, 4000);
    } catch {}
  }, []);

  const stopRingtone = useCallback(() => {
    if (ringtoneIntervalRef.current) {
      clearInterval(ringtoneIntervalRef.current);
      ringtoneIntervalRef.current = null;
    }
    if (ringtoneContextRef.current && ringtoneContextRef.current.state !== "closed") {
      try {
        ringtoneContextRef.current.close().catch(() => {});
      } catch {}
      ringtoneContextRef.current = null;
    }
  }, []);

  // Manage incoming group meeting ringtone lifecycle (1:1 incoming call ringtone is handled by IncomingCallProvider)
  useEffect(() => {
    if (incomingGroupMeeting) {
      startRingtone();
    } else {
      stopRingtone();
    }
    return () => {
      stopRingtone();
    };
  }, [incomingGroupMeeting, startRingtone, stopRingtone]);

  // Call History view filters, server pagination & modals
  const [callTypeFilter, setCallTypeFilter] = useState("all");
  const [callDirectionFilter, setCallDirectionFilter] = useState("all");
  const [callStatusFilter, setCallStatusFilter] = useState("all");
  const [callPage, setCallPage] = useState(1);
  const [callStartDate, setCallStartDate] = useState("");
  const [callEndDate, setCallEndDate] = useState("");
  const [callSortOrder, setCallSortOrder] = useState<"desc" | "asc">("desc");
  const [viewCallerDetails, setViewCallerDetails] = useState<CallLogItem | null>(null);

  // Schedule Meeting modal state (unified with Calendar Meeting flow)
  const [scheduleMeetingOpen, setScheduleMeetingOpen] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingDescription, setMeetingDescription] = useState("");
  const [meetingStartDate, setMeetingStartDate] = useState("");
  const [meetingEndDate, setMeetingEndDate] = useState("");
  const [meetingStartTime, setMeetingStartTime] = useState("10:00");
  const [meetingEndTime, setMeetingEndTime] = useState("11:00");
  const [meetingTimezone, setMeetingTimezone] = useState("");
  const [showMeetingTzPicker, setShowMeetingTzPicker] = useState(false);
  const [meetingSelectedAttendees, setMeetingSelectedAttendees] = useState<string[]>([]);
  const [meetingLocation, setMeetingLocation] = useState("");
  const [meetingRoomId, setMeetingRoomId] = useState("none");
  const [meetingLinkInput, setMeetingLinkInput] = useState("");
  const [meetingProviderId, setMeetingProviderId] = useState<MeetingAddonProviderId>("none");
  const [meetingControls, setMeetingControls] = useState<MeetingControlsState>(DEFAULT_MEETING_CONTROLS);
  const [meetingVisibility, setMeetingVisibility] = useState<"private" | "team" | "organization">("team");
  const [meetingReminderMinutes, setMeetingReminderMinutes] = useState<number>(15);
  const [meetingConflict, setMeetingConflict] = useState<CalendarConflictInfo | null>(null);
  const [defaultMeetingDateRef] = useState(() => new Date());

  const effectiveMeetingStartDate =
    meetingStartDate || getDateKeyInTimeZone(defaultMeetingDateRef, tenantDefaultTimezone);
  const effectiveMeetingEndDate = meetingEndDate || effectiveMeetingStartDate;
  const effectiveMeetingTimezone =
    showMeetingTzPicker && meetingTimezone ? meetingTimezone : tenantDefaultTimezone;

  const callTimeoutTimerRef = useRef<NodeJS.Timeout | null>(null);
  const incomingCallTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Optimistic message list state
  const [optimisticMessages, setOptimisticMessages] = useState<ChatMessageItem[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [unreadBelowCount, setUnreadBelowCount] = useState<number>(0);
  const [showScrollBottom, setShowScrollBottom] = useState<boolean>(false);

  const scrollToBottom = useCallback((smooth = true) => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      });
    }
    setShowScrollBottom(false);
    setUnreadBelowCount(0);
  }, []);
  // ──────────────────────────────────────────────────────────────────────────
  // 1. DATA QUERIES (Authoritative, Zero Mock)
  // ──────────────────────────────────────────────────────────────────────────

  // Online Presence (Serverless-safe active REST heartbeat + live Pusher/Socket sync — Issue 7)
  const { data: onlineUserIds = [] } = useQuery<string[]>({
    queryKey: ["chat", "presence"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/chat/presence");
        return (res?.onlineUserIds || res?.data?.onlineUserIds || []) as string[];
      } catch {
        return [];
      }
    },
    refetchInterval: 30000,
    refetchOnWindowFocus: false,
  });

  // Immediately broadcast active online status on mount, tab focus & visibility restore (debounced 10s to stop duplicate presence storms — REM-013)
  useEffect(() => {
    if (!currentUserId || typeof window === "undefined") return;
    const pingOnline = () => {
      if (document.visibilityState === "hidden") return;
      const w = window as any;
      const now = Date.now();
      if (w.__hrmsLastPresencePing && now - w.__hrmsLastPresencePing < 10000) return;
      w.__hrmsLastPresencePing = now;
      api
        .post("/api/chat/presence", { status: "online" })
        .then((res: any) => {
          const ids = res?.onlineUserIds || res?.data?.onlineUserIds;
          if (Array.isArray(ids)) {
            queryClient.setQueryData(["chat", "presence"], ids);
          }
        })
        .catch(() => {});
    };
    pingOnline();
    window.addEventListener("focus", pingOnline);
    document.addEventListener("visibilitychange", pingOnline);
    return () => {
      window.removeEventListener("focus", pingOnline);
      document.removeEventListener("visibilitychange", pingOnline);
    };
  }, [currentUserId, queryClient]);

  const onlineUserIdSet = useMemo(() => new Set(onlineUserIds.filter(Boolean)), [onlineUserIds]);
  const isUserOnline = useCallback(
    (...candidateIds: Array<string | null | undefined>) => {
      for (const id of candidateIds) {
        if (id && (onlineUserIdSet.has(id) || id === currentUserId)) {
          return true;
        }
      }
      return false;
    },
    [onlineUserIdSet, currentUserId]
  );

  // Contacts / Directory Query (reactively enriched with live onlineUserIds)
  const {
    data: rawContacts = [],
    isLoading: isContactsLoading,
    isError: isContactsError,
    refetch: refetchContacts,
  } = useQuery<ContactItem[]>({
    queryKey: ["chat", "contacts"],
    queryFn: async () => {
      const res: any = await api.get("/api/chat/contacts");
      const list = Array.isArray(res) ? res : res?.contacts || res?.data || [];
      return list.map((item: any) => ({
        id: item.id,
        userId: item.userId || item.id,
        employeeId: item.employeeId || null,
        employeeCode: item.employeeCode || null,
        branch: item.branch || null,
        managerName: item.managerName || null,
        name: item.name || "Colleague",
        email: item.email || "",
        phone: item.phone || "",
        avatarLetter: (item.name || "C").charAt(0).toUpperCase(),
        avatarColor: getAvatarColor(item.name || "C"),
        avatarUrl: item.avatarUrl || null,
        status: "offline" as const,
        statusText: "Offline",
        designation: item.title || item.designation || "Team Member",
        department: item.department || "",
        unreadCount: item.unread || 0,
        lastMessage: item.lastMessage || "",
        time: item.time ? formatTime12hInTz(item.time, tenantDefaultTimezone) : null,
      }));
    },
  });

  const contacts = useMemo<ContactItem[]>(
    () =>
      rawContacts.map((c) => {
        const online = isUserOnline(c.userId, c.id, c.employeeId);
        return {
          ...c,
          status: online ? "online" : "offline",
          statusText: online ? "Online" : "Offline",
        };
      }),
    [rawContacts, isUserOnline]
  );
  const contactsRef = useRef<ContactItem[]>(contacts);
  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);

  // Global Chat & File Search Query
  const {
    data: globalSearchData = { messages: [], files: [] },
    isFetching: isGlobalSearching,
  } = useQuery<{ messages: any[]; files: any[] }>({
    queryKey: ["chat", "global-search", globalSearchQuery],
    queryFn: async () => {
      const q = globalSearchQuery.trim();
      if (q.length < 2) return { messages: [], files: [] };
      const res: any = await api.get(`/api/chat/search?q=${encodeURIComponent(q)}&limit=25`);
      const payload = res?.data || res || {};
      return {
        messages: Array.isArray(payload.messages) ? payload.messages : [],
        files: Array.isArray(payload.files) ? payload.files : [],
      };
    },
    enabled: globalSearchOpen && globalSearchQuery.trim().length >= 2,
  });

  // HRMS Dynamic Org Group Templates Query
  const { data: orgTemplatesData = [] } = useQuery<any[]>({
    queryKey: ["chat", "org-group-templates"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/chat/hrms/group-templates");
        const payload = res?.data || res || {};
        if (Array.isArray(payload.templates)) return payload.templates;
        const flat: any[] = [];
        for (const cat of ["departments", "branches", "projects", "special"]) {
          if (Array.isArray(payload[cat])) {
            payload[cat].forEach((item: any) => flat.push(item));
          }
        }
        return flat;
      } catch {
        return [];
      }
    },
    enabled: createGroupOpen && groupCreateTab === "org",
  });

  // Conversations Query (reactively enriched with live onlineUserIds)
  const {
    data: rawConversations = [],
    isLoading: isConversationsLoading,
    isError: isConversationsError,
    refetch: refetchConversations,
  } = useQuery<ConversationSummaryItem[]>({
    queryKey: ["chat", "conversations"],
    queryFn: async () => {
      const res: any = await api.get("/api/chat/conversations");
      const list = Array.isArray(res) ? res : res?.conversations || res?.data || [];
      return list.map((c: any) => {
        const title = c.name || c.title || "Chat";
        const isDirect = c.type === "direct";

        return {
          threadId: c.threadId,
          type: c.type || "direct",
          title,
          avatarUrl: c.avatarUrl || null,
          avatarLetter: getTwoLetterInitials(title),
          avatarColor: getAvatarColor(title),
          memberPreviews: Array.isArray(c.memberPreviews) ? c.memberPreviews : undefined,
          lastMessage: c.lastMessage || "",
          lastMessageTime: c.lastMessageTime
            ? formatTime12hInTz(c.lastMessageTime, tenantDefaultTimezone)
            : "",
          lastEventType: c.lastEventType || null,
          lastEventMetadata: c.lastEventMetadata || null,
          unreadCount: c.unreadCount || 0,
          status: "offline" as const,
          otherParticipantId: isDirect ? (c.otherParticipantId || c.userId || c.id) : undefined,
          groupId: !isDirect ? (c.groupId || c.id) : undefined,
          isPinned: Boolean(c.isPinned),
          isMuted: Boolean(c.isMuted),
          isRestricted: Boolean(c.isRestricted),
          isBlocked: Boolean(c.isBlocked),
          isArchived: Boolean(c.isArchived),
          disappearingTtlSeconds: Number(c.disappearingTtlSeconds || 0),
          markedUnread: Boolean(c.markedUnread),
          notificationLevel: c.notificationLevel || "all",
          mutedUntil: c.mutedUntil || null,
          isAnnouncementOnly: Boolean(c.isAnnouncementOnly),
          ownerId: c.ownerId,
        };
      });
    },
    refetchInterval: 10000,
  });

  const conversations = useMemo<ConversationSummaryItem[]>(
    () =>
      rawConversations.map((c) => {
        if (c.type !== "direct") return c;
        let peerFromThread = "";
        if (c.threadId?.startsWith("direct_")) {
          const parts = c.threadId.slice("direct_".length).split("_");
          peerFromThread = parts.find((p) => p && p !== currentUserId) || "";
        }
        const online = isUserOnline(c.otherParticipantId, peerFromThread);
        return {
          ...c,
          status: online ? "online" : "offline",
        };
      }),
    [rawConversations, isUserOnline, currentUserId]
  );

  // Groups Query
  const {
    data: groups = [],
    isLoading: isGroupsLoading,
    isError: isGroupsError,
    refetch: refetchGroups,
  } = useQuery<GroupItem[]>({
    queryKey: ["chat", "groups"],
    queryFn: async () => {
      const res: any = await api.get("/api/chat/groups");
      const list = Array.isArray(res) ? res : res?.groups || res?.data || [];
      return list.map((g: any) => ({
        id: g.id,
        name: g.name,
        description: g.description,
        category: g.category || "custom",
        isAnnouncementOnly: Boolean(g.isAnnouncementOnly),
        isArchived: Boolean(g.isArchived),
        inviteToken: g.inviteToken || null,
        avatarLetter: g.name.charAt(0).toUpperCase(),
        avatarColor: getAvatarColor(g.name),
        avatarUrl: g.avatarUrl || null,
        memberCount: g.memberCount || g.members?.length || 0,
        ownerId: g.ownerId,
        isPinned: Boolean(g.isPinned),
        isMuted: Boolean(g.isMuted),
        members: (g.members || []).map((m: any) => ({
          id: m.id || m.userId,
          userId: m.userId || m.id,
          role: m.role || "member",
          name: m.name || m.user?.profile?.fullName || m.user?.email || "Member",
          email: m.email || m.user?.email,
          avatarUrl: m.avatarUrl || m.user?.profile?.avatarUrl || null,
          department: m.department || m.user?.profile?.department || null,
          designation: m.designation || m.user?.profile?.designation || "Team Member",
          isMuted: Boolean(m.isMuted),
        })),
        createdById: g.createdById,
        lastMessage: g.lastMessage || "",
        lastMessageSender: g.lastMessageSender || "",
        time: g.time ? formatTime12hInTz(g.time, tenantDefaultTimezone) : "",
        unreadCount: g.unread || 0,
      }));
    },
  });

  // Call History Query (Server-side search, filtering, pagination)
  const {
    data: callHistoryData = { calls: [], total: 0, page: 1, limit: 20, totalPages: 1 },
    isLoading: isCallLogsLoading,
    isError: isCallLogsError,
    refetch: refetchCallLogs,
  } = useQuery<{ calls: CallLogItem[]; total: number; page: number; limit: number; totalPages: number }>({
    queryKey: [
      "chat",
      "calls",
      searchQuery,
      callTypeFilter,
      callDirectionFilter,
      callStatusFilter,
      callStartDate,
      callEndDate,
      callPage,
      callSortOrder,
    ],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (searchQuery) p.append("search", searchQuery);
      if (callTypeFilter && callTypeFilter !== "all") p.append("callType", callTypeFilter);
      if (callDirectionFilter && callDirectionFilter !== "all") p.append("direction", callDirectionFilter);
      if (callStatusFilter && callStatusFilter !== "all") p.append("status", callStatusFilter);
      if (callStartDate) p.append("startDate", callStartDate);
      if (callEndDate) p.append("endDate", callEndDate);
      p.append("page", String(callPage));
      p.append("limit", "20");
      p.append("sort", callSortOrder);
      const res: any = await api.get(`/api/chat/calls?${p.toString()}`);
      if (res && Array.isArray(res.calls)) {
        return res;
      }
      const rawList = Array.isArray(res) ? res : res?.data || [];
      return {
        calls: rawList,
        total: rawList.length,
        page: 1,
        limit: 20,
        totalPages: Math.ceil(rawList.length / 20) || 1,
      };
    },
  });

  const callLogs = callHistoryData.calls || [];

  // Messages Query for active conversation (Cursor-based pagination: latest 25 first)
  const {
    data: messagesData,
    isLoading: isMessagesLoading,
    isError: isMessagesError,
    refetch: refetchMessages,
  } = useQuery<{ messages: ChatMessageItem[]; nextCursor?: string | null; hasMore?: boolean }>({
    queryKey: ["chat", "messages", activeThreadId],
    queryFn: async () => {
      if (!activeThreadId) return { messages: [] };
      const res: any = await api.get(`/api/chat/conversations/${activeThreadId}/messages?limit=25`);
      const rawList = Array.isArray(res) ? res : res?.messages || res?.data || [];
      const hasMore = Boolean(res?.hasMore);
      const nextCursor = res?.nextCursor || null;

      // Acknowledge delivery for all incoming messages that aren't acknowledged yet
      const unacknowledgedIds = rawList
        .filter((m: any) => m.senderId !== currentUserId && m.deliveryStatus !== "seen")
        .map((m: any) => m.id);

      if (unacknowledgedIds.length > 0) {
        api.post("/api/chat/messages/delivered", {
          threadId: activeThreadId,
          messageIds: unacknowledgedIds,
        }).catch(() => {});
        api.post(`/api/chat/conversations/${activeThreadId}/read`).catch(() => {});
      }

      return {
        messages: rawList.map((m: any) => formatMessageItem(m, currentUserId)),
        nextCursor,
        hasMore,
      };
    },
    enabled: Boolean(activeThreadId),
  });

  const serverMessages = useMemo(() => messagesData?.messages || [], [messagesData]);

  // Sync pagination cursor when new thread messages load
  useEffect(() => {
    if (messagesData) {
      const nextHasMore = Boolean(messagesData.hasMore);
      const nextCursor = messagesData.nextCursor || null;
      setHasMoreOlder((prev) => (prev !== nextHasMore ? nextHasMore : prev));
      setOldestCursor((prev) => (prev !== nextCursor ? nextCursor : prev));
    }
  }, [messagesData?.hasMore, messagesData?.nextCursor]);

  // Query authoritative employee/participant profile for active direct thread
  const {
    data: participantProfile,
  } = useQuery<ParticipantProfile | null>({
    queryKey: ["chat", "participant", activeTargetUserId],
    queryFn: async () => {
      if (!activeTargetUserId || activeThreadType !== "direct") return null;
      try {
        const res: any = await api.get(`/api/chat/participant/${activeTargetUserId}`);
        return res || null;
      } catch {
        return null;
      }
    },
    enabled: Boolean(activeTargetUserId && activeThreadType === "direct"),
  });

  const computedGroupId = useMemo(() => {
    if (activeGroupId) return activeGroupId;
    if (activeThreadId?.startsWith("group_")) return activeThreadId.replace("group_", "");
    return "";
  }, [activeGroupId, activeThreadId]);

  // Group Activity Events Query for Activity Tab
  const {
    data: groupActivityEvents = [],
    isLoading: isActivityLoading,
    refetch: refetchGroupActivity,
  } = useQuery<any[]>({
    queryKey: ["chat", "group_activity", computedGroupId],
    queryFn: async () => {
      if (!computedGroupId || activeThreadType !== "group") return [];
      try {
        const res: any = await api.get(`/api/chat/groups/${computedGroupId}/activity`);
        return Array.isArray(res) ? res : res?.events || [];
      } catch {
        return [];
      }
    },
    enabled: Boolean(computedGroupId && activeThreadType === "group"),
  });

  // Reset optimistic state, pagination, and filters when switching conversations to prevent cross-conversation leakage
  useEffect(() => {
    setOptimisticMessages([]);
    setOlderMessages([]);
    setHasMoreOlder(false);
    setOldestCursor(null);
    setTypingUsers({});
    setInThreadSearchQuery("");
    setReplyingToMessage(null);
    setEditingMessage(null);
  }, [activeThreadId]);

  // Sync active threadId to URL search params to preserve conversation thread state
  useEffect(() => {
    if (typeof window !== "undefined" && activeThreadId) {
      const url = new URL(window.location.href);
      if (url.searchParams.get("threadId") !== activeThreadId) {
        url.searchParams.set("threadId", activeThreadId);
        window.history.replaceState({}, "", url.toString());
      }
    }
  }, [activeThreadId]);

  // Auto-resolve otherParticipantId if direct thread is active without a valid non-self activeTargetUserId
  useEffect(() => {
    if (activeThreadId?.startsWith("direct_")) {
      const found = conversations.find((c) => c.threadId === activeThreadId);
      if (found) {
        if (found.otherParticipantId && found.otherParticipantId !== activeTargetUserId) {
          setActiveTargetUserId(found.otherParticipantId);
        }
        if (found.title && activeThreadTitle === "Direct Chat") {
          setActiveThreadTitle(found.title);
        }
        return;
      }
      if (!activeTargetUserId || (currentUserId && activeTargetUserId === currentUserId)) {
        const parts = activeThreadId.slice("direct_".length).split("_");
        const otherId = currentUserId
          ? parts.find((p) => p && p !== currentUserId) || ""
          : parts[0] || "";
        if (otherId && otherId !== activeTargetUserId) {
          setActiveTargetUserId(otherId);
        }
      }
    }
  }, [activeThreadId, activeTargetUserId, activeThreadTitle, currentUserId, conversations]);

  // Auto-select conversation on initial load: URL param threadId takes priority, fallback to first
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlThreadId = params.get("threadId");
      if (urlThreadId && urlThreadId !== activeThreadId) {
        const found = conversations.find((c) => c.threadId === urlThreadId);
        if (found) {
          setActiveThreadId(found.threadId);
          setActiveThreadTitle(found.title);
          setActiveThreadType(found.type);
          setActiveTargetUserId(found.otherParticipantId || "");
          setActiveGroupId(found.groupId || "");
          setMobilePane("chat");
          return;
        } else if (urlThreadId.startsWith("direct_")) {
          const parts = urlThreadId.slice("direct_".length).split("_");
          const targetId = parts.find((p) => p !== currentUserId) || parts[0];
          setActiveThreadId(urlThreadId);
          setActiveThreadTitle("Direct Chat");
          setActiveThreadType("direct");
          setActiveTargetUserId(targetId);
          setMobilePane("chat");
          return;
        } else if (urlThreadId.startsWith("group_")) {
          const gId = urlThreadId.replace("group_", "");
          const matchingGroup = groups.find((g) => g.id === gId);
          setActiveThreadId(urlThreadId);
          setActiveThreadTitle(matchingGroup?.name || "Group Chat");
          setActiveThreadType("group");
          setActiveGroupId(gId);
          setMobilePane("chat");
          return;
        }
      }
    }

    if (!activeThreadId && conversations.length > 0 && mode === "chats") {
      const first = conversations[0];
      setActiveThreadId(first.threadId);
      setActiveThreadTitle(first.title);
      setActiveThreadType(first.type);
      setActiveTargetUserId(first.otherParticipantId || "");
      setActiveGroupId(first.groupId || "");
    }
  }, [conversations, activeThreadId, mode]);

  
  // Auto-scroll to latest message on thread open and message load
  useEffect(() => {
    if (!activeThreadId) return;
    if (!isInitialScrollDoneRef.current[activeThreadId] && serverMessages.length > 0 && !isMessagesLoading) {
      const scrollToBottomImmediate = () => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
        }
      };

      scrollToBottomImmediate();
      const rafId = requestAnimationFrame(() => {
        scrollToBottomImmediate();
        setTimeout(scrollToBottomImmediate, 80);
        setTimeout(scrollToBottomImmediate, 250);
      });
      isInitialScrollDoneRef.current[activeThreadId] = true;
      return () => cancelAnimationFrame(rafId);
    }
  }, [activeThreadId, serverMessages.length, isMessagesLoading]);

  // Cursor-based infinite scroll: load older 25 messages
  const loadOlderMessages = useCallback(async () => {
    if (!activeThreadId || isLoadingOlder || !hasMoreOlder || !oldestCursor) return;
    setIsLoadingOlder(true);
    const container = scrollContainerRef.current;
    const prevScrollHeight = container?.scrollHeight || 0;

    try {
      const res: any = await api.get(
        `/api/chat/conversations/${activeThreadId}/messages?limit=25&before=${oldestCursor}`
      );
      const rawList = Array.isArray(res) ? res : res?.messages || res?.data || [];
      const olderFormatted = rawList.map((m: any) => formatMessageItem(m, currentUserId));

      setOlderMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const newOnes = olderFormatted.filter((m: any) => !existingIds.has(m.id));
        return [...newOnes, ...prev];
      });

      setHasMoreOlder(Boolean(res?.hasMore));
      setOldestCursor(res?.nextCursor || null);

      // Preserve visible scroll position when prepending older items
      requestAnimationFrame(() => {
        if (container) {
          const newScrollHeight = container.scrollHeight;
          container.scrollTop = newScrollHeight - prevScrollHeight;
        }
      });
    } catch (err) {
      console.error("Failed to load older messages", err);
    } finally {
      setIsLoadingOlder(false);
    }
  }, [activeThreadId, isLoadingOlder, hasMoreOlder, oldestCursor, currentUserId]);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (container.scrollTop < 40 && hasMoreOlder && !isLoadingOlder) {
      loadOlderMessages();
    }
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 120;
    if (isNearBottom) {
      setShowScrollBottom(false);
      setUnreadBelowCount(0);
    } else {
      setShowScrollBottom(true);
    }
  }, [hasMoreOlder, isLoadingOlder, loadOlderMessages]);

  // Live Call duration timer increment
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (activeCallModalOpen && callStatus === "connected") {
      timer = setInterval(() => {
        setCallDurationSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [activeCallModalOpen, callStatus]);

  // Clean up media tracks helper (strictly releases ALL camera & mic hardware tracks)
  const cleanUpMedia = useCallback(() => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
    }
    stopCallRecording();
    if (callTimeoutTimerRef.current) {
      clearTimeout(callTimeoutTimerRef.current);
      callTimeoutTimerRef.current = null;
    }
    if (incomingCallTimerRef.current) {
      clearTimeout(incomingCallTimerRef.current);
      incomingCallTimerRef.current = null;
    }
    stopRingtone();
    iceCandidateQueueRef.current = [];
    pendingCallSignalsRef.current.clear();
    acceptedOfferSentForCallRef.current = "";
    setInCallRoomMessages([]);

    if (originalVideoTrackRef.current) {
      try { originalVideoTrackRef.current.stop(); } catch {}
      originalVideoTrackRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => track.stop());
      remoteStreamRef.current = null;
    }
    if (meetingLocalStreamRef.current) {
      meetingLocalStreamRef.current.getTracks().forEach((track) => track.stop());
      meetingLocalStreamRef.current = null;
    }
    if (meetingScreenStreamRef.current) {
      meetingScreenStreamRef.current.getTracks().forEach((track) => track.stop());
      meetingScreenStreamRef.current = null;
    }
    if (preCallStream) {
      preCallStream.getTracks().forEach((track) => track.stop());
      setPreCallStream(null);
    }
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      try { audioContextRef.current.close(); } catch {}
      audioContextRef.current = null;
    }
    if (ringtoneContextRef.current && ringtoneContextRef.current.state !== "closed") {
      try { ringtoneContextRef.current.close(); } catch {}
      ringtoneContextRef.current = null;
    }
    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.getSenders().forEach((sender) => {
          try { sender.track?.stop(); } catch {}
        });
        peerConnectionRef.current.close();
      } catch {}
      peerConnectionRef.current = null;
    }
    meshPeersRef.current.forEach((mpc) => {
      try {
        mpc.getSenders().forEach((s) => {
          try { s.track?.stop(); } catch {}
        });
        mpc.close();
      } catch {}
    });
    meshPeersRef.current.clear();
    meshCandidateQueuesRef.current.clear();
    meshRemoteStreamsRef.current.forEach((ms) => {
      try { ms.getTracks().forEach((t) => t.stop()); } catch {}
    });
    meshRemoteStreamsRef.current.clear();

    stopAllTrackedHardwareStreams();

    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    setIsScreenSharing(false);
    setRemoteIsScreenSharing(false);
    setRemoteIsVideoOff(false);
    setScreenStreamState(null);
    setLocalStreamState(null);
    setRemoteStreamState(null);
    setAdditionalParticipants([]);
  }, [stopRingtone, preCallStream]);

  // Video element stream binding hook (ensures tracks are connected after DOM mounts)
  useEffect(() => {
    if (activeCallModalOpen) {
      const lStream = localStreamState || localStreamRef.current;
      const rStream = remoteStreamState || remoteStreamRef.current;
      if (lStream && localVideoRef.current && !isVideoOff) {
        if (localVideoRef.current.srcObject !== lStream) {
          localVideoRef.current.srcObject = lStream;
        }
      }
      if (rStream) {
        if (remoteVideoRef.current && remoteVideoRef.current.srcObject !== rStream) {
          remoteVideoRef.current.srcObject = rStream;
          remoteVideoRef.current.play().catch(() => {});
        }
        if (remoteAudioRef.current && remoteAudioRef.current.srcObject !== rStream) {
          remoteAudioRef.current.srcObject = rStream;
          remoteAudioRef.current.play().catch(() => {});
        }
      }
    }
  }, [activeCallModalOpen, isVideoOff, callStatus, activeCallType, isScreenSharing, localStreamState, remoteStreamState]);

  // Phase C2: Assembled participants list for AdaptiveVideoGrid & ScreenShareStage
  const activeCallParticipants = useMemo<GridParticipant[]>(() => {
    const list: GridParticipant[] = [];
    const lStream = localStreamState || localStreamRef.current;
    const rStream = remoteStreamState || remoteStreamRef.current;

    // 1. Local user tile
    list.push({
      userId: currentUserId || "local-user",
      name: (currentUser as any)?.profile?.fullName || (currentUser as any)?.name || currentUser?.email || "You",
      avatarUrl: (currentUser as any)?.profile?.avatarUrl || (currentUser as any)?.avatarUrl || null,
      stream: lStream,
      videoRef: localVideoRef,
      isLocal: true,
      isCameraOff: isVideoOff,
      isMuted: isMuted,
      isSpeaking: localIsSpeaking,
      isScreenSharing: isScreenSharing,
      state: "JOINED",
    });

    // 2. Primary Remote peer (if active call target exists)
    if (activeCallTargetId) {
      list.push({
        userId: activeCallTargetId,
        name: activeCallTargetName || "Colleague",
        avatarUrl: activeCallTargetAvatar || null,
        stream: rStream,
        videoRef: remoteVideoRef,
        isLocal: false,
        isCameraOff: remoteIsVideoOff || !rStream?.getVideoTracks().some((t) => t.enabled && t.readyState === "live"),
        isMuted: false,
        isSpeaking: remoteIsSpeaking,
        isScreenSharing: remoteIsScreenSharing,
        state: peerReconnecting ? "RECONNECTING" : "JOINED",
        reconnectCountdown: peerReconnecting?.graceSecondsRemaining,
      });
    }

    // 3. Additional invited / joined colleagues
    for (const ap of additionalParticipants) {
      if (ap.userId !== currentUserId && ap.userId !== activeCallTargetId) {
        list.push(ap);
      }
    }

    return list;
  }, [
    currentUserId,
    currentUser,
    isVideoOff,
    isMuted,
    localIsSpeaking,
    isScreenSharing,
    activeCallTargetId,
    activeCallTargetName,
    activeCallTargetAvatar,
    remoteIsVideoOff,
    remoteIsSpeaking,
    remoteIsScreenSharing,
    peerReconnecting,
    additionalParticipants,
    localStreamState,
    remoteStreamState,
  ]);

  // Phase C2: In-Call Colleague Invite Handler (Rings User-C directly on screen)
  const handleInviteColleagueToCall = async (targetUserId: string): Promise<boolean> => {
    const cId = activeCallIdRef.current || activeCallId;
    if (!cId) {
      toast.error("No active call session.");
      return false;
    }

    try {
      const socket = getSocketClient();
      if (socket?.connected) {
        socket.emit("call:invite_colleague", {
          callId: cId,
          targetUserId,
        });
      }

      const res: any = await api.post(`/api/calls/${encodeURIComponent(cId)}/invite-colleague`, { targetUserId });
      const ok = res?.success !== false && res?.data?.success !== false;
      if (ok) {
        const payload = res?.data?.invitedUser ? res.data : (res?.data?.data || res);
        const invitedContact = contacts.find((c) => (c.userId || c.id) === targetUserId);
        const invName = payload?.invitedUser?.name || invitedContact?.name || "Colleague";
        const invAvatar = payload?.invitedUser?.avatarUrl || invitedContact?.avatarUrl || null;
        setAdditionalParticipants((prev) => {
          if (prev.some((p) => p.userId === targetUserId)) return prev;
          return [
            ...prev,
            {
              userId: targetUserId,
              name: invName,
              avatarUrl: invAvatar,
              state: "INVITED",
              isCameraOff: true,
              isMuted: true,
            },
          ];
        });
        toast.success(`Calling ${invName}...`);
        return true;
      }
      return false;
    } catch (err: any) {
      console.warn("Invite colleague error:", err);
      const msg = err.response?.data?.error || err.message || "Failed to invite colleague";
      toast.error(msg);
      return false;
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // MULTI-PARTICIPANT GROUP MEETING LIFECYCLE & MEDIA CONTROLS
  // ──────────────────────────────────────────────────────────────────────────

  const cleanUpMeetingMedia = useCallback(() => {
    if (meetingLocalStreamRef.current) {
      meetingLocalStreamRef.current.getTracks().forEach((t) => t.stop());
      meetingLocalStreamRef.current = null;
    }
    if (meetingScreenStreamRef.current) {
      meetingScreenStreamRef.current.getTracks().forEach((t) => t.stop());
      meetingScreenStreamRef.current = null;
    }
    stopAllTrackedHardwareStreams();
    setActiveMeeting(null);
    setIsMeetingOpen(false);
    setMeetingParticipants([]);
    setMeetingIsMuted(false);
    setMeetingIsVideoOff(false);
    setMeetingIsScreenSharing(false);
  }, []);

  // Web Audio Speaking Activity Detection for Multi-Participant Group Meetings
  useEffect(() => {
    if (!isMeetingOpen || !meetingLocalStreamRef.current || meetingIsMuted) return;

    let audioContext: AudioContext | null = null;
    let workletNode: AudioWorkletNode | null = null;
    let analyser: AnalyserNode | null = null;
    let microphone: MediaStreamAudioSourceNode | null = null;
    let javascriptNode: ScriptProcessorNode | null = null;
    let speakingTimer: NodeJS.Timeout | null = null;
    let isCurrentlySpeaking = false;
    let isCleanedUp = false;

    const onSpeakingDetected = () => {
      if (isCleanedUp) return;
      if (!isCurrentlySpeaking) {
        isCurrentlySpeaking = true;
        setMeetingParticipants((prev) =>
          prev.map((p) => (p.isLocal || p.userId === currentUserId ? { ...p, isSpeaking: true } : p))
        );
        const socket = getSocketClient();
        if (socket && activeMeeting?.callId) {
          socket.emit("group-call:media-state", {
            callId: activeMeeting.callId,
            isMuted: meetingIsMuted,
            isCameraOff: meetingIsVideoOff,
            isScreenSharing: meetingIsScreenSharing,
            isSpeaking: true,
          });
        }
      }
      if (speakingTimer) clearTimeout(speakingTimer);
      speakingTimer = setTimeout(() => {
        if (isCleanedUp) return;
        isCurrentlySpeaking = false;
        setMeetingParticipants((prev) =>
          prev.map((p) => (p.isLocal || p.userId === currentUserId ? { ...p, isSpeaking: false } : p))
        );
        const socket = getSocketClient();
        if (socket && activeMeeting?.callId) {
          socket.emit("group-call:media-state", {
            callId: activeMeeting.callId,
            isMuted: meetingIsMuted,
            isCameraOff: meetingIsVideoOff,
            isScreenSharing: meetingIsScreenSharing,
            isSpeaking: false,
          });
        }
      }, 800);
    };

    (async () => {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        audioContext = new AudioCtx();

        const audioTrack = meetingLocalStreamRef.current?.getAudioTracks()[0];
        if (!audioTrack || !audioTrack.enabled) return;

        const audioStream = new MediaStream([audioTrack]);
        microphone = audioContext.createMediaStreamSource(audioStream);

        // Phase C3: AudioWorklet-based volume meter off the main UI thread
        let workletLoaded = false;
        if (audioContext.audioWorklet && typeof audioContext.audioWorklet.addModule === "function") {
          try {
            await audioContext.audioWorklet.addModule("/audio-processors/volume-meter-processor.js");
            if (isCleanedUp) return;
            workletNode = new AudioWorkletNode(audioContext, "volume-meter-processor");
            workletNode.port.onmessage = (event) => {
              if (meetingIsMuted || isCleanedUp) return;
              const { isSpeaking } = event.data || {};
              if (isSpeaking) {
                onSpeakingDetected();
              }
            };
            microphone.connect(workletNode);
            const silentGain = audioContext.createGain();
            silentGain.gain.value = 0;
            workletNode.connect(silentGain);
            silentGain.connect(audioContext.destination);
            workletLoaded = true;
          } catch (workletErr) {
            console.warn("[AudioWorklet] Fallback to AnalyserNode:", workletErr);
          }
        }

        // Safe Fallback for legacy browsers without AudioWorklet
        if (!workletLoaded && !isCleanedUp) {
          analyser = audioContext.createAnalyser();
          analyser.fftSize = 256;
          javascriptNode = audioContext.createScriptProcessor(2048, 1, 1);
          microphone.connect(analyser);
          analyser.connect(javascriptNode);
          javascriptNode.connect(audioContext.destination);

          javascriptNode.onaudioprocess = () => {
            if (!analyser || meetingIsMuted || isCleanedUp) return;
            const array = new Uint8Array(analyser.frequencyBinCount);
            analyser.getByteFrequencyData(array);
            let values = 0;
            const length = array.length;
            for (let i = 0; i < length; i++) {
              values += array[i];
            }
            const average = values / length;
            if (average > 15) {
              onSpeakingDetected();
            }
          };
        }
      } catch (err) {
        console.warn("Speaking activity detection initialization:", err);
      }
    })();

    return () => {
      isCleanedUp = true;
      if (speakingTimer) clearTimeout(speakingTimer);
      if (workletNode) {
        try { workletNode.disconnect(); workletNode.port.close(); } catch {}
      }
      if (javascriptNode) {
        try { javascriptNode.disconnect(); } catch {}
      }
      if (microphone) {
        try { microphone.disconnect(); } catch {}
      }
      if (audioContext && audioContext.state !== "closed") {
        audioContext.close().catch(() => {});
      }
    };
  }, [isMeetingOpen, meetingIsMuted, meetingIsVideoOff, meetingIsScreenSharing, activeMeeting?.callId, currentUserId]);

  const handleStartGroupMeeting = async (callType: "audio" | "video") => {
    if (!activeGroupId) return;
    if (activeCallModalOpen || activeMeeting) {
      toast.warning("You are already in an active call or meeting.");
      return;
    }

    const callId = `meeting_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const correlationId = `grp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    let meetingSessionStarted = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints(callType === "video"));
      registerActiveMediaStream(stream);
      meetingLocalStreamRef.current = stream;

      const hostName = (currentUser as any)?.profile?.fullName || (currentUser as any)?.name || currentUser?.email || "Host";
      const hostAvatar = (currentUser as any)?.avatarUrl || null;

      setActiveMeeting({
        callId,
        groupId: activeGroupId,
        groupName: activeGroup?.name || "Group Meeting",
        callType,
        isHost: true,
        creatorId: currentUserId,
        startedAt: Date.now(),
        status: "connecting",
      });

      setMeetingParticipants([
        {
          userId: currentUserId,
          name: hostName,
          avatar: hostAvatar,
          role: "host",
          isMuted: false,
          isCameraOff: callType === "audio",
          isScreenSharing: false,
          isSpeaking: false,
          isLocal: true,
        },
      ]);
      setMeetingIsMuted(false);
      setMeetingIsVideoOff(callType === "audio");
      setMeetingIsScreenSharing(false);
      setIsMeetingOpen(true);

      const socket = getSocketClient();
      let confirmedViaSocket = false;

      // 1. Primary fast path: Socket.IO confirmation with 4s timeout
      if (socket && socket.connected) {
        try {
          const socketStart = await new Promise<{ success: boolean; message?: string }>((resolve, reject) => {
            socket.timeout(4000).emit(
              "group-call:start",
              {
                callId,
                groupId: activeGroupId,
                groupName: activeGroup?.name || "Group Meeting",
                callType,
                correlationId,
              },
              (error: Error | null, response: { success?: boolean; message?: string }) => {
                if (error) {
                  reject(error);
                  return;
                }
                if (response?.success) {
                  resolve({ success: true, message: response.message });
                } else {
                  reject(new Error(response?.message || "Socket confirmation rejected"));
                }
              }
            );
          });
          if (socketStart?.success) confirmedViaSocket = true;
        } catch (sockErr) {
          console.warn("[GroupMeeting] Socket confirmation timeout or error, executing server-authoritative REST fallback:", sockErr);
        }
      }

      // 2. Server-authoritative REST fallback if socket timed out or was disconnected
      if (!confirmedViaSocket) {
        try {
          const restRes: any = await api.post("/api/chat/meetings/start", {
            callId,
            groupId: activeGroupId,
            groupName: activeGroup?.name || "Group Meeting",
            callType,
            correlationId,
          });
          if (restRes?.data?.success || restRes?.success) {
            confirmedViaSocket = true;
          } else {
            throw new Error(restRes?.data?.error || restRes?.error || "The meeting server did not confirm the meeting start.");
          }
        } catch (restErr: any) {
          throw new Error(restErr?.response?.data?.error || restErr?.message || "The meeting server did not confirm the meeting start.");
        }
      }

      meetingSessionStarted = true;
      setActiveMeeting((current) => (current?.callId === callId ? { ...current, status: "connected" } : current));
    } catch (err: any) {
      if (meetingSessionStarted) {
        getSocketClient().emit("group-call:leave", { callId });
      }
      cleanUpMeetingMedia();
      const errCorrelation = `err_${Date.now().toString(36)}`;
      console.error(`[MeetingStartError:${errCorrelation}]`, err);
      toast.error(err?.message || "Could not start the meeting.", {
        description: `Correlation ID: ${errCorrelation}. You can retry safely without duplicate sessions.`,
        action: {
          label: "Retry",
          onClick: () => handleStartGroupMeeting(callType),
        },
      });
    }
  };

  const handleAcceptGroupMeeting = async (incomingOverride?: any) => {
    const meetingData =
      incomingOverride && typeof incomingOverride === "object" && typeof incomingOverride.callId === "string"
        ? incomingOverride
        : incomingGroupMeeting;
    if (!meetingData) return;

    try {
      let stream: MediaStream | null = null;
      const verified = typeof window !== "undefined" ? (window as any).__HRMS_VERIFIED_CALLEE_STREAM__ : null;
      if (
        verified?.callId === meetingData.callId &&
        verified?.stream &&
        verified.stream.getTracks().some((t: MediaStreamTrack) => t.readyState === "live")
      ) {
        stream = verified.stream;
        (window as any).__HRMS_VERIFIED_CALLEE_STREAM__ = null;
      } else {
        stream = await acquireCallMediaStream(meetingData.callType === "video");
      }
      registerActiveMediaStream(stream);
      meetingLocalStreamRef.current = stream;
      stopRingtone();
      setIncomingGroupMeeting(null);

      const myName = (currentUser as any)?.profile?.fullName || (currentUser as any)?.name || currentUser?.email || "Member";
      const myAvatar = (currentUser as any)?.avatarUrl || null;

      setActiveMeeting({
        callId: meetingData.callId,
        groupId: meetingData.groupId,
        groupName: meetingData.groupName,
        callType: meetingData.callType,
        isHost: meetingData.callerId === currentUserId,
        creatorId: meetingData.callerId,
        startedAt: Date.now(),
        status: "connected",
      });

      setMeetingParticipants([
        {
          userId: currentUserId,
          name: myName,
          avatar: myAvatar,
          role: meetingData.callerId === currentUserId ? "host" : "participant",
          isMuted: false,
          isCameraOff: meetingData.callType === "audio",
          isScreenSharing: false,
          isSpeaking: false,
          isLocal: true,
        },
      ]);
      setMeetingIsMuted(false);
      setMeetingIsVideoOff(meetingData.callType === "audio");
      setMeetingIsScreenSharing(false);
      setIsMeetingOpen(true);

      const socket = getSocketClient();
      if (socket) {
        socket.emit("group-call:join", {
          callId: meetingData.callId,
        });
      }
    } catch (err: any) {
      toast.error(
        meetingData.callType === "video"
          ? "Please allow Camera and Microphone permissions before joining the meeting."
          : "Please allow Microphone permission before joining the meeting."
      );
    }
  };

  const handleDeclineGroupMeeting = () => {
    stopRingtone();
    setIncomingGroupMeeting(null);
  };

  const handleMeetingToggleMute = () => {
    if (meetingLocalStreamRef.current) {
      const track = meetingLocalStreamRef.current.getAudioTracks()[0];
      if (track) {
        track.enabled = meetingIsMuted;
      }
    }
    const nextMuted = !meetingIsMuted;
    setMeetingIsMuted(nextMuted);
    setMeetingParticipants((prev) =>
      prev.map((p) => (p.isLocal || p.userId === currentUserId ? { ...p, isMuted: nextMuted } : p))
    );
    const socket = getSocketClient();
    if (socket && activeMeeting?.callId) {
      socket.emit("group-call:media-state", {
        callId: activeMeeting.callId,
        isMuted: nextMuted,
        isCameraOff: meetingIsVideoOff,
        isScreenSharing: meetingIsScreenSharing,
        isSpeaking: false,
      });
    }
  };

  const handleMeetingToggleVideo = () => {
    if (meetingLocalStreamRef.current) {
      const track = meetingLocalStreamRef.current.getVideoTracks()[0];
      if (track) {
        track.enabled = meetingIsVideoOff;
      }
    }
    const nextVideoOff = !meetingIsVideoOff;
    setMeetingIsVideoOff(nextVideoOff);
    setMeetingParticipants((prev) =>
      prev.map((p) => (p.isLocal || p.userId === currentUserId ? { ...p, isCameraOff: nextVideoOff } : p))
    );
    const socket = getSocketClient();
    if (socket && activeMeeting?.callId) {
      socket.emit("group-call:media-state", {
        callId: activeMeeting.callId,
        isMuted: meetingIsMuted,
        isCameraOff: nextVideoOff,
        isScreenSharing: meetingIsScreenSharing,
        isSpeaking: false,
      });
    }
  };

  const handleMeetingToggleScreenShare = async () => {
    if (meetingIsScreenSharing) {
      if (meetingScreenStreamRef.current) {
        meetingScreenStreamRef.current.getTracks().forEach((t) => t.stop());
        meetingScreenStreamRef.current = null;
      }
      setMeetingIsScreenSharing(false);
      setMeetingParticipants((prev) =>
        prev.map((p) => (p.isLocal || p.userId === currentUserId ? { ...p, isScreenSharing: false } : p))
      );
      const socket = getSocketClient();
      if (socket && activeMeeting?.callId) {
        socket.emit("group-call:media-state", {
          callId: activeMeeting.callId,
          isMuted: meetingIsMuted,
          isCameraOff: meetingIsVideoOff,
          isScreenSharing: false,
          isSpeaking: false,
        });
      }
    } else {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        registerActiveMediaStream(screenStream);
        meetingScreenStreamRef.current = screenStream;
        setMeetingIsScreenSharing(true);
        setMeetingParticipants((prev) =>
          prev.map((p) => (p.isLocal || p.userId === currentUserId ? { ...p, isScreenSharing: true } : p))
        );

        screenStream.getVideoTracks()[0].onended = () => {
          setMeetingIsScreenSharing(false);
          setMeetingParticipants((prev) =>
            prev.map((p) => (p.isLocal || p.userId === currentUserId ? { ...p, isScreenSharing: false } : p))
          );
          const socket = getSocketClient();
          if (socket && activeMeeting?.callId) {
            socket.emit("group-call:media-state", {
              callId: activeMeeting.callId,
              isMuted: meetingIsMuted,
              isCameraOff: meetingIsVideoOff,
              isScreenSharing: false,
              isSpeaking: false,
            });
          }
        };

        const socket = getSocketClient();
        if (socket && activeMeeting?.callId) {
          socket.emit("group-call:media-state", {
            callId: activeMeeting.callId,
            isMuted: meetingIsMuted,
            isCameraOff: meetingIsVideoOff,
            isScreenSharing: true,
            isSpeaking: false,
          });
        }
      } catch (err: any) {
        console.warn("Screen sharing cancelled or denied:", err);
      }
    }
  };

  const handleMeetingLeave = () => {
    if (activeMeeting) {
      const durationSeconds = Math.max(1, Math.round((Date.now() - activeMeeting.startedAt) / 1000));
      const socket = getSocketClient();
      if (socket?.connected) {
        socket.emit("group-call:leave", {
          callId: activeMeeting.callId,
          durationSeconds,
        });
      }
      // REST is authoritative on serverless deployments where Socket.IO is unavailable
      api
        .post(`/api/chat/meetings/${encodeURIComponent(activeMeeting.callId)}/leave`, { durationSeconds })
        .catch(() => {});
    }
    cleanUpMeetingMedia();
    toast.info("You left the meeting.");
  };

  const handleMeetingEndForEveryone = () => {
    if (activeMeeting) {
      const durationSeconds = Math.max(1, Math.round((Date.now() - activeMeeting.startedAt) / 1000));
      const socket = getSocketClient();
      if (socket) {
        socket.emit("group-call:end", {
          callId: activeMeeting.callId,
          durationSeconds,
        });
      }
      api.post(`/api/chat/meetings/${activeMeeting.callId}/end`).catch(() => {});
    }
    cleanUpMeetingMedia();
    toast.info("Meeting ended for everyone.");
    queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
  };

  const handleMeetingRemoveParticipant = (targetUserId: string) => {
    if (!activeMeeting) return;
    const socket = getSocketClient();
    if (socket?.connected) {
      socket.emit("group-call:remove_participant", {
        callId: activeMeeting.callId,
        targetUserId,
      });
    }
    api
      .post(`/api/chat/meetings/${encodeURIComponent(activeMeeting.callId)}/remove`, { targetUserId })
      .catch(() => {});
    setMeetingParticipants((prev) => prev.filter((p) => p.userId !== targetUserId));
    toast.info("Participant removed from meeting.");
  };

  const handleMeetingInviteColleagues = (targetUserIds: string[]) => {
    if (!activeMeeting || targetUserIds.length === 0) return;
    const socket = getSocketClient();
    if (socket?.connected) {
      socket.emit("group-call:invite_users", {
        callId: activeMeeting.callId,
        userIds: targetUserIds,
      });
    }
    api
      .post(`/api/chat/meetings/${encodeURIComponent(activeMeeting.callId)}/invite`, {
        userIds: targetUserIds,
      })
      .catch(() => {});
    toast.success(`Ringing ${targetUserIds.length} colleague${targetUserIds.length > 1 ? "s" : ""}...`);
  };

  const handleInMeetingSendMessage = async (text: string) => {
    if (!activeThreadId || !text.trim()) return;
    try {
      await api.post("/api/chat/messages", {
        threadId: activeThreadId,
        content: text.trim(),
        groupId: activeThreadType === "group" ? activeGroupId : undefined,
        recipientId: activeThreadType === "direct" ? activeTargetUserId : undefined,
      });
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
    } catch (err: any) {
      toast.error("Failed to send message: " + (err?.message || "error"));
    }
  };

  const handleIncomingGroupMeeting = useCallback((data: any) => {
    if (!data || !data.callId) return;
    const dedupeKey = data.eventId || `group_call_${data.callId}`;
    if (handledGroupEventsRef.current.has(dedupeKey)) return;
    handledGroupEventsRef.current.add(dedupeKey);

    if (data.callerId === currentUserId) return;
    if (activeMeeting?.callId === data.callId) return;

    if (activeMeeting || activeCallModalOpen) {
      toast.info(`Incoming group meeting in ${data.groupName || "group"} from ${data.callerName || "a colleague"}`);
      return;
    }

    setIncomingGroupMeeting({
      callId: data.callId,
      groupId: data.groupId,
      groupName: data.groupName || "Group Meeting",
      callType: data.callType || "audio",
      callerId: data.callerId,
      callerName: data.callerName || "Colleague",
      callerAvatar: data.callerAvatar || null,
      eventId: dedupeKey,
    });
    startRingtone();

    setTimeout(() => {
      setIncomingGroupMeeting((curr) => {
        if (curr && curr.callId === data.callId) {
          stopRingtone();
          return null;
        }
        return curr;
      });
    }, 60000);
  }, [currentUserId, activeMeeting, activeCallModalOpen, startRingtone, stopRingtone]);

  const handleGroupStateSync = useCallback((data: any) => {
    if (data && data.participants) {
      const synced: MeetingParticipant[] = data.participants.map((p: any) => ({
        userId: p.userId,
        name: p.name,
        avatar: p.avatar || null,
        role: p.role || "participant",
        isMuted: Boolean(p.isMuted),
        isCameraOff: Boolean(p.isCameraOff),
        isScreenSharing: Boolean(p.isScreenSharing),
        isSpeaking: Boolean(p.isSpeaking),
        isLocal: p.userId === currentUserId,
      }));
      setMeetingParticipants(synced);
    }
  }, [currentUserId]);

  const handleGroupUserJoined = useCallback((data: any) => {
    if (data && data.user) {
      const newUser: MeetingParticipant = {
        userId: data.user.userId,
        name: data.user.name,
        avatar: data.user.avatar || null,
        role: data.user.role || "participant",
        isMuted: Boolean(data.user.isMuted),
        isCameraOff: Boolean(data.user.isCameraOff),
        isScreenSharing: Boolean(data.user.isScreenSharing),
        isSpeaking: false,
        isLocal: data.user.userId === currentUserId,
      };
      setMeetingParticipants((prev) => {
        if (prev.some((p) => p.userId === newUser.userId)) {
          return prev.map((p) => (p.userId === newUser.userId ? { ...p, ...newUser } : p));
        }
        return [...prev, newUser];
      });
      toast.info(`${data.user.name} joined the meeting`);
    }
  }, [currentUserId]);

  const handleGroupUserLeft = useCallback((data: any) => {
    if (data && data.userId) {
      setMeetingParticipants((prev) => {
        const departing = prev.find((p) => p.userId === data.userId);
        if (departing) {
          toast.info(`${departing.name} left the meeting`);
        }
        return prev.filter((p) => p.userId !== data.userId);
      });
    }
  }, []);

  const handleGroupMediaState = useCallback((data: any) => {
    if (data && data.userId) {
      setMeetingParticipants((prev) =>
        prev.map((p) =>
          p.userId === data.userId
            ? {
                ...p,
                isMuted: data.isMuted !== undefined ? Boolean(data.isMuted) : p.isMuted,
                isCameraOff: data.isCameraOff !== undefined ? Boolean(data.isCameraOff) : p.isCameraOff,
                isScreenSharing: data.isScreenSharing !== undefined ? Boolean(data.isScreenSharing) : p.isScreenSharing,
                isSpeaking: data.isSpeaking !== undefined ? Boolean(data.isSpeaking) : p.isSpeaking,
              }
            : p
        )
      );
    }
  }, []);

  const handleGroupMeetingEnded = useCallback((data: any) => {
    if (activeMeeting?.callId === data?.callId || !data?.callId) {
      toast.info(data?.reason || "Meeting ended by host.");
      cleanUpMeetingMedia();
      queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
    }
  }, [activeMeeting?.callId, cleanUpMeetingMedia, queryClient]);

  const handleGroupMeetingRemoved = useCallback((data: any) => {
    if (data?.targetUserId === currentUserId) {
      toast.error("You were removed from the meeting by the host.");
      cleanUpMeetingMedia();
    }
  }, [currentUserId, cleanUpMeetingMedia]);

  // Trickle-ICE batching: every relayed signal is an HTTP request + Pusher event on serverless deployments,
  // so ICE candidates gathered within 250ms are coalesced into a single `candidates` signal.
  const pendingIceBatchesRef = useRef<Map<string, { timer: ReturnType<typeof setTimeout>; candidates: any[] }>>(new Map());

  const emitWebRtcSignal = useCallback((targetUserId: string, callId: string, signal: any) => {
    if (!targetUserId || !callId || !signal) return;
    if (signal.type === "candidate" && signal.candidate && !signal._batched) {
      const key = `${callId}::${targetUserId}`;
      const candidateJson =
        typeof signal.candidate?.toJSON === "function" ? signal.candidate.toJSON() : signal.candidate;
      const existing = pendingIceBatchesRef.current.get(key);
      if (existing) {
        existing.candidates.push(candidateJson);
        return;
      }
      const entry = {
        candidates: [candidateJson],
        timer: setTimeout(() => {
          pendingIceBatchesRef.current.delete(key);
          emitWebRtcSignal(targetUserId, callId, {
            type: "candidates",
            candidates: entry.candidates,
            _batched: true,
          });
        }, 250),
      };
      pendingIceBatchesRef.current.set(key, entry);
      return;
    }
    const enrichedSignal = signal._sid
      ? signal
      : { ...signal, _sid: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` };

    try {
      const socket = getSocketClient();
      if (socket?.connected) {
        socket.emit("call:signal", {
          toUserId: targetUserId,
          targetUserId,
          callId,
          signal: enrichedSignal,
        });
      }
    } catch {}

    api
      .post(`/api/calls/${encodeURIComponent(callId)}/signal`, {
        toUserId: targetUserId,
        signal: enrichedSignal,
      })
      .catch(() => {});
  }, []);

  const processWebRtcSignalForPeer = useCallback(
    async (
      pc: RTCPeerConnection,
      candidateQueue: RTCIceCandidateInit[],
      senderId: string,
      callId: string,
      signal: any
    ) => {
      if (!pc || !signal || pc.signalingState === "closed") return;
      try {
        const normalizeSessionDesc = (sig: any): RTCSessionDescriptionInit | null => {
          if (!sig) return null;
          if (typeof sig.sdp === "string") {
            return { type: sig.type, sdp: sig.sdp };
          }
          if (sig.sdp && typeof sig.sdp === "object" && typeof sig.sdp.sdp === "string") {
            return { type: sig.sdp.type || sig.type, sdp: sig.sdp.sdp };
          }
          return null;
        };

        if (signal.type === "callee-ready") {
          if (pc.signalingState === "stable" && (!pc.remoteDescription || !pc.remoteDescription.type)) {
            if (callId && acceptedOfferSentForCallRef.current !== callId) {
              acceptedOfferSentForCallRef.current = callId;
            }
            if (callTimeoutTimerRef.current) {
              clearTimeout(callTimeoutTimerRef.current);
              callTimeoutTimerRef.current = null;
            }
            if (callStatusRef.current === "calling" || callStatusRef.current === "ringing") {
              callStatusRef.current = "connected";
              setCallStatus("connected");
            }
            const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
            await pc.setLocalDescription(offer);
            emitWebRtcSignal(senderId, callId, { type: "offer", sdp: offer });
          }
        } else if (signal.type === "offer" && signal.sdp) {
          const remoteDesc = normalizeSessionDesc(signal);
          if (!remoteDesc) return;
          // Match mobile webrtc-engine (`myId > peerUserId`) and group mesh (`currentUserId > senderId`)
          const isPolite = String(currentUserId) > String(senderId);
          const offerCollision = pc.signalingState !== "stable";
          if (offerCollision) {
            if (!isPolite) {
              return;
            }
            try {
              await pc.setLocalDescription({ type: "rollback" } as any);
            } catch {}
          }
          await pc.setRemoteDescription(new RTCSessionDescription(remoteDesc));
          while (candidateQueue.length > 0) {
            const cand = candidateQueue.shift();
            if (cand) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch {}
            }
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          emitWebRtcSignal(senderId, callId, { type: "answer", sdp: answer });
        } else if (signal.type === "answer" && signal.sdp) {
          const remoteDesc = normalizeSessionDesc(signal);
          if (!remoteDesc || pc.signalingState !== "have-local-offer") return;
          await pc.setRemoteDescription(new RTCSessionDescription(remoteDesc));
          while (candidateQueue.length > 0) {
            const cand = candidateQueue.shift();
            if (cand) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch {}
            }
          }
        } else if (signal.type === "candidate" && signal.candidate) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } catch {}
          } else {
            candidateQueue.push(signal.candidate);
          }
        } else if (signal.type === "candidates" && Array.isArray(signal.candidates)) {
          for (const cand of signal.candidates) {
            if (!cand) continue;
            if (pc.remoteDescription && pc.remoteDescription.type) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch {}
            } else {
              candidateQueue.push(cand);
            }
          }
        }
      } catch (err) {
        console.error("[WebRTC] Error processing peer signal:", err);
      }
    },
    [currentUserId, emitWebRtcSignal]
  );

  const ensureMeshPeerConnection = useCallback(
    async (peerUserId: string, callId: string, createInitialOffer: boolean) => {
      if (!peerUserId || peerUserId === currentUserId || !callId) return null;
      const existing = meshPeersRef.current.get(peerUserId);
      if (existing && existing.signalingState !== "closed" && existing.connectionState !== "closed") {
        if (createInitialOffer && existing.signalingState === "stable") {
          try {
            const offer = await existing.createOffer();
            await existing.setLocalDescription(offer);
            emitWebRtcSignal(peerUserId, callId, { type: "offer", sdp: offer });
          } catch {}
        }
        return existing;
      }

      const rtcIceServers = await getCachedWebRtcIceServers();

      const mpc = new RTCPeerConnection({ iceServers: rtcIceServers });
      meshPeersRef.current.set(peerUserId, mpc);
      if (!meshCandidateQueuesRef.current.has(peerUserId)) {
        meshCandidateQueuesRef.current.set(peerUserId, []);
      }

      const localStream = localStreamRef.current;
      const activeScreenTrack = screenStreamRef.current
        ?.getVideoTracks()
        .find((t) => t.readyState === "live");

      if (localStream) {
        localStream.getAudioTracks().forEach((track) => {
          mpc.addTrack(track, localStream);
        });
        if (activeScreenTrack && screenStreamRef.current) {
          mpc.addTrack(activeScreenTrack, screenStreamRef.current);
        } else {
          localStream.getVideoTracks().forEach((track) => {
            mpc.addTrack(track, localStream);
          });
        }
      } else if (activeScreenTrack && screenStreamRef.current) {
        mpc.addTrack(activeScreenTrack, screenStreamRef.current);
      }

      mpc.onicecandidate = (ev) => {
        if (ev.candidate) {
          emitWebRtcSignal(peerUserId, callId, { type: "candidate", candidate: ev.candidate });
        }
      };

      mpc.ontrack = (ev) => {
        const incomingTracks = ev.streams?.[0]?.getTracks() || (ev.track ? [ev.track] : []);
        const prevStream = meshRemoteStreamsRef.current.get(peerUserId);
        const mergedMap = new Map<string, MediaStreamTrack>();
        if (prevStream) {
          prevStream
            .getTracks()
            .filter((t) => t.readyState !== "ended")
            .forEach((t) => mergedMap.set(`${t.kind}:${t.id}`, t));
        }
        incomingTracks.forEach((t) => {
          // Replace any older track of the same kind when renegotiated
          for (const [k, existingTrack] of mergedMap.entries()) {
            if (existingTrack.kind === t.kind && existingTrack.id !== t.id) {
              mergedMap.delete(k);
            }
          }
          mergedMap.set(`${t.kind}:${t.id}`, t);
        });
        const nextStream = new MediaStream(Array.from(mergedMap.values()));
        meshRemoteStreamsRef.current.set(peerUserId, nextStream);

        const syncMeshParticipantStream = () => {
          const refreshed = new MediaStream(
            Array.from(mergedMap.values()).filter((t) => t.readyState !== "ended")
          );
          meshRemoteStreamsRef.current.set(peerUserId, refreshed);
          const hasLiveVideo = refreshed
            .getVideoTracks()
            .some((t) => t.enabled && t.readyState === "live");
          setAdditionalParticipants((prev) => {
            const idx = prev.findIndex((p) => p.userId === peerUserId);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = {
                ...copy[idx],
                state: "JOINED",
                stream: refreshed,
                isCameraOff: hasLiveVideo ? false : copy[idx].isCameraOff,
              };
              return copy;
            }
            return [
              ...prev,
              {
                userId: peerUserId,
                name: "Colleague",
                state: "JOINED",
                stream: refreshed,
                isCameraOff: !hasLiveVideo,
                isMuted: false,
              },
            ];
          });
        };

        syncMeshParticipantStream();
        incomingTracks.forEach((t) => {
          t.onunmute = syncMeshParticipantStream;
        });
      };

      const buffered = pendingCallSignalsRef.current.get(peerUserId);
      if (buffered && buffered.length > 0) {
        pendingCallSignalsRef.current.delete(peerUserId);
        const queue = meshCandidateQueuesRef.current.get(peerUserId) || [];
        for (const pkt of buffered) {
          if (pkt?.signal) {
            await processWebRtcSignalForPeer(mpc, queue, peerUserId, callId, pkt.signal);
          }
        }
      }

      if (createInitialOffer) {
        try {
          const offer = await mpc.createOffer();
          await mpc.setLocalDescription(offer);
          emitWebRtcSignal(peerUserId, callId, { type: "offer", sdp: offer });
        } catch (err) {
          console.warn("[Mesh] Failed creating initial offer to", peerUserId, err);
        }
      }

      return mpc;
    },
    [currentUserId, emitWebRtcSignal, processWebRtcSignalForPeer]
  );

  // ──────────────────────────────────────────────────────────────────────────
  // 2. REAL-TIME SUBSCRIPTION LAYER (Socket.io & WebRTC Signaling)
  // ──────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    let socket: any = null;
    try {
      socket = getSocketClient();
    } catch {
      return;
    }

    if (!socket) return;

    if (activeThreadId) {
      socket.emit("chat:join", { threadId: activeThreadId });
    }

    const handleIncomingMessage = (payload: any) => {
      const msg = payload?.message || payload;
      const threadId = payload?.threadId || msg?.threadId;

      if (threadId === activeThreadId && msg && msg.id) {
        setOptimisticMessages((prev) =>
          prev.filter((m) => m.clientTempId !== msg.clientTempId && m.id !== msg.id)
        );

        const formatted = formatMessageItem(msg, currentUserId);
        queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
          if (!old) return { messages: [formatted], hasMore: false };
          const list = Array.isArray(old.messages) ? old.messages : [];
          const exists = list.some((m: any) => m.id === formatted.id);
          if (exists) {
            return {
              ...old,
              messages: list.map((m: any) => (m.id === formatted.id ? formatted : m)),
            };
          }
          return {
            ...old,
            messages: [...list, formatted],
          };
        });

        // Auto-ack delivery via WebSocket
        if (msg.senderId !== currentUserId) {
          socket.emit("chat:delivered", { threadId: activeThreadId, messageIds: [msg.id] });
        }

        // Play soft message notification sound when enabled & not in Do Not Disturb
        const prefs = userChatPreferencesRef.current;
        if (msg.senderId !== currentUserId && prefs.notificationSound && !prefs.doNotDisturb) {
          try {
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            if (AudioCtx) {
              const ctx = new AudioCtx();
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = "sine";
              osc.frequency.setValueAtTime(660, ctx.currentTime);
              gain.gain.setValueAtTime(0.06, ctx.currentTime);
              gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.15);
              setTimeout(() => {
                ctx.close().catch(() => {});
              }, 250);
            }
          } catch {}
        }

        // Auto-scroll if near bottom
        const container = scrollContainerRef.current;
        if (container) {
          const distFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
          if (distFromBottom < 140) {
            scrollToBottom(false);
          } else {
            setUnreadBelowCount((c) => c + 1);
            setShowScrollBottom(true);
          }
        }
      }

      // Update conversations query cache targeted
      queryClient.setQueryData(["chat", "conversations"], (old: any) => {
        if (!old || !Array.isArray(old)) return old;
        return old.map((conv: any) => {
          if (conv.threadId === threadId) {
            return {
              ...conv,
              lastMessage: msg?.content || (msg?.attachments?.length ? "Shared attachment" : (msg?.voiceNote ? "Voice message" : "Message")),
              lastMessageTime: formatTime12hInTz(msg?.createdAt || Date.now(), tenantDefaultTimezone),
              lastEventType: msg?.eventType || null,
              lastEventMetadata: msg?.eventMetadata || null,
              unreadCount: threadId === activeThreadId ? 0 : (conv.unreadCount || 0) + 1,
            };
          }
          return conv;
        });
      });
    };

    const handleMessageEdited = (payload: any) => {
      const msg = payload?.message || payload;
      const threadId = payload?.threadId || msg?.threadId;
      if (threadId === activeThreadId && msg && msg.id) {
        queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
          if (!old || !old.messages) return old;
          return {
            ...old,
            messages: old.messages.map((m: any) =>
              m.id === msg.id
                ? {
                    ...m,
                    content: msg.content,
                    isEdited: true,
                    editedAt: msg.editedAt,
                    editHistory: Array.isArray(msg.editHistory) ? msg.editHistory : m.editHistory,
                  }
                : m
            ),
          };
        });
      }
    };

    const handleMessageDeleted = (payload: any) => {
      const { id, threadId, isDeletedForEveryone, deletedForUserId } = payload || {};
      if (threadId === activeThreadId) {
        queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
          if (!old || !old.messages) return old;
          if (isDeletedForEveryone) {
            return {
              ...old,
              messages: old.messages.map((m: any) =>
                m.id === id
                  ? {
                      ...m,
                      isDeletedForEveryone: true,
                      content: "This message was deleted",
                      attachments: [],
                      voiceNote: undefined,
                      poll: undefined,
                      reactions: {},
                      urlPreviews: [],
                    }
                  : m
              ),
            };
          } else if (deletedForUserId === currentUserId) {
            return {
              ...old,
              messages: old.messages.filter((m: any) => m.id !== id),
            };
          }
          return old;
        });
        setOptimisticMessages((prev) => prev.filter((m) => m.id !== id));
      }
    };

    const handleReactionEvent = (payload: any) => {
      const { id, threadId, reactions } = payload || {};
      if (threadId === activeThreadId) {
        queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
          if (!old || !old.messages) return old;
          return {
            ...old,
            messages: old.messages.map((m: any) =>
              m.id === id ? { ...m, reactions } : m
            ),
          };
        });
      }
    };

    const handlePollUpdated = (payload: any) => {
      const { id, threadId, poll } = payload || {};
      if (threadId === activeThreadId) {
        queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
          if (!old || !old.messages) return old;
          return {
            ...old,
            messages: old.messages.map((m: any) =>
              m.id === id ? { ...m, poll } : m
            ),
          };
        });
      }
    };

    const handleTypingEvent = (data: { threadId: string; userId: string; isTyping: boolean }) => {
      if (data.threadId === activeThreadId && data.userId !== currentUserId) {
        setTypingUsers((prev) => ({
          ...prev,
          [data.userId]: data.isTyping,
        }));
      }
    };

    const handleReadReceipt = (data: { threadId: string; userId: string; readerName?: string }) => {
      if (data?.userId === currentUserId) return;
      if (data?.threadId === activeThreadId) {
        queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
          if (!old || !old.messages) return old;
          let changed = false;
          const nextMessages = old.messages.map((m: any) => {
            if (m.senderId === currentUserId) {
              const prevSeen = Array.isArray(m.seenBy) ? m.seenBy : [];
              const alreadyInSeen = prevSeen.some((s: any) => s.userId === data.userId);
              const updatedSeen = alreadyInSeen
                ? prevSeen
                : [...prevSeen, { userId: data.userId, name: data.readerName || "Member", readAt: new Date().toISOString() }];
              if (m.deliveryStatus !== "seen" || !alreadyInSeen) {
                changed = true;
                return { ...m, deliveryStatus: "seen", status: "read", seenBy: updatedSeen };
              }
            }
            return m;
          });
          return changed ? { ...old, messages: nextMessages } : old;
        });
      }
    };

    const handleDeliveredReceipt = (data: { threadId: string; messageIds: string[]; userId?: string }) => {
      if (data?.userId === currentUserId) return;
      if (data?.threadId === activeThreadId && Array.isArray(data.messageIds)) {
        const idSet = new Set(data.messageIds);
        queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
          if (!old || !old.messages) return old;
          let changed = false;
          const nextMessages = old.messages.map((m: any) => {
            if (idSet.has(m.id) && m.deliveryStatus !== "seen" && m.deliveryStatus !== "delivered") {
              changed = true;
              return { ...m, deliveryStatus: "delivered" };
            }
            return m;
          });
          return changed ? { ...old, messages: nextMessages } : old;
        });
      }
    };

    const handlePresenceUpdate = (data?: any) => {
      const targetUid = data?.userId ? String(data.userId) : "";
      if (targetUid) {
        queryClient.setQueryData<string[]>(["chat", "presence"], (old) => {
          const next = new Set(Array.isArray(old) ? old : []);
          if (data?.status === "offline") {
            next.delete(targetUid);
          } else {
            next.add(targetUid);
          }
          return Array.from(next);
        });
      }
      queryClient.invalidateQueries({ queryKey: ["chat", "presence"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "participant"] });
    };

    const handleGroupUpdate = (data?: any) => {
      const g = data?.group;
      const gId = data?.groupId || g?.id || (data?.threadId?.startsWith("group_") ? data.threadId.replace("group_", "") : computedGroupId);
      if (g && gId) {
        queryClient.setQueryData<GroupItem[]>(["chat", "groups"], (old) => {
          if (!old) return old;
          return old.map((item) => (item.id === gId ? { ...item, ...g } : item));
        });
        queryClient.setQueryData<ConversationSummaryItem[]>(["chat", "conversations"], (old) => {
          if (!old) return old;
          return old.map((item) =>
            item.groupId === gId || item.threadId === `group_${gId}`
              ? { ...item, title: g.name || item.title, name: g.name || item.title, avatarUrl: g.avatarUrl !== undefined ? g.avatarUrl : item.avatarUrl }
              : item
          );
        });
        if (g.name && (gId === computedGroupId || `group_${gId}` === activeThreadId)) {
          setActiveThreadTitle(g.name);
        }
      }
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      if (gId) {
        queryClient.invalidateQueries({ queryKey: ["chat", "group_activity", gId] });
        queryClient.invalidateQueries({ queryKey: ["chat", "messages", `group_${gId}`] });
      } else {
        queryClient.invalidateQueries({ queryKey: ["chat", "group_activity"] });
      }
    };

    // ── WebRTC Signaling Listeners ──
    const handleIncomingCall = (data: any) => {
      if (!data?.callId || !data?.fromUserId) return;

      // If user is already in a call, intimation only — never disrupt ongoing call
      if (activeCallIdRef.current && activeCallIdRef.current !== data.callId) {
        toast.info(
          `Incoming call from ${data.callerName || "a colleague"} was blocked because you are currently on another call.`
        );
        return;
      }

      setIncomingCall((current) => {
        // FullScreenIncomingCall (IncomingCallProvider) handles the 1:1 modal & ringtone globally;
        // keep call metadata synced here for WebRTC SDP offer/answer negotiation.
        if (current?.callId === data.callId) return current;
        return {
          callId: data.callId,
          fromUserId: data.fromUserId,
          type: data.type || data.callType || "audio",
          callerName: data.callerName || "Colleague",
          callerPhone: data.callerPhone,
          callerEmail: data.callerEmail,
          callerAvatarUrl: data.callerAvatarUrl,
          threadId: data.threadId,
          isAdditionalParticipant: Boolean(data.isAdditionalParticipant),
        } as any;
      });

      if (incomingCallTimerRef.current) {
        clearTimeout(incomingCallTimerRef.current);
        incomingCallTimerRef.current = null;
      }
      // Auto-reject on callee side after 60 seconds without answer
      incomingCallTimerRef.current = setTimeout(() => {
        handleRejectIncomingCall("timeout");
      }, 60000);
    };

    const handleCallAccepted = async (data: any) => {
      const cId = data?.callId || activeCallIdRef.current || activeCallId;
      if (!cId) return;
      if (activeCallIdRef.current && data?.callId && data.callId !== activeCallIdRef.current) {
        return;
      }
      if (acceptedOfferSentForCallRef.current === cId) {
        return;
      }
      acceptedOfferSentForCallRef.current = cId;

      if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
    }
    stopCallRecording();
    if (callTimeoutTimerRef.current) {
        clearTimeout(callTimeoutTimerRef.current);
        callTimeoutTimerRef.current = null;
      }
      callStatusRef.current = "connected";
      setCallStatus("connected");
      toast.success("Call connected!");

      const targetPeerId =
        data?.acceptedBy || activeCallTargetIdRef.current || activeCallTargetId;

      // Caller creates WebRTC offer
      if (peerConnectionRef.current && targetPeerId) {
        try {
          const offer = await peerConnectionRef.current.createOffer();
          await peerConnectionRef.current.setLocalDescription(offer);
          emitWebRtcSignal(targetPeerId, cId, { type: "offer", sdp: offer });
        } catch (err: any) {
          console.error("Failed to create WebRTC offer:", err);
        }
      }
    };

    const handleCallRejected = (data: any) => {
      if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
    }
    stopCallRecording();
    if (callTimeoutTimerRef.current) {
        clearTimeout(callTimeoutTimerRef.current);
        callTimeoutTimerRef.current = null;
      }
      toast.info(`Call declined (${data?.reason || "unavailable"}).`);
      cleanUpMedia();
      setActiveCallModalOpen(false);
      setIsCallMinimized(false);
      setCallSummary(null);
      callStatusRef.current = "ended";
      setCallStatus("ended");
      queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
    };

    const handleCallCancelled = (data?: any) => {
      const curCallId = activeCallIdRef.current || activeCallId;
      if (data?.callId && curCallId && data.callId !== curCallId) {
        return;
      }
      if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
    }
    stopCallRecording();
    if (callTimeoutTimerRef.current) {
        clearTimeout(callTimeoutTimerRef.current);
        callTimeoutTimerRef.current = null;
      }
      if (incomingCallTimerRef.current) {
        clearTimeout(incomingCallTimerRef.current);
        incomingCallTimerRef.current = null;
      }
      const peerName =
        data?.endedByName ||
        data?.callerName ||
        activeCallTargetNameRef.current ||
        activeCallTargetName ||
        "Colleague";
      const wasConnected =
        callStatusRef.current === "connected" ||
        data?.reason === "ended" ||
        Boolean(remoteStreamRef.current);

      if (data?.endedBy !== currentUserId) {
        toast.info(
          wasConnected ? `${peerName} has left the call` : "Call was cancelled by the caller."
        );
      }
      setIncomingCall(null);
      cleanUpMedia();
      setActiveCallModalOpen(false);
      setIsCallMinimized(false);
      setCallSummary(null);
      setActiveCallTargetAvatar(null);
      callStatusRef.current = "ended";
      setCallStatus("ended");
      queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
    };

    const handleCallBusy = (data: any) => {
      const curCallId = activeCallIdRef.current || activeCallId;
      // If we are currently in an active or connected call with a different callId,
      // this is an intimation that someone tried to call us while we were busy.
      // A busy notification must NEVER terminate or clean up our existing active call!
      if (curCallId && data?.callId && data.callId !== curCallId) {
        setCallWaitingNotice({
          callId: data.callId,
          requestedBy: data.requestedBy || "",
          requestedByName: data.requestedByName || "A colleague",
          reason: data.reason || "Another incoming call was blocked because you are already in a call.",
        });
        return;
      }

      if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
    }
    stopCallRecording();
    if (callTimeoutTimerRef.current) {
        clearTimeout(callTimeoutTimerRef.current);
        callTimeoutTimerRef.current = null;
      }
      cleanUpMedia();
      setActiveCallModalOpen(false);
      setIsCallMinimized(false);
      setCallSummary(null);
      callStatusRef.current = "ended";
      setCallStatus("ended");
      setBusyStateData({
        callId: data?.callId || "",
        targetName: activeCallTargetNameRef.current || activeCallTargetName || "Colleague",
        targetUserId: activeCallTargetIdRef.current || activeCallTargetId,
        reason: data?.reason || "User is currently on another call.",
      });
      queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
    };

    const handleCallTimeout = (data: any) => {
      if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
    }
    stopCallRecording();
    if (callTimeoutTimerRef.current) {
        clearTimeout(callTimeoutTimerRef.current);
        callTimeoutTimerRef.current = null;
      }
      if (incomingCallTimerRef.current) {
        clearTimeout(incomingCallTimerRef.current);
        incomingCallTimerRef.current = null;
      }
      toast.info(data?.message || "No answer. Call timed out.");
      setIncomingCall(null);
      cleanUpMedia();
      setActiveCallModalOpen(false);
      setIsCallMinimized(false);
      setCallSummary(null);
      callStatusRef.current = "ended";
      setCallStatus("ended");
      queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
    };

    const handleCallSignal = async (data: any) => {
      const signal = data?.signal;
      if (!signal) return;
      const senderId = data?.fromUserId || data?.senderId || "";
      if (senderId && senderId === currentUserId) return;

      if (signal._sid) {
        if (processedCallSignalIdsRef.current.has(signal._sid)) return;
        processedCallSignalIdsRef.current.add(signal._sid);
        if (processedCallSignalIdsRef.current.size > 500) {
          const oldest = processedCallSignalIdsRef.current.values().next().value;
          if (oldest) processedCallSignalIdsRef.current.delete(oldest);
        }
      }

      const curCallId = activeCallIdRef.current || activeCallId;
      if (data?.callId && curCallId && data.callId !== curCallId) return;

      const primaryTargetId = activeCallTargetIdRef.current || activeCallTargetId;
      const pc = peerConnectionRef.current;

      // 1. Additional Mesh Participant peer connection
      if (senderId && primaryTargetId && senderId !== primaryTargetId) {
        let mpc = meshPeersRef.current.get(senderId) || null;
        if (!mpc && (data?.callId || curCallId) && pc) {
          mpc = await ensureMeshPeerConnection(senderId, data?.callId || curCallId, false);
        }
        if (mpc) {
          const mQueue = meshCandidateQueuesRef.current.get(senderId) || [];
          meshCandidateQueuesRef.current.set(senderId, mQueue);
          await processWebRtcSignalForPeer(
            mpc,
            mQueue,
            senderId,
            data?.callId || curCallId,
            signal
          );
          return;
        }
      }

      // 2. Primary 1:1 PeerConnection ready
      if (pc && (!senderId || !primaryTargetId || senderId === primaryTargetId)) {
        await processWebRtcSignalForPeer(
          pc,
          iceCandidateQueueRef.current,
          senderId || primaryTargetId,
          data?.callId || curCallId,
          signal
        );
        return;
      }

      // 3. Buffer early signal while callee is verifying camera/mic or building RTCPeerConnection
      const key = senderId || "primary";
      const existingBuf = pendingCallSignalsRef.current.get(key) || [];
      existingBuf.push(data);
      pendingCallSignalsRef.current.set(key, existingBuf);
    };

    const handleParticipantReconnecting = (data: any) => {
      const cId = activeCallIdRef.current || activeCallId;
      if (data?.callId && data.callId === cId) {
        setPeerReconnecting({
          userId: data.userId,
          graceSecondsRemaining: data.graceSecondsRemaining || 30,
        });
      }
    };

    const handleParticipantJoined = (data: any) => {
      const cId = activeCallIdRef.current || activeCallId;
      if (data?.callId && data.callId === cId) {
        if (Array.isArray(data.activeParticipants)) {
          const primaryPeerId = activeCallTargetIdRef.current || activeCallTargetId;
          data.activeParticipants.forEach((ap: any) => {
            const pId = ap?.userId;
            if (!pId || pId === currentUserId || pId === primaryPeerId) return;
            setAdditionalParticipants((prev) => {
              if (prev.some((x) => x.userId === pId)) return prev;
              const existingStream = meshRemoteStreamsRef.current.get(pId);
              return [
                ...prev,
                {
                  userId: pId,
                  name: ap.name || contactsRef.current.find((c) => (c.userId || c.id) === pId)?.name || "Colleague",
                  avatarUrl: ap.avatarUrl || contactsRef.current.find((c) => (c.userId || c.id) === pId)?.avatarUrl || null,
                  state: "JOINED",
                  stream: existingStream,
                  isCameraOff: false,
                  isMuted: false,
                },
              ];
            });
          });
        }
        if (data.reconnected) {
          setPeerReconnecting(null);
          toast.success(`${activeCallTargetNameRef.current || activeCallTargetName || "Colleague"} reconnected!`);
        } else if (data.userId && data.userId !== currentUserId) {
          const uId = data.userId;
          const joinedName =
            data.user?.name ||
            contactsRef.current.find((c) => (c.userId || c.id) === uId)?.name ||
            "Colleague";
          const joinedAvatar =
            data.user?.avatarUrl ||
            data.user?.avatar ||
            contactsRef.current.find((c) => (c.userId || c.id) === uId)?.avatarUrl ||
            null;

          if (uId !== (activeCallTargetIdRef.current || activeCallTargetId)) {
            setAdditionalParticipants((prev) => {
              const idx = prev.findIndex((p) => p.userId === uId);
              const existingStream = meshRemoteStreamsRef.current.get(uId);
              const joinedPart: GridParticipant = {
                userId: uId,
                name: joinedName,
                avatarUrl: joinedAvatar,
                state: "JOINED",
                stream: existingStream || prev[idx]?.stream,
                isCameraOff: existingStream
                  ? !existingStream.getVideoTracks().some((t) => t.enabled && t.readyState === "live")
                  : false,
                isMuted: false,
              };
              if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = { ...copy[idx], ...joinedPart };
                return copy;
              }
              return [...prev, joinedPart];
            });
            ensureMeshPeerConnection(uId, cId, false).catch(() => {});
          }
          toast.success(`${joinedName} joined the call`);
        }
      }
    };

    const handleParticipantLeft = (data: any) => {
      const cId = activeCallIdRef.current || activeCallId;
      if (!data?.userId || (data?.callId && cId && data.callId !== cId)) return;
      const uId = data.userId;
      if (uId === currentUserId) return;

      const mpc = meshPeersRef.current.get(uId);
      if (mpc) {
        try {
          mpc.close();
        } catch {}
        meshPeersRef.current.delete(uId);
      }
      meshCandidateQueuesRef.current.delete(uId);
      const mStream = meshRemoteStreamsRef.current.get(uId);
      if (mStream) {
        mStream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        meshRemoteStreamsRef.current.delete(uId);
      }

      let departingName =
        data?.userName ||
        contacts.find((c) => (c.userId || c.id) === uId)?.name ||
        "Colleague";
      setAdditionalParticipants((prev) => {
        const found = prev.find((p) => p.userId === uId);
        if (found?.name) departingName = found.name;
        return prev.filter((p) => p.userId !== uId);
      });
      toast.info(`${departingName} has left the call`);
    };

    const handleParticipantInvited = (data: any) => {
      const cId = activeCallIdRef.current || activeCallId;
      if (data?.callId && data.callId === cId) {
        const uId = data.invitedUser?.id || data.participant?.userId;
        if (uId && uId !== currentUserId && uId !== (activeCallTargetIdRef.current || activeCallTargetId)) {
          setAdditionalParticipants((prev) => {
            if (prev.some((p) => p.userId === uId)) return prev;
            return [
              ...prev,
              {
                userId: uId,
                name: data.invitedUser?.name || "Colleague",
                avatarUrl: data.invitedUser?.avatarUrl || null,
                state: "INVITED",
                isCameraOff: true,
                isMuted: true,
              },
            ];
          });
        }
      }
    };

    const handleCallEnded = (data: any) => {
      const curCallId = activeCallIdRef.current || activeCallId;
      if (data?.callId && curCallId && data.callId !== curCallId) {
        return;
      }

      if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
    }
    stopCallRecording();
    if (callTimeoutTimerRef.current) {
        clearTimeout(callTimeoutTimerRef.current);
        callTimeoutTimerRef.current = null;
      }
      if (incomingCallTimerRef.current) {
        clearTimeout(incomingCallTimerRef.current);
        incomingCallTimerRef.current = null;
      }

      const peerName =
        data?.endedByName ||
        activeCallTargetNameRef.current ||
        activeCallTargetName ||
        "Colleague";
      const wasActive =
        Boolean(curCallId) ||
        callStatusRef.current === "connected" ||
        callStatusRef.current === "calling" ||
        callStatusRef.current === "ringing";

      if (wasActive && data?.endedBy !== currentUserId) {
        toast.info(`${peerName} has left the call`);
      }

      // Immediately close opponent profile & release all hardware tracks (Items 5 & 6)
      setActiveCallModalOpen(false);
      setIsCallMinimized(false);
      setCallSummary(null);
      setActiveCallTargetAvatar(null);
      cleanUpMedia();
      setPeerReconnecting(null);
      setIncomingCall(null);
      callStatusRef.current = "ended";
      setCallStatus("ended");
      queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
    };

    const handleSystemEvent = (data: any) => {
      handleGroupUpdate(data);
      if (data?.message) {
        handleIncomingMessage(data.message);
      }
    };

    const handleRoomRevoked = (data: any) => {
      const revokedThreadId = data?.threadId || (data?.groupId ? `group_${data.groupId}` : "");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      if (revokedThreadId && (revokedThreadId === activeThreadId || data?.groupId === activeGroupId)) {
        toast.info(data?.reason === "group_archived" ? "This group has been archived." : "Your access to this group has ended.");
        setActiveThreadId("");
        setActiveGroupId("");
      }
    };

    const handleSocketReconnect = async () => {
      if (activeThreadId) {
        socket.emit("chat:join", { threadId: activeThreadId });
        try {
          const cached: any = queryClient.getQueryData(["chat", "messages", activeThreadId]);
          const list: any[] = Array.isArray(cached?.messages) ? cached.messages : [];
          const lastServerMsg = [...list].reverse().find((m) => m.id && !String(m.id).startsWith("temp_"));
          const afterParam = lastServerMsg?.id ? `?after=${encodeURIComponent(lastServerMsg.id)}&limit=50` : `?limit=25`;
          const res: any = await api.get(`/api/chat/conversations/${activeThreadId}/messages${afterParam}`);
          const missedRaw = Array.isArray(res) ? res : res?.messages || res?.data || [];
          if (missedRaw.length > 0) {
            const missedFormatted = missedRaw.map((m: any) => formatMessageItem(m, currentUserId));
            queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
              const existing: any[] = Array.isArray(old?.messages) ? old.messages : [];
              const map = new Map<string, any>();
              existing.forEach((m) => map.set(m.id, m));
              missedFormatted.forEach((m: any) => map.set(m.id, m));
              return { ...(old || {}), messages: Array.from(map.values()) };
            });
          }
        } catch {}
      }
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "presence"] });
    };

    socket.on("connect", handleSocketReconnect);
    socket.on("chat:room_revoked", handleRoomRevoked);
    socket.on("chat:message", handleIncomingMessage);
    socket.on("chat:message_edited", handleMessageEdited);
    socket.on("chat:message_deleted", handleMessageDeleted);
    socket.on("chat:reaction", handleReactionEvent);
    socket.on("chat:poll_updated", handlePollUpdated);
    socket.on("chat:typing", handleTypingEvent);
    socket.on("chat:read", handleReadReceipt);
    socket.on("chat:delivered", handleDeliveredReceipt);
    socket.on("presence:update", handlePresenceUpdate);
    socket.on("chat:group_created", handleGroupUpdate);
    socket.on("chat:group_updated", handleGroupUpdate);
    socket.on("chat:system_event", handleSystemEvent);

    // Call signaling events
    socket.on("call:incoming", handleIncomingCall);
    socket.on("call.incoming", handleIncomingCall);
    socket.on("call:accepted", handleCallAccepted);
    socket.on("call.accepted", handleCallAccepted);
    socket.on("call:rejected", handleCallRejected);
    socket.on("call.rejected", handleCallRejected);
    socket.on("call:cancelled", handleCallCancelled);
    socket.on("call.cancelled", handleCallCancelled);
    socket.on("call:busy", handleCallBusy);
    socket.on("call:timeout", handleCallTimeout);
    socket.on("call.timeout", handleCallTimeout);
    socket.on("call:signal", handleCallSignal);
    socket.on("call:ended", handleCallEnded);
    socket.on("call.ended", handleCallEnded);
    socket.on("call.participant.reconnecting", handleParticipantReconnecting);
    socket.on("call:participant:reconnecting", handleParticipantReconnecting);
    socket.on("call:participant_reconnecting", handleParticipantReconnecting);
    socket.on("call.participant.joined", handleParticipantJoined);
    socket.on("call:participant:joined", handleParticipantJoined);
    socket.on("call:participant_joined", handleParticipantJoined);
    socket.on("call.participant.left", handleParticipantLeft);
    socket.on("call:participant:left", handleParticipantLeft);
    socket.on("call:participant_left", handleParticipantLeft);
    socket.on("call.participant_invited", handleParticipantInvited);
    socket.on("call:participant_invited", handleParticipantInvited);

    // Multi-participant meeting socket events
    socket.on("group-call:incoming", handleIncomingGroupMeeting);
    socket.on("group-call:state_sync", handleGroupStateSync);
    socket.on("group-call:user_joined", handleGroupUserJoined);
    socket.on("group-call:user_left", handleGroupUserLeft);
    socket.on("group-call:media_state", handleGroupMediaState);
    socket.on("group-call:ended", handleGroupMeetingEnded);
    socket.on("group-call:removed", handleGroupMeetingRemoved);

    const handleCallError = (data: any) => {
      console.warn("[CALL:ERROR]", data?.message);
      toast.error(data?.message || "Call action failed.");
      if (callStatusRef.current === "ringing" || callStatusRef.current === "calling") {
        cleanUpMedia();
        setActiveCallModalOpen(false);
        setIsCallMinimized(false);
        setCallSummary(null);
        setIncomingCall(null);
        callStatusRef.current = "ended";
        setCallStatus("ended");
        setActiveCallId("");
      }
    };
    socket.on("call:error", handleCallError);

    const handleMediaState = (data: any) => {
      const senderId = data?.fromUserId || data?.userId || "";
      const primaryPeerId = activeCallTargetIdRef.current || activeCallTargetId;
      const isAdditionalPeer = Boolean(senderId && primaryPeerId && senderId !== primaryPeerId);
      const peerLabel = isAdditionalPeer
        ? contactsRef.current.find((c) => (c.userId || c.id) === senderId)?.name || "Colleague"
        : activeCallTargetNameRef.current || activeCallTargetName || "Colleague";

      if (isAdditionalPeer) {
        setAdditionalParticipants((prev) =>
          prev.map((p) => {
            if (p.userId !== senderId) return p;
            if (data?.type === "screen-share") {
              return { ...p, isScreenSharing: Boolean(data.active) };
            }
            if (data?.type === "video-mute") {
              return { ...p, isCameraOff: Boolean(data.active) };
            }
            if (data?.type === "audio-mute") {
              return { ...p, isMuted: Boolean(data.active) };
            }
            return p;
          })
        );
        if (data?.type === "screen-share") {
          toast.info(
            data.active
              ? `${peerLabel} started sharing screen`
              : `${peerLabel} stopped sharing screen`
          );
        }
        return;
      }

      if (data?.type === "screen-share") {
        const sharing = Boolean(data.active);
        setRemoteIsScreenSharing(sharing);
        if (sharing) {
          setRemoteIsVideoOff(false);
          // Auto-upgrade voice calls to video presentation layout when remote peer shares screen
          setActiveCallType((prev) => (prev === "audio" ? "video" : prev));
          // If local side was sharing earlier, yield the stage to the newly presenting remote peer
          if (screenStreamRef.current) {
            try {
              screenStreamRef.current.getTracks().forEach((t) => t.stop());
            } catch {}
            screenStreamRef.current = null;
            setScreenStreamState(null);
            setIsScreenSharing(false);
          }
        }
        toast.info(
          sharing
            ? `${peerLabel} started sharing screen`
            : `${peerLabel} stopped sharing screen`
        );
      }
      if (data?.type === "video-mute") {
        setRemoteIsVideoOff(Boolean(data.active));
      }
      if (data?.type === "call-hold") {
        const held = Boolean(data.active);
        const holderLabel = data?.fromUserName || peerLabel;
        setRemoteIsOnHold(held);
        setRemoteHoldByName(held ? holderLabel : null);
        if (remoteAudioRef.current) {
          remoteAudioRef.current.muted = held;
        }
        toast.info(
          held
            ? `${holderLabel} put this call on hold`
            : `${holderLabel} resumed the call`
        );
      }
    };
    socket.on("call:media-state", handleMediaState);

    const handleInCallChatMessage = (data: any) => {
      const incomingCallId = String(data?.callId || "");
      const currentActiveId = activeCallIdRef.current || "";
      if (!incomingCallId || !currentActiveId || incomingCallId !== currentActiveId) return;
      const content = typeof data?.content === "string" ? data.content.trim() : "";
      if (!content) return;
      const msgId = String(data.id || "callmsg_" + Date.now());
      const senderId = String(data.senderId || "");
      const createdAt = data.createdAt ? new Date(data.createdAt) : new Date();
      const timeLabel = Number.isNaN(createdAt.getTime())
        ? ""
        : formatTime12hInTz(createdAt, tenantDefaultTimezone);
      setInCallRoomMessages((prev) => {
        if (prev.some((m) => m.id === msgId)) return prev;
        return [
          ...prev,
          {
            id: msgId,
            senderId,
            senderName: String(data.senderName || "Colleague"),
            senderAvatar: data.senderAvatar || null,
            content,
            time: timeLabel,
            isLocal: Boolean(currentUserId && senderId === currentUserId),
          },
        ];
      });
    };
    socket.on("call:chat", handleInCallChatMessage);

    const handlePusherEvent = (event: Event) => {
      const { eventName, data } = (event as CustomEvent).detail || {};
      if (eventName === "call:incoming" || eventName === "call.incoming") handleIncomingCall(data);
      if (eventName === "call:accepted" || eventName === "call.accepted") handleCallAccepted(data);
      if (eventName === "call:rejected" || eventName === "call.rejected") handleCallRejected(data);
      if (eventName === "call:cancelled" || eventName === "call.cancelled") handleCallCancelled(data);
      if (eventName === "call:timeout" || eventName === "call.timeout") handleCallTimeout(data);
      if (eventName === "call:signal") handleCallSignal(data);
      if (eventName === "call:chat") handleInCallChatMessage(data);
      if (eventName === "call:ended" || eventName === "call.ended") handleCallEnded(data);
      if (eventName === "call:busy") handleCallBusy(data);
      if (eventName === "call:media-state") handleMediaState(data);
      if (eventName === "presence:update") handlePresenceUpdate(data);
      if (eventName === "call:participant_joined") handleParticipantJoined(data);
      if (eventName === "call:participant_left") handleParticipantLeft(data);
      if (eventName === "call:participant_invited") handleParticipantInvited(data);
      if (eventName === "group-call:incoming") handleIncomingGroupMeeting(data);
      if (eventName === "group-call:ended") handleGroupMeetingEnded(data);
      if (eventName === "group-call:state_sync") handleGroupStateSync(data);
      if (eventName === "group-call:user_joined") handleGroupUserJoined(data);
      if (eventName === "group-call:user_left") handleGroupUserLeft(data);
      if (eventName === "group-call:media_state") handleGroupMediaState(data);
      if (eventName === "chat:message") handleIncomingMessage(data);
      if (eventName === "chat:message_edited") handleMessageEdited(data);
      if (eventName === "chat:message_deleted") handleMessageDeleted(data);
      if (eventName === "chat:reaction") handleReactionEvent(data);
      if (eventName === "chat:poll_updated") handlePollUpdated(data);
      if (eventName === "chat:typing") handleTypingEvent(data);
      if (eventName === "chat:read") handleReadReceipt(data);
      if (eventName === "chat:delivered") handleDeliveredReceipt(data);
      if (eventName === "chat:group_created" || eventName === "chat:group_updated") handleGroupUpdate(data);
      if (eventName === "chat:room_revoked") handleRoomRevoked(data);
    };
    window.addEventListener("hrms:pusher", handlePusherEvent);

    // Serverless-safe WebRTC signal & media-state polling fallback (active only while a call is running)
    let signalPollBusy = false;
    const signalPollTimer = window.setInterval(async () => {
      const cId = activeCallIdRef.current;
      if (!cId) {
        if (lastPolledCallIdRef.current) {
          lastPolledCallIdRef.current = null;
          lastSignalCursorRef.current = undefined;
          seenPollSignalIdsRef.current.clear();
        }
        return;
      }
      if (cId !== lastPolledCallIdRef.current) {
        lastPolledCallIdRef.current = cId;
        lastSignalCursorRef.current = undefined;
        seenPollSignalIdsRef.current.clear();
      }
      if (signalPollBusy) return;
      signalPollBusy = true;
      try {
        const qs = lastSignalCursorRef.current
          ? `?after=${encodeURIComponent(lastSignalCursorRef.current)}`
          : "";
        const res: any = await api.get(`/api/calls/${encodeURIComponent(cId)}/signals${qs}`);

        // Authoritative serverless call-termination & acceptance detection (if Pusher drops events)
        const remoteStatus = String(res?.callStatus || "").toUpperCase();
        if (["ENDED", "CANCELLED", "REJECTED", "MISSED"].includes(remoteStatus)) {
          handleCallEnded({
            callId: cId,
            reason: res?.endReason || remoteStatus.toLowerCase(),
            endedByName: activeCallTargetNameRef.current || "Colleague",
          });
          return;
        }
        if (
          (remoteStatus === "ACTIVE" || remoteStatus === "CONNECTED") &&
          activeCallRoleRef.current === "caller" &&
          (callStatusRef.current === "calling" || callStatusRef.current === "ringing")
        ) {
          await handleCallAccepted({
            callId: cId,
            acceptedBy: activeCallTargetIdRef.current,
          });
        }

        const sigs: any[] = Array.isArray(res?.signals) ? res.signals : [];
        const states: any[] = Array.isArray(res?.mediaStates) ? res.mediaStates : [];
        const chats: any[] = Array.isArray(res?.chatMessages) ? res.chatMessages : [];
        for (const ev of sigs) {
          if (ev.id && seenPollSignalIdsRef.current.has(ev.id)) continue;
          if (ev.id) seenPollSignalIdsRef.current.add(ev.id);
          if (ev.createdAt) lastSignalCursorRef.current = ev.createdAt;
          if (ev.id && ev.signal && !ev.signal._sid) {
            ev.signal._sid = `poll_${ev.id}`;
          }
          await handleCallSignal(ev);
        }
        for (const ms of states) {
          if (ms.id && seenPollSignalIdsRef.current.has(ms.id)) continue;
          if (ms.id) seenPollSignalIdsRef.current.add(ms.id);
          if (ms.createdAt) lastSignalCursorRef.current = ms.createdAt;
          handleMediaState(ms);
        }
        for (const cm of chats) {
          if (cm.id && seenPollSignalIdsRef.current.has(`chat:${cm.id}`)) continue;
          if (cm.id) seenPollSignalIdsRef.current.add(`chat:${cm.id}`);
          if (cm.createdAt) lastSignalCursorRef.current = cm.createdAt;
          handleInCallChatMessage(cm);
        }
      } catch {
        // ignore transient signal poll error
      } finally {
        signalPollBusy = false;
      }
    }, 950);

    return () => {
      window.clearInterval(signalPollTimer);
      if (activeThreadId) {
        socket.emit("chat:leave", { threadId: activeThreadId });
      }
      socket.off("connect", handleSocketReconnect);
      socket.off("chat:room_revoked", handleRoomRevoked);
      socket.off("chat:message", handleIncomingMessage);
      socket.off("chat:message_edited", handleMessageEdited);
      socket.off("chat:message_deleted", handleMessageDeleted);
      socket.off("chat:reaction", handleReactionEvent);
      socket.off("chat:poll_updated", handlePollUpdated);
      socket.off("chat:typing", handleTypingEvent);
      socket.off("chat:read", handleReadReceipt);
      socket.off("chat:delivered", handleDeliveredReceipt);
      socket.off("presence:update", handlePresenceUpdate);
      socket.off("chat:group_created", handleGroupUpdate);
      socket.off("chat:group_updated", handleGroupUpdate);
      socket.off("chat:system_event", handleSystemEvent);

      socket.off("call:incoming", handleIncomingCall);
      socket.off("call.incoming", handleIncomingCall);
      socket.off("call:accepted", handleCallAccepted);
      socket.off("call.accepted", handleCallAccepted);
      socket.off("call:rejected", handleCallRejected);
      socket.off("call.rejected", handleCallRejected);
      socket.off("call:cancelled", handleCallCancelled);
      socket.off("call.cancelled", handleCallCancelled);
      socket.off("call:busy", handleCallBusy);
      socket.off("call:timeout", handleCallTimeout);
      socket.off("call.timeout", handleCallTimeout);
      socket.off("call:signal", handleCallSignal);
      socket.off("call:ended", handleCallEnded);
      socket.off("call.ended", handleCallEnded);
      socket.off("call:error", handleCallError);
      socket.off("call:media-state", handleMediaState);
      socket.off("call:chat", handleInCallChatMessage);
      socket.off("call.participant.reconnecting", handleParticipantReconnecting);
      socket.off("call:participant:reconnecting", handleParticipantReconnecting);
      socket.off("call:participant_reconnecting", handleParticipantReconnecting);
      socket.off("call.participant.joined", handleParticipantJoined);
      socket.off("call:participant:joined", handleParticipantJoined);
      socket.off("call:participant_joined", handleParticipantJoined);
      socket.off("call.participant.left", handleParticipantLeft);
      socket.off("call:participant:left", handleParticipantLeft);
      socket.off("call:participant_left", handleParticipantLeft);
      socket.off("call.participant_invited", handleParticipantInvited);
      socket.off("call:participant_invited", handleParticipantInvited);

      socket.off("group-call:incoming", handleIncomingGroupMeeting);
      socket.off("group-call:state_sync", handleGroupStateSync);
      socket.off("group-call:user_joined", handleGroupUserJoined);
      socket.off("group-call:user_left", handleGroupUserLeft);
      socket.off("group-call:media_state", handleGroupMediaState);
      socket.off("group-call:ended", handleGroupMeetingEnded);
      socket.off("group-call:removed", handleGroupMeetingRemoved);

      window.removeEventListener("hrms:pusher", handlePusherEvent);
    };
  }, [
    activeThreadId,
    currentUserId,
    queryClient,
    cleanUpMedia,
    startRingtone,
    emitWebRtcSignal,
    processWebRtcSignalForPeer,
    ensureMeshPeerConnection,
    handleIncomingGroupMeeting,
    handleGroupStateSync,
    handleGroupUserJoined,
    handleGroupUserLeft,
    handleGroupMediaState,
    handleGroupMeetingEnded,
    handleGroupMeetingRemoved,
  ]);

  // Mobile PiP & Foreground Continuation Check (visibilitychange does not hang up)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (activeCallModalOpen && peerConnectionRef.current) {
          const state = peerConnectionRef.current.connectionState;
          if (state === "disconnected" || state === "failed") {
            setIsReconnecting(true);
          } else if (state === "connected") {
            setIsReconnecting(false);
          }
        }
        if (isMeetingOpen && meetingLocalStreamRef.current) {
          meetingLocalStreamRef.current.getTracks().forEach((track) => {
            if (track.readyState === "ended") {
              console.warn("Meeting track ended during background; state preserved.");
            }
          });
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [activeCallModalOpen, isMeetingOpen]);

  // ──────────────────────────────────────────────────────────────────────────
  // 3. MUTATIONS & ACTIONS
  // ──────────────────────────────────────────────────────────────────────────

  // Start / Open Direct Conversation
  const startDirectConversationMutation = useMutation({
    mutationFn: async (targetUserId: string) => {
      const res: any = await api.post("/api/chat/conversations/direct", {
        targetUserId,
        participantId: targetUserId,
      });
      return res?.thread || res;
    },
    onSuccess: (thread) => {
      const title = thread.title || thread.name || "Direct Chat";
      setActiveThreadId(thread.threadId);
      setMobilePane("chat");
      setActiveThreadTitle(title);
      setActiveThreadType("direct");
      setActiveTargetUserId(thread.otherParticipantId || thread.targetUserId || "");
      setActiveGroupId("");
      setMode("chats");
      setNewChatOpen(false);
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      toast.success(`Chat opened with ${title}`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to start direct conversation");
    },
  });

  // Create Group
  const createGroupMutation = useMutation({
    mutationFn: async (data: {
      name: string;
      description: string;
      memberIds: string[];
      avatarUrl?: string;
      isAnnouncementOnly?: boolean;
    }) => {
      const res: any = await api.post("/api/chat/groups", data);
      return res?.group || res;
    },
    onSuccess: (group) => {
      toast.success(`Group "${group.name}" created successfully!`);
      setCreateGroupOpen(false);
      setNewGroupName("");
      setNewGroupDescription("");
      setNewGroupAvatarUrl("");
      setNewGroupAvatarMediaId("");
      setNewGroupIsAnnouncementOnly(false);
      setSelectedGroupMemberIds([]);
      setGroupFormError("");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });

      setActiveThreadId(`group_${group.id}`);
      setActiveThreadTitle(group.name);
      setActiveThreadType("group");
      setActiveGroupId(group.id);
      setActiveTargetUserId("");
      handleModeSelect("groups");
    },
    onError: (err: any) => {
      setGroupFormError(err?.response?.data?.error || err?.message || "Failed to create group");
      toast.error(err?.response?.data?.error || err?.message || "Failed to create group");
    },
  });

  // Create Dynamic HRMS Organization Group
  const createOrgGroupMutation = useMutation({
    mutationFn: async (data: {
      templateType: string;
      sourceEntityId?: string;
      name?: string;
      description?: string;
      isAnnouncementOnly?: boolean;
    }) => {
      const res: any = await api.post("/api/chat/hrms/groups/from-org", data);
      return res?.group || res?.data?.group || res;
    },
    onSuccess: (group) => {
      toast.success(`Organization group "${group.name}" ready!`);
      setCreateGroupOpen(false);
      setSelectedOrgTemplateKey("");
      setNewGroupIsAnnouncementOnly(false);
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      if (group?.id) {
        setActiveThreadId(`group_${group.id}`);
        setActiveThreadTitle(group.name);
        setActiveThreadType("group");
        setActiveGroupId(group.id);
        setActiveTargetUserId("");
        handleModeSelect("groups");
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create organization group");
    },
  });

  // Per-Conversation User Preferences (Mute, Restrict, Archive, Mark Unread, Notification Level)
  const updateConversationPreferenceMutation = useMutation({
    mutationFn: async (data: {
      threadId: string;
      isMuted?: boolean;
      isRestricted?: boolean;
      mutedUntil?: string | null;
      isArchived?: boolean;
      markedUnread?: boolean;
      notificationLevel?: "all" | "mentions" | "none";
    }) => {
      const { threadId, ...body } = data;
      return api.patch(`/api/chat/conversations/${encodeURIComponent(threadId)}/preferences`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      toast.success("Conversation preferences updated");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to update conversation preferences");
    },
  });

  // Global Chat Preferences (Active Status, Notification Sound, Do Not Disturb)
  const { data: userChatPreferences = { activeStatus: true, notificationSound: true, doNotDisturb: false } } =
    useQuery<UserChatPreferencesState>({
      queryKey: ["chat", "user-preferences"],
      queryFn: async () => {
        try {
          const res: any = await api.get("/api/chat/user-preferences");
          const p = res?.preferences || res?.data?.preferences || res || {};
          return {
            activeStatus: typeof p.activeStatus === "boolean" ? p.activeStatus : true,
            notificationSound: typeof p.notificationSound === "boolean" ? p.notificationSound : true,
            doNotDisturb: typeof p.doNotDisturb === "boolean" ? p.doNotDisturb : false,
          };
        } catch {
          return { activeStatus: true, notificationSound: true, doNotDisturb: false };
        }
      },
      staleTime: 30000,
    });

  const updateUserPreferencesMutation = useMutation({
    mutationFn: async (patch: Partial<UserChatPreferencesState>) => {
      return api.patch("/api/chat/user-preferences", patch);
    },
    onSuccess: (res: any) => {
      const next = res?.preferences || res?.data?.preferences;
      if (next) {
        queryClient.setQueryData(["chat", "user-preferences"], next);
      } else {
        queryClient.invalidateQueries({ queryKey: ["chat", "user-preferences"] });
      }
      queryClient.invalidateQueries({ queryKey: ["chat", "presence"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      toast.success("Chat preferences updated");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to update preferences");
    },
  });

  const handleBlockUser = async (targetId: string, block: boolean) => {
    try {
      await api.post(`/api/chat/users/${encodeURIComponent(targetId)}/block`, { blocked: block });
      await queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      toast.success(block ? "User blocked from messaging & calls" : "User unblocked");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update block status");
    }
  };

  const handleReportUser = async (targetId: string, reason: string, details?: string) => {
    try {
      await api.post(`/api/chat/users/${encodeURIComponent(targetId)}/report`, {
        threadId: activeThreadId || undefined,
        reason,
        details,
      });
      toast.success("Report submitted to workspace administrators");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to submit report");
    }
  };

  useEffect(() => {
    userChatPreferencesRef.current = userChatPreferences;
  }, [userChatPreferences]);

  // Archive Group (Owner/Admin)
  const archiveGroupMutation = useMutation({
    mutationFn: async (groupId: string) => {
      return api.post(`/api/chat/groups/${groupId}/archive`, {});
    },
    onSuccess: () => {
      toast.success("Group archived");
      setActiveThreadId("");
      setActiveGroupId("");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to archive group");
    },
  });

  // Invite Link Management
  const generateInviteLinkMutation = useMutation({
    mutationFn: async (groupId: string) => {
      const res: any = await api.post(`/api/chat/groups/${groupId}/invite-link`, {});
      return res?.data || res;
    },
    onSuccess: (data: any) => {
      const token = data?.inviteToken || data?.token || "";
      setActiveInviteToken(token || null);
      if (token && typeof navigator !== "undefined" && navigator.clipboard) {
        navigator.clipboard.writeText(token).catch(() => {});
      }
      toast.success("Invite token generated and copied to clipboard");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to generate invite token");
    },
  });

  const revokeInviteLinkMutation = useMutation({
    mutationFn: async (groupId: string) => {
      return api.delete(`/api/chat/groups/${groupId}/invite-link`);
    },
    onSuccess: () => {
      setActiveInviteToken(null);
      toast.success("Group invite link revoked");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to revoke invite link");
    },
  });

  const joinGroupByInviteMutation = useMutation({
    mutationFn: async (inviteToken: string) => {
      const res: any = await api.post("/api/chat/groups/join-by-invite", { inviteToken });
      return res?.group || res?.data?.group || res;
    },
    onSuccess: (group: any) => {
      toast.success(`Joined group "${group?.name || "Group"}"!`);
      setJoinInviteOpen(false);
      setJoinInviteToken("");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      if (group?.id) {
        setActiveThreadId(`group_${group.id}`);
        setActiveThreadTitle(group.name || "Group");
        setActiveThreadType("group");
        setActiveGroupId(group.id);
        handleModeSelect("groups");
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Invalid or expired invite token");
    },
  });

  // Update Group Profile
  const updateGroupMutation = useMutation({
    mutationFn: async (data: {
      groupId: string;
      name?: string;
      description?: string;
      avatarUrl?: string;
      isAnnouncementOnly?: boolean;
    }) => {
      return api.patch(`/api/chat/groups/${data.groupId}`, {
        name: data.name,
        description: data.description,
        avatarUrl: data.avatarUrl,
        ...(data.isAnnouncementOnly !== undefined ? { isAnnouncementOnly: data.isAnnouncementOnly } : {}),
      });
    },
    onSuccess: (updatedGroup: any) => {
      toast.success("Group profile updated");
      setIsEditingGroupSidebar(false);
      setEditGroupOpen(false);
      if (updatedGroup?.id) {
        queryClient.setQueryData<GroupItem[]>(["chat", "groups"], (old) => {
          if (!old) return old;
          return old.map((g) => (g.id === updatedGroup.id ? { ...g, ...updatedGroup } : g));
        });
        queryClient.setQueryData<ConversationSummaryItem[]>(["chat", "conversations"], (old) => {
          if (!old) return old;
          return old.map((c) =>
            c.groupId === updatedGroup.id || c.threadId === `group_${updatedGroup.id}`
              ? { ...c, title: updatedGroup.name || c.title, name: updatedGroup.name || c.title, avatarUrl: updatedGroup.avatarUrl !== undefined ? updatedGroup.avatarUrl : c.avatarUrl }
              : c
          );
        });
        if (updatedGroup.name) setActiveThreadTitle(updatedGroup.name);
      }
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      queryClient.invalidateQueries({ queryKey: ["chat", "group_activity", computedGroupId] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to update group profile");
    },
  });

  // Change Member Role (Owner, Admin, Moderator, Member)
  const changeMemberRoleMutation = useMutation({
    mutationFn: async (data: { groupId: string; userId: string; role: string }) => {
      return api.patch(`/api/chat/groups/${data.groupId}/members/${data.userId}/role`, {
        role: data.role,
      });
    },
    onSuccess: () => {
      toast.success("Member role updated");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      queryClient.invalidateQueries({ queryKey: ["chat", "group_activity", activeGroupId] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to change member role");
    },
  });

  // Remove Member from Group
  const removeMemberMutation = useMutation({
    mutationFn: async (data: { groupId: string; userId: string }) => {
      return api.delete(`/api/chat/groups/${data.groupId}/members/${data.userId}`);
    },
    onSuccess: () => {
      toast.success("Member removed from group");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      queryClient.invalidateQueries({ queryKey: ["chat", "group_activity", activeGroupId] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to remove member");
    },
  });

  // Transfer Ownership
  const transferOwnershipMutation = useMutation({
    mutationFn: async (data: { groupId: string; newOwnerId: string }) => {
      return api.post(`/api/chat/groups/${data.groupId}/transfer-ownership`, {
        newOwnerId: data.newOwnerId,
      });
    },
    onSuccess: () => {
      toast.success("Ownership transferred successfully");
      setTransferOwnershipOpen(false);
      setSelectedNewOwnerId("");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      queryClient.invalidateQueries({ queryKey: ["chat", "group_activity", activeGroupId] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to transfer ownership");
    },
  });

  // Leave Group (with last-admin safety)
  const leaveGroupMutation = useMutation({
    mutationFn: async (groupId: string) => {
      return api.post(`/api/chat/groups/${groupId}/leave`);
    },
    onSuccess: () => {
      toast.success("You have left the group");
      setLeaveGroupOpen(false);
      setActiveThreadId("");
      setActiveGroupId("");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to leave group");
    },
  });

  // Toggle Conversation Pin (User-specific)
  const togglePinConversationMutation = useMutation({
    mutationFn: async (threadId: string) => {
      return api.post(`/api/chat/conversations/${threadId}/pin`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      toast.success("Pin status updated");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to update pin status");
    },
  });

  // Toggle Group Mute
  const toggleMuteGroupMutation = useMutation({
    mutationFn: async (groupId: string) => {
      return api.post(`/api/chat/groups/${groupId}/mute`);
    },
    onSuccess: (res: any) => {
      toast.success(res?.isMuted ? "Group notifications muted" : "Group notifications unmuted");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || "Failed to update notification settings");
    },
  });

  // Add Member to Group (supports single and batch additions)
  const addGroupMemberMutation = useMutation({
    mutationFn: async (data: { groupId: string; userId?: string; memberIds?: string[] }) => {
      const ids = Array.isArray(data.memberIds) && data.memberIds.length > 0 ? data.memberIds : data.userId ? [data.userId] : [];
      const res: any = await api.post(`/api/chat/groups/${data.groupId}/members`, {
        memberIds: ids,
        userId: ids[0],
      });
      return res;
    },
    onSuccess: (res: any) => {
      const count = res?.addedCount || (res?.addedMemberIds ? res.addedMemberIds.length : 1);
      toast.success(count > 1 ? `Added ${count} members to group` : "Colleague added to group");
      setAddMemberOpen(false);
      setSelectedAddMemberId("");
      setSelectedAddMemberIds([]);
      setAddMemberSearch("");
      queryClient.invalidateQueries({ queryKey: ["chat", "groups"] });
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      queryClient.invalidateQueries({ queryKey: ["chat", "group_activity"] });
      if (activeGroup?.id) {
        queryClient.invalidateQueries({ queryKey: ["chat", "group_activity", activeGroup.id] });
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to add member(s)");
    },
  });

  // Delete Call Log
  const deleteCallLogMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.delete(`/api/chat/calls/${id}`);
    },
    onSuccess: () => {
      toast.success("Call record removed");
      queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
      setViewCallerDetails(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to remove call log");
    },
  });

  const { data: chatMeetingRooms = [] } = useQuery<
    Array<{ id: string; name: string; location?: string; capacity?: number }>
  >({
    queryKey: ["calendar-rooms"],
    enabled: scheduleMeetingOpen,
    queryFn: async () => {
      try {
        const res = await api.get<any>("/api/calendar/rooms");
        const list = res?.data ?? res?.rooms ?? res;
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
  });

  // Schedule Calendar Meeting (Authoritative, Integrated with Calendar Flow)
  const scheduleMeetingMutation = useMutation({
    mutationFn: async (data: any) => {
      return api.post("/chat/schedule-meeting", data);
    },
    onSuccess: () => {
      toast.success("Meeting scheduled in Calendar and invites sent to participants");
      setScheduleMeetingOpen(false);
      setMeetingTitle("");
      setMeetingDescription("");
      setMeetingStartDate("");
      setMeetingEndDate("");
      setMeetingStartTime("10:00");
      setMeetingEndTime("11:00");
      setMeetingSelectedAttendees([]);
      setMeetingLocation("");
      setMeetingRoomId("none");
      setMeetingLinkInput("");
      setMeetingProviderId("none");
      setMeetingControls(DEFAULT_MEETING_CONTROLS);
      setMeetingVisibility("team");
      setMeetingReminderMinutes(15);
      setMeetingConflict(null);
      setShowMeetingTzPicker(false);
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
      queryClient.invalidateQueries({ queryKey: ["chat-upcoming-meetings"] });
      queryClient.invalidateQueries({ queryKey: ["hr-meetings"] });
    },
    onError: (err: any) => {
      const parsedConflict = normalizeConflictPayload(err);
      if (parsedConflict || err?.response?.status === 409) {
        setMeetingConflict(
          parsedConflict || {
            hasConflict: true,
            attendeeConflicts: [],
            roomConflicts: [],
          }
        );
        toast.error(
          err?.response?.data?.error ||
            "Scheduling conflict detected for selected time, attendees, or meeting room."
        );
        return;
      }
      toast.error(err?.response?.data?.error || err?.message || "Failed to schedule meeting");
    },
  });

  const handleChatScheduleSubmit = (ignoreConflicts = false) => {
    if (!meetingTitle.trim()) {
      toast.error("Please provide a meeting title.");
      return;
    }
    if (!effectiveMeetingStartDate || !effectiveMeetingEndDate) {
      toast.error("Please set both start and end dates.");
      return;
    }
    const startIso = zonedWallClockToIso(
      effectiveMeetingStartDate,
      meetingStartTime,
      effectiveMeetingTimezone
    );
    const endIso = zonedWallClockToIso(
      effectiveMeetingEndDate,
      meetingEndTime,
      effectiveMeetingTimezone
    );
    if (new Date(startIso).getTime() >= new Date(endIso).getTime()) {
      toast.error("End date & time must be later than start date & time.");
      return;
    }
    const selectedEmails = contacts
      .filter((c) => meetingSelectedAttendees.includes(c.userId || c.id))
      .map((c) => c.email)
      .filter((e): e is string => typeof e === "string" && e.trim().length > 0);

    scheduleMeetingMutation.mutate({
      title: meetingTitle.trim(),
      description: meetingDescription.trim() || undefined,
      startDate: startIso,
      endDate: endIso,
      meetingDate: effectiveMeetingStartDate,
      startTime: meetingStartTime,
      endTime: meetingEndTime,
      timezone: effectiveMeetingTimezone,
      location: meetingLocation.trim() || undefined,
      roomId: meetingRoomId !== "none" ? meetingRoomId : undefined,
      meetingLink: meetingLinkInput.trim() || undefined,
      providerId: meetingProviderId !== "none" ? meetingProviderId : undefined,
      passcodeProtected: meetingControls.passcodeProtected,
      passcode: meetingControls.customPasscode.trim() || undefined,
      meetingOptions:
        meetingProviderId !== "none"
          ? {
              waitingRoom: meetingControls.waitingRoom,
              hostVideo: meetingControls.hostVideo,
              participantVideo: meetingControls.participantVideo,
              muteOnEntry: meetingControls.muteOnEntry,
              autoRecording: meetingControls.autoRecording,
              attendeeEmails: selectedEmails,
            }
          : undefined,
      visibility: meetingVisibility,
      attendeeUserIds: meetingSelectedAttendees,
      sharedWith: meetingSelectedAttendees.map((id) => ({
        recipientId: id,
        permission: "view",
      })),
      reminders:
        meetingReminderMinutes > 0
          ? [{ channel: "both", minutesBefore: meetingReminderMinutes }]
          : [],
      ignoreConflicts,
    });
  };

  // ──────────────────────────────────────────────────────────────────────────
  // WebRTC CALL HANDLERS (Pre-Call Permission, Negotiation, Media Streams)
  // ──────────────────────────────────────────────────────────────────────────

  // Open Pre-Call Device & Permission Setup Screen
  const openPreCallModal = async (
    type: "audio" | "video",
    targetUserId: string,
    name: string,
    phone = "",
    email = "",
    avatarUrl?: string | null
  ) => {
    let resolvedTargetId = targetUserId;
    if (!resolvedTargetId && activeThreadId?.startsWith("direct_")) {
      const parts = activeThreadId.slice("direct_".length).split("_");
      resolvedTargetId = parts.find((p) => p !== currentUserId) || parts[0];
    }
    const resolvedAvatar =
      avatarUrl ||
      contacts.find((c) => (c.userId && c.userId === resolvedTargetId) || c.id === resolvedTargetId)?.avatarUrl ||
      (activeTargetUserId === resolvedTargetId ? (participantProfile as any)?.avatarUrl : null) ||
      conversations.find((c) => c.otherParticipantId === resolvedTargetId)?.avatarUrl ||
      null;
    setPreCallType(type);
    setPreCallTarget({ targetUserId: resolvedTargetId, name, phone, email, avatarUrl: resolvedAvatar });
    setPreCallModalOpen(true);
    setPreCallPermissionState("checking");
    setPreCallErrorReason(null);
    setPreCallMicMuted(false);
    setPreCallVideoOff(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints(type === "video"));
      setPreCallStream(stream);
      setPreCallPermissionState("granted");
      setPreCallErrorReason(null);

      if (navigator.mediaDevices.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audios = devices.filter((d) => d.kind === "audioinput");
        const videos = devices.filter((d) => d.kind === "videoinput");
        const outputs = devices.filter((d) => d.kind === "audiooutput");
        setAudioInputDevices(audios);
        setVideoInputDevices(videos);
        setAudioOutputDevices(outputs);
        setSelectedAudioInputId((prev) => (prev && audios.some((a) => a.deviceId === prev) ? prev : audios[0]?.deviceId || ""));
        setSelectedVideoDeviceId((prev) => (prev && videos.some((v) => v.deviceId === prev) ? prev : videos[0]?.deviceId || ""));
        setSelectedAudioOutputId((prev) => (prev && outputs.some((o) => o.deviceId === prev) ? prev : outputs[0]?.deviceId || ""));
      }
    } catch (err: any) {
      console.warn("Pre-call media acquisition error:", err);
      const isNotFound = err?.name === "NotFoundError" || err?.name === "DevicesNotFoundError";
      setPreCallErrorReason(isNotFound ? "not_found" : "denied");
      setPreCallPermissionState("denied");
    }
  };

  const closePreCallModal = () => {
    if (preCallStream) {
      preCallStream.getTracks().forEach((t) => t.stop());
      setPreCallStream(null);
    }
    setPreCallModalOpen(false);
    setPreCallTarget(null);
  };

  const retryPreCallPermission = async () => {
    setPreCallPermissionState("checking");
    setPreCallErrorReason(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints(preCallType === "video"));
      setPreCallStream(stream);
      setPreCallPermissionState("granted");
      setPreCallErrorReason(null);
      if (navigator.mediaDevices.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audios = devices.filter((d) => d.kind === "audioinput");
        const videos = devices.filter((d) => d.kind === "videoinput");
        const outputs = devices.filter((d) => d.kind === "audiooutput");
        setAudioInputDevices(audios);
        setVideoInputDevices(videos);
        setAudioOutputDevices(outputs);
        setSelectedAudioInputId((prev) => (prev && audios.some((a) => a.deviceId === prev) ? prev : audios[0]?.deviceId || ""));
        setSelectedVideoDeviceId((prev) => (prev && videos.some((v) => v.deviceId === prev) ? prev : videos[0]?.deviceId || ""));
        setSelectedAudioOutputId((prev) => (prev && outputs.some((o) => o.deviceId === prev) ? prev : outputs[0]?.deviceId || ""));
      }
    } catch (err: any) {
      const isNotFound = err?.name === "NotFoundError" || err?.name === "DevicesNotFoundError";
      setPreCallErrorReason(isNotFound ? "not_found" : "denied");
      setPreCallPermissionState("denied");
      toast.error(
        isNotFound
          ? "No camera or microphone detected. You can still start the call in listen & chat mode."
          : "Permission still denied. Please check your browser address bar."
      );
    }
  };

  const togglePreCallMic = () => {
    if (preCallStream) {
      const at = preCallStream.getAudioTracks()[0];
      if (at) {
        at.enabled = !at.enabled;
        setPreCallMicMuted(!at.enabled);
      }
    }
  };

  const togglePreCallVideo = () => {
    if (preCallStream) {
      const vt = preCallStream.getVideoTracks()[0];
      if (vt) {
        vt.enabled = !vt.enabled;
        setPreCallVideoOff(!vt.enabled);
      }
    }
  };

  // Pre-Call Live Video Preview Hook
  useEffect(() => {
    if (preCallModalOpen && preCallStream && preCallVideoRef.current && preCallType === "video" && !preCallVideoOff) {
      preCallVideoRef.current.srcObject = preCallStream;
    }
  }, [preCallModalOpen, preCallStream, preCallType, preCallVideoOff]);

  // Main Call Initiation Entrypoint — Auto-checks camera & mic and immediately dials (Item 1)
  const handleInitiateCall = async (
    type: "audio" | "video",
    targetUserId: string,
    name: string,
    phone = "",
    email = "",
    avatarUrl?: string | null
  ) => {
    let resolvedTargetId = targetUserId;
    if ((!resolvedTargetId || resolvedTargetId === currentUserId) && activeThreadId?.startsWith("direct_")) {
      const parts = activeThreadId.slice("direct_".length).split("_");
      resolvedTargetId = parts.find((p) => p && p !== currentUserId) || parts[0];
    }
    const resolvedAvatar =
      avatarUrl ||
      contacts.find((c) => (c.userId && c.userId === resolvedTargetId) || c.id === resolvedTargetId)?.avatarUrl ||
      (activeTargetUserId === resolvedTargetId ? (participantProfile as any)?.avatarUrl : null) ||
      conversations.find((c) => c.otherParticipantId === resolvedTargetId)?.avatarUrl ||
      null;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Media devices are unavailable in this browser context.");
      }
      const verifiedStream = await acquireCallMediaStream(type === "video");
      const hasAudio = verifiedStream.getAudioTracks().some((t) => t.readyState === "live");
      const hasVideo =
        type !== "video" || verifiedStream.getVideoTracks().some((t) => t.readyState === "live");
      if (!hasAudio || !hasVideo) {
        verifiedStream.getTracks().forEach((t) => t.stop());
        throw new Error(
          type === "video"
            ? "Camera and microphone must both be active to start a video call."
            : "Microphone must be active to start an audio call."
        );
      }
      registerActiveMediaStream(verifiedStream);
      await startActualCall(
        type,
        resolvedTargetId,
        name,
        phone,
        email,
        verifiedStream,
        false,
        false,
        resolvedAvatar
      );
    } catch (err: any) {
      toast.error(
        err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError"
          ? `Please allow ${type === "video" ? "Camera & Microphone" : "Microphone"} access to start the call.`
          : err?.message || "Unable to access camera/microphone. Check device permissions."
      );
      openPreCallModal(type, resolvedTargetId, name, phone, email, resolvedAvatar);
    }
  };

  // Actual Dialing with Immediate WebRTC Setup & Dual Socket/REST Invite
  const startActualCall = async (
    type: "audio" | "video",
    targetUserId: string,
    name: string,
    phone = "",
    email = "",
    passedStream?: MediaStream | null,
    initialMicMuted = false,
    initialVideoOff = false,
    avatarUrl?: string | null,
    allowNoMedia = false
  ) => {
    try {
      let resolvedTargetId = targetUserId;
      if ((!resolvedTargetId || resolvedTargetId === currentUserId) && activeThreadId?.startsWith("direct_")) {
        const parts = activeThreadId.slice("direct_".length).split("_");
        resolvedTargetId = parts.find((p) => p && p !== currentUserId) || parts[0];
      }

      const resolvedAvatar =
        avatarUrl ||
        contacts.find((c) => (c.userId && c.userId === resolvedTargetId) || c.id === resolvedTargetId)?.avatarUrl ||
        (activeTargetUserId === resolvedTargetId ? (participantProfile as any)?.avatarUrl : null) ||
        conversations.find((c) => c.otherParticipantId === resolvedTargetId)?.avatarUrl ||
        null;

      let stream = passedStream;
      if (!stream || stream.getTracks().length === 0) {
        if (allowNoMedia) {
          stream = new MediaStream();
        } else {
          stream = await acquireCallMediaStream(type === "video");
        }
      }
      registerActiveMediaStream(stream);

      const callId = `call_${Date.now()}`;
      activeCallIdRef.current = callId;
      activeCallTargetIdRef.current = resolvedTargetId;
      activeCallTargetNameRef.current = name;
      callStatusRef.current = "calling";
      acceptedOfferSentForCallRef.current = "";
      pendingCallSignalsRef.current.clear();
      iceCandidateQueueRef.current = [];
      remoteStreamRef.current = null;
      setRemoteStreamState(null);
      setCallSummary(null);

      localStreamRef.current = stream;
      setLocalStreamState(stream);
      setActiveCallId(callId);
      setActiveCallType(type);
      setActiveCallTargetName(name);
      setActiveCallTargetPhone(phone);
      setActiveCallTargetEmail(email);
      setActiveCallTargetId(resolvedTargetId);
      setActiveCallTargetAvatar(resolvedAvatar);
      setActiveCallRole("caller");
      setCallStatus("calling");
      setCallDurationSeconds(0);
      setIsMuted(initialMicMuted);
      setIsVideoOff(initialVideoOff);
      setIsCallMinimized(false);
      setActiveCallModalOpen(true);

      if (initialMicMuted) {
        const at = stream.getAudioTracks()[0];
        if (at) at.enabled = false;
      }
      if (initialVideoOff) {
        const vt = stream.getVideoTracks()[0];
        if (vt) vt.enabled = false;
      }

      // Resolve cached ICE/TURN servers from authoritative backend endpoint with STUN fallback
      const rtcIceServers = await getCachedWebRtcIceServers();

      const pc = new RTCPeerConnection({
        iceServers: rtcIceServers,
      });
      peerConnectionRef.current = pc;

      // Add local media tracks (or recvonly transceivers when joining without cam/mic)
      if (stream.getTracks().length > 0) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream!));
      } else {
        try {
          pc.addTransceiver("audio", { direction: "recvonly" });
          if (type === "video") {
            pc.addTransceiver("video", { direction: "recvonly" });
          }
        } catch {}
      }

      if (type === "video" && localVideoRef.current && !initialVideoOff) {
        localVideoRef.current.srcObject = stream;
      }

      const socket = getSocketClient();
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          emitWebRtcSignal(resolvedTargetId, callId, { type: "candidate", candidate: event.candidate });
        }
      };

      const trackedRemoteTracks = new Map<string, MediaStreamTrack>();
      pc.ontrack = (event) => {
        const incomingTracks = event.streams?.[0]?.getTracks() || (event.track ? [event.track] : []);
        incomingTracks.forEach((track) => {
          for (const [k, existing] of trackedRemoteTracks.entries()) {
            if (existing.kind === track.kind && existing.id !== track.id) {
              trackedRemoteTracks.delete(k);
            }
          }
          trackedRemoteTracks.set(`${track.kind}:${track.id}`, track);
        });

        const publishRemoteStream = () => {
          const liveTracks = Array.from(trackedRemoteTracks.values()).filter(
            (t) => t.readyState !== "ended"
          );
          const nextStream = new MediaStream(liveTracks);
          remoteStreamRef.current = nextStream;
          setRemoteStreamState(nextStream);
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = nextStream;
            remoteVideoRef.current.play().catch(() => {});
          }
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = nextStream;
            remoteAudioRef.current.play?.().catch?.(() => {});
          }
        };

        publishRemoteStream();
        incomingTracks.forEach((t) => {
          t.onunmute = publishRemoteStream;
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          callStatusRef.current = "connected";
          setCallStatus("connected");
        } else if (pc.connectionState === "closed" || pc.connectionState === "failed") {
          if (activeCallIdRef.current === callId && meshPeersRef.current.size === 0) {
            toast.info(`${activeCallTargetNameRef.current || name || "Colleague"} has left the call`);
            cleanUpMedia();
            setActiveCallModalOpen(false);
            setIsCallMinimized(false);
            setCallSummary(null);
            callStatusRef.current = "ended";
            setCallStatus("ended");
            queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
          }
        } else if (pc.connectionState === "disconnected") {
          setTimeout(() => {
            if (
              activeCallIdRef.current === callId &&
              meshPeersRef.current.size === 0 &&
              (pc.connectionState === "disconnected" ||
                pc.connectionState === "failed" ||
                pc.connectionState === "closed")
            ) {
              api
                .get(`/api/calls/${encodeURIComponent(callId)}/status`)
                .then((sRes: any) => {
                  const st = String(sRes?.data?.status || sRes?.status || "").toLowerCase();
                  if (st === "ended" || st === "cancelled" || st === "missed" || st === "rejected") {
                    toast.info(`${activeCallTargetNameRef.current || name || "Colleague"} has left the call`);
                    cleanUpMedia();
                    setActiveCallModalOpen(false);
                    setIsCallMinimized(false);
                    setCallSummary(null);
                    callStatusRef.current = "ended";
                    setCallStatus("ended");
                  }
                })
                .catch(() => {});
            }
          }, 3000);
        }
      };

      // Server-authoritative 60-second ringing timeout
      if (callTimeoutTimerRef.current) clearTimeout(callTimeoutTimerRef.current);
      callTimeoutTimerRef.current = setTimeout(() => {
        const s = getSocketClient();
        if (s && resolvedTargetId) {
          s.emit("call:timeout", {
            toUserId: resolvedTargetId,
            targetUserId: resolvedTargetId,
            callId,
            callType: type,
          });
        }
        toast.info("No answer. Call timed out.");
        cleanUpMedia();
        setActiveCallModalOpen(false);
        setCallSummary(null);
        callStatusRef.current = "ended";
        setCallStatus("ended");
        queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
      }, 60000);

      if (socket?.connected) {
        socket.emit("call:invite", {
          toUserId: resolvedTargetId,
          targetUserId: resolvedTargetId,
          callId,
          type,
          callType: type,
          callerName: (currentUser as any)?.profile?.fullName || (currentUser as any)?.name || currentUser?.email || "Colleague",
          callerPhone: phone,
          callerEmail: currentUser?.email,
          callerAvatarUrl: (currentUser as any)?.avatarUrl,
          threadId: activeThreadId,
        });
      }

      // Authoritative Persistent Calls API dispatch (Pusher, Web Push, FCM & cross-port safe)
      api
        .post("/api/calls/invite", {
          targetUserId: resolvedTargetId,
          callType: type,
          callId,
          callerPhone: phone,
          threadId: activeThreadId,
        })
        .catch((err: any) => {
          const status = err?.status || err?.response?.status;
          if (status === 409) {
            toast.error(
              err?.data?.error || err?.response?.data?.error || "User is currently in another call."
            );
            cleanUpMedia();
            setActiveCallModalOpen(false);
            setCallSummary(null);
            callStatusRef.current = "ended";
            setCallStatus("ended");
          } else {
            console.warn("[startActualCall] REST invite fallback error:", err);
          }
        });
    } catch (err: any) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        toast.error("Microphone/Camera permission denied.");
      } else {
        toast.error(`Media device error: ${err.message || "Failed to access devices"}`);
      }
      cleanUpMedia();
    }
  };

  // Screen Sharing Toggle (Supports 1:1, Audio-to-Screen Upgrade Renegotiation, and Multi-Peer Mesh)
  const toggleScreenShare = async () => {
    const pc = peerConnectionRef.current;
    if (!pc) return;
    const cId = activeCallIdRef.current || activeCallId;
    const primaryTargetId = activeCallTargetIdRef.current || activeCallTargetId;

    const emitScreenState = (active: boolean) => {
      const socket = getSocketClient();
      if (socket?.connected && cId) {
        if (primaryTargetId) {
          socket.emit("call:media-state", {
            callId: cId,
            targetUserId: primaryTargetId,
            type: "screen-share",
            active,
          });
        }
        meshPeersRef.current.forEach((_, peerId) => {
          socket.emit("call:media-state", {
            callId: cId,
            targetUserId: peerId,
            type: "screen-share",
            active,
          });
        });
      }
      if (cId) {
        api
          .post(`/api/calls/${encodeURIComponent(cId)}/media-state`, {
            type: "screen-share",
            active,
          })
          .catch(() => {});
      }
    };

    const syncOutgoingVideoTrack = async (
      nextTrack: MediaStreamTrack | null,
      streamForNewSender?: MediaStream | null
    ) => {
      const allConnections: Array<{ peerId: string; conn: RTCPeerConnection }> = [];
      if (primaryTargetId && pc.signalingState !== "closed") {
        allConnections.push({ peerId: primaryTargetId, conn: pc });
      }
      meshPeersRef.current.forEach((mpc, peerId) => {
        if (mpc.signalingState !== "closed") {
          allConnections.push({ peerId, conn: mpc });
        }
      });

      for (const { peerId, conn } of allConnections) {
        try {
          const videoTransceiver = conn
            .getTransceivers?.()
            ?.find(
              (tr) =>
                tr.sender?.track?.kind === "video" || tr.receiver?.track?.kind === "video"
            );
          const videoSender =
            videoTransceiver?.sender ||
            conn.getSenders().find((s) => s.track?.kind === "video");

          if (videoSender) {
            await videoSender.replaceTrack(nextTrack);
            if (videoTransceiver && nextTrack && videoTransceiver.direction === "recvonly") {
              videoTransceiver.direction = "sendrecv";
            }
            // Always renegotiate when switching camera <-> screen share so native mobile WebRTC decoders switch cleanly
            if (cId && conn.signalingState === "stable") {
              const offer = await conn.createOffer({
                offerToReceiveAudio: true,
                offerToReceiveVideo: true,
              });
              await conn.setLocalDescription(offer);
              emitWebRtcSignal(peerId, cId, { type: "offer", sdp: offer });
            }
          } else if (nextTrack && streamForNewSender && cId) {
            conn.addTrack(nextTrack, streamForNewSender);
            if (conn.signalingState === "stable") {
              const offer = await conn.createOffer();
              await conn.setLocalDescription(offer);
              emitWebRtcSignal(peerId, cId, { type: "offer", sdp: offer });
            }
          }
        } catch (err) {
          console.warn("[ScreenShare] Failed syncing video track for peer", peerId, err);
        }
      }
    };

    const stopSharingAndRestoreCamera = async (notifyToast = true) => {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        screenStreamRef.current = null;
      }
      setScreenStreamState(null);
      const restoreTrack =
        originalVideoTrackRef.current && originalVideoTrackRef.current.readyState === "live"
          ? originalVideoTrackRef.current
          : localStreamRef.current?.getVideoTracks().find((t) => t.readyState === "live") || null;
      await syncOutgoingVideoTrack(restoreTrack, localStreamRef.current);
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      setIsScreenSharing(false);
      emitScreenState(false);
      if (notifyToast) {
        toast.info("Screen sharing ended");
      }
    };

    if (isScreenSharing) {
      await stopSharingAndRestoreCamera(true);
    } else {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
          toast.error("Screen sharing not supported on this browser.");
          return;
        }
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        const screenTrack = screenStream.getVideoTracks()[0];
        if (!screenTrack) {
          screenStream.getTracks().forEach((t) => t.stop());
          return;
        }
        registerActiveMediaStream(screenStream);

        if (!originalVideoTrackRef.current || originalVideoTrackRef.current.readyState !== "live") {
          originalVideoTrackRef.current =
            localStreamRef.current?.getVideoTracks().find((t) => t.readyState === "live") || null;
        }

        screenStreamRef.current = screenStream;
        setScreenStreamState(screenStream);

        // Upgrade voice call UI to video stage while sharing screen so both peers see presentation stage
        if (activeCallType === "audio") {
          setActiveCallType("video");
        }

        await syncOutgoingVideoTrack(screenTrack, screenStream);

        screenTrack.onended = () => {
          stopSharingAndRestoreCamera(false).catch(() => {});
        };

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = screenStream;
        }
        setIsScreenSharing(true);
        emitScreenState(true);
        toast.success("Screen sharing started");
      } catch (err: any) {
        if (err.name !== "NotAllowedError") {
          toast.error("Screen sharing error: " + (err.message || "Failed"));
        }
      }
    }
  };

  // Switch Camera Device (Front / Back / Multi-device)
  const [cameraFacingMode, setCameraFacingMode] = useState<"user" | "environment">("user");
  const switchCamera = async () => {
    const pc = peerConnectionRef.current;
    const isMobile = typeof window !== "undefined" && (
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth < 768
    );

    try {
      let videoConstraint: any;
      if (videoInputDevices.length >= 2) {
        const curIdx = videoInputDevices.findIndex((d) => d.deviceId === selectedVideoDeviceId);
        const nextDev = videoInputDevices[(curIdx + 1) % videoInputDevices.length];
        videoConstraint = { deviceId: { exact: nextDev.deviceId } };
        setSelectedVideoDeviceId(nextDev.deviceId);
      } else if (isMobile) {
        const nextMode = cameraFacingMode === "user" ? "environment" : "user";
        videoConstraint = { facingMode: { exact: nextMode } };
        setCameraFacingMode(nextMode);
      } else {
        toast.info("No alternate camera available.");
        return;
      }

      const newStream = await navigator.mediaDevices.getUserMedia({
        video: {
          ...videoConstraint,
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 30, max: 30 },
        },
      });
      registerActiveMediaStream(newStream);
      const newTrack = newStream.getVideoTracks()[0];
      if (newTrack) {
        if (localStreamRef.current) {
          const oldTrack = localStreamRef.current.getVideoTracks()[0];
          if (oldTrack) {
            localStreamRef.current.removeTrack(oldTrack);
            oldTrack.stop();
          }
          localStreamRef.current.addTrack(newTrack);
        }
        originalVideoTrackRef.current = newTrack;
        if (pc) {
          const vs = pc.getSenders().find((s) => s.track?.kind === "video");
          if (vs) {
            await vs.replaceTrack(newTrack);
          }
        }
        for (const mpc of meshPeersRef.current.values()) {
          const mvs = mpc.getSenders().find((s) => s.track?.kind === "video");
          if (mvs) {
            await mvs.replaceTrack(newTrack).catch(() => {});
          }
        }
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current || newStream;
        }
        toast.success("Camera switched successfully");
      }
    } catch (err: any) {
      console.warn("Camera switch error:", err);
      toast.error("Camera switch error: " + err.message);
    }
  };

  // Accept Incoming Call (Callee — Enforces Strict Mic/Camera Permission Gate before connecting, Item 4)
  const handleAcceptIncomingCall = async (incomingOverride?: any) => {
    const targetCall = incomingOverride || incomingCall;
    if (!targetCall) return;

    const isVideoCall = targetCall.type === "video";
    let stream: MediaStream | null = null;

    // 1. Check pre-verified stream from FullScreenIncomingCall if available & live
    if (typeof window !== "undefined" && (window as any).__HRMS_VERIFIED_CALLEE_STREAM__) {
      const preVerified = (window as any).__HRMS_VERIFIED_CALLEE_STREAM__;
      if (preVerified.callId === targetCall.callId && preVerified.stream instanceof MediaStream) {
        const candidateStream: MediaStream = preVerified.stream;
        const okAudio = candidateStream.getAudioTracks().some((t) => t.readyState === "live");
        const okVideo =
          !isVideoCall || candidateStream.getVideoTracks().some((t) => t.readyState === "live");
        if (okAudio && okVideo) {
          stream = candidateStream;
        }
      }
      delete (window as any).__HRMS_VERIFIED_CALLEE_STREAM__;
    }

    // 2. Otherwise strictly request & verify microphone (+ camera for video calls) BEFORE connecting!
    if (!stream) {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error("Camera/Microphone API is unavailable.");
        }
        const acquired = await acquireCallMediaStream(isVideoCall);
        const hasLiveAudio = acquired.getAudioTracks().some((t) => t.readyState === "live");
        const hasLiveVideo =
          !isVideoCall || acquired.getVideoTracks().some((t) => t.readyState === "live");
        if (!hasLiveAudio || !hasLiveVideo) {
          acquired.getTracks().forEach((t) => t.stop());
          throw new Error(
            isVideoCall
              ? "Both camera and microphone must be active to join this video call."
              : "A working microphone is required to join this call."
          );
        }
        stream = acquired;
      } catch (mediaErr: any) {
        // Item 4: Do NOT connect and do NOT auto-reject — prompt callee to grant permission & retry!
        toast.error(
          isVideoCall
            ? "Please allow Camera and Microphone permissions in your browser to attend this video call."
            : "Please allow Microphone permission in your browser to attend this call."
        );
        return;
      }
    }

    registerActiveMediaStream(stream);
    stopRingtone();
    if (incomingCallTimerRef.current) {
      clearTimeout(incomingCallTimerRef.current);
      incomingCallTimerRef.current = null;
    }

    try {
      activeCallIdRef.current = targetCall.callId;
      activeCallTargetIdRef.current = targetCall.fromUserId;
      activeCallTargetNameRef.current = targetCall.callerName || "Colleague";
      callStatusRef.current = "connected";
      acceptedOfferSentForCallRef.current = targetCall.callId;
      iceCandidateQueueRef.current = [];
      remoteStreamRef.current = null;
      setRemoteStreamState(null);
      setCallSummary(null);

      localStreamRef.current = stream;
      setLocalStreamState(stream);
      setActiveCallType(targetCall.type);
      setActiveCallTargetName(targetCall.callerName);
      setActiveCallTargetPhone(targetCall.callerPhone || "");
      setActiveCallTargetEmail(targetCall.callerEmail || "");
      setActiveCallTargetId(targetCall.fromUserId);
      setActiveCallTargetAvatar(
        targetCall.callerAvatarUrl ||
          targetCall.callerAvatar ||
          (incomingCall as any)?.callerAvatarUrl ||
          (incomingCall as any)?.callerAvatar ||
          null
      );
      setActiveCallId(targetCall.callId);
      setActiveCallRole("callee");
      setCallStatus("connected");
      setCallDurationSeconds(0);
      setIsMuted(false);
      setIsVideoOff(!stream.getVideoTracks().some((t) => t.enabled && t.readyState === "live"));
      setIsCallMinimized(false);
      setActiveCallModalOpen(true);

      const rtcIceServers = await getCachedWebRtcIceServers();

      const pc = new RTCPeerConnection({
        iceServers: rtcIceServers,
      });
      peerConnectionRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream!));

      if (isVideoCall && localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          emitWebRtcSignal(targetCall.fromUserId, targetCall.callId, {
            type: "candidate",
            candidate: event.candidate,
          });
        }
      };

      const trackedRemoteTracks = new Map<string, MediaStreamTrack>();
      pc.ontrack = (event) => {
        const incomingTracks = event.streams?.[0]?.getTracks() || (event.track ? [event.track] : []);
        incomingTracks.forEach((t) => {
          for (const [k, existing] of trackedRemoteTracks.entries()) {
            if (existing.kind === t.kind && existing.id !== t.id) {
              trackedRemoteTracks.delete(k);
            }
          }
          trackedRemoteTracks.set(`${t.kind}:${t.id}`, t);
        });

        const publishRemoteStream = () => {
          const liveTracks = Array.from(trackedRemoteTracks.values()).filter(
            (tr) => tr.readyState !== "ended"
          );
          const nextStream = new MediaStream(liveTracks);
          remoteStreamRef.current = nextStream;
          setRemoteStreamState(nextStream);
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = nextStream;
            remoteVideoRef.current.play().catch(() => {});
          }
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = nextStream;
            remoteAudioRef.current.play?.().catch?.(() => {});
          }
        };

        publishRemoteStream();
        incomingTracks.forEach((t) => {
          t.onunmute = publishRemoteStream;
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          callStatusRef.current = "connected";
          setCallStatus("connected");
        } else if (pc.connectionState === "closed" || pc.connectionState === "failed") {
          if (activeCallIdRef.current === targetCall.callId && meshPeersRef.current.size === 0) {
            toast.info(
              `${activeCallTargetNameRef.current || targetCall.callerName || "Colleague"} has left the call`
            );
            cleanUpMedia();
            setActiveCallModalOpen(false);
            setIsCallMinimized(false);
            setCallSummary(null);
            callStatusRef.current = "ended";
            setCallStatus("ended");
            queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
          }
        } else if (pc.connectionState === "disconnected") {
          setTimeout(() => {
            if (
              activeCallIdRef.current === targetCall.callId &&
              meshPeersRef.current.size === 0 &&
              (pc.connectionState === "disconnected" ||
                pc.connectionState === "failed" ||
                pc.connectionState === "closed")
            ) {
              api
                .get(`/api/calls/${encodeURIComponent(targetCall.callId)}/status`)
                .then((sRes: any) => {
                  const st = String(sRes?.data?.status || sRes?.status || "").toLowerCase();
                  if (st === "ended" || st === "cancelled" || st === "missed" || st === "rejected") {
                    toast.info(
                      `${activeCallTargetNameRef.current || targetCall.callerName || "Colleague"} has left the call`
                    );
                    cleanUpMedia();
                    setActiveCallModalOpen(false);
                    setIsCallMinimized(false);
                    setCallSummary(null);
                    callStatusRef.current = "ended";
                    setCallStatus("ended");
                  }
                })
                .catch(() => {});
            }
          }, 3000);
        }
      };

      // Replay any early signals buffered while media permissions / PeerConnection were initializing
      const bufferedFromCaller = [
        ...(pendingCallSignalsRef.current.get(targetCall.fromUserId) || []),
        ...(pendingCallSignalsRef.current.get("primary") || []),
      ];
      pendingCallSignalsRef.current.delete(targetCall.fromUserId);
      pendingCallSignalsRef.current.delete("primary");
      for (const pkt of bufferedFromCaller) {
        if (pkt?.signal) {
          await processWebRtcSignalForPeer(
            pc,
            iceCandidateQueueRef.current,
            targetCall.fromUserId,
            targetCall.callId,
            pkt.signal
          );
        }
      }

      const socket = getSocketClient();

      if (targetCall.isAdditionalParticipant) {
        // Item 12: 3rd+ participant invited into an active call — join & establish full WebRTC Mesh!
        if (socket?.connected) {
          socket.emit("call:accept_invitation", {
            callId: targetCall.callId,
          });
        }
        const joinRes: any = await api
          .post(`/api/calls/${encodeURIComponent(targetCall.callId)}/accept-invitation`, {})
          .catch(() => null);

        // Send initial SDP offer to the inviter on primary pc
        const offerToInviter = await pc.createOffer();
        await pc.setLocalDescription(offerToInviter);
        emitWebRtcSignal(targetCall.fromUserId, targetCall.callId, {
          type: "offer",
          sdp: offerToInviter,
        });

        // Connect WebRTC Mesh to all other active participants in the call (e.g. User-B)
        const activePeers: any[] =
          joinRes?.data?.activeParticipants || joinRes?.activeParticipants || [];
        for (const peer of activePeers) {
          const peerId = peer?.userId;
          if (!peerId || peerId === currentUserId || peerId === targetCall.fromUserId) continue;
          const peerContact = contacts.find((c) => (c.userId || c.id) === peerId);
          setAdditionalParticipants((prev) => {
            if (prev.some((p) => p.userId === peerId)) return prev;
            return [
              ...prev,
              {
                userId: peerId,
                name: peer.name || peerContact?.name || "Colleague",
                avatarUrl: peer.avatarUrl || peerContact?.avatarUrl || null,
                state: "JOINED",
                isCameraOff: false,
                isMuted: false,
              },
            ];
          });
          await ensureMeshPeerConnection(peerId, targetCall.callId, true);
        }
      } else {
        // Standard 1:1 call accept — triggers caller's handleCallAccepted to send SDP offer
        if (socket?.connected) {
          socket.emit("call:accept", {
            toUserId: targetCall.fromUserId,
            targetUserId: targetCall.fromUserId,
            callId: targetCall.callId,
          });
        }
        api
          .post(`/api/calls/${encodeURIComponent(targetCall.callId)}/accept`, {})
          .catch(() => {});
        emitWebRtcSignal(targetCall.fromUserId, targetCall.callId, { type: "callee-ready" });
      }

      setIncomingCall(null);
    } catch (err: any) {
      toast.error(`Failed to connect call: ${err.message || "WebRTC setup error"}`);
      cleanUpMedia();
    }
  };

  // Reject Incoming Call
  const handleRejectIncomingCall = (reason = "declined") => {
    stopRingtone();
    if (incomingCallTimerRef.current) {
      clearTimeout(incomingCallTimerRef.current);
      incomingCallTimerRef.current = null;
    }
    if (!incomingCall) return;
    const rejCallId = incomingCall.callId;
    const rejFromId = incomingCall.fromUserId;
    try {
      const socket = getSocketClient();
      if (socket?.connected) {
        socket.emit("call:reject", {
          toUserId: rejFromId,
          targetUserId: rejFromId,
          callId: rejCallId,
          reason,
        });
      }
    } catch {}
    api
      .post(`/api/calls/${encodeURIComponent(rejCallId)}/reject`, { reason })
      .catch(() => {});
    setIncomingCall(null);
  };

  // Serverless-safe liveness heartbeat (6s): detects peer hangup/cut even if Pusher/Socket packet drops (Issue 1)
  useEffect(() => {
    const directCallId =
      activeCallModalOpen && activeCallId && callStatus !== "ended" ? activeCallId : null;
    const meetingCallId = isMeetingOpen && activeMeeting?.callId ? activeMeeting.callId : null;
    const ids = [directCallId, meetingCallId].filter(Boolean) as string[];
    if (ids.length === 0) return;
    const beat = () => {
      ids.forEach((id) => {
        api
          .post(`/api/calls/${encodeURIComponent(id)}/heartbeat`, {})
          .then((res: any) => {
            const payload = res?.data || res;
            if (
              id === directCallId &&
              !payload?.notFoundYet &&
              (payload?.peerLeft === true ||
                payload?.active === false ||
                payload?.status === "ENDED" ||
                payload?.status === "CANCELLED" ||
                payload?.status === "REJECTED" ||
                payload?.status === "MISSED")
            ) {
              const peerName = activeCallTargetNameRef.current || "Colleague";
              toast.info(`${peerName} has left the call`);
              cleanUpMedia();
              setActiveCallModalOpen(false);
              setIsCallMinimized(false);
              setCallSummary(null);
              setActiveCallTargetAvatar(null);
              callStatusRef.current = "ended";
              setCallStatus("ended");
              queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
            }
          })
          .catch(() => {});
      });
    };
    const initTimer = setTimeout(beat, 3500);
    const timer = setInterval(beat, 5000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
    };
  }, [activeCallModalOpen, activeCallId, callStatus, isMeetingOpen, activeMeeting?.callId, queryClient]);

  // Global Call Acceptance & URL callId Sync
  useEffect(() => {
    if (typeof window === "undefined") return;
    const acceptFromGlobalPayload = (call: any) => {
      if (call?.callId) {
        handleAcceptIncomingCall({
          callId: call.callId,
          fromUserId: call.callerId || call.fromUserId,
          type: call.callType || call.type || "audio",
          callerName: call.callerName || "Colleague",
          callerPhone: call.callerPhone,
          callerEmail: call.callerEmail,
          callerAvatarUrl: call.callerAvatar || call.callerAvatarUrl,
          threadId: call.threadId,
          isAdditionalParticipant: Boolean(call.isAdditionalParticipant),
        });
      }
    };

    const acceptGroupFromGlobalPayload = (call: any) => {
      if (call?.callId) {
        handleAcceptGroupMeeting({
          callId: call.callId,
          groupId: call.groupId,
          groupName: call.groupName || "Group Meeting",
          callType: call.callType || "audio",
          callerId: call.callerId,
          callerName: call.callerName || "Colleague",
          callerAvatar: call.callerAvatar,
        });
      }
    };

    const handleGlobalAccepted = (e: any) => {
      const call = e.detail;
      if ((window as any).__HRMS_PENDING_ACCEPTED_CALL__?.callId === call?.callId) {
        delete (window as any).__HRMS_PENDING_ACCEPTED_CALL__;
      }
      acceptFromGlobalPayload(call);
    };
    window.addEventListener("hrms:global-call-accepted", handleGlobalAccepted);

    const handleGlobalGroupAccepted = (e: any) => {
      const call = e.detail;
      if ((window as any).__HRMS_PENDING_ACCEPTED_GROUP_CALL__?.callId === call?.callId) {
        delete (window as any).__HRMS_PENDING_ACCEPTED_GROUP_CALL__;
      }
      acceptGroupFromGlobalPayload(call);
    };
    window.addEventListener("hrms:global-group-call-accepted", handleGlobalGroupAccepted);

    // Consume pending accepted call if user clicked Accept while navigating to /hr/chat
    if ((window as any).__HRMS_PENDING_ACCEPTED_CALL__ && !activeCallIdRef.current) {
      const pending = (window as any).__HRMS_PENDING_ACCEPTED_CALL__;
      delete (window as any).__HRMS_PENDING_ACCEPTED_CALL__;
      acceptFromGlobalPayload(pending);
    }
    if ((window as any).__HRMS_PENDING_ACCEPTED_GROUP_CALL__ && !activeMeeting) {
      const pendingGroup = (window as any).__HRMS_PENDING_ACCEPTED_GROUP_CALL__;
      delete (window as any).__HRMS_PENDING_ACCEPTED_GROUP_CALL__;
      acceptGroupFromGlobalPayload(pendingGroup);
    }

    const params = new URLSearchParams(window.location.search);
    const callIdParam = params.get("callId");
    const autoAnswer = params.get("autoAnswer") === "true";
    if (callIdParam && !activeCallIdRef.current) {
      api
        .get(`/api/calls/${encodeURIComponent(callIdParam)}/status`)
        .then((res: any) => {
          const d = res?.data || res;
          if (d?.callId && (d.status === "ringing" || d.status === "connected")) {
            if (autoAnswer && d.callerId !== currentUserId) {
              handleAcceptIncomingCall({
                callId: d.callId,
                fromUserId: d.callerId,
                type: d.callType,
                callerName: d.callerName,
                callerAvatarUrl: d.callerAvatar,
                threadId: d.threadId,
                isAdditionalParticipant: Boolean(d.isAdditionalParticipant),
              });
            }
          }
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("hrms:global-call-accepted", handleGlobalAccepted);
      window.removeEventListener("hrms:global-group-call-accepted", handleGlobalGroupAccepted);
    };
  }, [currentUserId, activeMeeting, handleAcceptIncomingCall, handleAcceptGroupMeeting]);

  // Live Call Video/Audio Recording (WebM local capture & save)
  const stopCallRecording = useCallback(() => {
    if (callRecordingTimerRef.current) {
      clearInterval(callRecordingTimerRef.current);
      callRecordingTimerRef.current = null;
    }
    if (callRecorderRef.current && callRecorderRef.current.state !== "inactive") {
      try {
        callRecorderRef.current.stop();
      } catch {}
    }
    setIsCallRecording(false);
  }, []);

  const toggleCallRecording = useCallback(() => {
    if (isCallRecording) {
      stopCallRecording();
      return;
    }
    const targetStream =
      remoteStreamState || remoteStreamRef.current || localStreamState || localStreamRef.current;
    if (!targetStream) {
      toast.error("No active call stream available to record.");
      return;
    }
    try {
      const tracks: MediaStreamTrack[] = [...targetStream.getTracks()];
      const localAudio = (localStreamState || localStreamRef.current)?.getAudioTracks()?.[0];
      if (localAudio && !tracks.some((t) => t.id === localAudio.id)) {
        tracks.push(localAudio);
      }
      const composedStream = new MediaStream(tracks);
      const preferredMime = ["video/webm;codecs=vp8,opus", "video/webm", "audio/webm"].find((m) =>
        typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)
      );
      const recorder = preferredMime
        ? new MediaRecorder(composedStream, { mimeType: preferredMime })
        : new MediaRecorder(composedStream);

      callRecordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) callRecordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(callRecordedChunksRef.current, { type: recorder.mimeType || "video/webm" });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `call-recording-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          toast.success("Call recording saved");
        }
        setCallRecordingSeconds(0);
      };
      recorder.start(1000);
      callRecorderRef.current = recorder;
      setCallRecordingSeconds(0);
      setIsCallRecording(true);
      callRecordingTimerRef.current = setInterval(() => {
        setCallRecordingSeconds((s) => s + 1);
      }, 1000);
      toast.success("Call recording started");
    } catch {
      toast.error("Browser does not support recording this stream.");
    }
  }, [isCallRecording, stopCallRecording]);

  const handleSendRoomChatMessage = useCallback(
    async (text: string) => {
      const content = text.trim();
      const cId = activeCallIdRef.current || activeCallId;
      if (!content || !cId) return;
      const clientTempId = `callmsg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const myName =
        (currentUser as any)?.profile?.fullName ||
        (currentUser as any)?.fullName ||
        (currentUser as any)?.name ||
        "You";
      const myAvatar =
        (currentUser as any)?.profile?.avatarUrl ||
        (currentUser as any)?.avatarUrl ||
        null;
      const timeLabel = formatTime12hInTz(new Date(), tenantDefaultTimezone);

      setInCallRoomMessages((prev) => [
        ...prev,
        {
          id: clientTempId,
          senderId: currentUserId || undefined,
          senderName: myName,
          senderAvatar: myAvatar,
          content,
          time: timeLabel,
          isLocal: true,
        },
      ]);

      try {
        await api.post(`/api/calls/${encodeURIComponent(cId)}/chat`, {
          content,
          clientTempId,
        });
      } catch (err: any) {
        setInCallRoomMessages((prev) => prev.filter((m) => m.id !== clientTempId));
        toast.error(err?.response?.data?.error || "Failed to send message in Room Chat");
      }
    },
    [activeCallId, currentUser, currentUserId]
  );

  // End / Cancel Call — Immediately releases hardware camera & mic and closes call UI (Items 5 & 6)
  const handleEndCall = async () => {
    const finalDuration = callDurationSeconds;
    const cId = activeCallIdRef.current || activeCallId;
    const targetId = activeCallTargetIdRef.current || activeCallTargetId;
    const targetName = activeCallTargetNameRef.current || activeCallTargetName || "Colleague";
    const targetPhone = activeCallTargetPhone;
    const targetEmail = activeCallTargetEmail;
    const targetAvatar = activeCallTargetAvatar;
    const role = activeCallRole;
    const cType = activeCallType;
    const prevStatus = callStatusRef.current || callStatus;
    const isConnectedCall =
      prevStatus === "connected" || Boolean(remoteStreamRef.current) || finalDuration > 0;

    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
    }
    stopCallRecording();
    if (callTimeoutTimerRef.current) {
      clearTimeout(callTimeoutTimerRef.current);
      callTimeoutTimerRef.current = null;
    }

    // Immediately stop all hardware tracks and close call modal/profile (Items 5 & 6)
    cleanUpMedia();
    setPeerReconnecting(null);
    setActiveCallModalOpen(false);
    setIsCallMinimized(false);
    setCallSummary(null);
    setActiveCallTargetAvatar(null);
    callStatusRef.current = "ended";
    setCallStatus("ended");

    try {
      const socket = getSocketClient();
      if (socket?.connected && targetId && cId) {
        if (!isConnectedCall && (prevStatus === "calling" || prevStatus === "ringing")) {
          socket.emit("call:cancel", {
            toUserId: targetId,
            targetUserId: targetId,
            callId: cId,
          });
        } else {
          socket.emit("call:hangup", {
            toUserId: targetId,
            targetUserId: targetId,
            callId: cId,
            durationSeconds: finalDuration,
          });
        }
      }

      if (cId) {
        api
          .post(`/api/calls/${encodeURIComponent(cId)}/${isConnectedCall ? "end" : "cancel"}`, {
            durationSeconds: finalDuration,
          })
          .catch(() => {});

        await api
          .post("/api/chat/calls", {
            callSessionId: cId,
            callerId: role === "caller" ? currentUserId : targetId,
            callerName:
              role === "caller"
                ? (currentUser as any)?.profile?.fullName ||
                  (currentUser as any)?.name ||
                  currentUser?.email ||
                  "Colleague"
                : targetName,
            callerPhone: targetPhone || "Internal Call",
            callerEmail: role === "caller" ? currentUser?.email : targetEmail,
            callerAvatarUrl:
              role === "caller"
                ? (currentUser as any)?.avatarUrl || (currentUser as any)?.profile?.avatarUrl || null
                : targetAvatar || null,
            receiverId: role === "caller" ? targetId : currentUserId,
            receiverName:
              role === "caller"
                ? targetName
                : (currentUser as any)?.profile?.fullName ||
                  (currentUser as any)?.name ||
                  currentUser?.email ||
                  "Colleague",
            direction: role === "caller" ? "outgoing" : "incoming",
            callType: cType,
            durationSeconds: Math.max(finalDuration, isConnectedCall ? 1 : 0),
            status: isConnectedCall ? "completed" : "cancelled",
            notes: `${cType === "video" ? "Video conference" : "Voice call"} session from Chat interface.`,
          })
          .catch(() => {});
      }
      queryClient.invalidateQueries({ queryKey: ["chat", "calls"] });
      toast.info(
        isConnectedCall
          ? `Call ended (${formatDuration(finalDuration)}).`
          : "Call cancelled."
      );
    } catch {
      toast.info("Call ended.");
    }
  };

  // Toggle Mic
  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    const socket = getSocketClient();
    const cId = activeCallIdRef.current || activeCallId;
    const targetId = activeCallTargetIdRef.current || activeCallTargetId;
    if (socket?.connected && cId && targetId) {
      socket.emit("call:media-state", {
        callId: cId,
        targetUserId: targetId,
        type: "audio-mute",
        active: nextMuted,
      });
    }
    if (cId) {
      api
        .post(`/api/calls/${encodeURIComponent(cId)}/media-state`, {
          type: "audio-mute",
          active: nextMuted,
        })
        .catch(() => {});
    }
  };

  // Toggle Video Camera
  const toggleVideo = () => {
    const nextVideoOff = !isVideoOff;
    setIsVideoOff(nextVideoOff);
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !nextVideoOff;
      });
    }
    const socket = getSocketClient();
    const cId = activeCallIdRef.current || activeCallId;
    const targetId = activeCallTargetIdRef.current || activeCallTargetId;
    if (socket?.connected && cId && targetId) {
      socket.emit("call:media-state", {
        callId: cId,
        targetUserId: targetId,
        type: "video-mute",
        active: nextVideoOff,
      });
    }
    if (cId) {
      api
        .post(`/api/calls/${encodeURIComponent(cId)}/media-state`, {
          type: "video-mute",
          active: nextVideoOff,
        })
        .catch(() => {});
    }
  };

  // Toggle Call Hold — pauses local media, mutes remote playback, and signals opponent (Issue 4b)
  const toggleHold = () => {
    const nextHold = !isOnHold;
    setIsOnHold(nextHold);

    if (nextHold) {
      preHoldTrackStateRef.current = { wasMuted: isMuted, wasVideoOff: isVideoOff };
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
        localStreamRef.current.getVideoTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = true;
      }
    } else {
      const prev = preHoldTrackStateRef.current;
      const restoreMuted = prev ? prev.wasMuted : isMuted;
      const restoreVideoOff = prev ? prev.wasVideoOff : isVideoOff;
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = !restoreMuted;
        });
        localStreamRef.current.getVideoTracks().forEach((t) => {
          t.enabled = !restoreVideoOff;
        });
      }
      if (remoteAudioRef.current && !remoteIsOnHold) {
        remoteAudioRef.current.muted = false;
      }
      preHoldTrackStateRef.current = null;
    }

    const socket = getSocketClient();
    const cId = activeCallIdRef.current || activeCallId;
    const targetId = activeCallTargetIdRef.current || activeCallTargetId;
    const selfName =
      (currentUser as any)?.profile?.fullName ||
      (currentUser as any)?.name ||
      currentUser?.email ||
      "Colleague";

    if (socket?.connected && cId && targetId) {
      socket.emit("call:media-state", {
        callId: cId,
        targetUserId: targetId,
        type: "call-hold",
        active: nextHold,
        fromUserName: selfName,
      });
    }
    if (cId) {
      api
        .post(`/api/calls/${encodeURIComponent(cId)}/media-state`, {
          type: "call-hold",
          active: nextHold,
        })
        .catch(() => {});
    }
    toast.info(nextHold ? "Call placed on hold" : "Call resumed");
  };

  // Synchronize active call state with global FloatingMiniCallWidget across route changes
  useEffect(() => {
    if (activeCallModalOpen && (callStatus === "connected" || callStatus === "calling" || callStatus === "ringing")) {
      const callId = activeCallIdRef.current || activeCallId;
      if (callId) {
        const snapshot = {
          callId,
          callerName: activeCallTargetName,
          callerAvatar: activeCallTargetAvatar,
          callType: activeCallType,
          status: callStatus,
          durationSeconds: callDurationSeconds,
          isMuted,
          isVideoOff,
          isMinimized: isCallMinimized,
          isOnHold,
          remoteIsOnHold,
          remoteHoldByName,
        };
        if (typeof window !== "undefined") {
          (window as any).__HRMS_REMOTE_STREAM__ = remoteStreamRef.current;
          (window as any).__HRMS_ACTIVE_CALL_SNAPSHOT__ = snapshot;
        }
        window.dispatchEvent(new CustomEvent("hrms:active-call-update", { detail: snapshot }));
      }
    } else if (!activeCallModalOpen) {
      if (typeof window !== "undefined") {
        (window as any).__HRMS_ACTIVE_CALL_SNAPSHOT__ = null;
      }
      window.dispatchEvent(new CustomEvent("hrms:active-call-end"));
    }
  }, [
    activeCallModalOpen,
    callStatus,
    callDurationSeconds,
    isMuted,
    isVideoOff,
    isCallMinimized,
    isOnHold,
    remoteIsOnHold,
    remoteHoldByName,
    activeCallTargetName,
    activeCallTargetAvatar,
    activeCallType,
  ]);

  // Listen to controls from global FloatingMiniCallWidget (mute, maximize, hangup)
  useEffect(() => {
    const handleGlobalHangup = () => {
      handleEndCall();
    };
    const handleGlobalToggleMute = (e: any) => {
      if (typeof e.detail?.isMuted === "boolean") {
        setIsMuted(e.detail.isMuted);
      } else {
        toggleMute();
      }
    };
    const handleGlobalMaximize = () => {
      setIsCallMinimized(false);
      setActiveCallModalOpen(true);
    };

    window.addEventListener("hrms:active-call-hangup", handleGlobalHangup);
    window.addEventListener("hrms:active-call-toggle-mute", handleGlobalToggleMute);
    window.addEventListener("hrms:active-call-maximize", handleGlobalMaximize);

    return () => {
      window.removeEventListener("hrms:active-call-hangup", handleGlobalHangup);
      window.removeEventListener("hrms:active-call-toggle-mute", handleGlobalToggleMute);
      window.removeEventListener("hrms:active-call-maximize", handleGlobalMaximize);
    };
  }, [isMuted, isCallMinimized, activeCallTargetId, activeCallId]);

  // ──────────────────────────────────────────────────────────────────────────
  // WHATSAPP-FLOW VOICE NOTE RECORDING (1-Tap Record, Live Waveform, Pause/Resume, Instant Send)
  // ──────────────────────────────────────────────────────────────────────────
  const stopVoiceWaveAnalyser = () => {
    if (voiceWaveRafRef.current) {
      cancelAnimationFrame(voiceWaveRafRef.current);
      voiceWaveRafRef.current = null;
    }
    if (voiceWaveAudioCtxRef.current && voiceWaveAudioCtxRef.current.state !== "closed") {
      try {
        voiceWaveAudioCtxRef.current.close().catch(() => {});
      } catch {}
      voiceWaveAudioCtxRef.current = null;
    }
  };

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast.error("Audio recording not supported on this browser.");
      return;
    }

    try {
      if (voicePreviewUrl) {
        URL.revokeObjectURL(voicePreviewUrl);
        setVoicePreviewUrl(null);
        setVoicePreviewBlob(null);
      }
      setIsPlayingVoicePreview(false);
      setIsVoicePaused(false);
      stopVoiceWaveAnalyser();

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

      let mimeType = "audio/webm";
      if (typeof MediaRecorder.isTypeSupported === "function") {
        if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
          mimeType = "audio/webm;codecs=opus";
        } else if (MediaRecorder.isTypeSupported("audio/webm")) {
          mimeType = "audio/webm";
        } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
          mimeType = "audio/mp4";
        } else {
          mimeType = "";
        }
      }

      const mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      // Live WhatsApp waveform bars powered by Web Audio AnalyserNode
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const actx = new AudioCtx();
          voiceWaveAudioCtxRef.current = actx;
          const srcNode = actx.createMediaStreamSource(stream);
          const analyser = actx.createAnalyser();
          analyser.fftSize = 64;
          srcNode.connect(analyser);
          const freqData = new Uint8Array(analyser.frequencyBinCount);
          let lastTick = 0;
          const tick = (ts: number) => {
            if (!voiceWaveAudioCtxRef.current) return;
            if (ts - lastTick >= 90) {
              lastTick = ts;
              analyser.getByteFrequencyData(freqData);
              const bars: number[] = [];
              for (let i = 0; i < 24; i++) {
                const v = freqData[i % freqData.length] || 0;
                bars.push(Math.max(18, Math.min(96, Math.round((v / 255) * 95))));
              }
              setVoiceWaveformBars(bars);
            }
            voiceWaveRafRef.current = requestAnimationFrame(tick);
          };
          voiceWaveRafRef.current = requestAnimationFrame(tick);
        }
      } catch {}

      mediaRecorder.start(250);
      setIsRecordingVoice(true);
      setVoiceDuration(0);

      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = setInterval(() => {
        setVoiceDuration((prev) => prev + 1);
      }, 1000);
    } catch {
      toast.error("Microphone access denied for recording voice note.");
    }
  };

  const togglePauseVoiceRecording = () => {
    const mr = mediaRecorderRef.current;
    if (!mr || mr.state === "inactive") return;
    try {
      if (mr.state === "recording" && typeof mr.pause === "function") {
        mr.pause();
        setIsVoicePaused(true);
        if (voiceTimerRef.current) {
          clearInterval(voiceTimerRef.current);
          voiceTimerRef.current = null;
        }
      } else if (mr.state === "paused" && typeof mr.resume === "function") {
        mr.resume();
        setIsVoicePaused(false);
        if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = setInterval(() => {
          setVoiceDuration((prev) => prev + 1);
        }, 1000);
      } else {
        stopVoiceRecording();
      }
    } catch {
      stopVoiceRecording();
    }
  };

  const stopVoiceRecording = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") return;

    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    stopVoiceWaveAnalyser();

    const mr = mediaRecorderRef.current;
    mr.onstop = () => {
      try {
        mr.stream.getTracks().forEach((track) => track.stop());
      } catch {}
      const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || "audio/webm" });
      if (blob.size === 0) {
        toast.error("No audio recorded.");
        setIsRecordingVoice(false);
        setIsVoicePaused(false);
        setVoiceDuration(0);
        return;
      }
      const previewUrl = URL.createObjectURL(blob);
      setVoicePreviewBlob(blob);
      setVoicePreviewUrl(previewUrl);
      setIsRecordingVoice(false);
      setIsVoicePaused(false);
    };

    mr.stop();
  };

  const cancelVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    stopVoiceWaveAnalyser();
    if (voicePreviewUrl) {
      URL.revokeObjectURL(voicePreviewUrl);
      setVoicePreviewUrl(null);
      setVoicePreviewBlob(null);
    }
    if (voicePreviewAudioRef.current) {
      voicePreviewAudioRef.current.pause();
    }
    audioChunksRef.current = [];
    setIsRecordingVoice(false);
    setIsVoicePaused(false);
    setIsPlayingVoicePreview(false);
    setVoiceDuration(0);
    setVoiceWaveformBars(Array(24).fill(18));
  };

  const togglePlayVoicePreview = () => {
    if (!voicePreviewAudioRef.current) return;
    if (isPlayingVoicePreview) {
      voicePreviewAudioRef.current.pause();
      setIsPlayingVoicePreview(false);
    } else {
      voicePreviewAudioRef.current.play().catch(() => {});
      setIsPlayingVoicePreview(true);
    }
  };

  const sendVoiceRecording = async () => {
    let blobToSend = voicePreviewBlob;
    let durationToSend = voiceDuration;

    if (isRecordingVoice && mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      if (voiceTimerRef.current) {
        clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      stopVoiceWaveAnalyser();
      const mr = mediaRecorderRef.current;
      await new Promise<void>((resolve) => {
        mr.onstop = () => {
          try {
            mr.stream.getTracks().forEach((track) => track.stop());
          } catch {}
          blobToSend = new Blob(audioChunksRef.current, { type: mr.mimeType || "audio/webm" });
          resolve();
        };
        mr.stop();
      });
      setIsRecordingVoice(false);
      setIsVoicePaused(false);
    }

    if (!blobToSend || blobToSend.size === 0) {
      toast.error("No audio recorded to send.");
      cancelVoiceRecording();
      return;
    }

    if (blobToSend.size > 30 * 1024 * 1024) {
      toast.error("Voice note exceeds 30 MB size limit.");
      cancelVoiceRecording();
      return;
    }

    const tempId = `temp_voice_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const localPreviewUrl = voicePreviewUrl || URL.createObjectURL(blobToSend);

    // Optimistic voice message
    const optimisticVoiceItem: ChatMessageItem = {
      id: tempId,
      clientTempId: tempId,
      senderId: currentUserId,
      senderName: (currentUser as any)?.profile?.fullName || (currentUser as any)?.name || "Me",
      content: "",
      voiceNote: {
        url: localPreviewUrl,
        durationSeconds: Math.max(durationToSend, 1),
        size: blobToSend.size,
      },
      types: "sent",
      time: formatTime12hInTz(new Date(), tenantDefaultTimezone),
      createdAt: new Date().toISOString(),
      status: "pending",
      deliveryStatus: "sent",
      isOptimistic: true,
    };

    setOptimisticMessages((prev) => [...prev, optimisticVoiceItem]);
    cancelVoiceRecording();
    scrollToBottom(true);

    try {
      const ext = blobToSend.type.includes("mp4") ? "mp4" : "webm";
      const audioFile = new File([blobToSend], `voice_note_${Date.now()}.${ext}`, {
        type: blobToSend.type || "audio/webm",
      });

      const formData = new FormData();
      if (activeThreadId) {
        formData.append("threadId", activeThreadId);
      }
      formData.append("files", audioFile);
      const uploadRes: any = await api.upload("/api/chat/upload", formData);
      const uploadedFile = (uploadRes?.files || uploadRes?.data || [])[0];

      if (!uploadedFile?.url) {
        throw new Error("Failed to upload voice message file.");
      }

      const res: any = await api.post("/api/chat/messages", {
        threadId: activeThreadId,
        content: "",
        clientTempId: tempId,
        recipientId: activeThreadType === "direct" ? activeTargetUserId : undefined,
        groupId: activeThreadType === "group" ? activeGroupId : undefined,
        voiceNote: {
          id: uploadedFile.id,
          mediaId: uploadedFile.mediaId || uploadedFile.id,
          url: uploadedFile.url,
          durationSeconds: Math.max(durationToSend, 1),
          size: audioFile.size,
        },
      });

      const canonicalMsg = res?.message || res;
      setOptimisticMessages((prev) =>
        prev.filter((m) => m.clientTempId !== tempId && m.id !== tempId && m.id !== canonicalMsg?.id)
      );

      // Instant cache update
      const formattedCanonical = formatMessageItem(canonicalMsg, currentUserId);
      queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
        if (!old) return { messages: [formattedCanonical], hasMore: false };
        const list = Array.isArray(old.messages) ? old.messages : [];
        const exists = list.some((m: any) => m.id === formattedCanonical.id || (formattedCanonical.clientTempId && m.clientTempId === formattedCanonical.clientTempId));
        if (exists) {
          return {
            ...old,
            messages: list.map((m: any) =>
              m.id === formattedCanonical.id || (formattedCanonical.clientTempId && m.clientTempId === formattedCanonical.clientTempId)
                ? formattedCanonical
                : m
            ),
          };
        }
        return {
          ...old,
          messages: [...list, formattedCanonical],
        };
      });
      scrollToBottom(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to deliver voice note.");
      setOptimisticMessages((prev) =>
        prev.map((m) => (m.clientTempId === tempId ? { ...m, status: "failed" } : m))
      );
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // FILE ATTACHMENTS & DRAG-AND-DROP
  // ──────────────────────────────────────────────────────────────────────────
  // FILE ATTACHMENTS & MEDIA LIBRARY INTEGRATION & PREVIEWS
  // ──────────────────────────────────────────────────────────────────────────
  const createPendingItem = (file: File): ComposerAttachmentItem => {
    const isImage = file.type.startsWith("image/");
    const isVideo =
      file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name);
    const isPdf = file.type.includes("pdf") || file.name.toLowerCase().endsWith(".pdf");
    let previewUrl = "";
    if (isImage || isVideo || isPdf) {
      try {
        previewUrl = URL.createObjectURL(file);
      } catch {}
    }
    return {
      id: `comp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      file,
      name: file.name,
      size: file.size,
      mimeType: file.type || "application/octet-stream",
      previewUrl,
      isUploaded: false,
    };
  };

  const handleFilesSelected = (files: FileList | File[]) => {
    const list = Array.from(files);
    const validItems: ComposerAttachmentItem[] = [];

    const RESTRICTED = [
      ".exe", ".bat", ".cmd", ".sh", ".php", ".js", ".py", ".env", ".vbs",
      ".bin", ".msi", ".apk", ".com", ".ps1", ".jar", ".html", ".htm"
    ];
    for (const f of list) {
      const ext = "." + (f.name.split(".").pop() || "").toLowerCase();
      if (RESTRICTED.includes(ext) || f.name.toLowerCase().startsWith(".env")) {
        toast.error(`Security restriction: Executable / script file "${f.name}" is blocked.`);
        continue;
      }
      if (f.size > 30 * 1024 * 1024) {
        toast.error(`File "${f.name}" exceeds 30 MB size limit.`);
        continue;
      }
      validItems.push(createPendingItem(f));
    }

    if (validItems.length > 0) {
      setComposerAttachments((prev) => [...prev, ...validItems]);
      setPendingAttachments((prev) => [...prev, ...validItems.map((v) => v.file!).filter(Boolean)]);
      toast.success(`${validItems.length} file(s) attached.`);
    }
  };

  const handleSelectFromMediaLibrary = (media: MediaFileItem) => {
    if (mediaPickerPurpose === "newGroup") {
      setNewGroupAvatarUrl(media.url);
      setNewGroupAvatarMediaId(media.id);
      setMediaPickerOpen(false);
      toast.success("Group avatar selected from Media Library");
      return;
    }
    if (mediaPickerPurpose === "editGroup") {
      setEditGroupAvatarUrl(media.url);
      setEditGroupAvatarMediaId(media.id);
      setMediaPickerOpen(false);
      toast.success("Group avatar selected from Media Library");
      return;
    }

    const item: ComposerAttachmentItem = {
      id: `media_${media.id}`,
      mediaFile: media,
      name: media.fileName || media.originalName || "Asset",
      size: media.fileSize || media.sizeBytes || 0,
      mimeType: media.mimeType || "application/octet-stream",
      previewUrl: media.url,
      isUploaded: true,
    };
    setComposerAttachments((prev) => [...prev, item]);
    setMediaPickerOpen(false);
    toast.success(`Attached "${item.name}" from Media Library`);
  };

  const removeComposerAttachment = (index: number) => {
    setComposerAttachments((prev) => {
      const target = prev[index];
      if (target?.previewUrl && target.file) {
        try {
          URL.revokeObjectURL(target.previewUrl);
        } catch {}
      }
      const updated = prev.filter((_, i) => i !== index);
      setPendingAttachments(updated.map((u) => u.file!).filter(Boolean));
      return updated;
    });
  };

  const replaceComposerAttachment = (index: number, newFile: File) => {
    const newItem = createPendingItem(newFile);
    setComposerAttachments((prev) => {
      const old = prev[index];
      if (old?.previewUrl && old.file) {
        try {
          URL.revokeObjectURL(old.previewUrl);
        } catch {}
      }
      const copy = [...prev];
      copy[index] = newItem;
      setPendingAttachments(copy.map((u) => u.file!).filter(Boolean));
      return copy;
    });
  };

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      composerAttachments.forEach((att) => {
        if (att.previewUrl && att.file) {
          try {
            URL.revokeObjectURL(att.previewUrl);
          } catch {}
        }
      });
    };
  }, [composerAttachments]);

  // In-App Attachment Viewer opener
  const openAttachmentViewer = (attachments: any[], index: number = 0) => {
    if (!attachments || attachments.length === 0) return;
    setActiveViewer({
      items: attachments.map((a) => ({
        url: resolveChatAttachmentUrl(a.signedPreviewUrl || a.url),
        name: a.name || a.fileName || "Attachment",
        size: a.size || a.fileSize,
        mimeType: a.mimeType,
      })),
      currentIndex: Math.max(0, Math.min(index, attachments.length - 1)),
      zoom: 1,
    });
  };

  // Keyboard navigation for attachment viewer
  useEffect(() => {
    if (!activeViewer) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveViewer(null);
      } else if (e.key === "ArrowLeft") {
        setActiveViewer((prev) =>
          prev && prev.items.length > 1
            ? { ...prev, currentIndex: (prev.currentIndex - 1 + prev.items.length) % prev.items.length, zoom: 1 }
            : prev
        );
      } else if (e.key === "ArrowRight") {
        setActiveViewer((prev) =>
          prev && prev.items.length > 1
            ? { ...prev, currentIndex: (prev.currentIndex + 1) % prev.items.length, zoom: 1 }
            : prev
        );
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeViewer]);

  // Group Avatar Upload Handler
  const handleGroupAvatarUpload = async (
    file: File,
    purpose: "newGroup" | "editGroup",
    onProgress?: (fraction: number) => void
  ) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      const msg = "Please select a valid image file (PNG, JPG, WebP, GIF).";
      toast.error(msg);
      throw new Error(msg);
    }
    if (file.size > 10 * 1024 * 1024) {
      const msg = "Image file exceeds 10MB limit.";
      toast.error(msg);
      throw new Error(msg);
    }

    setIsUploadingGroupAvatar(true);
    try {
      onProgress?.(0.25);
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "Chat/Images");
      let uploadedUrl = "";
      let uploadedId = "";
      try {
        const res: any = await api.upload("/api/v1/media/upload", formData);
        const media = res?.data || res;
        uploadedUrl = media?.url || media?.files?.[0]?.url || media?.file?.url;
        uploadedId = media?.id || media?.files?.[0]?.id || media?.files?.[0]?.mediaId || media?.mediaId;
      } catch {
        // Fallback to /api/chat/upload
        const chatFormData = new FormData();
        chatFormData.append("files", file);
        const res2: any = await api.upload("/api/chat/upload", chatFormData);
        const fileObj = (res2?.files || res2?.data?.files || res2?.data || [])[0] || res2;
        uploadedUrl = fileObj?.url;
        uploadedId = fileObj?.id || fileObj?.mediaId;
      }

      if (!uploadedUrl) {
        throw new Error("Upload did not return a valid media URL");
      }

      if (purpose === "newGroup") {
        setNewGroupAvatarUrl(uploadedUrl);
        setNewGroupAvatarMediaId(uploadedId || "");
      } else {
        setEditGroupAvatarUrl(uploadedUrl);
        setEditGroupAvatarMediaId(uploadedId || "");
      }
      onProgress?.(1);
      toast.success("Group avatar uploaded successfully");
      return { url: uploadedUrl, id: uploadedId };
    } catch (err: any) {
      const msg = err?.response?.data?.error || err.message || "Failed to upload group avatar";
      toast.error(msg);
      throw err instanceof Error ? err : new Error(msg);
    } finally {
      setIsUploadingGroupAvatar(false);
    }
  };

  // Paste image handler
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === "file") {
          const file = items[i].getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length > 0) {
        handleFilesSelected(files);
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  // ──────────────────────────────────────────────────────────────────────────
  // SEND MESSAGE HANDLER (Resilient with Centralized Media Storage)
  // ──────────────────────────────────────────────────────────────────────────
  const handleSendMessage = async () => {
    const totalPendingCount = composerAttachments.length;
    if (isSending) return;
    if (!messageInput.trim() && totalPendingCount === 0) return;
    if (!activeThreadId) return;

    setIsSending(true);
    const content = messageInput.trim();
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const replyTarget = replyingToMessage;
    const currentAttachments = [...composerAttachments];

    // Detect @mentions if in group chat
    let mentions: string[] = [];
    if (activeThreadType === "group" && activeGroup) {
      const mentionMatches = content.match(/@(\w+)/g) || [];
      if (mentionMatches.length > 0) {
        const memberNames = (activeGroup.members || []).map((m) => ({
          userId: m.userId,
          nameLower: (m.name || "").toLowerCase().replace(/\s+/g, ""),
        }));
        for (const match of mentionMatches) {
          const cleanName = match.slice(1).toLowerCase();
          const found = memberNames.find((m) => m.nameLower.includes(cleanName));
          if (found && !mentions.includes(found.userId)) {
            mentions.push(found.userId);
          }
        }
      }
    }

    // Optimistic item
    const optimisticItem: ChatMessageItem = {
      id: tempId,
      clientTempId: tempId,
      senderId: currentUserId,
      senderName: (currentUser as any)?.profile?.fullName || (currentUser as any)?.name || "Me",
      content,
      attachments: currentAttachments.map((a) => ({
        id: a.id,
        name: a.name,
        size: a.size,
        mimeType: a.mimeType,
        url: a.previewUrl || a.mediaFile?.url || "",
      })),
      types: "sent",
      time: formatTime12hInTz(new Date(), tenantDefaultTimezone),
      createdAt: new Date().toISOString(),
      status: "pending",
      deliveryStatus: "sent",
      isOptimistic: true,
      mentions,
      replyTo: replyTarget
        ? {
            id: replyTarget.id,
            senderName: replyTarget.senderName,
            content: replyTarget.content,
          }
        : null,
    };

    setOptimisticMessages((prev) => [...prev, optimisticItem]);
    scrollToBottom(true);

    try {
      let uploadedAttachments: any[] = [];
      const filesToUpload = currentAttachments.filter((a) => a.file && !a.isUploaded);
      const existingMediaFiles = currentAttachments.filter((a) => a.mediaFile);

      // 1. Existing Media Library records
      for (const m of existingMediaFiles) {
        if (m.mediaFile) {
          uploadedAttachments.push({
            id: m.mediaFile.id,
            mediaId: m.mediaFile.id,
            url: m.mediaFile.url,
            name: m.mediaFile.fileName || m.mediaFile.originalName || m.name,
            fileName: m.mediaFile.fileName || m.mediaFile.originalName || m.name,
            size: m.mediaFile.fileSize || m.mediaFile.sizeBytes || m.size,
            fileSize: m.mediaFile.fileSize || m.mediaFile.sizeBytes || m.size,
            mimeType: m.mediaFile.mimeType || m.mimeType,
            folder: m.mediaFile.folder,
          });
        }
      }

      // 2. Upload un-uploaded files to Media Library
      if (filesToUpload.length > 0) {
        const formData = new FormData();
        if (activeThreadId) {
          formData.append("threadId", activeThreadId);
        }
        filesToUpload.forEach((f) => {
          if (f.file) formData.append("files", f.file);
        });
        const uploadRes: any = await api.upload("/api/chat/upload", formData);
        const serverFiles = uploadRes?.files || uploadRes?.data || [];
        uploadedAttachments = [...uploadedAttachments, ...serverFiles];
      }

      // 3. Post message with all attachments
      const res: any = await api.post("/api/chat/messages", {
        threadId: activeThreadId,
        content,
        clientTempId: tempId,
        recipientId: activeThreadType === "direct" ? activeTargetUserId : undefined,
        groupId: activeThreadType === "group" ? activeGroupId : undefined,
        replyToId: replyTarget?.id,
        attachments: uploadedAttachments,
        mentions,
      });

      // Clear composer only after successful upload and submission
      currentAttachments.forEach((att) => {
        if (att.previewUrl && att.file) {
          try {
            URL.revokeObjectURL(att.previewUrl);
          } catch {}
        }
      });
      setComposerAttachments([]);
      setPendingAttachments([]);
      setReplyingToMessage(null);
      setMessageInput("");
      setMentionQuery(null);

      // Clear or reconcile optimistic message immediately upon server confirmation
      const canonicalMsg = res?.message || res;
      const formattedCanonical = formatMessageItem(canonicalMsg, currentUserId);
      setOptimisticMessages((prev) =>
        prev.filter((m) => m.clientTempId !== tempId && m.id !== tempId && m.id !== formattedCanonical.id)
      );

      // Instant cache update
      queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
        if (!old || !old.messages) return { messages: [formattedCanonical], hasMore: false };
        const exists = old.messages.some(
          (m: any) =>
            m.id === formattedCanonical.id ||
            (formattedCanonical.clientTempId && m.clientTempId === formattedCanonical.clientTempId)
        );
        if (exists) {
          return {
            ...old,
            messages: old.messages.map((m: any) =>
              m.id === formattedCanonical.id ||
              (formattedCanonical.clientTempId && m.clientTempId === formattedCanonical.clientTempId)
                ? formattedCanonical
                : m
            ),
          };
        }
        return {
          ...old,
          messages: [...old.messages, formattedCanonical],
        };
      });

      // Update conversations list last message
      queryClient.setQueryData(["chat", "conversations"], (old: any) => {
        if (!Array.isArray(old)) return old;
        return old.map((c: any) =>
          c.threadId === activeThreadId
            ? {
                ...c,
                lastMessage: canonicalMsg.content || (canonicalMsg.attachments?.length ? "Shared attachment" : (canonicalMsg.voiceNote ? "Voice message" : "Message")),
                lastMessageTime: formatTime12hInTz(canonicalMsg.createdAt || Date.now(), tenantDefaultTimezone),
              }
            : c
        );
      });
      scrollToBottom(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to send message");
      setOptimisticMessages((prev) =>
        prev.map((m) => (m.clientTempId === tempId ? { ...m, status: "failed" } : m))
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleSendLocation = async (loc: ChatLocationPayload) => {
    if (!activeThreadId || isSendingLocation) return;
    setIsSendingLocation(true);
    const tempId = `temp_loc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const contentText = `${loc.isLive ? "Live Location" : "Location"}: ${loc.placeName || loc.address || "Pinned Location"} [${loc.latitude}, ${loc.longitude}]`;
    const optimisticItem: ChatMessageItem = {
      id: tempId,
      clientTempId: tempId,
      senderId: currentUserId,
      senderName: (currentUser as any)?.profile?.fullName || (currentUser as any)?.name || "Me",
      content: contentText,
      eventType: "location",
      eventMetadata: {
        ...loc,
        mapsUrl: `https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`,
      },
      types: "sent",
      time: formatTime12hInTz(new Date(), tenantDefaultTimezone),
      createdAt: new Date().toISOString(),
      status: "pending",
      deliveryStatus: "sent",
      isOptimistic: true,
    };

    setOptimisticMessages((prev) => [...prev, optimisticItem]);
    scrollToBottom(true);

    try {
      const res: any = await api.post("/api/chat/messages", {
        threadId: activeThreadId,
        content: contentText,
        clientTempId: tempId,
        recipientId: activeThreadType === "direct" ? activeTargetUserId : undefined,
        groupId: activeThreadType === "group" ? activeGroupId : undefined,
        location: loc,
      });

      const canonicalMsg = res?.message || res;
      const formattedCanonical = formatMessageItem(canonicalMsg, currentUserId);
      setOptimisticMessages((prev) =>
        prev.filter((m) => m.clientTempId !== tempId && m.id !== tempId && m.id !== formattedCanonical.id)
      );

      queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
        if (!old || !old.messages) return { messages: [formattedCanonical], hasMore: false };
        const exists = old.messages.some(
          (m: any) =>
            m.id === formattedCanonical.id ||
            (formattedCanonical.clientTempId && m.clientTempId === formattedCanonical.clientTempId)
        );
        if (exists) {
          return {
            ...old,
            messages: old.messages.map((m: any) =>
              m.id === formattedCanonical.id ||
              (formattedCanonical.clientTempId && m.clientTempId === formattedCanonical.clientTempId)
                ? formattedCanonical
                : m
            ),
          };
        }
        return { ...old, messages: [...old.messages, formattedCanonical] };
      });

      queryClient.setQueryData(["chat", "conversations"], (old: any) => {
        if (!Array.isArray(old)) return old;
        return old.map((c: any) =>
          c.threadId === activeThreadId
            ? {
                ...c,
                lastMessage: `Location: ${loc.placeName || "Pinned Location"}`,
                lastMessageTime: formatTime12hInTz(canonicalMsg.createdAt || Date.now(), tenantDefaultTimezone),
              }
            : c
        );
      });

      setLocationPickerOpen(false);
      scrollToBottom(true);
      toast.success("Location shared");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to share location");
      setOptimisticMessages((prev) =>
        prev.map((m) => (m.clientTempId === tempId ? { ...m, status: "failed" } : m))
      );
    } finally {
      setIsSendingLocation(false);
    }
  };

  const retryFailedMessage = async (failedMsg: ChatMessageItem) => {
    const tempId = failedMsg.clientTempId || failedMsg.id;
    setOptimisticMessages((prev) =>
      prev.map((m) => ((m.clientTempId || m.id) === tempId ? { ...m, status: "pending" } : m))
    );
    try {
      const res: any = await api.post("/api/chat/messages", {
        threadId: activeThreadId,
        content: failedMsg.content,
        clientTempId: tempId,
        recipientId: activeThreadType === "direct" ? activeTargetUserId : undefined,
        groupId: activeThreadType === "group" ? activeGroupId : undefined,
        replyToId: failedMsg.replyTo?.id || failedMsg.replyToId,
        mentions: failedMsg.mentions || [],
      });
      const canonicalMsg = formatMessageItem(res?.message || res, currentUserId);
      setOptimisticMessages((prev) =>
        prev.filter((m) => m.clientTempId !== tempId && m.id !== tempId && m.id !== canonicalMsg.id)
      );
      queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
        const list = Array.isArray(old?.messages) ? old.messages : [];
        if (list.some((m: any) => m.id === canonicalMsg.id)) return old;
        return { ...(old || {}), messages: [...list, canonicalMsg] };
      });
      toast.success("Message delivered");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Retry failed");
      setOptimisticMessages((prev) =>
        prev.map((m) => ((m.clientTempId || m.id) === tempId ? { ...m, status: "failed" } : m))
      );
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isSending) {
        handleSendMessage();
      }
    } else {
      try {
        const socket = getSocketClient();
        if (socket && activeThreadId) {
          socket.emit("chat:typing", { threadId: activeThreadId, isTyping: true });
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = setTimeout(() => {
            socket.emit("chat:typing", { threadId: activeThreadId, isTyping: false });
          }, 2000);
        }
      } catch {}
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // MESSAGE INTERACTIONS: PIN, REACT, EDIT, DELETE, POLL
  // ──────────────────────────────────────────────────────────────────────────
  const handleTogglePin = async (messageId: string) => {
    try {
      await api.post(`/api/chat/messages/${messageId}/pin`);
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      toast.success("Pinned status updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to pin message");
    }
  };

  const { data: pushStatusData } = useQuery<{ enabled: boolean; count: number }>({
    queryKey: ["chat-push-status"],
    queryFn: async () => {
      const res: any = await api.get("/chat/push/status");
      return res?.data || res || { enabled: false, count: 0 };
    },
  });

  const handleTogglePushNotifications = async () => {
    setIsPushUpdating(true);
    try {
      if (pushStatusData?.enabled) {
        await api.delete("/chat/push/unsubscribe");
        toast.success("Desktop push alerts disabled.");
      } else {
        if (typeof window !== "undefined" && "Notification" in window) {
          await Notification.requestPermission();
        }
        await api.post("/chat/push/subscribe", {
          platform: "web",
          endpoint: typeof window !== "undefined" ? window.location.origin : "web",
        });
        toast.success("Desktop push alerts enabled.");
      }
      queryClient.invalidateQueries({ queryKey: ["chat-push-status"] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to update push notification setting.");
    } finally {
      setIsPushUpdating(false);
    }
  };

  const handleToggleStar = async (messageId: string) => {
    try {
      const res: any = await api.post(`/chat/messages/${messageId}/star`, {});
      const isNowStarred = Boolean(res?.starred ?? res?.isStarred ?? true);
      queryClient.invalidateQueries({ queryKey: ["chat-starred-messages"] });
      toast.success(isNowStarred ? "Message starred" : "Removed from starred");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update starred state");
    }
  };

  const handleVoiceTranscribeToComposer = () => {
    const SpeechRec =
      typeof window !== "undefined" &&
      ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
    if (!SpeechRec) {
      toast.info("Voice dictation requires Chrome or Edge Web Speech API.");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    setIsTranscribingVoice(true);
    rec.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setMessageInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        toast.success("Dictation inserted into message composer");
      }
      setIsTranscribingVoice(false);
    };
    rec.onerror = () => {
      setIsTranscribingVoice(false);
      toast.error("Voice dictation failed or microphone was denied.");
    };
    rec.onend = () => setIsTranscribingVoice(false);
    rec.start();
  };

  const handleAddReaction = async (messageId: string, emoji: string) => {
    const myName = (currentUser as any)?.profile?.fullName || (currentUser as any)?.name || "Me";
    const myAvatar = (currentUser as any)?.profile?.avatarUrl || null;

    // Instant optimistic update
    queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
      if (!old || !old.messages) return old;
      return {
        ...old,
        messages: old.messages.map((m: any) => {
          if (m.id !== messageId) return m;
          const currentReactions: NormalizedReaction[] = normalizeReactions(m.reactions, currentUserId);
          const existingIdx = currentReactions.findIndex((r) => r.emoji === emoji);
          let nextReactions: NormalizedReaction[];

          if (existingIdx >= 0) {
            const target = currentReactions[existingIdx];
            if (target.hasReacted) {
              const newUsers = (target.users || []).filter((u) => u.userId !== currentUserId);
              const newUserIds = target.userIds.filter((id) => id !== currentUserId);
              if (newUserIds.length === 0) {
                nextReactions = currentReactions.filter((_, idx) => idx !== existingIdx);
              } else {
                nextReactions = currentReactions.map((r, idx) =>
                  idx === existingIdx
                    ? { ...r, count: newUserIds.length, userIds: newUserIds, users: newUsers, hasReacted: false }
                    : r
                );
              }
            } else {
              const newUsers = [...(target.users || []), { userId: currentUserId, fullName: myName, avatarUrl: myAvatar }];
              const newUserIds = [...target.userIds, currentUserId];
              nextReactions = currentReactions.map((r, idx) =>
                idx === existingIdx
                  ? { ...r, count: newUserIds.length, userIds: newUserIds, users: newUsers, hasReacted: true }
                  : r
              );
            }
          } else {
            nextReactions = [
              ...currentReactions,
              {
                emoji,
                count: 1,
                userIds: [currentUserId],
                users: [{ userId: currentUserId, fullName: myName, avatarUrl: myAvatar }],
                hasReacted: true,
              },
            ];
          }
          return {
            ...m,
            reactions: nextReactions,
          };
        }),
      };
    });

    try {
      const res: any = await api.post(`/api/chat/messages/${messageId}/react`, { emoji });
      if (res?.reactions) {
        queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
          if (!old || !old.messages) return old;
          return {
            ...old,
            messages: old.messages.map((m: any) =>
              m.id === messageId ? { ...m, reactions: res.reactions } : m
            ),
          };
        });
      }
    } catch (err: any) {
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      toast.error("Failed to add reaction");
    }
  };

  const handleEditMessage = async () => {
    if (!editingMessage || !editingContent.trim()) return;
    try {
      await api.patch(`/api/chat/messages/${editingMessage.id}`, {
        content: editingContent.trim(),
      });
      queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
        if (!old || !old.messages) return old;
        return {
          ...old,
          messages: old.messages.map((m: any) =>
            m.id === editingMessage.id ? { ...m, content: editingContent.trim(), isEdited: true } : m
          ),
        };
      });
      setEditingMessage(null);
      setEditingContent("");
      toast.success("Message edited");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to edit message");
    }
  };

  const handleDeleteMessage = async (messageId: string, mode: "me" | "everyone") => {
    // Instant optimistic removal or tombstone update
    queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
      if (!old || !old.messages) return old;
      if (mode === "me") {
        return {
          ...old,
          messages: old.messages.filter((m: any) => m.id !== messageId),
        };
      } else {
        return {
          ...old,
          messages: old.messages.map((m: any) =>
            m.id === messageId
              ? {
                  ...m,
                  isDeletedForEveryone: true,
                  content: "This message was deleted",
                  attachments: null,
                  voiceNote: null,
                  poll: null,
                  reactions: null,
                  urlPreviews: null,
                }
              : m
          ),
        };
      }
    });

    try {
      await api.delete(`/api/chat/messages/${messageId}?mode=${mode}`);
      toast.success(mode === "everyone" ? "Message deleted for everyone" : "Message hidden for you");
    } catch (err: any) {
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      toast.error(err?.response?.data?.error || "Failed to delete message");
    }
  };

  
  const handleBatchForwardMessage = async () => {
    if (!forwardMessage || selectedForwardThreadIds.length === 0 || isForwarding) return;
    setIsForwarding(true);
    try {
      const res: any = await api.post("/api/chat/messages/forward-batch", {
        messageId: forwardMessage.id,
        targetThreadIds: selectedForwardThreadIds,
      });
      if (res?.success) {
        toast.success(`Message forwarded to ${res.forwardedCount} conversation${res.forwardedCount > 1 ? "s" : ""}`);
        setForwardMessage(null);
        setSelectedForwardThreadIds([]);
        setForwardSearch("");
        queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
        queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      } else {
        toast.error(res?.error || "Failed to forward message");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to forward message");
    } finally {
      setIsForwarding(false);
    }
  };
  const handleVotePoll = async (messageId: string, optionId: string) => {
    queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
      if (!old || !old.messages) return old;
      return {
        ...old,
        messages: old.messages.map((m: any) => {
          if (m.id !== messageId || !m.poll) return m;
          const poll = typeof m.poll === "string" ? JSON.parse(m.poll) : m.poll;
          const allowMultiple = Boolean(poll.allowMultiple || poll.isMultiSelect);
          if (poll.isAnonymous) {
            const updatedOptions = (poll.options || []).map((opt: any) => {
              const curCount = typeof opt.voteCount === "number" ? opt.voteCount : 0;
              const curVoted = Boolean(opt.hasVoted);
              if (opt.id === optionId) {
                return {
                  ...opt,
                  hasVoted: !curVoted,
                  voteCount: curVoted ? Math.max(0, curCount - 1) : curCount + 1,
                };
              } else if (!allowMultiple && curVoted) {
                return {
                  ...opt,
                  hasVoted: false,
                  voteCount: Math.max(0, curCount - 1),
                };
              }
              return opt;
            });
            return { ...m, poll: { ...poll, options: updatedOptions } };
          }
          const updatedOptions = (poll.options || []).map((opt: any) => {
            const votes: string[] = Array.isArray(opt.votes) ? [...opt.votes] : [];
            if (opt.id === optionId) {
              if (votes.includes(currentUserId)) {
                return { ...opt, votes: votes.filter((id) => id !== currentUserId) };
              } else {
                return { ...opt, votes: [...votes, currentUserId] };
              }
            } else if (!allowMultiple) {
              return { ...opt, votes: votes.filter((id) => id !== currentUserId) };
            }
            return opt;
          });
          return {
            ...m,
            poll: { ...poll, options: updatedOptions },
          };
        }),
      };
    });

    try {
      const res: any = await api.post(`/api/chat/messages/${messageId}/poll/vote`, { optionId });
      if (res?.poll) {
        queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
          if (!old || !old.messages) return old;
          return {
            ...old,
            messages: old.messages.map((m: any) =>
              m.id === messageId ? { ...m, poll: res.poll } : m
            ),
          };
        });
      }
    } catch (err: any) {
      queryClient.invalidateQueries({ queryKey: ["chat", "messages", activeThreadId] });
      toast.error(err?.response?.data?.error || "Failed to cast vote");
    }
  };

  const handleClosePoll = async (messageId: string) => {
    try {
      const res: any = await api.post(`/api/chat/messages/${messageId}/poll/close`);
      queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
        if (!old || !old.messages) return old;
        return {
          ...old,
          messages: old.messages.map((m: any) =>
            m.id === messageId
              ? { ...m, poll: res?.poll ? res.poll : (m.poll ? { ...m.poll, isClosed: true } : m.poll) }
              : m
          ),
        };
      });
      toast.success("Poll closed");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to close poll");
    }
  };

  const handleCreatePoll = async () => {
    if (!pollQuestion.trim()) {
      toast.error("Please enter a question for the poll");
      return;
    }
    const cleanOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (cleanOptions.length < 2) {
      toast.error("Please provide at least 2 valid options");
      return;
    }

    const tempId = `temp_poll_${Date.now()}`;
    const newPollData = {
      question: pollQuestion.trim(),
      options: cleanOptions.map((text, idx) => ({
        id: `opt_${idx + 1}`,
        text,
        votes: [],
      })),
      isClosed: false,
      allowMultiple: pollAllowMultiple,
      isMultiSelect: pollAllowMultiple,
      isAnonymous: pollIsAnonymous,
    };

    setCreatePollOpen(false);
    setPollQuestion("");
    setPollOptions(["", ""]);
    setPollAllowMultiple(false);
    setPollIsAnonymous(false);

    try {
      const res: any = await api.post("/api/chat/messages", {
        threadId: activeThreadId,
        content: `📊 Poll: ${pollQuestion.trim()}`,
        clientTempId: tempId,
        recipientId: activeThreadType === "direct" ? activeTargetUserId : undefined,
        groupId: activeThreadType === "group" ? activeGroupId : undefined,
        poll: newPollData,
      });

      const canonicalMsg = res?.message || res;
      queryClient.setQueryData(["chat", "messages", activeThreadId], (old: any) => {
        if (!old || !old.messages) return old;
        const exists = old.messages.some((m: any) => m.id === canonicalMsg.id);
        if (exists) return old;
        return {
          ...old,
          messages: [...old.messages, canonicalMsg],
        };
      });
      scrollToBottom(true);
      toast.success("Poll created successfully!");
    } catch (err: any) {
      toast.error("Failed to create poll");
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // MERGE & FILTER MESSAGES (Deduplicated by ID & clientTempId)
  // ──────────────────────────────────────────────────────────────────────────
  const allMessages = useMemo(() => {
    const combined = [...olderMessages, ...serverMessages];
    const seenIds = new Set<string>();
    const seenTempIds = new Set<string>();
    const uniqueList: ChatMessageItem[] = [];

    for (const m of combined) {
      const idKey = m.id;
      const tempKey = m.clientTempId;
      if (idKey && seenIds.has(idKey)) continue;
      if (tempKey && seenTempIds.has(tempKey)) continue;
      if (idKey) seenIds.add(idKey);
      if (tempKey) seenTempIds.add(tempKey);
      uniqueList.push(m);
    }

    // Append pending optimistic messages that haven't been reconciled yet
    for (const opt of optimisticMessages) {
      const optKey = opt.clientTempId || opt.id;
      if (!seenIds.has(opt.id) && !seenTempIds.has(optKey)) {
        uniqueList.push(opt);
      }
    }

    return uniqueList;
  }, [olderMessages, serverMessages, optimisticMessages]);

  // In-conversation search matches (keeps context & jumps with Up/Down arrows)
  const inThreadMatchingIds = useMemo(() => {
    const q = inThreadSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return allMessages
      .filter(
        (m) =>
          !m.isDeletedForEveryone &&
          (m.content.toLowerCase().includes(q) ||
            m.attachments?.some((a) => a.name.toLowerCase().includes(q)))
      )
      .map((m) => m.id);
  }, [allMessages, inThreadSearchQuery]);

  const activeSearchMatchId =
    inThreadMatchingIds.length > 0
      ? inThreadMatchingIds[Math.min(inThreadMatchIdx, inThreadMatchingIds.length - 1)]
      : null;

  useEffect(() => {
    setInThreadMatchIdx(inThreadMatchingIds.length > 0 ? inThreadMatchingIds.length - 1 : 0);
  }, [inThreadSearchQuery, inThreadMatchingIds.length]);

  useEffect(() => {
    if (!activeSearchMatchId) return;
    const el = document.querySelector(`[data-message-id="${activeSearchMatchId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeSearchMatchId]);

  const pinnedMessages = useMemo(() => {
    return serverMessages.filter((m) => m.isPinned);
  }, [serverMessages]);

  const allSharedFiles = useMemo(() => {
    const files: Array<ChatMessageAttachment & { senderName: string; time?: string }> = [];
    serverMessages.forEach((m) => {
      if (m.attachments && m.attachments.length > 0) {
        m.attachments.forEach((att) => {
          files.push({ ...att, senderName: m.senderName, time: m.time });
        });
      }
    });
    if (sharedFilesSearch.trim()) {
      const q = sharedFilesSearch.trim().toLowerCase();
      return files.filter((f) => f.name.toLowerCase().includes(q));
    }
    return files;
  }, [serverMessages, sharedFilesSearch]);

  
  // Filtered Personal Conversations (Direct only)
  const personalConversations = useMemo(() => {
    return conversations
      .filter((c) => c.type === "direct")
      .map((c) => ({
        ...c,
        title: cleanPersonName(c.title),
      }));
  }, [conversations]);

  const filteredPersonalConversations = useMemo(() => {
    return personalConversations.filter((c) => {
      const matchSearch = c.title.toLowerCase().includes(searchQuery.toLowerCase());
      if (filterFilter === "archived") return matchSearch && Boolean(c.isArchived);
      if (c.isArchived) return false;
      const matchFilter =
        filterFilter === "unread" ? c.unreadCount > 0 || Boolean(c.markedUnread) : true;
      return matchSearch && matchFilter;
    });
  }, [personalConversations, searchQuery, filterFilter]);

  // Clean group names
  const cleanGroups = useMemo(() => {
    return groups
      .filter((g) => !g.isArchived)
      .map((g) => ({
        ...g,
        name: cleanPersonName(g.name),
      }));
  }, [groups]);

  // Filtered Lists
  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      const matchSearch = c.title.toLowerCase().includes(searchQuery.toLowerCase());
      if (filterFilter === "archived") return matchSearch && Boolean(c.isArchived);
      if (c.isArchived) return false;
      const matchFilter =
        filterFilter === "unread" ? c.unreadCount > 0 || Boolean(c.markedUnread) : true;
      return matchSearch && matchFilter;
    });
  }, [conversations, searchQuery, filterFilter]);

  const filteredGroups = useMemo(() => {
    return groups.filter((g) => !g.isArchived && g.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [groups, searchQuery]);

  const contactDepartments = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => {
      if (c.department && c.department.trim()) set.add(c.department.trim());
    });
    return Array.from(set).sort();
  }, [contacts]);

  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
      const matchesDept =
        contactDepartmentFilter === "all" ||
        (c.department || "").toLowerCase() === contactDepartmentFilter.toLowerCase();
      if (!matchesDept) return false;
      const q = searchQuery.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        c.department?.toLowerCase().includes(q) ||
        c.designation?.toLowerCase().includes(q) ||
        c.employeeCode?.toLowerCase().includes(q) ||
        c.branch?.toLowerCase().includes(q)
      );
    });
  }, [contacts, searchQuery, contactDepartmentFilter]);

  const dialogFilteredContacts = useMemo(() => {
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(newChatSearch.toLowerCase()) ||
        c.email?.toLowerCase().includes(newChatSearch.toLowerCase()) ||
        c.department?.toLowerCase().includes(newChatSearch.toLowerCase())
    );
  }, [contacts, newChatSearch]);

  const dialogGroupCandidateContacts = useMemo(() => {
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(newGroupMemberSearch.toLowerCase()) ||
        c.email?.toLowerCase().includes(newGroupMemberSearch.toLowerCase()) ||
        c.department?.toLowerCase().includes(newGroupMemberSearch.toLowerCase())
    );
  }, [contacts, newGroupMemberSearch]);

  // Current active entity details for right drawer
  const activeConversationItem = useMemo(
    () => conversations.find((c) => c.threadId === activeThreadId) || null,
    [conversations, activeThreadId]
  );
  const pinnedChats = useMemo(
    () => filteredConversations.filter((c) => c.isPinned),
    [filteredConversations]
  );
  const peopleChats = useMemo(
    () => filteredConversations.filter((c) => !c.isPinned),
    [filteredConversations]
  );
  const activeGroup = groups.find((g) => g.id === activeGroupId || `group_${g.id}` === activeThreadId);
  const activeContact = contacts.find(
    (c) =>
      c.userId === activeTargetUserId ||
      c.id === activeTargetUserId ||
      (c.employeeId && c.employeeId === activeTargetUserId)
  );

  // Synchronize activeThreadTitle on initial load or empty title
  useEffect(() => {
    if (activeThreadType === "group" && activeGroup?.name) {
      if (!activeThreadTitle || activeThreadTitle === "Group Chat") {
        setActiveThreadTitle(activeGroup.name);
      }
    } else if (activeThreadType === "direct" && participantProfile?.name) {
      if (!activeThreadTitle || activeThreadTitle === "Direct Chat") {
        setActiveThreadTitle(participantProfile.name);
      }
    }
  }, [activeThreadType, activeGroup?.name, participantProfile?.name]);

  const isUserTyping = Object.values(typingUsers).some(Boolean);

  return (
    <div
      className="flex h-full max-h-full min-h-0 w-full overflow-hidden bg-background border-t border-border font-sans"
    >
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* LEFT COLUMN: LISTS (CHATS / GROUPS / CONTACTS / CALLS)              */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <aside className={cn(
        "w-full md:w-[300px] lg:w-[320px] flex-shrink-0 border-r border-border flex-col bg-card",
        mobilePane === "list" ? "flex" : "hidden md:flex",
        mobilePane === "details" && "md:hidden xl:flex"
      )}>
        {/* Mobile Conversation List Push Enablement Banner (shown on mobile list screen before opening a thread) */}
        {mobilePane === "list" &&
          !notifBannerDismissed &&
          incomingCallCtx &&
          incomingCallCtx.isPushSupported &&
          incomingCallCtx.pushPermission === "default" && (
            <div className="md:hidden px-3 py-2 bg-primary/10 border-b border-primary/25 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <Bell className="size-3.5 text-primary shrink-0" />
                <span className="truncate text-foreground font-medium">
                  Enable call & message alerts
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={(e) => {
                    incomingCallCtx.enablePushNotifications(e);
                  }}
                  className="h-6 px-2.5 text-[11px] font-semibold"
                >
                  Enable
                </Button>
                <button
                  type="button"
                  onClick={() => setNotifBannerDismissed(true)}
                  className="p-1 text-muted-foreground hover:text-foreground rounded"
                  aria-label="Dismiss notification prompt"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>
          )}

        {/* Clean Chats Header matching Reference Image 1 & 4 */}
        <div className="px-4 pt-4 pb-2.5 bg-card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground font-sans">
              {mode === "chats"
                ? "Chats"
                : mode === "groups"
                ? "Groups"
                : mode === "contacts"
                ? "Contacts"
                : "Calls"}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="btn-global-chat-search"
                onClick={() => setGlobalSearchOpen(true)}
                className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
                title="Global Search across messages & files"
                aria-label="Search messages"
              >
                <Search className="size-4" />
              </button>
              {mode === "chats" && (
                <button
                  type="button"
                  onClick={() => setNewChatOpen(true)}
                  className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
                  title="New Chat"
                  aria-label="New Chat"
                >
                  <Plus className="size-4" />
                </button>
              )}
              {mode === "groups" && (
                <>
                  <button
                    type="button"
                    data-testid="btn-join-group-invite"
                    onClick={() => setJoinInviteOpen(true)}
                    className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
                    title="Join Group via Invite Token"
                  >
                    <UserPlus className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateGroupOpen(true)}
                    className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
                    title="Create Group"
                  >
                    <Plus className="size-4" />
                  </button>
                </>
              )}
              {mode === "calls" && (
                <button
                  type="button"
                  onClick={() => setScheduleMeetingOpen(true)}
                  className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
                  title="Schedule Meeting"
                >
                  <CalendarPlus className="size-4" />
                </button>
              )}
              <ChatPreferencesPopover
                preferences={userChatPreferences}
                isUpdating={updateUserPreferencesMutation.isPending}
                onUpdate={(patch) => updateUserPreferencesMutation.mutate(patch)}
                pushEnabled={Boolean(pushStatusData?.enabled)}
                isPushUpdating={isPushUpdating}
                onTogglePush={handleTogglePushNotifications}
              />
            </div>
          </div>

          {/* Search Input matching Image 1 */}
          <div className="relative mb-2.5">
            <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                mode === "chats"
                  ? "Search..."
                  : mode === "groups"
                  ? "Search groups..."
                  : mode === "contacts"
                  ? "Search contacts..."
                  : "Search call records..."
              }
              className="pl-8 text-xs h-9 bg-muted/50 border-border/50 rounded-xl font-sans focus-visible:ring-1"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Subtle Mode Switcher Pills */}
          <div className="grid grid-cols-3 gap-1 p-0.5 bg-muted/40 rounded-lg border border-border/40">
            <button
              type="button"
              onClick={() => handleModeSelect("chats")}
              className={cn(
                "flex items-center justify-center gap-1 py-1 px-2 rounded-md text-[11px] font-medium transition-all cursor-pointer",
                mode === "chats"
                  ? "bg-card text-foreground shadow-2xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <MessageSquare className="size-3" />
              <span>Chats</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSelect("groups")}
              className={cn(
                "flex items-center justify-center gap-1 py-1 px-2 rounded-md text-[11px] font-medium transition-all cursor-pointer",
                mode === "groups"
                  ? "bg-card text-foreground shadow-2xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Users className="size-3" />
              <span>Groups</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSelect("calls")}
              className={cn(
                "flex items-center justify-center gap-1 py-1 px-2 rounded-md text-[11px] font-medium transition-all cursor-pointer",
                mode === "calls"
                  ? "bg-card text-foreground shadow-2xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <PhoneCall className="size-3" />
              <span>Calls</span>
            </button>
          </div>
        </div>

        {/* Filter Chips */}
        {(mode === "chats" || (mode === "contacts" && contactDepartments.length > 0)) && (
          <div className="px-4 pb-2 space-y-2">
            {mode === "chats" && (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setFilterFilter("all")}
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer",
                    filterFilter === "all"
                      ? "bg-foreground text-background font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  )}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setFilterFilter("unread")}
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer",
                    filterFilter === "unread"
                      ? "bg-foreground text-background font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  )}
                >
                  Unread
                </button>
                <button
                  type="button"
                  onClick={() => setFilterFilter("archived")}
                  data-testid="filter-archived-chats"
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer",
                    filterFilter === "archived"
                      ? "bg-foreground text-background font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  )}
                >
                  Archived
                </button>
              </div>
            )}

            {mode === "contacts" && contactDepartments.length > 0 && (
              <select
                value={contactDepartmentFilter}
                onChange={(e) => setContactDepartmentFilter(e.target.value)}
                aria-label="Filter contacts by department"
                className="w-full h-7.5 rounded-md border border-border/70 bg-muted/30 px-2 text-xs font-sans text-foreground"
              >
                <option value="all">All Departments ({contacts.length})</option>
                {contactDepartments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {/* Side List View */}
        <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
          {/* MODE: CHATS (Pinned + People Sections matching Image 1 & 5) */}
          {mode === "chats" && (
            <>
              {isConversationsLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
                  <RefreshCw className="size-5 animate-spin text-primary" />
                  <span>Loading conversations...</span>
                </div>
              ) : isConversationsError ? (
                <div className="p-6 text-center text-xs text-destructive space-y-2">
                  <AlertCircle className="size-5 mx-auto" />
                  <p>Failed to load conversations.</p>
                  <Button variant="outline" size="sm" onClick={() => refetchConversations()}>
                    Retry
                  </Button>
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground space-y-2">
                  <MessageSquare className="size-8 mx-auto text-muted-foreground/40" />
                  <p className="font-semibold text-foreground">No conversations yet</p>
                  <p className="text-[11px]">Click + to start communicating with colleagues.</p>
                </div>
              ) : (
                <>
                  {[
                    { label: "Pinned", items: pinnedChats },
                    { label: "People", items: peopleChats },
                  ]
                    .filter((sec) => sec.items.length > 0)
                    .map((sec) => (
                      <div key={sec.label} className="pt-1.5">
                        <div className="px-2.5 pb-1.5 text-[11px] font-medium text-muted-foreground">
                          {sec.label}
                        </div>
                        <div className="space-y-0.5">
                          {sec.items.map((item) => {
                            const isSelected = activeThreadId === item.threadId;
                            const hasGroupPair =
                              item.type === "group" &&
                              Array.isArray(item.memberPreviews) &&
                              item.memberPreviews.length >= 2 &&
                              !item.avatarUrl;
                            const isCallPreview = item.lastEventType === "call_event";

                            return (
                              <div
                                key={item.threadId}
                                data-testid={item.type === "group" ? "chat-thread-group" : "chat-thread-direct"}
                                onClick={() => {
                                  setActiveThreadId(item.threadId);
                                  setActiveThreadTitle(item.title);
                                  setActiveThreadType(item.type);
                                  setActiveTargetUserId(item.otherParticipantId || "");
                                  setActiveGroupId(
                                    item.groupId ||
                                      (item.threadId?.startsWith("group_")
                                        ? item.threadId.replace("group_", "")
                                        : "")
                                  );
                                  setMobilePane("chat");
                                }}
                                className={cn(
                                  "group px-2.5 py-2.5 rounded-xl flex items-center gap-3 cursor-pointer transition-colors relative",
                                  isSelected
                                    ? "bg-muted/75 shadow-2xs"
                                    : "hover:bg-muted/45"
                                )}
                              >
                                <div className="relative flex-shrink-0">
                                  {hasGroupPair ? (
                                    <div className="relative size-10">
                                      <Avatar className="size-7 absolute top-0 left-0 border-2 border-card shadow-2xs">
                                        {item.memberPreviews?.[0]?.avatarUrl && (
                                          <AvatarImage
                                            src={item.memberPreviews[0].avatarUrl}
                                            alt={item.memberPreviews[0].fullName}
                                            className="object-cover"
                                          />
                                        )}
                                        <AvatarFallback className={cn("text-[9px] font-bold", getAvatarColor(item.memberPreviews?.[0]?.fullName || "A"))}>
                                          {getTwoLetterInitials(item.memberPreviews?.[0]?.fullName)}
                                        </AvatarFallback>
                                      </Avatar>
                                      <Avatar className="size-7 absolute bottom-0 right-0 border-2 border-card shadow-2xs">
                                        {item.memberPreviews?.[1]?.avatarUrl && (
                                          <AvatarImage
                                            src={item.memberPreviews[1].avatarUrl}
                                            alt={item.memberPreviews[1].fullName}
                                            className="object-cover"
                                          />
                                        )}
                                        <AvatarFallback className={cn("text-[9px] font-bold", getAvatarColor(item.memberPreviews?.[1]?.fullName || "B"))}>
                                          {getTwoLetterInitials(item.memberPreviews?.[1]?.fullName)}
                                        </AvatarFallback>
                                      </Avatar>
                                    </div>
                                  ) : (
                                    <Avatar className="size-10 shadow-2xs">
                                      {item.avatarUrl && (
                                        <AvatarImage src={item.avatarUrl} alt={item.title} className="object-cover" />
                                      )}
                                      <AvatarFallback className={cn("font-bold text-xs", item.avatarColor)}>
                                        {item.avatarLetter}
                                      </AvatarFallback>
                                    </Avatar>
                                  )}
                                  {item.type === "direct" && item.status === "online" && (
                                    <span className="size-2.5 rounded-full absolute bottom-0 right-0 border-2 border-card bg-lime-400" />
                                  )}
                                </div>

                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2 mb-0.5">
                                    <h4 className="text-xs font-semibold text-foreground truncate flex items-center gap-1">
                                      <span className="truncate">{item.title}</span>
                                      {item.isMuted && (
                                        <BellOff className="size-3 text-muted-foreground flex-shrink-0" />
                                      )}
                                      {item.isRestricted && (
                                        <LockIcon className="size-3 text-amber-500 flex-shrink-0" />
                                      )}
                                    </h4>
                                    <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
                                      {item.lastMessageTime}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <p
                                      className={cn(
                                        "text-[11px] truncate flex items-center gap-1",
                                        isCallPreview
                                          ? "text-rose-500 font-medium"
                                          : "text-muted-foreground"
                                      )}
                                    >
                                      {isCallPreview && (
                                        <PhoneOff className="size-3 text-rose-500 shrink-0" />
                                      )}
                                      <span className="truncate">
                                        {item.lastMessage || "No messages yet"}
                                      </span>
                                    </p>
                                    {(item.unreadCount > 0 || item.markedUnread) && (
                                      <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-sky-500 text-white text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                                        {item.unreadCount > 0 ? item.unreadCount : "•"}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                </>
              )}
            </>
          )}

          {/* MODE: GROUPS */}
          {mode === "groups" && (
            <>
              {isGroupsLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
                  <RefreshCw className="size-5 animate-spin text-primary" />
                  <span>Loading groups...</span>
                </div>
              ) : isGroupsError ? (
                <div className="p-6 text-center text-xs text-destructive space-y-2">
                  <AlertCircle className="size-5 mx-auto" />
                  <p>Failed to load groups.</p>
                  <Button variant="outline" size="sm" onClick={() => refetchGroups()}>
                    Retry
                  </Button>
                </div>
              ) : filteredGroups.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground space-y-2">
                  <Users className="size-8 mx-auto text-muted-foreground/40" />
                  <p className="font-semibold text-foreground">No groups found</p>
                  <p className="text-[11px]">Create a collaborative group for your department or project.</p>
                  <Button
                    size="sm"
                    className="mt-2 text-xs bg-primary hover:bg-primary text-primary-foreground"
                    onClick={() => setCreateGroupOpen(true)}
                  >
                    <Plus className="size-3.5 mr-1" /> Create Group
                  </Button>
                </div>
              ) : (
                cleanGroups.filter((g) => g.name.toLowerCase().includes(searchQuery.toLowerCase())).map((group) => {
                  const threadId = `group_${group.id}`;
                  const isSelected = activeThreadId === threadId;
                  return (
                    <div
                      key={group.id}
                      data-testid="chat-thread-group"
                      onClick={() => {
                        setActiveThreadId(threadId);
                        setActiveThreadTitle(group.name);
                        setActiveThreadType("group");
                        setActiveGroupId(group.id);
                        setActiveTargetUserId("");
                        setMobilePane("chat");
                      }}
                      className={cn(
                        "group px-2.5 py-2.5 rounded-xl flex items-center gap-3 cursor-pointer transition-colors relative",
                        isSelected ? "bg-muted/75 shadow-2xs" : "hover:bg-muted/45"
                      )}
                    >
                      <Avatar className="size-10 shadow-2xs flex-shrink-0">
                        {group.avatarUrl && (
                          <AvatarImage src={group.avatarUrl} alt={group.name} className="object-cover" />
                        )}
                        <AvatarFallback className={cn("font-bold text-xs", getAvatarColor(group.name))}>
                          {getTwoLetterInitials(group.name)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <h4 className="text-xs font-semibold text-foreground truncate flex items-center gap-1">
                            {group.isPinned && <Pin className="size-3 text-amber-500 flex-shrink-0" />}
                            <span className="truncate">{group.name}</span>
                          </h4>
                          <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">{group.time}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] text-muted-foreground truncate">
                            {group.lastMessage || `${group.memberCount} members`}
                          </p>
                          {group.unreadCount && group.unreadCount > 0 ? (
                            <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-sky-500 text-white text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                              {group.unreadCount}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        title={group.isPinned ? "Unpin group" : "Pin group"}
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePinConversationMutation.mutate(threadId);
                        }}
                        className={cn(
                          "p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-opacity cursor-pointer",
                          group.isPinned ? "text-amber-500 opacity-100" : "opacity-0 group-hover:opacity-100"
                        )}
                      >
                        <Pin className="size-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </>
          )}

          {/* MODE: CONTACTS */}
          {mode === "contacts" && (
            <>
              {isContactsLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
                  <RefreshCw className="size-5 animate-spin text-primary" />
                  <span>Loading directory...</span>
                </div>
              ) : isContactsError ? (
                <div className="p-6 text-center text-xs text-destructive space-y-2">
                  <AlertCircle className="size-5 mx-auto" />
                  <p>Failed to load contacts directory.</p>
                  <Button variant="outline" size="sm" onClick={() => refetchContacts()}>
                    Retry
                  </Button>
                </div>
              ) : filteredContacts.length === 0 ? (
                <EmptyState compact title="No contacts found" description="No colleagues found in this tenant directory." />
              ) : (
                filteredContacts.map((contact) => {
                  const isSelected = activeTargetUserId === contact.userId;
                  return (
                    <div
                      key={contact.id}
                      onClick={() => {
                        startDirectConversationMutation.mutate(contact.userId || contact.id);
                      }}
                      className={cn(
                        "px-2.5 py-2.5 rounded-xl flex items-center gap-3 cursor-pointer transition-colors relative",
                        isSelected ? "bg-muted/75 shadow-2xs" : "hover:bg-muted/45"
                      )}
                    >
                      <div className="relative flex-shrink-0">
                        {contact.avatarUrl ? (
                          <img
                            src={contact.avatarUrl}
                            alt={contact.name}
                            className="size-10 rounded-full object-cover shadow-2xs"
                          />
                        ) : (
                          <div
                            className={cn(
                              "size-10 rounded-full flex items-center justify-center font-bold text-xs shadow-2xs",
                              getAvatarColor(contact.name)
                            )}
                          >
                            {getTwoLetterInitials(contact.name)}
                          </div>
                        )}
                        {contact.status === "online" && (
                          <span className="size-2.5 rounded-full absolute bottom-0 right-0 border-2 border-card bg-lime-400" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-semibold text-foreground truncate flex items-center gap-1.5">
                          <span className="truncate">{contact.name}</span>
                        </h4>
                        <p className="text-[11px] text-muted-foreground truncate">{contact.designation}</p>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button aria-label="Audio Call"
                          size="icon"
                          variant="ghost"
                          title="Audio Call"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleInitiateCall(
                              "audio",
                              contact.userId || contact.id,
                              contact.name,
                              contact.phone || "",
                              contact.email || ""
                            );
                          }}
                          className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
                        >
                          <Phone className="size-3.5" />
                        </Button>
                        <Button aria-label="Video Call"
                          size="icon"
                          variant="ghost"
                          title="Video Call"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleInitiateCall(
                              "video",
                              contact.userId || contact.id,
                              contact.name,
                              contact.phone || "",
                              contact.email || ""
                            );
                          }}
                          className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
                        >
                          <Video className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {/* MODE: CALL HISTORY (Side List) */}
          {mode === "calls" && (
            <div className="space-y-1.5 pt-1">
              <div className="px-2.5 py-2 bg-muted/40 rounded-xl mb-2">
                <p className="text-xs font-semibold text-foreground mb-1">Recent Calls</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed mb-2">
                  Voice & video call history and scheduled meetings.
                </p>
                <Button
                  size="sm"
                  className="w-full h-8 text-xs rounded-xl gap-1.5"
                  onClick={() => setScheduleMeetingOpen(true)}
                >
                  <CalendarPlus className="size-3.5" /> Schedule Meeting
                </Button>
              </div>

              {callLogs.slice(0, 12).map((call, idx) => {
                const isMissed = ["missed", "rejected", "cancelled"].includes(String(call.status || "").toLowerCase());
                return (
                  <div
                    key={call.id ? `${call.id}-${idx}` : `recent-call-${idx}`}
                    onClick={() => setViewCallerDetails(call)}
                    className="px-2.5 py-2.5 rounded-xl hover:bg-muted/45 cursor-pointer flex items-center gap-3 transition-colors"
                  >
                    <div
                      className={cn(
                        "size-9 rounded-xl flex items-center justify-center shrink-0",
                        isMissed ? "bg-[#FF5A5F] text-white" : "bg-muted text-muted-foreground"
                      )}
                    >
                      {isMissed ? (
                        <PhoneMissed className="size-4" />
                      ) : call.callType === "video" ? (
                        <Video className="size-4" />
                      ) : (
                        <PhoneIncoming className="size-4" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-foreground truncate mb-0">
                          {cleanPersonName(call.contactName || call.callerName || "Colleague")}
                        </p>
                        <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                          {formatDuration(call.durationSeconds)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span className={cn("capitalize truncate", isMissed && "text-[#FF5A5F] font-medium")}>
                          {isMissed ? "Missed Call" : `${call.callType} call`}
                        </span>
                        <span className="shrink-0">{fmtCallDate(call.callTime)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* CENTER COLUMN: ACTIVE CONVERSATION MESSAGES / CALL LOGS TABLE       */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className={cn(
        "flex-1 min-w-0 flex-col bg-background",
        mobilePane === "chat" ? "flex" : "hidden md:flex",
        mobilePane === "details" && "hidden md:flex"
      )}>
        {mode === "calls" ? (
          /* ─── FULL CALL HISTORY VIEW ─── */
          <div className="flex-1 flex flex-col overflow-y-auto p-4 md:p-6 space-y-5">
            <UpcomingMeetingsSyncBar
              workspacePrefix={workspacePrefix}
              onScheduleClick={() => setScheduleMeetingOpen(true)}
            />
            <div className="flex items-center justify-between border-b pb-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="btn-mobile-back-to-list"
                  onClick={() => {
                    handleModeSelect("chats");
                    setMobilePane("list");
                  }}
                  className="md:hidden p-2 -ml-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="size-4" />
                </button>
                <div>
                  <h2 className="text-xl font-bold text-foreground">Call History</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Authoritative voice and video call lifecycle records, participant details, and durations.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetchCallLogs()}
                  className="text-xs h-8.5 gap-1.5"
                >
                  <RotateCw className="size-3.5" />
                  <span>Refresh</span>
                </Button>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCallPage(1);
                  }}
                  placeholder="Search contact, phone or email..."
                  className="pl-8 text-xs h-8.5 font-sans"
                />
              </div>

              {/* Call Type Filter */}
              <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg">
                {[
                  { id: "all", label: "All Types" },
                  { id: "audio", label: "Audio" },
                  { id: "video", label: "Video" },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setCallTypeFilter(t.id);
                      setCallPage(1);
                    }}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                      callTypeFilter === t.id
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Direction Filter */}
              <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg">
                {[
                  { id: "all", label: "All Directions" },
                  { id: "incoming", label: "Incoming" },
                  { id: "outgoing", label: "Outgoing" },
                ].map((d) => (
                  <button
                    key={d.id}
                    onClick={() => {
                      setCallDirectionFilter(d.id);
                      setCallPage(1);
                    }}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                      callDirectionFilter === d.id
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg">
                {[
                  { id: "all", label: "All Statuses" },
                  { id: "completed", label: "Completed" },
                  { id: "missed", label: "Missed" },
                  { id: "rejected", label: "Rejected" },
                ].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      setCallStatusFilter(s.id);
                      setCallPage(1);
                    }}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                      callStatusFilter === s.id
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Calls Table */}
            <div className="border border-border rounded-lg overflow-hidden bg-card shadow-xs">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs font-semibold">Contact / Colleague</TableHead>
                    <TableHead className="text-xs font-semibold">Direction</TableHead>
                    <TableHead className="text-xs font-semibold">Call Type</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                    <TableHead className="text-xs font-semibold">Duration</TableHead>
                    <TableHead className="text-xs font-semibold">Date & Time</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isCallLogsLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                        <RefreshCw className="size-5 animate-spin mx-auto mb-2 text-primary" />
                        Loading authoritative call history...
                      </TableCell>
                    </TableRow>
                  ) : callLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-10 text-xs text-muted-foreground">
                        <PhoneOff className="size-6 mx-auto mb-2 text-muted-foreground/40" />
                        No call records matching your criteria.
                      </TableCell>
                    </TableRow>
                  ) : (
                    callLogs.map((call, idx) => {
                      const isIncoming = call.computedDirection === "incoming" || call.direction === "incoming";
                      const isVideo = call.callType === "video";
                      const contactDisplayName = call.contactName || call.callerName || "Colleague";
                      const contactDisplayAvatar = call.contactAvatarUrl || call.callerAvatarUrl;

                      return (
                        <TableRow key={call.id ? `${call.id}-${idx}` : `call-row-${idx}`} className="hover:bg-muted/40">
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              {contactDisplayAvatar ? (
                                <img
                                  src={contactDisplayAvatar}
                                  alt={contactDisplayName}
                                  className="size-8 rounded-full object-cover shadow-xs"
                                />
                              ) : (
                                <div
                                  className={cn(
                                    "size-8 rounded-full flex items-center justify-center font-bold text-xs text-foreground",
                                    getAvatarColor(contactDisplayName)
                                  )}
                                >
                                  {contactDisplayName.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <span className="font-semibold text-xs text-foreground block truncate">
                                  {contactDisplayName}
                                </span>
                                <span className="text-[11px] text-muted-foreground block truncate">
                                  {call.callerEmail || call.callerPhone || "-"}
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="inline-flex items-center text-xs font-medium gap-1.5">
                              {isIncoming ? (
                                <>
                                  <PhoneIncoming className="size-3.5 text-success" />
                                  <span className="text-success dark:text-success">Incoming</span>
                                </>
                              ) : (
                                <>
                                  <PhoneOutgoing className="size-3.5 text-accent-foreground" />
                                  <span className="text-accent-foreground dark:text-accent-foreground">Outgoing</span>
                                </>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="inline-flex items-center text-xs font-medium gap-1.5">
                              {isVideo ? (
                                <>
                                  <Video className="size-3.5 text-accent-foreground" />
                                  <span className="text-accent-foreground dark:text-accent-foreground">Video</span>
                                </>
                              ) : (
                                <>
                                  <Phone className="size-3.5 text-muted-foreground" />
                                  <span>Audio</span>
                                </>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            {call.status === "completed" ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success/10 text-success dark:bg-success dark:text-success">
                                Completed
                              </span>
                            ) : call.status === "missed" ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-destructive/10 text-destructive dark:bg-destructive dark:text-destructive">
                                Missed
                              </span>
                            ) : call.status === "rejected" ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-warning/15 text-warning dark:bg-warning dark:text-warning">
                                Rejected
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-foreground dark:bg-card dark:text-foreground capitalize">
                                {call.status || "Completed"}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-mono text-muted-foreground">
                            {formatDuration(call.durationSeconds)}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {fmtCallDate(call.callTime)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button aria-label="Audio Call"
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground hover:text-primary"
                                title="Audio Call"
                                onClick={() =>
                                  handleInitiateCall(
                                    "audio",
                                    call.otherUserId || call.callerId || "",
                                    contactDisplayName,
                                    call.callerPhone || "",
                                    call.callerEmail || ""
                                  )
                                }
                              >
                                <Phone className="size-3.5" />
                              </Button>
                              <Button aria-label="Video Call"
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground hover:text-primary"
                                title="Video Call"
                                onClick={() =>
                                  handleInitiateCall(
                                    "video",
                                    call.otherUserId || call.callerId || "",
                                    contactDisplayName,
                                    call.callerPhone || "",
                                    call.callerEmail || ""
                                  )
                                }
                              >
                                <Video className="size-3.5" />
                              </Button>
                              <Button aria-label="Message"
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground hover:text-primary"
                                title="Message"
                                onClick={() => {
                                  const targetId = call.otherUserId || (call.callerId === currentUserId ? call.receiverId : call.callerId);
                                  if (targetId) startDirectConversationMutation.mutate(targetId);
                                }}
                              >
                                <MessageSquare className="size-3.5" />
                              </Button>
                              <Button aria-label="View Details"
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground hover:text-foreground"
                                title="View Details"
                                onClick={() => setViewCallerDetails(call)}
                              >
                                <Eye className="size-3.5" />
                              </Button>
                              <Button aria-label="Hide Record"
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                title="Hide Record"
                                onClick={() => deleteCallLogMutation.mutate(call.id)}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>

              {/* Server-Side Pagination Footer */}
              <div className="p-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground bg-muted/20">
                <span>
                  Showing page {callHistoryData.page} of {callHistoryData.totalPages || 1} ({callHistoryData.total} total calls)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={callPage <= 1 || isCallLogsLoading}
                    onClick={() => setCallPage((p) => Math.max(1, p - 1))}
                    className="h-7 text-xs gap-1"
                  >
                    <ChevronLeft className="size-3.5" /> Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={callPage >= (callHistoryData.totalPages || 1) || isCallLogsLoading}
                    onClick={() => setCallPage((p) => p + 1)}
                    className="h-7 text-xs gap-1"
                  >
                    Next <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ) : activeThreadId ? (
          <>
            {/* Conversation Header matching Reference Images 1, 2, 3, 5 */}
            <div className="px-5 py-3.5 border-b border-border/70 flex items-center justify-between bg-card shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  data-testid="btn-mobile-back-to-list"
                  onClick={() => setMobilePane("list")}
                  className="md:hidden p-2 -ml-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="size-4" />
                </button>
                <div
                  className="flex items-center gap-3 min-w-0 cursor-pointer"
                  data-testid="btn-mobile-open-details"
                  onClick={() => {
                    queryClient.invalidateQueries({ queryKey: ["chat", "presence"] });
                    queryClient.invalidateQueries({ queryKey: ["chat", "participant"] });
                    setShowInfo(true);
                    setMobilePane("details");
                  }}
                >
                  <Avatar className="size-10 flex-shrink-0 shadow-2xs">
                    {(activeThreadType === "direct"
                      ? participantProfile?.avatarUrl || activeContact?.avatarUrl
                      : activeGroup?.avatarUrl) ? (
                      <AvatarImage
                        src={
                          (activeThreadType === "direct"
                            ? participantProfile?.avatarUrl || activeContact?.avatarUrl
                            : activeGroup?.avatarUrl) || ""
                        }
                        alt={activeThreadTitle}
                        className="object-cover"
                      />
                    ) : null}
                    <AvatarFallback className={cn("font-bold text-xs", getAvatarColor(activeThreadTitle))}>
                      {getTwoLetterInitials(activeThreadTitle)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-bold text-sm text-foreground truncate mb-0">
                        {activeThreadType === "group" && activeGroup?.name ? activeGroup.name : activeThreadTitle}
                      </h3>
                      {activeThreadType === "direct" &&
                        isUserOnline(
                          activeTargetUserId,
                          (participantProfile as any)?.userId,
                          (participantProfile as any)?.id,
                          activeContact?.userId,
                          activeContact?.id
                        ) && (
                          <span
                            className="size-2 rounded-full bg-lime-400 shrink-0"
                            title="Online"
                          />
                        )}
                      {activeConversationItem?.isBlocked && (
                        <Badge variant="destructive" className="text-[10px] h-4 px-1.5">
                          Blocked
                        </Badge>
                      )}
                      {activeConversationItem?.isRestricted && (
                        <Badge variant="outline" className="text-[10px] h-4 px-1.5 border-amber-400 text-amber-600">
                          Restricted
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate mb-0">
                      {activeThreadType === "direct"
                        ? participantProfile?.designation ||
                          activeContact?.designation ||
                          (isUserOnline(
                            activeTargetUserId,
                            (participantProfile as any)?.userId,
                            (participantProfile as any)?.id,
                            activeContact?.userId,
                            activeContact?.id
                          )
                            ? "Online"
                            : "Offline")
                        : `${activeGroup?.memberCount || 0} members`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Search in Conversation Button */}
                <button
                  type="button"
                  data-testid="btn-in-thread-search"
                  onClick={() => setInThreadSearchOpen((prev) => !prev)}
                  className={cn(
                    "size-9 rounded-xl border border-border/70 inline-flex items-center justify-center transition-colors cursor-pointer",
                    inThreadSearchOpen
                      ? "bg-muted text-foreground border-border"
                      : "bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70"
                  )}
                  title="Search in Conversation"
                  aria-label="Search in Conversation"
                >
                  <Search className="size-4" />
                </button>

                {activeThreadType === "direct" && (
                  <>
                    <button
                      type="button"
                      data-testid="btn-header-audio-call"
                      disabled={Boolean(activeConversationItem?.isBlocked)}
                      onClick={() =>
                        handleInitiateCall(
                          "audio",
                          activeTargetUserId,
                          activeThreadTitle,
                          participantProfile?.phone || activeContact?.phone || "",
                          participantProfile?.email || activeContact?.email || ""
                        )
                      }
                      className="size-9 rounded-xl border border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      title="Audio Call (WebRTC)"
                      aria-label="Audio Call"
                    >
                      <Phone className="size-4" />
                    </button>
                    <button
                      type="button"
                      data-testid="btn-header-video-call"
                      disabled={Boolean(activeConversationItem?.isBlocked)}
                      onClick={() =>
                        handleInitiateCall(
                          "video",
                          activeTargetUserId,
                          activeThreadTitle,
                          participantProfile?.phone || activeContact?.phone || "",
                          participantProfile?.email || activeContact?.email || ""
                        )
                      }
                      className="size-9 rounded-xl border border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      title="Video Call (WebRTC)"
                      aria-label="Video Call"
                    >
                      <Video className="size-4" />
                    </button>
                  </>
                )}

                {activeThreadType === "group" && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStartGroupMeeting("audio")}
                      className="size-9 rounded-xl border border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70 inline-flex items-center justify-center transition-colors cursor-pointer"
                      title="Start Group Audio Meeting"
                      data-testid="btn-start-group-audio"
                    >
                      <Phone className="size-4 text-primary" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartGroupMeeting("video")}
                      className="size-9 rounded-xl border border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70 inline-flex items-center justify-center transition-colors cursor-pointer"
                      title="Start Group Video Meeting"
                      data-testid="btn-start-group-video"
                    >
                      <Video className="size-4 text-primary" />
                    </button>
                  </>
                )}

                {/* Thread Action Popover Menu (Image 3: Mute Notifications, Restrict, Pin, Block User, Report User, Details) */}
                <ThreadActionsPopover
                  threadId={activeThreadId}
                  threadTitle={activeGroup?.name || activeThreadTitle}
                  threadType={activeThreadType}
                  targetUserId={activeTargetUserId || undefined}
                  isMuted={Boolean(activeConversationItem?.isMuted)}
                  isRestricted={Boolean(activeConversationItem?.isRestricted)}
                  isPinned={Boolean(activeConversationItem?.isPinned)}
                  isBlocked={Boolean(activeConversationItem?.isBlocked)}
                  isArchived={Boolean(activeConversationItem?.isArchived)}
                  disappearingTtlSeconds={activeConversationItem?.disappearingTtlSeconds || 0}
                  onToggleMute={(nextMuted) =>
                    updateConversationPreferenceMutation.mutate({
                      threadId: activeThreadId,
                      isMuted: nextMuted,
                    })
                  }
                  onToggleRestrict={(nextRestricted) =>
                    updateConversationPreferenceMutation.mutate({
                      threadId: activeThreadId,
                      isRestricted: nextRestricted,
                    })
                  }
                  onTogglePin={() => togglePinConversationMutation.mutate(activeThreadId)}
                  onToggleArchive={() =>
                    updateConversationPreferenceMutation.mutate({
                      threadId: activeThreadId,
                      isArchived: !activeConversationItem?.isArchived,
                    })
                  }
                  onOpenDisappearing={() => setDisappearOpen(true)}
                  onOpenStarred={() => setStarredOpen(true)}
                  onExportExcel={() => downloadChatExport(activeThreadId, "xlsx")}
                  onBlockUser={handleBlockUser}
                  onReportUser={handleReportUser}
                  onOpenDetails={() => {
                    queryClient.invalidateQueries({ queryKey: ["chat", "presence"] });
                    queryClient.invalidateQueries({ queryKey: ["chat", "participant"] });
                    if (typeof window !== "undefined" && window.innerWidth < 1280) {
                      setShowInfo(true);
                      setMobilePane((prev) => (prev === "details" ? "chat" : "details"));
                    } else {
                      setShowInfo((prev) => !prev);
                    }
                  }}
                />
              </div>
            </div>

            {/* Mobile & Desktop Device Outside-App Push Notification Enablement Banner (Issue 5) */}
            {!notifBannerDismissed &&
              incomingCallCtx &&
              incomingCallCtx.isPushSupported &&
              incomingCallCtx.pushPermission === "default" && (
                <div
                  data-testid="mobile-push-enable-banner"
                  className="px-3.5 py-2 bg-primary/10 border-b border-primary/25 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Bell className="size-3.5 text-primary shrink-0" />
                    <span className="truncate text-foreground font-medium">
                      Turn on device notifications to receive calls & messages outside the app
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      data-testid="btn-enable-device-push"
                      onClick={(e) => {
                        incomingCallCtx.enablePushNotifications(e);
                      }}
                      className="h-6 px-2.5 text-[11px] bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                      Enable
                    </Button>
                    <button
                      type="button"
                      onClick={() => setNotifBannerDismissed(true)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground"
                      aria-label="Dismiss notification prompt"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
              )}

            {/* In-Thread Search Bar matching Image 2 (Search + Match Count + Clear + Prev/Next Match) */}
            {inThreadSearchOpen && (
              <div
                data-testid="in-thread-search-bar"
                className="px-5 py-2.5 bg-card border-b border-border/70 flex items-center gap-2.5 shrink-0"
              >
                <Search className="size-4 text-muted-foreground shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={inThreadSearchQuery}
                  onChange={(e) => setInThreadSearchQuery(e.target.value)}
                  placeholder="Search"
                  className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none min-w-0"
                />
                {inThreadSearchQuery && (
                  <span className="text-[11px] text-muted-foreground whitespace-nowrap font-mono">
                    {inThreadMatchingIds.length > 0
                      ? `${Math.min(inThreadMatchIdx + 1, inThreadMatchingIds.length)} / ${inThreadMatchingIds.length}`
                      : "0 matches"}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (inThreadSearchQuery) {
                      setInThreadSearchQuery("");
                    } else {
                      setInThreadSearchOpen(false);
                    }
                  }}
                  className="size-7 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <X className="size-3.5" />
                </button>
                <button
                  type="button"
                  disabled={inThreadMatchingIds.length === 0}
                  onClick={() =>
                    setInThreadMatchIdx((idx) =>
                      idx <= 0 ? Math.max(0, inThreadMatchingIds.length - 1) : idx - 1
                    )
                  }
                  className="size-7 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer"
                  title="Previous match"
                  aria-label="Previous match"
                >
                  <ChevronUp className="size-4" />
                </button>
                <button
                  type="button"
                  disabled={inThreadMatchingIds.length === 0}
                  onClick={() =>
                    setInThreadMatchIdx((idx) =>
                      idx >= inThreadMatchingIds.length - 1 ? 0 : idx + 1
                    )
                  }
                  className="size-7 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer"
                  title="Next match"
                  aria-label="Next match"
                >
                  <ChevronDown className="size-4" />
                </button>
              </div>
            )}

            {/* Pinned Messages Banner */}
            {pinnedMessages.length > 0 && (
              <div className="px-4 py-1.5 bg-primary/10 dark:bg-primary/40 border-b border-primary/30 dark:border-primary/40 flex items-center justify-between text-xs text-primary dark:text-primary">
                <div className="flex items-center gap-2 truncate">
                  <Pin className="size-3.5 text-primary flex-shrink-0" />
                  <span className="font-semibold">Pinned:</span>
                  <span className="truncate">{pinnedMessages[0].content}</span>
                  {pinnedMessages.length > 1 && (
                    <Badge variant="outline" className="text-[10px] h-4 px-1">
                      +{pinnedMessages.length - 1} more
                    </Badge>
                  )}
                </div>
                <button
                  onClick={() => handleTogglePin(pinnedMessages[0].id)}
                  className="text-[11px] text-muted-foreground hover:text-foreground underline ml-2"
                >
                  Unpin
                </button>
              </div>
            )}

            {/* Messages Feed with Drag-and-Drop Area & Soft Reference Canvas */}
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className={cn(
                "flex-1 overflow-y-auto px-5 py-4 space-y-4 relative bg-slate-50/75 dark:bg-muted/20",
                isDraggingOver && "bg-primary/10 dark:bg-primary/20"
              )}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsDraggingOver(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOver(false);
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  handleFilesSelected(e.dataTransfer.files);
                }
              }}
            >
              {/* Infinite Scroll: Loading older messages spinner */}
              {isLoadingOlder && (
                <div className="flex items-center justify-center py-2 text-xs text-muted-foreground gap-2">
                  <RefreshCw className="size-4 animate-spin text-primary" />
                  <span>Loading older messages...</span>
                </div>
              )}

              {/* Drag overlay notice */}
              {isDraggingOver && (
                <div className="absolute inset-0 bg-background/85 backdrop-blur-sm z-20 flex items-center justify-center p-6 rounded-lg pointer-events-none">
                  <div className="w-full max-w-md">
                    <AnimatedFileUpload
                      variant="compact"
                      title="Drop files to attach"
                      subtitle="Documents, images, videos & PDF · Max 30 MB"
                      hintTitle="Release files to upload to this conversation"
                      badgeLabel="Chat Dropzone"
                      multiple={true}
                      maxSizeBytes={30 * 1024 * 1024}
                      showQueue={false}
                      showPill={false}
                    />
                  </div>
                </div>
              )}

              {isMessagesLoading ? (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground space-y-2 flex-col">
                  <RefreshCw className="size-6 animate-spin text-primary" />
                  <p>Loading messages...</p>
                </div>
              ) : isMessagesError ? (
                <div className="h-full flex items-center justify-center text-xs text-destructive space-y-2 flex-col">
                  <AlertCircle className="size-6" />
                  <p>Failed to load conversation history.</p>
                  <Button variant="outline" size="sm" onClick={() => refetchMessages()}>
                    Retry
                  </Button>
                </div>
              ) : allMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground space-y-2 flex-col">
                  <MessageSquare className="size-10 text-muted-foreground/30" />
                  <p className="font-semibold text-foreground">No messages in this thread yet</p>
                  <p className="text-[11px]">Send a message below or attach a file to start collaborating.</p>
                </div>
              ) : (
                allMessages.map((msg, index) => {
                  const isSent = msg.senderId === currentUserId || msg.types === "sent";
                  const isAuthor = msg.senderId === currentUserId;

                  // Render date separator once per transition
                  const currentDateLabel = getDateGroupLabel(msg.createdAt);
                  const prevDateLabel = index > 0 ? getDateGroupLabel(allMessages[index - 1].createdAt) : null;
                  const showDateSeparator = index === 0 || currentDateLabel !== prevDateLabel;

                  return (
                    <React.Fragment key={msg.id || msg.clientTempId || index}>
                      {showDateSeparator && (
                        <div className="flex items-center justify-center my-4">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {formatDateTimeDivider(msg.createdAt)}
                          </span>
                        </div>
                      )}

                      {/* In-Thread Call Event Card (Image 1 & 5: Coral-Red Interactive Call Back Card) */}
                      {msg.isSystemEvent && msg.eventType === "call_event" ? (
                        <div
                          data-message-id={msg.id || msg.clientTempId}
                          className={cn(
                            "flex w-full my-1",
                            msg.eventMetadata?.callerId === currentUserId
                              ? "justify-end"
                              : "justify-start"
                          )}
                        >
                          <button
                            type="button"
                            data-testid="chat-call-event-card"
                            disabled={activeThreadType !== "direct" || !activeTargetUserId || Boolean(activeConversationItem?.isBlocked)}
                            onClick={() => {
                              if (activeThreadType === "direct" && activeTargetUserId) {
                                const cType = msg.eventMetadata?.callType === "video" ? "video" : "audio";
                                void handleInitiateCall(
                                  cType,
                                  activeTargetUserId,
                                  activeThreadTitle,
                                  participantProfile?.phone || activeContact?.phone || "",
                                  participantProfile?.email || activeContact?.email || ""
                                );
                              }
                            }}
                            title="Click to call back"
                            className="rounded-2xl bg-card hover:bg-muted/30 border border-border/70 shadow-2xs px-3.5 py-2.5 flex items-center gap-3 min-w-[240px] max-w-xs text-left transition-colors cursor-pointer disabled:cursor-default"
                          >
                            <div className="size-10 rounded-xl bg-[#FF5A5F] text-white flex items-center justify-center shrink-0 shadow-xs">
                              {msg.eventMetadata?.status === "missed" ||
                              msg.eventMetadata?.status === "cancelled" ||
                              msg.eventMetadata?.status === "rejected" ? (
                                <PhoneMissed className="size-4.5" />
                              ) : (
                                <PhoneIncoming className="size-4.5" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-foreground truncate">
                                  {msg.eventMetadata?.callerId === currentUserId
                                    ? msg.eventMetadata?.callType === "video"
                                      ? "Outgoing Video Call"
                                      : "Outgoing Call"
                                    : msg.eventMetadata?.callType === "video"
                                    ? "Incoming Video Call"
                                    : "Incoming Call"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 mt-0.5">
                                <span className="text-[11px] text-muted-foreground truncate">
                                  {msg.eventMetadata?.status === "missed" ||
                                  msg.eventMetadata?.status === "cancelled"
                                    ? "Missed"
                                    : msg.eventMetadata?.status === "rejected" ||
                                      msg.eventMetadata?.status === "declined"
                                    ? "Declined"
                                    : msg.eventMetadata?.durationSeconds > 0
                                    ? `Ended · ${formatDuration(msg.eventMetadata.durationSeconds)}`
                                    : "Call Ended"}
                                </span>
                                <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                                  {msg.time}
                                </span>
                              </div>
                            </div>
                          </button>
                        </div>
                      ) : msg.isSystemEvent ? (
                        <div className="flex items-center justify-center my-2 w-full">
                          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-card text-muted-foreground text-[11px] max-w-md text-center border border-border/60 shadow-2xs">
                            <InfoIcon className="size-3 flex-shrink-0 text-primary" />
                            <span>{msg.content}</span>
                            {msg.time && (
                              <span className="text-[10px] opacity-75 font-mono">({msg.time})</span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div
                          data-message-id={msg.id || msg.clientTempId}
                          className={cn(
                            "group flex items-end gap-2.5 max-w-[85%]",
                            isSent ? "ml-auto flex-row-reverse" : "mr-auto"
                          )}
                        >
                          {!isSent && (
                            <Avatar className="size-7 flex-shrink-0 shadow-2xs mb-0.5">
                              {msg.senderAvatar ? (
                                <AvatarImage
                                  src={msg.senderAvatar}
                                  alt={msg.senderName || "User"}
                                  className="object-cover"
                                />
                              ) : null}
                              <AvatarFallback
                                className={cn(
                                  "text-foreground font-bold text-[10px]",
                                  getAvatarColor(msg.senderName)
                                )}
                              >
                                {(msg.senderName || "U").charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          )}

                          <div className="space-y-1 relative">
                            {/* In group chats, display sender display name above incoming bubble */}
                            {!isSent && activeThreadType === "group" && (
                              <p className="text-[11px] font-semibold text-primary dark:text-primary pl-1 select-none">
                                {msg.senderName}
                              </p>
                            )}

                            {/* Forwarded message indicator */}
                            {msg.isForwarded && (
                              <div className="flex items-center gap-1 text-[10px] italic text-muted-foreground/80 mb-0.5 select-none pl-0.5">
                                <Share2 className="size-3 flex-shrink-0 text-primary" />
                                <span>Forwarded{msg.forwardedFromSender ? ` from ${cleanPersonName(msg.forwardedFromSender)}` : ""}</span>
                              </div>
                            )}

                            {/* Reply reference preview */}
                        {msg.replyTo && (
                          <div className="text-[10px] text-muted-foreground border-l-2 border-primary/30 pl-2 py-0.5 mb-1 bg-muted/40 rounded-r">
                            <span className="font-semibold">{msg.replyTo.senderName}: </span>
                            <span className="truncate">{msg.replyTo.content}</span>
                          </div>
                        )}

                        {/* Main Message Bubble (Clean White Elevated Cards matching Reference Images) */}
                        <div
                          onContextMenu={(e) => handleContextMenu(e, msg)}
                          onTouchStart={(e) => handleTouchStart(e, msg)}
                          onTouchEnd={(e) => handleTouchEnd(e, msg)}
                          className={cn(
                            "px-4 py-3 rounded-2xl text-xs leading-relaxed break-words shadow-2xs relative select-text transition-all",
                            msg.isDeletedForEveryone
                              ? "bg-muted/50 text-muted-foreground border border-dashed border-border italic"
                              : "bg-card text-foreground border border-border/70",
                            activeSearchMatchId === msg.id &&
                              "ring-2 ring-amber-400 border-amber-400 bg-amber-50/40 dark:bg-amber-950/20",
                            inThreadMatchingIds.includes(msg.id) &&
                              activeSearchMatchId !== msg.id &&
                              "ring-1 ring-amber-300/60"
                          )}
                        >
                          {msg.isDeletedForEveryone ? (
                            <div className="flex items-center gap-1.5 select-none text-muted-foreground py-0.5">
                              <Ban className="size-3.5 text-muted-foreground/80 shrink-0" />
                              <span>This message was deleted</span>
                            </div>
                          ) : (
                            <>
                              {/* Message Content or Interactive Google Maps Card */}
                              {(() => {
                                const parsedLocation = parseLocationFromMessage(msg);
                                if (parsedLocation) {
                                  return <LocationMessageCard location={parsedLocation} />;
                                }
                                return msg.content;
                              })()}

                              {/* URL Previews */}
                              {msg.urlPreviews && msg.urlPreviews.length > 0 && (
                                <div className="mt-2 space-y-1.5">
                                  {msg.urlPreviews.map((preview, idx) => (
                                    <a
                                      key={idx}
                                      href={sanitizeSafeHref(preview.url, false)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="block p-2 rounded bg-card text-foreground border border-border/70 hover:bg-muted/60 transition-colors"
                                    >
                                      {preview.image && (
                                        <img
                                          src={preview.image}
                                          alt={preview.title || "Preview"}
                                          className="w-full h-28 object-cover rounded mb-1.5"
                                        />
                                      )}
                                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground mb-0.5">
                                        <ExternalLink className="size-3" />
                                        <span>{preview.siteName || preview.url}</span>
                                      </div>
                                      <p className="font-semibold text-xs line-clamp-1">{preview.title}</p>
                                      {preview.description && (
                                        <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                                          {preview.description}
                                        </p>
                                      )}
                                    </a>
                                  ))}
                                </div>
                              )}

                              {/* Voice Note Player */}
                              {msg.voiceNote && (
                                <div className="mt-2">
                                  <VoiceNotePlayer voiceNote={msg.voiceNote} isSent={isSent} />
                                </div>
                              )}

                              {/* Attachments — WhatsApp-style 2x2 Media/File Grid with Per-File Delete for Me / Everyone */}
                              {msg.attachments && msg.attachments.length > 0 && (
                                <WhatsAppAttachmentsGrid
                                  messageId={msg.id}
                                  attachments={msg.attachments as any[]}
                                  deletedIndexesForMe={
                                    ((msg as any).deletedAttachmentsByUser &&
                                      currentUserId &&
                                      (msg as any).deletedAttachmentsByUser[currentUserId]) ||
                                    []
                                  }
                                  isSent={isSent}
                                  canDeleteForEveryone={Boolean(isSent)}
                                  resolveUrl={resolveChatAttachmentUrl}
                                  formatFileSize={formatFileSize}
                                  onOpenViewer={(atts, idx) =>
                                    openAttachmentViewer(atts as any[], idx)
                                  }
                                  onAttachmentsChanged={() => {
                                    queryClient.invalidateQueries({
                                      queryKey: ["chat", "messages", activeThreadId],
                                    });
                                  }}
                                />
                              )}

                              {/* Poll Card */}
                              {msg.poll && (
                                <div className="mt-2 p-3 rounded-lg bg-card text-foreground border border-border/80 space-y-2 min-w-[210px] sm:min-w-[240px]">
                                  <div className="flex items-center justify-between gap-2">
                                    <h5 className="font-semibold text-xs flex items-center gap-1.5">
                                      <BarChart2 className="size-3.5 text-primary shrink-0" />
                                      <span>{msg.poll.question}</span>
                                    </h5>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {msg.poll.isAnonymous && (
                                        <Badge variant="outline" className="text-[9px]">Anonymous</Badge>
                                      )}
                                      {msg.poll.isClosed && (
                                        <Badge variant="secondary" className="text-[9px]">Closed</Badge>
                                      )}
                                    </div>
                                  </div>

                                  {(() => {
                                    const isMulti = Boolean(msg.poll.allowMultiple || msg.poll.isMultiSelect);
                                    const isAnon = Boolean(msg.poll.isAnonymous);
                                    const allVoterIds = new Set<string>();
                                    (msg.poll.options || []).forEach((o: any) => {
                                      if (Array.isArray(o.votes)) {
                                        o.votes.forEach((v: string) => allVoterIds.add(v));
                                      }
                                    });
                                    const totalSelections = (msg.poll.options || []).reduce(
                                      (sum: number, o: any) =>
                                        sum +
                                        (typeof o.voteCount === "number"
                                          ? o.voteCount
                                          : Array.isArray(o.votes)
                                          ? o.votes.length
                                          : typeof o.votes === "number"
                                          ? o.votes
                                          : 0),
                                      0
                                    );
                                    const distinctVotersCount = isAnon
                                      ? (typeof msg.poll.totalVotes === "number" ? msg.poll.totalVotes : totalSelections)
                                      : allVoterIds.size;
                                    const denominator = isMulti ? Math.max(distinctVotersCount, 1) : Math.max(totalSelections, 1);

                                    return (
                                      <>
                                        <div className="space-y-1.5">
                                          {(msg.poll.options || []).map((opt: any) => {
                                            const optionVotes =
                                              typeof opt.voteCount === "number"
                                                ? opt.voteCount
                                                : Array.isArray(opt.votes)
                                                ? opt.votes.length
                                                : typeof opt.votes === "number"
                                                ? opt.votes
                                                : 0;
                                            const pct = (distinctVotersCount > 0 || totalSelections > 0)
                                              ? Math.round((optionVotes / denominator) * 100)
                                              : 0;
                                            const hasVoted =
                                              typeof opt.hasVoted === "boolean"
                                                ? opt.hasVoted
                                                : Array.isArray(opt.votes) && opt.votes.includes(currentUserId);

                                            return (
                                              <div
                                                key={opt.id}
                                                onClick={() => {
                                                  if (!msg.poll?.isClosed) handleVotePoll(msg.id, opt.id);
                                                }}
                                                className={cn(
                                                  "p-2 rounded border border-border/60 relative overflow-hidden transition-colors cursor-pointer select-none",
                                                  hasVoted && "border-primary/40 bg-primary/15 dark:bg-primary/20"
                                                )}
                                              >
                                                <div
                                                  className="absolute inset-y-0 left-0 bg-primary/20 dark:bg-primary/20 pointer-events-none"
                                                  style={{ width: `${Math.min(pct, 100)}%` }}
                                                />
                                                <div className="relative flex items-center justify-between text-xs gap-2">
                                                  <div className="flex items-center gap-1.5 min-w-0">
                                                    {hasVoted ? (
                                                      <CheckSquare className="size-3.5 text-primary shrink-0" />
                                                    ) : (
                                                      <Square className="size-3.5 text-muted-foreground shrink-0" />
                                                    )}
                                                    <span className="font-medium truncate">{opt.text}</span>
                                                  </div>
                                                  <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                                                    {optionVotes} ({pct}%)
                                                  </span>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>

                                        <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1 border-t border-border">
                                          <span>
                                            {isMulti
                                              ? `${distinctVotersCount} voter${distinctVotersCount === 1 ? "" : "s"} · ${totalSelections} selections`
                                              : `${totalSelections} vote${totalSelections === 1 ? "" : "s"}`}
                                          </span>
                                          {isAuthor && !msg.poll.isClosed && (
                                            <button
                                              type="button"
                                              onClick={() => handleClosePoll(msg.id)}
                                              className="text-[10px] text-destructive hover:underline cursor-pointer"
                                            >
                                              End Poll
                                            </button>
                                          )}
                                        </div>
                                      </>
                                    );
                                  })()}
                                </div>
                              )}

                              {/* Edited label & Edit History Popover */}
                              {msg.isEdited && (
                                msg.editHistory && msg.editHistory.length > 0 ? (
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <button
                                        type="button"
                                        className="text-[9px] opacity-80 hover:opacity-100 underline ml-1.5 cursor-pointer"
                                        title="View edit history"
                                      >
                                        (edited)
                                      </button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-64 p-2.5 text-xs font-sans space-y-1.5" align="end">
                                      <p className="font-semibold text-[11px] border-b border-border pb-1">Edit History</p>
                                      <div className="max-h-36 overflow-y-auto space-y-1.5">
                                        {msg.editHistory.map((h, hIdx) => (
                                          <div key={hIdx} className="p-1.5 rounded bg-muted/60 text-[11px]">
                                            <p className="text-foreground break-words">{h.content}</p>
                                            <span className="text-[9px] text-muted-foreground font-mono">
                                              {h.editedAt ? formatDateTime12hInTz(h.editedAt, tenantDefaultTimezone) : ""}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    </PopoverContent>
                                  </Popover>
                                ) : (
                                  <span className="text-[9px] opacity-75 ml-1.5">(edited)</span>
                                )
                              )}
                            </>
                          )}
                        </div>

                        {/* Reaction pills */}
                        {(() => {
                          const pills = normalizeReactions(msg.reactions, currentUserId);
                          if (pills.length === 0) return null;
                          return (
                            <div
                              className={cn(
                                "flex flex-wrap gap-1 -mt-2 relative z-10",
                                isSent ? "justify-end pr-2" : "justify-end pr-2"
                              )}
                            >
                              {pills.map(({ emoji, count, hasReacted, users }) => (
                                <Popover key={emoji}>
                                  <PopoverTrigger asChild>
                                    <button
                                      type="button"
                                      data-testid={`reaction-pill-${emoji}`}
                                      className={cn(
                                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border shadow-xs transition-colors cursor-pointer",
                                        hasReacted
                                          ? "bg-card text-foreground border-amber-400/60"
                                          : "bg-card hover:bg-muted border-border text-foreground"
                                      )}
                                      title="Click to view who reacted"
                                    >
                                      <span>{emoji}</span>
                                      <span className="font-semibold">{count}</span>
                                    </button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-56 p-2 text-xs font-sans shadow-lg" align="start">
                                    <div className="font-semibold text-xs border-b border-border pb-1.5 mb-1.5 flex items-center justify-between">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-base">{emoji}</span>
                                        <span>{count} {count === 1 ? "reaction" : "reactions"}</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleAddReaction(msg.id, emoji)}
                                        className="text-[11px] text-primary hover:underline cursor-pointer font-medium"
                                      >
                                        {hasReacted ? "Remove" : "React"}
                                      </button>
                                    </div>
                                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                                      {users && users.length > 0 ? (
                                        users.map((u) => {
                                          const isMe = u.userId === currentUserId;
                                          return (
                                            <div key={u.userId} className="flex items-center gap-2 py-0.5">
                                              <Avatar className="size-5">
                                                <AvatarImage src={u.avatarUrl || undefined} />
                                                <AvatarFallback className="text-[9px] bg-primary/10 text-primary font-bold">
                                                  {(u.fullName || "U").slice(0, 2).toUpperCase()}
                                                </AvatarFallback>
                                              </Avatar>
                                              <span className="truncate flex-1 text-xs">
                                                {u.fullName} {isMe && <span className="text-muted-foreground font-normal">(You)</span>}
                                              </span>
                                            </div>
                                          );
                                        })
                                      ) : (
                                        <div className="text-muted-foreground text-[11px] py-1">
                                          {hasReacted ? "You reacted" : `${count} person(s)`}
                                        </div>
                                      )}
                                    </div>
                                  </PopoverContent>
                                </Popover>
                              ))}
                            </div>
                          );
                        })()}

                        {/* Time & Delivery Status Indicator */}
                        <div
                          className={cn(
                            "text-[10px] text-muted-foreground flex items-center gap-1",
                            isSent ? "justify-end" : "justify-start"
                          )}
                        >
                          {msg.isPinned && <Pin className="size-3 text-primary" />}
                          <span>{msg.time}</span>
                          {isSent && (
                            <>
                              {msg.status === "failed" ? (
                                <span className="inline-flex items-center gap-1 text-destructive font-medium">
                                  <span>Failed</span>
                                  <button
                                    type="button"
                                    onClick={() => retryFailedMessage(msg)}
                                    className="underline hover:text-destructive/80 cursor-pointer"
                                  >
                                    Retry
                                  </button>
                                </span>
                              ) : msg.status === "pending" ? (
                                <Clock className="size-3 text-muted-foreground animate-spin" />
                              ) : msg.deliveryStatus === "seen" || msg.status === "read" ? (
                                activeThreadType === "group" && msg.seenBy && msg.seenBy.length > 0 ? (
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <button
                                        type="button"
                                        className="inline-flex items-center gap-0.5 text-primary hover:underline cursor-pointer"
                                        title="View seen roster"
                                      >
                                        <CheckCheck className="size-3.5 text-primary dark:text-primary" />
                                        <span>Seen ({msg.seenBy.length})</span>
                                      </button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-48 p-2 text-xs font-sans" align="end">
                                      <p className="font-semibold text-[11px] border-b border-border pb-1 mb-1">
                                        Seen by {msg.seenBy.length}
                                      </p>
                                      <div className="max-h-32 overflow-y-auto space-y-1">
                                        {msg.seenBy.map((s) => (
                                          <div key={s.userId} className="flex items-center justify-between text-[11px]">
                                            <span className="truncate font-medium">{s.name}</span>
                                            {s.readAt && (
                                              <span className="text-[9px] text-muted-foreground font-mono ml-1">
                                                {formatTime12hInTz(s.readAt, tenantDefaultTimezone)}
                                              </span>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    </PopoverContent>
                                  </Popover>
                                ) : (
                                  <span title="Seen"><CheckCheck className="size-3.5 text-primary dark:text-primary" /></span>
                                )
                              ) : msg.deliveryStatus === "delivered" || msg.status === "delivered" ? (
                                <span title="Delivered"><CheckCheck className="size-3.5 text-muted-foreground" /></span>
                              ) : (
                                <span title="Sent"><Check className="size-3.5 text-muted-foreground" /></span>
                              )}
                            </>
                          )}
                        </div>

                        {/* Message Action Context Menu (Hover or Click — inside bubble bounds to prevent mobile overflow) */}
                        {!msg.isDeletedForEveryone && (
                          <div
                            className={cn(
                              "absolute -top-8 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity flex items-center gap-0.5 bg-card/95 backdrop-blur-xs border border-border rounded-lg shadow-sm px-1 py-0.5 z-20",
                              isSent ? "right-0" : "left-0",
                              reactionPickerMessageId === msg.id && "opacity-100 pointer-events-auto"
                            )}
                          >
                            {/* Quick Emoji Reaction */}
                            <button
                              onClick={() => handleAddReaction(msg.id, "👍")}
                              className="p-1 hover:bg-muted rounded text-xs cursor-pointer"
                              title="React Thumbs Up"
                            >
                              👍
                            </button>
                            <button
                              onClick={() => handleAddReaction(msg.id, "❤️")}
                              className="p-1 hover:bg-muted rounded text-xs cursor-pointer"
                              title="React Heart"
                            >
                              ❤️
                            </button>

                            {/* Add Reaction Picker */}
                            <Popover
                              open={reactionPickerMessageId === msg.id}
                              onOpenChange={(open) => setReactionPickerMessageId(open ? msg.id : null)}
                            >
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground cursor-pointer"
                                  title="Add reaction"
                                >
                                  <SmilePlus className="size-3.5" />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent
                                side="top"
                                align={isSent ? "end" : "start"}
                                className="p-0 border-none bg-transparent shadow-none w-auto z-50"
                              >
                                <EmojiPicker
                                  onSelectEmoji={(emoji) => {
                                    handleAddReaction(msg.id, emoji);
                                    setReactionPickerMessageId(null);
                                  }}
                                  onClose={() => setReactionPickerMessageId(null)}
                                />
                              </PopoverContent>
                            </Popover>

                            {/* Reply */}
                            <button
                              onClick={() => setReplyingToMessage(msg)}
                              className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground"
                              title="Reply"
                            >
                              <CornerUpLeft className="size-3.5" />
                            </button>

                            {/* Star */}
                            <button
                              type="button"
                              onClick={() => handleToggleStar(msg.id)}
                              className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-amber-500 cursor-pointer"
                              title="Star message"
                            >
                              <Star className="size-3.5" />
                            </button>

                            {/* Pin */}
                            <button
                              type="button"
                              onClick={() => handleTogglePin(msg.id)}
                              className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground cursor-pointer"
                              title={msg.isPinned ? "Unpin message" : "Pin message"}
                            >
                              <Pin className="size-3.5" />
                            </button>

                            {/* Dropdown for More Actions */}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                  <MoreVertical className="size-3.5" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align={isSent ? "start" : "end"}
                                className="w-48 p-1.5 rounded-2xl border border-border/80 bg-card text-card-foreground shadow-xl font-sans text-xs"
                              >
                                <DropdownMenuItem
                                  className="rounded-xl px-2.5 py-2 gap-2 text-xs font-sans cursor-pointer"
                                  onClick={() => handleToggleStar(msg.id)}
                                >
                                  <Star className="size-3.5 text-amber-500" /> Star Message
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="rounded-xl px-2.5 py-2 gap-2 text-xs font-sans cursor-pointer"
                                  onClick={() => {
                                    setForwardMessage(msg);
                                    setForwardTargetThreadId(activeThreadId);
                                  }}
                                >
                                  <Share2 className="size-3.5" /> Forward
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="rounded-xl px-2.5 py-2 gap-2 text-xs font-sans cursor-pointer"
                                  onClick={() => {
                                    navigator.clipboard.writeText(msg.content);
                                    toast.success("Copied to clipboard");
                                  }}
                                >
                                  <Copy className="size-3.5" /> Copy Message
                                </DropdownMenuItem>

                                {isAuthor && (
                                  <DropdownMenuItem
                                    className="rounded-xl px-2.5 py-2 gap-2 text-xs font-sans cursor-pointer"
                                    onClick={() => {
                                      setEditingMessage(msg);
                                      setEditingContent(msg.content);
                                    }}
                                  >
                                    <Edit3 className="size-3.5" /> Edit Message
                                  </DropdownMenuItem>
                                )}

                                <DropdownMenuSeparator className="my-1" />
                                <DropdownMenuItem
                                  onClick={() => handleDeleteMessage(msg.id, "me")}
                                  className="rounded-xl px-2.5 py-2 gap-2 text-xs font-sans text-destructive focus:text-destructive cursor-pointer"
                                >
                                  <Trash2 className="size-3.5" /> Delete for Me
                                </DropdownMenuItem>
                                {isAuthor && (
                                  <DropdownMenuItem
                                    onClick={() => handleDeleteMessage(msg.id, "everyone")}
                                    className="rounded-xl px-2.5 py-2 gap-2 text-xs font-sans text-destructive focus:text-destructive cursor-pointer"
                                  >
                                    <Trash2 className="size-3.5" /> Delete for Everyone
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </React.Fragment>
                );
              })
              )}

              {isUserTyping && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground italic">
                  <div className="size-2 rounded-full bg-primary animate-ping" />
                  <span>Someone is typing...</span>
                </div>
              )}

              {showScrollBottom && (
                <button
                  type="button"
                  onClick={() => scrollToBottom(true)}
                  className="sticky bottom-4 ml-auto mr-2 flex items-center justify-center size-9 rounded-full bg-card border border-border shadow-lg hover:bg-muted text-foreground transition-all duration-200 cursor-pointer z-30"
                  title="Scroll to bottom"
                  data-testid="scroll-to-bottom-btn"
                >
                  <ArrowDown className="size-4 text-primary dark:text-primary" />
                  {unreadBelowCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                      {unreadBelowCount}
                    </span>
                  )}
                </button>
              )}

              <div ref={messagesEndRef} />

              {/* Floating Context Action Menu (Desktop Right-Click & Mobile Long-Press) */}
              {contextMenuMessage && contextMenuPos && (
                <div
                  className="fixed inset-0 z-50 bg-transparent"
                  onClick={() => {
                    setContextMenuMessage(null);
                    setContextMenuPos(null);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenuMessage(null);
                    setContextMenuPos(null);
                  }}
                >
                  <div
                    data-testid="message-context-menu"
                    style={{
                      top: Math.max(12, Math.min(contextMenuPos.y, typeof window !== "undefined" ? window.innerHeight - 350 : 400)),
                      left: Math.max(12, Math.min(contextMenuPos.x, typeof window !== "undefined" ? window.innerWidth - 230 : 400)),
                    }}
                    className="absolute w-52 rounded-2xl border border-border/80 bg-card text-card-foreground shadow-xl p-1.5 font-sans text-xs z-50 animate-in fade-in-0 zoom-in-95 duration-100"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between px-2.5 py-2 border-b border-border/60 mb-1">
                      <span className="text-xs font-semibold text-foreground">Message Actions</span>
                      <button
                        type="button"
                        onClick={() => {
                          setContextMenuMessage(null);
                          setContextMenuPos(null);
                        }}
                        className="text-muted-foreground hover:text-foreground rounded-md p-0.5 cursor-pointer"
                        aria-label="Close context menu"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingToMessage(contextMenuMessage);
                        setContextMenuMessage(null);
                        setContextMenuPos(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-muted/70 rounded-xl text-left text-foreground font-medium transition-colors cursor-pointer"
                    >
                      <CornerUpLeft className="size-3.5 text-muted-foreground" />
                      <span>Reply</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleToggleStar(contextMenuMessage.id);
                        setContextMenuMessage(null);
                        setContextMenuPos(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-muted/70 rounded-xl text-left text-foreground font-medium transition-colors cursor-pointer"
                    >
                      <Star className="size-3.5 text-amber-500" />
                      <span>Star Message</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleTogglePin(contextMenuMessage.id);
                        setContextMenuMessage(null);
                        setContextMenuPos(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-muted/70 rounded-xl text-left text-foreground font-medium transition-colors cursor-pointer"
                    >
                      <Pin className="size-3.5 text-muted-foreground" />
                      <span>{contextMenuMessage.isPinned ? "Unpin Message" : "Pin Message"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForwardMessage(contextMenuMessage);
                        setForwardTargetThreadId(activeThreadId);
                        setContextMenuMessage(null);
                        setContextMenuPos(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-muted/70 rounded-xl text-left text-foreground font-medium transition-colors cursor-pointer"
                    >
                      <Share2 className="size-3.5 text-muted-foreground" />
                      <span>Forward</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(contextMenuMessage.content);
                        toast.success("Copied to clipboard");
                        setContextMenuMessage(null);
                        setContextMenuPos(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-muted/70 rounded-xl text-left text-foreground font-medium transition-colors cursor-pointer"
                    >
                      <Copy className="size-3.5 text-muted-foreground" />
                      <span>Copy Message</span>
                    </button>
                    {(contextMenuMessage.senderId === currentUserId ||
                      (currentUser as any)?.id === contextMenuMessage.senderId) &&
                      !contextMenuMessage.isDeletedForEveryone && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMessage(contextMenuMessage);
                            setEditingContent(contextMenuMessage.content);
                            setContextMenuMessage(null);
                            setContextMenuPos(null);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-muted/70 rounded-xl text-left text-foreground font-medium transition-colors cursor-pointer"
                        >
                          <Edit3 className="size-3.5 text-muted-foreground" />
                          <span>Edit Message</span>
                        </button>
                      )}
                    <div className="border-t border-border/60 my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        handleDeleteMessage(contextMenuMessage.id, "me");
                        setContextMenuMessage(null);
                        setContextMenuPos(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-destructive/10 text-destructive rounded-xl text-left font-medium transition-colors cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Delete for Me</span>
                    </button>
                    {(contextMenuMessage.senderId === currentUserId ||
                      (currentUser as any)?.id === contextMenuMessage.senderId) &&
                      !contextMenuMessage.isDeletedForEveryone && (
                        <button
                          type="button"
                          onClick={() => {
                            handleDeleteMessage(contextMenuMessage.id, "everyone");
                            setContextMenuMessage(null);
                            setContextMenuPos(null);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-destructive/10 text-destructive rounded-xl text-left font-medium transition-colors cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                          <span>Delete for Everyone</span>
                        </button>
                      )}
                  </div>
                </div>
              )}
            </div>

            {/* Replying To Banner */}
            {replyingToMessage && (
              <div className="px-4 py-2 bg-muted/60 border-t border-border flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <CornerUpLeft className="size-4 text-primary flex-shrink-0" />
                  <div className="truncate">
                    <span className="font-semibold text-foreground">
                      Replying to {replyingToMessage.senderName}:{" "}
                    </span>
                    <span className="text-muted-foreground truncate">{replyingToMessage.content}</span>
                  </div>
                </div>
                <Button aria-label="Close"
                  size="icon"
                  variant="ghost"
                  className="size-6"
                  onClick={() => setReplyingToMessage(null)}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            )}

            {/* Rich Composer Attachment Preview Strip */}
            {composerAttachments.length > 0 && (
              <div className="p-3 bg-muted/40 border-t border-border flex items-center gap-3 overflow-x-auto">
                {composerAttachments.map((item, idx) => {
                  const isImage = item.mimeType?.startsWith("image/") || (item.file && item.file.type.startsWith("image/"));
                  const isVideo =
                    item.mimeType?.startsWith("video/") ||
                    (item.file && item.file.type.startsWith("video/")) ||
                    /\.(mp4|webm|mov|m4v|ogg)$/i.test(item.name);
                  const canonicalKind =
                    resolveCanonicalFileKind(item.name) ||
                    resolveCanonicalFileKind(item.mimeType || item.file?.type);
                  const ext = (item.name.split(".").pop() || "").toUpperCase();

                  return (
                    <div
                      key={item.id || idx}
                      className="group relative flex items-center gap-2.5 p-2 rounded-xl bg-card border border-border shadow-xs max-w-xs flex-shrink-0"
                    >
                      {/* Visual Preview */}
                      <div className="size-14 rounded-lg bg-muted/60 flex items-center justify-center overflow-hidden flex-shrink-0 border border-border/40 relative">
                        {isImage && item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.name}
                            className="size-full object-cover"
                          />
                        ) : isVideo && item.previewUrl ? (
                          <video
                            src={item.previewUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="size-full object-cover bg-black"
                          />
                        ) : canonicalKind ? (
                          <div className="flex flex-col items-center justify-center">
                            <CanonicalFileIcon kind={canonicalKind} className="size-7" />
                            <span className="text-[9px] font-bold mt-0.5 text-muted-foreground">
                              {ext || canonicalKind.toUpperCase()}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center justify-center text-primary">
                            <FileIcon className="size-6" />
                            <span className="text-[9px] font-bold mt-0.5">{ext || "FILE"}</span>
                          </div>
                        )}
                      </div>

                      {/* File Metadata */}
                      <div className="flex-1 min-w-0 pr-6">
                        <p className="text-xs font-semibold text-foreground truncate max-w-[130px]" title={item.name}>
                          {item.name}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-muted-foreground">
                          <span>{formatFileSize(item.size)}</span>
                          {item.mediaFile && (
                            <Badge variant="outline" className="text-[8px] h-3.5 px-1 bg-primary/10 text-primary dark:bg-primary dark:text-primary border-primary/30">
                              From Media
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Remove Control */}
                      <button
                        type="button"
                        onClick={() => removeComposerAttachment(idx)}
                        className="absolute top-1.5 right-1.5 size-5 rounded-full bg-muted/80 hover:bg-destructive hover:text-destructive-foreground flex items-center justify-center text-muted-foreground transition-colors"
                        title="Remove attachment"
                      >
                        <X className="size-3" />
                      </button>

                      {/* Replace Control (For local file) */}
                      {item.file && (
                        <label className="absolute bottom-1.5 right-1.5 size-5 rounded-full bg-muted/80 hover:bg-primary hover:text-primary-foreground flex items-center justify-center text-muted-foreground transition-colors cursor-pointer" title="Replace file">
                          <RotateCcw className="size-3" />
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) replaceComposerAttachment(idx, f);
                            }}
                          />
                        </label>
                      )}
                    </div>
                  );
                })}

                {/* Button to open Animated Dropzone Modal or add from Media Library in preview strip */}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setFileDropModalOpen(true)}
                  className="h-14 px-3 text-xs flex flex-col items-center justify-center gap-1 border-dashed border-primary/40 text-primary dark:text-primary hover:bg-primary/10 flex-shrink-0"
                >
                  <Upload className="size-4" />
                  <span className="text-[10px] font-medium">+ Drop Files</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setMediaPickerPurpose("composer");
                    setMediaPickerOpen(true);
                  }}
                  className="h-14 px-3 text-xs flex flex-col items-center justify-center gap-1 border-dashed border-primary/40 text-primary dark:text-primary hover:bg-primary/50 flex-shrink-0"
                >
                  <ImageIcon className="size-4" />
                  <span className="text-[10px] font-medium">+ Media Library</span>
                </Button>
              </div>
            )}

            {/* Message Composer / Exact WhatsApp Voice Recording Bar (Issue 3) */}
            {isRecordingVoice ? (
              <div
                data-testid="whatsapp-voice-recorder-bar"
                className="p-2.5 sm:p-3 border-t border-border bg-card flex items-center justify-between gap-2.5 sm:gap-3 animate-in fade-in"
              >
                {/* Left: WhatsApp Trash / Discard Button */}
                <button
                  type="button"
                  data-testid="btn-voice-discard"
                  onClick={cancelVoiceRecording}
                  className="size-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
                  title="Discard voice message"
                  aria-label="Discard voice message"
                >
                  <Trash2 className="size-4.5" />
                </button>

                {/* Recording Red Dot + MM:SS Live Timer */}
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={cn(
                      "size-2.5 rounded-full bg-rose-500",
                      !isVoicePaused && "animate-pulse"
                    )}
                  />
                  <span
                    data-testid="voice-record-timer"
                    className="font-mono text-xs sm:text-sm font-semibold text-foreground tabular-nums"
                  >
                    {formatDuration(voiceDuration)}
                  </span>
                </div>

                {/* Center: Live Animated 24-Bar Waveform */}
                <div className="flex-1 flex items-center justify-center gap-[2px] h-7 px-2 max-w-md overflow-hidden">
                  {voiceWaveformBars.map((barH, idx) => (
                    <span
                      key={idx}
                      style={{ height: `${isVoicePaused ? 22 : Math.max(18, barH)}%` }}
                      className={cn(
                        "flex-1 min-w-[2px] max-w-[3.5px] rounded-full transition-all duration-75",
                        isVoicePaused ? "bg-muted-foreground/40" : "bg-emerald-500"
                      )}
                    />
                  ))}
                </div>

                {/* Pause / Resume Recording */}
                <button
                  type="button"
                  data-testid="btn-voice-pause-resume"
                  onClick={togglePauseVoiceRecording}
                  className="size-8 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-500/10 border border-rose-500/30 transition-colors cursor-pointer shrink-0"
                  title={isVoicePaused ? "Resume recording" : "Pause recording"}
                  aria-label={isVoicePaused ? "Resume recording" : "Pause recording"}
                >
                  {isVoicePaused ? <Mic className="size-4" /> : <Pause className="size-4" />}
                </button>

                {/* Right: 1-Tap WhatsApp Emerald Green Send Button */}
                <button
                  type="button"
                  data-testid="btn-voice-send"
                  onClick={sendVoiceRecording}
                  className="size-10 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer shrink-0"
                  title="Send voice note"
                  aria-label="Send voice note"
                >
                  <Send className="size-4.5 ml-0.5" />
                </button>
              </div>
            ) : voicePreviewBlob && voicePreviewUrl ? (
              <div
                data-testid="whatsapp-voice-preview-bar"
                className="p-2.5 sm:p-3 border-t border-border bg-card flex items-center justify-between gap-2.5 sm:gap-3 animate-in fade-in"
              >
                <audio
                  ref={voicePreviewAudioRef}
                  src={voicePreviewUrl}
                  onEnded={() => setIsPlayingVoicePreview(false)}
                  className="hidden"
                />
                <button
                  type="button"
                  data-testid="btn-voice-discard"
                  onClick={cancelVoiceRecording}
                  className="size-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
                  title="Delete recorded voice note"
                  aria-label="Delete recorded voice note"
                >
                  <Trash2 className="size-4.5" />
                </button>
                <div className="flex-1 flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-muted/50 border border-border/60 min-w-0">
                  <button
                    type="button"
                    onClick={togglePlayVoicePreview}
                    className="flex items-center justify-center size-7 rounded-full bg-emerald-500 text-white hover:bg-emerald-600 cursor-pointer shrink-0"
                    title={isPlayingVoicePreview ? "Pause" : "Play preview"}
                  >
                    {isPlayingVoicePreview ? <Pause className="size-3.5" /> : <Play className="size-3.5 ml-0.5" />}
                  </button>
                  <div className="flex-1 flex items-center gap-[2px] h-5 overflow-hidden">
                    {WHATSAPP_WAVEFORM_HEIGHTS.slice(0, 22).map((h, i) => (
                      <span
                        key={i}
                        style={{ height: `${Math.max(24, h)}%` }}
                        className="flex-1 min-w-[2px] max-w-[3.5px] rounded-full bg-emerald-500/75"
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="btn-voice-send"
                  onClick={sendVoiceRecording}
                  className="size-10 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer shrink-0"
                  title="Send voice note"
                  aria-label="Send voice note"
                >
                  <Send className="size-4.5 ml-0.5" />
                </button>
              </div>
            ) : activeConversationItem?.isBlocked && activeThreadType === "direct" ? (
              <div
                data-testid="banner-blocked-user"
                className="mx-5 mb-4 px-4 py-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-xs flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 font-medium">
                  <ShieldBan className="size-4 shrink-0" />
                  <span>You have blocked {activeThreadTitle}. Unblock to resume messaging.</span>
                </div>
                {activeTargetUserId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleBlockUser(activeTargetUserId, false)}
                    className="h-7 text-xs shrink-0"
                  >
                    Unblock
                  </Button>
                )}
              </div>
            ) : activeThreadType === "group" &&
              activeGroup?.isAnnouncementOnly &&
              activeGroup.ownerId !== currentUserId &&
              !activeGroup.members?.some(
                (m) => m.userId === currentUserId && ["owner", "admin", "moderator"].includes(m.role)
              ) ? (
              <div
                data-testid="banner-announcement-only"
                className="mx-5 mb-4 p-3 rounded-2xl border border-border bg-muted/40 text-center text-xs text-muted-foreground flex items-center justify-center gap-2"
              >
                <LockIcon className="size-3.5 text-primary shrink-0" />
                <span>Announcement-only channel — only group admins and moderators can post messages.</span>
              </div>
            ) : (
              <div className="px-5 pb-4 pt-2 bg-slate-50/75 dark:bg-muted/20 relative">
                {/* Mentions Autocomplete Popover */}
                {mentionQuery !== null && activeThreadType === "group" && activeGroup && (
                  <div className="absolute bottom-18 left-12 bg-popover text-popover-foreground border border-border rounded-xl shadow-xl p-1 w-64 z-50 text-xs font-sans">
                    <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider border-b mb-1">
                      Mention Colleague
                    </div>
                    {activeGroup.members
                      .filter((m) =>
                        (m.name || "").toLowerCase().includes(mentionQuery.toLowerCase())
                      )
                      .slice(0, 5)
                      .map((m) => (
                        <button
                          key={m.userId}
                          type="button"
                          onClick={() => {
                            const words = messageInput.split(/\s+/);
                            words.pop();
                            const cleanName = (m.name || "Member").replace(/\s+/g, "");
                            setMessageInput([...words, `@${cleanName} `].join(" "));
                            setMentionQuery(null);
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1.5 hover:bg-muted rounded text-left transition-colors cursor-pointer"
                        >
                          <div
                            className={cn(
                              "size-5 rounded-full flex items-center justify-center font-bold text-[9px] text-foreground flex-shrink-0",
                              getAvatarColor(m.name)
                            )}
                          >
                            {(m.name || "M").charAt(0).toUpperCase()}
                          </div>
                          <span className="font-medium truncate">{m.name}</span>
                          <span className="text-[10px] text-muted-foreground capitalize ml-auto">
                            {m.role}
                          </span>
                        </button>
                      ))}
                  </div>
                )}

                {/* Floating Pill Composer Card matching Images 1 & 5 (3 Left Icons + Input + Clean Amber Send) */}
                <div
                  data-testid="chat-floating-composer"
                  className="rounded-2xl bg-card border border-border/80 shadow-xs px-3 py-1.5 flex items-center gap-1 sm:gap-1.5"
                >
                  {/* 1. Emoji Inserter */}
                  <Popover open={emojiPickerOpen} onOpenChange={setEmojiPickerOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        data-testid="btn-composer-emoji"
                        className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer shrink-0"
                        title="Insert emoji"
                        aria-label="Insert emoji"
                      >
                        <Smile className="size-4.5" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      side="top"
                      align="start"
                      className="p-0 border-none bg-transparent shadow-none w-auto z-50 mb-1"
                    >
                      <EmojiPicker
                        onSelectEmoji={(emoji) => {
                          setMessageInput((prev) => prev + ` ${emoji} `);
                          setEmojiPickerOpen(false);
                        }}
                        onClose={() => setEmojiPickerOpen(false)}
                      />
                    </PopoverContent>
                  </Popover>

                  {/* 2. Image Upload / Gallery Button */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        data-testid="btn-composer-image"
                        className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer shrink-0"
                        title="Send image or pick from gallery"
                        aria-label="Attach image"
                      >
                        <ImageIcon className="size-4.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      side="top"
                      align="start"
                      className="w-56 p-1.5 rounded-2xl border border-border/80 bg-card text-card-foreground shadow-xl font-sans text-xs"
                    >
                      <DropdownMenuItem
                        onClick={() => chatImageInputRef.current?.click()}
                        className="rounded-xl px-2.5 py-2 gap-2.5 font-sans cursor-pointer"
                      >
                        <ImageIcon className="size-3.5 text-primary" />
                        <span>Upload Photo / Image</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          setMediaPickerPurpose("composer");
                          setMediaPickerOpen(true);
                        }}
                        className="rounded-xl px-2.5 py-2 gap-2.5 font-sans cursor-pointer"
                      >
                        <FolderIcon className="size-3.5" />
                        <span>Choose from Media Library</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* 3. Attach / Paperclip Menu (Files, Voice Note, Poll) */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        data-testid="btn-composer-attach"
                        className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer shrink-0"
                        title="Attach file, voice note or poll"
                        aria-label="Attach file"
                      >
                        <Paperclip className="size-4.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      side="top"
                      align="start"
                      className="w-56 p-1.5 rounded-2xl border border-border/80 bg-card text-card-foreground shadow-xl font-sans text-xs"
                    >
                      <DropdownMenuItem
                        onClick={() => chatFileInputRef.current?.click()}
                        className="rounded-xl px-2.5 py-2 gap-2.5 font-sans cursor-pointer"
                      >
                        <Upload className="size-3.5 text-primary" />
                        <span>Upload File from Device</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        data-testid="btn-attach-dropzone"
                        onClick={() => setFileDropModalOpen(true)}
                        className="rounded-xl px-2.5 py-2 gap-2.5 font-sans cursor-pointer"
                      >
                        <Paperclip className="size-3.5 text-primary" />
                        <span>Multi-File Uploader (Dropzone)</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={startVoiceRecording}
                        className="rounded-xl px-2.5 py-2 gap-2.5 font-sans cursor-pointer"
                      >
                        <Mic className="size-3.5 text-rose-500" />
                        <span>Record Voice Note</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        data-testid="btn-attach-transcribe"
                        onClick={handleVoiceTranscribeToComposer}
                        className="rounded-xl px-2.5 py-2 gap-2.5 font-sans cursor-pointer"
                      >
                        <Mic className={cn("size-3.5 text-primary", isTranscribingVoice && "animate-pulse text-rose-500")} />
                        <span>{isTranscribingVoice ? "Listening (Dictation)..." : "Voice Transcribe (Dictate)"}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => setCreatePollOpen(true)}
                        className="rounded-xl px-2.5 py-2 gap-2.5 font-sans cursor-pointer"
                      >
                        <BarChart2 className="size-3.5 text-amber-500" />
                        <span>Create Poll</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        data-testid="btn-attach-location"
                        onClick={() => setLocationPickerOpen(true)}
                        className="rounded-xl px-2.5 py-2 gap-2.5 font-sans cursor-pointer"
                      >
                        <MapPin className="size-3.5 text-emerald-500" />
                        <span>Send Location</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <input
                    ref={chatImageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    data-testid="chat-image-input"
                    onChange={(e) => {
                      if (e.target.files) handleFilesSelected(e.target.files);
                      e.target.value = "";
                    }}
                  />

                  <input
                    ref={chatFileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    data-testid="chat-file-input"
                    onChange={(e) => {
                      if (e.target.files) handleFilesSelected(e.target.files);
                      e.target.value = "";
                    }}
                  />

                  {/* Borderless Composer Input */}
                  <Input
                    data-no-autosave="true"
                    value={messageInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMessageInput(val);
                      if (activeThreadType === "group") {
                        const lastWord = val.split(/\s+/).pop() || "";
                        if (lastWord.startsWith("@")) {
                          setMentionQuery(lastWord.slice(1));
                        } else {
                          setMentionQuery(null);
                        }
                      }
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      activeThreadType === "group"
                        ? "Send Your Message ... (@ to mention)"
                        : "Send Your Message ..."
                    }
                    className="flex-1 text-xs h-9 bg-transparent border-0 shadow-none px-2 focus-visible:ring-0 focus-visible:ring-offset-0 font-sans"
                  />

                  {/* Schedule Message Button directly inside Composer (enter text -> pick time -> send) */}
                  <button
                    type="button"
                    data-testid="btn-composer-schedule"
                    onClick={() => setScheduleMsgOpen(true)}
                    className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-muted/60 transition-colors cursor-pointer shrink-0"
                    title="Schedule Message for Later"
                    aria-label="Schedule Message"
                  >
                    <CalendarClock className="size-4" />
                  </button>

                  {/* Clean Golden Amber Send Button matching Images 1 & 5 */}
                  <button
                    type="button"
                    data-testid="btn-composer-send"
                    onClick={handleSendMessage}
                    disabled={isSending || (!messageInput.trim() && composerAttachments.length === 0)}
                    className="size-9 rounded-xl inline-flex items-center justify-center hover:bg-muted/50 cursor-pointer disabled:opacity-40 transition-transform active:scale-95 shrink-0"
                    title="Send message"
                    aria-label="Send message"
                  >
                    {isSending ? (
                      <RefreshCw className="size-4 animate-spin text-amber-500" />
                    ) : (
                      <Send className="size-4.5 fill-amber-400 text-amber-500" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-muted-foreground space-y-3">
            <MessageSquare className="size-12 text-muted-foreground/30" />
            <h3 className="font-bold text-base text-foreground">No Conversation Selected</h3>
            <p className="text-xs max-w-sm">
              Choose a conversation from the sidebar or click New Chat to start communicating.
            </p>
            <Button
              size="sm"
              onClick={() => setNewChatOpen(true)}
              className="text-xs bg-primary hover:bg-primary text-primary-foreground"
            >
              <Plus className="size-3.5 mr-1" /> Start New Chat
            </Button>
          </div>
        )}
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* RIGHT COLUMN: CONTACT / GROUP INFO & SHARED FILES DRAWER            */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {showInfo && activeThreadId && mode !== "calls" && (
        <aside
          data-testid="chat-user-profile-drawer"
          className={cn(
            "w-full xl:w-[320px] flex-shrink-0 border-l border-border bg-card flex-col overflow-y-auto",
            mobilePane === "details"
              ? "fixed inset-0 z-[1200] flex shadow-2xl xl:static xl:inset-auto xl:z-auto xl:shadow-none"
              : "hidden xl:flex"
          )}
        >
          <div
            className="xl:hidden sticky top-0 z-20 bg-card/95 backdrop-blur-xs flex items-center justify-between gap-2 px-3 py-3 border-b border-border"
            style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
          >
            <button
              type="button"
              data-testid="btn-mobile-back-to-chat"
              onClick={() => {
                setMobilePane("chat");
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-foreground bg-muted/70 hover:bg-muted transition-colors cursor-pointer"
              aria-label="Back to conversation"
            >
              <ArrowLeft className="size-4" />
              <span>Back</span>
            </button>
            <span className="text-sm font-bold text-foreground truncate">
              {activeThreadType === "direct" ? "User Profile" : "Group Info"}
            </span>
            <button
              type="button"
              data-testid="btn-mobile-close-profile"
              onClick={() => {
                setMobilePane("chat");
              }}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              aria-label="Close profile"
            >
              <X className="size-4" />
            </button>
          </div>
          {/* Top Profile Card */}
          <div className="p-6 text-center border-b border-border/70 flex flex-col items-center">
            {activeThreadType === "group" && isEditingGroupSidebar ? (
              <div className="flex flex-col items-center space-y-3 w-full">
                <div className="relative">
                  <Avatar className="size-20 shadow-md">
                    {editGroupAvatarUrl ? (
                      <AvatarImage src={editGroupAvatarUrl} alt={editGroupName || "Group"} className="object-cover" />
                    ) : null}
                    <AvatarFallback className={cn("text-foreground font-bold text-2xl", getAvatarColor(editGroupName || activeThreadTitle))}>
                      {(editGroupName || activeThreadTitle || "G").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {isUploadingGroupAvatar && (
                    <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center">
                      <RefreshCw className="size-5 text-foreground animate-spin" />
                    </div>
                  )}
                </div>

                <AnimatedFileUpload
                  variant="compact"
                  title={editGroupAvatarUrl ? "Replace Group Avatar" : "Upload Group Avatar"}
                  subtitle="PNG, JPG, WebP or GIF · max 10 MB"
                  badgeLabel="Avatar"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  maxSizeBytes={10 * 1024 * 1024}
                  multiple={false}
                  currentFileUrl={editGroupAvatarUrl || null}
                  currentFileName={
                    editGroupAvatarUrl
                      ? editGroupAvatarUrl.split("/").pop()?.split("?")[0] || "Group avatar"
                      : null
                  }
                  onClearCurrent={
                    editGroupAvatarUrl
                      ? () => {
                          setEditGroupAvatarUrl("");
                          setEditGroupAvatarMediaId("");
                        }
                      : undefined
                  }
                  onUploadFile={(file, onProgress) =>
                    handleGroupAvatarUpload(file, "editGroup", onProgress)
                  }
                  className="w-full text-left"
                />

                <div className="flex items-center gap-2 flex-wrap justify-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs px-2.5 gap-1"
                    onClick={() => {
                      setMediaPickerPurpose("editGroup");
                      setMediaPickerOpen(true);
                    }}
                  >
                    <FolderIcon className="size-3.5" />
                    <span>Media Library</span>
                  </Button>

                  {editGroupAvatarUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 px-2"
                      onClick={() => {
                        setEditGroupAvatarUrl("");
                        setEditGroupAvatarMediaId("");
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="relative mb-3">
                  <Avatar className="size-18 shadow-md">
                    {(activeThreadType === "direct"
                      ? participantProfile?.avatarUrl || activeContact?.avatarUrl
                      : activeGroup?.avatarUrl) ? (
                      <AvatarImage
                        src={
                          sanitizeSafeMediaUrl(
                            (activeThreadType === "direct"
                              ? participantProfile?.avatarUrl || activeContact?.avatarUrl
                              : activeGroup?.avatarUrl) || ""
                          ) || undefined
                        }
                        alt={activeThreadTitle}
                        className="object-cover"
                      />
                    ) : null}
                    <AvatarFallback className={cn("text-foreground font-bold text-2xl", getAvatarColor(activeThreadTitle))}>
                      {(activeThreadTitle || "C").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {activeThreadType === "direct" && (
                    <span
                      className={cn(
                        "absolute bottom-0.5 right-0.5 size-3.5 rounded-full ring-2 ring-card",
                        isUserOnline(
                          activeTargetUserId,
                          (participantProfile as any)?.userId,
                          (participantProfile as any)?.id,
                          activeContact?.userId,
                          activeContact?.id
                        )
                          ? "bg-emerald-500"
                          : "bg-muted-foreground/50"
                      )}
                    />
                  )}
                </div>

                <h3 className="font-bold text-base text-foreground truncate w-full">
                  {activeThreadType === "group" && activeGroup?.name ? activeGroup.name : activeThreadTitle}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {activeThreadType === "direct"
                    ? participantProfile?.designation || activeContact?.designation || "Colleague"
                    : `${activeGroup?.memberCount || 0} Members`}
                </p>
                {activeThreadType === "direct" && (() => {
                  const profileOnline = isUserOnline(
                    activeTargetUserId,
                    (participantProfile as any)?.userId,
                    (participantProfile as any)?.id,
                    activeContact?.userId,
                    activeContact?.id
                  );
                  return (
                    <div
                      data-testid="profile-drawer-presence-badge"
                      className={cn(
                        "mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border",
                        profileOnline
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
                          : "bg-muted text-muted-foreground border-border"
                      )}
                    >
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          profileOnline ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/50"
                        )}
                      />
                      <span>{profileOnline ? "Online" : "Offline"}</span>
                    </div>
                  );
                })()}
              </>
            )}

            {/* Quick action buttons */}
            {activeThreadType === "direct" && (
              <div className="flex items-center gap-2 mt-4">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    handleInitiateCall(
                      "audio",
                      activeTargetUserId,
                      activeThreadTitle,
                      participantProfile?.phone || activeContact?.phone || "",
                      participantProfile?.email || activeContact?.email || ""
                    )
                  }
                  className="text-xs h-8 gap-1.5"
                >
                  <Phone className="size-3.5 text-primary" /> Audio
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    handleInitiateCall(
                      "video",
                      activeTargetUserId,
                      activeThreadTitle,
                      participantProfile?.phone || activeContact?.phone || "",
                      participantProfile?.email || activeContact?.email || ""
                    )
                  }
                  className="text-xs h-8 gap-1.5"
                >
                  <Video className="size-3.5 text-primary" /> Video
                </Button>
              </div>
            )}
            {activeThreadType === "group" && (
              <div className="flex items-center gap-2 mt-4">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleStartGroupMeeting("audio")}
                  className="text-xs h-8 gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
                  data-testid="btn-sidebar-start-group-audio"
                >
                  <Phone className="size-3.5 text-primary" /> Audio Meeting
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleStartGroupMeeting("video")}
                  className="text-xs h-8 gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
                  data-testid="btn-sidebar-start-group-video"
                >
                  <Video className="size-3.5 text-primary" /> Video Meeting
                </Button>
              </div>
            )}
          </div>

          {/* Drawer Navigation Tabs: Info / Members / Activity / Shared Files */}
          <div className="flex items-center border-b border-border/80 text-xs">
            <button
              onClick={() => setInfoTab("info")}
              className={cn(
                "flex-1 py-2.5 font-medium border-b-2 text-center transition-colors cursor-pointer",
                infoTab === "info"
                  ? "border-primary/30 text-primary dark:text-primary font-semibold"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              Info
            </button>
            {activeThreadType === "group" && (
              <>
                <button
                  onClick={() => setInfoTab("members")}
                  className={cn(
                    "flex-1 py-2.5 font-medium border-b-2 text-center transition-colors cursor-pointer",
                    infoTab === "members"
                      ? "border-primary/30 text-primary dark:text-primary font-semibold"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Members ({activeGroup?.memberCount || 0})
                </button>
                <button
                  onClick={() => setInfoTab("activity")}
                  className={cn(
                    "flex-1 py-2.5 font-medium border-b-2 text-center transition-colors cursor-pointer",
                    infoTab === "activity"
                      ? "border-primary/30 text-primary dark:text-primary font-semibold"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Activity
                </button>
              </>
            )}
            <button
              onClick={() => setInfoTab("files")}
              className={cn(
                "flex-1 py-2.5 font-medium border-b-2 text-center transition-colors cursor-pointer",
                infoTab === "files"
                  ? "border-primary/30 text-primary dark:text-primary font-semibold"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              Files ({allSharedFiles.length})
            </button>
          </div>

          {/* TAB 1: DETAILS */}
          {infoTab === "info" && (
            <div className="p-4 space-y-4 text-xs">
              {activeThreadType === "direct" ? (
                <>
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                      Email Address
                    </span>
                    <p className="text-foreground font-medium flex items-center gap-2">
                      <Mail className="size-3.5 text-muted-foreground flex-shrink-0" />
                      <span className="truncate">{participantProfile?.email || activeContact?.email || "—"}</span>
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                      Phone Number
                    </span>
                    <p className="text-foreground font-medium flex items-center gap-2">
                      <Phone className="size-3.5 text-muted-foreground flex-shrink-0" />
                      <span>{participantProfile?.phone || activeContact?.phone || "—"}</span>
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                      Department &amp; Branch
                    </span>
                    <p className="text-foreground font-medium flex items-center gap-2">
                      <Building className="size-3.5 text-muted-foreground flex-shrink-0" />
                      <span>
                        {[
                          participantProfile?.department || activeContact?.department,
                          participantProfile?.branch || activeContact?.branch,
                        ]
                          .filter(Boolean)
                          .join(" • ") || "—"}
                      </span>
                    </p>
                  </div>

                  {(participantProfile?.employeeCode || activeContact?.employeeCode) && (
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                        Employee Code
                      </span>
                      <p className="text-foreground font-mono text-xs flex items-center gap-2">
                        <Briefcase className="size-3.5 text-muted-foreground flex-shrink-0" />
                        <span>{participantProfile?.employeeCode || activeContact?.employeeCode}</span>
                      </p>
                    </div>
                  )}

                  {(participantProfile?.managerName || activeContact?.managerName) && (
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                        Reporting Manager
                      </span>
                      <p className="text-foreground font-medium flex items-center gap-2">
                        <User className="size-3.5 text-muted-foreground flex-shrink-0" />
                        <span>{participantProfile?.managerName || activeContact?.managerName}</span>
                      </p>
                    </div>
                  )}
                </>
              ) : isEditingGroupSidebar ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider block">
                      Group Name *
                    </label>
                    <Input
                      value={editGroupName}
                      onChange={(e) => setEditGroupName(e.target.value)}
                      maxLength={100}
                      placeholder="Enter group name"
                      className="h-8 text-xs font-medium"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider block">
                      Description
                    </label>
                    <textarea
                      value={editGroupDescription}
                      onChange={(e) => setEditGroupDescription(e.target.value)}
                      maxLength={500}
                      rows={3}
                      placeholder="Add a description for this group..."
                      className="w-full text-xs p-2 rounded-md border border-input bg-background resize-none focus:outline-none focus:ring-1 focus:ring-primary font-sans"
                    />
                    <p className="text-[10px] text-muted-foreground text-right">{editGroupDescription.length}/500</p>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => {
                        if (activeGroup) {
                          setEditGroupName(activeGroup.name);
                          setEditGroupDescription(activeGroup.description || "");
                          setEditGroupAvatarUrl(activeGroup.avatarUrl || "");
                          setEditGroupAvatarMediaId("");
                        }
                        setIsEditingGroupSidebar(false);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1 text-xs bg-primary hover:bg-primary text-primary-foreground font-sans"
                      disabled={!editGroupName.trim() || updateGroupMutation.isPending}
                      onClick={() => {
                        const targetId = activeGroup?.id || activeGroupId || (activeThreadId?.startsWith("group_") ? activeThreadId.replace("group_", "") : "");
                        if (!targetId || !editGroupName.trim()) return;
                        updateGroupMutation.mutate({
                          groupId: targetId,
                          name: editGroupName.trim(),
                          description: editGroupDescription.trim(),
                          avatarUrl: editGroupAvatarUrl.trim() || null as any,
                        });
                      }}
                    >
                      {updateGroupMutation.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                      Group Description
                    </span>
                    <p className="text-foreground font-medium mt-1">
                      {activeGroup?.description || "No description provided for this chat group."}
                    </p>
                  </div>

                  <div className="pt-2 border-t space-y-2">
                    <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider block">
                      Group Administration
                    </span>

                    {/* Edit Group & Admin Controls (Owner/Admin only) */}
                    {(activeGroup?.ownerId === currentUserId ||
                      activeGroup?.members?.some(
                        (m) => m.userId === currentUserId && (m.role === "owner" || m.role === "admin")
                      )) && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full text-xs justify-start gap-2"
                          onClick={() => {
                            if (!activeGroup) return;
                            setEditGroupName(activeGroup.name);
                            setEditGroupDescription(activeGroup.description || "");
                            setEditGroupAvatarUrl(activeGroup.avatarUrl || "");
                            setEditGroupAvatarMediaId("");
                            setIsEditingGroupSidebar(true);
                          }}
                        >
                          <Edit3 className="size-3.5 text-primary" />
                          <span>Edit Group Details</span>
                        </Button>

                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full text-xs justify-start gap-2"
                          onClick={() =>
                            activeGroup &&
                            updateGroupMutation.mutate({
                              groupId: activeGroup.id,
                              isAnnouncementOnly: !activeGroup.isAnnouncementOnly,
                            })
                          }
                        >
                          <LockIcon className="size-3.5 text-primary" />
                          <span>
                            {activeGroup?.isAnnouncementOnly
                              ? "Disable Announcement-Only Mode"
                              : "Enable Announcement-Only Mode"}
                          </span>
                        </Button>

                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 text-xs justify-start gap-1.5"
                            onClick={() => activeGroup && generateInviteLinkMutation.mutate(activeGroup.id)}
                          >
                            <Copy className="size-3.5 text-primary" />
                            <span>
                              {activeInviteToken || activeGroup?.inviteToken ? "Rotate Invite Token" : "Create Invite Token"}
                            </span>
                          </Button>
                          {(activeInviteToken || activeGroup?.inviteToken) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-xs text-destructive px-2"
                              title="Revoke invite link"
                              onClick={() => activeGroup && revokeInviteLinkMutation.mutate(activeGroup.id)}
                            >
                              <X className="size-3.5" />
                            </Button>
                          )}
                        </div>

                        {(activeInviteToken || activeGroup?.inviteToken) && (
                          <div className="p-2 rounded bg-muted/60 border border-border text-[10px] font-mono flex items-center justify-between gap-2">
                            <span className="truncate">{activeInviteToken || activeGroup?.inviteToken}</span>
                            <button
                              type="button"
                              className="text-primary hover:underline font-sans font-semibold shrink-0 cursor-pointer"
                              onClick={() => {
                                const tok = activeInviteToken || activeGroup?.inviteToken || "";
                                if (tok && navigator.clipboard) {
                                  navigator.clipboard.writeText(tok);
                                  toast.success("Invite token copied");
                                }
                              }}
                            >
                              Copy
                            </button>
                          </div>
                        )}

                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full text-xs justify-start gap-2 text-warning hover:bg-warning/10"
                          onClick={() => activeGroup && archiveGroupMutation.mutate(activeGroup.id)}
                        >
                          <FolderIcon className="size-3.5" />
                          <span>Archive Group</span>
                        </Button>
                      </>
                    )}

                    {/* Mute/Unmute Notifications */}
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full text-xs justify-start gap-2"
                      onClick={() => activeGroup && toggleMuteGroupMutation.mutate(activeGroup.id)}
                    >
                      {activeGroup?.isMuted ? (
                        <>
                          <BellOff className="size-3.5 text-warning" />
                          <span>Unmute Notifications</span>
                        </>
                      ) : (
                        <>
                          <Bell className="size-3.5 text-primary" />
                          <span>Mute Notifications</span>
                        </>
                      )}
                    </Button>

                    {/* Leave Group Button */}
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full text-xs justify-start gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setLeaveGroupOpen(true)}
                    >
                      <LogOut className="size-3.5" />
                      <span>Leave Group</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MEMBERS (GROUPS) */}
          {infoTab === "members" && activeGroup && (
            <div className="p-3 space-y-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAddMemberOpen(true)}
                className="w-full text-xs gap-1.5"
              >
                <UserPlus className="size-3.5" /> Add Member
              </Button>

              <div className="divide-y divide-border/60">
                {activeGroup.members?.map((m) => {
                  const isCurrentMemberOwner = activeGroup.ownerId === currentUserId || activeGroup.members.some(
                    (cur) => cur.userId === currentUserId && cur.role === "owner"
                  );
                  const isCurrentMemberAdmin = isCurrentMemberOwner || activeGroup.members.some(
                    (cur) => cur.userId === currentUserId && cur.role === "admin"
                  );
                  const canManageMember = isCurrentMemberAdmin && m.userId !== currentUserId && m.role !== "owner";

                  return (
                    <div key={m.id || m.userId} className="py-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar className="size-7 flex-shrink-0 shadow-2xs">
                          {m.avatarUrl && (
                            <AvatarImage src={m.avatarUrl} alt={m.name} className="object-cover" />
                          )}
                          <AvatarFallback className={cn("text-foreground font-bold text-[10px]", getAvatarColor(m.name))}>
                            {(m.name || "M").charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="truncate">
                          <p className="font-semibold truncate flex items-center gap-1.5">
                            <span>{m.name}</span>
                            {m.userId === currentUserId && (
                              <span className="text-[10px] text-muted-foreground">(You)</span>
                            )}
                          </p>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[9px] px-1 py-0 capitalize mt-0.5",
                              m.role === "owner"
                                ? "bg-warning/10 text-warning dark:text-warning border-warning/30 font-bold"
                                : m.role === "admin"
                                ? "bg-accent/10 text-accent-foreground dark:text-accent-foreground border-accent/30 font-semibold"
                                : m.role === "moderator"
                                ? "bg-accent/10 text-accent-foreground dark:text-accent-foreground border-accent/30"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            {m.role}
                          </Badge>
                        </div>
                      </div>

                      {canManageMember && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button aria-label="More actions" size="icon" variant="ghost" className="size-6 text-muted-foreground hover:text-foreground">
                              <MoreVertical className="size-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-48 p-1.5 rounded-2xl border border-border/80 bg-card text-card-foreground shadow-xl font-sans text-xs"
                          >
                            <div className="px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground border-b border-border/60 mb-1">
                              Manage Member
                            </div>
                            <DropdownMenuItem
                              className="rounded-xl px-2.5 py-2 font-sans cursor-pointer"
                              onClick={() =>
                                changeMemberRoleMutation.mutate({
                                  groupId: activeGroup.id,
                                  userId: m.userId,
                                  role: m.role === "admin" ? "member" : "admin",
                                })
                              }
                            >
                              <Shield className="size-3.5 mr-2" />
                              {m.role === "admin" ? "Demote to Member" : "Promote to Admin"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="rounded-xl px-2.5 py-2 font-sans cursor-pointer"
                              onClick={() =>
                                changeMemberRoleMutation.mutate({
                                  groupId: activeGroup.id,
                                  userId: m.userId,
                                  role: m.role === "moderator" ? "member" : "moderator",
                                })
                              }
                            >
                              <Shield className="size-3.5 mr-2" />
                              {m.role === "moderator" ? "Demote to Member" : "Make Moderator"}
                            </DropdownMenuItem>
                            {isCurrentMemberOwner && (
                              <DropdownMenuItem
                                className="rounded-xl px-2.5 py-2 font-sans cursor-pointer"
                                onClick={() => {
                                  setSelectedNewOwnerId(m.userId);
                                  setTransferOwnershipOpen(true);
                                }}
                              >
                                <Users className="size-3.5 mr-2" />
                                Transfer Ownership
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator className="my-1" />
                            <DropdownMenuItem
                              className="rounded-xl px-2.5 py-2 font-sans text-destructive focus:text-destructive cursor-pointer"
                              onClick={() =>
                                removeMemberMutation.mutate({
                                  groupId: activeGroup.id,
                                  userId: m.userId,
                                })
                              }
                            >
                              <UserMinus className="size-3.5 mr-2" />
                              Remove from Group
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* TAB 3: ACTIVITY (SYSTEM EVENTS) */}
          {infoTab === "activity" && activeGroup && (
            <div className="p-3 space-y-3">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Group Activity Timeline
              </p>
              {isActivityLoading ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  <RefreshCw className="size-4 animate-spin mx-auto mb-2 text-primary" />
                  Loading activity...
                </div>
              ) : groupActivityEvents.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground py-6">
                  No activity records logged for this group.
                </p>
              ) : (
                <div className="space-y-3">
                  {groupActivityEvents.map((evt: any) => (
                    <div
                      key={evt.id}
                      className="p-2.5 rounded-lg border border-border/60 bg-muted/30 text-xs space-y-1"
                    >
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        <InfoIcon className="size-3.5 text-primary flex-shrink-0" />
                        <span>{evt.content}</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground font-mono">
                        {evt.createdAt ? formatDateTime12hInTz(evt.createdAt, tenantDefaultTimezone) : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SHARED FILES */}
          {infoTab === "files" && (
            <div className="p-3 space-y-3">
              <div className="relative">
                <Search className="size-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={sharedFilesSearch}
                  onChange={(e) => setSharedFilesSearch(e.target.value)}
                  placeholder="Filter shared files..."
                  className="pl-7 h-7.5 text-xs"
                />
              </div>

              {allSharedFiles.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground py-6">
                  No files shared in this thread yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {allSharedFiles.map((f, i) => (
                    <div
                      key={i}
                      className="p-2 rounded-lg border border-border/70 bg-card hover:bg-muted/40 transition-colors flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {(() => {
                          const fileKind =
                            resolveCanonicalFileKind(f.name) ||
                            resolveCanonicalFileKind(f.mimeType);
                          return fileKind ? (
                            <CanonicalFileIcon kind={fileKind} className="size-4 flex-shrink-0" />
                          ) : (
                            <FileIcon className="size-4 text-primary flex-shrink-0" />
                          );
                        })()}
                        <div className="truncate">
                          <p className="font-medium truncate">{f.name}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {formatFileSize(f.size)} • {f.senderName}
                          </p>
                        </div>
                      </div>
                      <a
                        href={sanitizeSafeMediaUrl(resolveChatAttachmentUrl(f.signedDownloadUrl || f.signedPreviewUrl || f.url))}
                        download={f.name}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 hover:bg-muted rounded text-primary"
                        title="Download file"
                      >
                        <Download className="size-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* DIALOGS & MODALS                                                    */}
      {/* ─────────────────────────────────────────────────────────────────── */}

      {/* 1. START NEW CHAT DIALOG */}
      <Dialog open={newChatOpen} onOpenChange={setNewChatOpen}>
        <DialogContent
          className="sm:max-w-[420px] font-sans"
        >
          <DialogHeader>
            <DialogTitle className="font-sans">Start New Direct Chat</DialogTitle>
            <DialogDescription className="font-sans">
              Select a colleague from your organization directory to message.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 space-y-3 font-sans">
            <div className="relative">
              <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={newChatSearch}
                onChange={(e) => setNewChatSearch(e.target.value)}
                placeholder="Search by name, email, or department..."
                className="pl-8 text-xs h-9 font-sans"
              />
            </div>

            <div className="max-h-[260px] overflow-y-auto space-y-1 border border-border rounded-md p-1">
              {dialogFilteredContacts.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted-foreground font-sans">
                  No colleagues found matching your query.
                </p>
              ) : (
                dialogFilteredContacts.map((contact) => (
                  <div
                    key={contact.id}
                    onClick={() => startDirectConversationMutation.mutate(contact.userId || contact.id)}
                    className="p-2 rounded-md hover:bg-muted/80 cursor-pointer flex items-center justify-between text-xs transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={cn(
                          "size-8 rounded-full flex items-center justify-center font-bold text-xs text-foreground flex-shrink-0",
                          contact.avatarColor
                        )}
                      >
                        {contact.avatarLetter}
                      </div>
                      <div className="truncate">
                        <p className="font-semibold text-foreground truncate">{contact.name}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {contact.designation} • {contact.department}
                        </p>
                      </div>
                    </div>
                    <Button size="sm" variant="outline" className="h-7 text-xs text-primary">
                      Start
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 2. CREATE GROUP DIALOG */}
      <Dialog open={createGroupOpen} onOpenChange={setCreateGroupOpen}>
        <DialogContent
          className="sm:max-w-[460px] font-sans"
        >
          <DialogHeader>
            <DialogTitle className="font-sans">Create Chat Group</DialogTitle>
            <DialogDescription className="font-sans">
              Set up a channel for your department, team, or project members.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 space-y-3 font-sans">
            <div className="grid grid-cols-2 gap-1 p-1 bg-muted/60 rounded-lg border border-border/50 text-xs">
              <button
                type="button"
                onClick={() => setGroupCreateTab("custom")}
                className={cn(
                  "py-1.5 rounded-md font-semibold transition-all cursor-pointer",
                  groupCreateTab === "custom"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Custom Group
              </button>
              <button
                type="button"
                data-testid="tab-create-org-group"
                onClick={() => setGroupCreateTab("org")}
                className={cn(
                  "py-1.5 rounded-md font-semibold transition-all cursor-pointer",
                  groupCreateTab === "org"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                From HRMS Organization
              </button>
            </div>

            {groupFormError && (
              <div className="p-2.5 text-xs rounded bg-destructive/10 text-destructive flex items-center gap-2">
                <AlertCircle className="size-4 flex-shrink-0" />
                <span>{groupFormError}</span>
              </div>
            )}

            {groupCreateTab === "org" ? (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Automatically provision a group populated from your live HRMS Departments, Branches, Projects, or Leadership roster.
                </p>
                <div className="max-h-[240px] overflow-y-auto space-y-1.5 border border-border rounded-md p-2">
                  {orgTemplatesData.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">
                      No organization templates found for this tenant.
                    </p>
                  ) : (
                    orgTemplatesData.map((tpl: any, idx: number) => {
                      const key = `${tpl.templateType || tpl.category || "department"}::${tpl.sourceEntityId || tpl.id || tpl.name || idx}`;
                      const selected = selectedOrgTemplateKey === key;
                      return (
                        <div
                          key={key}
                          onClick={() => setSelectedOrgTemplateKey(key)}
                          className={cn(
                            "p-2 rounded-md border flex items-center justify-between cursor-pointer text-xs",
                            selected
                              ? "border-primary bg-primary/10 text-foreground font-semibold"
                              : "border-border/60 hover:bg-muted/60"
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate">{tpl.name || tpl.label}</p>
                            <span className="text-[10px] text-muted-foreground capitalize">
                              {tpl.templateType || tpl.category || "Organization"} • {tpl.memberCount ?? 0} members
                            </span>
                          </div>
                          {selected && <Check className="size-4 text-primary shrink-0" />}
                        </div>
                      );
                    })
                  )}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Checkbox
                    id="org-group-announcement"
                    checked={newGroupIsAnnouncementOnly}
                    onCheckedChange={(checked) => setNewGroupIsAnnouncementOnly(Boolean(checked))}
                  />
                  <Label htmlFor="org-group-announcement" className="text-xs cursor-pointer">
                    Announcement-only channel (Admins post only)
                  </Label>
                </div>
              </div>
            ) : (
              <>

            {/* Group Avatar Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold">Group Avatar (Optional)</Label>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1.5 font-sans"
                    onClick={() => {
                      setMediaPickerPurpose("newGroup");
                      setMediaPickerOpen(true);
                    }}
                  >
                    <ImageIcon className="size-3.5 text-primary" />
                    Media Library
                  </Button>
                  {newGroupAvatarUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 px-2"
                      onClick={() => {
                        setNewGroupAvatarUrl("");
                        setNewGroupAvatarMediaId("");
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="size-14 rounded-full border border-border/80 bg-muted/40 overflow-hidden flex items-center justify-center flex-shrink-0 shadow-xs relative mt-1">
                  {newGroupAvatarUrl ? (
                    <img
                      src={newGroupAvatarUrl}
                      alt="Group Avatar"
                      className="size-full object-cover"
                    />
                  ) : (
                    <Users className="size-6 text-muted-foreground/60" />
                  )}
                  {isUploadingGroupAvatar && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                      <RefreshCw className="size-4 text-foreground animate-spin" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <AnimatedFileUpload
                    variant="compact"
                    title={newGroupAvatarUrl ? "Replace Group Avatar" : "Upload Group Avatar"}
                    subtitle="PNG, JPG, WebP or GIF up to 10 MB · Stored under Chat/Images"
                    badgeLabel="Avatar"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    maxSizeBytes={10 * 1024 * 1024}
                    multiple={false}
                    currentFileUrl={newGroupAvatarUrl || null}
                    currentFileName={
                      newGroupAvatarUrl
                        ? newGroupAvatarUrl.split("/").pop()?.split("?")[0] || "Group avatar"
                        : null
                    }
                    onClearCurrent={
                      newGroupAvatarUrl
                        ? () => {
                            setNewGroupAvatarUrl("");
                            setNewGroupAvatarMediaId("");
                          }
                        : undefined
                    }
                    onUploadFile={(file, onProgress) =>
                      handleGroupAvatarUpload(file, "newGroup", onProgress)
                    }
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="group-name" className="text-xs font-semibold">
                Group Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="group-name"
                value={newGroupName}
                onChange={(e) => {
                  setNewGroupName(e.target.value);
                  setGroupFormError("");
                }}
                placeholder="e.g. Engineering Sync"
                className="text-xs h-9 font-sans"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="group-desc" className="text-xs font-semibold">
                Description (Optional)
              </Label>
              <Input
                id="group-desc"
                value={newGroupDescription}
                onChange={(e) => setNewGroupDescription(e.target.value)}
                placeholder="Short purpose of this channel"
                className="text-xs h-9 font-sans"
              />
            </div>

            {/* Selected Member Chips */}
            {selectedGroupMemberIds.length > 0 && (
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Selected Members ({selectedGroupMemberIds.length})
                </Label>
                <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto p-1.5 border border-border/60 rounded-md bg-muted/20">
                  {selectedGroupMemberIds.map((id) => {
                    const c = contacts.find((contact) => (contact.userId || contact.id) === id);
                    if (!c) return null;
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] bg-primary/10 dark:bg-primary/60 text-primary dark:text-primary border border-primary/30"
                      >
                        <span className="font-medium">{c.name}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedGroupMemberIds((prev) => prev.filter((mId) => mId !== id))}
                          className="hover:text-destructive"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Member Selector List with Search */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">
                  Add Members <span className="text-destructive">*</span>
                </Label>
                <span className="text-[10px] text-muted-foreground">Select at least 1 colleague</span>
              </div>

              <div className="relative">
                <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={newGroupMemberSearch}
                  onChange={(e) => setNewGroupMemberSearch(e.target.value)}
                  placeholder="Filter colleagues to invite..."
                  className="pl-8 text-xs h-8 font-sans"
                />
              </div>

              <div className="max-h-[160px] overflow-y-auto space-y-1.5 border border-border rounded-md p-2">
                {dialogGroupCandidateContacts.map((contact) => {
                  const targetId = contact.userId || contact.id;
                  const isChecked = selectedGroupMemberIds.includes(targetId);

                  return (
                    <div
                      key={contact.id}
                      onClick={() => {
                        if (isChecked) {
                          setSelectedGroupMemberIds((prev) => prev.filter((id) => id !== targetId));
                        } else {
                          setSelectedGroupMemberIds((prev) => [...prev, targetId]);
                          setGroupFormError("");
                        }
                      }}
                      className="flex items-center gap-2 p-1.5 rounded hover:bg-muted/70 cursor-pointer"
                    >
                      <Checkbox
                        id={`group-member-${contact.id}`}
                        checked={isChecked}
                        onCheckedChange={() => {}}
                      />
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <div
                          className={cn(
                            "size-6 rounded-full flex items-center justify-center font-bold text-[10px] text-foreground flex-shrink-0",
                            contact.avatarColor
                          )}
                        >
                          {contact.avatarLetter}
                        </div>
                        <span className="text-xs font-medium truncate">{contact.name}</span>
                        <span className="text-[10px] text-muted-foreground truncate ml-auto">
                          {contact.department || contact.designation}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="custom-group-announcement"
                checked={newGroupIsAnnouncementOnly}
                onCheckedChange={(checked) => setNewGroupIsAnnouncementOnly(Boolean(checked))}
              />
              <Label htmlFor="custom-group-announcement" className="text-xs cursor-pointer">
                Announcement-only channel (Admins &amp; Moderators post only)
              </Label>
            </div>
              </>
            )}
          </div>

          <DialogFooter className="font-sans">
            <Button variant="outline" size="sm" onClick={() => setCreateGroupOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-primary hover:bg-primary text-primary-foreground font-sans"
              disabled={createGroupMutation.isPending || createOrgGroupMutation.isPending}
              onClick={() => {
                if (groupCreateTab === "org") {
                  if (!selectedOrgTemplateKey) {
                    setGroupFormError("Please select an organization template.");
                    return;
                  }
                  const chosen = orgTemplatesData.find((tpl: any, idx: number) => {
                    const k = `${tpl.templateType || tpl.category || "department"}::${tpl.sourceEntityId || tpl.id || tpl.name || idx}`;
                    return k === selectedOrgTemplateKey;
                  });
                  if (!chosen) return;
                  createOrgGroupMutation.mutate({
                    templateType: chosen.templateType || chosen.category || "department",
                    sourceEntityId: chosen.sourceEntityId || chosen.id,
                    name: chosen.name || chosen.label,
                    isAnnouncementOnly: newGroupIsAnnouncementOnly,
                  });
                  return;
                }
                if (!newGroupName.trim()) {
                  setGroupFormError("Please enter a group name.");
                  return;
                }
                if (selectedGroupMemberIds.length === 0) {
                  setGroupFormError("Please select at least 1 member for the group.");
                  return;
                }
                createGroupMutation.mutate({
                  name: newGroupName.trim(),
                  description: newGroupDescription.trim(),
                  memberIds: selectedGroupMemberIds,
                  avatarUrl: newGroupAvatarUrl.trim() || undefined,
                  isAnnouncementOnly: newGroupIsAnnouncementOnly,
                });
              }}
            >
              {createGroupMutation.isPending || createOrgGroupMutation.isPending ? "Creating..." : "Create Group"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 3. ADD MEMBERS TO GROUP DIALOG (MULTI-SELECTION & BATCH ADD) */}
      <Dialog
        open={addMemberOpen}
        onOpenChange={(open) => {
          setAddMemberOpen(open);
          if (!open) {
            setSelectedAddMemberIds([]);
            setSelectedAddMemberId("");
            setAddMemberSearch("");
          }
        }}
      >
        <DialogContent
          className="sm:max-w-[460px] font-sans"
        >
          <DialogHeader>
            <DialogTitle className="font-sans flex items-center justify-between">
              <span>Add Members to Group</span>
              {selectedAddMemberIds.length > 0 && (
                <Badge variant="secondary" className="bg-primary/10 text-primary dark:bg-primary/60 dark:text-primary">
                  {selectedAddMemberIds.length} selected
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription className="font-sans text-xs">
              Select one or multiple colleagues to add to &quot;{activeGroup?.name}&quot;.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 space-y-3 font-sans">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search colleagues by name or department..."
                value={addMemberSearch}
                onChange={(e) => setAddMemberSearch(e.target.value)}
                className="pl-8 text-xs h-9 font-sans"
              />
              {addMemberSearch && (
                <button
                  onClick={() => setAddMemberSearch("")}
                  className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            {/* Selection Toolbar */}
            {(() => {
              const eligibleContacts = contacts.filter((c) => {
                const isMember = activeGroup?.members?.some(
                  (m) => m.userId === (c.userId || c.id) || m.id === c.id
                );
                if (isMember) return false;
                if (!addMemberSearch.trim()) return true;
                const q = addMemberSearch.toLowerCase();
                return (
                  c.name?.toLowerCase().includes(q) ||
                  c.department?.toLowerCase().includes(q) ||
                  c.email?.toLowerCase().includes(q)
                );
              });

              const allEligibleSelected =
                eligibleContacts.length > 0 &&
                eligibleContacts.every((c) => selectedAddMemberIds.includes(c.userId || c.id));

              return (
                <>
                  <div className="flex items-center justify-between px-1 text-xs">
                    <span className="text-muted-foreground text-[11px]">
                      {eligibleContacts.length} colleague(s) available
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-[11px] text-primary hover:text-primary hover:bg-primary/10 dark:hover:bg-primary/40"
                        onClick={() => {
                          if (allEligibleSelected) {
                            setSelectedAddMemberIds([]);
                          } else {
                            setSelectedAddMemberIds(eligibleContacts.map((c) => c.userId || c.id));
                          }
                        }}
                      >
                        {allEligibleSelected ? "Clear Selection" : "Select All"}
                      </Button>
                      {selectedAddMemberIds.length > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                          onClick={() => setSelectedAddMemberIds([])}
                        >
                          Reset
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-[260px] overflow-y-auto space-y-1 border border-border rounded-md p-1.5">
                    {eligibleContacts.length === 0 ? (
                      <div className="py-8 text-center text-xs text-muted-foreground">
                        {addMemberSearch ? "No colleagues match your search." : "All colleagues are already in this group."}
                      </div>
                    ) : (
                      eligibleContacts.map((contact) => {
                        const contactId = contact.userId || contact.id;
                        const isSelected = selectedAddMemberIds.includes(contactId);

                        return (
                          <div
                            key={contact.id}
                            onClick={() => {
                              setSelectedAddMemberIds((prev) =>
                                prev.includes(contactId)
                                  ? prev.filter((id) => id !== contactId)
                                  : [...prev, contactId]
                              );
                              setSelectedAddMemberId(contactId);
                            }}
                            className={cn(
                              "p-2 rounded-md flex items-center justify-between cursor-pointer text-xs transition-colors select-none",
                              isSelected
                                ? "bg-primary/10 dark:bg-primary/60 font-medium text-primary dark:text-primary border border-primary/30 dark:border-primary/30"
                                : "hover:bg-muted/80 border border-transparent"
                            )}
                          >
                            <div className="flex items-center gap-2.5">
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => {
                                  setSelectedAddMemberIds((prev) =>
                                    prev.includes(contactId)
                                      ? prev.filter((id) => id !== contactId)
                                      : [...prev, contactId]
                                  );
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="data-[state=checked]:bg-primary data-[state=checked]:border-primary/30"
                              />
                              <div
                                className={cn(
                                  "size-8 rounded-full flex items-center justify-center font-bold text-[11px] text-foreground shrink-0 shadow-xs",
                                  contact.avatarColor
                                )}
                              >
                                {contact.avatarLetter}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-xs truncate">{contact.name}</p>
                                <p className="text-[10px] text-muted-foreground truncate">
                                  {contact.department || contact.email || "Employee"}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              );
            })()}
          </div>

          <DialogFooter className="font-sans flex items-center justify-between sm:justify-between pt-2 border-t">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setAddMemberOpen(false);
                setSelectedAddMemberIds([]);
                setAddMemberSearch("");
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-primary hover:bg-primary text-primary-foreground font-sans"
              disabled={selectedAddMemberIds.length === 0 || addGroupMemberMutation.isPending}
              onClick={() => {
                if (activeGroup && selectedAddMemberIds.length > 0) {
                  addGroupMemberMutation.mutate({
                    groupId: activeGroup.id,
                    memberIds: selectedAddMemberIds,
                  });
                }
              }}
            >
              {addGroupMemberMutation.isPending
                ? "Adding..."
                : `Add ${selectedAddMemberIds.length > 0 ? `(${selectedAddMemberIds.length})` : ""} to Group`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PRE-CALL DEVICE & PERMISSION MODAL */}
      <Dialog open={preCallModalOpen} onOpenChange={(open) => !open && closePreCallModal()}>
        <DialogContent
          className="sm:max-w-md font-sans text-center"
        >
          <DialogHeader>
            <DialogTitle className="font-sans flex items-center justify-center gap-2">
              {preCallType === "video" ? <Video className="size-5 text-primary" /> : <Phone className="size-5 text-primary" />}
              <span>{preCallType === "video" ? "Video Call Setup" : "Voice Call Setup"}</span>
            </DialogTitle>
            <DialogDescription className="font-sans text-xs">
              Calling &quot;{preCallTarget?.name || "Colleague"}&quot; &bull; Check your camera and microphone
            </DialogDescription>
          </DialogHeader>

          <div className="py-3 flex flex-col items-center font-sans space-y-3">
            {preCallPermissionState === "denied" ? (
              <div className="w-full p-4 rounded-lg bg-destructive/10 dark:bg-destructive/40 border border-destructive/30 dark:border-destructive/30 text-destructive dark:text-destructive text-xs text-left space-y-2">
                <div className="flex items-center gap-2 font-semibold text-destructive dark:text-destructive">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>
                    {preCallErrorReason === "not_found"
                      ? "No Camera or Microphone Detected"
                      : "Microphone or Camera Permission Blocked"}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  {preCallErrorReason === "not_found"
                    ? "No physical audio or video input device was found on this device. You can plug in a headset/webcam and retry, or start the call in listen, screen-share & room-chat mode."
                    : 'Your browser has blocked media device access. Please click the permissions icon (padlock) in your browser address bar, set Camera and Microphone to "Allow", and retry.'}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs h-7 border-destructive/30 text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/50"
                    onClick={retryPreCallPermission}
                  >
                    <RefreshCw className="size-3 mr-1" /> Retry Permissions
                  </Button>
                </div>
              </div>
            ) : preCallType === "video" ? (
              <div className="w-full h-52 bg-background rounded-xl relative overflow-hidden flex items-center justify-center border border-border">
                {preCallVideoOff ? (
                  <div className="flex flex-col items-center justify-center text-muted-foreground text-xs">
                    <VideoOff className="size-8 mb-2 opacity-60" />
                    <span>Camera is turned off</span>
                  </div>
                ) : (
                  <video
                    ref={(el) => {
                      preCallVideoRef.current = el;
                      if (el && preCallStream && !preCallVideoOff) {
                        if (el.srcObject !== preCallStream) {
                          el.srcObject = preCallStream;
                        }
                      }
                    }}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/60 backdrop-blur-xs text-[10px] text-foreground flex items-center gap-1.5">
                  <span className={cn("size-2 rounded-full", preCallMicMuted ? "bg-warning" : "bg-success animate-pulse")} />
                  <span>{preCallMicMuted ? "Mic Muted" : "Mic Live"}</span>
                </div>
                <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/60 backdrop-blur-xs text-[10px] text-foreground flex items-center gap-1">
                  <ShieldCheck className="size-3 text-primary" />
                  <span>HD Preview Ready</span>
                </div>
              </div>
            ) : (
              <div className="w-full py-6 px-4 rounded-xl bg-muted/40 border border-border flex flex-col items-center justify-center gap-3">
                <div className="size-16 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-2xl shadow-md">
                  {preCallTarget?.name?.charAt(0) || "C"}
                </div>
                <div className="text-center">
                  <p className="font-semibold text-xs text-foreground">{preCallTarget?.name}</p>
                  <p className="text-[11px] text-muted-foreground">{preCallTarget?.phone || preCallTarget?.email || "Internal Call"}</p>
                </div>
                <Badge variant="outline" className="text-[10px] text-primary bg-primary/10 dark:bg-primary/40 border-primary/30">
                  {preCallMicMuted ? "Microphone Muted" : "Microphone Ready"}
                </Badge>
              </div>
            )}

            {/* Live Audio Level Meter */}
            <div className="w-full bg-muted/50 rounded-lg p-2.5 border border-border/70 space-y-1.5 text-left">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <Activity className={cn("size-3.5", micVolumeLevel > 5 ? "text-success animate-pulse" : "text-muted-foreground")} />
                  <span>Microphone Input Level</span>
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {preCallMicMuted ? "Muted" : `${Math.round(micVolumeLevel)}%`}
                </span>
              </div>
              <div className="flex items-center gap-1 h-3 w-full bg-card/30 rounded px-1.5">
                {Array.from({ length: 14 }).map((_, i) => {
                  const threshold = ((i + 1) / 14) * 100;
                  const isActive = !preCallMicMuted && micVolumeLevel >= threshold;
                  const isRed = i >= 11;
                  const isYellow = i >= 8 && i < 11;
                  return (
                    <div
                      key={i}
                      className={cn(
                        "flex-1 h-1.5 rounded-[1px] transition-all duration-75",
                        isActive
                          ? isRed
                            ? "bg-destructive"
                            : isYellow
                            ? "bg-warning"
                            : "bg-success"
                          : "bg-muted-foreground/20"
                      )}
                    />
                  );
                })}
              </div>
              <p className="text-[10px] text-muted-foreground">
                Speak to test your microphone &bull; The indicator reacts dynamically to your voice
              </p>
            </div>

            {/* Pre-Call Media Toggles */}
            <div className="flex items-center gap-3 pt-1">
              <Button
                type="button"
                variant={preCallMicMuted ? "destructive" : "outline"}
                size="sm"
                className="h-8 px-3 text-xs flex items-center gap-1.5"
                onClick={togglePreCallMic}
              >
                {preCallMicMuted ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                <span>{preCallMicMuted ? "Unmute Mic" : "Mute Mic"}</span>
              </Button>

              {preCallType === "video" && (
                <Button
                  type="button"
                  variant={preCallVideoOff ? "destructive" : "outline"}
                  size="sm"
                  className="h-8 px-3 text-xs flex items-center gap-1.5"
                  onClick={togglePreCallVideo}
                >
                  {preCallVideoOff ? <VideoOff className="size-3.5" /> : <Video className="size-3.5" />}
                  <span>{preCallVideoOff ? "Turn Cam On" : "Turn Cam Off"}</span>
                </Button>
              )}
            </div>

            {/* Device Selectors & Speaker Chime Test */}
            <div className="w-full space-y-2 text-left pt-2 border-t text-[11px]">
              {audioInputDevices.length > 1 && (
                <div>
                  <label className="text-muted-foreground block text-[10px] font-medium">Microphone Input</label>
                  <select
                    value={selectedAudioInputId}
                    onChange={(e) => setSelectedAudioInputId(e.target.value)}
                    className="w-full mt-0.5 bg-background border border-border rounded px-2 py-1 text-xs truncate"
                  >
                    {audioInputDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Microphone ${d.deviceId.slice(0, 5)}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {preCallType === "video" && videoInputDevices.length > 1 && (
                <div>
                  <label className="text-muted-foreground block text-[10px] font-medium">Camera</label>
                  <select
                    value={selectedVideoDeviceId}
                    onChange={(e) => setSelectedVideoDeviceId(e.target.value)}
                    className="w-full mt-0.5 bg-background border border-border rounded px-2 py-1 text-xs truncate"
                  >
                    {videoInputDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Camera ${d.deviceId.slice(0, 5)}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Speaker Output Chooser & Test Sound */}
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="min-w-0 flex-1">
                  <label className="text-muted-foreground block text-xs font-medium mb-1">Speaker Output</label>
                  {audioOutputDevices.length > 1 ? (
                    <select
                      value={selectedAudioOutputId}
                      onChange={(e) => setAudioOutputDevice(e.target.value)}
                      className="w-full bg-background border border-input rounded-lg px-3 py-1.5 text-xs text-foreground font-sans focus:outline-none focus:ring-1 focus:ring-primary truncate"
                    >
                      {audioOutputDevices.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Speaker ${d.deviceId.slice(0, 5)}`}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs font-semibold text-foreground truncate block">System Default Speaker</span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={testSpeakerSound}
                  className="h-8 text-xs shrink-0 flex items-center gap-1.5 border border-primary/40 bg-primary/5 hover:bg-primary/10 text-primary dark:text-primary dark:bg-primary/15 dark:border-primary/40 font-medium transition-colors shadow-2xs"
                  title="Play test audio tone"
                >
                  <Volume2 className="size-3.5 text-primary" />
                  <span>Test Audio</span>
                </Button>
              </div>

              {/* Network Latency Check Badge */}
              <div className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-muted/60 border border-border/80 text-xs transition-colors">
                <span className="flex items-center gap-2 font-medium text-foreground">
                  <Signal className="size-4 text-primary shrink-0" />
                  <span>Signaling Quality</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-md text-[11px] shadow-2xs">
                  <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Low Latency (P2P Ready)</span>
                </span>
              </div>
            </div>
          </div>

          <DialogFooter className="font-sans flex items-center justify-between sm:justify-between pt-2 border-t gap-2">
            <Button variant="outline" size="sm" onClick={closePreCallModal}>
              Cancel
            </Button>
            {preCallPermissionState === "denied" ? (
              <Button
                size="sm"
                data-testid="btn-start-call-no-media"
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-sans flex items-center gap-1.5"
                onClick={() => {
                  if (preCallTarget) {
                    const target = preCallTarget;
                    const type = preCallType;
                    setPreCallModalOpen(false);
                    setPreCallStream(null);
                    startActualCall(type, target.targetUserId, target.name, target.phone || "", target.email || "", null, true, true, target.avatarUrl, true);
                  }
                }}
              >
                <Phone className="size-3.5" />
                <span>Start Without {preCallType === "video" ? "Camera/Mic" : "Mic"}</span>
              </Button>
            ) : (
              <Button
                size="sm"
                data-testid="btn-start-call-confirm"
                className="bg-success hover:bg-success text-success-foreground font-sans flex items-center gap-1.5"
                disabled={preCallPermissionState === "checking"}
                onClick={() => {
                  if (preCallTarget) {
                    const target = preCallTarget;
                    const type = preCallType;
                    const stream = preCallStream;
                    const muted = preCallMicMuted;
                    const vidOff = preCallVideoOff;
                    setPreCallModalOpen(false);
                    setPreCallStream(null);
                    startActualCall(type, target.targetUserId, target.name, target.phone || "", target.email || "", stream, muted, vidOff, target.avatarUrl, false);
                  }
                }}
              >
                <Phone className="size-3.5" />
                <span>Start {preCallType === "video" ? "Video" : "Voice"} Call</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 4. REAL INTERACTIVE WEBRTC CALL MODAL (AUDIO & VIDEO) */}
      <Dialog
        open={activeCallModalOpen && !isCallMinimized}
        onOpenChange={(open) => {
          if (!open) {
            cleanUpMedia();
            cleanUpMeetingMedia();
            setCallSummary(null);
            setActiveCallModalOpen(false);
          } else {
            setActiveCallModalOpen(true);
          }
        }}
      >
        <DialogContent
          className={cn(
            "font-sans text-center transition-all duration-200 [&>button:last-child]:hidden",
            callSummary
              ? "sm:max-w-md bg-card text-foreground p-6 shadow-2xl rounded-2xl border border-border"
              : activeCallType === "video"
              ? "max-w-6xl w-[95vw] h-[90vh] sm:max-w-6xl p-4 sm:p-5 rounded-3xl border border-border/70 bg-card text-foreground shadow-2xl flex flex-col justify-between overflow-hidden"
              : "max-w-3xl w-[94vw] h-[86vh] sm:max-w-3xl p-4 rounded-3xl border border-border/70 bg-card text-foreground shadow-2xl flex flex-col justify-between overflow-hidden"
          )}
        >
          {callSummary ? (
            /* PHASE C1 CALL SUMMARY & END SCREEN */
            <div data-testid="call-summary-screen" className="flex flex-col items-center gap-4 py-2 text-center animate-in fade-in zoom-in-95 duration-200 w-full">
              {/* Header Profile */}
              <div className="flex flex-col items-center gap-2">
                <div className="relative">
                  <Avatar className="size-20 border-2 border-border shadow-lg">
                    {callSummary.targetAvatar ? (
                      <AvatarImage src={callSummary.targetAvatar} alt={callSummary.targetName} />
                    ) : null}
                    <AvatarFallback className="bg-primary/10 text-primary font-bold text-xl">
                      {callSummary.targetName ? callSummary.targetName.slice(0, 2).toUpperCase() : "HR"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-card border border-border shadow">
                    {callSummary.callType === "video" ? (
                      <Video className="size-3.5 text-primary" />
                    ) : (
                      <Phone className="size-3.5 text-primary" />
                    )}
                  </div>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">{callSummary.targetName}</h3>
                  {callSummary.targetEmail && (
                    <p className="text-xs text-muted-foreground">{callSummary.targetEmail}</p>
                  )}
                </div>
                <Badge variant="outline" className="px-2.5 py-0.5 text-xs font-medium capitalize mt-0.5">
                  {callSummary.callType} Call Completed
                </Badge>
              </div>

              {/* Metrics & Session Metadata */}
              <div className="w-full bg-muted/40 rounded-xl p-3.5 border border-border/60 flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Clock className="size-3.5" /> Call Duration
                  </span>
                  <span className="font-mono font-bold text-foreground text-sm">
                    {formatDuration(callSummary.durationSeconds)}
                  </span>
                </div>
                <div className="h-px bg-border/40" />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Started At</span>
                  <span className="text-foreground">
                    {formatTime12hInTz(callSummary.startedAt, tenantDefaultTimezone, true)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Ended At</span>
                  <span className="text-foreground">
                    {formatTime12hInTz(callSummary.endedAt, tenantDefaultTimezone, true)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">End Reason</span>
                  <span className="text-foreground font-medium truncate max-w-[200px]" title={callSummary.endReason}>
                    {callSummary.endReason}
                  </span>
                </div>
                {callSummary.networkQuality && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <Activity className="size-3.5" /> Network Quality
                    </span>
                    <span className="text-foreground capitalize flex items-center gap-1">
                      <span className={cn(
                        "size-2 rounded-full",
                        callSummary.networkQuality === "poor" ? "bg-destructive" : "bg-emerald-500"
                      )} />
                      {callSummary.networkQuality} ({callSummary.networkRttMs}ms)
                    </span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="w-full flex items-center gap-3 pt-2">
                <Button
                  variant="outline"
                  className="flex-1 gap-2 cursor-pointer"
                  data-testid="call-summary-back-btn"
                  onClick={() => {
                    cleanUpMedia();
                    cleanUpMeetingMedia();
                    setCallSummary(null);
                    setActiveCallModalOpen(false);
                    setCallStatus("calling");
                    setCallDurationSeconds(0);
                  }}
                >
                  <MessageSquare className="size-4" />
                  <span>Back to Chat</span>
                </Button>
                <Button
                  variant="default"
                  className="flex-1 gap-2 cursor-pointer"
                  data-testid="call-summary-again-btn"
                  onClick={() => {
                    const { callType, targetId, targetName, targetEmail, targetAvatar } = callSummary;
                    setCallSummary(null);
                    startActualCall(callType, targetId, targetName, "", targetEmail, null, false, false, targetAvatar);
                  }}
                >
                  <RotateCcw className="size-4" />
                  <span>Call Again</span>
                </Button>
              </div>
            </div>
          ) : (
            activeCallType === "video" ? (
              <DreamsVideoCallScreen
                targetName={activeCallTargetName}
                targetAvatar={activeCallTargetAvatar}
                targetPhone={activeCallTargetPhone}
                targetEmail={activeCallTargetEmail}
                targetDesignation={participantProfile?.designation || activeContact?.designation || "Team Member"}
                currentUserId={currentUserId}
                currentUserName={(currentUser as any)?.profile?.fullName || (currentUser as any)?.name || "You"}
                currentUserAvatar={(currentUser as any)?.profile?.avatarUrl || (currentUser as any)?.avatarUrl || null}
                currentUserDesignation={(currentUser as any)?.designation || (currentUser as any)?.position || "Host"}
                callDurationSeconds={callDurationSeconds}
                callStatus={callStatus}
                networkQuality={networkQuality}
                networkRttMs={networkRttMs}
                localStream={localStreamState || localStreamRef.current}
                remoteStream={remoteStreamState || remoteStreamRef.current}
                screenStream={screenStreamState || screenStreamRef.current}
                localVideoRef={localVideoRef}
                remoteVideoRef={remoteVideoRef}
                participants={activeCallParticipants}
                isMuted={isMuted}
                isVideoOff={isVideoOff}
                remoteIsVideoOff={remoteIsVideoOff}
                isOnHold={isOnHold}
                remoteIsOnHold={remoteIsOnHold}
                remoteHoldByName={remoteHoldByName}
                isScreenSharing={isScreenSharing}
                remoteIsScreenSharing={remoteIsScreenSharing}
                isCallFullscreen={isCallFullscreen}
                isReconnecting={isReconnecting}
                peerReconnecting={peerReconnecting}
                isRecording={isCallRecording}
                recordingSeconds={callRecordingSeconds}
                onToggleRecording={toggleCallRecording}
                contacts={contacts.map((c) => ({
                  userId: c.userId || c.id,
                  name: cleanPersonName(c.name || "Colleague"),
                  email: c.email || undefined,
                  avatarUrl: c.avatarUrl || null,
                  designation: c.designation || undefined,
                }))}
                onInviteColleague={handleInviteColleagueToCall}
                roomMessages={inCallRoomMessages}
                onSendRoomMessage={handleSendRoomChatMessage}
                onRoomTyping={(typing) => {
                  const sock = getSocketClient();
                  if (sock?.connected && activeThreadId) {
                    sock.emit("chat:typing", { threadId: activeThreadId, isTyping: typing });
                  }
                }}
                isPeerTypingInRoom={isUserTyping}
                onToggleMute={toggleMute}
                onToggleHold={toggleHold}
                onToggleVideo={toggleVideo}
                onToggleScreenShare={toggleScreenShare}
                onToggleFullscreen={toggleFullscreenCall}
                onMinimize={() => setIsCallMinimized(true)}
                onTogglePiP={togglePictureInPicture}
                onEndCall={handleEndCall}
                onAddParticipant={() => setInCallAddParticipantOpen(true)}
                onOpenSettings={() => setInCallSettingsOpen(true)}
                onSwitchCamera={switchCamera}
              />
            ) : (
              <DreamsVoiceCallScreen
                targetName={activeCallTargetName}
                targetAvatar={activeCallTargetAvatar}
                targetPhone={activeCallTargetPhone}
                targetEmail={activeCallTargetEmail}
                callDurationSeconds={callDurationSeconds}
                callStatus={callStatus}
                currentUserAvatar={(currentUser as any)?.profile?.avatarUrl || (currentUser as any)?.avatarUrl || null}
                currentUserName={(currentUser as any)?.profile?.fullName || (currentUser as any)?.name || "You"}
                remoteStream={remoteStreamState || remoteStreamRef.current}
                remoteAudioRef={remoteAudioRef}
                remoteIsSpeaking={remoteIsSpeaking}
                localIsSpeaking={localIsSpeaking}
                isMuted={isMuted}
                isOnHold={isOnHold}
                remoteIsOnHold={remoteIsOnHold}
                remoteHoldByName={remoteHoldByName}
                participants={activeCallParticipants}
                onToggleMute={toggleMute}
                onToggleHold={toggleHold}
                onToggleVideo={toggleVideo}
                onMinimize={() => setIsCallMinimized(true)}
                onTogglePiP={togglePictureInPicture}
                onEndCall={handleEndCall}
                onAddParticipant={() => setInCallAddParticipantOpen(true)}
                onOpenSettings={() => setInCallSettingsOpen(true)}
                onToggleScreenShare={toggleScreenShare}
              />
            )
          )}
        </DialogContent>
      </Dialog>

      {/* DRAGGABLE FLOATING MINI-CALL PICTURE-IN-PICTURE (PiP) WIDGET + OS CROSS-TAB POP-OUT (Issue 6) */}
      {activeCallModalOpen && isCallMinimized && (
        <div
          ref={pipBoxRef}
          data-testid="floating-pip-widget"
          onPointerDown={handlePipPointerDown}
          onPointerMove={handlePipPointerMove}
          onPointerUp={handlePipPointerUp}
          onPointerCancel={handlePipPointerUp}
          style={
            pipDragPos
              ? {
                  left: `${pipDragPos.x}px`,
                  top: `${pipDragPos.y}px`,
                  right: "auto",
                  bottom: "auto",
                  touchAction: "none",
                }
              : { touchAction: "none" }
          }
          className={cn(
            "fixed z-[99999] bg-card/95 backdrop-blur-md text-foreground border border-border rounded-2xl p-2.5 sm:p-3 shadow-2xl max-w-[calc(100vw-16px)] select-none cursor-grab active:cursor-grabbing",
            !pipDragPos && "bottom-4 right-4 sm:bottom-6 sm:right-6 animate-in fade-in slide-in-from-bottom-4 duration-200"
          )}
        >
          {/* Drag Grip Handle */}
          <div className="flex items-center justify-center -mt-1 mb-1 text-muted-foreground/70">
            <GripHorizontal className="size-4" />
          </div>

          {(remoteIsOnHold || isOnHold) && (
            <div className="mb-1.5 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-600 dark:text-amber-400 text-[10px] font-bold flex items-center justify-center gap-1">
              <Pause className="size-3" />
              <span>
                {remoteIsOnHold
                  ? `${remoteHoldByName || activeCallTargetName} put call on hold`
                  : "Call On Hold"}
              </span>
            </div>
          )}

          {activeCallType === "video" ? (
            /* VIDEO PIP CARD */
            <div className="flex flex-col gap-2">
              <div className="relative w-48 sm:w-60 aspect-video rounded-xl overflow-hidden bg-background border border-border flex items-center justify-center">
                <video
                  ref={(el) => {
                    if (el && remoteStreamRef.current) {
                      if (el.srcObject !== remoteStreamRef.current) {
                        el.srcObject = remoteStreamRef.current;
                      }
                    }
                  }}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover pointer-events-none"
                />
                {(!remoteStreamRef.current?.getVideoTracks().some((t) => t.enabled) || isVideoOff || remoteIsVideoOff) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-background text-foreground gap-1.5">
                    <div className={cn("size-10 rounded-full flex items-center justify-center font-bold text-xs text-foreground shadow-md", getAvatarColor(activeCallTargetName))}>
                      {(activeCallTargetName || "C").charAt(0).toUpperCase()}
                    </div>
                    <span className="text-[10px] text-foreground font-medium truncate max-w-[120px]">{activeCallTargetName}</span>
                  </div>
                )}
                {/* Header chip on video */}
                <div className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-[9px] text-success font-mono flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-success animate-pulse" />
                  <span>{formatDuration(callDurationSeconds)}</span>
                </div>
              </div>

              {/* PiP Action Toolbar */}
              <div className="flex items-center justify-between px-1">
                <div className="min-w-0 pr-1">
                  <p className="text-xs font-semibold truncate max-w-[100px] text-foreground">{activeCallTargetName}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Button aria-label={isMuted ? "Unmute Mic" : "Mute Mic"}
                    variant="ghost"
                    size="icon"
                    data-testid="pip-btn-mute"
                    className={cn("size-7 rounded-full", isMuted ? "bg-destructive/20 text-destructive" : "text-foreground hover:text-foreground")}
                    onClick={toggleMute}
                    title={isMuted ? "Unmute Mic" : "Mute Mic"}
                  >
                    {isMuted ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                  </Button>
                  <Button aria-label="Pop out OS Picture-in-Picture window (works across tabs & apps)"
                    variant="ghost"
                    size="icon"
                    data-testid="pip-btn-native-pip"
                    className="size-7 rounded-full text-foreground hover:text-foreground hover:bg-muted"
                    onClick={togglePictureInPicture}
                    title="Pop out OS Picture-in-Picture window (works across tabs & apps)"
                  >
                    <PictureInPicture2 className="size-3.5" />
                  </Button>
                  <Button aria-label="Maximize Call Window"
                    variant="ghost"
                    size="icon"
                    data-testid="pip-btn-maximize"
                    className="size-7 rounded-full text-foreground hover:text-foreground hover:bg-muted"
                    onClick={() => setIsCallMinimized(false)}
                    title="Maximize Call Window"
                  >
                    <Maximize2 className="size-3.5" />
                  </Button>
                  <Button aria-label="Hang Up Call"
                    variant="destructive"
                    size="icon"
                    data-testid="pip-btn-hangup"
                    className="size-7 rounded-full bg-destructive hover:bg-destructive text-destructive-foreground"
                    onClick={handleEndCall}
                    title="Hang Up Call"
                  >
                    <PhoneOff className="size-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            /* AUDIO PIP CARD */
            <div className="flex items-center gap-3">
              <div className="relative">
                {activeCallTargetAvatar ? (
                  <img
                    src={activeCallTargetAvatar}
                    alt={activeCallTargetName || "Caller"}
                    className="size-10 rounded-full object-cover shadow-md pointer-events-none"
                  />
                ) : (
                  <div className={cn("size-10 rounded-full flex items-center justify-center font-bold text-sm text-foreground shadow-md", getAvatarColor(activeCallTargetName))}>
                    {(activeCallTargetName || "C").charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 size-3 bg-success rounded-full ring-2 ring-ring animate-pulse" />
              </div>

              <div className="min-w-0 pr-1">
                <p className="text-xs font-semibold truncate max-w-[110px] text-foreground">{activeCallTargetName}</p>
                <div className="flex items-center gap-1.5 text-[10px] text-success font-mono">
                  <span className="size-1.5 rounded-full bg-success animate-ping" />
                  <span>{formatDuration(callDurationSeconds)}</span>
                </div>
              </div>

              <div className="flex items-center gap-1 border-l border-border/80 pl-2">
                <Button aria-label={isMuted ? "Unmute Mic" : "Mute Mic"}
                  variant="ghost"
                  size="icon"
                  data-testid="pip-btn-mute"
                  className={cn("size-7 rounded-full", isMuted ? "bg-destructive/20 text-destructive" : "text-foreground hover:text-foreground")}
                  onClick={toggleMute}
                  title={isMuted ? "Unmute Mic" : "Mute Mic"}
                >
                  {isMuted ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                </Button>

                <Button aria-label="Pop out OS Picture-in-Picture window (works across tabs & apps)"
                  variant="ghost"
                  size="icon"
                  data-testid="pip-btn-native-pip"
                  className="size-7 rounded-full text-foreground hover:text-foreground hover:bg-muted"
                  onClick={togglePictureInPicture}
                  title="Pop out OS Picture-in-Picture window (works across tabs & apps)"
                >
                  <PictureInPicture2 className="size-3.5" />
                </Button>

                <Button aria-label="Maximize Call Window"
                  variant="ghost"
                  size="icon"
                  data-testid="pip-btn-maximize"
                  className="size-7 rounded-full text-foreground hover:text-foreground hover:bg-muted"
                  onClick={() => setIsCallMinimized(false)}
                  title="Maximize Call Window"
                >
                  <Maximize2 className="size-3.5" />
                </Button>

                <Button aria-label="Hang Up Call"
                  variant="destructive"
                  size="icon"
                  data-testid="pip-btn-hangup"
                  className="size-7 rounded-full bg-destructive hover:bg-destructive text-destructive-foreground"
                  onClick={handleEndCall}
                  title="Hang Up Call"
                >
                  <PhoneOff className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* IN-CALL ADD PARTICIPANT MODAL (Phase C2) */}
      <InCallInviteModal
        open={inCallAddParticipantOpen}
        onOpenChange={setInCallAddParticipantOpen}
        callId={activeCallIdRef.current || activeCallId || ""}
        currentUserId={currentUserId}
        activeCallTargetId={activeCallTargetIdRef.current || activeCallTargetId}
        activeParticipantIds={activeCallParticipants.map((p) => p.userId)}
        contacts={contacts.map((c) => ({
          userId: c.userId || c.id,
          name: c.name,
          email: c.email || undefined,
          avatarUrl: c.avatarUrl || null,
          designation: c.designation || undefined,
        }))}
        onInviteColleague={handleInviteColleagueToCall}
      />

      {/* IN-CALL SETTINGS & DEVICE CHOOSER MODAL */}
      <Dialog open={inCallSettingsOpen} onOpenChange={setInCallSettingsOpen}>
        <DialogContent
          className="sm:max-w-md font-sans"
        >
          <DialogHeader>
            <DialogTitle className="font-sans flex items-center gap-2">
              <Settings className="size-5 text-primary" />
              <span>Call & Device Settings</span>
            </DialogTitle>
            <DialogDescription className="font-sans text-xs">
              Switch devices in real-time or inspect WebRTC connection diagnostics.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 space-y-3 font-sans text-xs">
            {/* Microphone Selector */}
            <div className="space-y-1 text-left">
              <label className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
                <Mic className="size-3.5 text-primary" /> Microphone
              </label>
              <select
                value={selectedAudioInputId}
                onChange={(e) => setSelectedAudioInputId(e.target.value)}
                className="w-full bg-background border border-border rounded px-2.5 py-1.5 text-xs"
              >
                {audioInputDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Microphone ${d.deviceId.slice(0, 5)}`}
                  </option>
                ))}
              </select>
            </div>

            {/* Live Mic Level Test */}
            <div className="space-y-1 text-left">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">Input Sensitivity</span>
                <span className="font-mono text-[10px]">{Math.round(micVolumeLevel)}%</span>
              </div>
              <Progress value={micVolumeLevel} className="h-1.5 bg-muted" />
            </div>

            {/* Camera Selector (if video call) */}
            {activeCallType === "video" && (
              <div className="space-y-1 text-left">
                <label className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
                  <Video className="size-3.5 text-primary" /> Camera
                </label>
                <select
                  value={selectedVideoDeviceId}
                  onChange={(e) => setSelectedVideoDeviceId(e.target.value)}
                  className="w-full bg-background border border-border rounded px-2.5 py-1.5 text-xs"
                >
                  {videoInputDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Camera ${d.deviceId.slice(0, 5)}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Speaker Selector & Test Sound */}
            <div className="space-y-1 text-left">
              <label className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
                <Volume2 className="size-3.5 text-primary" /> Audio Output (Speaker)
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={selectedAudioOutputId}
                  onChange={(e) => setAudioOutputDevice(e.target.value)}
                  className="w-full bg-background border border-border rounded px-2.5 py-1.5 text-xs"
                >
                  {audioOutputDevices.length > 0 ? (
                    audioOutputDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Speaker ${d.deviceId.slice(0, 5)}`}
                      </option>
                    ))
                  ) : (
                    <option value="">Default System Speaker</option>
                  )}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={testSpeakerSound}
                  className="h-8 text-xs shrink-0 flex items-center gap-1 border-primary/30 text-primary dark:text-primary"
                >
                  <Volume2 className="size-3 mr-1" /> Test
                </Button>
              </div>
            </div>

            {/* WebRTC Quality Diagnostics */}
            <div className="p-3 rounded-lg bg-muted/50 border border-border space-y-1.5 text-left">
              <p className="font-semibold text-[11px] text-foreground flex items-center gap-1.5">
                <Activity className="size-3.5 text-primary" /> WebRTC Diagnostics
              </p>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <span className="text-muted-foreground block">Latency (RTT):</span>
                  <span className="font-mono font-medium text-foreground">{networkRttMs} ms</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Connection Quality:</span>
                  <span className={cn("font-medium capitalize", networkQuality === "excellent" ? "text-success" : networkQuality === "good" ? "text-warning" : "text-destructive")}>
                    {networkQuality}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Signaling:</span>
                  <span className="font-medium text-foreground">Socket.IO / Pusher Fallback</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Security:</span>
                  <span className="font-medium text-success">DTLS / SRTP 128-bit</span>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="font-sans pt-2 border-t">
            <Button variant="outline" size="sm" onClick={() => setInCallSettingsOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. CALLER BUSY DIALOG */}
      {busyStateData && (
        <Dialog open={!!busyStateData} onOpenChange={() => setBusyStateData(null)}>
          <DialogContent
            className="sm:max-w-sm font-sans text-center"
          >
            <div className="py-4 flex flex-col items-center font-sans space-y-3">
              <div className="size-16 rounded-full bg-warning/15 dark:bg-warning/60 text-warning dark:text-warning flex items-center justify-center shadow-inner">
                <PhoneOff className="size-7" />
              </div>
              <div>
                <h3 className="font-bold text-base text-foreground">User Currently on Another Call</h3>
                <p className="text-xs text-muted-foreground mt-1 px-4 leading-relaxed">
                  <span className="font-semibold text-foreground">{busyStateData.targetName}</span> is actively engaged in a call and cannot accept new invitations right now.
                </p>
              </div>

              <div className="w-full flex flex-col gap-2 pt-2">
                <Button
                  size="sm"
                  className="w-full bg-primary hover:bg-primary text-primary-foreground font-sans flex items-center justify-center gap-1.5"
                  onClick={() => {
                    const targetId = busyStateData.targetUserId;
                    setBusyStateData(null);
                    if (targetId) startDirectConversationMutation.mutate(targetId);
                  }}
                >
                  <MessageSquare className="size-3.5" />
                  <span>Send Direct Message</span>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  className="w-full font-sans"
                  onClick={() => setBusyStateData(null)}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* 6. CALL WAITING FLOATING NOTICE (NON-DESTRUCTIVE FOR BUSY RECEIVER) */}
      {callWaitingNotice && (
        <div className="fixed top-5 right-5 z-[99999] max-w-sm bg-card/95 text-foreground border border-warning/40 rounded-xl p-3 shadow-2xl animate-in slide-in-from-top-4 duration-300 backdrop-blur-md">
          <div className="flex items-start gap-3">
            <div className="size-9 rounded-full bg-warning/20 text-warning flex items-center justify-center shrink-0">
              <PhoneForwarded className="size-4 animate-bounce" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-warning">Call Waiting Notice</p>
                <button
                  onClick={() => setCallWaitingNotice(null)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <p className="text-xs text-foreground mt-0.5 truncate">
                <span className="font-semibold text-foreground">{callWaitingNotice.requestedByName}</span> tried to call you.
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Your current active call was preserved without interruption.</p>
              <div className="flex items-center gap-2 mt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-6 text-[11px] px-2 bg-warning/20 hover:bg-warning/30 text-warning border-warning/30"
                  onClick={() => {
                    const callerId = callWaitingNotice.requestedBy;
                    setCallWaitingNotice(null);
                    if (callerId) {
                      api.post("/api/chat/messages", {
                        recipientId: callerId,
                        content: "I am currently in another call. I'll reach out to you as soon as I'm done.",
                      }).then(() => toast.info("Sent auto-reply to caller")).catch(() => {});
                    }
                  }}
                >
                  Send Quick Note
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 text-[11px] px-2 text-muted-foreground hover:text-foreground"
                  onClick={() => setCallWaitingNotice(null)}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* 7. INCOMING CALL MANAGED GLOBALLY VIA FullScreenIncomingCall */}


      {/* 7b. INCOMING GROUP MEETING DIALOG */}
      <IncomingGroupMeetingDialog
        incoming={incomingGroupMeeting}
        onAccept={handleAcceptGroupMeeting}
        onDecline={handleDeclineGroupMeeting}
      />

      {/* 4b. MULTI-PARTICIPANT GROUP MEETING DIALOG */}
      <MultiParticipantMeetingDialog
        open={isMeetingOpen}
        onOpenChange={setIsMeetingOpen}
        meeting={activeMeeting}
        participants={meetingParticipants}
        currentUserId={currentUserId}
        currentUserName={(currentUser as any)?.profile?.fullName || (currentUser as any)?.name || currentUser?.email || "You"}
        currentUserAvatar={(currentUser as any)?.avatarUrl || null}
        isMuted={meetingIsMuted}
        isVideoOff={meetingIsVideoOff}
        isScreenSharing={meetingIsScreenSharing}
        localStream={meetingLocalStreamRef.current}
        screenStream={meetingScreenStreamRef.current}
        availableColleagues={contacts.map((c) => ({
          id: c.userId || c.id,
          name: c.name || "Colleague",
          email: c.email || undefined,
          avatarUrl: c.avatarUrl || null,
        }))}
        threadMessages={allMessages.map((m) => ({
          id: m.id,
          senderName: m.senderName,
          content: m.content,
          createdAt: m.time,
        }))}
        onToggleMute={handleMeetingToggleMute}
        onToggleVideo={handleMeetingToggleVideo}
        onToggleScreenShare={handleMeetingToggleScreenShare}
        onLeaveMeeting={handleMeetingLeave}
        onEndMeetingForEveryone={handleMeetingEndForEveryone}
        onRemoveParticipant={handleMeetingRemoveParticipant}
        onInviteColleagues={handleMeetingInviteColleagues}
        onSendMessage={handleInMeetingSendMessage}
      />

      {/* 6. CREATE POLL DIALOG */}
      <Dialog open={createPollOpen} onOpenChange={setCreatePollOpen}>
        <DialogContent
          className="sm:max-w-md font-sans"
        >
          <DialogHeader>
            <DialogTitle className="font-sans flex items-center gap-2">
              <BarChart2 className="size-4 text-primary" /> Create a Poll
            </DialogTitle>
            <DialogDescription className="font-sans">
              Ask a question and gather opinions from team members in real-time.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 space-y-3 font-sans">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Question</Label>
              <Input
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="e.g. Which sprint milestone should we tackle first?"
                className="text-xs font-sans"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Options</Label>
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={opt}
                    onChange={(e) => {
                      const updated = [...pollOptions];
                      updated[idx] = e.target.value;
                      setPollOptions(updated);
                    }}
                    placeholder={`Option ${idx + 1}`}
                    className="text-xs font-sans flex-1"
                  />
                  {pollOptions.length > 2 && (
                    <Button aria-label="Close"
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                      className="size-8 text-destructive"
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
              ))}

              {pollOptions.length < 6 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPollOptions((prev) => [...prev, ""])}
                  className="text-xs mt-1"
                >
                  <Plus className="size-3 mr-1" /> Add Option
                </Button>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="poll-multiple"
                  checked={pollAllowMultiple}
                  onCheckedChange={(checked) => setPollAllowMultiple(Boolean(checked))}
                />
                <Label htmlFor="poll-multiple" className="text-xs cursor-pointer font-medium">
                  Allow multiple answers
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="poll-anonymous"
                  data-testid="checkbox-poll-anonymous"
                  checked={pollIsAnonymous}
                  onCheckedChange={(checked) => setPollIsAnonymous(Boolean(checked))}
                />
                <Label htmlFor="poll-anonymous" className="text-xs cursor-pointer font-medium">
                  Anonymous voting (hide individual voter identities)
                </Label>
              </div>
            </div>
          </div>

          <DialogFooter className="font-sans">
            <Button variant="outline" size="sm" onClick={() => setCreatePollOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleCreatePoll}
              className="bg-primary hover:bg-primary text-primary-foreground font-sans"
            >
              Create Poll
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* GLOBAL CHAT & FILE SEARCH DIALOG */}
      <Dialog open={globalSearchOpen} onOpenChange={setGlobalSearchOpen}>
        <DialogContent className="sm:max-w-lg font-sans">
          <DialogHeader>
            <DialogTitle className="font-sans flex items-center gap-2">
              <Search className="size-4 text-primary" />
              <span>Search Messages &amp; Shared Files</span>
            </DialogTitle>
            <DialogDescription className="font-sans text-xs">
              Search across all direct messages and groups you are authorized to access.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1 font-sans">
            <Input
              data-testid="input-global-chat-search"
              value={globalSearchQuery}
              onChange={(e) => setGlobalSearchQuery(e.target.value)}
              placeholder="Type at least 2 characters to search..."
              className="text-xs h-9"
              autoFocus
            />
            <div className="max-h-80 overflow-y-auto space-y-3">
              {isGlobalSearching ? (
                <div className="py-8 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                  <RefreshCw className="size-4 animate-spin text-primary" />
                  <span>Searching authorized threads...</span>
                </div>
              ) : globalSearchQuery.trim().length < 2 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Enter keywords to search message content and file attachments.
                </p>
              ) : globalSearchData.messages.length === 0 && globalSearchData.files.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No matching messages or files found.
                </p>
              ) : (
                <>
                  {globalSearchData.messages.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Messages ({globalSearchData.messages.length})
                      </p>
                      {globalSearchData.messages.map((m: any) => (
                        <div
                          key={m.id}
                          onClick={() => {
                            const tId = m.threadId || "";
                            setActiveThreadId(tId);
                            setActiveThreadTitle(m.threadTitle || m.senderName || "Conversation");
                            if (tId.startsWith("group_")) {
                              setActiveThreadType("group");
                              setActiveGroupId(tId.replace("group_", ""));
                              setActiveTargetUserId("");
                            } else {
                              setActiveThreadType("direct");
                              setActiveGroupId("");
                            }
                            setMobilePane("chat");
                            setGlobalSearchOpen(false);
                          }}
                          className="p-2.5 rounded-lg border border-border/70 hover:bg-muted/60 cursor-pointer text-xs space-y-0.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground">{m.senderName || "Colleague"}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {m.createdAt ? new Date(m.createdAt).toLocaleDateString() : ""}
                            </span>
                          </div>
                          <p className="text-muted-foreground line-clamp-2">{m.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {globalSearchData.files.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Files ({globalSearchData.files.length})
                      </p>
                      {globalSearchData.files.map((f: any, idx: number) => (
                        <div
                          key={f.messageId ? `${f.messageId}_${idx}` : idx}
                          onClick={() => {
                            if (f.threadId) {
                              setActiveThreadId(f.threadId);
                              setMobilePane("chat");
                              setGlobalSearchOpen(false);
                            }
                          }}
                          className="p-2 rounded-lg border border-border/70 hover:bg-muted/60 cursor-pointer text-xs flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {(() => {
                              const fileKind =
                                resolveCanonicalFileKind(f.name || f.fileName) ||
                                resolveCanonicalFileKind(f.mimeType);
                              return fileKind ? (
                                <CanonicalFileIcon kind={fileKind} className="size-4 shrink-0" />
                              ) : (
                                <FileIcon className="size-4 text-primary shrink-0" />
                              );
                            })()}
                            <span className="font-medium truncate">{f.name || f.fileName || "Attachment"}</span>
                          </div>
                          <span className="text-[10px] text-muted-foreground shrink-0">{f.senderName || ""}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* JOIN GROUP VIA INVITE TOKEN DIALOG */}
      <Dialog open={joinInviteOpen} onOpenChange={setJoinInviteOpen}>
        <DialogContent className="sm:max-w-sm font-sans">
          <DialogHeader>
            <DialogTitle className="font-sans">Join Group via Invite Token</DialogTitle>
            <DialogDescription className="font-sans text-xs">
              Paste an invite token shared by a group administrator in your organization.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 font-sans">
            <Input
              data-testid="input-join-invite-token"
              value={joinInviteToken}
              onChange={(e) => setJoinInviteToken(e.target.value)}
              placeholder="Paste invite token..."
              className="text-xs font-mono"
            />
          </div>
          <DialogFooter className="font-sans">
            <Button variant="outline" size="sm" onClick={() => setJoinInviteOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!joinInviteToken.trim() || joinGroupByInviteMutation.isPending}
              onClick={() => joinGroupByInviteMutation.mutate(joinInviteToken.trim())}
              className="bg-primary hover:bg-primary text-primary-foreground"
            >
              {joinGroupByInviteMutation.isPending ? "Joining..." : "Join Group"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 7. EDIT MESSAGE DIALOG */}
      <Dialog open={!!editingMessage} onOpenChange={() => setEditingMessage(null)}>
        <DialogContent
          className="sm:max-w-md font-sans"
        >
          <DialogHeader>
            <DialogTitle className="font-sans">Edit Message</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Input
              value={editingContent}
              onChange={(e) => setEditingContent(e.target.value)}
              className="text-xs font-sans"
            />
          </div>
          <DialogFooter className="font-sans">
            <Button variant="outline" size="sm" onClick={() => setEditingMessage(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleEditMessage}
              className="bg-primary hover:bg-primary text-primary-foreground font-sans"
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 8. FORWARD MESSAGE DIALOG (SEPARATE PERSONAL AND GROUP SECTIONS) */}
      <Dialog
        open={!!forwardMessage}
        onOpenChange={() => {
          setForwardMessage(null);
          setSelectedForwardThreadIds([]);
          setForwardSearch("");
        }}
      >
        <DialogContent
          className="sm:max-w-lg font-sans"
        >
          <DialogHeader>
            <DialogTitle className="font-sans flex items-center justify-between">
              <span>Forward Message</span>
              {selectedForwardThreadIds.length > 0 && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/10 dark:bg-primary text-primary dark:text-primary">
                  {selectedForwardThreadIds.length} selected
                </span>
              )}
            </DialogTitle>
            <DialogDescription className="font-sans">
              Select one or multiple personal and group recipients to forward this message to.
            </DialogDescription>
          </DialogHeader>

          {/* Forward Preview Snippet */}
          {forwardMessage && (
            <div className="p-2.5 rounded-lg bg-muted/60 border border-border/70 text-xs flex items-start gap-2">
              <Share2 className="size-4 text-primary flex-shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground truncate">
                  From: {cleanPersonName(forwardMessage.senderName)}
                </p>
                <p className="text-muted-foreground truncate">{forwardMessage.content || "[Attachment/Media]"}</p>
              </div>
            </div>
          )}

          {/* Recipient Category Tabs: Personal Chats vs Group Chats */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-muted/70 rounded-lg border border-border/50 text-xs">
            <button
              type="button"
              onClick={() => setForwardTab("personal")}
              className={cn(
                "py-1.5 rounded-md font-semibold text-center transition-all cursor-pointer",
                forwardTab === "personal"
                  ? "bg-background text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Personal Chats ({conversations.filter((c) => c.type === "direct").length})
            </button>
            <button
              type="button"
              onClick={() => setForwardTab("group")}
              className={cn(
                "py-1.5 rounded-md font-semibold text-center transition-all cursor-pointer",
                forwardTab === "group"
                  ? "bg-background text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Group Chats ({groups.length})
            </button>
          </div>

          {/* Search & Select All Bar */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={forwardSearch}
                  onChange={(e) => setForwardSearch(e.target.value)}
                  placeholder={forwardTab === "personal" ? "Search personal contacts..." : "Search groups..."}
                  className="pl-8 text-xs h-8 bg-muted/40 font-sans"
                />
              </div>

              {/* Select All / Clear Selection for filtered view */}
              {(() => {
                const candidateThreadIds =
                  forwardTab === "personal"
                    ? conversations
                        .filter((c) => c.type === "direct")
                        .filter((c) => cleanPersonName(c.title).toLowerCase().includes(forwardSearch.toLowerCase()))
                        .map((c) => c.threadId)
                    : groups
                        .filter((g) => cleanPersonName(g.name).toLowerCase().includes(forwardSearch.toLowerCase()))
                        .map((g) => `group_${g.id}`);

                const allSelected =
                  candidateThreadIds.length > 0 &&
                  candidateThreadIds.every((tid) => selectedForwardThreadIds.includes(tid));

                return (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs font-sans whitespace-nowrap"
                    onClick={() => {
                      if (allSelected) {
                        setSelectedForwardThreadIds((prev) =>
                          prev.filter((tid) => !candidateThreadIds.includes(tid))
                        );
                      } else {
                        setSelectedForwardThreadIds((prev) =>
                          Array.from(new Set([...prev, ...candidateThreadIds]))
                        );
                      }
                    }}
                  >
                    {allSelected ? "Clear Filtered" : "Select All"}
                  </Button>
                );
              })()}
            </div>

            {/* Recipient Selection List with Checkboxes */}
            <div className="max-h-60 overflow-y-auto space-y-1.5 border border-border/80 rounded-lg p-2 bg-background">
              {forwardTab === "personal" ? (
                (() => {
                  const directList = conversations
                    .filter((c) => c.type === "direct")
                    .filter((c) => cleanPersonName(c.title).toLowerCase().includes(forwardSearch.toLowerCase()));

                  if (directList.length === 0) {
                    return (
                      <p className="text-center text-xs text-muted-foreground py-6">
                        No personal conversations found.
                      </p>
                    );
                  }

                  return directList.map((c) => {
                    const isChecked = selectedForwardThreadIds.includes(c.threadId);
                    return (
                      <div
                        key={c.threadId}
                        onClick={() => {
                          setSelectedForwardThreadIds((prev) =>
                            isChecked ? prev.filter((id) => id !== c.threadId) : [...prev, c.threadId]
                          );
                        }}
                        className={cn(
                          "p-2 rounded-lg cursor-pointer text-xs flex items-center justify-between border transition-all",
                          isChecked
                            ? "bg-primary/10 dark:bg-primary/60 border-primary/50 text-primary-foreground font-semibold"
                            : "border-transparent hover:bg-muted/60"
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}} // handled by parent onClick
                            className="size-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                          />
                          <Avatar className="size-7 flex-shrink-0">
                            {c.avatarUrl && <AvatarImage src={c.avatarUrl} alt={c.title} />}
                            <AvatarFallback className="text-[10px] font-bold bg-primary text-primary-foreground">
                              {c.avatarLetter}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate">{cleanPersonName(c.title)}</span>
                        </div>
                        <Badge variant="outline" className="text-[10px] text-muted-foreground capitalize">
                          Personal
                        </Badge>
                      </div>
                    );
                  });
                })()
              ) : (
                (() => {
                  const groupList = groups.filter((g) =>
                    cleanPersonName(g.name).toLowerCase().includes(forwardSearch.toLowerCase())
                  );

                  if (groupList.length === 0) {
                    return (
                      <p className="text-center text-xs text-muted-foreground py-6">
                        No group conversations found.
                      </p>
                    );
                  }

                  return groupList.map((g) => {
                    const threadId = `group_${g.id}`;
                    const isChecked = selectedForwardThreadIds.includes(threadId);
                    return (
                      <div
                        key={g.id}
                        onClick={() => {
                          setSelectedForwardThreadIds((prev) =>
                            isChecked ? prev.filter((id) => id !== threadId) : [...prev, threadId]
                          );
                        }}
                        className={cn(
                          "p-2 rounded-lg cursor-pointer text-xs flex items-center justify-between border transition-all",
                          isChecked
                            ? "bg-primary/10 dark:bg-primary/60 border-primary/50 text-primary-foreground font-semibold"
                            : "border-transparent hover:bg-muted/60"
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                            className="size-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                          />
                          <Avatar className="size-7 flex-shrink-0">
                            {g.avatarUrl && <AvatarImage src={g.avatarUrl} alt={g.name} />}
                            <AvatarFallback className="text-[10px] font-bold bg-primary text-primary-foreground">
                              {g.avatarLetter}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <span className="truncate block">{cleanPersonName(g.name)}</span>
                            <span className="text-[10px] text-muted-foreground block">{g.memberCount} members</span>
                          </div>
                        </div>
                        <Badge variant="outline" className="text-[10px] text-muted-foreground capitalize">
                          Group
                        </Badge>
                      </div>
                    );
                  });
                })()
              )}
            </div>
          </div>

          <DialogFooter className="font-sans flex items-center justify-between sm:justify-between pt-2 border-t">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setForwardMessage(null);
                setSelectedForwardThreadIds([]);
                setForwardSearch("");
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={selectedForwardThreadIds.length === 0 || isForwarding}
              onClick={handleBatchForwardMessage}
              className="bg-primary hover:bg-primary text-primary-foreground font-sans flex items-center gap-1.5"
            >
              <Share2 className="size-3.5" />
              <span>
                {isForwarding
                  ? "Forwarding..."
                  : selectedForwardThreadIds.length > 0
                  ? `Forward (${selectedForwardThreadIds.length})`
                  : "Select Recipients"}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 9. IN-APP ATTACHMENT VIEWER MODAL (IMAGES, PDFS & DOCUMENTS) */}
      {activeViewer && activeViewer.items.length > 0 && (() => {
        const currentItem = activeViewer.items[activeViewer.currentIndex] || activeViewer.items[0];
        const fileName = currentItem.name || "Attachment";
        const fileExt = fileName.split(".").pop()?.toLowerCase() || "";
        const mime = currentItem.mimeType || "";
        const isImg = mime.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "heic", "heif"].includes(fileExt);
        const isVideo = mime.startsWith("video/") || ["mp4", "webm", "mov", "m4v", "ogg"].includes(fileExt);
        const isPdf = mime === "application/pdf" || fileExt === "pdf";
        const viewerFileKind =
          resolveCanonicalFileKind(fileName) ||
          resolveCanonicalFileKind(mime);
        const hasPrev = activeViewer.currentIndex > 0;
        const hasNext = activeViewer.currentIndex < activeViewer.items.length - 1;

        return (
          <Dialog
            open={!!activeViewer}
            onOpenChange={(open) => {
              if (!open) setActiveViewer(null);
            }}
          >
            <DialogContent
              className="sm:max-w-4xl max-w-[95vw] h-[85vh] max-h-[85vh] p-0 overflow-hidden flex flex-col bg-background border shadow-2xl font-sans"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-2.5 border-b bg-muted/40 flex-shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  {isImg ? (
                    <ImageIcon className="size-4 text-primary flex-shrink-0" />
                  ) : viewerFileKind ? (
                    <CanonicalFileIcon kind={viewerFileKind} className="size-4 flex-shrink-0" />
                  ) : (
                    <FileIcon className="size-4 text-accent-foreground flex-shrink-0" />
                  )}
                  <div className="truncate">
                    <p className="text-xs font-semibold text-foreground truncate max-w-sm sm:max-w-md">
                      {fileName}
                    </p>
                    {currentItem.size ? (
                      <p className="text-[10px] text-muted-foreground">
                        {formatFileSize(currentItem.size)}
                        {activeViewer.items.length > 1 && ` • ${activeViewer.currentIndex + 1} of ${activeViewer.items.length}`}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {isImg && (
                    <div className="flex items-center gap-1 mr-2 bg-background border rounded-md px-1 py-0.5">
                      <Button aria-label="Zoom Out"
                        size="icon"
                        variant="ghost"
                        className="size-6"
                        onClick={() => setActiveViewer((prev) => prev ? { ...prev, zoom: Math.max(0.5, prev.zoom - 0.25) } : null)}
                        title="Zoom Out"
                      >
                        <ZoomOut className="size-3.5" />
                      </Button>
                      <span className="text-[11px] font-mono px-1">
                        {Math.round(activeViewer.zoom * 100)}%
                      </span>
                      <Button aria-label="Zoom In"
                        size="icon"
                        variant="ghost"
                        className="size-6"
                        onClick={() => setActiveViewer((prev) => prev ? { ...prev, zoom: Math.min(3, prev.zoom + 0.25) } : null)}
                        title="Zoom In"
                      >
                        <ZoomIn className="size-3.5" />
                      </Button>
                      <Button aria-label="Reset Zoom"
                        size="icon"
                        variant="ghost"
                        className="size-6"
                        onClick={() => setActiveViewer((prev) => prev ? { ...prev, zoom: 1 } : null)}
                        title="Reset Zoom"
                      >
                        <RotateCcw className="size-3" />
                      </Button>
                    </div>
                  )}

                  <a
                    href={sanitizeSafeMediaUrl(currentItem.url)}
                    download={fileName}
                    className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded border border-input bg-background hover:bg-accent text-foreground font-medium transition-colors"
                  >
                    <Download className="size-3.5" />
                    <span className="hidden sm:inline">Download</span>
                  </a>

                  <Button aria-label="Close (Esc)"
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    onClick={() => setActiveViewer(null)}
                    title="Close (Esc)"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </div>

              {/* Viewer Body */}
              <div className="flex-1 relative bg-muted/20 flex items-center justify-center overflow-auto p-4 select-none">
                {isImg ? (
                  <div className="w-full h-full flex items-center justify-center overflow-auto">
                    <img
                      src={sanitizeSafeMediaUrl(currentItem.url)}
                      alt={fileName}
                      style={{
                        transform: `scale(${activeViewer.zoom})`,
                        transformOrigin: "center center",
                        transition: "transform 0.15s ease-out",
                      }}
                      className="max-h-full max-w-full object-contain rounded shadow-sm select-none"
                    />
                  </div>
                ) : isVideo ? (
                  <div className="w-full h-full flex items-center justify-center bg-black rounded-md overflow-hidden">
                    <video
                      src={sanitizeSafeMediaUrl(currentItem.url)}
                      controls
                      autoPlay
                      playsInline
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : isPdf && sanitizeSafeMediaUrl(currentItem.url) !== "#" ? (
                  <div className="w-full h-full bg-background rounded-md overflow-hidden border">
                    <iframe
                      src={sanitizeSafeMediaUrl(currentItem.url)}
                      title={fileName}
                      className="w-full h-full border-none"
                    />
                  </div>
                ) : (
                  <div className="max-w-md w-full bg-background p-6 rounded-xl border shadow-sm text-center space-y-4">
                    <div className="size-16 rounded-2xl bg-accent/15 dark:bg-accent/40 text-accent-foreground flex items-center justify-center mx-auto border border-accent/30">
                      {viewerFileKind ? (
                        <CanonicalFileIcon kind={viewerFileKind} className="size-9" />
                      ) : (
                        <FileIcon className="size-8" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground break-all">{fileName}</h4>
                      <p className="text-xs text-muted-foreground mt-1">
                        {fileExt.toUpperCase()} Document • {currentItem.size ? formatFileSize(currentItem.size) : "Standard format"}
                      </p>
                      <p className="text-[11px] text-muted-foreground/80 mt-2">
                        In-app secure preview. You can safely download and open this document with your installed software.
                      </p>
                    </div>
                    <div className="pt-2 flex justify-center gap-2">
                      <a
                        href={sanitizeSafeMediaUrl(currentItem.url)}
                        download={fileName}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary text-primary-foreground text-xs font-semibold shadow-xs transition-colors"
                      >
                        <Download className="size-4" /> Download Document
                      </a>
                    </div>
                  </div>
                )}

                {/* Left/Right Navigation Buttons */}
                {hasPrev && (
                  <Button aria-label="Previous Attachment (Left Arrow)"
                    size="icon"
                    variant="outline"
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full size-9 bg-background/90 shadow-md hover:bg-background z-10"
                    onClick={() => setActiveViewer((prev) => prev ? { ...prev, currentIndex: prev.currentIndex - 1, zoom: 1 } : null)}
                    title="Previous Attachment (Left Arrow)"
                  >
                    <ChevronLeft className="size-5" />
                  </Button>
                )}
                {hasNext && (
                  <Button aria-label="Next Attachment (Right Arrow)"
                    size="icon"
                    variant="outline"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full size-9 bg-background/90 shadow-md hover:bg-background z-10"
                    onClick={() => setActiveViewer((prev) => prev ? { ...prev, currentIndex: prev.currentIndex + 1, zoom: 1 } : null)}
                    title="Next Attachment (Right Arrow)"
                  >
                    <ChevronRight className="size-5" />
                  </Button>
                )}
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}

      {/* 10. MEDIA LIBRARY PICKER MODAL */}
      <MediaPickerModal
        open={mediaPickerOpen}
        onOpenChange={setMediaPickerOpen}
        onSelect={handleSelectFromMediaLibrary}
        allowedTypes={mediaPickerPurpose === "composer" ? undefined : ["image/*"]}
        title={
          mediaPickerPurpose === "composer"
            ? "Choose Attachment from Media Library"
            : "Choose Group Avatar from Media Library"
        }
      />

      {/* 10b. CHAT ATTACHMENT DROPZONE MODAL */}
      <Dialog open={fileDropModalOpen} onOpenChange={setFileDropModalOpen}>
        <DialogContent className="sm:max-w-lg font-sans">
          <DialogHeader>
            <DialogTitle className="text-base font-bold font-sans flex items-center gap-2">
              <Paperclip className="size-4 text-primary" />
              Attach Files to Conversation
            </DialogTitle>
            <DialogDescription className="text-xs font-sans">
              Drag &amp; drop or browse documents, images, videos, or PDFs (max 30 MB per file). Attached files appear in the composer preview before sending.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2">
            <AnimatedFileUpload
              variant="compact"
              title="Drop or browse chat attachments"
              subtitle="Documents, images, videos & PDF · Max 30 MB per file"
              badgeLabel="Chat Upload"
              multiple={true}
              maxSizeBytes={30 * 1024 * 1024}
              onFilesSelected={(files) => {
                handleFilesSelected(files);
              }}
            />
          </div>

          <DialogFooter className="flex flex-row items-center justify-between gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs gap-1.5"
              onClick={() => {
                setFileDropModalOpen(false);
                setMediaPickerPurpose("composer");
                setMediaPickerOpen(true);
              }}
            >
              <FolderIcon className="size-3.5" />
              Media Library
            </Button>
            <Button
              type="button"
              size="sm"
              className="text-xs"
              onClick={() => setFileDropModalOpen(false)}
            >
              Done ({composerAttachments.length} attached)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* 10. CALLER DETAILS MODAL */}
      {viewCallerDetails && (
        <Dialog open={!!viewCallerDetails} onOpenChange={() => setViewCallerDetails(null)}>
          <DialogContent
            className="sm:max-w-md font-sans"
          >
            <DialogHeader>
              <DialogTitle className="text-base font-bold font-sans">Caller Details</DialogTitle>
            </DialogHeader>

            <div className="space-y-4 py-2 font-sans">
              <div className="p-4 rounded-xl bg-muted/40 border text-center space-y-3">
                <div className="size-16 rounded-full mx-auto overflow-hidden bg-muted border-2 border-primary/20 flex items-center justify-center font-bold text-xl text-foreground bg-primary">
                  {viewCallerDetails.callerAvatarUrl ? (
                    <img
                      src={viewCallerDetails.callerAvatarUrl}
                      alt={viewCallerDetails.callerName}
                      className="size-full object-cover"
                    />
                  ) : (
                    viewCallerDetails.callerName.charAt(0).toUpperCase()
                  )}
                </div>

                <div className="flex items-center justify-center gap-3">
                  <Button aria-label="Video Call"
                    size="icon"
                    variant="outline"
                    className="size-9 rounded-full hover:bg-primary/10 hover:text-primary"
                    title="Video Call"
                    onClick={() => {
                      setViewCallerDetails(null);
                      handleInitiateCall(
                        "video",
                        activeTargetUserId || currentUserId,
                        viewCallerDetails.callerName,
                        viewCallerDetails.callerPhone,
                        viewCallerDetails.callerEmail || ""
                      );
                    }}
                  >
                    <Video className="size-4" />
                  </Button>
                  <Button aria-label="Audio Call"
                    size="icon"
                    variant="outline"
                    className="size-9 rounded-full hover:bg-primary/10 hover:text-primary"
                    title="Audio Call"
                    onClick={() => {
                      setViewCallerDetails(null);
                      handleInitiateCall(
                        "audio",
                        activeTargetUserId || currentUserId,
                        viewCallerDetails.callerName,
                        viewCallerDetails.callerPhone,
                        viewCallerDetails.callerEmail || ""
                      );
                    }}
                  >
                    <Phone className="size-4" />
                  </Button>
                </div>
              </div>

              <div className="divide-y text-xs">
                <div className="py-2 flex items-center justify-between">
                  <span className="text-muted-foreground">Phone Number</span>
                  <span className="font-semibold text-foreground font-mono">{viewCallerDetails.callerPhone}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-muted-foreground">Email Address</span>
                  <span className="font-medium text-foreground">{viewCallerDetails.callerEmail || "—"}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-muted-foreground">Call Direction</span>
                  <span className="font-semibold capitalize text-foreground">{viewCallerDetails.callType}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-muted-foreground">Session Duration</span>
                  <span className="font-mono text-primary font-bold">
                    {formatDuration(viewCallerDetails.durationSeconds)}
                  </span>
                </div>
              </div>
            </div>

            <DialogFooter className="font-sans">
              <Button variant="outline" size="sm" onClick={() => setViewCallerDetails(null)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* 11. SCHEDULE MEETING MODAL (Unified Calendar Meeting Flow) */}
      <Dialog
        open={scheduleMeetingOpen}
        onOpenChange={(nextOpen) => {
          setScheduleMeetingOpen(nextOpen);
          if (!nextOpen) {
            setShowMeetingTzPicker(false);
            setMeetingTimezone("");
            setMeetingConflict(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto font-sans">
          <DialogHeader>
            <DialogTitle className="text-base font-bold font-sans flex items-center gap-2">
              <CalendarPlus className="size-4 text-primary" /> Schedule Calendar Meeting
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground font-sans">
              Schedules an official Calendar meeting with room check, conflict detection, reminders, and participant invites.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2 text-xs font-sans">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Meeting Title *</Label>
              <Input
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                placeholder="e.g. Sprint Sync & Architecture Review"
                className="text-xs font-sans"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description / Agenda</Label>
              <Input
                value={meetingDescription}
                onChange={(e) => setMeetingDescription(e.target.value)}
                placeholder="Brief agenda or discussion topics"
                className="text-xs font-sans"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Start Date *</Label>
                <DatePickerInput
                  value={effectiveMeetingStartDate}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setMeetingStartDate(nextVal);
                    if (!meetingEndDate || meetingEndDate < nextVal) {
                      setMeetingEndDate(nextVal);
                    }
                    setMeetingConflict(null);
                  }}
                  className="text-xs font-sans"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Start Time (12h) *</Label>
                <TimeSelect12h
                  value={meetingStartTime}
                  onChange={(val) => {
                    setMeetingStartTime(val);
                    setMeetingConflict(null);
                  }}
                  aria-label="Meeting start time"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">End Date *</Label>
                <DatePickerInput
                  value={effectiveMeetingEndDate}
                  min={effectiveMeetingStartDate || undefined}
                  onChange={(e) => {
                    setMeetingEndDate(e.target.value);
                    setMeetingConflict(null);
                  }}
                  className="text-xs font-sans"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">End Time (12h) *</Label>
                <TimeSelect12h
                  value={meetingEndTime}
                  onChange={(val) => {
                    setMeetingEndTime(val);
                    setMeetingConflict(null);
                  }}
                  aria-label="Meeting end time"
                />
              </div>
            </div>

            <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 flex items-center justify-between gap-2">
              <div className="text-[11px] text-muted-foreground">
                Organization Timezone:{" "}
                <span className="font-mono font-semibold text-foreground">{effectiveMeetingTimezone}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !showMeetingTzPicker;
                  setShowMeetingTzPicker(next);
                  if (next && !meetingTimezone) {
                    setMeetingTimezone(tenantDefaultTimezone);
                  }
                }}
                className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                {showMeetingTzPicker ? "Use Org Default" : "Change"}
              </button>
            </div>

            {showMeetingTzPicker && (
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Event Timezone</Label>
                <Select value={effectiveMeetingTimezone} onValueChange={setMeetingTimezone}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    {getSelectableTimeZones(effectiveMeetingTimezone, tenantDefaultTimezone).map((tz) => (
                      <SelectItem key={tz.value} value={tz.value} className="text-xs">
                        {tz.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Meeting Room</Label>
                <Select
                  value={meetingRoomId}
                  onValueChange={(val) => {
                    setMeetingRoomId(val);
                    setMeetingConflict(null);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="No physical room" />
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    <SelectItem value="none">No physical room</SelectItem>
                    {chatMeetingRooms.map((room) => (
                      <SelectItem key={room.id} value={room.id} className="text-xs">
                        {room.name}
                        {room.capacity ? ` (${room.capacity} seats)` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Location</Label>
                <Input
                  value={meetingLocation}
                  onChange={(e) => setMeetingLocation(e.target.value)}
                  placeholder="e.g. Boardroom A / Remote"
                  className="text-xs font-sans h-8"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Visibility</Label>
                <Select
                  value={meetingVisibility}
                  onValueChange={(v) => setMeetingVisibility(v as "private" | "team" | "organization")}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="team">Team</SelectItem>
                    <SelectItem value="organization">Organization</SelectItem>
                    <SelectItem value="private">Private</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Reminder</Label>
                <Select
                  value={String(meetingReminderMinutes)}
                  onValueChange={(v) => setMeetingReminderMinutes(Number(v) || 0)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">5 mins before</SelectItem>
                    <SelectItem value="15">15 mins before</SelectItem>
                    <SelectItem value="30">30 mins before</SelectItem>
                    <SelectItem value="60">1 hour before</SelectItem>
                    <SelectItem value="0">No reminder</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <MeetingAddonSelector
              selectedProvider={meetingProviderId}
              onSelectProvider={setMeetingProviderId}
              meetingLink={meetingLinkInput}
              onMeetingLinkChange={setMeetingLinkInput}
              meetingOptions={meetingControls}
              onMeetingOptionsChange={setMeetingControls}
              title={meetingTitle}
              startIso={zonedWallClockToIso(
                effectiveMeetingStartDate,
                meetingStartTime,
                effectiveMeetingTimezone,
              )}
              durationMinutes={(() => {
                const s = new Date(
                  zonedWallClockToIso(effectiveMeetingStartDate, meetingStartTime, effectiveMeetingTimezone),
                ).getTime();
                const e = new Date(
                  zonedWallClockToIso(effectiveMeetingEndDate, meetingEndTime, effectiveMeetingTimezone),
                ).getTime();
                if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return 60;
                return Math.max(15, Math.min(1440, Math.round((e - s) / 60000)));
              })()}
              attendeeEmails={contacts
                .filter((c) => meetingSelectedAttendees.includes(c.userId || c.id))
                .map((c) => c.email)
                .filter((e): e is string => typeof e === "string" && e.trim().length > 0)}
              onProvisionedRoom={(room) => {
                if (room.passcode && !meetingDescription.includes(`Passcode: ${room.passcode}`)) {
                  setMeetingDescription((prev) =>
                    [prev.trim(), `Passcode: ${room.passcode}`].filter(Boolean).join("\n"),
                  );
                }
              }}
            />

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Select Participants ({meetingSelectedAttendees.length} selected)
              </Label>
              <div className="max-h-36 overflow-y-auto border rounded-md p-2 space-y-1.5 bg-muted/20">
                {contacts.length === 0 ? (
                  <p className="text-muted-foreground text-[11px] py-1">No colleagues available</p>
                ) : (
                  contacts.map((c) => {
                    const attendeeId = c.userId || c.id;
                    const isChecked = meetingSelectedAttendees.includes(attendeeId);
                    return (
                      <label
                        key={c.id}
                        className="flex items-center gap-2 p-1 rounded hover:bg-muted/50 cursor-pointer"
                      >
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={(checked) => {
                            setMeetingConflict(null);
                            if (checked) {
                              setMeetingSelectedAttendees((prev) => [...prev, attendeeId]);
                            } else {
                              setMeetingSelectedAttendees((prev) => prev.filter((id) => id !== attendeeId));
                            }
                          }}
                        />
                        <div className="flex items-center gap-2 min-w-0">
                          {c.avatarUrl ? (
                            <img src={c.avatarUrl} alt={c.name} className="size-5 rounded-full object-cover" />
                          ) : (
                            <span className="size-5 rounded-full bg-primary text-primary-foreground text-[9px] flex items-center justify-center font-bold">
                              {c.avatarLetter}
                            </span>
                          )}
                          <span className="text-xs font-medium text-foreground truncate">{c.name}</span>
                          <span className="text-[10px] text-muted-foreground truncate">({c.designation || c.email})</span>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            {meetingConflict && meetingConflict.hasConflict && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-1.5">
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Scheduling Conflict Detected
                </p>
                {(meetingConflict.attendeeConflicts || []).slice(0, 3).map((c, i) => (
                  <p key={`att-c-${i}`} className="text-[11px] text-amber-700 dark:text-amber-300">
                    • {c.attendeeName || "Participant"} busy:{" "}
                    {c.conflictingEventTitle || c.reason || "Existing event"}
                  </p>
                ))}
                {(meetingConflict.roomConflicts || []).slice(0, 2).map((r, i) => (
                  <p key={`room-c-${i}`} className="text-[11px] text-amber-700 dark:text-amber-300">
                    • Room busy: {r.roomName || "Selected room"} (
                    {r.conflictingEventTitle || r.conflictingTitle || r.reason || "Reserved"})
                  </p>
                ))}
              </div>
            )}
          </div>

          <DialogFooter className="font-sans gap-2">
            <Button variant="outline" size="sm" onClick={() => setScheduleMeetingOpen(false)}>
              Cancel
            </Button>
            {meetingConflict && meetingConflict.hasConflict && allowConflictOverride && (
              <Button
                variant="outline"
                size="sm"
                disabled={scheduleMeetingMutation.isPending}
                onClick={() => handleChatScheduleSubmit(true)}
                className="border-amber-500 text-amber-700 hover:bg-amber-500/10"
              >
                Schedule Anyway
              </Button>
            )}
            <Button
              size="sm"
              disabled={scheduleMeetingMutation.isPending}
              onClick={() => handleChatScheduleSubmit(false)}
              className="bg-primary hover:bg-primary text-primary-foreground font-sans gap-1.5"
            >
              {scheduleMeetingMutation.isPending ? (
                <RefreshCw className="size-3.5 animate-spin" />
              ) : (
                <CalendarPlus className="size-3.5" />
              )}
              Schedule Event
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 13. TRANSFER OWNERSHIP MODAL */}
      <Dialog open={transferOwnershipOpen} onOpenChange={setTransferOwnershipOpen}>
        <DialogContent
          className="sm:max-w-md font-sans"
        >
          <DialogHeader>
            <DialogTitle className="text-base font-bold font-sans">Transfer Group Ownership</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground font-sans">
              Choose a group member to become the new group owner. You will retain admin privileges.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs font-sans">
            <div className="p-3 bg-warning/15 dark:bg-warning/30 border border-warning/30 dark:border-warning/50 rounded-lg text-warning dark:text-warning text-xs">
              <strong>Important:</strong> Group ownership gives full administrative control. Only transfer ownership to trusted team members.
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Select New Owner</Label>
              <select
                value={selectedNewOwnerId}
                onChange={(e) => setSelectedNewOwnerId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring font-sans"
              >
                <option value="">-- Choose Member --</option>
                {activeGroup?.members
                  ?.filter((m) => m.userId !== currentUserId)
                  .map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name} ({m.role})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <DialogFooter className="font-sans">
            <Button variant="outline" size="sm" onClick={() => setTransferOwnershipOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!selectedNewOwnerId || transferOwnershipMutation.isPending}
              onClick={() => {
                if (!activeGroupId || !selectedNewOwnerId) return;
                transferOwnershipMutation.mutate({
                  groupId: activeGroupId,
                  newOwnerId: selectedNewOwnerId,
                });
              }}
              className="bg-warning hover:bg-warning text-foreground font-sans"
            >
              Confirm Ownership Transfer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 14. LEAVE GROUP MODAL (WITH LAST-ADMIN SAFETY) */}
      <Dialog open={leaveGroupOpen} onOpenChange={setLeaveGroupOpen}>
        <DialogContent variant="modal"
          className="sm:max-w-md font-sans"
        >
          <DialogHeader>
            <DialogTitle className="text-base font-bold font-sans">Leave Group</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground font-sans">
              Confirm leaving &quot;{activeGroup?.name}&quot;.
            </DialogDescription>
          </DialogHeader>

          {(() => {
            const adminCount =
              activeGroup?.members?.filter((m) => m.role === "admin" || m.role === "owner").length || 0;
            const isUserAdminOrOwner = activeGroup?.members?.some(
              (m) => m.userId === currentUserId && (m.role === "admin" || m.role === "owner")
            );
            const isLastAdmin =
              isUserAdminOrOwner && adminCount <= 1 && (activeGroup?.members?.length || 0) > 1;

            return (
              <div className="space-y-3 py-2 text-xs font-sans">
                {isLastAdmin ? (
                  <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-lg text-destructive text-xs space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertCircle className="size-4" /> Cannot Leave as Last Administrator
                    </p>
                    <p>
                      You are currently the only owner/admin in this group. You must promote another member to admin or transfer ownership before leaving.
                    </p>
                  </div>
                ) : (
                  <p className="text-muted-foreground">
                    Are you sure you want to leave this group? You will no longer receive notifications or messages from this group conversation.
                  </p>
                )}

                <DialogFooter className="font-sans pt-2">
                  <Button variant="outline" size="sm" onClick={() => setLeaveGroupOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={isLastAdmin || leaveGroupMutation.isPending}
                    onClick={() => {
                      if (!activeGroupId) return;
                      leaveGroupMutation.mutate(activeGroupId);
                    }}
                  >
                    Leave Group
                  </Button>
                </DialogFooter>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Google Maps Location Picker Modal */}
      <LocationPickerDialog
        open={locationPickerOpen}
        onOpenChange={setLocationPickerOpen}
        onSendLocation={handleSendLocation}
        isSending={isSendingLocation}
      />

      {/* Relocated Flow Modals: Schedule Message (Composer), Disappearing (Conversation Settings), Starred */}
      <ScheduleMessageDialog
        open={scheduleMsgOpen}
        onOpenChange={setScheduleMsgOpen}
        threadId={activeThreadId}
        recipientLabel={activeGroup?.name || activeThreadTitle}
        initialContent={messageInput}
        onScheduled={() => {
          setMessageInput("");
          setScheduleMsgOpen(false);
        }}
      />

      <DisappearingMessagesDialog
        open={disappearOpen}
        onOpenChange={setDisappearOpen}
        threadId={activeThreadId}
        threadTitle={activeGroup?.name || activeThreadTitle}
        currentTtlSeconds={activeConversationItem?.disappearingTtlSeconds || 0}
      />

      <StarredMessagesDialog open={starredOpen} onOpenChange={setStarredOpen} />
    </div>
  );
}
