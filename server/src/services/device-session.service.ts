/**
 * MASTERHRMS — Device Session Service
 *
 * Provides secure per-device session management:
 * - Session creation on login
 * - Refresh token hashing and rotation
 * - Concurrency-safe atomic token exchange
 * - Reuse attack detection and session invalidation
 * - Individual device logout
 * - Logout from all devices
 * - Session listing for security UI
 */

import crypto from "crypto";
import { rawPrisma as prisma } from "../prisma";
import { parseUserAgent } from "./login-history.service";
import { revokeTokenInSecurityCache } from "../lib/security-cache";
import { AuditService } from "./audit.service";

const REVOCATION_CACHE_TTL_SECONDS = 24 * 60 * 60;

export const SESSION_EXPIRY_DAYS = 30;
export const EPHEMERAL_SESSION_EXPIRY_DAYS = 1;
const REFRESH_TOKEN_BYTES = 48;

export function generateSecureRefreshToken(): string {
  return crypto.randomBytes(REFRESH_TOKEN_BYTES).toString("hex");
}

export function formatRefreshToken(sessionId: string, rawSecret: string): string {
  return `${sessionId}.${rawSecret}`;
}

/**
 * P1-SESS-001: Extracts embedded sessionId from formatted `${sessionId}.${rawSecret}` refresh tokens.
 * Returns null for legacy 96-hex tokens without a dot so callers fall back cleanly.
 */
export function parseSessionIdFromRefreshToken(rawToken: string | null | undefined): string | null {
  if (typeof rawToken !== "string") return null;
  const trimmed = rawToken.trim();
  const dotIdx = trimmed.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== trimmed.lastIndexOf(".")) return null;
  const candidateId = trimmed.slice(0, dotIdx);
  const secretPart = trimmed.slice(dotIdx + 1);
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(candidateId)) return null;
  if (secretPart.length < 16) return null;
  return candidateId;
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export interface CreateSessionOptions {
  userId: string;
  tenantId?: string | null;
  ipAddress?: string;
  userAgent?: string;
  /** FIX-082: When false, binds DeviceSession expiry to 1 day (24h) matching session-scoped cookie. */
  rememberMe?: boolean;
  /** Optional tenant Zero-Trust / guardrail session timeout cap in minutes (15..1440). */
  sessionTimeoutMinutes?: number;
}

export async function createDeviceSession(options: CreateSessionOptions): Promise<{
  sessionId: string;
  refreshToken: string;
}> {
  const { userId, tenantId, ipAddress, userAgent, rememberMe = true, sessionTimeoutMinutes } = options;
  const { browser_name, os_name, device_type } = parseUserAgent(userAgent);

  const rawSecret = generateSecureRefreshToken();
  const placeholderHash = hashRefreshToken(rawSecret);

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + (rememberMe ? SESSION_EXPIRY_DAYS : EPHEMERAL_SESSION_EXPIRY_DAYS));

  if (typeof sessionTimeoutMinutes === "number" && Number.isFinite(sessionTimeoutMinutes) && sessionTimeoutMinutes > 0) {
    const cappedMs = Math.max(15, Math.min(43200, Math.round(sessionTimeoutMinutes))) * 60 * 1000;
    const policyExpiry = new Date(Date.now() + cappedMs);
    if (policyExpiry.getTime() < expiresAt.getTime()) {
      expiresAt.setTime(policyExpiry.getTime());
    }
  }

  const session = await prisma.deviceSession.create({
    data: {
      userId,
      tenantId: tenantId || null,
      deviceType: device_type,
      browser: browser_name,
      operatingSystem: os_name,
      ipAddress: ipAddress || null,
      userAgent: userAgent || null,
      refreshTokenHash: placeholderHash,
      lastActiveAt: new Date(),
      expiresAt,
      revoked: false,
    },
  });

  // P1-SESS-001: Embed sessionId into newly generated refresh tokens (`${sessionId}.${rawSecret}`)
  // and persist the hash of the full formatted token so cookie-only refreshes always run reuse detection.
  const refreshToken = formatRefreshToken(session.id, rawSecret);
  const refreshTokenHash = hashRefreshToken(refreshToken);
  if (typeof (prisma as any)?.deviceSession?.update === "function") {
    await prisma.deviceSession.update({
      where: { id: session.id },
      data: { refreshTokenHash },
    });
  }

  return { sessionId: session.id, refreshToken };
}

