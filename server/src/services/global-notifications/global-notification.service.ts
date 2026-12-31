import { rawPrisma as prisma } from "../../prisma";
import { getIO } from "../../socket";
import { PusherService } from "../pusher.service";
import { AudienceResolverService } from "./audience-resolver.service";
import { GlobalNotificationQueueService } from "./global-notification-queue.service";
import {
  DEFAULT_GLOBAL_TEMPLATES,
  sanitizePlainText,
  sanitizeSafeUrl,
} from "./template-renderer.service";
import {
  AudienceSelectionPayload,
  MaintenanceConfigPayload,
  MaintenanceLifecycleStatus,
  NotificationDisplayConfig,
} from "./types";

const PRIORITY_RANK: Record<string, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

// P2-NOTIF-011: Valid campaign status transition whitelist (prevents arbitrary status overwrites on published/sent campaigns)
const ALLOWED_CAMPAIGN_STATUS_TRANSITIONS: Record<string, Set<string>> = {
  draft: new Set(["draft", "scheduled", "queued", "cancelled"]),
  scheduled: new Set(["scheduled", "draft", "queued", "cancelled"]),
  queued: new Set(["queued", "processing", "cancelled"]),
  processing: new Set(["processing", "published", "active", "failed", "cancelled"]),
  published: new Set(["published", "active", "completed", "expired", "cancelled"]),
  active: new Set(["active", "completed", "expired", "cancelled"]),
  completed: new Set(["completed", "expired"]),
  expired: new Set(["expired"]),
  cancelled: new Set(["cancelled"]),
  failed: new Set(["failed", "queued", "cancelled"]),
};

const LEGACY_BROADCAST_DISMISSED_GROUP = "legacy_broadcast_dismissed";
const LEGACY_BROADCAST_DISMISSED_KEY = "dismissed_ids";

function buildAudienceRows(notificationId: string, audience: AudienceSelectionPayload) {
  const rows: Array<{
    notificationId: string;
    targetType: string;
    targetReference?: string | null;
    tenantScope?: string | null;
    roleScope?: string | null;
    departmentScope?: string | null;
  }> = [];

  if (audience.tenantIds && audience.tenantIds.length > 0) {
    for (const tid of audience.tenantIds) {
      rows.push({
        notificationId,
        targetType: audience.mode,
        targetReference: tid,
        tenantScope: tid,
      });
    }
  }
  if (audience.planIds && audience.planIds.length > 0) {
    for (const pid of audience.planIds) {
      rows.push({ notificationId, targetType: "plan", targetReference: pid });
    }
  }
  if (audience.roleNames && audience.roleNames.length > 0) {
    for (const roleName of audience.roleNames) {
      rows.push({ notificationId, targetType: "role", targetReference: roleName, roleScope: roleName });
    }
  }
  if (audience.workspaceRoleIds && audience.workspaceRoleIds.length > 0) {
    for (const rid of audience.workspaceRoleIds) {
      rows.push({ notificationId, targetType: "workspace_role", targetReference: rid, roleScope: rid });
    }
  }
  if (audience.departmentIds && audience.departmentIds.length > 0) {
    for (const did of audience.departmentIds) {
      rows.push({ notificationId, targetType: "department", targetReference: did, departmentScope: did });
    }
  }
  if (audience.branchIds && audience.branchIds.length > 0) {
    for (const bid of audience.branchIds) {
      rows.push({ notificationId, targetType: "branch", targetReference: bid });
    }
  }
  if (audience.userIds && audience.userIds.length > 0) {
    for (const uid of audience.userIds) {
      rows.push({ notificationId, targetType: "user", targetReference: uid });
    }
  }

  if (rows.length === 0) {
    rows.push({ notificationId, targetType: audience.mode || "global_all_tenants" });
  }
  return rows;
}

