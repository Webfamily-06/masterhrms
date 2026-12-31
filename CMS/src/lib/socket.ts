import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { useCurrentProfile, useSession } from "./session";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { api, getAuthToken, hasActiveAuthSession } from "./api";

const RAW_API_URL =
  typeof process !== "undefined"
    ? process.env.NEXT_PUBLIC_API_URL || process.env.VITE_API_URL || ""
    : "";

// Derive the base origin from the API URL (strips /api suffix).
// Used for Pusher authEndpoint and legacy Socket.IO when an explicit socket URL is set.
const DERIVED_BASE_URL = RAW_API_URL
  ? RAW_API_URL.replace(/\/api\/?$/, "")
  : (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1")
  ? window.location.origin
  : (typeof window !== "undefined" ? window.location.origin : (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:4000"));

// SOCKET_URL is only set when a dedicated Socket.IO server is explicitly configured.
// On Vercel serverless (no NEXT_PUBLIC_SOCKET_URL), this is null and Socket.IO is disabled.
const EXPLICIT_SOCKET_URL =
  typeof process !== "undefined"
    ? process.env.NEXT_PUBLIC_SOCKET_URL || ""
    : "";

const IS_LOCAL =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname.endsWith(".localhost"));

// null = no Socket.IO server available (Vercel serverless without explicit socket URL).
// When null, getSocketClient() returns a disabled no-op-like socket.
const SOCKET_URL: string | null = EXPLICIT_SOCKET_URL
  ? EXPLICIT_SOCKET_URL
  : (IS_LOCAL && process.env.NODE_ENV !== "production")
  ? "http://127.0.0.1:4000"
  : null;

// Stable base URL for Pusher auth — always available regardless of Socket.IO status.
/**
 * Resolves the authoritative Pusher authentication endpoint.
 * In production (Vercel, custom domain), uses window.location.origin when NEXT_PUBLIC_API_URL is absent.
 */
export function getPusherAuthEndpoint(): string {
  if (RAW_API_URL) {
    const origin = RAW_API_URL.replace(/\/api\/?$/, "");
    return `${origin}/api/pusher/auth`;
  }
  if (typeof window !== "undefined") {
    if (process.env.NODE_ENV !== "production" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
      return "http://127.0.0.1:4000/api/pusher/auth";
    }
    return `${window.location.origin}/api/pusher/auth`;
  }
  const serverOrigin = process.env.INTERNAL_API_URL || process.env.SERVER_URL || (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:4000");
  return serverOrigin ? `${serverOrigin.replace(/\/+$/, "")}/api/pusher/auth` : "/api/pusher/auth";
}

let globalSocket: Socket | null = null;

/** Returns true when Socket.IO is intentionally disabled on this deployment. */
export function isSocketDisabled(): boolean {
  return SOCKET_URL === null;
}

export function getSocketClient(): Socket {
  // When no Socket.IO server is available (e.g. Vercel serverless), return a disconnected
  // socket that does NOT auto-connect and does NOT retry, preventing 404 reconnect loops.
  if (SOCKET_URL === null) {
    if (!globalSocket) {
      // Create a disabled socket that never connects (autoConnect: false, no retries)
      globalSocket = io({
        autoConnect: false,
        reconnection: false,
      });
    }
    return globalSocket;
  }

  if (!globalSocket) {
    globalSocket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      withCredentials: true,
      auth: (callback) =>
        callback({
          token: typeof window !== "undefined" ? getAuthToken() || null : null,
        }),
      autoConnect:
        typeof window !== "undefined" && hasActiveAuthSession(),
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
    globalSocket.on("connect", () => {
      // Socket connected
    });
    globalSocket.on("connect_error", () => {
      // Non-fatal transport fallback handles transient reconnects quietly
    });
    if (typeof window !== "undefined") (window as any).__socket = globalSocket;
    const reconnect = () => {
      globalSocket?.disconnect();
      if (hasActiveAuthSession()) {
        globalSocket?.connect();
      }
    };
    window.addEventListener("auth-token-changed", reconnect);
    window.addEventListener("storage", (event) => {
      if (event.key === "hrms_auth_token") reconnect();
    });
  }
  return globalSocket;
}

export type NotificationCategory =
  | "punch"
  | "leave"
  | "payroll"
  | "chat"
  | "calendar"
  | "system";

export type RealtimeNotification = {
  id: string;
  title: string;
  description: string;
  type: NotificationCategory;
  timestamp: string;
  read: boolean;
  linkTo?: string | null;
  imageUrl?: string | null;
  category?: string | null;
  highPriority?: boolean;
  metadataJson?: Record<string, any> | null;
};

/**
 * Accurately normalizes any backend module, event, or notification type into canonical category
 */
export function normalizeNotificationType(rawType?: string | null): NotificationCategory {
  if (!rawType) return "system";
  const lower = String(rawType).toLowerCase().trim();

  if (
    lower.includes("calendar") ||
    lower.includes("meeting") ||
    lower.includes("schedule") ||
    lower.startsWith("event_")
  ) {
    return "calendar";
  }
  if (
    lower.includes("punch") ||
    lower.includes("attendance") ||
    lower.includes("clock") ||
    lower.includes("biometric")
  ) {
    return "punch";
  }
  if (
    lower.includes("leave") ||
    lower.includes("vacation") ||
    lower.includes("holiday") ||
    lower.includes("time_off")
  ) {
    return "leave";
  }
  if (
    lower.includes("payroll") ||
    lower.includes("salary") ||
    lower.includes("payslip") ||
    lower.includes("invoice") ||
    lower.includes("payment") ||
    lower.includes("billing")
  ) {
    return "payroll";
  }
  if (lower.includes("chat") || lower.includes("message") || lower.includes("dm")) {
    return "chat";
  }
  return "system";
}

// Module-level in-memory cache and subscribers to prevent duplicate subscriptions and state divergence
let memoryNotifications: RealtimeNotification[] = [];
const subscribers = new Set<(items: RealtimeNotification[]) => void>();
const recentOsNotifTags = new Map<string, number>();

/**
 * Inflates gzip-compressed Pusher envelopes (`{ __gz }`) produced by the backend for payloads
 * above Pusher's 10KB limit (e.g. WebRTC SDP renegotiation offers during screen sharing).
 */
export async function decodePusherPayload(data: any): Promise<any> {
  if (!data || typeof data !== "object" || typeof data.__gz !== "string") return data;
  try {
    const binary = atob(data.__gz);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const DS = (globalThis as any).DecompressionStream;
    if (!DS) return data;
    const stream = new Blob([bytes]).stream().pipeThrough(new DS("gzip"));
    const text = await new Response(stream).text();
    return JSON.parse(text);
  } catch {
    return data;
  }
}

export function showBackgroundOsNotification(
  title: string,
  body: string,
  tag: string,
  linkTo: string = "/chat",
  requireInteraction: boolean = false,
  imageUrl?: string | null
) {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }
  const isBackground = document.visibilityState === "hidden" || !document.hasFocus();
  if (!isBackground) return;

  const now = Date.now();
  const prev = recentOsNotifTags.get(tag);
  if (prev && now - prev < 15000) return;
  recentOsNotifTags.set(tag, now);

  try {
    const resolvedImage =
      imageUrl && imageUrl.trim()
        ? imageUrl.startsWith("/uploads/")
          ? `/api${imageUrl}`
          : imageUrl
        : undefined;

    const notifyViaWindowApi = () => {
      try {
        new Notification(title, {
          body,
          icon: "/assets/img/apple-icon.png",
          ...(resolvedImage ? { image: resolvedImage } : {}),
          tag,
        } as NotificationOptions);
      } catch {}
    };

    if ("serviceWorker" in navigator && typeof navigator.serviceWorker.getRegistration === "function") {
      navigator.serviceWorker
        .getRegistration("/")
        .then((reg) => {
          if (reg && reg.active && typeof reg.showNotification === "function") {
            return reg
              .showNotification(title, {
                body,
                icon: "/assets/img/apple-icon.png",
                badge: "/assets/img/favicon.png",
                ...(resolvedImage ? { image: resolvedImage } : {}),
                tag,
                renotify: true,
                requireInteraction,
                data: {
                  actionUrl: linkTo,
                  url: linkTo,
                  linkTo,
                  ...(resolvedImage ? { imageUrl: resolvedImage } : {}),
                },
              } as any)
              .catch(() => notifyViaWindowApi());
          }
          notifyViaWindowApi();
        })
        .catch(() => notifyViaWindowApi());
    } else {
      notifyViaWindowApi();
    }
  } catch {}
}

let activeNotificationScopeKey = "";

function getNotificationStorageKey(tenantId?: string | null, userId?: string | null): string {
  if (!tenantId && !userId) return "";
  return `master_hrms_live_notifications:${tenantId || "platform"}:${userId || "anon"}`;
}

function loadInitialNotifications(scopeKey?: string): RealtimeNotification[] {
  if (!scopeKey || typeof window === "undefined") return [];
  try {
    const stored = localStorage.getItem(scopeKey);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    const seenIds = new Set<string>();
    const deduped: RealtimeNotification[] = [];

    for (const item of parsed) {
      if (item && item.id && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        deduped.push({
          ...item,
          type: normalizeNotificationType(item.type),
        });
      }
    }
    return deduped;
  } catch {
    return [];
  }
}

memoryNotifications = [];

function broadcastNotifications(items: RealtimeNotification[]) {
  // Deduplicate array by stable ID while preserving order
  const seenIds = new Set<string>();
  const uniqueItems: RealtimeNotification[] = [];
  for (const item of items) {
    if (item && item.id && !seenIds.has(item.id)) {
      seenIds.add(item.id);
      uniqueItems.push(item);
    }
  }

  memoryNotifications = uniqueItems.slice(0, 50);
  if (activeNotificationScopeKey && typeof window !== "undefined") {
    try {
      localStorage.setItem(
        activeNotificationScopeKey,
        JSON.stringify(memoryNotifications)
      );
    } catch {
      // ignore quota error
    }
  }
  subscribers.forEach((fn) => fn(memoryNotifications));
}

// REM-013 (DEFECT-005): Module-level deduplication for initial notifications & Pusher config
let lastNotifFetchTs = 0;
let lastNotifScopeKey = "";
let inflightNotifFetch: Promise<any> | null = null;
let cachedPusherConfig: { ts: number; data: any } | null = null;
let inflightPusherConfig: Promise<any> | null = null;

function fetchSharedNotificationsDedup(scopeKey: string): Promise<any> {
  const now = Date.now();
  if (inflightNotifFetch && lastNotifScopeKey === scopeKey) return inflightNotifFetch;
  if (lastNotifScopeKey === scopeKey && now - lastNotifFetchTs < 15000 && memoryNotifications.length > 0) {
    return Promise.resolve({ notifications: [] });
  }
  lastNotifFetchTs = now;
  lastNotifScopeKey = scopeKey;
  inflightNotifFetch = api
    .get<any>("/shared/notifications", { params: { limit: 30 } })
    .finally(() => {
      inflightNotifFetch = null;
    });
  return inflightNotifFetch;
}

function fetchPusherConfigDedup(): Promise<any> {
  const now = Date.now();
  if (cachedPusherConfig && now - cachedPusherConfig.ts < 5 * 60 * 1000) {
    return Promise.resolve(cachedPusherConfig.data);
  }
  if (inflightPusherConfig) return inflightPusherConfig;
  inflightPusherConfig = api
    .get<any>("/pusher/config")
    .then((res) => {
      cachedPusherConfig = { ts: Date.now(), data: res };
      return res;
    })
    .finally(() => {
      inflightPusherConfig = null;
    });
  return inflightPusherConfig;
}

export function useRealtimeSocket() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id;
  const qc = useQueryClient();
  const [isConnected, setIsConnected] = useState(false);
  const [notifications, setNotifications] = useState<RealtimeNotification[]>(() => memoryNotifications);

  // Subscribe to module-level notification store
  useEffect(() => {
    const handler = (items: RealtimeNotification[]) => {
      setNotifications(items);
    };
    subscribers.add(handler);
    handler(memoryNotifications);
    window.addEventListener("hrms:notifications-sync" as any, onExternalSync as EventListener);

    function onExternalSync(ev: Event) {
      const detail = (ev as CustomEvent)?.detail || {};
      const action = detail.action;
      const id = detail.id;
      if (action === "read" && id) {
        broadcastNotifications(memoryNotifications.map((n) => (n.id === id ? { ...n, read: true } : n)));
      } else if (action === "unread" && id) {
        broadcastNotifications(memoryNotifications.map((n) => (n.id === id ? { ...n, read: false } : n)));
      } else if (action === "read-all") {
        broadcastNotifications(memoryNotifications.map((n) => ({ ...n, read: true })));
      } else if (action === "delete" && id) {
        broadcastNotifications(memoryNotifications.filter((n) => n.id !== id));
      } else if (action === "clear-read") {
        broadcastNotifications(memoryNotifications.filter((n) => !n.read));
      } else if (action === "clear-all") {
        broadcastNotifications([]);
      }
    }

    return () => {
      window.removeEventListener("hrms:notifications-sync" as any, onExternalSync as EventListener);
      subscribers.delete(handler);
    };
  }, []);

  // Fetch initial notifications from API strictly scoped to active (tenantId, userId)
  useEffect(() => {
    const scopeKey = getNotificationStorageKey(tenantId, user?.id);
    if (!tenantId || !scopeKey) {
      activeNotificationScopeKey = "";
      memoryNotifications = [];
      subscribers.forEach((fn) => fn([]));
      return;
    }

    // Clear stale cross-tenant notifications immediately on workspace/user switch
    if (activeNotificationScopeKey !== scopeKey) {
      activeNotificationScopeKey = scopeKey;
      memoryNotifications = loadInitialNotifications(scopeKey);
      subscribers.forEach((fn) => fn(memoryNotifications));
    }

    fetchSharedNotificationsDedup(scopeKey)
      .then((res) => {
        if (activeNotificationScopeKey !== scopeKey) return;
        const serverList = res?.notifications || [];
        if (!Array.isArray(serverList)) return;

        const serverItems: RealtimeNotification[] = serverList
          .filter((n: any) => !n.tenantId || n.tenantId === tenantId)
          .map((n: any) => {
            const meta = (n.metadataJson && typeof n.metadataJson === "object" ? n.metadataJson : null) as Record<string, any> | null;
            return {
              id: n.id,
              title: n.title,
              description: n.body || n.description || "",
              type: normalizeNotificationType(n.module || n.type),
              timestamp: n.createdAt || n.timestamp || new Date().toISOString(),
              read: Boolean(n.readAt),
              linkTo: n.linkTo,
              imageUrl: meta?.imageUrl || null,
              category: meta?.category || n.module || null,
              highPriority: Boolean(
                meta?.highPriority ||
                  meta?.severity === "critical" ||
                  String(n.module || "").toUpperCase() === "SECURITY"
              ),
              metadataJson: meta,
            };
          });

        broadcastNotifications(serverItems);
      })
      .catch(() => {
        // Fallback to tenant-scoped local storage
      });
  }, [tenantId, user?.id]);

  useEffect(() => {
    const socket = getSocketClient();

    function onConnect() {
      setIsConnected(true);
      if (tenantId) {
        socket.emit("join-tenant", tenantId);
      }
    }

    function onDisconnect() {
      setIsConnected(false);
    }

    function onNewPunch(punch: any) {
      toast.info(
        `Live Attendance: ${punch.employeeName} clocked ${
          punch.type === "check_in" ? "IN" : "OUT"
        } at ${punch.time}`
      );
      qc.invalidateQueries({ queryKey: ["realtime-tenant-dashboard-stats"] });
      qc.invalidateQueries({ queryKey: ["attendance-records"] });
      qc.invalidateQueries({ queryKey: ["dashboard-hrm-realtime-data"] });
      qc.invalidateQueries({ queryKey: ["my-attendance"] });
      qc.invalidateQueries({ queryKey: ["ess-dashboard"] });
      qc.invalidateQueries({ queryKey: ["tenant-dashboard-metrics"] });
    }

    function onLeaveUpdated() {
      qc.invalidateQueries({ queryKey: ["leave-requests"] });
      qc.invalidateQueries({ queryKey: ["realtime-tenant-dashboard-stats"] });
      qc.invalidateQueries({ queryKey: ["dashboard-hrm-realtime-data"] });
      qc.invalidateQueries({ queryKey: ["my-leaves"] });
      qc.invalidateQueries({ queryKey: ["my-leave-balances"] });
      qc.invalidateQueries({ queryKey: ["ess-dashboard"] });
      invalidateCalendarQueries();
    }

    function onPaymentConfirmed(data: any) {
      toast.success("Payment Confirmed", {
        description: `Invoice #${data.invoiceNo || data.invoiceId} verified! Subscription is active.`,
      });
      qc.invalidateQueries({ queryKey: ["workspace-subscription"] });
      qc.invalidateQueries({ queryKey: ["billing-plans"] });
      qc.invalidateQueries({ queryKey: ["realtime-tenant-invoices"] });
      qc.invalidateQueries({ queryKey: ["tenant-billing-history"] });
      qc.invalidateQueries({ queryKey: ["super-transactions-list"] });
    }

    function onPaymentRejected(data: any) {
      toast.error("Payment Verification Failed", {
        description:
          data.reason ||
          `Payment for Invoice #${data.invoiceNo || data.invoiceId} was rejected.`,
      });
      qc.invalidateQueries({ queryKey: ["workspace-subscription"] });
      qc.invalidateQueries({ queryKey: ["billing-plans"] });
      qc.invalidateQueries({ queryKey: ["realtime-tenant-invoices"] });
      qc.invalidateQueries({ queryKey: ["tenant-billing-history"] });
      qc.invalidateQueries({ queryKey: ["super-transactions-list"] });
    }

    function onSubscriptionUpdated(data: any) {
      qc.invalidateQueries({ queryKey: ["workspace-subscription"] });
      qc.invalidateQueries({ queryKey: ["billing-plans"] });
      qc.invalidateQueries({ queryKey: ["tenant-features"] });
      qc.invalidateQueries({ queryKey: ["tenant-dashboard-metrics"] });
      qc.invalidateQueries({ queryKey: ["super-realtime-stats"] });
      qc.invalidateQueries({ queryKey: ["super-transactions-list"] });
    }

    function onSuperTransactionUpdated() {
      qc.invalidateQueries({ queryKey: ["super-transactions-list"] });
    }

    function onSettingsUpdated(data: any) {
      if (process.env.NODE_ENV !== "production") {
        // [Realtime] settings.updated received
      }
      qc.invalidateQueries({ queryKey: ["app-config"] });
      qc.invalidateQueries({ queryKey: ["tenant-branding"] });
      qc.invalidateQueries({ queryKey: ["realtime-platform-settings"] });
      if (data?.group) {
        qc.invalidateQueries({ queryKey: ["settings", data.group] });
      }
      window.dispatchEvent(new CustomEvent("settings-updated", { detail: data }));
    }

    function onNotification(notif: any) {
      if (!notif) return;
      // Strict multi-tenant guard: drop any alert belonging to a different organization
      if (notif.tenantId && tenantId && notif.tenantId !== tenantId) {
        return;
      }

      const stableId =
        notif.id ||
        notif.notificationId ||
        (notif.metadata?.eventId && notif.metadata?.reminderId
          ? `${notif.metadata.eventId}-${notif.metadata.reminderId}`
          : null) ||
        (notif.metadataJson?.eventId && notif.metadataJson?.reminderId
          ? `${notif.metadataJson.eventId}-${notif.metadataJson.reminderId}`
          : null);

      const title = notif.title || "New Platform Alert";
      const description = notif.description || notif.body || notif.message || "";
      const type = normalizeNotificationType(notif.type || notif.module);
      const timestamp = notif.timestamp || notif.createdAt || new Date().toISOString();
      const read = Boolean(notif.read || notif.readAt);
      const linkTo = notif.linkTo || null;

      const finalId =
        stableId ||
        `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

      // 1. Strict stable ID idempotency check
      if (memoryNotifications.some((item) => item.id === finalId)) {
        return;
      }

      // 2. Exact content suppression within 3-second window to prevent duplicate socket echoes
      const isDuplicateRecent = memoryNotifications.some(
        (item) =>
          item.title === title &&
          item.description === description &&
          Math.abs(new Date(item.timestamp).getTime() - new Date(timestamp).getTime()) < 3000
      );
      if (isDuplicateRecent) {
        return;
      }

      const meta = (notif.metadataJson && typeof notif.metadataJson === "object" ? notif.metadataJson : null) as Record<string, any> | null;
      const attachedImg = meta?.imageUrl || notif.imageUrl || null;
      const newNotif: RealtimeNotification = {
        id: finalId,
        title,
        description,
        type,
        timestamp,
        read,
        linkTo,
        imageUrl: attachedImg,
        category: meta?.category || notif.module || null,
        highPriority: Boolean(
          meta?.highPriority ||
            meta?.severity === "critical" ||
            String(notif.module || "").toUpperCase() === "SECURITY"
        ),
        metadataJson: meta,
      };

      broadcastNotifications([newNotif, ...memoryNotifications]);
      qc.invalidateQueries({ queryKey: ["hr-notifications-list"] });
      qc.invalidateQueries({ queryKey: ["me-notifications-list"] });
      if (meta?.source === "platform_broadcast" || meta?.broadcastId) {
        qc.invalidateQueries({ queryKey: ["platform-active-broadcasts"] });
      }

      toast(title, {
        description,
      });

      showBackgroundOsNotification(title, description, finalId, linkTo || "/me/notifications", false, attachedImg);
    }

    const currentUserId = user?.id || (profile as any)?.userId;

    function onIncomingCallBgAlert(data: any) {
      if (!data?.callId) return;
      const callerId = data.callerId || data.fromUserId;
      if (currentUserId && callerId === currentUserId) return;
      const isVideo = String(data.callType || data.type || "audio").toLowerCase() === "video";
      const callerName = data.callerName || "A Colleague";
      showBackgroundOsNotification(
        `Incoming ${isVideo ? "Video" : "Audio"} Call`,
        `${callerName} is calling you via MasterHRMS...`,
        `call_${data.callId}`,
        `/chat?callId=${encodeURIComponent(data.callId)}`,
        true
      );
    }

    function onIncomingGroupCallBgAlert(data: any) {
      if (!data?.callId) return;
      const callerId = data.callerId || data.fromUserId;
      if (currentUserId && callerId === currentUserId) return;
      const callerName = data.callerName || "A Colleague";
      const groupName = data.groupName || "Group Meeting";
      showBackgroundOsNotification(
        `Incoming Group Call`,
        `${callerName} started ${groupName}`,
        `call_${data.callId}`,
        `/chat?groupId=${encodeURIComponent(data.groupId || "")}&meetingCallId=${encodeURIComponent(data.callId)}`,
        true
      );
    }

    function onChatMessageBgAlert(data: any) {
      const msg = data?.message || data;
      if (!msg) return;
      const senderId = msg.senderId || data?.senderId;
      if (!senderId || (currentUserId && senderId === currentUserId)) return;
      const senderName = msg.senderName || data?.senderName || "New Message";
      const bodyText =
        msg.content ||
        msg.text ||
        (msg.voiceNote ? "Sent a voice message" : msg.attachments?.length ? "Sent an attachment" : "Sent a message");
      showBackgroundOsNotification(
        senderName,
        bodyText,
        `chat_msg_${msg.id || Date.now()}`,
        "/chat",
        false
      );
    }

    function onAnnouncementPublished(data: any) {
      if (data?.tenantId && tenantId && data.tenantId !== tenantId) return;
      qc.invalidateQueries({ queryKey: ["dashboard-company-announcements", tenantId] });
      qc.invalidateQueries({ queryKey: ["my-announcements", "widget", tenantId] });
      qc.invalidateQueries({ queryKey: ["announcements-list", tenantId] });
    }

    interface CalendarRealtimePayload {
      eventId?: string;
      reminderId?: string;
      occurrenceKey?: string;
      title?: string;
      eventTitle?: string;
      reminderText?: string;
      message?: string;
      description?: string;
      permission?: string;
      organizer?: string;
      sharedByName?: string;
      recipientId?: string;
      responderId?: string;
      attendeeName?: string;
      responderName?: string;
      rsvpStatus?: string;
      status?: string;
      timestamp?: string;
    }

    function invalidateCalendarQueries() {
      qc.invalidateQueries({ queryKey: ["calendar-events"] });
      qc.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
      qc.invalidateQueries({ queryKey: ["hr-meetings"] });
      qc.invalidateQueries({ queryKey: ["ess-my-meetings"] });
      qc.invalidateQueries({ queryKey: ["chat-upcoming-meetings"] });
      qc.invalidateQueries({ queryKey: ["calendar-booking-appointments"] });
      qc.invalidateQueries({ queryKey: ["calendar-public-booking-slots"] });
    }

    function onCalendarReminderDue(data: CalendarRealtimePayload) {
      const linkTo = data?.eventId
        ? `/calendar?eventId=${encodeURIComponent(data.eventId)}`
        : "/calendar";
      onNotification({
        id: `reminder-${data?.reminderId || data?.eventId || "evt"}-${data?.occurrenceKey || "once"}`,
        title: data?.title || data?.eventTitle || "Calendar Reminder",
        description:
          data?.reminderText || data?.message || data?.description || "Upcoming event scheduled",
        type: "calendar",
        linkTo,
        timestamp: data?.timestamp || new Date().toISOString(),
      });
      invalidateCalendarQueries();
    }

    function onCalendarEventShared(data: CalendarRealtimePayload) {
      const title = data?.title || data?.eventTitle || "an event";
      const actor = data?.sharedByName || data?.organizer || "A colleague";
      const linkTo = data?.eventId
        ? `/calendar?eventId=${encodeURIComponent(data.eventId)}`
        : "/calendar";
      onNotification({
        id: `share-${data?.eventId || "evt"}`,
        title: "Event Shared With You",
        description: `${actor} shared "${title}" (${data?.permission || "view"}) with you`,
        type: "calendar",
        linkTo,
        timestamp: data?.timestamp || new Date().toISOString(),
      });
      invalidateCalendarQueries();
    }

    function onCalendarEventRevoked(data: CalendarRealtimePayload) {
      const title = data?.title || data?.eventTitle || "a shared event";
      onNotification({
        id: `revoke-${data?.eventId || "evt"}`,
        title: "Calendar Access Revoked",
        description: `Your access to "${title}" has been removed`,
        type: "calendar",
        linkTo: "/calendar",
        timestamp: data?.timestamp || new Date().toISOString(),
      });
      invalidateCalendarQueries();
    }

    function onCalendarEventUpdated(data: CalendarRealtimePayload) {
      const linkTo = data?.eventId
        ? `/calendar?eventId=${encodeURIComponent(data.eventId)}`
        : "/calendar";
      onNotification({
        id: `update-${data?.eventId || "evt"}-${data?.occurrenceKey || "latest"}`,
        title: "Calendar Event Updated",
        description: `Event "${data?.title || data?.eventTitle || "Scheduled event"}" was updated`,
        type: "calendar",
        linkTo,
        timestamp: data?.timestamp || new Date().toISOString(),
      });
      invalidateCalendarQueries();
    }

    function onCalendarEventCancelled(data: CalendarRealtimePayload) {
      const linkTo = data?.eventId
        ? `/calendar?eventId=${encodeURIComponent(data.eventId)}`
        : "/calendar";
      onNotification({
        id: `cancel-${data?.eventId || "evt"}`,
        title: "Calendar Event Cancelled",
        description: `Event "${data?.title || data?.eventTitle || "Scheduled event"}" has been cancelled`,
        type: "calendar",
        linkTo,
        timestamp: data?.timestamp || new Date().toISOString(),
      });
      invalidateCalendarQueries();
    }

    function onCalendarEventDeleted() {
      invalidateCalendarQueries();
    }

    function onCalendarRsvpUpdated(data: CalendarRealtimePayload) {
      const linkTo = data?.eventId
        ? `/calendar?eventId=${encodeURIComponent(data.eventId)}`
        : "/calendar";
      onNotification({
        id: `rsvp-${data?.eventId || "evt"}-${data?.recipientId || data?.responderId || "member"}`,
        title: "RSVP Response Received",
        description: `${data?.attendeeName || data?.responderName || "Attendee"} responded "${data?.rsvpStatus || data?.status || "accepted"}" to "${data?.title || data?.eventTitle || "event"}"`,
        type: "calendar",
        linkTo,
        timestamp: data?.timestamp || new Date().toISOString(),
      });
      invalidateCalendarQueries();
    }

    function onCalendarSynced() {
      invalidateCalendarQueries();
    }

    function syncInvalidateInboxQueries() {
      qc.invalidateQueries({ queryKey: ["hr-notifications-list"] });
      qc.invalidateQueries({ queryKey: ["me-notifications-list"] });
      qc.invalidateQueries({ queryKey: ["platform-notification-detail"] });
      qc.invalidateQueries({ queryKey: ["platform-active-broadcasts"] });
      qc.invalidateQueries({ queryKey: ["platform-active-popups"] });
    }

    function onNotificationRead(data: any) {
      const id = data?.id || data?.notificationId;
      if (!id) return;
      broadcastNotifications(
        memoryNotifications.map((n) =>
          n.id === id || n.metadataJson?.globalNotificationId === id ? { ...n, read: true } : n
        )
      );
      syncInvalidateInboxQueries();
    }

    function onNotificationUnread(data: any) {
      const id = data?.id || data?.notificationId;
      if (!id) return;
      broadcastNotifications(
        memoryNotifications.map((n) =>
          n.id === id || n.metadataJson?.globalNotificationId === id ? { ...n, read: false } : n
        )
      );
      syncInvalidateInboxQueries();
    }

    function onNotificationReadAll() {
      broadcastNotifications(memoryNotifications.map((n) => ({ ...n, read: true })));
      syncInvalidateInboxQueries();
    }

    function onNotificationDismissed(data: any) {
      const id = data?.id || data?.notificationId;
      if (id) {
        broadcastNotifications(
          memoryNotifications.filter(
            (n) => n.id !== id && n.metadataJson?.globalNotificationId !== id && n.metadataJson?.broadcastId !== id
          )
        );
      }
      syncInvalidateInboxQueries();
    }

    function onNotificationDeleted(data: any) {
      const id = data?.id || data?.notificationId;
      if (!id) return;
      broadcastNotifications(
        memoryNotifications.filter(
          (n) => n.id !== id && n.metadataJson?.globalNotificationId !== id
        )
      );
      syncInvalidateInboxQueries();
    }

    function onNotificationCleared(data: any) {
      const scope = data?.scope;
      if (scope === "read") {
        broadcastNotifications(memoryNotifications.filter((n) => !n.read));
      } else {
        // Re-fetch from server when clear-all runs so protected mandatory notifications stay visible
        broadcastNotifications(
          memoryNotifications.filter((n) => Boolean(n.metadataJson?.requireAcknowledgement && !n.metadataJson?.acknowledgedAt))
        );
      }
      syncInvalidateInboxQueries();
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("punch:new", onNewPunch);
    socket.on("leave:updated", onLeaveUpdated);
    socket.on("notification:new", onNotification);
    socket.on("notification:read", onNotificationRead);
    socket.on("notification:unread", onNotificationUnread);
    socket.on("notification:read-all", onNotificationReadAll);
    socket.on("notification:dismissed", onNotificationDismissed);
    socket.on("notification:deleted", onNotificationDeleted);
    socket.on("notification:cleared", onNotificationCleared);
    socket.on("announcement:published", onAnnouncementPublished);
    socket.on("call:incoming", onIncomingCallBgAlert);
    socket.on("group-call:incoming", onIncomingGroupCallBgAlert);
    socket.on("chat:message", onChatMessageBgAlert);
    socket.on("payment:confirmed", onPaymentConfirmed);
    socket.on("payment:rejected", onPaymentRejected);
    socket.on("subscription:activated", onSubscriptionUpdated);
    socket.on("subscription:updated", onSubscriptionUpdated);
    socket.on("super:transaction_updated", onSuperTransactionUpdated);
    socket.on("settings.updated", onSettingsUpdated);
    socket.on("calendar:reminder-due", onCalendarReminderDue);
    socket.on("calendar:event-shared", onCalendarEventShared);
    socket.on("calendar:event-revoked", onCalendarEventRevoked);
    socket.on("calendar:event-unshared", onCalendarEventRevoked);
    socket.on("calendar:event-updated", onCalendarEventUpdated);
    socket.on("calendar:event-cancelled", onCalendarEventCancelled);
    socket.on("calendar:event-deleted", onCalendarEventDeleted);
    socket.on("calendar:deleted", onCalendarEventDeleted);
    socket.on("calendar:rsvp-updated", onCalendarRsvpUpdated);
    socket.on("calendar:synced", onCalendarSynced);

    if (socket.connected) {
      onConnect();
    } else if (!isSocketDisabled() && typeof window !== "undefined" && hasActiveAuthSession()) {
      socket.connect();
    }

    // Connect Pusher client when configured & enabled in Settings
    let pusherClient: any = null;
    let userChannel: any = null;
    let tenantChannel: any = null;

    if (typeof window !== "undefined") {
      const dispatchPusherEvent = (eventName: string) => (data: any) => {
        if (eventName === "call:incoming") onIncomingCallBgAlert(data);
        if (eventName === "group-call:incoming") onIncomingGroupCallBgAlert(data);
        if (eventName === "chat:message") onChatMessageBgAlert(data);
        window.dispatchEvent(new CustomEvent("hrms:pusher", { detail: { eventName, data } }));
      };
      fetchPusherConfigDedup()
        .then(async (res) => {
          const cfg = res?.data || res;
          if (!cfg?.enabled || !cfg?.key) return;

          const PusherModule = await import("pusher-js");
          const PusherClient = PusherModule.default || PusherModule;

          const token = getAuthToken();
          pusherClient = new PusherClient(cfg.key, {
            cluster: cfg.cluster || "ap2",
            authEndpoint: getPusherAuthEndpoint(),
            ...(token
              ? {
                  auth: {
                    headers: {
                      Authorization: `Bearer ${token}`,
                    },
                  },
                }
              : {}),
          });

          if (currentUserId) {
            userChannel = pusherClient.subscribe(`private-user-${currentUserId}`);
            userChannel.bind("notification:new", onNotification);
            userChannel.bind("notification:read", onNotificationRead);
            userChannel.bind("notification:unread", onNotificationUnread);
            userChannel.bind("notification:read-all", onNotificationReadAll);
            userChannel.bind("notification:dismissed", onNotificationDismissed);
            userChannel.bind("notification:deleted", onNotificationDeleted);
            userChannel.bind("notification:cleared", onNotificationCleared);
            // Forward EVERY realtime event (calls, group meetings, chat) — Pusher is the only realtime transport
            // on serverless deployments, so any event missing from a hard-coded list was silently dropped.
            const bindDecoded =
              <T,>(handler: (payload: T) => void) =>
              (raw: unknown) => {
                void decodePusherPayload(raw).then((decoded) => handler(decoded as T));
              };

            const directlyHandled = new Set([
              "notification:new",
              "notification:read",
              "notification:unread",
              "notification:read-all",
              "notification:dismissed",
              "notification:deleted",
              "notification:cleared",
              "calendar:reminder-due",
              "calendar:event-shared",
              "calendar:event-revoked",
              "calendar:event-unshared",
              "calendar:event-updated",
              "calendar:event-cancelled",
              "calendar:event-deleted",
              "calendar:deleted",
              "calendar:rsvp-updated",
              "calendar:synced",
            ]);
            userChannel.bind_global((eventName: string, data: any) => {
              if (!eventName || eventName.startsWith("pusher:") || eventName.startsWith("pusher_internal:")) return;
              if (directlyHandled.has(eventName)) return;
              void decodePusherPayload(data).then((decoded) => dispatchPusherEvent(eventName)(decoded));
            });
            userChannel.bind("calendar:reminder-due", bindDecoded(onCalendarReminderDue));
            userChannel.bind("calendar:event-shared", bindDecoded(onCalendarEventShared));
            userChannel.bind("calendar:event-revoked", bindDecoded(onCalendarEventRevoked));
            userChannel.bind("calendar:event-unshared", bindDecoded(onCalendarEventRevoked));
            userChannel.bind("calendar:event-updated", bindDecoded(onCalendarEventUpdated));
            userChannel.bind("calendar:event-cancelled", bindDecoded(onCalendarEventCancelled));
            userChannel.bind("calendar:event-deleted", onCalendarEventDeleted);
            userChannel.bind("calendar:deleted", onCalendarEventDeleted);
            userChannel.bind("calendar:rsvp-updated", bindDecoded(onCalendarRsvpUpdated));
            userChannel.bind("calendar:synced", onCalendarSynced);
          }

          if (tenantId) {
            tenantChannel = pusherClient.subscribe(`private-tenant-${tenantId}`);
            const directlyHandledTenant = new Set([
              "punch:new",
              "leave:updated",
              "notification:new",
              "settings.updated",
              "payment:confirmed",
              "payment:rejected",
              "calendar:synced",
              "calendar:deleted",
              "calendar:event-updated",
              "calendar:event-cancelled",
              "calendar:event-deleted",
            ]);
            tenantChannel.bind("punch:new", onNewPunch);
            tenantChannel.bind("leave:updated", onLeaveUpdated);
            tenantChannel.bind("notification:new", onNotification);
            tenantChannel.bind("settings.updated", onSettingsUpdated);
            tenantChannel.bind("payment:confirmed", onPaymentConfirmed);
            tenantChannel.bind("payment:rejected", onPaymentRejected);
            tenantChannel.bind("calendar:synced", onCalendarSynced);
            tenantChannel.bind("calendar:deleted", onCalendarEventDeleted);
            tenantChannel.bind("calendar:event-deleted", onCalendarEventDeleted);
            tenantChannel.bind("calendar:event-updated", (raw: unknown) => {
              void decodePusherPayload(raw).then((decoded) =>
                onCalendarEventUpdated(decoded as CalendarRealtimePayload)
              );
            });
            tenantChannel.bind("calendar:event-cancelled", (raw: unknown) => {
              void decodePusherPayload(raw).then((decoded) =>
                onCalendarEventCancelled(decoded as CalendarRealtimePayload)
              );
            });
            tenantChannel.bind_global((eventName: string, data: any) => {
              if (!eventName || eventName.startsWith("pusher:") || eventName.startsWith("pusher_internal:")) return;
              if (directlyHandledTenant.has(eventName)) return;
              void decodePusherPayload(data).then((decoded) => dispatchPusherEvent(eventName)(decoded));
            });
          }
        })
        .catch(() => {});
    }

    window.addEventListener("hrms:notifications-sync" as any, onExternalSync as EventListener);

    function onExternalSync(ev: Event) {
      const detail = (ev as CustomEvent)?.detail || {};
      const action = detail.action;
      const id = detail.id;
      if (action === "read" && id) {
        broadcastNotifications(memoryNotifications.map((n) => (n.id === id ? { ...n, read: true } : n)));
      } else if (action === "unread" && id) {
        broadcastNotifications(memoryNotifications.map((n) => (n.id === id ? { ...n, read: false } : n)));
      } else if (action === "read-all") {
        broadcastNotifications(memoryNotifications.map((n) => ({ ...n, read: true })));
      } else if (action === "delete" && id) {
        broadcastNotifications(memoryNotifications.filter((n) => n.id !== id));
      } else if (action === "clear-read") {
        broadcastNotifications(memoryNotifications.filter((n) => !n.read));
      } else if (action === "clear-all") {
        broadcastNotifications([]);
      }
    }

    return () => {
      window.removeEventListener("hrms:notifications-sync" as any, onExternalSync as EventListener);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("punch:new", onNewPunch);
      socket.off("leave:updated", onLeaveUpdated);
      socket.off("notification:new", onNotification);
      socket.off("notification:read", onNotificationRead);
      socket.off("notification:unread", onNotificationUnread);
      socket.off("notification:read-all", onNotificationReadAll);
      socket.off("notification:dismissed", onNotificationDismissed);
      socket.off("notification:deleted", onNotificationDeleted);
      socket.off("notification:cleared", onNotificationCleared);
      socket.off("announcement:published", onAnnouncementPublished);
      socket.off("call:incoming", onIncomingCallBgAlert);
      socket.off("group-call:incoming", onIncomingGroupCallBgAlert);
      socket.off("chat:message", onChatMessageBgAlert);
      socket.off("payment:confirmed", onPaymentConfirmed);
      socket.off("payment:rejected", onPaymentRejected);
      socket.off("subscription:activated", onSubscriptionUpdated);
      socket.off("subscription:updated", onSubscriptionUpdated);
      socket.off("super:transaction_updated", onSuperTransactionUpdated);
      socket.off("settings.updated", onSettingsUpdated);
      socket.off("calendar:reminder-due", onCalendarReminderDue);
      socket.off("calendar:event-shared", onCalendarEventShared);
      socket.off("calendar:event-revoked", onCalendarEventRevoked);
      socket.off("calendar:event-unshared", onCalendarEventRevoked);
      socket.off("calendar:event-updated", onCalendarEventUpdated);
      socket.off("calendar:event-cancelled", onCalendarEventCancelled);
      socket.off("calendar:event-deleted", onCalendarEventDeleted);
      socket.off("calendar:deleted", onCalendarEventDeleted);
      socket.off("calendar:rsvp-updated", onCalendarRsvpUpdated);
      socket.off("calendar:synced", onCalendarSynced);

      if (pusherClient) {
        if (userChannel) userChannel.unbind_all();
        if (tenantChannel) tenantChannel.unbind_all();
        pusherClient.disconnect();
      }
    };
  }, [tenantId, user?.id, qc]);

  const invalidateInboxQueries = () => {
    qc.invalidateQueries({ queryKey: ["hr-notifications-list"] });
    qc.invalidateQueries({ queryKey: ["me-notifications-list"] });
    qc.invalidateQueries({ queryKey: ["platform-notification-detail"] });
    qc.invalidateQueries({ queryKey: ["platform-active-broadcasts"] });
  };

  const markAllAsRead = () => {
    const updated = memoryNotifications.map((n) => ({ ...n, read: true }));
    broadcastNotifications(updated);
    api
      .post("/shared/notifications/read-all")
      .then(invalidateInboxQueries)
      .catch(() => {});
  };

  const markAsRead = (id: string) => {
    const updated = memoryNotifications.map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    broadcastNotifications(updated);
    api
      .post(`/shared/notifications/${encodeURIComponent(id)}/read`)
      .then(invalidateInboxQueries)
      .catch(() => {});
  };

  const markAsUnread = (id: string) => {
    const updated = memoryNotifications.map((n) =>
      n.id === id ? { ...n, read: false } : n
    );
    broadcastNotifications(updated);
    api
      .post(`/shared/notifications/${encodeURIComponent(id)}/unread`)
      .then(invalidateInboxQueries)
      .catch(() => {});
  };

  const removeNotification = (id: string) => {
    broadcastNotifications(memoryNotifications.filter((n) => n.id !== id));
    api
      .delete(`/shared/notifications/${encodeURIComponent(id)}`)
      .then(invalidateInboxQueries)
      .catch(() => {});
  };

  const clearReadNotifications = () => {
    broadcastNotifications(memoryNotifications.filter((n) => !n.read));
    api
      .delete("/shared/notifications/clear-read")
      .then(invalidateInboxQueries)
      .catch(() => {});
  };

  const clearAllNotifications = () => {
    broadcastNotifications([]);
    api
      .delete("/shared/notifications/clear-all")
      .then(invalidateInboxQueries)
      .catch(() => {});
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return {
    isConnected,
    notifications,
    unreadCount,
    markAllAsRead,
    markAsRead,
    markAsUnread,
    removeNotification,
    clearReadNotifications,
    clearAllNotifications,
  };
}
