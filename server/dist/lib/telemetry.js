"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSentryEnabled = isSentryEnabled;
exports.isOtelEnabled = isOtelEnabled;
exports.captureException = captureException;
exports.getOutboundTraceHeaders = getOutboundTraceHeaders;
const logger_1 = require("./logger");
let cachedDsn;
function parseSentryDsn(raw) {
    if (!raw)
        return null;
    try {
        const url = new URL(raw);
        const projectId = url.pathname.replace(/^\/+/, "");
        const publicKey = url.username;
        if (!projectId || !publicKey)
            return null;
        return {
            endpoint: `${url.protocol}//${url.host}/api/${projectId}/store/`,
            publicKey,
        };
    }
    catch {
        return null;
    }
}
function isSentryEnabled() {
    if (cachedDsn === undefined) {
        cachedDsn = parseSentryDsn(process.env.SENTRY_DSN);
    }
    return Boolean(cachedDsn);
}
function isOtelEnabled() {
    return Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT);
}
/**
 * Sends sanitized error envelopes to Sentry when `SENTRY_DSN` is configured,
 * and always emits a structured Pino error record bound to `reqId`/`trace_id`.
 */
function captureException(err, context = {}) {
    const errorObj = err instanceof Error ? err : new Error(String(err || "Unknown error"));
    const reqCtx = (0, logger_1.getRequestContext)();
    logger_1.logger.error({
        err: {
            name: errorObj.name,
            message: errorObj.message,
        },
        statusCode: context.statusCode,
        tags: context.tags,
        tenantId: context.tenantId || reqCtx?.tenantId,
        userId: context.userId || reqCtx?.userId,
    }, "captured_exception");
    if (!isSentryEnabled() || !cachedDsn || process.env.NODE_ENV === "test") {
        return;
    }
    const release = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GIT_SHA || "masterhrms-local";
    const payload = {
        level: "error",
        platform: "node",
        environment: process.env.NODE_ENV || "development",
        release,
        transaction: context.tags?.route,
        tags: {
            service: "masterhrms-api",
            ...(reqCtx?.traceId ? { trace_id: reqCtx.traceId } : {}),
            ...(reqCtx?.requestId ? { request_id: reqCtx.requestId } : {}),
            ...context.tags,
        },
        user: {
            id: context.userId || reqCtx?.userId,
            segment: context.tenantId || reqCtx?.tenantId,
        },
        exception: {
            values: [
                {
                    type: errorObj.name,
                    value: errorObj.message,
                },
            ],
        },
        extra: context.extra,
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    if (timer.unref)
        timer.unref();
    void fetch(cachedDsn.endpoint, {
        method: "POST",
        signal: controller.signal,
        headers: {
            "Content-Type": "application/json",
            "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${cachedDsn.publicKey}, sentry_client=masterhrms/1.0`,
        },
        body: JSON.stringify(payload),
    })
        .catch((sendErr) => {
        logger_1.logger.warn({ reason: sendErr?.message }, "sentry_dispatch_failed");
    })
        .finally(() => clearTimeout(timer));
}
/**
 * Returns W3C `traceparent` header propagating the active trace to outbound HTTP/microservice calls.
 */
function getOutboundTraceHeaders() {
    const ctx = (0, logger_1.getRequestContext)();
    if (!ctx)
        return {};
    return {
        "X-Request-Id": ctx.requestId,
        traceparent: `00-${ctx.traceId}-${ctx.spanId}-01`,
    };
}
