"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatPreferencesService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
function canonicalizeDirectThreadId(userIdA, userIdB) {
    return `direct_${[String(userIdA).trim(), String(userIdB).trim()].sort().join("_")}`;
}
const DEFAULT_PREFS = {
    activeStatus: true,
    notificationSound: true,
    doNotDisturb: false,
};
// Short-lived cache for hidden-presence lookup inside presence polling
const hiddenPresenceCache = new Map();
function getDb() {
    return prisma_1.rawPrisma || prisma_1.prisma;
}
async function readUserSettingJson(userId, key, fallback) {
    try {
        const db = getDb();
        if (!db.setting?.findFirst)
            return fallback;
        const row = await db.setting.findFirst({
            where: {
                scope: "USER",
                scopeId: userId,
                group: "chat",
                key,
            },
            select: { valueJson: true },
        });
        if (row?.valueJson && typeof row.valueJson === "object") {
            return row.valueJson;
        }
        return fallback;
    }
    catch {
        return fallback;
    }
}
async function writeUserSettingJson(userId, key, valueJson, updatedBy) {
    const db = getDb();
    if (!db.setting?.findFirst)
        return;
    const existing = await db.setting.findFirst({
        where: {
            scope: "USER",
            scopeId: userId,
            group: "chat",
            key,
        },
        select: { id: true },
    });
    if (existing) {
        await db.setting.update({
            where: { id: existing.id },
            data: {
                valueJson,
                updatedBy: updatedBy || userId,
                updatedAt: new Date(),
            },
        });
    }
    else {
        await db.setting.create({
            data: {
                scope: "USER",
                scopeId: userId,
                group: "chat",
                key,
                valueJson,
                valueType: "JSON",
                isSecret: false,
                updatedBy: updatedBy || userId,
            },
        });
    }
}
class ChatPreferencesService {
    static prefKey(tenantId) {
        return `chat_prefs:${tenantId}`;
    }
    static restrictKey(tenantId) {
        return `chat_restricted:${tenantId}`;
    }
    static blockKey(tenantId) {
        return `chat_blocked:${tenantId}`;
    }
    static async getUserPreferences(tenantId, userId) {
        if (!userId)
            return { ...DEFAULT_PREFS };
        const stored = await readUserSettingJson(userId, this.prefKey(tenantId), {});
        const merged = {
            activeStatus: typeof stored.activeStatus === "boolean" ? stored.activeStatus : true,
            notificationSound: typeof stored.notificationSound === "boolean" ? stored.notificationSound : true,
            doNotDisturb: typeof stored.doNotDisturb === "boolean" ? stored.doNotDisturb : false,
            updatedAt: stored.updatedAt,
        };
        hiddenPresenceCache.set(`${tenantId}:${userId}`, {
            hidden: !merged.activeStatus,
            expiresAt: Date.now() + 5000,
        });
        return merged;
    }
    static async updateUserPreferences(tenantId, userId, patch) {
        const current = await this.getUserPreferences(tenantId, userId);
        const next = {
            activeStatus: typeof patch.activeStatus === "boolean" ? patch.activeStatus : current.activeStatus,
            notificationSound: typeof patch.notificationSound === "boolean"
                ? patch.notificationSound
                : current.notificationSound,
            doNotDisturb: typeof patch.doNotDisturb === "boolean" ? patch.doNotDisturb : current.doNotDisturb,
            updatedAt: new Date().toISOString(),
        };
        await writeUserSettingJson(userId, this.prefKey(tenantId), next, userId);
        hiddenPresenceCache.set(`${tenantId}:${userId}`, {
            hidden: !next.activeStatus,
            expiresAt: Date.now() + 5000,
        });
        return next;
    }
    static async getHiddenActiveStatusUsers(tenantId, candidateUserIds) {
        const hidden = new Set();
        const toFetch = [];
        const now = Date.now();
        for (const uid of candidateUserIds) {
            if (!uid)
                continue;
            const c = hiddenPresenceCache.get(`${tenantId}:${uid}`);
            if (c && c.expiresAt > now) {
                if (c.hidden)
                    hidden.add(uid);
            }
            else {
                toFetch.push(uid);
            }
        }
        if (toFetch.length > 0) {
            try {
                const db = getDb();
                if (db.setting?.findMany) {
                    const rows = await db.setting.findMany({
                        where: {
                            scope: "USER",
                            scopeId: { in: toFetch },
                            group: "chat",
                            key: this.prefKey(tenantId),
                        },
                        select: { scopeId: true, valueJson: true },
                    });
                    const seen = new Set();
                    for (const row of rows) {
                        if (!row.scopeId)
                            continue;
                        seen.add(row.scopeId);
                        const isHidden = row.valueJson?.activeStatus === false;
                        hiddenPresenceCache.set(`${tenantId}:${row.scopeId}`, {
                            hidden: isHidden,
                            expiresAt: now + 5000,
                        });
                        if (isHidden)
                            hidden.add(row.scopeId);
                    }
                    for (const uid of toFetch) {
                        if (!seen.has(uid)) {
                            hiddenPresenceCache.set(`${tenantId}:${uid}`, {
                                hidden: false,
                                expiresAt: now + 5000,
                            });
                        }
                    }
                }
            }
            catch {
                // Ignore lookup error
            }
        }
        return hidden;
    }
    /**
     * Batched lookup reading both restricted threads and blocked users in a single DB query (M-P1-25).
     */
    static async getRestrictedAndBlockedMaps(tenantId, userId) {
        if (!userId) {
            return { restrictedThreadsMap: {}, blockedUsersMap: {} };
        }
        try {
            const db = getDb();
            if (db.setting?.findMany) {
                const rKey = this.restrictKey(tenantId);
                const bKey = this.blockKey(tenantId);
                const rows = await db.setting.findMany({
                    where: {
                        scope: "USER",
                        scopeId: userId,
                        group: "chat",
                        key: { in: [rKey, bKey] },
                    },
                    select: { key: true, valueJson: true },
                });
                let restrictedThreadsMap = {};
                let blockedUsersMap = {};
                for (const row of rows) {
                    if (row.key === rKey && row.valueJson?.threads && typeof row.valueJson.threads === "object") {
                        restrictedThreadsMap = row.valueJson.threads;
                    }
                    else if (row.key === bKey && row.valueJson?.users && typeof row.valueJson.users === "object") {
                        blockedUsersMap = row.valueJson.users;
                    }
                }
                return { restrictedThreadsMap, blockedUsersMap };
            }
        }
        catch {
            // Fallback to individual reads
        }
        const [restrictedThreadsMap, blockedUsersMap] = await Promise.all([
            this.getRestrictedThreadsMap(tenantId, userId),
            this.getBlockedUsersMap(tenantId, userId),
        ]);
        return { restrictedThreadsMap, blockedUsersMap };
    }
    static async getRestrictedThreadsMap(tenantId, userId) {
        if (!userId)
            return {};
        const stored = await readUserSettingJson(userId, this.restrictKey(tenantId), {});
        return stored.threads && typeof stored.threads === "object" ? stored.threads : {};
    }
    static async setThreadRestricted(tenantId, userId, threadId, isRestricted) {
        const current = { ...(await this.getRestrictedThreadsMap(tenantId, userId)) };
        if (isRestricted) {
            current[threadId] = { restrictedAt: new Date().toISOString() };
        }
        else {
            delete current[threadId];
        }
        await writeUserSettingJson(userId, this.restrictKey(tenantId), { threads: current }, userId);
        return current;
    }
    static async getBlockedUsersMap(tenantId, userId) {
        if (!userId)
            return {};
        const stored = await readUserSettingJson(userId, this.blockKey(tenantId), {});
        return stored.users && typeof stored.users === "object" ? stored.users : {};
    }
    static async setUserBlocked(tenantId, userId, targetUserId, blocked) {
        const current = { ...(await this.getBlockedUsersMap(tenantId, userId)) };
        if (blocked) {
            current[targetUserId] = {
                targetUserId,
                blockedAt: new Date().toISOString(),
            };
        }
        else {
            delete current[targetUserId];
        }
        await writeUserSettingJson(userId, this.blockKey(tenantId), { users: current }, userId);
        return {
            isBlocked: blocked,
            blockedUserIds: Object.keys(current),
        };
    }
    static async isBlockedBetween(tenantId, userA, userB) {
        if (!userA || !userB || userA === userB) {
            return { blocked: false, blockedByA: false, blockedByB: false };
        }
        const [mapA, mapB] = await Promise.all([
            this.getBlockedUsersMap(tenantId, userA),
            this.getBlockedUsersMap(tenantId, userB),
        ]);
        const blockedByA = Boolean(mapA[userB]);
        const blockedByB = Boolean(mapB[userA]);
        return {
            blocked: blockedByA || blockedByB,
            blockedByA,
            blockedByB,
        };
    }
    static async createUserReport(params) {
        const db = getDb();
        const id = crypto_1.default.randomUUID();
        const record = {
            id,
            tenantId: params.tenantId,
            reporterId: params.reporterId,
            targetUserId: params.targetUserId,
            threadId: params.threadId || null,
            reason: params.reason || "other",
            details: params.details?.trim() || null,
            status: "open",
            createdAt: new Date().toISOString(),
        };
        if (db.setting?.create) {
            await db.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: params.tenantId,
                    group: "chat_moderation",
                    key: `report:${Date.now()}:${id.slice(0, 8)}`,
                    valueJson: record,
                    valueType: "JSON",
                    isSecret: false,
                    updatedBy: params.reporterId,
                },
            });
        }
        return record;
    }
    /**
     * Records a single deduplicated in-thread Call Event card (`eventType: "call_event"`)
     * so the conversation timeline displays missed / ended call cards cleanly.
     */
    static async recordCallTimelineEvent(params) {
        try {
            const db = getDb();
            const { tenantId, callSessionId, callerId, receiverId, status } = params;
            if (!tenantId || !callSessionId)
                return null;
            let resolvedThreadId = params.threadId || "";
            if (!resolvedThreadId && callerId && receiverId) {
                resolvedThreadId = canonicalizeDirectThreadId(callerId, receiverId);
            }
            if (!resolvedThreadId)
                return null;
            // Deduplicate by callSessionId within recent messages for this thread
            const recent = await db.chatMessage.findMany({
                where: {
                    tenantId,
                    threadId: resolvedThreadId,
                    eventType: "call_event",
                },
                orderBy: { createdAt: "desc" },
                take: 15,
            });
            const alreadyExists = recent.some((m) => m?.eventMetadata?.callSessionId === callSessionId);
            if (alreadyExists)
                return null;
            const normalizedStatus = String(status || "completed").toLowerCase();
            const callType = String(params.callType || "audio").toLowerCase() === "video" ? "video" : "audio";
            const durationSeconds = Math.max(0, Math.round(Number(params.durationSeconds) || 0));
            let summaryLabel = "Call Ended";
            if (normalizedStatus === "missed" || normalizedStatus === "timeout") {
                summaryLabel = "Missed Call";
            }
            else if (normalizedStatus === "rejected" || normalizedStatus === "declined") {
                summaryLabel = "Call Declined";
            }
            else if (normalizedStatus === "cancelled") {
                summaryLabel = "Missed Call";
            }
            const profileLookupIds = [callerId, receiverId].filter((id) => Boolean(id && id !== "system"));
            const profileMap = new Map();
            if (profileLookupIds.length > 0 && db.profile?.findMany) {
                try {
                    const profiles = await db.profile.findMany({
                        where: { tenantId, userId: { in: Array.from(new Set(profileLookupIds)) } },
                        select: { userId: true, fullName: true, avatarUrl: true },
                    });
                    for (const p of profiles) {
                        profileMap.set(p.userId, { fullName: p.fullName || null, avatarUrl: p.avatarUrl || null });
                    }
                }
                catch {
                    // Ignore profile lookup errors
                }
            }
            const callerProfile = callerId ? profileMap.get(callerId) : undefined;
            const targetProfile = receiverId ? profileMap.get(receiverId) : undefined;
            const resolvedCallerName = params.callerName || callerProfile?.fullName || "Colleague";
            const resolvedCallerAvatar = params.callerAvatar ?? callerProfile?.avatarUrl ?? null;
            const resolvedTargetName = params.targetName || targetProfile?.fullName || null;
            const resolvedTargetAvatar = params.targetAvatar ?? targetProfile?.avatarUrl ?? null;
            const senderId = callerId || "system";
            const senderName = resolvedCallerName;
            const msg = await db.chatMessage.create({
                data: {
                    tenantId,
                    threadId: resolvedThreadId,
                    senderId,
                    senderName,
                    senderAvatar: resolvedCallerAvatar,
                    content: summaryLabel,
                    isSystemEvent: true,
                    eventType: "call_event",
                    eventMetadata: {
                        callSessionId,
                        callType,
                        status: normalizedStatus,
                        durationSeconds,
                        callerId: callerId || null,
                        callerName: resolvedCallerName,
                        callerAvatar: resolvedCallerAvatar,
                        callerAvatarUrl: resolvedCallerAvatar,
                        receiverId: receiverId || null,
                        targetName: resolvedTargetName,
                        targetAvatar: resolvedTargetAvatar,
                        targetAvatarUrl: resolvedTargetAvatar,
                        label: summaryLabel,
                        timestamp: new Date().toISOString(),
                    },
                    deliveryStatus: "delivered",
                },
            });
            const explicitParticipantIds = [callerId, receiverId].filter(Boolean);
            const { ChatService } = await Promise.resolve().then(() => __importStar(require("./chat.service.js"))).catch(() => Promise.resolve().then(() => __importStar(require("./chat.service"))));
            await ChatService.emitToAuthorizedThread({
                tenantId,
                threadId: resolvedThreadId,
                event: "chat:message",
                payload: { threadId: resolvedThreadId, message: msg },
                participantUserIds: explicitParticipantIds.length > 0 ? explicitParticipantIds : undefined,
            }).catch(() => { });
            return msg;
        }
        catch (err) {
            console.warn("[ChatPreferencesService] recordCallTimelineEvent warning:", err?.message);
            return null;
        }
    }
}
exports.ChatPreferencesService = ChatPreferencesService;
