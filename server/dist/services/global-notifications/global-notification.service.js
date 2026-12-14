"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GlobalNotificationService = void 0;
const prisma_1 = require("../../prisma");
const socket_1 = require("../../socket");
const pusher_service_1 = require("../pusher.service");
const audience_resolver_service_1 = require("./audience-resolver.service");
const global_notification_queue_service_1 = require("./global-notification-queue.service");
const template_renderer_service_1 = require("./template-renderer.service");
const PRIORITY_RANK = {
    critical: 4,
    high: 3,
    normal: 2,
    low: 1,
};
function buildAudienceRows(notificationId, audience) {
    const rows = [];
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
class GlobalNotificationService {
    /**
     * 12-KPI Dashboard Overview Aggregation for `/super/notifications`
     */
    static async getDashboardOverview() {
        const [notifications, totalTenants, recipientAgg, deliveryByStatus, pushDeliveryByStatus, recentCampaigns,] = await Promise.all([
            prisma_1.rawPrisma.globalNotification.groupBy({
                by: ["status"],
                _count: { _all: true },
            }),
            prisma_1.rawPrisma.tenant.count(),
            prisma_1.rawPrisma.globalNotificationRecipient.findMany({
                select: { tenantId: true, readAt: true, acknowledgedAt: true },
                take: 100000,
            }),
            prisma_1.rawPrisma.globalNotificationDelivery.groupBy({
                by: ["status"],
                _count: { _all: true },
            }),
            prisma_1.rawPrisma.globalNotificationDelivery.groupBy({
                by: ["status"],
                where: { channel: { in: ["mobile_push", "web_push"] } },
                _count: { _all: true },
            }),
            prisma_1.rawPrisma.globalNotification.findMany({
                orderBy: { createdAt: "desc" },
                take: 8,
            }),
        ]);
        const statusCounts = {};
        let totalNotifications = 0;
        for (const row of notifications) {
            statusCounts[row.status] = row._count._all;
            totalNotifications += row._count._all;
        }
        const publishedNotifications = (statusCounts.published || 0) +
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
        const dMap = {};
        for (const row of deliveryByStatus)
            dMap[row.status] = row._count._all;
        const successfullyDelivered = (dMap.delivered || 0) + (dMap.accepted || 0);
        const failedDeliveries = (dMap.failed || 0) + (dMap.dead_letter || 0);
        const pendingDeliveries = (dMap.queued || 0) + (dMap.processing || 0) + (dMap.retrying || 0);
        const pMap = {};
        for (const row of pushDeliveryByStatus)
            pMap[row.status] = row._count._all;
        const pushAccepted = (pMap.accepted || 0) + (pMap.delivered || 0);
        const pushFailed = (pMap.failed || 0) + (pMap.dead_letter || 0);
        const pushAttempted = pushAccepted + pushFailed;
        const pushDeliverySuccessRate = pushAttempted > 0 ? Math.round((pushAccepted / pushAttempted) * 1000) / 10 : 0;
        return {
            kpis: {
                totalNotifications,
                publishedNotifications,
                scheduledNotifications,
                draftNotifications,
                totalTargetTenants: targetTenantSet.size || totalTenants,
                totalTargetUsers,
                successfullyDelivered,
                failedDeliveries,
                pendingDeliveries,
                readNotifications,
                unreadNotifications,
                acknowledgedNotifications,
                pushDeliverySuccessRate,
            },
            channelHealth: global_notification_queue_service_1.GlobalNotificationQueueService.getChannelHealth(),
            recentCampaigns,
        };
    }
    /**
     * Transaction-safe creation of a GlobalNotification + its audience records.
     * If `publishMode === "immediate"`, immediately enqueues async fan-out (never blocks HTTP).
     */
    static async createNotification(input, actor) {
        const cleanTitle = (0, template_renderer_service_1.sanitizePlainText)(input.title);
        const cleanShort = input.shortDescription ? (0, template_renderer_service_1.sanitizePlainText)(input.shortDescription) : null;
        const cleanMessage = (0, template_renderer_service_1.sanitizePlainText)(input.message);
        const safeImageUrl = (0, template_renderer_service_1.sanitizeSafeUrl)(input.imageUrl);
        const safeActionUrl = (0, template_renderer_service_1.sanitizeSafeUrl)(input.actionUrl);
        const publishMode = input.publishMode || "draft";
        const initialStatus = publishMode === "immediate" ? "queued" : publishMode === "scheduled" ? "scheduled" : "draft";
        const audience = input.audience || { mode: "global_all_tenants" };
        const preview = await audience_resolver_service_1.AudienceResolverService.previewAudience(audience, {
            enforcedTenantId: actor.tenantScopeId || null,
            sampleLimit: 5,
        });
        const maintenanceData = input.maintenance
            ? {
                ...input.maintenance,
                lifecycleStatus: publishMode === "draft"
                    ? "draft"
                    : publishMode === "scheduled"
                        ? "scheduled"
                        : input.maintenance.lifecycleStatus || "notification_sent",
            }
            : null;
        const created = await prisma_1.rawPrisma.$transaction(async (tx) => {
            const notif = await tx.globalNotification.create({
                data: {
                    title: cleanTitle,
                    shortDescription: cleanShort,
                    message: cleanMessage,
                    category: input.category || "general_announcement",
                    customCategory: input.customCategory ? (0, template_renderer_service_1.sanitizePlainText)(input.customCategory) : null,
                    priority: input.priority || "normal",
                    icon: input.icon || null,
                    imageUrl: safeImageUrl,
                    attachmentMetadata: input.attachmentMetadata || null,
                    actionLabel: input.actionLabel ? (0, template_renderer_service_1.sanitizePlainText)(input.actionLabel) : null,
                    actionUrl: safeActionUrl,
                    audienceType: audience.mode || "global_all_tenants",
                    audienceConfigJson: audience,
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
                    maintenanceJson: maintenanceData,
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
            await global_notification_queue_service_1.GlobalNotificationQueueService.enqueueDispatch(created.id);
        }
        return {
            notification: created,
            audiencePreview: preview,
            queued: publishMode === "immediate",
        };
    }
    static async updateNotification(id, input) {
        const existing = await prisma_1.rawPrisma.globalNotification.findUnique({ where: { id } });
        if (!existing)
            return null;
        const audience = input.audience || existing.audienceConfigJson;
        const updated = await prisma_1.rawPrisma.$transaction(async (tx) => {
            const next = await tx.globalNotification.update({
                where: { id },
                data: {
                    ...(input.title !== undefined ? { title: (0, template_renderer_service_1.sanitizePlainText)(input.title) } : {}),
                    ...(input.shortDescription !== undefined
                        ? { shortDescription: input.shortDescription ? (0, template_renderer_service_1.sanitizePlainText)(input.shortDescription) : null }
                        : {}),
                    ...(input.message !== undefined ? { message: (0, template_renderer_service_1.sanitizePlainText)(input.message) } : {}),
                    ...(input.category !== undefined ? { category: input.category } : {}),
                    ...(input.customCategory !== undefined
                        ? { customCategory: input.customCategory ? (0, template_renderer_service_1.sanitizePlainText)(input.customCategory) : null }
                        : {}),
                    ...(input.priority !== undefined ? { priority: input.priority } : {}),
                    ...(input.icon !== undefined ? { icon: input.icon } : {}),
                    ...(input.imageUrl !== undefined ? { imageUrl: (0, template_renderer_service_1.sanitizeSafeUrl)(input.imageUrl) } : {}),
                    ...(input.attachmentMetadata !== undefined ? { attachmentMetadata: input.attachmentMetadata } : {}),
                    ...(input.actionLabel !== undefined
                        ? { actionLabel: input.actionLabel ? (0, template_renderer_service_1.sanitizePlainText)(input.actionLabel) : null }
                        : {}),
                    ...(input.actionUrl !== undefined ? { actionUrl: (0, template_renderer_service_1.sanitizeSafeUrl)(input.actionUrl) } : {}),
                    ...(input.audience !== undefined
                        ? { audienceType: input.audience.mode, audienceConfigJson: input.audience }
                        : {}),
                    ...(input.channels !== undefined ? { channelsJson: input.channels } : {}),
                    ...(input.displayConfig !== undefined ? { displayConfigJson: input.displayConfig } : {}),
                    ...(input.maintenance !== undefined ? { maintenanceJson: input.maintenance } : {}),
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
    static async listNotifications(filters) {
        const page = Math.max(filters.page || 1, 1);
        const limit = Math.min(Math.max(filters.limit || 20, 1), 100);
        const skip = (page - 1) * limit;
        const where = {};
        if (filters.status && filters.status !== "all")
            where.status = filters.status;
        if (filters.category && filters.category !== "all")
            where.category = filters.category;
        if (filters.priority && filters.priority !== "all")
            where.priority = filters.priority;
        if (filters.maintenanceOnly)
            where.category = "maintenance";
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
            prisma_1.rawPrisma.globalNotification.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip,
                take: filters.popupOnly ? 100 : limit,
            }),
            prisma_1.rawPrisma.globalNotification.count({ where }),
        ]);
        const filteredRows = filters.popupOnly
            ? rows.filter((r) => {
                const dc = r.displayConfigJson || {};
                const ch = r.channelsJson || {};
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
    static async getNotificationDetails(id) {
        const notif = await prisma_1.rawPrisma.globalNotification.findUnique({
            where: { id },
            include: {
                audiences: true,
                _count: {
                    select: { recipients: true, deliveries: true },
                },
            },
        });
        if (!notif)
            return null;
        const deliveryBreakdown = await prisma_1.rawPrisma.globalNotificationDelivery.groupBy({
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
    static async publishNow(id) {
        const existing = await prisma_1.rawPrisma.globalNotification.findUnique({ where: { id } });
        if (!existing)
            return null;
        if (existing.status === "cancelled") {
            throw new Error("Cancelled notifications cannot be published.");
        }
        await global_notification_queue_service_1.GlobalNotificationQueueService.enqueueDispatch(id);
        return prisma_1.rawPrisma.globalNotification.findUnique({ where: { id } });
    }
    static async scheduleNotification(id, scheduledAtIso, expiresAtIso) {
        const existing = await prisma_1.rawPrisma.globalNotification.findUnique({ where: { id } });
        if (!existing)
            return null;
        return prisma_1.rawPrisma.globalNotification.update({
            where: { id },
            data: {
                status: "scheduled",
                scheduledAt: new Date(scheduledAtIso),
                ...(expiresAtIso !== undefined ? { expiresAt: expiresAtIso ? new Date(expiresAtIso) : null } : {}),
            },
        });
    }
    static async cancelNotification(id) {
        const existing = await prisma_1.rawPrisma.globalNotification.findUnique({ where: { id } });
        if (!existing)
            return null;
        const maint = existing.maintenanceJson || null;
        const updated = await prisma_1.rawPrisma.globalNotification.update({
            where: { id },
            data: {
                status: "cancelled",
                cancelledAt: new Date(),
                ...(maint ? { maintenanceJson: { ...maint, lifecycleStatus: "cancelled" } } : {}),
            },
        });
        if (maint) {
            global_notification_queue_service_1.GlobalNotificationQueueService.emitMaintenanceUpdate(id, "cancelled");
        }
        return updated;
    }
    /**
     * Maintenance Lifecycle State Transitions (STRICTLY SEPARATE from actual lockout middleware!)
     */
    static async updateMaintenanceLifecycle(id, nextStatus, options) {
        const existing = await prisma_1.rawPrisma.globalNotification.findUnique({ where: { id } });
        if (!existing || existing.category !== "maintenance")
            return null;
        const maint = existing.maintenanceJson || {
            maintenanceType: "scheduled_maintenance",
            severity: "high",
            affectedApplication: "all",
            affectedModules: [],
            lifecycleStatus: "draft",
        };
        const now = new Date();
        const updatedMaint = {
            ...maint,
            lifecycleStatus: nextStatus,
            ...(nextStatus === "maintenance_completed" ? { actualEndAt: now.toISOString() } : {}),
        };
        const nextCampaignStatus = nextStatus === "cancelled"
            ? "cancelled"
            : nextStatus === "maintenance_completed"
                ? "completed"
                : nextStatus === "scheduled"
                    ? "scheduled"
                    : nextStatus === "draft"
                        ? "draft"
                        : "active";
        const updated = await prisma_1.rawPrisma.globalNotification.update({
            where: { id },
            data: {
                status: nextCampaignStatus,
                maintenanceJson: updatedMaint,
            },
        });
        global_notification_queue_service_1.GlobalNotificationQueueService.emitMaintenanceUpdate(id, nextStatus);
        if (nextStatus === "notification_sent" && existing.status === "draft") {
            await global_notification_queue_service_1.GlobalNotificationQueueService.enqueueDispatch(id);
        }
        // Optional post-maintenance completion broadcast
        if (nextStatus === "maintenance_completed" &&
            options?.sendCompletionNotification &&
            !maint.completionNotifiedAt) {
            const completionNotif = await this.createNotification({
                title: `Maintenance Completed: ${existing.title}`,
                shortDescription: "All systems have returned to normal operation.",
                message: `The maintenance window "${existing.title}" has completed successfully. All affected services (${maint.affectedModules?.join(", ") || "Platform"}) are now operational.`,
                category: "maintenance",
                priority: "normal",
                audience: existing.audienceConfigJson || { mode: "global_all_tenants" },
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
            }, {
                userId: options.actorUserId || existing.createdBy,
                email: options.actorEmail || existing.createdByEmail,
            });
            await prisma_1.rawPrisma.globalNotification.update({
                where: { id },
                data: {
                    maintenanceJson: {
                        ...updatedMaint,
                        completionNotifiedAt: now.toISOString(),
                    },
                },
            });
            return { maintenance: updated, completionNotification: completionNotif.notification };
        }
        return { maintenance: updated };
    }
    /**
     * Delivery Analytics & Detailed Report with filters & safe CSV data
     */
    static async getDeliveryReport(filters) {
        const page = Math.max(filters.page || 1, 1);
        const limit = Math.min(Math.max(filters.limit || 25, 1), 200);
        const skip = (page - 1) * limit;
        const where = {};
        if (filters.notificationId)
            where.notificationId = filters.notificationId;
        if (filters.tenantId && filters.tenantId !== "all")
            where.tenantId = filters.tenantId;
        if (filters.channel && filters.channel !== "all")
            where.channel = filters.channel;
        if (filters.status && filters.status !== "all")
            where.status = filters.status;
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
            prisma_1.rawPrisma.globalNotificationDelivery.findMany({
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
            prisma_1.rawPrisma.globalNotificationDelivery.count({ where }),
            prisma_1.rawPrisma.globalNotificationDelivery.groupBy({
                by: ["channel", "status"],
                where,
                _count: { _all: true },
            }),
            prisma_1.rawPrisma.globalNotificationRecipient.findMany({
                where: {
                    ...(filters.notificationId ? { notificationId: filters.notificationId } : {}),
                    ...(filters.tenantId && filters.tenantId !== "all" ? { tenantId: filters.tenantId } : {}),
                },
                select: { readAt: true, acknowledgedAt: true, deliveryStatus: true },
                take: 50000,
            }),
            prisma_1.rawPrisma.tenant.findMany({ select: { id: true, name: true } }),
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
                if (row.status === "queued" || row.status === "retrying" || row.status === "processing")
                    pushQueued += c;
                if (row.status === "accepted" || row.status === "delivered")
                    pushAccepted += c;
            }
            if (row.channel === "in_app" && (row.status === "delivered" || row.status === "accepted")) {
                inAppCreated += c;
            }
            if (row.status === "failed" || row.status === "dead_letter")
                failed += c;
            if (row.status === "queued" || row.status === "retrying" || row.status === "processing")
                pending += c;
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
    static async retryFailedDeliveries(params) {
        const where = {
            status: { in: ["failed", "dead_letter", "retrying"] },
            ...(params.notificationId ? { notificationId: params.notificationId } : {}),
            ...(params.deliveryId ? { id: params.deliveryId } : {}),
        };
        const res = await prisma_1.rawPrisma.globalNotificationDelivery.updateMany({
            where,
            data: {
                status: "retrying",
                attempts: 0,
                nextRetryAt: new Date(),
                failureReason: null,
            },
        });
        const processed = await global_notification_queue_service_1.GlobalNotificationQueueService.processRetryQueue();
        return { queuedForRetry: res.count, ...processed };
    }
    // ── TEMPLATES ─────────────────────────────────────────────────────────────
    static async listTemplates(filters) {
        const count = await prisma_1.rawPrisma.globalNotificationTemplate.count();
        if (count === 0) {
            await prisma_1.rawPrisma.globalNotificationTemplate.createMany({
                data: template_renderer_service_1.DEFAULT_GLOBAL_TEMPLATES.map((t) => ({
                    ...t,
                    status: "active",
                })),
            });
        }
        return prisma_1.rawPrisma.globalNotificationTemplate.findMany({
            where: {
                ...(filters?.category && filters.category !== "all" ? { category: filters.category } : {}),
                ...(filters?.language && filters.language !== "all" ? { language: filters.language } : {}),
                ...(filters?.status && filters.status !== "all" ? { status: filters.status } : {}),
            },
            orderBy: [{ isSystem: "desc" }, { updatedAt: "desc" }],
        });
    }
    static async createTemplate(input, actorId) {
        return prisma_1.rawPrisma.globalNotificationTemplate.create({
            data: {
                name: (0, template_renderer_service_1.sanitizePlainText)(input.name),
                category: input.category || "general_announcement",
                title: (0, template_renderer_service_1.sanitizePlainText)(input.title),
                shortDescription: input.shortDescription ? (0, template_renderer_service_1.sanitizePlainText)(input.shortDescription) : null,
                message: (0, template_renderer_service_1.sanitizePlainText)(input.message),
                defaultImageUrl: (0, template_renderer_service_1.sanitizeSafeUrl)(input.defaultImageUrl),
                defaultPriority: input.defaultPriority || "normal",
                defaultChannelsJson: input.defaultChannelsJson || null,
                defaultPopupConfigJson: input.defaultPopupConfigJson || null,
                defaultCtaLabel: input.defaultCtaLabel ? (0, template_renderer_service_1.sanitizePlainText)(input.defaultCtaLabel) : null,
                defaultCtaUrl: (0, template_renderer_service_1.sanitizeSafeUrl)(input.defaultCtaUrl),
                language: input.language || "en",
                status: input.status || "active",
                isSystem: false,
                createdBy: actorId,
            },
        });
    }
    static async updateTemplate(id, input) {
        return prisma_1.rawPrisma.globalNotificationTemplate.update({
            where: { id },
            data: {
                ...(input.name !== undefined ? { name: (0, template_renderer_service_1.sanitizePlainText)(input.name) } : {}),
                ...(input.category !== undefined ? { category: input.category } : {}),
                ...(input.title !== undefined ? { title: (0, template_renderer_service_1.sanitizePlainText)(input.title) } : {}),
                ...(input.shortDescription !== undefined
                    ? { shortDescription: input.shortDescription ? (0, template_renderer_service_1.sanitizePlainText)(input.shortDescription) : null }
                    : {}),
                ...(input.message !== undefined ? { message: (0, template_renderer_service_1.sanitizePlainText)(input.message) } : {}),
                ...(input.defaultImageUrl !== undefined
                    ? { defaultImageUrl: (0, template_renderer_service_1.sanitizeSafeUrl)(input.defaultImageUrl) }
                    : {}),
                ...(input.defaultPriority !== undefined ? { defaultPriority: input.defaultPriority } : {}),
                ...(input.defaultChannelsJson !== undefined ? { defaultChannelsJson: input.defaultChannelsJson } : {}),
                ...(input.defaultPopupConfigJson !== undefined
                    ? { defaultPopupConfigJson: input.defaultPopupConfigJson }
                    : {}),
                ...(input.defaultCtaLabel !== undefined
                    ? { defaultCtaLabel: input.defaultCtaLabel ? (0, template_renderer_service_1.sanitizePlainText)(input.defaultCtaLabel) : null }
                    : {}),
                ...(input.defaultCtaUrl !== undefined ? { defaultCtaUrl: (0, template_renderer_service_1.sanitizeSafeUrl)(input.defaultCtaUrl) } : {}),
                ...(input.language !== undefined ? { language: input.language } : {}),
                ...(input.status !== undefined ? { status: input.status } : {}),
            },
        });
    }
    static async deleteTemplate(id) {
        return prisma_1.rawPrisma.globalNotificationTemplate.delete({ where: { id } });
    }
    // ── WISHES SETTINGS ───────────────────────────────────────────────────────
    static async listWishesSettings() {
        const [tenants, settings] = await Promise.all([
            prisma_1.rawPrisma.tenant.findMany({ select: { id: true, name: true, slug: true }, orderBy: { name: "asc" } }),
            prisma_1.rawPrisma.tenantWishesSetting.findMany(),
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
    static async upsertWishesSetting(input, actorId) {
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id: input.tenantId }, select: { id: true } });
        if (!tenant)
            throw new Error("Tenant not found");
        return prisma_1.rawPrisma.tenantWishesSetting.upsert({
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
    static async getActivePopupsForUser(userId, tenantId, sessionStartedAt) {
        const now = new Date();
        const rows = await prisma_1.rawPrisma.globalNotificationRecipient.findMany({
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
        const popups = [];
        const banners = [];
        for (const rec of rows) {
            const n = rec.notification;
            if (!n)
                continue;
            if (n.expiresAt && n.expiresAt.getTime() <= now.getTime())
                continue;
            if (n.scheduledAt && n.scheduledAt.getTime() > now.getTime())
                continue;
            const dc = {
                showInNotificationCenter: true,
                showAsPopup: false,
                showAsPush: true,
                showOnDashboard: false,
                showOnLogin: false,
                pinAnnouncement: false,
                allowDismiss: true,
                requireAcknowledgement: false,
                popupFrequency: "once_per_user",
                ...(n.displayConfigJson || {}),
            };
            const ch = n.channelsJson || {};
            const maint = n.maintenanceJson || null;
            const itemDto = {
                id: n.id,
                recipientId: rec.id,
                title: n.title,
                shortDescription: n.shortDescription,
                message: n.message,
                category: n.category,
                customCategory: n.customCategory,
                priority: n.priority,
                severity: n.priority === "critical" || n.category === "emergency"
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
                displayMode: (dc.showAsPopup || ch.inAppPopup) && (dc.showOnDashboard || dc.pinAnnouncement)
                    ? "both"
                    : dc.showAsPopup || ch.inAppPopup
                        ? "popup"
                        : "banner",
                displayConfig: dc,
                dismissible: dc.allowDismiss !== false && !dc.requireAcknowledgement,
                requireAcknowledgement: Boolean(dc.requireAcknowledgement),
                popupFrequency: dc.popupFrequency,
                popupType: dc.popupType || (n.category === "maintenance" ? "maintenance_warning" : "standard_announcement"),
                maintenance: maint,
                startsAt: (n.publishedAt || n.createdAt).toISOString(),
                endsAt: n.expiresAt ? n.expiresAt.toISOString() : null,
                updatedAt: n.updatedAt.toISOString(),
                readAt: rec.readAt ? rec.readAt.toISOString() : null,
                acknowledgedAt: rec.acknowledgedAt ? rec.acknowledgedAt.toISOString() : null,
                dismissedAt: rec.dismissedAt ? rec.dismissedAt.toISOString() : null,
            };
            // Dashboard/maintenance banner eligibility
            const showBanner = dc.showOnDashboard ||
                dc.pinAnnouncement ||
                (n.category === "maintenance" && maint?.lifecycleStatus !== "maintenance_completed");
            if (showBanner && (!rec.dismissedAt || !itemDto.dismissible)) {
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
                        }
                        else {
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
            if (pDiff !== 0)
                return pDiff;
            return Date.parse(b.startsAt) - Date.parse(a.startsAt);
        });
        return { popups, banners };
    }
    /**
     * Recipient detail lookup by notificationId — validates ownership, tenant match, and expiry.
     */
    static async getRecipientNotificationDetail(notificationId, userId, tenantId) {
        // Support lookup by either GlobalNotification.id or standard Notification.id
        const globalRec = await prisma_1.rawPrisma.globalNotificationRecipient.findFirst({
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
        const regular = await prisma_1.rawPrisma.notification.findFirst({
            where: { id: notificationId, userId, tenantId },
        });
        if (!regular)
            return null;
        const meta = regular.metadataJson || {};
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
     * Recipient state mutations: read, acknowledge, dismiss, popup_shown, delete_personal
     */
    static async recordRecipientAction(params) {
        const now = new Date();
        const rec = await prisma_1.rawPrisma.globalNotificationRecipient.findFirst({
            where: {
                userId: params.userId,
                tenantId: params.tenantId,
                OR: [{ notificationId: params.notificationId }, { inAppNotificationId: params.notificationId }],
            },
            include: { notification: true },
        });
        if (!rec) {
            // Fallback for regular workspace notifications
            if (params.action === "read") {
                await prisma_1.rawPrisma.notification.updateMany({
                    where: { id: params.notificationId, userId: params.userId, tenantId: params.tenantId },
                    data: { readAt: now },
                });
                return { updated: true };
            }
            if (params.action === "unread") {
                await prisma_1.rawPrisma.notification.updateMany({
                    where: { id: params.notificationId, userId: params.userId, tenantId: params.tenantId },
                    data: { readAt: null },
                });
                return { updated: true };
            }
            if (params.action === "delete" || params.action === "dismiss") {
                await prisma_1.rawPrisma.notification.deleteMany({
                    where: { id: params.notificationId, userId: params.userId, tenantId: params.tenantId },
                });
                return { updated: true };
            }
            return { updated: false };
        }
        const dc = rec.notification?.displayConfigJson || {};
        if (params.action === "dismiss" && dc.requireAcknowledgement && !rec.acknowledgedAt && dc.allowDismiss === false) {
            throw new Error("This critical announcement requires explicit acknowledgement before closing.");
        }
        const updateData = {};
        if (params.action === "read") {
            updateData.readAt = rec.readAt || now;
        }
        else if (params.action === "unread") {
            updateData.readAt = null;
        }
        else if (params.action === "acknowledge") {
            updateData.readAt = rec.readAt || now;
            updateData.acknowledgedAt = rec.acknowledgedAt || now;
            updateData.dismissedAt = rec.dismissedAt || now;
        }
        else if (params.action === "dismiss") {
            updateData.dismissedAt = now;
            updateData.popupShownCount = (rec.popupShownCount || 0) + 1;
            updateData.lastPopupShownAt = now;
        }
        else if (params.action === "popup_shown") {
            updateData.popupShownCount = (rec.popupShownCount || 0) + 1;
            updateData.lastPopupShownAt = now;
        }
        else if (params.action === "delete") {
            updateData.deletedAt = now;
            updateData.dismissedAt = rec.dismissedAt || now;
        }
        await prisma_1.rawPrisma.globalNotificationRecipient.update({
            where: { id: rec.id },
            data: updateData,
        });
        if (rec.inAppNotificationId) {
            if (params.action === "read" || params.action === "acknowledge") {
                await prisma_1.rawPrisma.notification
                    .updateMany({
                    where: { id: rec.inAppNotificationId, userId: params.userId, tenantId: params.tenantId },
                    data: { readAt: now },
                })
                    .catch(() => { });
            }
            else if (params.action === "unread") {
                await prisma_1.rawPrisma.notification
                    .updateMany({
                    where: { id: rec.inAppNotificationId, userId: params.userId, tenantId: params.tenantId },
                    data: { readAt: null },
                })
                    .catch(() => { });
            }
            else if (params.action === "delete") {
                await prisma_1.rawPrisma.notification
                    .deleteMany({
                    where: { id: rec.inAppNotificationId, userId: params.userId, tenantId: params.tenantId },
                })
                    .catch(() => { });
            }
        }
        await global_notification_queue_service_1.GlobalNotificationQueueService.refreshCampaignAggregates(rec.notificationId);
        if (params.action === "acknowledge") {
            const io = (0, socket_1.getIO)();
            const ackEvent = {
                notificationId: rec.notificationId,
                recipientId: rec.id,
                userId: params.userId,
                tenantId: params.tenantId,
                acknowledgedAt: now.toISOString(),
            };
            if (io) {
                io.to(`user:${params.userId}`).emit("notification:ack", ackEvent);
            }
            void pusher_service_1.PusherService.triggerUserEvent(params.tenantId, params.userId, "notification:ack", ackEvent).catch(() => { });
        }
        return { updated: true, notificationId: rec.notificationId, action: params.action };
    }
}
exports.GlobalNotificationService = GlobalNotificationService;