export async function rotateRefreshToken(
  sessionId: string,
  currentTokenHash: string
): Promise<{ refreshToken: string; session: any } | null> {
  const session = await prisma.deviceSession.findUnique({
    where: { id: sessionId },
    include: {
      user: {
        include: {
          profile: true,
          roles: true,
          workspaceRoleAssignments: true,
        },
      },
    },
  });

  if (!session || session.revoked || !session.refreshTokenHash) return null;
  if (session.expiresAt && session.expiresAt < new Date()) return null;

  // Reuse attack detection — hash mismatch means token was already rotated or compromised
  if (session.refreshTokenHash !== currentTokenHash) {
    // Revoke session immediately to protect against token theft
    await prisma.deviceSession.update({
      where: { id: sessionId },
      data: { revoked: true, revokedAt: new Date() },
    });
    await revokeTokenInSecurityCache(sessionId, REVOCATION_CACHE_TTL_SECONDS, session.tenantId || undefined);
    if (typeof (AuditService as any)?.logSecurityEvent === "function") {
      void (AuditService as any)
        .logSecurityEvent({
          tenantId: session.tenantId || null,
          actorId: session.userId,
          actorEmail: session.user?.email || null,
          action: "REFRESH_TOKEN_REUSE_DETECTED",
          category: "session",
          outcome: "DENIED",
          severity: "critical",
          entityType: "DeviceSession",
          entityId: sessionId,
          ipAddress: session.ipAddress || null,
          userAgent: session.userAgent || null,
          metadata: { reason: "token_hash_mismatch", sessionRevoked: true },
        })
        .catch(() => {});
    }
    return null;
  }

  const newRawSecret = generateSecureRefreshToken();
  const newToken = formatRefreshToken(sessionId, newRawSecret);
  const newHash = hashRefreshToken(newToken);

  // Concurrency-safe atomic rotation:
  // Using updateMany with where matching both id AND refreshTokenHash ensures that
  // if two concurrent refresh requests arrive with the same hash, exactly ONE succeeds.
  const updateResult = await prisma.deviceSession.updateMany({
    where: {
      id: sessionId,
      refreshTokenHash: currentTokenHash,
      revoked: false,
    },
    data: {
      refreshTokenHash: newHash,
      lastActiveAt: new Date(),
    },
  });

  if (updateResult.count === 0) {
    // Another concurrent request rotated the token or revoked the session in that microsecond
    await prisma.deviceSession.update({
      where: { id: sessionId },
      data: { revoked: true, revokedAt: new Date() },
    }).catch(() => {});
    await revokeTokenInSecurityCache(sessionId, REVOCATION_CACHE_TTL_SECONDS, session.tenantId || undefined);
    if (typeof (AuditService as any)?.logSecurityEvent === "function") {
      void (AuditService as any)
        .logSecurityEvent({
          tenantId: session.tenantId || null,
          actorId: session.userId,
          actorEmail: session.user?.email || null,
          action: "REFRESH_TOKEN_REUSE_DETECTED",
          category: "session",
          outcome: "DENIED",
          severity: "critical",
          entityType: "DeviceSession",
          entityId: sessionId,
          ipAddress: session.ipAddress || null,
          userAgent: session.userAgent || null,
          metadata: { reason: "concurrent_rotation_race", sessionRevoked: true },
        })
        .catch(() => {});
    }
    return null;
  }

  return { refreshToken: newToken, session };
}

export async function rotateRefreshTokenByHash(
  currentTokenHash: string,
  optionalSessionId?: string
): Promise<{ refreshToken: string; session: any } | null> {
  if (optionalSessionId) {
    return rotateRefreshToken(optionalSessionId, currentTokenHash);
  }
  const session = await prisma.deviceSession.findFirst({
    where: {
      refreshTokenHash: currentTokenHash,
      revoked: false,
    },
    select: { id: true },
  });
  if (!session) return null;
  return rotateRefreshToken(session.id, currentTokenHash);
}

