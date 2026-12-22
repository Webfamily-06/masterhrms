import crypto from "crypto";
import { rawPrisma, prisma } from "../prisma";

function canonicalizeDirectThreadId(userIdA: string, userIdB: string): string {
  return `direct_${[String(userIdA).trim(), String(userIdB).trim()].sort().join("_")}`;
}

export interface UserChatPreferences {
  activeStatus: boolean;
  notificationSound: boolean;
  doNotDisturb: boolean;
  updatedAt?: string;
}

export interface BlockedUserEntry {
  targetUserId: string;
  blockedAt: string;
}

export interface ChatUserReportRecord {
  id: string;
  tenantId: string;
  reporterId: string;
  targetUserId: string;
  threadId?: string | null;
  reason: string;
  details?: string | null;
  status: "open" | "reviewed";
  createdAt: string;
}

const DEFAULT_PREFS: UserChatPreferences = {
  activeStatus: true,
  notificationSound: true,
  doNotDisturb: false,
};

// Short-lived cache for hidden-presence lookup inside presence polling
const hiddenPresenceCache = new Map<string, { hidden: boolean; expiresAt: number }>();

function getDb(): any {
  return rawPrisma || prisma;
}

async function readUserSettingJson<T>(
  userId: string,
  key: string,
  fallback: T
): Promise<T> {
  try {
    const db = getDb();
    if (!db.setting?.findFirst) return fallback;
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
      return row.valueJson as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

async function writeUserSettingJson(
  userId: string,
  key: string,
  valueJson: any,
  updatedBy?: string
): Promise<void> {
  const db = getDb();
  if (!db.setting?.findFirst) return;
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
  } else {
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

export class ChatPreferencesService {
  private static prefKey(tenantId: string) {
    return `chat_prefs:${tenantId}`;
  }

  private static restrictKey(tenantId: string) {
    return `chat_restricted:${tenantId}`;
  }

  private static blockKey(tenantId: string) {
    return `chat_blocked:${tenantId}`;
  }

  public static async getUserPreferences(
    tenantId: string,
    userId: string
  ): Promise<UserChatPreferences> {
    if (!userId) return { ...DEFAULT_PREFS };
    const stored = await readUserSettingJson<Partial<UserChatPreferences>>(
      userId,
      this.prefKey(tenantId),
      {}
    );
    const merged: UserChatPreferences = {
      activeStatus: typeof stored.activeStatus === "boolean" ? stored.activeStatus : true,
      notificationSound:
        typeof stored.notificationSound === "boolean" ? stored.notificationSound : true,
      doNotDisturb: typeof stored.doNotDisturb === "boolean" ? stored.doNotDisturb : false,
      updatedAt: stored.updatedAt,
    };
    hiddenPresenceCache.set(`${tenantId}:${userId}`, {
      hidden: !merged.activeStatus,
      expiresAt: Date.now() + 5000,
    });
    return merged;
  }

  public static async updateUserPreferences(
    tenantId: string,
    userId: string,
    patch: Partial<UserChatPreferences>
  ): Promise<UserChatPreferences> {
    const current = await this.getUserPreferences(tenantId, userId);
    const next: UserChatPreferences = {
      activeStatus:
        typeof patch.activeStatus === "boolean" ? patch.activeStatus : current.activeStatus,
      notificationSound:
        typeof patch.notificationSound === "boolean"
          ? patch.notificationSound
          : current.notificationSound,
      doNotDisturb:
        typeof patch.doNotDisturb === "boolean" ? patch.doNotDisturb : current.doNotDisturb,
      updatedAt: new Date().toISOString(),
    };
    await writeUserSettingJson(userId, this.prefKey(tenantId), next, userId);
    hiddenPresenceCache.set(`${tenantId}:${userId}`, {
      hidden: !next.activeStatus,
      expiresAt: Date.now() + 5000,
    });
    return next;
  }

  public static async getHiddenActiveStatusUsers(
    tenantId: string,
    candidateUserIds: string[]
  ): Promise<Set<string>> {
    const hidden = new Set<string>();
    const toFetch: string[] = [];
    const now = Date.now();

    for (const uid of candidateUserIds) {
      if (!uid) continue;
      const c = hiddenPresenceCache.get(`${tenantId}:${uid}`);
      if (c && c.expiresAt > now) {
        if (c.hidden) hidden.add(uid);
      } else {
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
          const seen = new Set<string>();
          for (const row of rows) {
            if (!row.scopeId) continue;
            seen.add(row.scopeId);
            const isHidden = row.valueJson?.activeStatus === false;
            hiddenPresenceCache.set(`${tenantId}:${row.scopeId}`, {
              hidden: isHidden,
              expiresAt: now + 5000,
            });
            if (isHidden) hidden.add(row.scopeId);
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
      } catch {
        // Ignore lookup error
      }
    }

    return hidden;
  }

  /**
   * Batched lookup reading both restricted threads and blocked users in a single DB query (M-P1-25).
   */
  public static async getRestrictedAndBlockedMaps(
    tenantId: string,
    userId: string
  ): Promise<{
    restrictedThreadsMap: Record<string, { restrictedAt: string }>;
    blockedUsersMap: Record<string, BlockedUserEntry>;
  }> {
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
        let restrictedThreadsMap: Record<string, { restrictedAt: string }> = {};
        let blockedUsersMap: Record<string, BlockedUserEntry> = {};
        for (const row of rows) {
          if (row.key === rKey && row.valueJson?.threads && typeof row.valueJson.threads === "object") {
            restrictedThreadsMap = row.valueJson.threads;
          } else if (row.key === bKey && row.valueJson?.users && typeof row.valueJson.users === "object") {
            blockedUsersMap = row.valueJson.users;
          }
        }
        return { restrictedThreadsMap, blockedUsersMap };
      }
    } catch {
      // Fallback to individual reads
    }
    const [restrictedThreadsMap, blockedUsersMap] = await Promise.all([
      this.getRestrictedThreadsMap(tenantId, userId),
      this.getBlockedUsersMap(tenantId, userId),
    ]);
    return { restrictedThreadsMap, blockedUsersMap };
  }

  public static async getRestrictedThreadsMap(
    tenantId: string,
    userId: string
  ): Promise<Record<string, { restrictedAt: string }>> {
    if (!userId) return {};
    const stored = await readUserSettingJson<{ threads?: Record<string, { restrictedAt: string }> }>(
      userId,
      this.restrictKey(tenantId),
      {}
    );
    return stored.threads && typeof stored.threads === "object" ? stored.threads : {};
  }

  public static async setThreadRestricted(
    tenantId: string,
    userId: string,
    threadId: string,
    isRestricted: boolean
  ): Promise<Record<string, { restrictedAt: string }>> {
    const current = { ...(await this.getRestrictedThreadsMap(tenantId, userId)) };
    if (isRestricted) {
      current[threadId] = { restrictedAt: new Date().toISOString() };
    } else {
      delete current[threadId];
    }
    await writeUserSettingJson(userId, this.restrictKey(tenantId), { threads: current }, userId);
    return current;
  }

  public static async getBlockedUsersMap(
    tenantId: string,
    userId: string
  ): Promise<Record<string, BlockedUserEntry>> {
    if (!userId) return {};
    const stored = await readUserSettingJson<{ users?: Record<string, BlockedUserEntry> }>(
      userId,
      this.blockKey(tenantId),
      {}
    );
    return stored.users && typeof stored.users === "object" ? stored.users : {};
  }

  public static async setUserBlocked(
    tenantId: string,
    userId: string,
    targetUserId: string,
    blocked: boolean
  ): Promise<{ isBlocked: boolean; blockedUserIds: string[] }> {
    const current = { ...(await this.getBlockedUsersMap(tenantId, userId)) };
    if (blocked) {
      current[targetUserId] = {
        targetUserId,
        blockedAt: new Date().toISOString(),
      };
    } else {
      delete current[targetUserId];
    }
    await writeUserSettingJson(userId, this.blockKey(tenantId), { users: current }, userId);
    return {
      isBlocked: blocked,
      blockedUserIds: Object.keys(current),
    };
  }

  public static async isBlockedBetween(
    tenantId: string,
    userA: string,
    userB: string
  ): Promise<{ blocked: boolean; blockedByA: boolean; blockedByB: boolean }> {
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

  public static async createUserReport(params: {
    tenantId: string;
    reporterId: string;
    targetUserId: string;
    threadId?: string | null;
    reason: string;
    details?: string | null;
  }): Promise<ChatUserReportRecord> {
    const db = getDb();
    const id = crypto.randomUUID();
    const record: ChatUserReportRecord = {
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
  public static async recordCallTimelineEvent(params: {
    tenantId: string;
    callSessionId: string;
    threadId?: string | null;
    callerId?: string | null;
    callerName?: string | null;
    callerAvatar?: string | null;
    receiverId?: string | null;
    targetName?: string | null;
    targetAvatar?: string | null;
    callType?: string;
    status: "completed" | "missed" | "rejected" | "cancelled" | string;
    durationSeconds?: number;
  }): Promise<any | null> {
    try {
      const db = getDb();
      const { tenantId, callSessionId, callerId, receiverId, status } = params;
      if (!tenantId || !callSessionId) return null;

      let resolvedThreadId = params.threadId || "";
      if (!resolvedThreadId && callerId && receiverId) {
        resolvedThreadId = canonicalizeDirectThreadId(callerId, receiverId);
      }
      if (!resolvedThreadId) return null;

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
      const alreadyExists = recent.some(
        (m: any) => m?.eventMetadata?.callSessionId === callSessionId
      );
      if (alreadyExists) return null;

      const normalizedStatus = String(status || "completed").toLowerCase();
      const callType = String(params.callType || "audio").toLowerCase() === "video" ? "video" : "audio";
      const durationSeconds = Math.max(0, Math.round(Number(params.durationSeconds) || 0));

      let summaryLabel = "Call Ended";
      if (normalizedStatus === "missed" || normalizedStatus === "timeout") {
        summaryLabel = "Missed Call";
      } else if (normalizedStatus === "rejected" || normalizedStatus === "declined") {
        summaryLabel = "Call Declined";
      } else if (normalizedStatus === "cancelled") {
        summaryLabel = "Missed Call";
      }

      const profileLookupIds = [callerId, receiverId].filter(
        (id): id is string => Boolean(id && id !== "system")
      );
      const profileMap = new Map<string, { fullName: string | null; avatarUrl: string | null }>();
      if (profileLookupIds.length > 0 && db.profile?.findMany) {
        try {
          const profiles = await db.profile.findMany({
            where: { tenantId, userId: { in: Array.from(new Set(profileLookupIds)) } },
            select: { userId: true, fullName: true, avatarUrl: true },
          });
          for (const p of profiles) {
            profileMap.set(p.userId, { fullName: p.fullName || null, avatarUrl: p.avatarUrl || null });
          }
        } catch {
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

      const explicitParticipantIds = [callerId, receiverId].filter(Boolean) as string[];
      const { ChatService } = await import("./chat.service.js").catch(() => import("./chat.service"));
      await ChatService.emitToAuthorizedThread({
        tenantId,
        threadId: resolvedThreadId,
        event: "chat:message",
        payload: { threadId: resolvedThreadId, message: msg },
        participantUserIds: explicitParticipantIds.length > 0 ? explicitParticipantIds : undefined,
      }).catch(() => {});

      return msg;
    } catch (err: any) {
      console.warn("[ChatPreferencesService] recordCallTimelineEvent warning:", err?.message);
      return null;
    }
  }
}
