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

const SESSION_EXPIRY_DAYS = 30;
const REFRESH_TOKEN_BYTES = 48;

export function generateSecureRefreshToken(): string {
  return crypto.randomBytes(REFRESH_TOKEN_BYTES).toString("hex");
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export interface CreateSessionOptions {
  userId: string;
  tenantId?: string | null;
  ipAddress?: string;
  userAgent?: string;
}

export async function createDeviceSession(options: CreateSessionOptions): Promise<{
  sessionId: string;
  refreshToken: string;
}> {
  const { userId, tenantId, ipAddress, userAgent } = options;
  const { browser_name, os_name, device_type } = parseUserAgent(userAgent);

  const refreshToken = generateSecureRefreshToken();
  const refreshTokenHash = hashRefreshToken(refreshToken);

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_EXPIRY_DAYS);

  const session = await prisma.deviceSession.create({
    data: {
      userId,
      tenantId: tenantId || null,
      deviceType: device_type,
      browser: browser_name,
      operatingSystem: os_name,
      ipAddress: ipAddress || null,
      userAgent: userAgent || null,
      refreshTokenHash,
      lastActiveAt: new Date(),
      expiresAt,
      revoked: false,
    },
  });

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
    return null;
  }

  const newToken = generateSecureRefreshToken();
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
  return true;
}

export async function revokeAllSessions(userId: string, tenantId?: string): Promise<number> {
  try {
    const result = await prisma.deviceSession.updateMany({
      where: {
        userId,
        ...(tenantId ? { tenantId } : {}),
        revoked: false,
      },
      data: { revoked: true, revokedAt: new Date() },
    });
    return result.count;
  } catch (err: any) {
    console.warn("[DeviceSession] revokeAllSessions fallback:", err?.message);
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