export async function revokeSession(sessionId: string, userId: string): Promise<boolean> {
  const session = await prisma.deviceSession.findUnique({ where: { id: sessionId } });
  if (!session || session.userId !== userId) return false;

  await prisma.deviceSession.update({
    where: { id: sessionId },
    data: { revoked: true, revokedAt: new Date() },
  });
  await revokeTokenInSecurityCache(sessionId, REVOCATION_CACHE_TTL_SECONDS, session.tenantId || undefined);
  return true;
}

export async function revokeAllSessions(
  userId: string,
  tenantId?: string,
  options?: { excludeSessionId?: string; dbClient?: any }
): Promise<number> {
  try {
    const db = options?.dbClient || prisma;
    const where: any = {
      userId,
      ...(tenantId ? { tenantId } : {}),
      ...(options?.excludeSessionId ? { id: { not: options.excludeSessionId } } : {}),
      revoked: false,
    };
    const active =
      typeof db?.deviceSession?.findMany === "function"
        ? await db.deviceSession
            .findMany({
              where,
              select: { id: true, tenantId: true },
            })
            .catch(() => [])
        : [];
    const result = await db.deviceSession.updateMany({
      where,
      data: { revoked: true, revokedAt: new Date() },
    });
    await Promise.all(
      (active || []).map((s: any) =>
        revokeTokenInSecurityCache(s.id, REVOCATION_CACHE_TTL_SECONDS, s.tenantId || tenantId || undefined)
      )
    );
    return result.count;
  } catch (err: any) {
    console.warn("[DeviceSession] revokeAllSessions fallback:", err?.message);
    return 0;
  }
}

export async function revokeAllTenantSessions(
  tenantId: string,
  options?: { excludeUserIds?: string[]; dbClient?: any }
): Promise<number> {
  if (!tenantId) return 0;
  try {
    const db = options?.dbClient || prisma;
    const excludeUserIds = Array.isArray(options?.excludeUserIds)
      ? options!.excludeUserIds.filter(Boolean)
      : [];
    const where: any = {
      tenantId,
      revoked: false,
      ...(excludeUserIds.length > 0 ? { userId: { notIn: excludeUserIds } } : {}),
    };
    const active =
      typeof db?.deviceSession?.findMany === "function"
        ? await db.deviceSession
            .findMany({
              where,
              select: { id: true, tenantId: true },
            })
            .catch(() => [])
        : [];
    const result = await db.deviceSession.updateMany({
      where,
      data: { revoked: true, revokedAt: new Date() },
    });
    await Promise.all(
      (active || []).map((s: any) =>
        revokeTokenInSecurityCache(s.id, REVOCATION_CACHE_TTL_SECONDS, s.tenantId || tenantId)
      )
    );
    return result.count;
  } catch (err: any) {
    console.warn("[DeviceSession] revokeAllTenantSessions fallback:", err?.message);
    return 0;
  }
}

export async function getActiveSessions(userId: string, tenantId?: string) {
  return prisma.deviceSession.findMany({
    where: {
      userId,
      ...(tenantId ? { tenantId } : {}),
      revoked: false,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    orderBy: { lastActiveAt: "desc" },
    select: {
      id: true,
      deviceType: true,
      browser: true,
      operatingSystem: true,
      ipAddress: true,
      country: true,
      city: true,
      createdAt: true,
      lastActiveAt: true,
      expiresAt: true,
      // Never expose refreshTokenHash
    },
  });
}

const TOUCH_THROTTLE_MS = 60_000;
const lastTouchedMap = new Map<string, number>();

export async function touchSession(sessionId: string): Promise<void> {
  const now = Date.now();
  const prev = lastTouchedMap.get(sessionId);
  if (prev && now - prev < TOUCH_THROTTLE_MS) {
    return;
  }
  if (lastTouchedMap.size > 2000) {
    for (const [k, ts] of lastTouchedMap) {
      if (now - ts >= TOUCH_THROTTLE_MS) lastTouchedMap.delete(k);
    }
  }
  lastTouchedMap.set(sessionId, now);

  await prisma.deviceSession.updateMany({
    where: { id: sessionId, revoked: false },
    data: { lastActiveAt: new Date(now) },
  }).catch(() => {});
}
