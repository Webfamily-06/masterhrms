import { Response, NextFunction } from "express";
import { AuthRequest } from "./auth";
import { IdempotencyService } from "../services/idempotency.service";
import { logger } from "../lib/logger";
import { extractRequestAuthToken } from "../lib/auth-cookies";
import { verifyToken } from "../lib/jwt";
import { isTokenRevokedInSecurityCache, revokeTokenInSecurityCache } from "../lib/security-cache";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const FORBIDDEN_FALLBACK_SCOPES = new Set(["", "default", "anonymous"]);

function isValidIdentitySegment(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && !FORBIDDEN_FALLBACK_SCOPES.has(trimmed.toLowerCase());
}

/**
 * Cryptographically resolves verified `(tenantId, userId)` for pre-auth idempotency mounts.
 * Returns `null` for unauthenticated, invalid, revoked, expired, or unscoped requests so
 * `enforceIdempotency` fails closed (never reads/replays/locks) and lets `requireAuth` return 401.
 */
async function resolveVerifiedIdempotencyIdentity(
  req: AuthRequest
): Promise<{ tenantId: string; userId: string } | null> {
  // 1. Fast path when route-level requireAuth already populated req.user
  if (req.user) {
    const tenantId = req.user.tenantId || req.tenantId;
    const userId = (req.user as any).userId || (req.user as any).id;
    if (isValidIdentitySegment(tenantId) && isValidIdentitySegment(userId)) {
      return { tenantId: tenantId.trim(), userId: userId.trim() };
    }
    return null;
  }

  // 2. Pre-auth path: cryptographically verify Bearer/Cookie JWT + active DeviceSession
  const token = extractRequestAuthToken(req);
  if (!token) {
    return null;
  }

  let decoded: ReturnType<typeof verifyToken>;
  try {
    decoded = verifyToken(token);
  } catch {
    return null;
  }

  if (!decoded || (decoded as any).mfaPending) {
    return null;
  }

  const userId = decoded.userId || (decoded as any).id;
  const tenantId = decoded.tenantId;
  const sessionId = decoded.sessionId;

  if (
    !isValidIdentitySegment(tenantId) ||
    !isValidIdentitySegment(userId) ||
    typeof sessionId !== "string" ||
    !sessionId.trim()
  ) {
    return null;
  }

  // Fail closed on revoked tokens in security cache
  try {
    if (await isTokenRevokedInSecurityCache(sessionId, tenantId)) {
      return null;
    }

    const db = rawPrisma || proxiedPrisma;
    if (!db || typeof (db as any)?.deviceSession?.findUnique !== "function") {
      return null;
    }

    const session = await db.deviceSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        tenantId: true,
        revoked: true,
        expiresAt: true,
      },
    });

    if (!session) {
      return null;
    }
    if (session.revoked) {
      void revokeTokenInSecurityCache(session.id, 3600, session.tenantId).catch(() => {});
      return null;
    }
    if (session.expiresAt && session.expiresAt < new Date()) {
      return null;
    }
    if (session.userId !== userId) {
      return null;
    }
    if (session.tenantId && session.tenantId !== tenantId) {
      return null;
    }
  } catch {
    // Fail closed if session verification cannot complete
    return null;
  }

  return { tenantId: tenantId.trim(), userId: userId.trim() };
}

/**
 * Express middleware to enforce atomic, multi-instance PostgreSQL idempotency (CHK-07.01 – CHK-07.05).
 * Evaluates `Idempotency-Key` / `X-Idempotency-Key` header strictly on mutating HTTP methods
 * scoped to cryptographically verified `(tenantId, userId, route, key)`.
 */
export async function enforceIdempotency(req: AuthRequest, res: Response, next: NextFunction) {
  const method = String(req.method || "GET").toUpperCase();
  if (!MUTATING_METHODS.has(method)) {
    return next();
  }

  const idempotencyKey =
    (req.headers["idempotency-key"] as string) ||
    (req.headers["x-idempotency-key"] as string) ||
    (req.body && typeof req.body._idempotencyKey === "string" ? req.body._idempotencyKey : undefined);

  if (!idempotencyKey || !idempotencyKey.trim()) {
    return next();
  }

  // P1-API-001: Never read, replay, or lock idempotency keys for unauthenticated / fallback scopes
  const verifiedIdentity = await resolveVerifiedIdempotencyIdentity(req);
  if (!verifiedIdentity) {
    return next();
  }

  const scope = {
    tenantId: verifiedIdentity.tenantId,
    userId: verifiedIdentity.userId,
    route: `${method}:${(req.baseUrl || "") + (req.path || "")}`,
    key: idempotencyKey.trim(),
  };

  try {
    const result = await IdempotencyService.checkAndLock(scope, req.body);

    if (result.action === "CONFLICT_IN_PROGRESS") {
      res.setHeader("Retry-After", String(result.retryAfterSeconds ?? 2));
      return res.status(409).json({
        error: result.errorMessage,
        code: result.errorCode,
        retryAfter: result.retryAfterSeconds ?? 2,
      });
    }

    if (result.action === "CONFLICT_PAYLOAD_MISMATCH") {
      return res.status(409).json({
        error: result.errorMessage,
        code: result.errorCode,
      });
    }

    if (result.action === "REPLAY" && result.cachedResponse) {
      if (result.cachedResponse.headers) {
        for (const [k, v] of Object.entries(result.cachedResponse.headers)) {
          res.setHeader(k, v);
        }
      }
      return res.status(result.cachedResponse.statusCode).json(result.cachedResponse.responseBody);
    }

    const originalJson = res.json.bind(res);
    const originalSend = res.send.bind(res);
    let finalized = false;

    const finalize = (body: any) => {
      if (finalized) return;
      finalized = true;
      if (res.statusCode >= 200 && res.statusCode < 300) {
        void IdempotencyService.commit(scope, req.body, res.statusCode, body).catch((err) =>
          logger.warn({ err: err?.message, route: scope.route }, "idempotency_commit_failed")
        );
      } else {
        void IdempotencyService.unlock(scope).catch(() => {});
      }
    };

    res.json = function (body: any) {
      finalize(body);
      return originalJson(body);
    };

    res.send = function (body: any) {
      let parsed = body;
      try {
        if (typeof body === "string") parsed = JSON.parse(body);
      } catch {}
      finalize(parsed);
      return originalSend(body);
    };

    res.on("close", () => {
      if (!finalized && !res.writableEnded) {
        finalized = true;
        void IdempotencyService.unlock(scope).catch(() => {});
      }
    });

    next();
  } catch (err: any) {
    await IdempotencyService.unlock(scope).catch(() => {});
    logger.error({ err: err?.message, route: scope.route }, "idempotency_middleware_error");
    next(err);
  }
}
