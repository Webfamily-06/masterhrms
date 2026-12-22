"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GlobalNotificationQueueService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const socket_1 = require("../../socket");
const background_tasks_1 = require("../../lib/background-tasks");
const pusher_service_1 = require("../pusher.service");
const vapid_service_1 = require("../vapid.service");
const push_subscription_store_1 = require("../push-subscription.store");
const native_push_store_1 = require("../native-push.store");
const native_push_dispatcher_service_1 = require("../native-push-dispatcher.service");
const email_outbox_service_1 = require("../email-outbox.service");
const audience_resolver_service_1 = require("./audience-resolver.service");
const template_renderer_service_1 = require("./template-renderer.service");
const CHUNK_SIZE = 25;
const MAX_RETRY_ATTEMPTS = 4;
function buildPublicMediaUrl(rawUrl) {
    const safe = (0, template_renderer_service_1.sanitizeSafeUrl)(rawUrl);
    if (!safe)
        return undefined;
    if (/^https?:\/\//i.test(safe))
        return safe;
    const origin = (process.env.PUBLIC_APP_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "https://www.masterhrms.com").replace(/\/+$/, "");
    return `${origin}${safe.startsWith("/") ? "" : "/"}${safe}`;
}
function mapCategoryToNotificationModule(category, priority) {
    if (category === "maintenance")
        return "MAINTENANCE";
    if (category === "birthday_wishes" ||
        category === "work_anniversary" ||
        category === "festival_wishes") {
        return "WISHES";
    }
    if (category === "security_alerts" || category === "emergency" || priority === "critical") {
        return "SECURITY";
    }
    if (category === "hr_announcement")
        return "HR_ANNOUNCEMENT";
    if (category === "policy_updates")
        return "POLICY";
    return "PLATFORM_BROADCAST";
}
function computeNextRetryAt(attempts) {
    // Exponential backoff: 60s, 180s, 600s, 1800s
    const delaysSec = [60, 180, 600, 1800];
    const delaySec = delaysSec[Math.min(Math.max(attempts - 1, 0), delaysSec.length - 1)];
    return new Date(Date.now() + delaySec * 1000);
}
function makeIdempotencyKey(notificationId, recipientId, channel) {
    return crypto_1.default
        .createHash("sha256")
        .update(`${notificationId}:${recipientId}:${channel}`)
        .digest("hex")
        .slice(0, 64);
}
function resolveAndroidChannel(category, priority) {
    if (priority === "critical" || category === "emergency" || category === "security_alerts") {
        return "emergency";
    }
    if (category === "maintenance") {
        return "maintenance";
    }
    return "announcements";
}
class GlobalNotificationQueueService {
    static activeNotifications = new Set();
    /**
     * Checks real runtime configuration status of all notification channels.
     * Never misreports an unconfigured provider as active.
     */
    static getChannelHealth() {
        const fcmCreds = native_push_dispatcher_service_1.FcmHttpV1Client.loadCredentials();
        const vapid = vapid_service_1.VapidService.getVapidKeys();
        const smtpConfigured = Boolean((process.env.SMTP_HOST && (process.env.SMTP_USER || process.env.SMTP_FROM_EMAIL)) ||
            process.env.EMAIL_FROM);
        const socketActive = Boolean((0, socket_1.getIO)());
        const pusherEnabled = process.env.PUSHER_ENABLED === "true" && Boolean(process.env.PUSHER_SECRET);
        return {
            inApp: {
                configured: true,
                status: "operational",
                detail: "PostgreSQL inbox + dual realtime transport",
            },
            inAppPopup: {
                configured: true,
                status: "operational",
                detail: "Server-backed popup queue with frequency & acknowledgement tracking",
            },
            mobilePush: {
                configured: Boolean(fcmCreds),
                fcmConfigured: Boolean(fcmCreds),
                fcmProjectId: fcmCreds?.projectId || null,
                expoConfigured: true,
                iosRichImageNote: "Android rich images render natively via FCM/Expo; iOS lock-screen image thumbnails require an Xcode Notification Service Extension (NSE) in production IPA builds, with guaranteed in-app image fallback.",
                status: fcmCreds ? "operational" : "partial",
                detail: fcmCreds
                    ? `FCM HTTP v1 (${fcmCreds.projectId}) + Expo Push Service`
                    : "Expo Push only — FIREBASE_SERVICE_ACCOUNT not configured for direct FCM",
            },
            webPush: {
                configured: Boolean(vapid.publicKey && vapid.privateKey),
                status: vapid.publicKey && vapid.privateKey ? "operational" : "unconfigured",
                detail: vapid.publicKey && vapid.privateKey
                    ? `VAPID RFC 8291/8292 configured (${vapid.subject})`
                    : "VAPID keys missing",
            },
            email: {
                configured: smtpConfigured,
                status: smtpConfigured ? "operational" : "unconfigured",
                detail: smtpConfigured
                    ? `Durable Email Outbox via ${process.env.SMTP_HOST || "configured SMTP"}`
                    : "SMTP not configured — email channel disabled until configured",
            },
            realtime: {
                socketIo: socketActive,
                pusher: pusherEnabled,
                status: socketActive || pusherEnabled ? "operational" : "polling_fallback",
            },
        };
    }
    /**
     * Enqueues asynchronous fan-out for a GlobalNotification.
     * Returns immediately once status is set to `queued`; background task processes in chunks.
     */
    static async enqueueDispatch(notificationId) {
        await prisma_1.rawPrisma.globalNotification.update({
            where: { id: notificationId },
            data: {
                status: "queued",
                publishedAt: new Date(),
            },
        });
        setImmediate(() => {
            void (0, background_tasks_1.trackBackgroundTask)(this.processNotificationFanOut(notificationId)).catch((err) => {
                console.error(`[GlobalNotificationQueue] Fan-out error for ${notificationId}:`, err);
            });
        });
        return { queued: true, notificationId };
    }
    /**
     * Executes chunked, idempotent recipient creation & channel delivery for a campaign.
     * Safe to call directly in automated tests or background jobs.
     */
    static async processNotificationFanOut(notificationId) {
        if (this.activeNotifications.has(notificationId)) {
            return {
                targetTenantCount: 0,
                targetUserCount: 0,
                deliveriesCreated: 0,
                delivered: 0,
                accepted: 0,
                failed: 0,
                retrying: 0,
            };
        }
        this.activeNotifications.add(notificationId);
        try {
            const notif = await prisma_1.rawPrisma.globalNotification.findUnique({
                where: { id: notificationId },
            });
            if (!notif || notif.status === "cancelled") {
                return {
                    targetTenantCount: 0,
                    targetUserCount: 0,
                    deliveriesCreated: 0,
                    delivered: 0,
                    accepted: 0,
                    failed: 0,
                    retrying: 0,
                };
            }
            await prisma_1.rawPrisma.globalNotification.update({
                where: { id: notificationId },
                data: { status: "processing" },
            });
            const audience = notif.audienceConfigJson || {
                mode: "global_all_tenants",
            };
            const channels = {
                inApp: true,
                mobilePush: true,
                inAppPopup: false,
                webPush: true,
                email: false,
                ...(notif.channelsJson || {}),
            };
            const displayCfg = {
                showInNotificationCenter: true,
                showAsPopup: false,
                showAsPush: true,
                showOnDashboard: false,
                showOnLogin: false,
                pinAnnouncement: false,
                allowDismiss: true,
                requireAcknowledgement: false,
                popupFrequency: "once_per_user",
                ...(notif.displayConfigJson || {}),
            };
            const recipients = await audience_resolver_service_1.AudienceResolverService.resolveRecipients(audience, {
                enforcedTenantId: notif.tenantScopeId || null,
            });
            const tenantIds = new Set(recipients.map((r) => r.tenantId));
            // 1. Idempotently insert recipient rows
            if (recipients.length > 0) {
                for (let i = 0; i < recipients.length; i += 200) {
                    const slice = recipients.slice(i, i + 200);
                    await prisma_1.rawPrisma.globalNotificationRecipient.createMany({
                        data: slice.map((r) => ({
                            notificationId: notif.id,
                            userId: r.userId,
                            tenantId: r.tenantId,
                            userEmail: r.email,
                            userName: r.fullName,
                            userRole: r.primaryRole,
                            deliveryStatus: "queued",
                        })),
                        skipDuplicates: true,
                    });
                }
            }
            // Fetch persisted recipient rows for this campaign
            const dbRecipients = await prisma_1.rawPrisma.globalNotificationRecipient.findMany({
                where: { notificationId: notif.id },
            });
            // Build list of active channels
            const activeChannels = [];
            if (channels.inApp || displayCfg.showInNotificationCenter)
                activeChannels.push("in_app");
            if (channels.inAppPopup || displayCfg.showAsPopup)
                activeChannels.push("in_app_popup");
            if (channels.mobilePush && displayCfg.showAsPush !== false)
                activeChannels.push("mobile_push");
            if (channels.webPush)
                activeChannels.push("web_push");
            if (channels.email)
                activeChannels.push("email");
            // 2. Idempotently enqueue per-channel delivery rows
            const deliveryInputs = [];
            for (const rec of dbRecipients) {
                for (const ch of activeChannels) {
                    deliveryInputs.push({
                        notificationId: notif.id,
                        recipientId: rec.id,
                        tenantId: rec.tenantId,
                        userId: rec.userId,
                        channel: ch,
                        provider: ch === "mobile_push"
                            ? "fcm_expo"
                            : ch === "web_push"
                                ? "vapid"
                                : ch === "email"
                                    ? "smtp"
                                    : "internal",
                        idempotencyKey: makeIdempotencyKey(notif.id, rec.id, ch),
                        status: "queued",
                        maxAttempts: MAX_RETRY_ATTEMPTS,
                    });
                }
            }
            for (let i = 0; i < deliveryInputs.length; i += 200) {
                await prisma_1.rawPrisma.globalNotificationDelivery.createMany({
                    data: deliveryInputs.slice(i, i + 200),
                    skipDuplicates: true,
                });
            }
            // 3. Process queued deliveries in chunks
            const queuedDeliveries = await prisma_1.rawPrisma.globalNotificationDelivery.findMany({
                where: {
                    notificationId: notif.id,
                    status: { in: ["queued", "retrying"] },
                },
                include: { recipient: true },
            });
            const recipientLookup = new Map(recipients.map((r) => [`${r.tenantId}:${r.userId}`, r]));
            let delivered = 0;
            let accepted = 0;
            let failed = 0;
            let retrying = 0;
            for (let i = 0; i < queuedDeliveries.length; i += CHUNK_SIZE) {
                const chunk = queuedDeliveries.slice(i, i + CHUNK_SIZE);
                const results = await Promise.all(chunk.map((del) => this.executeSingleDelivery(notif, del, recipientLookup.get(`${del.tenantId}:${del.userId}`)?.tenantName || "Workspace")));
                for (const res of results) {
                    if (res === "delivered")
                        delivered++;
                    else if (res === "accepted")
                        accepted++;
                    else if (res === "retrying")
                        retrying++;
                    else if (res === "failed" || res === "dead_letter")
                        failed++;
                }
            }
            // 4. Refresh aggregate metrics and status on campaign
            await this.refreshCampaignAggregates(notif.id, tenantIds.size, dbRecipients.length);
            // If this is a maintenance announcement in `scheduled` or `draft` lifecycle, mark `notification_sent`
            const maint = notif.maintenanceJson || null;
            if (maint && (maint.lifecycleStatus === "draft" || maint.lifecycleStatus === "scheduled")) {
                const nowMs = Date.now();
                const startMs = maint.startAt ? Date.parse(maint.startAt) : NaN;
                const endMs = maint.expectedEndAt ? Date.parse(maint.expectedEndAt) : NaN;
                let nextLifecycle = "notification_sent";
                if (!Number.isNaN(startMs) && startMs <= nowMs) {
                    nextLifecycle = !Number.isNaN(endMs) && endMs <= nowMs ? "maintenance_completed" : "maintenance_active";
                }
                await prisma_1.rawPrisma.globalNotification.update({
                    where: { id: notif.id },
                    data: {
                        maintenanceJson: {
                            ...maint,
                            lifecycleStatus: nextLifecycle,
                        },
                    },
                });
                this.emitMaintenanceUpdate(notif.id, nextLifecycle, Array.from(tenantIds));
            }
            return {
                targetTenantCount: tenantIds.size,
                targetUserCount: dbRecipients.length,
                deliveriesCreated: deliveryInputs.length,
                delivered,
                accepted,
                failed,
                retrying,
            };
        }
        catch (err) {
            await prisma_1.rawPrisma.globalNotification
                .update({
                where: { id: notificationId },
                data: { status: "failed" },
            })
                .catch(() => { });
            throw err;
        }
        finally {
            this.activeNotifications.delete(notificationId);
        }
    }
    /**
     * Executes a single channel delivery row with idempotency, compact non-PII push payload,
     * and retry/dead-letter transitions.
     */
    static async executeSingleDelivery(notif, delivery, tenantName) {
        const attempt = (delivery.attempts || 0) + 1;
        const now = new Date();
        const rec = delivery.recipient;
        const maint = notif.maintenanceJson || null;
        const templateVars = {
            employee_name: rec?.userName || "Team Member",
            tenant_name: tenantName,
            event_date: (notif.publishedAt || now).toISOString().slice(0, 10),
            maintenance_start: maint?.startAt || notif.scheduledAt?.toISOString() || "",
            maintenance_end: maint?.expectedEndAt || notif.expiresAt?.toISOString() || "",
            support_contact: maint?.supportContact || "support@masterhrms.com",
            affected_modules: Array.isArray(maint?.affectedModules) ? maint.affectedModules.join(", ") : "Platform",
        };
        const renderedTitle = (0, template_renderer_service_1.renderSafeTemplate)(notif.title, templateVars) || (0, template_renderer_service_1.sanitizePlainText)(notif.title);
        const renderedBody = (0, template_renderer_service_1.renderSafeTemplate)(notif.message, templateVars) || (0, template_renderer_service_1.sanitizePlainText)(notif.message);
        const renderedShort = (notif.shortDescription ? (0, template_renderer_service_1.renderSafeTemplate)(notif.shortDescription, templateVars) : "") ||
            renderedBody.slice(0, 200);
        const safeActionUrl = (0, template_renderer_service_1.sanitizeSafeUrl)(notif.actionUrl) || "/me/notifications";
        const resolvedPublicImage = buildPublicMediaUrl(notif.imageUrl);
        const moduleKey = mapCategoryToNotificationModule(notif.category, notif.priority);
        const displayCfg = notif.displayConfigJson || {};
        await prisma_1.rawPrisma.globalNotificationDelivery.update({
            where: { id: delivery.id },
            data: { status: "processing", attempts: attempt, lastAttemptAt: now },
        });
        try {
            // ── 1. IN-APP NOTIFICATION CENTER ──
            if (delivery.channel === "in_app") {
                let inAppId = rec?.inAppNotificationId || null;
                if (!inAppId) {
                    const created = await prisma_1.rawPrisma.notification.create({
                        data: {
                            tenantId: delivery.tenantId,
                            userId: delivery.userId,
                            title: renderedTitle.slice(0, 255),
                            body: renderedBody,
                            module: moduleKey,
                            channel: "IN_APP",
                            linkTo: safeActionUrl,
                            metadataJson: {
                                globalNotificationId: notif.id,
                                recipientId: delivery.recipientId,
                                category: notif.category,
                                customCategory: notif.customCategory || null,
                                priority: notif.priority,
                                severity: notif.priority === "critical" ? "critical" : notif.category === "maintenance" ? "maintenance" : notif.priority === "high" ? "warning" : "info",
                                shortDescription: renderedShort,
                                imageUrl: (0, template_renderer_service_1.sanitizeSafeUrl)(notif.imageUrl),
                                attachmentMetadata: notif.attachmentMetadata || null,
                                actionLabel: notif.actionLabel || null,
                                actionUrl: safeActionUrl,
                                requireAcknowledgement: Boolean(displayCfg.requireAcknowledgement),
                                allowDismiss: displayCfg.allowDismiss !== false,
                                pinAnnouncement: Boolean(displayCfg.pinAnnouncement),
                                expiresAt: notif.expiresAt ? new Date(notif.expiresAt).toISOString() : null,
                                maintenance: (maint || null),
                            },
                        },
                    });
                    inAppId = created.id;
                    await prisma_1.rawPrisma.globalNotificationRecipient.update({
                        where: { id: delivery.recipientId },
                        data: { inAppNotificationId: created.id, deliveryStatus: "delivered" },
                    });
                    const rtPayload = {
                        id: created.id,
                        globalNotificationId: notif.id,
                        recipientId: delivery.recipientId,
                        tenantId: delivery.tenantId,
                        userId: delivery.userId,
                        title: created.title,
                        body: created.body,
                        description: renderedShort,
                        module: created.module,
                        type: created.module,
                        category: notif.category,
                        priority: notif.priority,
                        channel: "IN_APP",
                        linkTo: created.linkTo,
                        metadataJson: created.metadataJson,
                        createdAt: created.createdAt,
                        timestamp: created.createdAt,
                        read: false,
                    };
                    const io = (0, socket_1.getIO)();
                    if (io) {
                        io.to(`user:${delivery.userId}`).emit("notification:new", rtPayload);
                    }
                    void pusher_service_1.PusherService.triggerUserEvent(delivery.tenantId, delivery.userId, "notification:new", rtPayload).catch(() => { });
                }
                await prisma_1.rawPrisma.globalNotificationDelivery.update({
                    where: { id: delivery.id },
                    data: {
                        status: "delivered",
                        provider: "internal",
                        devicePlatform: "all",
                        providerMessageId: inAppId,
                        deliveredAt: new Date(),
                        failureReason: null,
                        nextRetryAt: null,
                    },
                });
                return "delivered";
            }
            // ── 2. IN-APP POPUP EVENT ──
            if (delivery.channel === "in_app_popup") {
                const popupPayload = {
                    id: notif.id,
                    recipientId: delivery.recipientId,
                    title: renderedTitle,
                    shortDescription: renderedShort,
                    message: renderedBody,
                    category: notif.category,
                    priority: notif.priority,
                    imageUrl: (0, template_renderer_service_1.sanitizeSafeUrl)(notif.imageUrl),
                    actionLabel: notif.actionLabel || null,
                    actionUrl: safeActionUrl,
                    displayConfig: displayCfg,
                    maintenance: maint || null,
                    expiresAt: notif.expiresAt ? new Date(notif.expiresAt).toISOString() : null,
                };
                const io = (0, socket_1.getIO)();
                if (io) {
                    io.to(`user:${delivery.userId}`).emit("popup:new", popupPayload);
                }
                void pusher_service_1.PusherService.triggerUserEvent(delivery.tenantId, delivery.userId, "popup:new", popupPayload).catch(() => { });
                await prisma_1.rawPrisma.globalNotificationDelivery.update({
                    where: { id: delivery.id },
                    data: {
                        status: "delivered",
                        provider: "internal",
                        devicePlatform: "all",
                        deliveredAt: new Date(),
                        failureReason: null,
                        nextRetryAt: null,
                    },
                });
                return "delivered";
            }
            // ── 3. MOBILE PUSH (FCM HTTP v1 / EXPO — COMPACT VERSIONED NON-PII PAYLOAD) ──
            if (delivery.channel === "mobile_push") {
                const tokens = await native_push_store_1.NativePushStore.getActiveDeviceTokens(delivery.tenantId, delivery.userId);
                if (!tokens || tokens.length === 0) {
                    await prisma_1.rawPrisma.globalNotificationDelivery.update({
                        where: { id: delivery.id },
                        data: {
                            status: "skipped",
                            provider: "fcm_expo",
                            devicePlatform: "none",
                            failureReason: "No active registered mobile push devices for user in this tenant.",
                            nextRetryAt: null,
                        },
                    });
                    return "skipped";
                }
                // Compact, versioned payload — ZERO sensitive PII, payroll, tokens, or private tenant data!
                const pushRes = await native_push_dispatcher_service_1.NativePushDispatcher.dispatch(tokens, {
                    id: notif.id,
                    tenantId: delivery.tenantId,
                    title: renderedTitle.slice(0, 120),
                    body: renderedShort.slice(0, 220),
                    type: moduleKey,
                    module: moduleKey,
                    linkTo: safeActionUrl,
                    actionUrl: safeActionUrl,
                    imageUrl: resolvedPublicImage,
                    channelId: resolveAndroidChannel(notif.category, notif.priority),
                    metadata: {
                        payloadVersion: "2.0",
                        notificationId: notif.id,
                        globalNotificationId: notif.id,
                        recipientId: delivery.recipientId,
                        notificationType: notif.category,
                        priority: notif.priority,
                        tenantContext: delivery.tenantId,
                    },
                });
                const platforms = Array.from(new Set(tokens.map((t) => t.platform))).join(",");
                const providers = Array.from(new Set(tokens.map((t) => t.tokenType))).join(",");
                const ticketId = pushRes.details.find((d) => d.ticketId)?.ticketId || null;
                if (pushRes.sent > 0) {
                    // NOTE: Provider acceptance !== confirmed device receipt — label accurately as `accepted`!
                    await prisma_1.rawPrisma.globalNotificationDelivery.update({
                        where: { id: delivery.id },
                        data: {
                            status: "accepted",
                            provider: providers || "fcm_expo",
                            devicePlatform: platforms.slice(0, 20) || "mobile",
                            providerMessageId: ticketId,
                            deliveredAt: new Date(),
                            failureReason: pushRes.failed > 0
                                ? `${pushRes.sent} device(s) accepted by push provider, ${pushRes.failed} failed`
                                : null,
                            nextRetryAt: null,
                        },
                    });
                    return "accepted";
                }
                const errMsg = pushRes.details.map((d) => d.error).filter(Boolean).join("; ") ||
                    "Push provider rejected all device tokens";
                return await this.markDeliveryFailureOrRetry(delivery, attempt, errMsg, providers || "fcm_expo", platforms);
            }
            // ── 4. WEB PUSH (VAPID RFC 8291/8292) ──
            if (delivery.channel === "web_push") {
                const subs = await push_subscription_store_1.PushSubscriptionStore.getActiveSubscriptions(delivery.tenantId, delivery.userId);
                if (!subs || subs.length === 0) {
                    await prisma_1.rawPrisma.globalNotificationDelivery.update({
                        where: { id: delivery.id },
                        data: {
                            status: "skipped",
                            provider: "vapid",
                            devicePlatform: "web",
                            failureReason: "No active browser Web Push subscription for user.",
                            nextRetryAt: null,
                        },
                    });
                    return "skipped";
                }
                let sent = 0;
                let lastErr = "";
                for (const sub of subs) {
                    const res = await vapid_service_1.VapidService.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, {
                        type: "NOTIFICATION_NEW",
                        payloadVersion: "2.0",
                        notificationId: notif.id,
                        globalNotificationId: notif.id,
                        notificationType: notif.category,
                        priority: notif.priority,
                        tenantContext: delivery.tenantId,
                        title: renderedTitle.slice(0, 140),
                        body: renderedShort.slice(0, 240),
                        image: resolvedPublicImage,
                        imageUrl: resolvedPublicImage,
                        actionUrl: safeActionUrl,
                        linkTo: safeActionUrl,
                        icon: "/assets/img/apple-icon.png",
                        badge: "/assets/img/favicon.png",
                        tag: `gnotif_${notif.id}`,
                    }, {
                        ttl: 86400,
                        urgency: notif.priority === "critical" || notif.priority === "high" ? "high" : "normal",
                    });
                    if (res.success) {
                        sent++;
                    }
                    else {
                        lastErr = res.error || "Web Push rejected";
                        if (res.isExpired) {
                            await push_subscription_store_1.PushSubscriptionStore.markExpired(delivery.userId, sub.endpoint).catch(() => { });
                        }
                    }
                }
                if (sent > 0) {
                    await prisma_1.rawPrisma.globalNotificationDelivery.update({
                        where: { id: delivery.id },
                        data: {
                            status: "accepted",
                            provider: "vapid",
                            devicePlatform: "web",
                            deliveredAt: new Date(),
                            failureReason: null,
                            nextRetryAt: null,
                        },
                    });
                    return "accepted";
                }
                return await this.markDeliveryFailureOrRetry(delivery, attempt, lastErr || "Web Push failed", "vapid", "web");
            }
            // ── 5. EMAIL (DURABLE EMAIL OUTBOX — ONLY WHEN SMTP CONFIGURED) ──
            if (delivery.channel === "email") {
                const health = this.getChannelHealth();
                if (!health.email.configured || !rec?.userEmail) {
                    await prisma_1.rawPrisma.globalNotificationDelivery.update({
                        where: { id: delivery.id },
                        data: {
                            status: "skipped",
                            provider: "smtp",
                            devicePlatform: "email",
                            failureReason: !health.email.configured
                                ? "Email service is not configured."
                                : "Recipient has no email address.",
                            nextRetryAt: null,
                        },
                    });
                    return "skipped";
                }
                const safeImgHtml = resolvedPublicImage
                    ? `<div style="margin:16px 0;"><img src="${(0, template_renderer_service_1.escapeHtml)(resolvedPublicImage)}" alt="" style="max-width:100%;border-radius:10px;" /></div>`
                    : "";
                const safeCtaHtml = notif.actionLabel && safeActionUrl
                    ? `<p style="margin-top:20px;"><a href="${(0, template_renderer_service_1.escapeHtml)(/^https?:\/\//i.test(safeActionUrl)
                        ? safeActionUrl
                        : `${(process.env.PUBLIC_APP_URL || "https://www.masterhrms.com").replace(/\/+$/, "")}${safeActionUrl}`)}" style="display:inline-block;padding:10px 18px;background:#0d6efd;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">${(0, template_renderer_service_1.escapeHtml)(notif.actionLabel)}</a></p>`
                    : "";
                const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0f172a;">
          <h2 style="margin:0 0 12px 0;font-size:20px;">${(0, template_renderer_service_1.escapeHtml)(renderedTitle)}</h2>
          ${safeImgHtml}
          <p style="font-size:14px;line-height:1.6;white-space:pre-line;">${(0, template_renderer_service_1.escapeHtml)(renderedBody)}</p>
          ${safeCtaHtml}
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;" />
          <p style="font-size:12px;color:#64748b;">Sent by MasterHRMS Global Communication Center.</p>
        </div>`;
                const outboxRes = await email_outbox_service_1.EmailOutboxService.queueEmail({
                    tenantId: delivery.tenantId,
                    to: rec.userEmail,
                    subject: renderedTitle,
                    text: renderedBody,
                    html,
                    eventType: `global_notification.${notif.category}`,
                    idempotencyKey: delivery.idempotencyKey,
                    metadata: { globalNotificationId: notif.id, recipientId: delivery.recipientId },
                });
                await prisma_1.rawPrisma.globalNotificationDelivery.update({
                    where: { id: delivery.id },
                    data: {
                        status: "accepted",
                        provider: "smtp",
                        devicePlatform: "email",
                        providerMessageId: outboxRes.eventId,
                        deliveredAt: new Date(),
                        failureReason: null,
                        nextRetryAt: null,
                    },
                });
                return "accepted";
            }
            return "skipped";
        }
        catch (err) {
            const msg = err?.message || "Unexpected channel delivery error";
            return await this.markDeliveryFailureOrRetry(delivery, attempt, msg, delivery.provider, delivery.devicePlatform);
        }
    }
    static async markDeliveryFailureOrRetry(delivery, attempt, errorMessage, provider, platform) {
        const maxAttempts = delivery.maxAttempts || MAX_RETRY_ATTEMPTS;
        // CHK-08.02: Never retry permanent 4xx / invalid-subscription / auth failures
        const isPermanent = /\b(400|401|403|404|410|422|unregistered|invalid.?token|not.?registered|invalid recipient)\b/i.test(errorMessage || "");
        const isDeadLetter = isPermanent || attempt >= maxAttempts;
        const nextStatus = isDeadLetter ? "dead_letter" : "retrying";
        // CHK-08.03: Apply Full Jitter on top of exponential retry window
        const baseNext = computeNextRetryAt(attempt);
        const jitteredMs = Math.max(5_000, Math.floor(Math.random() * Math.max(10_000, baseNext.getTime() - Date.now())));
        await prisma_1.rawPrisma.globalNotificationDelivery.update({
            where: { id: delivery.id },
            data: {
                status: nextStatus,
                provider: provider || delivery.provider,
                devicePlatform: platform ? platform.slice(0, 20) : delivery.devicePlatform,
                failureReason: errorMessage.slice(0, 1500),
                nextRetryAt: isDeadLetter ? null : new Date(Date.now() + jitteredMs),
            },
        });
        return nextStatus;
    }
    /**
     * Recomputes accurate campaign summary counters from relational recipient & delivery tables.
     */
    static async refreshCampaignAggregates(notificationId, knownTenantCount, knownUserCount) {
        const [notif, recipientCounts, deliveryCounts] = await Promise.all([
            prisma_1.rawPrisma.globalNotification.findUnique({ where: { id: notificationId } }),
            prisma_1.rawPrisma.globalNotificationRecipient.findMany({
                where: { notificationId },
                select: { tenantId: true, readAt: true, acknowledgedAt: true, deliveryStatus: true },
            }),
            prisma_1.rawPrisma.globalNotificationDelivery.groupBy({
                by: ["status"],
                where: { notificationId },
                _count: { _all: true },
            }),
        ]);
        if (!notif)
            return;
        const statusMap = new Map();
        for (const row of deliveryCounts) {
            statusMap.set(row.status, row._count._all);
        }
        const deliveredCount = (statusMap.get("delivered") || 0) + (statusMap.get("accepted") || 0);
        const failedCount = (statusMap.get("failed") || 0) + (statusMap.get("dead_letter") || 0);
        const pendingCount = (statusMap.get("queued") || 0) +
            (statusMap.get("processing") || 0) +
            (statusMap.get("retrying") || 0);
        const readCount = recipientCounts.filter((r) => Boolean(r.readAt)).length;
        const acknowledgedCount = recipientCounts.filter((r) => Boolean(r.acknowledgedAt)).length;
        const tenantCount = knownTenantCount !== undefined
            ? knownTenantCount
            : new Set(recipientCounts.map((r) => r.tenantId)).size;
        const userCount = knownUserCount !== undefined ? knownUserCount : recipientCounts.length;
        let finalStatus = notif.status;
        if (notif.status !== "cancelled" && notif.status !== "expired" && notif.status !== "draft") {
            if (notif.expiresAt && notif.expiresAt.getTime() <= Date.now()) {
                finalStatus = "expired";
            }
            else if (pendingCount > 0) {
                finalStatus = "published";
            }
            else {
                finalStatus = "active";
            }
        }
        await prisma_1.rawPrisma.globalNotification.update({
            where: { id: notificationId },
            data: {
                status: finalStatus,
                targetTenantCount: tenantCount,
                targetUserCount: userCount,
                deliveredCount,
                failedCount,
                pendingCount,
                readCount,
                acknowledgedCount,
            },
        });
    }
    /**
     * Emits maintenance status update realtime event to affected tenants.
     */
    static emitMaintenanceUpdate(notificationId, lifecycleStatus, tenantIds) {
        const io = (0, socket_1.getIO)();
        if (!io)
            return;
        const payload = { notificationId, lifecycleStatus, updatedAt: new Date().toISOString() };
        if (tenantIds && tenantIds.length > 0) {
            for (const tid of tenantIds) {
                io.to(`tenant:${tid}`).emit("maintenance:updated", payload);
            }
        }
        else {
            io.emit("maintenance:updated", payload);
        }
    }
    /**
     * Scheduled job: triggers due scheduled notifications, expires elapsed campaigns,
     * and advances Maintenance Announcement lifecycles automatically (without toggling lockout).
     */
    static async processScheduledAndExpired() {
        const now = new Date();
        let dispatched = 0;
        let expired = 0;
        let maintenanceUpdated = 0;
        // 1. Trigger scheduled campaigns whose scheduledAt <= now
        const dueScheduled = await prisma_1.rawPrisma.globalNotification.findMany({
            where: {
                status: "scheduled",
                scheduledAt: { lte: now },
            },
            take: 25,
        });
        for (const item of dueScheduled) {
            await this.enqueueDispatch(item.id);
            dispatched++;
        }
        // 2. Expire active/published notifications whose expiresAt <= now
        const expirable = await prisma_1.rawPrisma.globalNotification.updateMany({
            where: {
                status: { in: ["published", "active", "queued"] },
                expiresAt: { not: null, lte: now },
            },
            data: { status: "expired" },
        });
        expired = expirable.count;
        // 3. Synchronize Maintenance Announcement lifecycle windows
        const activeMaintenance = await prisma_1.rawPrisma.globalNotification.findMany({
            where: {
                category: "maintenance",
                status: { in: ["published", "active", "scheduled"] },
            },
            take: 50,
        });
        for (const m of activeMaintenance) {
            const cfg = m.maintenanceJson || null;
            if (!cfg || cfg.lifecycleStatus === "cancelled" || cfg.lifecycleStatus === "maintenance_completed") {
                continue;
            }
            const startMs = cfg.startAt ? Date.parse(cfg.startAt) : NaN;
            const endMs = cfg.expectedEndAt ? Date.parse(cfg.expectedEndAt) : NaN;
            let nextLifecycle = cfg.lifecycleStatus;
            if (!Number.isNaN(endMs) && endMs <= now.getTime()) {
                nextLifecycle = "maintenance_completed";
            }
            else if (!Number.isNaN(startMs) && startMs <= now.getTime()) {
                nextLifecycle = "maintenance_active";
            }
            if (nextLifecycle !== cfg.lifecycleStatus) {
                await prisma_1.rawPrisma.globalNotification.update({
                    where: { id: m.id },
                    data: {
                        status: nextLifecycle === "maintenance_completed" ? "completed" : m.status,
                        maintenanceJson: {
                            ...cfg,
                            lifecycleStatus: nextLifecycle,
                            ...(nextLifecycle === "maintenance_completed" ? { actualEndAt: now.toISOString() } : {}),
                        },
                    },
                });
                this.emitMaintenanceUpdate(m.id, nextLifecycle);
                maintenanceUpdated++;
            }
        }
        return { dispatched, expired, maintenanceUpdated };
    }
    /**
     * Scheduled job: retries failed deliveries whose backoff window has elapsed.
     */
    static async processRetryQueue() {
        const now = new Date();
        const due = await prisma_1.rawPrisma.globalNotificationDelivery.findMany({
            where: {
                status: "retrying",
                nextRetryAt: { lte: now },
            },
            include: {
                notification: true,
                recipient: true,
            },
            take: 100,
        });
        let succeeded = 0;
        let deadLettered = 0;
        const touchedCampaigns = new Set();
        for (const del of due) {
            if (!del.notification || del.notification.status === "cancelled" || del.notification.status === "expired") {
                continue;
            }
            const tenant = await prisma_1.rawPrisma.tenant.findUnique({
                where: { id: del.tenantId },
                select: { name: true },
            });
            const res = await this.executeSingleDelivery(del.notification, del, tenant?.name || "Workspace");
            touchedCampaigns.add(del.notificationId);
            if (res === "delivered" || res === "accepted")
                succeeded++;
            if (res === "dead_letter")
                deadLettered++;
        }
        for (const cid of touchedCampaigns) {
            await this.refreshCampaignAggregates(cid);
        }
        return { processed: due.length, succeeded, deadLettered };
    }
    /**
     * Automated Tenant-Scoped Wishes Engine (Opt-In ONLY!).
     * Strictly isolates each tenant's employee birthdays and work anniversaries.
     */
    static async processAutomatedWishes(options) {
        const now = new Date();
        const todayKey = now.toISOString().slice(0, 10);
        const month = now.getUTCMonth() + 1;
        const day = now.getUTCDate();
        const enabledConfigs = await prisma_1.rawPrisma.tenantWishesSetting.findMany({
            where: {
                enabled: true,
                ...(options?.tenantId ? { tenantId: options.tenantId } : {}),
            },
        });
        let wishesTriggered = 0;
        const details = [];
        for (const cfg of enabledConfigs) {
            if (!options?.dryRun && cfg.lastRunDate === todayKey)
                continue;
            const tenant = await prisma_1.rawPrisma.tenant.findUnique({
                where: { id: cfg.tenantId },
                select: { id: true, name: true },
            });
            if (!tenant)
                continue;
            const employees = await prisma_1.rawPrisma.employee.findMany({
                where: {
                    tenantId: cfg.tenantId,
                    status: "active",
                    userId: { not: null },
                },
                select: {
                    id: true,
                    userId: true,
                    firstName: true,
                    lastName: true,
                    departmentId: true,
                    dateOfBirth: true,
                    joinedAt: true,
                },
            });
            const channels = cfg.channelsJson || {
                inApp: true,
                mobilePush: true,
                inAppPopup: true,
                webPush: false,
                email: false,
            };
            // Birthday wishes (strictly tenant-scoped)
            if (cfg.birthdayEnabled) {
                const birthdayEmps = employees.filter((e) => {
                    if (!e.dateOfBirth)
                        return false;
                    const d = new Date(e.dateOfBirth);
                    return d.getUTCMonth() + 1 === month && d.getUTCDate() === day;
                });
                for (const emp of birthdayEmps) {
                    if (!emp.userId)
                        continue;
                    const fullName = `${emp.firstName} ${emp.lastName}`.trim();
                    const audience = cfg.audienceScope === "tenant_all"
                        ? { mode: "tenant_selected", tenantIds: [cfg.tenantId] }
                        : cfg.audienceScope === "department" && emp.departmentId
                            ? { mode: "department_based", tenantIds: [cfg.tenantId], departmentIds: [emp.departmentId] }
                            : { mode: "individual", tenantIds: [cfg.tenantId], userIds: [emp.userId] };
                    if (!options?.dryRun) {
                        const created = await prisma_1.rawPrisma.globalNotification.create({
                            data: {
                                title: `Happy Birthday, ${fullName}!`,
                                shortDescription: `Warm birthday wishes from ${tenant.name}.`,
                                message: `Wishing you a joyful birthday filled with happiness and success, ${fullName}! Everyone at ${tenant.name} celebrates your special day.`,
                                category: "birthday_wishes",
                                priority: "normal",
                                audienceType: audience.mode,
                                audienceConfigJson: audience,
                                channelsJson: channels,
                                displayConfigJson: {
                                    showInNotificationCenter: true,
                                    showAsPopup: channels.inAppPopup,
                                    showAsPush: channels.mobilePush,
                                    showOnDashboard: false,
                                    showOnLogin: false,
                                    pinAnnouncement: false,
                                    allowDismiss: true,
                                    requireAcknowledgement: false,
                                    popupFrequency: "once_per_user",
                                    popupType: "birthday_wishes",
                                },
                                status: "queued",
                                publishedAt: now,
                                expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
                                createdBy: "system",
                                createdByEmail: "wishes-engine@masterhrms.com",
                                tenantScopeId: cfg.tenantId,
                            },
                        });
                        await this.enqueueDispatch(created.id);
                    }
                    wishesTriggered++;
                    details.push({ tenantId: cfg.tenantId, type: "birthday_wishes", recipientCount: 1 });
                }
            }
            // Work anniversary wishes (strictly tenant-scoped)
            if (cfg.workAnniversaryEnabled) {
                const annivEmps = employees.filter((e) => {
                    if (!e.joinedAt)
                        return false;
                    const d = new Date(e.joinedAt);
                    return (d.getUTCMonth() + 1 === month &&
                        d.getUTCDate() === day &&
                        now.getUTCFullYear() > d.getUTCFullYear());
                });
                for (const emp of annivEmps) {
                    if (!emp.userId || !emp.joinedAt)
                        continue;
                    const years = now.getUTCFullYear() - new Date(emp.joinedAt).getUTCFullYear();
                    const yearsLabel = `${years} ${years === 1 ? "Year" : "Years"}`;
                    const fullName = `${emp.firstName} ${emp.lastName}`.trim();
                    const audience = cfg.audienceScope === "tenant_all"
                        ? { mode: "tenant_selected", tenantIds: [cfg.tenantId] }
                        : cfg.audienceScope === "department" && emp.departmentId
                            ? { mode: "department_based", tenantIds: [cfg.tenantId], departmentIds: [emp.departmentId] }
                            : { mode: "individual", tenantIds: [cfg.tenantId], userIds: [emp.userId] };
                    if (!options?.dryRun) {
                        const created = await prisma_1.rawPrisma.globalNotification.create({
                            data: {
                                title: `Happy ${yearsLabel} Work Anniversary, ${fullName}!`,
                                shortDescription: `Celebrating ${yearsLabel} with ${tenant.name}.`,
                                message: `Congratulations on completing ${yearsLabel} at ${tenant.name}, ${fullName}! Thank you for your incredible contributions.`,
                                category: "work_anniversary",
                                priority: "normal",
                                audienceType: audience.mode,
                                audienceConfigJson: audience,
                                channelsJson: channels,
                                displayConfigJson: {
                                    showInNotificationCenter: true,
                                    showAsPopup: channels.inAppPopup,
                                    showAsPush: channels.mobilePush,
                                    showOnDashboard: false,
                                    showOnLogin: false,
                                    pinAnnouncement: false,
                                    allowDismiss: true,
                                    requireAcknowledgement: false,
                                    popupFrequency: "once_per_user",
                                    popupType: "work_anniversary",
                                },
                                status: "queued",
                                publishedAt: now,
                                expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
                                createdBy: "system",
                                createdByEmail: "wishes-engine@masterhrms.com",
                                tenantScopeId: cfg.tenantId,
                            },
                        });
                        await this.enqueueDispatch(created.id);
                    }
                    wishesTriggered++;
                    details.push({ tenantId: cfg.tenantId, type: "work_anniversary", recipientCount: 1 });
                }
            }
            if (!options?.dryRun) {
                await prisma_1.rawPrisma.tenantWishesSetting.update({
                    where: { id: cfg.id },
                    data: { lastRunDate: todayKey },
                });
            }
        }
        return {
            tenantsChecked: enabledConfigs.length,
            wishesTriggered,
            details,
        };
    }
}
exports.GlobalNotificationQueueService = GlobalNotificationQueueService;
