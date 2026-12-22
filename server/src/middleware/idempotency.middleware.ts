import { Response, NextFunction } from "express";
import { AuthRequest } from "./auth";
import { IdempotencyService } from "../services/idempotency.service";
import { logger } from "../lib/logger";

/**
 * Express middleware to enforce atomic, multi-instance PostgreSQL idempotency (CHK-07.01 – CHK-07.05).
 * Evaluates `Idempotency-Key` / `X-Idempotency-Key` header scoped to `(tenantId, userId, route, key)`.
 */
export async function enforceIdempotency(req: AuthRequest, res: Response, next: NextFunction) {
  const idempotencyKey =
    (req.headers["idempotency-key"] as string) ||
    (req.headers["x-idempotency-key"] as string) ||
    (req.body && typeof req.body._idempotencyKey === "string" ? req.body._idempotencyKey : undefined);

  if (!idempotencyKey || !idempotencyKey.trim()) {
    return next();
  }

  const scope = {
    tenantId: req.user?.tenantId || req.tenantId || "default",
    userId: (req.user as any)?.userId || (req.user as any)?.id || "anonymous",
    route: `${req.method.toUpperCase()}:${(req.baseUrl || "") + (req.path || "")}`,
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
