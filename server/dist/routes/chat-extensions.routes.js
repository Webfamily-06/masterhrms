"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.chatExtensionsRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const exceljs_1 = __importDefault(require("exceljs"));
const csv_js_1 = require("../lib/csv.js");
const auth_js_1 = require("../middleware/auth.js");
const tenant_context_middleware_js_1 = require("../middleware/tenant-context.middleware.js");
const prisma_js_1 = require("../prisma.js");
const socket_js_1 = require("../socket.js");
const chat_service_js_1 = require("../services/chat.service.js");
const chat_preferences_service_js_1 = require("../services/chat-preferences.service.js");
const calendar_feed_helpers_js_1 = require("../lib/calendar-feed-helpers.js");
const calendar_timezone_js_1 = require("../lib/calendar-timezone.js");
const calendar_conflict_service_js_1 = require("../services/calendar-conflict.service.js");
const notification_service_js_1 = require("../services/notification.service.js");
const booking_conferencing_service_js_1 = require("../services/booking-conferencing.service.js");
const meeting_oauth_bridge_service_js_1 = require("../services/meeting-oauth-bridge.service.js");
const calendar_reminder_scheduler_js_1 = require("../services/calendar-reminder.scheduler.js");
const pagination_1 = require("../lib/pagination");
exports.chatExtensionsRouter = (0, express_1.Router)();
exports.chatExtensionsRouter.use((req, res, next) => {
    // Signed HMAC download URLs (<img>/<audio>/<video>) validate credentials inside chatRouter
    if (req.method === "GET" && /^\/attachments\/[^/]+\/download\/?$/i.test(req.path)) {
        return next("router");
    }
    return (0, auth_js_1.requireAuth)(req, res, (authErr) => {
        if (authErr)
            return next(authErr);
        return (0, tenant_context_middleware_js_1.resolveTenantContext)(req, res, next);
    });
});
function randomMeetingCode() {
    const bytes = crypto_1.default.randomBytes(4).toString("hex");
    return `${bytes.slice(0, 3)}-${bytes.slice(3, 6)}-${bytes.slice(6, 8)}`;
}
// =========================================================================
// 1. PER-FILE ATTACHMENT DELETE ("Delete for me" / "Delete for everyone")
// =========================================================================
exports.chatExtensionsRouter.delete("/messages/:id/attachments/:index", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const idx = parseInt(req.params.index, 10);
        const scope = String(req.query.scope || req.body?.scope || "me").toLowerCase();
        if (Number.isNaN(idx) || idx < 0) {
            return res.status(400).json({ error: "Invalid attachment index." });
        }
        const msg = await prisma_js_1.prisma.chatMessage.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!msg)
            return res.status(404).json({ error: "Message not found." });
        const authCheck = await chat_service_js_1.ChatService.authorizeThread({
            threadId: msg.threadId,
            tenantId,
            userId,
            roles: req.user?.roles,
            allowAdminModeration: scope === "everyone" && msg.threadId.startsWith("group_"),
        });
        if (!authCheck.authorized) {
            return res.status(authCheck.status || 403).json({
                error: authCheck.reason || "Access denied: Unauthorized to modify attachments in this conversation.",
                code: authCheck.code || "CHAT_UNAUTHORIZED",
            });
        }
        const currentAttachments = Array.isArray(msg.attachments) ? [...msg.attachments] : [];
        if (idx >= currentAttachments.length) {
            return res.status(404).json({ error: "Attachment index out of range." });
        }
        if (scope === "everyone") {
            const isSender = msg.senderId === userId;
            const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase());
            const isAdmin = roles.some((r) => ["admin", "tenant_admin", "hr_admin", "super_admin", "owner"].includes(r));
            if (!isSender && !isAdmin) {
                return res.status(403).json({
                    error: "Only the sender or an admin can delete an attachment for everyone.",
                });
            }
            const nextAttachments = currentAttachments.filter((_, i) => i !== idx);
            const hasText = Boolean(String(msg.content || "").trim());
            // If no attachments left and no text, mark whole message deleted for everyone
            if (nextAttachments.length === 0 && !hasText) {
                const updated = await prisma_js_1.prisma.chatMessage.update({
                    where: { id: msg.id },
                    data: {
                        attachments: [],
                        isDeletedForEveryone: true,
                        content: "This message was deleted",
                    },
                });
                await chat_service_js_1.ChatService.emitToAuthorizedThread({
                    tenantId,
                    threadId: msg.threadId,
                    event: "chat:message:deleted",
                    payload: {
                        messageId: msg.id,
                        threadId: msg.threadId,
                        scope: "everyone",
                    },
                    participantUserIds: authCheck.participantUserIds,
                });
                return res.json({ success: true, scope: "everyone", messageDeleted: true, message: updated });
            }
            const updated = await prisma_js_1.prisma.chatMessage.update({
                where: { id: msg.id },
                data: { attachments: nextAttachments },
            });
            await chat_service_js_1.ChatService.emitToAuthorizedThread({
                tenantId,
                threadId: msg.threadId,
                event: "chat:message:updated",
                payload: {
                    messageId: msg.id,
                    threadId: msg.threadId,
                    attachments: nextAttachments,
                },
                participantUserIds: authCheck.participantUserIds,
            });
            return res.json({ success: true, scope: "everyone", attachments: nextAttachments, message: updated });
        }
        // Scope = "me": hide only this attachment index for this user
        const existingMap = msg.deletedAttachmentsByUser && typeof msg.deletedAttachmentsByUser === "object"
            ? { ...msg.deletedAttachmentsByUser }
            : {};
        const userList = Array.isArray(existingMap[userId]) ? [...existingMap[userId]] : [];
        if (!userList.includes(idx))
            userList.push(idx);
        existingMap[userId] = userList;
        const updated = await prisma_js_1.prisma.chatMessage.update({
            where: { id: msg.id },
            data: { deletedAttachmentsByUser: existingMap },
        });
        return res.json({
            success: true,
            scope: "me",
            deletedAttachmentIndexes: userList,
            message: updated,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 2. STARRED / BOOKMARKED MESSAGES
// =========================================================================
exports.chatExtensionsRouter.get("/messages/starred", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const all = await prisma_js_1.prisma.chatMessage.findMany({
            where: {
                tenantId,
                isDeletedForEveryone: false,
            },
            orderBy: { createdAt: "desc" },
            take: 400,
        });
        const starredRaw = all.filter((m) => {
            const list = Array.isArray(m.isStarredBy) ? m.isStarredBy : [];
            const deletedFor = Array.isArray(m.deletedForUserIds) ? m.deletedForUserIds : [];
            return list.includes(userId) && !deletedFor.includes(userId);
        });
        const starred = await chat_service_js_1.ChatService.sanitizeMessagesForViewer(starredRaw, userId, tenantId);
        return res.json(starred);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.chatExtensionsRouter.post("/messages/:id/star", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const msg = await prisma_js_1.prisma.chatMessage.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!msg)
            return res.status(404).json({ error: "Message not found." });
        const authCheck = await chat_service_js_1.ChatService.authorizeThread({
            threadId: msg.threadId,
            tenantId,
            userId,
            roles: req.user?.roles,
            allowAdminModeration: false,
        });
        if (!authCheck.authorized) {
            return res.status(authCheck.status || 403).json({
                error: authCheck.reason || "Access denied: Unauthorized to star messages in this conversation.",
                code: authCheck.code || "CHAT_UNAUTHORIZED",
            });
        }
        const list = Array.isArray(msg.isStarredBy) ? [...msg.isStarredBy] : [];
        const exists = list.includes(userId);
        const nextList = exists ? list.filter((id) => id !== userId) : [...list, userId];
        const updated = await prisma_js_1.prisma.chatMessage.update({
            where: { id: msg.id },
            data: { isStarredBy: nextList },
        });
        return res.json({ id: updated.id, starred: !exists, isStarredBy: nextList });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 3. SCHEDULED MESSAGES
// =========================================================================
exports.chatExtensionsRouter.get("/messages/scheduled", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const now = new Date();
        const scheduled = await prisma_js_1.prisma.chatMessage.findMany({
            where: {
                tenantId,
                senderId: userId,
                deliveryStatus: "scheduled",
                scheduledFor: { gt: now },
                isDeletedForEveryone: false,
            },
            orderBy: { scheduledFor: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(scheduled);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.chatExtensionsRouter.post("/messages/schedule", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { threadId, content, scheduledFor, attachments } = req.body || {};
        if (!threadId || !content?.trim() || !scheduledFor) {
            return res.status(400).json({ error: "threadId, content, and scheduledFor are required." });
        }
        const schedDate = new Date(scheduledFor);
        if (Number.isNaN(schedDate.getTime()) || schedDate <= new Date()) {
            return res.status(400).json({ error: "scheduledFor must be a valid future date/time." });
        }
        const authCheck = await chat_service_js_1.ChatService.authorizeThread({
            threadId: String(threadId).trim(),
            tenantId,
            userId,
            roles: req.user?.roles,
            allowAdminModeration: false,
            requireWritePermission: true,
        });
        if (!authCheck.authorized) {
            return res.status(authCheck.status || 403).json({
                error: authCheck.reason || "Access denied: You cannot schedule messages in this conversation.",
                code: authCheck.code || "CHAT_UNAUTHORIZED",
            });
        }
        if (authCheck.threadType === "direct" && authCheck.participantUserIds?.length) {
            const peerId = authCheck.participantUserIds.find((id) => id && id !== userId);
            if (peerId) {
                const blockCheck = await chat_preferences_service_js_1.ChatPreferencesService.isBlockedBetween(tenantId, userId, peerId);
                if (blockCheck.blocked) {
                    return res.status(403).json({
                        error: blockCheck.blockedByA
                            ? "You have blocked this user. Unblock them to send messages."
                            : "Messaging is disabled because this user is unavailable.",
                        code: "CHAT_USER_BLOCKED",
                    });
                }
            }
        }
        const targetThreadId = authCheck.canonicalThreadId || String(threadId).trim();
        const me = await prisma_js_1.prisma.user.findUnique({
            where: { id: userId },
            select: { email: true, profile: { select: { fullName: true, avatarUrl: true } } },
        });
        const created = await prisma_js_1.prisma.chatMessage.create({
            data: {
                tenantId,
                threadId: targetThreadId,
                senderId: userId,
                senderName: me?.profile?.fullName || req.user?.email?.split("@")[0] || "User",
                senderAvatar: me?.profile?.avatarUrl || null,
                content: String(content).trim(),
                attachments: Array.isArray(attachments) ? attachments : undefined,
                scheduledFor: schedDate,
                deliveryStatus: "scheduled",
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.chatExtensionsRouter.delete("/messages/scheduled/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const existing = await prisma_js_1.prisma.chatMessage.findFirst({
            where: { id: req.params.id, tenantId, senderId: userId, deliveryStatus: "scheduled" },
        });
        if (!existing)
            return res.status(404).json({ error: "Scheduled message not found." });
        await prisma_js_1.prisma.chatMessage.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 4. DISAPPEARING MESSAGES (AUTO-EXPIRE TIMER PER CONVERSATION)
// =========================================================================
exports.chatExtensionsRouter.patch("/conversations/:threadId/disappearing", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const threadId = req.params.threadId;
        const ttlSeconds = Math.max(0, Number(req.body?.ttlSeconds || 0));
        const authCheck = await chat_service_js_1.ChatService.authorizeThread({
            threadId,
            tenantId,
            userId,
            roles: req.user?.roles,
            allowAdminModeration: false,
        });
        if (!authCheck.authorized) {
            return res.status(authCheck.status || 403).json({
                error: authCheck.reason || "Access denied: Unauthorized conversation.",
                code: authCheck.code || "CHAT_UNAUTHORIZED",
            });
        }
        const pref = await prisma_js_1.prisma.chatConversationPreference.upsert({
            where: { tenantId_userId_threadId: { tenantId, userId, threadId } },
            create: {
                tenantId,
                userId,
                threadId,
                disappearingTtlSeconds: ttlSeconds,
            },
            update: {
                disappearingTtlSeconds: ttlSeconds,
            },
        });
        return res.json({ threadId, disappearingTtlSeconds: pref.disappearingTtlSeconds });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 5. THREADED REPLIES (SLACK-STYLE SIDE THREADS)
// =========================================================================
exports.chatExtensionsRouter.get("/messages/:id/thread", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const root = await prisma_js_1.prisma.chatMessage.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!root)
            return res.status(404).json({ error: "Root message not found." });
        const authCheck = await chat_service_js_1.ChatService.authorizeThread({
            threadId: root.threadId,
            tenantId,
            userId,
            roles: req.user?.roles,
            allowAdminModeration: false,
        });
        if (!authCheck.authorized) {
            return res.status(authCheck.status || 403).json({
                error: authCheck.reason || "Access denied: Unauthorized to view this message thread.",
                code: authCheck.code || "CHAT_UNAUTHORIZED",
            });
        }
        const rawReplies = await prisma_js_1.prisma.chatMessage.findMany({
            where: {
                tenantId,
                OR: [{ threadRootId: root.id }, { replyToId: root.id }],
                isDeletedForEveryone: false,
            },
            orderBy: { createdAt: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const visibleReplies = rawReplies.filter((r) => !(r.deletedForUserIds || []).includes(userId));
        const [hydratedRoot, ...hydratedReplies] = await chat_service_js_1.ChatService.sanitizeMessagesForViewer([root, ...visibleReplies], userId, tenantId);
        const enrichedReplies = hydratedReplies.map((rep) => {
            if (rep.replyTo && typeof rep.replyTo === "object") {
                return {
                    ...rep,
                    replyTo: {
                        ...rep.replyTo,
                        senderId: rep.replyTo.senderId || hydratedRoot?.senderId,
                        senderAvatar: rep.replyTo.senderAvatar ?? hydratedRoot?.senderAvatar ?? null,
                    },
                };
            }
            return rep;
        });
        return res.json({ root: hydratedRoot, replies: enrichedReplies });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.chatExtensionsRouter.post("/messages/:id/thread", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { content } = req.body || {};
        if (!content || !String(content).trim()) {
            return res.status(400).json({ error: "Reply content is required." });
        }
        const root = await prisma_js_1.prisma.chatMessage.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!root)
            return res.status(404).json({ error: "Root message not found." });
        const authCheck = await chat_service_js_1.ChatService.authorizeThread({
            threadId: root.threadId,
            tenantId,
            userId,
            roles: req.user?.roles,
            allowAdminModeration: false,
            requireWritePermission: true,
        });
        if (!authCheck.authorized) {
            return res.status(authCheck.status || 403).json({
                error: authCheck.reason || "Access denied: Unauthorized to reply in this thread.",
                code: authCheck.code || "CHAT_UNAUTHORIZED",
            });
        }
        const [me, rootIdentity] = await Promise.all([
            prisma_js_1.prisma.user.findUnique({
                where: { id: userId },
                select: { email: true, profile: { select: { fullName: true, avatarUrl: true } } },
            }),
            root.senderId && root.senderId !== "system"
                ? chat_service_js_1.ChatService.resolveSenderIdentity({
                    tenantId,
                    userId: root.senderId,
                    fallbackAvatar: root.senderAvatar,
                }).catch(() => null)
                : Promise.resolve(null),
        ]);
        const rootSenderAvatar = rootIdentity?.senderAvatar ?? root.senderAvatar ?? null;
        const created = await prisma_js_1.prisma.chatMessage.create({
            data: {
                tenantId,
                threadId: root.threadId,
                threadRootId: root.id,
                replyToId: root.id,
                replyTo: {
                    id: root.id,
                    senderId: root.senderId,
                    senderName: root.senderName,
                    senderAvatar: rootSenderAvatar,
                    content: root.content.slice(0, 140),
                },
                senderId: userId,
                senderName: me?.profile?.fullName || req.user?.email?.split("@")[0] || "User",
                senderAvatar: me?.profile?.avatarUrl || null,
                content: String(content).trim(),
            },
        });
        const sanitizedCreated = chat_service_js_1.ChatService.sanitizeMessageForViewer(created, userId, tenantId);
        await chat_service_js_1.ChatService.emitToAuthorizedThread({
            tenantId,
            threadId: root.threadId,
            event: "chat:thread:reply",
            payload: {
                rootId: root.id,
                threadId: root.threadId,
                reply: chat_service_js_1.ChatService.sanitizeMessageForViewer(created, undefined, tenantId),
            },
            participantUserIds: authCheck.participantUserIds,
        });
        return res.status(201).json(sanitizedCreated);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 6. VOICE NOTE TRANSCRIPTION PERSISTENCE
// =========================================================================
exports.chatExtensionsRouter.post("/messages/:id/transcribe", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const msg = await prisma_js_1.prisma.chatMessage.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!msg)
            return res.status(404).json({ error: "Message not found." });
        const authCheck = await chat_service_js_1.ChatService.authorizeThread({
            threadId: msg.threadId,
            tenantId,
            userId,
            roles: req.user?.roles,
            allowAdminModeration: false,
        });
        if (!authCheck.authorized) {
            return res.status(authCheck.status || 403).json({
                error: authCheck.reason || "Access denied: Unauthorized to transcribe voice notes in this conversation.",
                code: authCheck.code || "CHAT_UNAUTHORIZED",
            });
        }
        const transcript = String(req.body?.transcript || "").trim();
        const existingVoice = msg.voiceNote && typeof msg.voiceNote === "object"
            ? { ...msg.voiceNote }
            : {};
        existingVoice.transcript = transcript;
        existingVoice.transcribedAt = new Date().toISOString();
        const updated = await prisma_js_1.prisma.chatMessage.update({
            where: { id: msg.id },
            data: { voiceNote: existingVoice },
        });
        return res.json({ id: updated.id, voiceNote: existingVoice });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 7. WEB PUSH / FCM / APNS OFFLINE SUBSCRIPTIONS
// =========================================================================
exports.chatExtensionsRouter.get("/push/status", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.json({ enabled: false, configured: false, count: 0, subscriptions: [] });
        }
        const configured = Boolean(process.env.VAPID_PUBLIC_KEY ||
            process.env.FIREBASE_SERVER_KEY ||
            process.env.FIREBASE_PROJECT_ID);
        const subs = await prisma_js_1.prisma.chatPushSubscription.findMany({
            where: { tenantId, userId, isActive: true },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ enabled: subs.length > 0, configured, count: subs.length, subscriptions: subs });
    }
    catch (err) {
        console.warn("[chat/push/status] Returning disabled status fallback:", err?.message || err);
        return res.json({ enabled: false, configured: false, count: 0, subscriptions: [] });
    }
});
exports.chatExtensionsRouter.post("/push/subscribe", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { platform, endpoint, p256dh, auth, deviceToken } = req.body || {};
        const created = await prisma_js_1.prisma.chatPushSubscription.create({
            data: {
                tenantId,
                userId,
                platform: String(platform || "web").toLowerCase(),
                endpoint: endpoint ? String(endpoint) : null,
                p256dh: p256dh ? String(p256dh) : null,
                auth: auth ? String(auth) : null,
                deviceToken: deviceToken ? String(deviceToken) : null,
                isActive: true,
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.chatExtensionsRouter.delete("/push/unsubscribe", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        await prisma_js_1.prisma.chatPushSubscription.updateMany({
            where: { tenantId, userId, isActive: true },
            data: { isActive: false },
        });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 8. CHAT EXPORT / COMPLIANCE ARCHIVAL (XLSX EXCEL, CSV & JSON)
// =========================================================================
exports.chatExtensionsRouter.get("/conversations/:threadId/export", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const currentUserId = req.user?.userId;
        const threadId = req.params.threadId;
        const format = String(req.query.format || "xlsx").toLowerCase();
        const authCheck = await chat_service_js_1.ChatService.authorizeThread({
            threadId,
            tenantId,
            userId: currentUserId,
            roles: req.user?.roles,
            allowAdminModeration: true,
        });
        if (!authCheck.authorized) {
            return res.status(authCheck.status || 403).json({
                error: authCheck.reason || "Access denied: Cannot export unauthorized conversation.",
            });
        }
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /conversations/:threadId/export (chatMessage) export/statutory accuracy
        const messages = await prisma_js_1.prisma.chatMessage.findMany({
            where: { tenantId, threadId },
            orderBy: { createdAt: "asc" },
        });
        const safeFileBase = `chat-export-${threadId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
        if (format === "json") {
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Content-Disposition", `attachment; filename="${safeFileBase}.json"`);
            return res.json({
                exportedAt: new Date().toISOString(),
                tenantId,
                threadId,
                totalMessages: messages.length,
                messages,
            });
        }
        if (format === "xlsx" || format === "excel") {
            const workbook = new exceljs_1.default.Workbook();
            workbook.creator = "MasterHRMS";
            workbook.created = new Date();
            const sheet = workbook.addWorksheet("Chat Transcript", {
                views: [{ state: "frozen", ySplit: 1 }],
            });
            sheet.columns = [
                { header: "Timestamp", key: "timestamp", width: 24 },
                { header: "Sender", key: "sender", width: 24 },
                { header: "Message", key: "message", width: 60 },
                { header: "Attachments", key: "attachments", width: 32 },
                { header: "Status", key: "status", width: 14 },
            ];
            const headerRow = sheet.getRow(1);
            headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
            headerRow.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FF0D6EFD" },
            };
            headerRow.alignment = { vertical: "middle" };
            headerRow.height = 24;
            for (const m of messages) {
                const attNames = Array.isArray(m.attachments)
                    ? m.attachments.map((a) => a.name || a.fileName || "file").join("; ")
                    : "";
                sheet.addRow({
                    timestamp: new Date(m.createdAt).toLocaleString(),
                    sender: m.senderName || "User",
                    message: m.isDeletedForEveryone ? "[Message deleted]" : m.content || "",
                    attachments: attNames,
                    status: m.isDeletedForEveryone ? "Deleted" : "Active",
                });
            }
            sheet.getColumn("message").alignment = { wrapText: true, vertical: "top" };
            const buffer = await workbook.xlsx.writeBuffer();
            res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            res.setHeader("Content-Disposition", `attachment; filename="${safeFileBase}.xlsx"`);
            return res.send(Buffer.from(buffer));
        }
        const escapeCsv = (v) => (0, csv_js_1.csvCell)(v);
        const header = ["Timestamp", "Sender", "Content", "Attachments", "Deleted"].join(",");
        const rows = messages.map((m) => {
            const attNames = Array.isArray(m.attachments)
                ? m.attachments.map((a) => a.name || a.fileName || "file").join("; ")
                : "";
            return [
                escapeCsv(new Date(m.createdAt).toISOString()),
                escapeCsv(m.senderName),
                escapeCsv(m.content),
                escapeCsv(attNames),
                escapeCsv(m.isDeletedForEveryone ? "Yes" : "No"),
            ].join(",");
        });
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${safeFileBase}.csv"`);
        return res.send([header, ...rows].join("\n"));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// =========================================================================
// 9. UPCOMING MEETINGS SYNC FOR CHAT (HR MEETINGS + RANDOM MEETING LINKS)
// =========================================================================
exports.chatExtensionsRouter.get("/upcoming-meetings", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const [emp, tenantTimezone] = await Promise.all([
            prisma_js_1.prisma.employee.findFirst({
                where: { tenantId, userId },
                select: { id: true },
            }),
            (0, calendar_feed_helpers_js_1.resolveTenantTimezone)(prisma_js_1.prisma, tenantId),
        ]);
        const now = new Date();
        const [meetings, calendarMeetings] = await Promise.all([
            prisma_js_1.prisma.meeting.findMany({
                where: {
                    tenantId,
                    status: { in: ["scheduled", "in_progress"] },
                    endTime: { gte: now },
                    ...(emp
                        ? {
                            OR: [
                                { organizerId: emp.id },
                                { attendees: { some: { employeeId: emp.id } } },
                            ],
                        }
                        : {}),
                },
                include: {
                    room: { select: { id: true, name: true, bookingUrl: true } },
                    type: { select: { id: true, name: true } },
                    organizer: {
                        select: {
                            id: true,
                            userId: true,
                            firstName: true,
                            lastName: true,
                            user: { select: { profile: { select: { avatarUrl: true } } } },
                        },
                    },
                    attendees: {
                        include: {
                            employee: {
                                select: {
                                    id: true,
                                    userId: true,
                                    firstName: true,
                                    lastName: true,
                                    user: { select: { profile: { select: { avatarUrl: true } } } },
                                },
                            },
                        },
                    },
                },
                orderBy: { startTime: "asc" },
                take: 15,
            }),
            prisma_js_1.prisma.calendarEvent.findMany({
                where: {
                    tenantId,
                    status: { not: "cancelled" },
                    endDate: { gte: now },
                    category: { in: ["Meetings", "meeting", "meetings", "Meeting"] },
                    OR: [
                        { userId },
                        { visibility: "organization" },
                        { shares: { some: { recipientId: userId } } },
                    ],
                },
                include: {
                    room: { select: { id: true, name: true, bookingUrl: true } },
                    user: {
                        select: {
                            id: true,
                            email: true,
                            profile: { select: { fullName: true, avatarUrl: true } },
                        },
                    },
                    shares: {
                        select: { recipientId: true, permission: true, rsvpStatus: true },
                    },
                },
                orderBy: { startDate: "asc" },
                take: 20,
            }),
        ]);
        const seenSignatures = new Set();
        const seenUrls = new Set();
        const formatted = [];
        // 1. Prefer rich Calendar Meeting events (single source of truth with Calendar flow)
        for (const ce of calendarMeetings) {
            const startDt = new Date(ce.startDate);
            const endDt = new Date(ce.endDate);
            const sig = `${String(ce.title || "").trim().toLowerCase()}|${startDt.toISOString()}`;
            const urlKey = ce.meetingLink ? String(ce.meetingLink).trim().toLowerCase() : "";
            if (seenSignatures.has(sig) || (urlKey && seenUrls.has(urlKey)))
                continue;
            seenSignatures.add(sig);
            if (urlKey)
                seenUrls.add(urlKey);
            const tz = (0, calendar_timezone_js_1.resolveEffectiveTimezone)(ce.timezone, tenantTimezone);
            const shareRecipientIds = (ce.shares || []).map((s) => s.recipientId).filter(Boolean);
            const profiles = shareRecipientIds.length > 0
                // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for profile in GET /upcoming-meetings is bounded by parent ID set
                ? await prisma_js_1.prisma.profile.findMany({
                    where: { tenantId, userId: { in: shareRecipientIds } },
                    select: { userId: true, fullName: true, avatarUrl: true },
                })
                : [];
            const profMap = new Map(profiles.map((p) => [p.userId, p]));
            formatted.push({
                id: ce.id,
                calendarEventId: ce.id,
                source: ce.sourceModule || "calendar",
                title: ce.title,
                agenda: (0, calendar_reminder_scheduler_js_1.parseCalendarMetadata)(ce.description).cleanDescription || ce.location || "",
                meetingDate: (0, calendar_timezone_js_1.formatDateKeyInTimeZone)(startDt, tz),
                startTime: ce.startDate,
                endTime: ce.endDate,
                timezone: tz,
                status: ce.status,
                meetingUrl: ce.meetingLink || ce.room?.bookingUrl || `/hr/calendar?eventId=${ce.id}`,
                roomName: ce.room?.name || ce.location || "Online",
                typeName: "Meeting",
                organizerId: ce.userId,
                organizerUserId: ce.userId,
                organizerName: ce.user?.profile?.fullName || ce.user?.email || "Organizer",
                organizerAvatar: ce.user?.profile?.avatarUrl || null,
                attendeesCount: shareRecipientIds.length,
                attendees: shareRecipientIds.map((uid) => {
                    const p = profMap.get(uid);
                    return {
                        id: uid,
                        userId: uid,
                        name: p?.fullName || "Attendee",
                        avatarUrl: p?.avatarUrl || null,
                    };
                }),
            });
        }
        // 2. Append HR Meetings that aren't already mirrored as a CalendarEvent
        for (const m of meetings) {
            const startDt = new Date(m.startTime);
            const sig = `${String(m.title || "").trim().toLowerCase()}|${startDt.toISOString()}`;
            const rawUrl = m.meetingUrl || m.room?.bookingUrl || `/hr/chat/calls?meeting=${m.id}`;
            const urlKey = String(rawUrl).trim().toLowerCase();
            if (seenSignatures.has(sig) || (urlKey && seenUrls.has(urlKey)))
                continue;
            seenSignatures.add(sig);
            seenUrls.add(urlKey);
            formatted.push({
                id: m.id,
                source: "hr_meeting",
                title: m.title,
                agenda: m.agenda || m.description || "",
                meetingDate: (0, calendar_timezone_js_1.formatDateKeyInTimeZone)(startDt, tenantTimezone),
                startTime: m.startTime,
                endTime: m.endTime,
                timezone: tenantTimezone,
                status: m.status,
                meetingUrl: rawUrl,
                roomName: m.room?.name || "Online",
                typeName: m.type?.name || "Meeting",
                organizerId: m.organizer?.id || null,
                organizerUserId: m.organizer?.userId || null,
                organizerName: m.organizer
                    ? `${m.organizer.firstName} ${m.organizer.lastName}`.trim()
                    : "Organizer",
                organizerAvatar: m.organizer?.user?.profile?.avatarUrl || null,
                attendeesCount: m.attendees.length,
                attendees: m.attendees.map((a) => ({
                    id: a.employee?.id || a.employeeId,
                    userId: a.employee?.userId || null,
                    name: a.employee
                        ? `${a.employee.firstName} ${a.employee.lastName}`.trim()
                        : "Attendee",
                    avatarUrl: a.employee?.user?.profile?.avatarUrl || null,
                })),
            });
        }
        formatted.sort((a, b) => new Date(String(a.startTime)).getTime() - new Date(String(b.startTime)).getTime());
        return res.json(formatted.slice(0, 15));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// Quick Schedule Meeting from Chat following the authoritative Calendar Meeting flow
exports.chatExtensionsRouter.post("/schedule-meeting", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { title, meetingDate, startTime, endTime, startDate, endDate, timezone, attendeeEmployeeIds, attendeeUserIds, sharedWith, agenda, description, location, roomId, meetingLink, visibility, reminders, ignoreConflicts, providerId, passcode, passcodeProtected, meetingOptions, } = req.body || {};
        if (!title || !String(title).trim()) {
            return res.status(400).json({ error: "Meeting title is required." });
        }
        const tenantTimezone = await (0, calendar_feed_helpers_js_1.resolveTenantTimezone)(prisma_js_1.prisma, tenantId);
        const effectiveTimezone = (0, calendar_timezone_js_1.resolveEffectiveTimezone)(typeof timezone === "string" ? timezone.trim() : undefined, tenantTimezone);
        const parseWallClockDate = (dateYmd, hm) => {
            const dm = String(dateYmd || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
            const tm = String(hm || "10:00").trim().match(/^(\d{1,2}):(\d{2})/);
            if (dm && tm) {
                return (0, calendar_timezone_js_1.zonedWallClockToUtcDate)(Number(dm[1]), Number(dm[2]), Number(dm[3]), Math.max(0, Math.min(23, Number(tm[1]))), Math.max(0, Math.min(59, Number(tm[2]))), 0, 0, effectiveTimezone);
            }
            return new Date(`${dateYmd}T${hm || "10:00"}:00`);
        };
        const baseDate = meetingDate || (0, calendar_timezone_js_1.formatDateKeyInTimeZone)(new Date(), effectiveTimezone);
        const startDt = startDate ? new Date(startDate) : parseWallClockDate(baseDate, startTime || "10:00");
        let endDt = endDate ? new Date(endDate) : parseWallClockDate(baseDate, endTime || "10:30");
        if (Number.isNaN(startDt.getTime())) {
            return res.status(400).json({ error: "Invalid meeting start date/time." });
        }
        if (Number.isNaN(endDt.getTime()) || endDt.getTime() <= startDt.getTime()) {
            endDt = new Date(startDt.getTime() + 30 * 60 * 1000);
        }
        if (roomId) {
            const room = await prisma_js_1.prisma.meetingRoom.findFirst({
                where: { id: String(roomId).trim(), tenantId },
                select: { id: true },
            });
            if (!room) {
                return res.status(400).json({ error: "Selected meeting room does not belong to this workspace." });
            }
        }
        // Resolve attendees (Employee IDs, User IDs, or share entries) to verified tenant User IDs
        const candidateUserIds = new Set();
        const rawEmpIds = Array.isArray(attendeeEmployeeIds) ? attendeeEmployeeIds.map(String) : [];
        const rawUserIds = Array.isArray(attendeeUserIds) ? attendeeUserIds.map(String) : [];
        const rawShares = Array.isArray(sharedWith) ? sharedWith : [];
        for (const uid of rawUserIds) {
            if (uid.trim() && uid.trim() !== userId)
                candidateUserIds.add(uid.trim());
        }
        for (const s of rawShares) {
            const rid = String(s?.recipientId || s?.userId || "").trim();
            if (rid && rid !== userId)
                candidateUserIds.add(rid);
        }
        if (rawEmpIds.length > 0) {
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /schedule-meeting (employee) requires complete scoped set for transactional/business integrity
            const empRows = await prisma_js_1.prisma.employee.findMany({
                where: {
                    tenantId,
                    OR: [{ id: { in: rawEmpIds } }, { userId: { in: rawEmpIds } }],
                    userId: { not: null },
                },
                select: { userId: true },
            });
            for (const e of empRows) {
                if (e.userId && e.userId !== userId)
                    candidateUserIds.add(e.userId);
            }
        }
        const validProfiles = candidateUserIds.size > 0
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /schedule-meeting (profile) requires complete scoped set for transactional/business integrity
            ? await prisma_js_1.prisma.profile.findMany({
                where: { tenantId, userId: { in: Array.from(candidateUserIds) } },
                select: { userId: true, email: true, fullName: true },
            })
            : [];
        const recipientIds = validProfiles.map((p) => p.userId);
        const attendeeEmails = validProfiles.map((p) => p.email).filter(Boolean);
        // Calendar conflict validation
        const conflictCheck = await calendar_conflict_service_js_1.CalendarConflictService.checkConflicts({
            tenantId,
            callerUserId: userId,
            startDate: startDt,
            endDate: endDt,
            attendeeIds: recipientIds,
            roomId: roomId ? String(roomId).trim() : undefined,
        });
        if (conflictCheck.hasConflict && !ignoreConflicts) {
            return res.status(409).json({
                error: "Scheduling conflict detected for attendee or meeting room.",
                code: "SCHEDULING_CONFLICT",
                conflicts: conflictCheck,
            });
        }
        const code = randomMeetingCode();
        let resolvedMeetingUrl = typeof meetingLink === "string" && meetingLink.trim()
            ? meetingLink.trim()
            : "";
        let provisionedMeta = null;
        if (!resolvedMeetingUrl && providerId && String(providerId).trim() && String(providerId) !== "none") {
            const requestedProvider = String(providerId).trim();
            if (!(0, booking_conferencing_service_js_1.isValidVideoProviderId)(requestedProvider)) {
                return res.status(400).json({ error: `Unsupported meeting add-on: ${requestedProvider}` });
            }
            const entitled = await meeting_oauth_bridge_service_js_1.MeetingOAuthBridgeService.isMeetingAddonEntitled(tenantId, requestedProvider);
            if (!entitled) {
                return res.status(403).json({
                    error: "This Meeting Add-on is locked for your workspace. Purchase it in Tenant Add-ons or contact your Admin.",
                    code: "ADDON_REQUIRED",
                    providerId: requestedProvider,
                });
            }
            const durationMinutes = Math.max(15, Math.min(1440, Math.round((endDt.getTime() - startDt.getTime()) / 60_000) || 60));
            const cleanNotesForProvider = String(description || agenda || "").trim();
            const provisioned = await booking_conferencing_service_js_1.BookingConferencingService.provisionMeetingRoom(tenantId, {
                providerId: requestedProvider,
                title: String(title).trim(),
                startIso: startDt.toISOString(),
                durationMinutes,
                passcodeProtected: typeof passcodeProtected === "boolean" ? passcodeProtected : undefined,
                passcode: typeof passcode === "string" ? passcode : undefined,
                meetingOptions: {
                    ...(meetingOptions && typeof meetingOptions === "object" ? meetingOptions : {}),
                    attendeeEmails,
                    ...(cleanNotesForProvider ? { description: cleanNotesForProvider } : {}),
                },
            });
            resolvedMeetingUrl = provisioned.joinUrl;
            provisionedMeta = {
                providerName: provisioned.providerName,
                passcode: provisioned.passcode,
                roomCode: provisioned.roomCode,
            };
        }
        if (!resolvedMeetingUrl) {
            resolvedMeetingUrl = `/hr/chat/calls?meeting=${code}`;
        }
        const shares = recipientIds.map((rid) => ({
            recipientId: rid,
            permission: "view",
            rsvpStatus: "pending",
            sharedBy: userId,
            createdAt: new Date().toISOString(),
        }));
        const normalizedReminders = Array.isArray(reminders) && reminders.length > 0
            ? reminders.map((r, idx) => ({
                id: r?.id || `rem-${Date.now()}-${idx}`,
                minutesBefore: Number(r?.minutesBefore ?? 15),
                channel: ["email", "in_app", "both"].includes(r?.channel) ? r.channel : "both",
                status: "pending",
                customScheduledAt: r?.customScheduledAt ? new Date(r.customScheduledAt).toISOString() : null,
                customLabel: r?.customLabel || null,
            }))
            : [
                {
                    id: `rem-${Date.now()}-chat`,
                    minutesBefore: 15,
                    channel: "both",
                    status: "pending",
                    customScheduledAt: null,
                    customLabel: null,
                },
            ];
        const extraNotesLines = [];
        if (provisionedMeta?.providerName) {
            extraNotesLines.push(`Video Provider: ${provisionedMeta.providerName}`);
        }
        if (provisionedMeta?.roomCode) {
            extraNotesLines.push(`Room / Meeting ID: ${provisionedMeta.roomCode}`);
        }
        if (provisionedMeta?.passcode) {
            extraNotesLines.push(`Passcode: ${provisionedMeta.passcode}`);
        }
        const cleanNotes = [String(description || agenda || "").trim(), ...extraNotesLines]
            .filter(Boolean)
            .join("\n");
        const serializedDesc = (0, calendar_reminder_scheduler_js_1.serializeCalendarMetadata)(cleanNotes, shares, normalizedReminders);
        const effectiveVisibility = ["private", "team", "organization"].includes(String(visibility || ""))
            ? String(visibility)
            : "team";
        const createdEvent = await prisma_js_1.prisma.$transaction(async (tx) => {
            const ev = await tx.calendarEvent.create({
                data: {
                    tenantId,
                    userId,
                    title: String(title).trim(),
                    description: serializedDesc || null,
                    startDate: startDt,
                    endDate: endDt,
                    allDay: false,
                    category: "Meetings",
                    location: location ? String(location).trim() : null,
                    meetingLink: resolvedMeetingUrl,
                    status: "confirmed",
                    visibility: effectiveVisibility,
                    timezone: effectiveTimezone,
                    roomId: roomId ? String(roomId).trim() : null,
                    sourceModule: "chat_meeting",
                    sourceUrl: resolvedMeetingUrl,
                },
            });
            if (shares.length > 0) {
                await tx.calendarEventShare.createMany({
                    data: shares.map((s) => ({
                        eventId: ev.id,
                        recipientId: s.recipientId,
                        permission: s.permission,
                        rsvpStatus: "pending",
                        sharedBy: userId,
                    })),
                });
            }
            if (normalizedReminders.length > 0) {
                await tx.calendarEventReminder.createMany({
                    data: normalizedReminders.map((r) => ({
                        id: r.id,
                        eventId: ev.id,
                        minutesBefore: r.minutesBefore,
                        channel: r.channel,
                        status: "pending",
                        customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt) : null,
                        customLabel: r.customLabel || null,
                    })),
                });
            }
            return ev;
        });
        for (const rid of recipientIds) {
            await notification_service_js_1.NotificationService.createNotification({
                tenantId,
                userId: rid,
                title: "Meeting Invitation",
                message: `You were invited to "${createdEvent.title}"`,
                type: "calendar",
                actionUrl: `/me/calendar?eventId=${createdEvent.id}`,
            }).catch(() => { });
        }
        await (0, calendar_feed_helpers_js_1.emitCalendarRealtime)({
            tenantId,
            event: "calendar:event-created",
            payload: {
                id: createdEvent.id,
                eventId: createdEvent.id,
                title: createdEvent.title,
                category: createdEvent.category,
                startDate: createdEvent.startDate.toISOString(),
                endDate: createdEvent.endDate.toISOString(),
                timezone: effectiveTimezone,
            },
            targetUserIds: [userId, ...recipientIds],
            broadcastTenant: effectiveVisibility === "organization",
        }).catch(() => { });
        // Keep Chat Upcoming Meetings strip synced in real time
        (0, socket_js_1.getIO)()?.to(`tenant:${tenantId}`).emit("meeting:upcoming:sync", {
            meetingId: createdEvent.id,
            calendarEventId: createdEvent.id,
            title: createdEvent.title,
            startTime: createdEvent.startDate,
            timezone: effectiveTimezone,
            meetingUrl: resolvedMeetingUrl,
        });
        return res.status(201).json({
            ...createdEvent,
            meetingUrl: resolvedMeetingUrl,
            calendarEventId: createdEvent.id,
            timezone: effectiveTimezone,
            ...(provisionedMeta ? { conferencing: provisionedMeta } : {}),
        });
    }
    catch (err) {
        return res.status(err?.statusCode || 400).json({
            error: err?.message || "Failed to schedule meeting.",
            ...(err?.code ? { code: err.code } : {}),
        });
    }
});
