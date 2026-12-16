import { trackBackgroundTask } from "../lib/background-tasks";
import { getTenantDb, getTenantContext } from "../context/tenant-context";
import { rawPrisma } from "../prisma";
import { getIO } from "../socket";
import { PusherService } from "./pusher.service";
import { VapidService } from "./vapid.service";
import { PushSubscriptionStore } from "./push-subscription.store";
import { NativePushStore } from "./native-push.store";
import { NativePushDispatcher } from "./native-push-dispatcher.service";

export interface CreateNotificationParams {
  tenantId: string;
  userId?: string;
  recipientUserId?: string;
  title: string;
  message: string;
  type?: string;
  actionUrl?: string;
  metadata?: any;
  idempotencyKey?: string;
}

export class NotificationService {
  /**
   * Creates an in-app notification record and emits realtime event to user's authorized room.
   * Includes idempotency check to prevent duplicate dispatches for the same event and reminder.
   */
  public static async createNotification(params: CreateNotificationParams): Promise<any> {
    const tenantCtx = getTenantContext();
    const db: any = tenantCtx?.db || rawPrisma;
    const targetUserId = params.userId || params.recipientUserId || "system";

    // 1. Idempotency check for event reminders (occurrence-aware for recurring series) & Todo reminders
    if (
      (params.metadata?.eventId && params.metadata?.reminderId) ||
      params.metadata?.idempotencyKey
    ) {
      try {
        const recentNotifications = await db.notification.findMany({
          where: {
            tenantId: params.tenantId,
            userId: targetUserId,
            module: params.type || "CALENDAR_REMINDER",
            createdAt: {
              gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
            },
          },
          select: {
            id: true,
            tenantId: true,
            userId: true,
            title: true,
            body: true,
            module: true,
            channel: true,
            linkTo: true,
            readAt: true,
            metadataJson: true,
            createdAt: true,
          },
          take: 100,
        });

        const existingDuplicate = (recentNotifications || []).find((n: any) => {
          const meta = n.metadataJson;
          if (!meta) return false;
          if (params.metadata?.idempotencyKey && meta.idempotencyKey) {
            return meta.idempotencyKey === params.metadata.idempotencyKey;
          }
          if (params.metadata?.eventId && params.metadata?.reminderId) {
            const baseMatch =
              meta.eventId === params.metadata.eventId &&
              meta.reminderId === params.metadata.reminderId;
            if (!baseMatch) return false;
            if (params.metadata?.occurrenceKey || meta.occurrenceKey) {
              return meta.occurrenceKey === params.metadata.occurrenceKey;
            }
            return true;
          }
          return false;
        });

        if (existingDuplicate) {
          Object.defineProperty(existingDuplicate, "__deduplicated", {
            value: true,
            enumerable: false,
            configurable: true,
          });
          return existingDuplicate;
        }
      } catch (checkErr) {
        // Fallback to insertion if idempotency check encounters an issue
        console.warn("[NotificationService] Idempotency check skipped:", checkErr);
      }
    }

    const notification = await db.notification.create({
      data: {
        tenantId: params.tenantId,
        userId: targetUserId,
        title: params.title,
        body: params.message,
        module: params.type || "SYSTEM",
        channel: "IN_APP",
        linkTo: params.actionUrl ?? null,
        metadataJson: params.metadata ?? null,
      },
    });

    // Realtime push to the user's private room with comprehensive payload.
    // Pusher remains available when this process does not own a Socket.IO
    // instance (for example a scheduler/worker process).
    const payload = {
        id: notification.id,
        tenantId: notification.tenantId,
        userId: notification.userId,
        title: notification.title,
        body: notification.body,
        description: notification.body,
        module: notification.module,
        type: notification.module,
        channel: notification.channel,
        linkTo: notification.linkTo,
        metadataJson: notification.metadataJson,
        createdAt: notification.createdAt,
        timestamp: notification.createdAt,
        read: Boolean(notification.readAt),
    };

    const io = getIO();
    if (io) {
      io.to(`user:${targetUserId}`).emit("notification:new", payload);
      io.to(`tenant:${params.tenantId}`).emit("tenant:notification", {
        userId: targetUserId,
        notificationId: notification.id,
      });

    }
    // Socket.IO is the primary in-app transport. Pusher is the resilient
    // secondary transport used by clients that are subscribed to the private
    // user channel (for example after a transient Socket.IO disconnect).
    // Delivery must never make notification persistence fail.
    void PusherService.triggerUserEvent(params.tenantId, targetUserId, "notification:new", payload)
      .catch(() => {});

    // Web Push (RFC 8291 / RFC 8292) delivery to user's registered browser/device subscriptions
    // Tracked via trackBackgroundTask so Vercel serverless waits until push HTTP requests settle!
    void trackBackgroundTask(
      this.dispatchWebPush(params.tenantId, targetUserId, {
        id: notification.id,
        title: notification.title,
        body: notification.body,
        type: notification.module,
        module: notification.module,
        linkTo: notification.linkTo,
        actionUrl: notification.linkTo || (params.metadata?.actionUrl) || "/",
        metadata: notification.metadataJson,
        createdAt: notification.createdAt,
      })
    ).catch((err) => {
      console.warn("[NotificationService] Web Push dispatch failed:", err?.message || err);
    });

    // Native Mobile Push (FCM / Expo) delivery to user's registered physical devices
    void trackBackgroundTask(
      this.dispatchNativePush(params.tenantId, targetUserId, {
        id: notification.id,
        title: notification.title,
        body: notification.body,
        type: notification.module,
        module: notification.module,
        linkTo: notification.linkTo,
        actionUrl: notification.linkTo || (params.metadata?.actionUrl) || "/",
        metadata: notification.metadataJson,
        createdAt: notification.createdAt,
      })
    ).catch((err) => {
      console.warn("[NotificationService] Native Push dispatch failed:", err?.message || err);
    });

    return notification;
  }