export class GlobalNotificationService {
  /**
   * 12-KPI Dashboard Overview Aggregation for `/super/notifications`
   */
  public static async getDashboardOverview() {
    const [
      notifications,
      totalTenants,
      recipientAgg,
      deliveryByStatus,
      pushDeliveryByStatus,
      recentCampaigns,
    ] = await Promise.all([
      prisma.globalNotification.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.tenant.count(),
      prisma.globalNotificationRecipient.findMany({
        select: { tenantId: true, readAt: true, acknowledgedAt: true },
        take: 100000,
      }),
      prisma.globalNotificationDelivery.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.globalNotificationDelivery.groupBy({
        by: ["status"],
        where: { channel: { in: ["mobile_push", "web_push"] } },
        _count: { _all: true },
      }),
      prisma.globalNotification.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    let totalNotifications = 0;
    for (const row of notifications) {
      statusCounts[row.status] = row._count._all;
      totalNotifications += row._count._all;
    }

    const publishedNotifications =
      (statusCounts.published || 0) +
      (statusCounts.active || 0) +
      (statusCounts.completed || 0) +
      (statusCounts.queued || 0) +
      (statusCounts.processing || 0);
    const scheduledNotifications = statusCounts.scheduled || 0;
    const draftNotifications = statusCounts.draft || 0;

    const targetTenantSet = new Set(recipientAgg.map((r) => r.tenantId));
    const totalTargetUsers = recipientAgg.length;
    const readNotifications = recipientAgg.filter((r) => Boolean(r.readAt)).length;
    const unreadNotifications = Math.max(totalTargetUsers - readNotifications, 0);
    const acknowledgedNotifications = recipientAgg.filter((r) => Boolean(r.acknowledgedAt)).length;

    const dMap: Record<string, number> = {};
    for (const row of deliveryByStatus) dMap[row.status] = row._count._all;

    // P0-NOTIF-001: Keep confirmed `delivered` strictly separate from provider acceptance & queued counts
    const successfullyDelivered = dMap.delivered || 0;
    const acceptedCount = (dMap.provider_accepted || 0) + (dMap.accepted || 0);
    const queuedCount = (dMap.queued || 0) + (dMap.provider_queued || 0);
    const failedDeliveries = (dMap.failed || 0) + (dMap.dead_letter || 0);
    const pendingDeliveries = queuedCount + (dMap.processing || 0) + (dMap.retrying || 0);

    const pMap: Record<string, number> = {};
    for (const row of pushDeliveryByStatus) pMap[row.status] = row._count._all;
    const pushAccepted = (pMap.provider_accepted || 0) + (pMap.accepted || 0) + (pMap.delivered || 0);
    const pushFailed = (pMap.failed || 0) + (pMap.dead_letter || 0);
    const pushAttempted = pushAccepted + pushFailed;
    const pushDeliverySuccessRate =
      pushAttempted > 0 ? Math.round((pushAccepted / pushAttempted) * 1000) / 10 : 0;

    return {
      kpis: {
        totalNotifications,
        publishedNotifications,
        scheduledNotifications,
        draftNotifications,
        totalTargetTenants: targetTenantSet.size || totalTenants,
        totalTargetUsers,
        successfullyDelivered,
        deliveredCount: successfullyDelivered,
        acceptedCount,
        queuedCount,
        failedDeliveries,
        pendingDeliveries,
        readNotifications,
        unreadNotifications,
        acknowledgedNotifications,
        pushDeliverySuccessRate,
      },
      channelHealth: await GlobalNotificationQueueService.getChannelHealthAsync(),
      recentCampaigns,
    };
  }

  /**
   * Transaction-safe creation of a GlobalNotification + its audience records.
   * If `publishMode === "immediate"`, immediately enqueues async fan-out (never blocks HTTP).
   */
  public static async createNotification(
    input: any,
    actor: { userId: string; email?: string | null; tenantScopeId?: string | null }
  ) {
    const cleanTitle = sanitizePlainText(input.title);
    const cleanShort = input.shortDescription ? sanitizePlainText(input.shortDescription) : null;
    const cleanMessage = sanitizePlainText(input.message);
    const safeImageUrl = sanitizeSafeUrl(input.imageUrl);
    const safeActionUrl = sanitizeSafeUrl(input.actionUrl);

    const publishMode: "draft" | "immediate" | "scheduled" = input.publishMode || "draft";
    const initialStatus =
      publishMode === "immediate" ? "queued" : publishMode === "scheduled" ? "scheduled" : "draft";

    const audience: AudienceSelectionPayload = input.audience || { mode: "global_all_tenants" };
    const preview = await AudienceResolverService.previewAudience(audience, {
      enforcedTenantId: actor.tenantScopeId || null,
      sampleLimit: 5,
    });

    const maintenanceData: MaintenanceConfigPayload | null = input.maintenance
      ? {
          ...input.maintenance,
          lifecycleStatus:
            publishMode === "draft"
              ? "draft"
              : publishMode === "scheduled"
              ? "scheduled"
              : input.maintenance.lifecycleStatus || "notification_sent",
        }
      : null;

    const created = await prisma.$transaction(async (tx) => {
      const notif = await tx.globalNotification.create({
        data: {
          title: cleanTitle,
          shortDescription: cleanShort,
          message: cleanMessage,
          category: input.category || "general_announcement",
          customCategory: input.customCategory ? sanitizePlainText(input.customCategory) : null,
          priority: input.priority || "normal",
          icon: input.icon || null,
          imageUrl: safeImageUrl,
          attachmentMetadata: input.attachmentMetadata || null,
          actionLabel: input.actionLabel ? sanitizePlainText(input.actionLabel) : null,
          actionUrl: safeActionUrl,
          audienceType: audience.mode || "global_all_tenants",
          audienceConfigJson: audience as any,
          channelsJson: input.channels || { inApp: true, mobilePush: true, inAppPopup: false, webPush: true, email: false },
          displayConfigJson: input.displayConfig || {
            showInNotificationCenter: true,
            showAsPopup: false,
            showAsPush: true,
            showOnDashboard: false,
            showOnLogin: false,
            pinAnnouncement: false,
            allowDismiss: true,
            requireAcknowledgement: false,
            popupFrequency: "once_per_user",
          },
          maintenanceJson: maintenanceData as any,
          isRecurring: Boolean(input.isRecurring),
          recurrenceRule: input.recurrenceRule || null,
          templateId: input.templateId || null,
          status: initialStatus,
          scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
          publishedAt: publishMode === "immediate" ? new Date() : null,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          targetTenantCount: preview.tenantCount,
          targetUserCount: preview.userCount,
          createdBy: actor.userId,
          createdByEmail: actor.email || null,
          tenantScopeId: actor.tenantScopeId || null,
        },
      });

      const audienceRows = buildAudienceRows(notif.id, audience);
      if (audienceRows.length > 0) {
        await tx.globalNotificationAudience.createMany({ data: audienceRows });
      }

      return notif;
    });

    if (publishMode === "immediate") {
      await GlobalNotificationQueueService.enqueueDispatch(created.id);
    }

    return {
      notification: created,
      audiencePreview: preview,
      queued: publishMode === "immediate",
    };
  }

  public static async updateNotification(id: string, input: any) {
    const existing = await prisma.globalNotification.findUnique({ where: { id } });
    if (!existing) return null;

    // P2-NOTIF-011: Whitelist valid campaign status transitions (prevent reverting published/sent campaigns to draft)
    if (input.status !== undefined && input.status !== existing.status) {
      const allowedNext = ALLOWED_CAMPAIGN_STATUS_TRANSITIONS[existing.status] || new Set<string>();
      if (!allowedNext.has(String(input.status))) {
        throw Object.assign(
          new Error(
            `Invalid campaign status transition from "${existing.status}" to "${input.status}".`
          ),
          { status: 400, code: "INVALID_STATUS_TRANSITION" }
        );
      }
    }

    const audience =
      input.audience || (existing.audienceConfigJson as unknown as AudienceSelectionPayload | null);

    // GAP-M004: Track stable contentVersion incremented ONLY when content fields actually change
    const existingDc = ((existing.displayConfigJson as any) || {}) as Record<string, any>;
    const currentContentVersion = Number(existingDc.contentVersion || 1);
    const contentChanged =
      (input.title !== undefined && sanitizePlainText(input.title) !== existing.title) ||
      (input.message !== undefined && sanitizePlainText(input.message) !== existing.message) ||
      (input.shortDescription !== undefined &&
        (input.shortDescription ? sanitizePlainText(input.shortDescription) : null) !==
          existing.shortDescription);
    const nextDisplayConfig =
      input.displayConfig !== undefined || contentChanged
        ? {
            ...existingDc,
            ...(input.displayConfig || {}),
            contentVersion: contentChanged ? currentContentVersion + 1 : currentContentVersion,
            ...(contentChanged ? { contentUpdatedAt: new Date().toISOString() } : {}),
          }
        : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.globalNotification.update({
        where: { id },
        data: {
          ...(input.title !== undefined ? { title: sanitizePlainText(input.title) } : {}),
          ...(input.shortDescription !== undefined
            ? { shortDescription: input.shortDescription ? sanitizePlainText(input.shortDescription) : null }
            : {}),
          ...(input.message !== undefined ? { message: sanitizePlainText(input.message) } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.customCategory !== undefined
            ? { customCategory: input.customCategory ? sanitizePlainText(input.customCategory) : null }
            : {}),
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          ...(input.icon !== undefined ? { icon: input.icon } : {}),
          ...(input.imageUrl !== undefined ? { imageUrl: sanitizeSafeUrl(input.imageUrl) } : {}),
          ...(input.attachmentMetadata !== undefined ? { attachmentMetadata: input.attachmentMetadata } : {}),
          ...(input.actionLabel !== undefined
            ? { actionLabel: input.actionLabel ? sanitizePlainText(input.actionLabel) : null }
            : {}),
          ...(input.actionUrl !== undefined ? { actionUrl: sanitizeSafeUrl(input.actionUrl) } : {}),
          ...(input.audience !== undefined
            ? { audienceType: input.audience.mode, audienceConfigJson: input.audience as any }
            : {}),
          ...(input.channels !== undefined ? { channelsJson: input.channels as any } : {}),
          ...(nextDisplayConfig !== undefined ? { displayConfigJson: nextDisplayConfig as any } : {}),
          ...(input.maintenance !== undefined ? { maintenanceJson: input.maintenance as any } : {}),
          ...(input.isRecurring !== undefined ? { isRecurring: Boolean(input.isRecurring) } : {}),
          ...(input.recurrenceRule !== undefined ? { recurrenceRule: input.recurrenceRule } : {}),
          ...(input.scheduledAt !== undefined
            ? { scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null }
            : {}),
          ...(input.expiresAt !== undefined
            ? { expiresAt: input.expiresAt ? new Date(input.expiresAt) : null }
            : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
        },
      });

      if (input.audience && audience) {
        await tx.globalNotificationAudience.deleteMany({ where: { notificationId: id } });
        await tx.globalNotificationAudience.createMany({
          data: buildAudienceRows(id, audience),
        });
      }

      return next;
    });

    return updated;
  }

  public static async listNotifications(filters: {
    status?: string;
    category?: string;
    priority?: string;
    search?: string;
    popupOnly?: boolean;
    maintenanceOnly?: boolean;
    wishesOnly?: boolean;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(filters.page || 1, 1);
    const limit = Math.min(Math.max(filters.limit || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: any = {};
    if (filters.status && filters.status !== "all") where.status = filters.status;
    if (filters.category && filters.category !== "all") where.category = filters.category;
    if (filters.priority && filters.priority !== "all") where.priority = filters.priority;
    if (filters.maintenanceOnly) where.category = "maintenance";
    if (filters.wishesOnly) {
      where.category = { in: ["birthday_wishes", "work_anniversary", "festival_wishes"] };
    }
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { message: { contains: q, mode: "insensitive" } },
        { shortDescription: { contains: q, mode: "insensitive" } },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.globalNotification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: filters.popupOnly ? 100 : limit,
      }),
      prisma.globalNotification.count({ where }),
    ]);

    const filteredRows = filters.popupOnly
      ? rows.filter((r) => {
          const dc = (r.displayConfigJson as any) || {};
          const ch = (r.channelsJson as any) || {};
          return Boolean(dc.showAsPopup || ch.inAppPopup);
        })
      : rows;

    return {
      items: filteredRows.slice(0, limit),
      total: filters.popupOnly ? filteredRows.length : total,
      page,
      limit,
    };
  }

