"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.enforceIdempotency = enforceIdempotency;
const idempotency_service_1 = require("../services/idempotency.service");
const logger_1 = require("../lib/logger");
/**
 * Express middleware to enforce atomic, multi-instance PostgreSQL idempotency (CHK-07.01 – CHK-07.05).
 * Evaluates `Idempotency-Key` / `X-Idempotency-Key` header scoped to `(tenantId, userId, route, key)`.
 */
async function enforceIdempotency(req, res, next) {
    const idempotencyKey = req.headers["idempotency-key"] ||
        req.headers["x-idempotency-key"] ||
        (req.body && typeof req.body._idempotencyKey === "string" ? req.body._idempotencyKey : undefined);
    if (!idempotencyKey || !idempotencyKey.trim()) {
        return next();
    }
    const scope = {
        tenantId: req.user?.tenantId || req.tenantId || "default",
        userId: req.user?.userId || req.user?.id || "anonymous",
        route: `${req.method.toUpperCase()}:${(req.baseUrl || "") + (req.path || "")}`,
        key: idempotencyKey.trim(),
    };
    try {
        const result = await idempotency_service_1.IdempotencyService.checkAndLock(scope, req.body);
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
        const finalize = (body) => {
            if (finalized)
                return;
            finalized = true;
            if (res.statusCode >= 200 && res.statusCode < 300) {
                void idempotency_service_1.IdempotencyService.commit(scope, req.body, res.statusCode, body).catch((err) => logger_1.logger.warn({ err: err?.message, route: scope.route }, "idempotency_commit_failed"));
            }
            else {
                void idempotency_service_1.IdempotencyService.unlock(scope).catch(() => { });
            }
        };
        res.json = function (body) {
            finalize(body);
            return originalJson(body);
        };
        res.send = function (body) {
            let parsed = body;
            try {
                if (typeof body === "string")
                    parsed = JSON.parse(body);
            }
            catch { }
            finalize(parsed);
            return originalSend(body);
        };
        res.on("close", () => {
            if (!finalized && !res.writableEnded) {
                finalized = true;
                void idempotency_service_1.IdempotencyService.unlock(scope).catch(() => { });
            }
        });
        next();
    }
    catch (err) {
        await idempotency_service_1.IdempotencyService.unlock(scope).catch(() => { });
        logger_1.logger.error({ err: err?.message, route: scope.route }, "idempotency_middleware_error");
        next(err);
    }
}
