"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.processDueScheduledMessages = processDueScheduledMessages;
exports.startChatScheduledMessagesCron = startChatScheduledMessagesCron;
exports.stopChatScheduledMessagesCron = stopChatScheduledMessagesCron;
const prisma_1 = require("../prisma");
const tenant_context_1 = require("../context/tenant-context");
const chat_service_1 = require("../services/chat.service");
const chat_preferences_service_1 = require("../services/chat-preferences.service");
let isRunning = false;
let scheduledCronTimer = null;
/**
 * Queries due scheduled chat messages (`deliveryStatus = "scheduled"` and `scheduledFor <= now`),
 * atomically claims each row via `updateMany`, verifies sender write access, and delivers in real time.
 */
async function processDueScheduledMessages() {
    if (isRunning) {
        return { checked: 0, sent: 0, failed: 0 };
    }
    isRunning = true;
    let checked = 0;
    let sent = 0;
    let failed = 0;
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const now = new Date();
        const dueMessages = await db.chatMessage.findMany({
            where: {
                deliveryStatus: "scheduled",
                scheduledFor: { lte: now },
                isDeletedForEveryone: false,
            },
            orderBy: { scheduledFor: "asc" },
            take: 25,
        });
        checked = dueMessages.length;
        for (const msg of dueMessages) {
            try {
                const userRoles = await db.userRole
                    .findMany({
                    where: {
                        userId: msg.senderId,
                        OR: [{ tenantId: msg.tenantId }, { tenantId: null }],
                    },
                    select: { role: true },
                })
                    .catch(() => []);
                const roles = Array.isArray(userRoles)
                    ? userRoles.map((r) => String(r.role))
                    : [];
                await (0, tenant_context_1.runWithTenantContext)({
                    tenantId: msg.tenantId,
                    userId: msg.senderId,
                    roles,
                    status: "ACTIVE",
                    tenancyStrategy: "SHARED_SCHEMA",
                    db,
                }, async () => {
                    const authCheck = await chat_service_1.ChatService.authorizeThread({
                        threadId: msg.threadId,
                        tenantId: msg.tenantId,
                        userId: msg.senderId,
                        roles,
                        allowAdminModeration: false,
                        requireWritePermission: true,
                    });
                    let isBlocked = false;
                    if (authCheck.authorized &&
                        authCheck.threadType === "direct" &&
                        authCheck.participantUserIds?.length) {
                        const peerId = authCheck.participantUserIds.find((id) => id && id !== msg.senderId);
                        if (peerId) {
                            const blockCheck = await chat_preferences_service_1.ChatPreferencesService.isBlockedBetween(msg.tenantId, msg.senderId, peerId);
                            if (blockCheck.blocked) {
                                isBlocked = true;
                            }
                        }
                    }
                    if (!authCheck.authorized || isBlocked) {
                        const failedClaim = await db.chatMessage.updateMany({
                            where: { id: msg.id, deliveryStatus: "scheduled" },
                            data: { deliveryStatus: "failed" },
                        });
                        if (failedClaim.count > 0) {
                            failed += 1;
                        }
                        return;
                    }
                    const sentAt = new Date();
                    const { senderName, senderAvatar } = await chat_service_1.ChatService.resolveSenderIdentity({
                        tenantId: msg.tenantId,
                        userId: msg.senderId,
                        fallbackName: msg.senderName,
                        fallbackAvatar: msg.senderAvatar,
                    });
                    // Atomic claim lock before emitting so overlapping ticks or concurrent workers cannot duplicate
                    const claimed = await db.chatMessage.updateMany({
                        where: { id: msg.id, deliveryStatus: "scheduled" },
                        data: {
                            deliveryStatus: "sent",
                            createdAt: sentAt,
                            senderName,
                            senderAvatar,
                        },
                    });
                    if (claimed.count === 0) {
                        return;
                    }
                    const deliveredMsg = (await db.chatMessage.findUnique({ where: { id: msg.id } })) || {
                        ...msg,
                        deliveryStatus: "sent",
                        createdAt: sentAt,
                        senderName,
                        senderAvatar,
                    };
                    const participantUserIds = authCheck.participantUserIds || [msg.senderId];
                    const hasAttachments = Array.isArray(deliveredMsg.attachments) && deliveredMsg.attachments.length > 0;
                    const hasVoice = Boolean(deliveredMsg.voiceNote);
                    if (hasAttachments || hasVoice) {
                        await chat_service_1.ChatService.bindMessageMediaPermissions({
                            tenantId: msg.tenantId,
                            messageId: deliveredMsg.id,
                            actorUserId: msg.senderId,
                            attachments: hasAttachments ? deliveredMsg.attachments : null,
                            voiceNote: deliveredMsg.voiceNote || null,
                            participantUserIds,
                            threadType: authCheck.threadType || "direct",
                        }).catch(() => { });
                    }
                    const broadcastAt = Date.now();
                    await chat_service_1.ChatService.emitToAuthorizedThread({
                        tenantId: msg.tenantId,
                        threadId: deliveredMsg.threadId,
                        event: "chat:message",
                        payload: {
                            threadId: deliveredMsg.threadId,
                            message: chat_service_1.ChatService.sanitizeMessageForViewer(deliveredMsg, undefined, msg.tenantId),
                            broadcastAt,
                        },
                        participantUserIds,
                        perUserPayloadTransform: hasAttachments || hasVoice || Boolean(deliveredMsg.poll?.isAnonymous)
                            ? (viewerId) => ({
                                threadId: deliveredMsg.threadId,
                                message: chat_service_1.ChatService.sanitizeMessageForViewer(deliveredMsg, viewerId, msg.tenantId),
                                broadcastAt,
                            })
                            : undefined,
                    });
                    await chat_service_1.ChatService.dispatchMessageNotifications({
                        tenantId: msg.tenantId,
                        threadId: deliveredMsg.threadId,
                        threadType: authCheck.threadType || "direct",
                        group: authCheck.group,
                        senderId: msg.senderId,
                        senderName,
                        message: deliveredMsg,
                        participantUserIds,
                        mentions: Array.isArray(deliveredMsg.mentions)
                            ? deliveredMsg.mentions
                            : [],
                    }).catch(() => { });
                    sent += 1;
                });
            }
            catch (msgErr) {
                console.warn(`[ChatScheduledMessagesCron] Error processing scheduled message ${msg?.id}:`, msgErr?.message || msgErr);
            }
        }
    }
    catch (err) {
        console.warn("[ChatScheduledMessagesCron] Sweep error:", err?.message || err);
    }
    finally {
        isRunning = false;
    }
    return { checked, sent, failed };
}
/**
 * Starts the 30-second scheduled chat message dispatcher (skipped on serverless or test runs).
 */
function startChatScheduledMessagesCron(intervalMs = 30_000) {
    if (process.env.VERCEL === "1" ||
        process.env.AWS_LAMBDA_FUNCTION_NAME ||
        process.env.LAMBDA_TASK_ROOT ||
        process.env.NODE_ENV === "test") {
        return null;
    }
    if (scheduledCronTimer) {
        return scheduledCronTimer;
    }
    scheduledCronTimer = setInterval(() => {
        void processDueScheduledMessages().catch((err) => {
            console.warn("[ChatScheduledMessagesCron] Tick error:", err?.message || err);
        });
    }, intervalMs);
    if (scheduledCronTimer.unref) {
        scheduledCronTimer.unref();
    }
    console.log("💬 [ChatScheduledMessagesCron] Background scheduled message dispatcher started (30s interval).");
    return scheduledCronTimer;
}
/**
 * Stops the scheduled chat message dispatcher during graceful shutdown.
 */
function stopChatScheduledMessagesCron() {
    if (scheduledCronTimer) {
        clearInterval(scheduledCronTimer);
        scheduledCronTimer = null;
    }
}