  public static async getNotificationDetails(id: string) {
    const notif = await prisma.globalNotification.findUnique({
      where: { id },
      include: {
        audiences: true,
        _count: {
          select: { recipients: true, deliveries: true },
        },
      },
    });
    if (!notif) return null;

    const deliveryBreakdown = await prisma.globalNotificationDelivery.groupBy({
      by: ["channel", "status"],
      where: { notificationId: id },
      _count: { _all: true },
    });

    return {
      notification: notif,
      deliveryBreakdown: deliveryBreakdown.map((d) => ({
        channel: d.channel,
        status: d.status,
        count: d._count._all,
      })),
    };
  }

  public static async publishNow(id: string) {
    const existing = await prisma.globalNotification.findUnique({ where: { id } });
    if (!existing) return null;
    if (existing.status === "cancelled") {
      throw new Error("Cancelled notifications cannot be published.");
    }
    await GlobalNotificationQueueService.enqueueDispatch(id);
    return prisma.globalNotification.findUnique({ where: { id } });
  }

  public static async scheduleNotification(id: string, scheduledAtIso: string, expiresAtIso?: string | null) {
    const existing = await prisma.globalNotification.findUnique({ where: { id } });
    if (!existing) return null;
    return prisma.globalNotification.update({
      where: { id },
      data: {
        status: "scheduled",
        scheduledAt: new Date(scheduledAtIso),
        ...(expiresAtIso !== undefined ? { expiresAt: expiresAtIso ? new Date(expiresAtIso) : null } : {}),
      },
    });
  }

  public static async cancelNotification(id: string) {
    const existing = await prisma.globalNotification.findUnique({ where: { id } });
    if (!existing) return null;

    const maint = (existing.maintenanceJson as unknown as MaintenanceConfigPayload | null) || null;
    const updated = await prisma.globalNotification.update({
      where: { id },
      data: {
        status: "cancelled",
        cancelledAt: new Date(),
        ...(maint ? { maintenanceJson: { ...maint, lifecycleStatus: "cancelled" } as any } : {}),
      },
    });

    if (maint) {
      GlobalNotificationQueueService.emitMaintenanceUpdate(id, "cancelled");
    }
    return updated;
  }

  /**
   * Maintenance Lifecycle State Transitions (STRICTLY SEPARATE from actual lockout middleware!)
   */
  public static async updateMaintenanceLifecycle(
    id: string,
    nextStatus: MaintenanceLifecycleStatus,
    options?: { sendCompletionNotification?: boolean; actorUserId?: string; actorEmail?: string | null }
  ) {
    const existing = await prisma.globalNotification.findUnique({ where: { id } });
    if (!existing || existing.category !== "maintenance") return null;

    const maint: MaintenanceConfigPayload = (existing.maintenanceJson as any) || {
      maintenanceType: "scheduled_maintenance",
      severity: "high",
      affectedApplication: "all",
      affectedModules: [],
      lifecycleStatus: "draft",
    };

    const now = new Date();
    const updatedMaint: MaintenanceConfigPayload = {
      ...maint,
      lifecycleStatus: nextStatus,
      ...(nextStatus === "maintenance_completed" ? { actualEndAt: now.toISOString() } : {}),
    };

    const nextCampaignStatus =
      nextStatus === "cancelled"
        ? "cancelled"
        : nextStatus === "maintenance_completed"
        ? "completed"
        : nextStatus === "scheduled"
        ? "scheduled"
        : nextStatus === "draft"
        ? "draft"
        : "active";

    const updated = await prisma.globalNotification.update({
      where: { id },
      data: {
        status: nextCampaignStatus,
        maintenanceJson: updatedMaint as any,
      },
    });

    GlobalNotificationQueueService.emitMaintenanceUpdate(id, nextStatus);

    if (nextStatus === "notification_sent" && existing.status === "draft") {
      await GlobalNotificationQueueService.enqueueDispatch(id);
    }

    // Optional post-maintenance completion broadcast
    if (
      nextStatus === "maintenance_completed" &&
      options?.sendCompletionNotification &&
      !maint.completionNotifiedAt
    ) {
      const completionNotif = await this.createNotification(
        {
          title: `Maintenance Completed: ${existing.title}`,
          shortDescription: "All systems have returned to normal operation.",
          message: `The maintenance window "${existing.title}" has completed successfully. All affected services (${
            maint.affectedModules?.join(", ") || "Platform"
          }) are now operational.`,
          category: "maintenance",
          priority: "normal",
          audience: (existing.audienceConfigJson as any) || { mode: "global_all_tenants" },
          channels: { inApp: true, mobilePush: true, inAppPopup: false, webPush: true, email: false },
          displayConfig: {
            showInNotificationCenter: true,
            showAsPopup: false,
            showAsPush: true,
            showOnDashboard: false,
            showOnLogin: false,
            pinAnnouncement: false,
            allowDismiss: true,
            requireAcknowledgement: false,
            popupFrequency: "once_per_user",
          },
          maintenance: {
            ...updatedMaint,
            lifecycleStatus: "maintenance_completed",
            completionNotifiedAt: now.toISOString(),
          },
          publishMode: "immediate",
        },
        {
          userId: options.actorUserId || existing.createdBy,
          email: options.actorEmail || existing.createdByEmail,
        }
      );

      await prisma.globalNotification.update({
        where: { id },
        data: {
          maintenanceJson: {
            ...updatedMaint,
            completionNotifiedAt: now.toISOString(),
          } as any,
        },
      });

      return { maintenance: updated, completionNotification: completionNotif.notification };
    }

    return { maintenance: updated };
  }