  public static async sendNotification(params: CreateNotificationParams): Promise<any> {
    return this.createNotification(params);
  }

  /**
   * Dispatches standard RFC 8291 Web Push notifications to all active device subscriptions of recipient.
   */
  public static async dispatchWebPush(tenantId: string, userId: string, payload: any): Promise<{ sent: number; failed: number }> {
    try {
      const subscriptions = await PushSubscriptionStore.getActiveSubscriptions(tenantId, userId);
      if (!subscriptions || subscriptions.length === 0) {
        return { sent: 0, failed: 0 };
      }

      const isChatOrUrgent =
        payload.module === "CHAT_MESSAGE" ||
        payload.module === "HR_ANNOUNCEMENT" ||
        String(payload.module || "").includes("CALL");

      const rawImage =
        typeof payload.imageUrl === "string"
          ? payload.imageUrl
          : typeof payload.metadata?.imageUrl === "string"
          ? payload.metadata.imageUrl
          : "";
      const publicOrigin = (
        process.env.PUBLIC_APP_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "https://www.masterhrms.com"
      ).replace(/\/+$/, "");
      const resolvedImage = rawImage
        ? /^https?:\/\//i.test(rawImage)
          ? rawImage
          : `${publicOrigin}${rawImage.startsWith("/") ? "" : "/"}${rawImage}`
        : undefined;

      const pushPayload = {
        type: "NOTIFICATION_NEW",
        eventType: "NOTIFICATION_NEW",
        schemaVersion: "1.0",
        id: payload.id,
        notificationId: payload.id,
        tenantId,
        title: payload.title || "MasterHRMS Alert",
        body: payload.body || "",
        message: payload.body || "",
        module: payload.module || "SYSTEM",
        linkTo: payload.linkTo || "/",
        actionUrl: payload.actionUrl || payload.linkTo || "/",
        icon: "/assets/img/apple-icon.png",
        badge: "/assets/img/favicon.png",
        ...(resolvedImage ? { image: resolvedImage, imageUrl: resolvedImage } : {}),
        tag: `notif_${payload.id}`,
        timestamp: payload.createdAt || new Date().toISOString(),
        metadata: payload.metadata || null,
      };

      let sent = 0;
      let failed = 0;
      await Promise.allSettled(
        subscriptions.map(async (sub) => {
          const res = await VapidService.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            pushPayload,
            {
              ttl: 86400,
              urgency: isChatOrUrgent ? "high" : "normal",
              topic: `notif_${payload.module?.toLowerCase() || "system"}`,
            }
          );
          if (res.success) {
            sent++;
          } else {
            failed++;
            if (res.isExpired) {
              await PushSubscriptionStore.markExpired(userId, sub.endpoint);
            }
          }
        })
      );
      return { sent, failed };
    } catch (err: any) {
      console.warn(`[NotificationService] Web Push delivery error for user ${userId}:`, err?.message);
      return { sent: 0, failed: 0 };
    }
  }

  /**
   * Dispatches native mobile push notifications (FCM / Expo) to all active device tokens of recipient.
   */
  public static async dispatchNativePush(
    tenantId: string,
    userId: string,
    payload: any
  ): Promise<{ sent: number; failed: number }> {
    try {
      const tokens = await NativePushStore.getActiveDeviceTokens(tenantId, userId);
      if (!tokens || tokens.length === 0) {
        return { sent: 0, failed: 0 };
      }

      const rawImage =
        typeof payload.imageUrl === "string"
          ? payload.imageUrl
          : typeof payload.metadata?.imageUrl === "string"
          ? payload.metadata.imageUrl
          : "";
      const publicOrigin = (
        process.env.PUBLIC_APP_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "https://www.masterhrms.com"
      ).replace(/\/+$/, "");
      const resolvedImage = rawImage
        ? /^https?:\/\//i.test(rawImage)
          ? rawImage
          : `${publicOrigin}${rawImage.startsWith("/") ? "" : "/"}${rawImage}`
        : undefined;

      const res = await NativePushDispatcher.dispatch(tokens, {
        id: payload.id,
        tenantId,
        title: payload.title || "MasterHRMS Alert",
        body: payload.body || "",
        type: payload.type || payload.module || "SYSTEM",
        module: payload.module || "SYSTEM",
        linkTo: payload.linkTo || "/",
        actionUrl: payload.actionUrl || payload.linkTo || "/",
        metadata: payload.metadata || null,
        imageUrl: resolvedImage,
        sound: "default",
        channelId: "default",
      });

      return { sent: res.sent, failed: res.failed };
    } catch (err: any) {
      console.warn(`[NotificationService] Native Push delivery error for user ${userId}:`, err?.message);
      return { sent: 0, failed: 0 };
    }
  }

  /**
   * Retrieves paginated notifications for an authenticated user with category/module filtering.
   */
  public static async getUserNotifications(
    tenantId: string,
    userId: string,
    options: { unreadOnly?: boolean; limit?: number; offset?: number; module?: string } = {}
  ): Promise<{ notifications: any[]; total: number; unreadCount: number }> {
    const db = getTenantDb();
    const { unreadOnly = false, limit = 20, offset = 0, module } = options;

    const where: any = { tenantId, userId };
    if (unreadOnly) {
      where.readAt = null;
    }

    if (module && module !== "all") {
      const mod = module.toUpperCase();
      if (mod === "CALENDAR") {
        where.module = {
          in: [
            "CALENDAR",
            "CALENDAR_REMINDER",
            "CALENDAR_INVITE",
            "CALENDAR_SHARE",
            "CALENDAR_CANCEL",
            "CALENDAR_REVOKE",
            "MEETINGS",
          ],
        };
      } else if (mod === "PUNCH" || mod === "ATTENDANCE") {
        where.module = { in: ["PUNCH", "ATTENDANCE"] };
      } else if (mod === "LEAVE") {
        where.module = { in: ["LEAVE"] };
      } else if (mod === "PAYROLL") {
        where.module = { in: ["PAYROLL", "INVOICE", "BILLING"] };
      } else if (mod === "CHAT") {
        where.module = { in: ["CHAT", "MESSAGE"] };
      } else if (mod === "SYSTEM") {
        where.module = {
          in: ["SYSTEM", "GENERAL", "SECURITY", "PLATFORM_BROADCAST", "MAINTENANCE", "WISHES", "ANNOUNCEMENT"],
        };
      } else {
        where.module = { equals: mod };
      }
    }

    const [notifications, total, unreadCount] = await Promise.all([
      db.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
      db.notification.count({ where }),
      db.notification.count({ where: { tenantId, userId, readAt: null } }),
    ]);

    return { notifications, total, unreadCount };
  }

  /**
   * Marks a specific notification as read.
   */
  public static async markAsRead(
    tenantId: string,
    notificationId: string,
    userId: string
  ): Promise<any> {
    const db = getTenantDb();
    const now = new Date();
    const res = await db.notification.updateMany({
      where: {
        id: notificationId,
        tenantId,
        userId,
      },
      data: {
        readAt: now,
      },
    });
    await (rawPrisma as any).globalNotificationRecipient
      ?.updateMany?.({
        where: {
          tenantId,
          userId,
          OR: [{ notificationId }, { inAppNotificationId: notificationId }],
        },
        data: { readAt: now },
      })
      .catch(() => {});
    return res;
  }

  /**
   * Marks a specific notification as unread.
   */
  public static async markAsUnread(
    tenantId: string,
    notificationId: string,
    userId: string
  ): Promise<any> {
    const db = getTenantDb();
    const res = await db.notification.updateMany({
      where: {
        id: notificationId,
        tenantId,
        userId,
      },
      data: {
        readAt: null,
      },
    });
    await (rawPrisma as any).globalNotificationRecipient
      ?.updateMany?.({
        where: {
          tenantId,
          userId,
          OR: [{ notificationId }, { inAppNotificationId: notificationId }],
        },
        data: { readAt: null },
      })
      .catch(() => {});
    return res;
  }

  /**
   * Marks all notifications as read for a user.
   */
  public static async markAllAsRead(tenantId: string, userId: string): Promise<any> {
    const db = getTenantDb();
    const now = new Date();
    const res = await db.notification.updateMany({
      where: {
        tenantId,
        userId,
        readAt: null,
      },
      data: {
        readAt: now,
      },
    });
    await (rawPrisma as any).globalNotificationRecipient
      ?.updateMany?.({
        where: {
          tenantId,
          userId,
          readAt: null,
        },
        data: { readAt: now },
      })
      .catch(() => {});
    return res;
  }

  /**
   * Deletes a single notification for an authenticated user in their tenant.
   */
  public static async deleteNotification(
    tenantId: string,
    notificationId: string,
    userId: string
  ): Promise<any> {
    const db = getTenantDb();
    const now = new Date();
    const res = await db.notification.deleteMany({
      where: {
        id: notificationId,
        tenantId,
        userId,
      },
    });
    await (rawPrisma as any).globalNotificationRecipient
      ?.updateMany?.({
        where: {
          tenantId,
          userId,
          OR: [{ notificationId }, { inAppNotificationId: notificationId }],
        },
        data: { deletedAt: now, dismissedAt: now },
      })
      .catch(() => {});
    return res;
  }

  /**
   * Clears (deletes) all READ notifications for an authenticated user in their tenant.
   */
  public static async clearRead(tenantId: string, userId: string): Promise<any> {
    const db = getTenantDb();
    const now = new Date();
    const res = await db.notification.deleteMany({
      where: {
        tenantId,
        userId,
        readAt: { not: null },
      },
    });
    await (rawPrisma as any).globalNotificationRecipient
      ?.updateMany?.({
        where: {
          tenantId,
          userId,
          readAt: { not: null },
          deletedAt: null,
        },
        data: { deletedAt: now, dismissedAt: now },
      })
      .catch(() => {});
    return res;
  }

  /**
   * Clears (deletes) all notifications for an authenticated user in their tenant.
   */
  public static async clearAll(tenantId: string, userId: string): Promise<any> {
    const db = getTenantDb();
    const now = new Date();
    const res = await db.notification.deleteMany({
      where: {
        tenantId,
        userId,
      },
    });
    await (rawPrisma as any).globalNotificationRecipient
      ?.updateMany?.({
        where: {
          tenantId,
          userId,
          deletedAt: null,
        },
        data: { deletedAt: now, dismissedAt: now },
      })
      .catch(() => {});
    return res;
  }
}

// Serverless-safe: Web Push & Native Push delivery is fire-and-forget at call sites; track it for the current request.
const originalDispatchWebPush = NotificationService.dispatchWebPush.bind(NotificationService);
NotificationService.dispatchWebPush = ((tenantId: string, userId: string, payload: any) =>
  trackBackgroundTask(originalDispatchWebPush(tenantId, userId, payload))) as typeof NotificationService.dispatchWebPush;

const originalDispatchNativePush = NotificationService.dispatchNativePush.bind(NotificationService);
NotificationService.dispatchNativePush = ((tenantId: string, userId: string, payload: any) =>
  trackBackgroundTask(originalDispatchNativePush(tenantId, userId, payload))) as typeof NotificationService.dispatchNativePush;
