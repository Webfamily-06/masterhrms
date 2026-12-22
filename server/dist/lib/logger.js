"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = exports.requestContextStorage = void 0;
exports.requestCorrelationMiddleware = requestCorrelationMiddleware;
exports.getRequestContext = getRequestContext;
const pino_1 = __importDefault(require("pino"));
const crypto_1 = __importDefault(require("crypto"));
const async_hooks_1 = require("async_hooks");
exports.requestContextStorage = new async_hooks_1.AsyncLocalStorage();
const REDACT_PATHS = [
    "req.headers.authorization",
    "req.headers.cookie",
    'req.headers["x-pqc-signature"]',
    'req.headers["x-api-key"]',
    'req.headers["x-diag-token"]',
    'req.headers["x-metrics-token"]',
    "res.headers[\"set-cookie\"]",
    "password",
    "*.password",
    "passwordHash",
    "*.passwordHash",
    "token",
    "*.token",
    "accessToken",
    "*.accessToken",
    "refreshToken",
    "*.refreshToken",
    "secret",
    "*.secret",
    "clientSecret",
    "*.clientSecret",
    "apiKey",
    "*.apiKey",
    "pan",
    "*.pan",
    "aadhaar",
    "*.aadhaar",
    "bankAccountNumber",
    "*.bankAccountNumber",
    "accountNumber",
    "*.accountNumber",
];
const logLevel = process.env.LOG_LEVEL ||
    (process.env.NODE_ENV === "test" ? "silent" : process.env.NODE_ENV === "production" ? "info" : "info");
exports.logger = (0, pino_1.default)({
    level: logLevel,
    base: {
        service: "masterhrms-api",
        env: process.env.NODE_ENV || "development",
        release: process.env.VERCEL_GIT_COMMIT_SHA || process.env.GIT_SHA || undefined,
    },
    redact: {
        paths: REDACT_PATHS,
        censor: "[REDACTED]",
    },
    timestamp: pino_1.default.stdTimeFunctions.isoTime,
    mixin() {
        const ctx = exports.requestContextStorage.getStore();
        if (!ctx)
            return {};
        return {
            reqId: ctx.requestId,
            trace_id: ctx.traceId,
            span_id: ctx.spanId,
            ...(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
            ...(ctx.userId ? { userId: ctx.userId } : {}),
        };
    },
});
/**
 * Parses or generates W3C traceparent (`00-<32hex traceId>-<16hex spanId>-01`)
 * and attaches `X-Request-Id` + `traceparent` to every request and response (CHK-11.02, CHK-11.07).
 */
function requestCorrelationMiddleware(req, res, next) {
    const incomingReqId = typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"].trim() : "";
    const requestId = incomingReqId && incomingReqId.length <= 128 && /^[a-zA-Z0-9._:-]+$/.test(incomingReqId)
        ? incomingReqId
        : crypto_1.default.randomUUID();
    const incomingTraceparent = typeof req.headers["traceparent"] === "string" ? req.headers["traceparent"].trim() : "";
    const tpMatch = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/i.exec(incomingTraceparent);
    const traceId = tpMatch ? tpMatch[1].toLowerCase() : crypto_1.default.randomBytes(16).toString("hex");
    const spanId = crypto_1.default.randomBytes(8).toString("hex");
    const responseTraceparent = `00-${traceId}-${spanId}-01`;
    req.requestId = requestId;
    req.traceId = traceId;
    req.spanId = spanId;
    res.setHeader("X-Request-Id", requestId);
    res.setHeader("traceparent", responseTraceparent);
    const startedAt = process.hrtime.bigint();
    const ctx = { requestId, traceId, spanId };
    exports.requestContextStorage.run(ctx, () => {
        res.on("finish", () => {
            const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
            const user = req.user;
            if (user?.tenantId)
                ctx.tenantId = user.tenantId;
            if (user?.userId || user?.id)
                ctx.userId = user.userId || user.id;
            // Skip noisy health checks unless slow or errored
            const path = req.originalUrl || req.url;
            if ((path === "/health/live" || path === "/api/health/live" || path === "/health") && res.statusCode < 400 && durationMs < 250) {
                return;
            }
            const logPayload = {
                method: req.method,
                path: path.split("?")[0],
                statusCode: res.statusCode,
                durationMs: Math.round(durationMs * 100) / 100,
                ip: req.ip,
            };
            if (res.statusCode >= 500) {
                exports.logger.error(logPayload, "http_request_error");
            }
            else if (res.statusCode >= 400) {
                exports.logger.warn(logPayload, "http_request_warn");
            }
            else {
                exports.logger.info(logPayload, "http_request_completed");
            }
        });
        next();
    });
}
function getRequestContext() {
    return exports.requestContextStorage.getStore();
}