  /**
   * Delivery Analytics & Detailed Report with filters & safe CSV data
   */
  public static async getDeliveryReport(filters: {
    notificationId?: string;
    tenantId?: string;
    channel?: string;
    status?: string;
    priority?: string;
    userRole?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(filters.page || 1, 1);
    const limit = Math.min(Math.max(filters.limit || 25, 1), 200);
    const skip = (page - 1) * limit;

    const where: any = {};
    if (filters.notificationId) where.notificationId = filters.notificationId;
    if (filters.tenantId && filters.tenantId !== "all") where.tenantId = filters.tenantId;
    if (filters.channel && filters.channel !== "all") where.channel = filters.channel;
    if (filters.status && filters.status !== "all") where.status = filters.status;
    if (filters.dateFrom || filters.dateTo) {
      where.createdAt = {
        ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
        ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
      };
    }
    if (filters.priority && filters.priority !== "all") {
      where.notification = { priority: filters.priority };
    }
    if (filters.userRole && filters.userRole !== "all") {
      where.recipient = { userRole: filters.userRole };
    }

    const [deliveries, total, groupedStatus, recipientStats, tenants] = await Promise.all([
      prisma.globalNotificationDelivery.findMany({
        where,
        include: {
          notification: {
            select: { id: true, title: true, category: true, priority: true, status: true },
          },
          recipient: {
            select: {
              id: true,
              userName: true,
              userEmail: true,
              userRole: true,
              readAt: true,
              acknowledgedAt: true,
              dismissedAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.globalNotificationDelivery.count({ where }),
      prisma.globalNotificationDelivery.groupBy({
        by: ["channel", "status"],
        where,
        _count: { _all: true },
      }),
      prisma.globalNotificationRecipient.findMany({
        where: {
          ...(filters.notificationId ? { notificationId: filters.notificationId } : {}),
          ...(filters.tenantId && filters.tenantId !== "all" ? { tenantId: filters.tenantId } : {}),
        },
        select: { readAt: true, acknowledgedAt: true, deliveryStatus: true },
        take: 50000,
      }),
      prisma.tenant.findMany({ select: { id: true, name: true } }),
    ]);

    const tenantNameMap = new Map(tenants.map((t) => [t.id, t.name]));

    let pushQueued = 0;
    let pushAccepted = 0;
    let inAppCreated = 0;
    let failed = 0;
    let pending = 0;

    for (const row of groupedStatus) {
      const c = row._count._all;
      if (row.channel === "mobile_push" || row.channel === "web_push") {
        if (row.status === "queued" || row.status === "retrying" || row.status === "processing") pushQueued += c;
        if (row.status === "provider_accepted" || row.status === "accepted" || row.status === "delivered") pushAccepted += c;
      }
      if (row.channel === "in_app" && (row.status === "delivered" || row.status === "queued" || row.status === "accepted")) {
        inAppCreated += c;
      }
      if (row.status === "failed" || row.status === "dead_letter") failed += c;
      if (row.status === "queued" || row.status === "provider_queued" || row.status === "retrying" || row.status === "processing") pending += c;
    }

    const totalRecipients = recipientStats.length;
    const read = recipientStats.filter((r) => Boolean(r.readAt)).length;
    const acknowledged = recipientStats.filter((r) => Boolean(r.acknowledgedAt)).length;
    const unread = Math.max(totalRecipients - read, 0);
    const expired = recipientStats.filter((r) => r.deliveryStatus === "expired").length;

    return {
      summary: {
        totalRecipients,
        pushQueued,
        pushAcceptedByProvider: pushAccepted,
        inAppCreated,
        read,
        unread,
        acknowledged,
        failed,
        pending,
        expired,
      },
      rows: deliveries.map((d) => ({
        id: d.id,
        notificationId: d.notificationId,
        notificationTitle: d.notification?.title || "",
        category: d.notification?.category || "",
        priority: d.notification?.priority || "normal",
        tenantId: d.tenantId,
        tenantName: tenantNameMap.get(d.tenantId) || d.tenantId,
        userId: d.userId,
        recipientName: d.recipient?.userName || "User",
        recipientEmail: d.recipient?.userEmail || "",
        userRole: d.recipient?.userRole || "employee",
        channel: d.channel,
        provider: d.provider,
        devicePlatform: d.devicePlatform || "unknown",
        status: d.status,
        retryCount: Math.max((d.attempts || 0) - 1, 0),
        readAt: d.recipient?.readAt || null,
        acknowledgedAt: d.recipient?.acknowledgedAt || null,
        failureReason: d.failureReason || null,
        deliveredAt: d.deliveredAt || null,
        createdAt: d.createdAt,
      })),
      total,
      page,
      limit,
    };
  }

  /**
   * Retries failed or dead-letter deliveries for a campaign (or single deliveryId).
   */
  public static async retryFailedDeliveries(params: { notificationId?: string; deliveryId?: string }) {
    const where: any = {
      status: { in: ["failed", "dead_letter", "retrying"] },
      ...(params.notificationId ? { notificationId: params.notificationId } : {}),
      ...(params.deliveryId ? { id: params.deliveryId } : {}),
    };

    const res = await prisma.globalNotificationDelivery.updateMany({
      where,
      data: {
        status: "retrying",
        attempts: 0,
        nextRetryAt: new Date(),
        failureReason: null,
      },
    });

    const processed = await GlobalNotificationQueueService.processRetryQueue();
    return { queuedForRetry: res.count, ...processed };
  }

  // ── TEMPLATES ─────────────────────────────────────────────────────────────

  public static async listTemplates(filters?: { category?: string; language?: string; status?: string }) {
    const count = await prisma.globalNotificationTemplate.count();
    if (count === 0) {
      await prisma.globalNotificationTemplate.createMany({
        data: DEFAULT_GLOBAL_TEMPLATES.map((t) => ({
          ...t,
          status: "active",
        })),
      });
    }

    return prisma.globalNotificationTemplate.findMany({
      where: {
        ...(filters?.category && filters.category !== "all" ? { category: filters.category } : {}),
        ...(filters?.language && filters.language !== "all" ? { language: filters.language } : {}),
        ...(filters?.status && filters.status !== "all" ? { status: filters.status } : {}),
      },
      orderBy: [{ isSystem: "desc" }, { updatedAt: "desc" }],
    });
  }

  public static async createTemplate(input: any, actorId: string) {
    return prisma.globalNotificationTemplate.create({
      data: {
        name: sanitizePlainText(input.name),
        category: input.category || "general_announcement",
        title: sanitizePlainText(input.title),
        shortDescription: input.shortDescription ? sanitizePlainText(input.shortDescription) : null,
        message: sanitizePlainText(input.message),
        defaultImageUrl: sanitizeSafeUrl(input.defaultImageUrl),
        defaultPriority: input.defaultPriority || "normal",
        defaultChannelsJson: input.defaultChannelsJson || null,
        defaultPopupConfigJson: input.defaultPopupConfigJson || null,
        defaultCtaLabel: input.defaultCtaLabel ? sanitizePlainText(input.defaultCtaLabel) : null,
        defaultCtaUrl: sanitizeSafeUrl(input.defaultCtaUrl),
        language: input.language || "en",
        status: input.status || "active",
        isSystem: false,
        createdBy: actorId,
      },
    });
  }

  public static async updateTemplate(id: string, input: any) {
    return prisma.globalNotificationTemplate.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: sanitizePlainText(input.name) } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.title !== undefined ? { title: sanitizePlainText(input.title) } : {}),
        ...(input.shortDescription !== undefined
          ? { shortDescription: input.shortDescription ? sanitizePlainText(input.shortDescription) : null }
          : {}),
        ...(input.message !== undefined ? { message: sanitizePlainText(input.message) } : {}),
        ...(input.defaultImageUrl !== undefined
          ? { defaultImageUrl: sanitizeSafeUrl(input.defaultImageUrl) }
          : {}),
        ...(input.defaultPriority !== undefined ? { defaultPriority: input.defaultPriority } : {}),
        ...(input.defaultChannelsJson !== undefined ? { defaultChannelsJson: input.defaultChannelsJson } : {}),
        ...(input.defaultPopupConfigJson !== undefined
          ? { defaultPopupConfigJson: input.defaultPopupConfigJson }
          : {}),
        ...(input.defaultCtaLabel !== undefined
          ? { defaultCtaLabel: input.defaultCtaLabel ? sanitizePlainText(input.defaultCtaLabel) : null }
          : {}),
        ...(input.defaultCtaUrl !== undefined ? { defaultCtaUrl: sanitizeSafeUrl(input.defaultCtaUrl) } : {}),
        ...(input.language !== undefined ? { language: input.language } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });
  }

  public static async deleteTemplate(id: string) {
    return prisma.globalNotificationTemplate.delete({ where: { id } });
  }

  // ── WISHES SETTINGS ───────────────────────────────────────────────────────

  public static async listWishesSettings() {
    const [tenants, settings] = await Promise.all([
      prisma.tenant.findMany({ select: { id: true, name: true, slug: true }, orderBy: { name: "asc" } }),
      prisma.tenantWishesSetting.findMany(),
    ]);
    const byTenant = new Map(settings.map((s) => [s.tenantId, s]));
    return tenants.map((t) => {
      const s = byTenant.get(t.id);
      return {
        tenantId: t.id,
        tenantName: t.name,
        tenantSlug: t.slug,
        enabled: s?.enabled ?? false,
        birthdayEnabled: s?.birthdayEnabled ?? true,
        workAnniversaryEnabled: s?.workAnniversaryEnabled ?? true,
        festivalEnabled: s?.festivalEnabled ?? true,
        companyAnniversaryEnabled: s?.companyAnniversaryEnabled ?? false,
        companyFoundedDate: s?.companyFoundedDate ?? null,
        audienceScope: s?.audienceScope ?? "recipient_only",
        sendTimeUtc: s?.sendTimeUtc ?? "09:00",
        channelsJson: s?.channelsJson ?? { inApp: true, mobilePush: true, inAppPopup: true, webPush: false, email: false },
        lastRunDate: s?.lastRunDate ?? null,
      };
    });
  }

  public static async upsertWishesSetting(input: any, actorId: string) {
    const tenant = await prisma.tenant.findUnique({ where: { id: input.tenantId }, select: { id: true } });
    if (!tenant) throw new Error("Tenant not found");

    return prisma.tenantWishesSetting.upsert({
      where: { tenantId: input.tenantId },
      create: {
        tenantId: input.tenantId,
        enabled: Boolean(input.enabled),
        birthdayEnabled: input.birthdayEnabled !== false,
        workAnniversaryEnabled: input.workAnniversaryEnabled !== false,
        festivalEnabled: input.festivalEnabled !== false,
        companyAnniversaryEnabled: Boolean(input.companyAnniversaryEnabled),
        companyFoundedDate: input.companyFoundedDate ? new Date(input.companyFoundedDate) : null,
        audienceScope: input.audienceScope || "recipient_only",
        sendTimeUtc: input.sendTimeUtc || "09:00",
        channelsJson: input.channelsJson || { inApp: true, mobilePush: true, inAppPopup: true, webPush: false, email: false },
        birthdayTemplateId: input.birthdayTemplateId || null,
        anniversaryTemplateId: input.anniversaryTemplateId || null,
        festivalTemplateId: input.festivalTemplateId || null,
        updatedBy: actorId,
      },
      update: {
        enabled: Boolean(input.enabled),
        birthdayEnabled: input.birthdayEnabled !== false,
        workAnniversaryEnabled: input.workAnniversaryEnabled !== false,
        festivalEnabled: input.festivalEnabled !== false,
        companyAnniversaryEnabled: Boolean(input.companyAnniversaryEnabled),
        companyFoundedDate: input.companyFoundedDate ? new Date(input.companyFoundedDate) : null,
        audienceScope: input.audienceScope || "recipient_only",
        sendTimeUtc: input.sendTimeUtc || "09:00",
        ...(input.channelsJson !== undefined ? { channelsJson: input.channelsJson } : {}),
        birthdayTemplateId: input.birthdayTemplateId || null,
        anniversaryTemplateId: input.anniversaryTemplateId || null,
        festivalTemplateId: input.festivalTemplateId || null,
        updatedBy: actorId,
      },
    });
  }

  // ── RECIPIENT ENDPOINTS (STRICT TENANT + USER OWNERSHIP) ─────────────────

  /**
   * Returns active popup announcements & banners for the authenticated user within their verified tenant.
   * Respects expiry, server-side dismissal, server-side acknowledgement, popup frequency rules, and priority ordering!
   */
  public static async getActivePopupsForUser(userId: string, tenantId: string, sessionStartedAt?: Date | null) {
    const now = new Date();
    const rows = await prisma.globalNotificationRecipient.findMany({
      where: {
        userId,
        tenantId,
        deletedAt: null,
        notification: {
          status: { in: ["published", "active", "queued", "processing"] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      },
      include: {
        notification: true,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const popups: any[] = [];
    const banners: any[] = [];

    for (const rec of rows) {
      const n = rec.notification;
      if (!n) continue;
      if (n.expiresAt && n.expiresAt.getTime() <= now.getTime()) continue;
      if (n.scheduledAt && n.scheduledAt.getTime() > now.getTime()) continue;

      const dc: NotificationDisplayConfig = {
        showInNotificationCenter: true,
        showAsPopup: false,
        showAsPush: true,
        showOnDashboard: false,
        showOnLogin: false,
        pinAnnouncement: false,
        allowDismiss: true,
        requireAcknowledgement: false,
        popupFrequency: "once_per_user",
        ...((n.displayConfigJson as any) || {}),
      };
      const ch = (n.channelsJson as any) || {};
      const maint = (n.maintenanceJson as unknown as MaintenanceConfigPayload | null) || null;

      // GAP-M003: Mandatory acknowledgement banners become dismissible & hidden once acknowledged!
      const isAcknowledged = Boolean(rec.acknowledgedAt);
      const needsAck = Boolean(dc.requireAcknowledgement && !isAcknowledged);
      const dismissible = !needsAck && dc.allowDismiss !== false;
      const contentVersion = Number((dc as any)?.contentVersion || 1);

      const itemDto = {
        id: n.id,
        recipientId: rec.id,
        title: n.title,
        shortDescription: n.shortDescription,
        message: n.message,
        category: n.category,
        customCategory: n.customCategory,
        priority: n.priority,
        severity:
          n.priority === "critical" || n.category === "emergency"
            ? "critical"
            : n.category === "maintenance"
            ? "maintenance"
            : n.priority === "high"
            ? "warning"
            : "info",
        imageUrl: n.imageUrl,
        attachmentMetadata: n.attachmentMetadata,
        ctaLabel: n.actionLabel,
        ctaUrl: n.actionUrl,
        actionLabel: n.actionLabel,
        actionUrl: n.actionUrl,
        displayMode:
          (dc.showAsPopup || ch.inAppPopup) && (dc.showOnDashboard || dc.pinAnnouncement)
            ? "both"
            : dc.showAsPopup || ch.inAppPopup
            ? "popup"
            : "banner",
        displayConfig: dc,
        dismissible,
        requireAcknowledgement: Boolean(dc.requireAcknowledgement),
        popupFrequency: dc.popupFrequency,
        popupType: dc.popupType || (n.category === "maintenance" ? "maintenance_warning" : "standard_announcement"),
        maintenance: maint,
        contentVersion,
        startsAt: (n.publishedAt || n.createdAt).toISOString(),
        endsAt: n.expiresAt ? n.expiresAt.toISOString() : null,
        updatedAt: ((dc as any)?.contentUpdatedAt || n.updatedAt.toISOString()),
        readAt: rec.readAt ? rec.readAt.toISOString() : null,
        acknowledgedAt: rec.acknowledgedAt ? rec.acknowledgedAt.toISOString() : null,
        dismissedAt: rec.dismissedAt ? rec.dismissedAt.toISOString() : null,
      };

      // GAP-M003: Return banner ONLY while !rec.dismissedAt && (!dc.requireAcknowledgement || !isAcknowledged)
      const showBanner =
        dc.showOnDashboard ||
        dc.pinAnnouncement ||
        (n.category === "maintenance" && maint?.lifecycleStatus !== "maintenance_completed");
      if (showBanner && !rec.dismissedAt && (!dc.requireAcknowledgement || !isAcknowledged)) {
        banners.push(itemDto);
      }

      // Popup eligibility per frequency rule
      if (dc.showAsPopup || ch.inAppPopup) {
        if (dc.requireAcknowledgement && rec.acknowledgedAt) {
          continue; // Already acknowledged — never loop!
        }
        let eligible = false;
        switch (dc.popupFrequency) {
          case "once_per_user":
            eligible = !rec.dismissedAt && !rec.acknowledgedAt && rec.popupShownCount === 0;
            break;
          case "once_per_session":
            if (rec.dismissedAt && (!sessionStartedAt || rec.dismissedAt >= sessionStartedAt)) {
              eligible = false;
            } else {
              eligible = !rec.acknowledgedAt;
            }
            break;
          case "every_login_until_acknowledged":
            eligible = !rec.acknowledgedAt && (!rec.dismissedAt || (sessionStartedAt ? rec.dismissedAt < sessionStartedAt : false));
            break;
          case "until_expiry":
            eligible = !rec.acknowledgedAt && !rec.dismissedAt;
            break;
          case "custom": {
            const hours = Math.max(dc.customFrequencyHours || 24, 1);
            const lastMs = rec.lastPopupShownAt?.getTime() || rec.dismissedAt?.getTime() || 0;
            eligible = !rec.acknowledgedAt && Date.now() - lastMs >= hours * 3600 * 1000;
            break;
          }
          default:
            eligible = !rec.dismissedAt && !rec.acknowledgedAt;
        }
        if (eligible) {
          popups.push(itemDto);
        }
      }
    }

    // Priority-order popups so Critical Emergency overrides ordinary popups
    popups.sort((a, b) => {
      const pDiff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
      if (pDiff !== 0) return pDiff;
      return Date.parse(b.startsAt) - Date.parse(a.startsAt);
    });

    return { popups, banners };
  }

  /**
   * Recipient detail lookup by notificationId — validates ownership, tenant match, and expiry.
   */
  public static async getRecipientNotificationDetail(
    notificationId: string,
    userId: string,
    tenantId: string
  ) {
    // Support lookup by either GlobalNotification.id or standard Notification.id
    const globalRec = await prisma.globalNotificationRecipient.findFirst({
      where: {
        userId,
        tenantId,
        deletedAt: null,
        OR: [{ notificationId }, { inAppNotificationId: notificationId }],
      },
      include: { notification: true },
    });

    if (globalRec?.notification) {
      const n = globalRec.notification;
      const isExpired = Boolean(n.expiresAt && n.expiresAt.getTime() <= Date.now());
      return {
        source: "global",
        id: n.id,
        recipientId: globalRec.id,
        inAppNotificationId: globalRec.inAppNotificationId,
        title: n.title,
        shortDescription: n.shortDescription,
        message: n.message,
        category: n.category,
        priority: n.priority,
        imageUrl: n.imageUrl,
        attachmentMetadata: n.attachmentMetadata,
        actionLabel: n.actionLabel,
        actionUrl: n.actionUrl,
        displayConfig: n.displayConfigJson,
        maintenance: n.maintenanceJson,
        sender: n.createdByEmail || "MasterHRMS Platform",
        publishedAt: (n.publishedAt || n.createdAt).toISOString(),
        expiresAt: n.expiresAt ? n.expiresAt.toISOString() : null,
        isExpired,
        readAt: globalRec.readAt ? globalRec.readAt.toISOString() : null,
        acknowledgedAt: globalRec.acknowledgedAt ? globalRec.acknowledgedAt.toISOString() : null,
        dismissedAt: globalRec.dismissedAt ? globalRec.dismissedAt.toISOString() : null,
      };
    }

    const regular = await prisma.notification.findFirst({
      where: { id: notificationId, userId, tenantId },
    });
    if (!regular) return null;

    const meta = (regular.metadataJson as any) || {};
    return {
      source: "workspace",
      id: regular.id,
      recipientId: null,
      inAppNotificationId: regular.id,
      title: regular.title,
      shortDescription: meta.shortDescription || null,
      message: regular.body,
      category: meta.category || regular.module.toLowerCase(),
      priority: meta.priority || "normal",
      imageUrl: meta.imageUrl || null,
      attachmentMetadata: meta.attachmentMetadata || null,
      actionLabel: meta.actionLabel || null,
      actionUrl: regular.linkTo || meta.actionUrl || null,
      displayConfig: { requireAcknowledgement: Boolean(meta.requireAcknowledgement), allowDismiss: true },
      maintenance: meta.maintenance || null,
      sender: "Workspace System",
      publishedAt: regular.createdAt.toISOString(),
      expiresAt: meta.expiresAt || null,
      isExpired: Boolean(meta.expiresAt && Date.parse(meta.expiresAt) <= Date.now()),
      readAt: regular.readAt ? regular.readAt.toISOString() : null,
      acknowledgedAt: null,
      dismissedAt: null,
    };
  }

  /**
   * GAP-M022: Reads per-user dismissed legacy broadcast IDs from Setting(USER).
   */
  public static async getDismissedLegacyBroadcastIds(userId: string): Promise<Set<string>> {
    if (!userId) return new Set();
    try {
      const row = await prisma.setting.findFirst({
        where: {
          scope: "USER",
          scopeId: userId,
          group: LEGACY_BROADCAST_DISMISSED_GROUP,
          key: LEGACY_BROADCAST_DISMISSED_KEY,
        },
      });
      const arr = Array.isArray(row?.valueJson) ? (row!.valueJson as unknown[]) : [];
      return new Set(arr.filter((v): v is string => typeof v === "string" && v.trim().length > 0));
    } catch {
      return new Set();
    }
  }

  /**
   * GAP-M022: Persists a dismissed legacy broadcast ID per user so it never reappears on refetch/remount.
   */
  public static async dismissLegacyBroadcastForUser(
    userId: string,
    broadcastId: string,
    tenantId?: string | null
  ): Promise<{ dismissed: boolean; dismissedIds: string[] }> {
    const cleanId = String(broadcastId || "").trim();
    if (!userId || !cleanId) return { dismissed: false, dismissedIds: [] };

    const existingSet = await this.getDismissedLegacyBroadcastIds(userId);
    existingSet.add(cleanId);
    const nextIds = Array.from(existingSet).slice(-200);

    try {
      if (typeof prisma.setting?.upsert === "function") {
        await prisma.setting.upsert({
          where: {
            scope_scopeId_key: {
              scope: "USER",
              scopeId: userId,
              key: LEGACY_BROADCAST_DISMISSED_KEY,
            },
          },
          create: {
            scope: "USER",
            scopeId: userId,
            group: LEGACY_BROADCAST_DISMISSED_GROUP,
            key: LEGACY_BROADCAST_DISMISSED_KEY,
            valueJson: nextIds as any,
            valueType: "JSON",
            updatedBy: userId,
          },
          update: {
            group: LEGACY_BROADCAST_DISMISSED_GROUP,
            valueJson: nextIds as any,
            updatedBy: userId,
            updatedAt: new Date(),
          },
        });
      }
    } catch {
      // ignore if setting store is unavailable in a minimal mock
    }

    const evt = {
      id: cleanId,
      notificationId: cleanId,
      userId,
      tenantId: tenantId || undefined,
      dismissedAt: new Date().toISOString(),
    };
    const io = getIO();
    if (io) {
      io.to(`user:${userId}`).emit("notification:dismissed", evt);
    }
    if (tenantId) {
      void PusherService.triggerUserEvent(tenantId, userId, "notification:dismissed", evt).catch(() => {});
    }

    return { dismissed: true, dismissedIds: nextIds };
  }

  /**
   * P0-NOTIF-001: Client-confirmed popup presentation helper (marks in_app_popup delivery as delivered).
   */
  public static async markPopupShown(notificationId: string, userId: string, tenantId: string) {
    return this.recordRecipientAction({
      notificationId,
      userId,
      tenantId,
      action: "popup_shown",
    });
  }

  /**
   * Recipient state mutations: read, acknowledge, dismiss, popup_shown, delete_personal
   */
  public static async recordRecipientAction(params: {
    notificationId: string;
    userId: string;
    tenantId: string;
    action: "read" | "unread" | "acknowledge" | "dismiss" | "popup_shown" | "delete";
  }) {
    const now = new Date();
    const rec = await prisma.globalNotificationRecipient.findFirst({
      where: {
        userId: params.userId,
        tenantId: params.tenantId,
        OR: [{ notificationId: params.notificationId }, { inAppNotificationId: params.notificationId }],
      },
      include: { notification: true },
    });

    if (!rec) {
      // Fallback for regular workspace notifications & legacy broadcasts (GAP-M022)
      if (params.action === "read") {
        await prisma.notification.updateMany({
          where: { id: params.notificationId, userId: params.userId, tenantId: params.tenantId },
          data: { readAt: now },
        });
        const io = getIO();
        const evt = { id: params.notificationId, notificationId: params.notificationId, userId: params.userId, tenantId: params.tenantId, readAt: now.toISOString() };
        if (io) io.to(`user:${params.userId}`).emit("notification:read", evt);
        void PusherService.triggerUserEvent(params.tenantId, params.userId, "notification:read", evt).catch(() => {});
        return { updated: true };
      }
      if (params.action === "unread") {
        await prisma.notification.updateMany({
          where: { id: params.notificationId, userId: params.userId, tenantId: params.tenantId },
          data: { readAt: null },
        });
        const io = getIO();
        const evt = { id: params.notificationId, notificationId: params.notificationId, userId: params.userId, tenantId: params.tenantId };
        if (io) io.to(`user:${params.userId}`).emit("notification:unread", evt);
        void PusherService.triggerUserEvent(params.tenantId, params.userId, "notification:unread", evt).catch(() => {});
        return { updated: true };
      }
      if (params.action === "dismiss") {
        await prisma.notification
          .deleteMany({
            where: { id: params.notificationId, userId: params.userId, tenantId: params.tenantId },
          })
          .catch(() => {});
        await this.dismissLegacyBroadcastForUser(params.userId, params.notificationId, params.tenantId);
        return { updated: true, legacyBroadcastDismissed: true };
      }
      if (params.action === "delete") {
        await prisma.notification.deleteMany({
          where: { id: params.notificationId, userId: params.userId, tenantId: params.tenantId },
        });
        const io = getIO();
        const evt = { id: params.notificationId, notificationId: params.notificationId, userId: params.userId, tenantId: params.tenantId };
        if (io) io.to(`user:${params.userId}`).emit("notification:deleted", evt);
        void PusherService.triggerUserEvent(params.tenantId, params.userId, "notification:deleted", evt).catch(() => {});
        return { updated: true };
      }
      return { updated: false };
    }

    const dc = (rec.notification?.displayConfigJson as any) || {};
    if (params.action === "dismiss" && dc.requireAcknowledgement && !rec.acknowledgedAt && dc.allowDismiss === false) {
      throw new Error("This critical announcement requires explicit acknowledgement before closing.");
    }

    const updateData: any = {};
    if (params.action === "read") {
      updateData.readAt = rec.readAt || now;
      updateData.deliveryStatus = "delivered";
    } else if (params.action === "unread") {
      updateData.readAt = null;
    } else if (params.action === "acknowledge") {
      updateData.readAt = rec.readAt || now;
      updateData.acknowledgedAt = rec.acknowledgedAt || now;
      updateData.dismissedAt = rec.dismissedAt || now;
      updateData.deliveryStatus = "delivered";
    } else if (params.action === "dismiss") {
      updateData.dismissedAt = now;
      updateData.popupShownCount = (rec.popupShownCount || 0) + 1;
      updateData.lastPopupShownAt = now;
      updateData.deliveryStatus = "delivered";
    } else if (params.action === "popup_shown") {
      updateData.popupShownCount = (rec.popupShownCount || 0) + 1;
      updateData.lastPopupShownAt = now;
      updateData.deliveryStatus = "delivered";
    } else if (params.action === "delete") {
      updateData.deletedAt = now;
      updateData.dismissedAt = rec.dismissedAt || now;
    }

    await prisma.globalNotificationRecipient.update({
      where: { id: rec.id },
      data: updateData,
    });

    // P0-NOTIF-001: Confirm client-verified delivery on popup_shown / read / acknowledge / dismiss
    if (params.action === "popup_shown") {
      await prisma.globalNotificationDelivery
        .updateMany({
          where: {
            recipientId: rec.id,
            channel: "in_app_popup",
            status: { in: ["queued", "processing", "retrying"] },
          },
          data: { status: "delivered", deliveredAt: now },
        })
        .catch(() => {});
    } else if (params.action === "read" || params.action === "acknowledge" || params.action === "dismiss") {
      await prisma.globalNotificationDelivery
        .updateMany({
          where: {
            recipientId: rec.id,
            channel: { in: ["in_app", "in_app_popup"] },
            status: { in: ["queued", "processing", "retrying"] },
          },
          data: { status: "delivered", deliveredAt: now },
        })
        .catch(() => {});
    }

    if (rec.inAppNotificationId) {
      if (params.action === "read" || params.action === "acknowledge") {
        await prisma.notification
          .updateMany({
            where: { id: rec.inAppNotificationId, userId: params.userId, tenantId: params.tenantId },
            data: { readAt: now },
          })
          .catch(() => {});
      } else if (params.action === "unread") {
        await prisma.notification
          .updateMany({
            where: { id: rec.inAppNotificationId, userId: params.userId, tenantId: params.tenantId },
            data: { readAt: null },
          })
          .catch(() => {});
      } else if (params.action === "delete") {
        await prisma.notification
          .deleteMany({
            where: { id: rec.inAppNotificationId, userId: params.userId, tenantId: params.tenantId },
          })
          .catch(() => {});
      }
    }

    await GlobalNotificationQueueService.refreshCampaignAggregates(rec.notificationId);

    const io = getIO();
    if (params.action === "acknowledge") {
      const ackEvent = {
        id: rec.inAppNotificationId || rec.notificationId,
        notificationId: rec.notificationId,
        recipientId: rec.id,
        userId: params.userId,
        tenantId: params.tenantId,
        acknowledgedAt: now.toISOString(),
      };
      if (io) io.to(`user:${params.userId}`).emit("notification:ack", ackEvent);
      void PusherService.triggerUserEvent(params.tenantId, params.userId, "notification:ack", ackEvent).catch(
        () => {}
      );
    } else if (params.action === "dismiss") {
      const dismissEvent = {
        id: rec.inAppNotificationId || rec.notificationId,
        notificationId: rec.notificationId,
        recipientId: rec.id,
        userId: params.userId,
        tenantId: params.tenantId,
        dismissedAt: now.toISOString(),
      };
      if (io) io.to(`user:${params.userId}`).emit("notification:dismissed", dismissEvent);
      void PusherService.triggerUserEvent(params.tenantId, params.userId, "notification:dismissed", dismissEvent).catch(
        () => {}
      );
    } else if (params.action === "read" || params.action === "unread" || params.action === "delete") {
      const evtName =
        params.action === "read"
          ? "notification:read"
          : params.action === "unread"
            ? "notification:unread"
            : "notification:deleted";
      const evtPayload = {
        id: rec.inAppNotificationId || rec.notificationId,
        notificationId: rec.notificationId,
        recipientId: rec.id,
        userId: params.userId,
        tenantId: params.tenantId,
      };
      if (io) io.to(`user:${params.userId}`).emit(evtName, evtPayload);
      void PusherService.triggerUserEvent(params.tenantId, params.userId, evtName, evtPayload).catch(
        () => {}
      );
    }

    return { updated: true, notificationId: rec.notificationId, action: params.action };
  }
}
