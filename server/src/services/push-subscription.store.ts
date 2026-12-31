import crypto from "crypto";
import { prisma, rawPrisma } from "../prisma";
import { PushSubscriptionData } from "./vapid.service";

export interface StoredPushSubscription {
  id: string;
  tenantId: string;
  userId: string;
  deviceId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
  platform?: string;
  sessionTokenId?: string;
  createdAt: string;
  lastSeenAt: string;
  lastUsedAt?: string;
  revokedAt?: string | null;
  status: "active" | "inactive" | "expired" | "revoked";
}

// In-memory cache & fallback directory for instant lookup and hermetic offline testing
const inMemorySubscriptions = new Map<string, StoredPushSubscription[]>();
const lastDbSyncByUser = new Map<string, number>();

function getEndpointHash(endpoint: string): string {
  return crypto.createHash("sha256").update(endpoint).digest("hex").slice(0, 32);
}

export class PushSubscriptionStore {
  /**
   * Saves or updates a device-level Web Push subscription for a user within a verified tenant.
   * Explicitly associates deviceId, platform, and session ownership.
   */
  public static async saveSubscription(params: {
    tenantId: string;
    userId: string;
    subscription: PushSubscriptionData;
    userAgent?: string;
    deviceId?: string;
    platform?: string;
    sessionTokenId?: string;
  }): Promise<StoredPushSubscription> {
    const { tenantId, userId, subscription, userAgent, deviceId, platform, sessionTokenId } = params;
    const endpointHash = getEndpointHash(subscription.endpoint);
    const resolvedDeviceId = deviceId || `dev_${endpointHash.slice(0, 16)}`;
    const subId = `sub_${endpointHash}`;

    const record: StoredPushSubscription = {
      id: subId,
      tenantId,
      userId,
      deviceId: resolvedDeviceId,
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      userAgent: userAgent || "Unknown Browser",
      platform: platform || "web",
      sessionTokenId,
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      lastUsedAt: new Date().toISOString(),
      revokedAt: null,
      status: "active",
    };

    // 1. P0-NOTIF-007: Evict this browser push endpoint from ALL users in-memory so shared browsers never leak across accounts
    for (const [uid, list] of inMemorySubscriptions.entries()) {
      if (uid === userId) continue;
      const cleaned = list.filter((s) => s.endpoint !== subscription.endpoint);
      if (cleaned.length !== list.length) {
        inMemorySubscriptions.set(uid, cleaned);
      }
    }

    const userSubs = inMemorySubscriptions.get(userId) || [];
    const filtered = userSubs.filter(
      (s) => s.endpoint !== subscription.endpoint && s.deviceId !== resolvedDeviceId
    );
    filtered.push(record);
    inMemorySubscriptions.set(userId, filtered);
    lastDbSyncByUser.set(userId, Date.now());

    // 2. Persist to Setting table (USER scope) if database is accessible
    try {
      const db = rawPrisma || prisma;
      const key = `push_sub_${endpointHash}`;

      // P0-NOTIF-007: Evict ANY existing Setting row for this endpoint hash across ALL users BEFORE upserting!
      await db.setting.deleteMany({
        where: {
          scope: "USER",
          group: "web_push",
          key,
        },
      });

      await db.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "USER",
            scopeId: userId,
            key,
          },
        },
        create: {
          scope: "USER",
          scopeId: userId,
          group: "web_push",
          key,
          valueJson: record as any,
          valueType: "JSON",
          isSecret: false,
        },
        update: {
          valueJson: record as any,
          updatedAt: new Date(),
        },
      });
    } catch (err: any) {
      console.warn(`[PushSubscriptionStore] DB persistence skipped (${err.message}). Cached in-memory.`);
    }

    return record;
  }

  /**
   * Retrieves all currently active and non-revoked subscriptions for a user, verifying tenant isolation.
   * Always reconciles with PostgreSQL on serverless warm instances (2s cache) so newly added mobile devices are never missed.
   */
  public static async getActiveSubscriptions(tenantId: string, userId: string): Promise<StoredPushSubscription[]> {
    const now = Date.now();
    const lastSync = lastDbSyncByUser.get(userId) || 0;
    let userSubs = inMemorySubscriptions.get(userId) || [];

    if (userSubs.length === 0 || now - lastSync > 2000) {
      try {
        const db = rawPrisma || prisma;
        const rows = await db.setting.findMany({
          where: {
            scope: "USER",
            scopeId: userId,
            group: "web_push",
          },
        });

        // P0-NOTIF-007: DB is authoritative on refresh — replace in-memory cache (never union stale revoked subscriptions!)
        const byEndpoint = new Map<string, StoredPushSubscription>();
        for (const row of rows) {
          if (row.valueJson && typeof row.valueJson === "object") {
            const item = row.valueJson as any as StoredPushSubscription;
            if (item.endpoint && item.status === "active" && !item.revokedAt) {
              byEndpoint.set(item.endpoint, item);
            }
          }
        }
        userSubs = Array.from(byEndpoint.values());
        inMemorySubscriptions.set(userId, userSubs);
        lastDbSyncByUser.set(userId, now);
      } catch {
        userSubs = inMemorySubscriptions.get(userId) || [];
      }
    }

    // Strict tenant matching & status filter: only 'active' devices eligible for push
    return (userSubs || []).filter(
      (s) => s.tenantId === tenantId && s.status === "active" && !s.revokedAt
    );
  }

  /**
   * Device-Specific Revocation (Called on device logout).
   * Revokes ONLY the specified device/endpoint for this user.
   * Other active devices of the user remain authenticated and eligible for incoming calls.
   */
  public static async revokeDeviceSubscription(
    tenantId: string,
    userId: string,
    deviceIdOrEndpoint: string
  ): Promise<boolean> {
    const userSubs = inMemorySubscriptions.get(userId) || [];
    let modified = false;

    const updated = userSubs.map((s) => {
      if (
        s.tenantId === tenantId &&
        (s.endpoint === deviceIdOrEndpoint || s.deviceId === deviceIdOrEndpoint)
      ) {
        modified = true;
        return {
          ...s,
          status: "revoked" as const,
          revokedAt: new Date().toISOString(),
        };
      }
      return s;
    });

    inMemorySubscriptions.set(userId, updated);

    try {
      const db = rawPrisma || prisma;
      const existingRows = await db.setting.findMany({
        where: {
          scope: "USER",
          scopeId: userId,
          group: "web_push",
        },
      });

      const keysToDelete = new Set<string>();
      for (const row of existingRows) {
        if (row.valueJson && typeof row.valueJson === "object") {
          const item = row.valueJson as any;
          if (
            (!item.tenantId || item.tenantId === tenantId) &&
            (item.deviceId === deviceIdOrEndpoint || item.endpoint === deviceIdOrEndpoint)
          ) {
            keysToDelete.add(row.key);
            modified = true;
          }
        }
      }

      const endpointHash = getEndpointHash(deviceIdOrEndpoint);
      keysToDelete.add(`push_sub_${endpointHash}`);

      await db.setting.deleteMany({
        where: {
          scope: "USER",
          scopeId: userId,
          key: { in: Array.from(keysToDelete) },
        },
      });
    } catch {}

    return modified;
  }

  /**
   * Marks a subscription as expired after gateway HTTP 404/410.
   */
  public static async markExpired(userId: string, endpoint: string): Promise<void> {
    const userSubs = inMemorySubscriptions.get(userId) || [];
    const updated = userSubs.map((s) =>
      s.endpoint === endpoint
        ? { ...s, status: "expired" as const, revokedAt: new Date().toISOString() }
        : s
    );
    inMemorySubscriptions.set(userId, updated);

    try {
      const db = rawPrisma || prisma;
      const endpointHash = getEndpointHash(endpoint);
      const key = `push_sub_${endpointHash}`;

      await db.setting.deleteMany({
        where: {
          scope: "USER",
          scopeId: userId,
          key,
        },
      });
    } catch {}
  }

  /**
   * Removes all subscriptions for a specific user and endpoint.
   */
  public static async removeSubscription(tenantId: string, userId: string, endpoint: string): Promise<boolean> {
    return this.revokeDeviceSubscription(tenantId, userId, endpoint);
  }

  public static async unsubscribe(userId: string, endpoint: string): Promise<boolean> {
    const userSubs = inMemorySubscriptions.get(userId) || [];
    const remaining = userSubs.filter((s) => s.endpoint !== endpoint);
    inMemorySubscriptions.set(userId, remaining);

    try {
      const db = rawPrisma || prisma;
      const endpointHash = getEndpointHash(endpoint);
      const key = `push_sub_${endpointHash}`;

      await db.setting.deleteMany({
        where: {
          scope: "USER",
          scopeId: userId,
          key,
        },
      });
      return true;
    } catch {
      return true;
    }
  }

  /**
   * For testing & maintenance: clears in-memory state.
   */
  public static clearMemoryCache(): void {
    inMemorySubscriptions.clear();
    lastDbSyncByUser.clear();
  }
}
