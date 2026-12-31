import pino from "pino";
import crypto from "crypto";
import { AsyncLocalStorage } from "async_hooks";
import { Request, Response, NextFunction } from "express";

export interface RequestLogContext {
  requestId: string;
  traceId: string;
  spanId: string;
  tenantId?: string;
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
}

export const requestContextStorage = new AsyncLocalStorage<RequestLogContext>();

export const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["x-pqc-signature"]',
  'req.headers["x-api-key"]',
  'req.headers["x-diag-token"]',
  'req.headers["x-metrics-token"]',
  'req.headers["x-share-password"]',
  "res.headers[\"set-cookie\"]",
  "password",
  "*.password",
  "passwordHash",
  "*.passwordHash",
  "newPassword",
  "*.newPassword",
  "currentPassword",
  "*.currentPassword",
  "temporaryPassword",
  "*.temporaryPassword",
  "otp",
  "*.otp",
  "otpCode",
  "*.otpCode",
  "mfaToken",
  "*.mfaToken",
  "resetToken",
  "*.resetToken",
  "backupCodes",
  "*.backupCodes",
  "twoFactorSecret",
  "*.twoFactorSecret",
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

const logLevel =
  process.env.LOG_LEVEL ||
  (process.env.NODE_ENV === "test" ? "silent" : process.env.NODE_ENV === "production" ? "info" : "info");

export const logger = pino({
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
  timestamp: pino.stdTimeFunctions.isoTime,
  mixin() {
    const ctx = requestContextStorage.getStore();
    if (!ctx) return {};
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
export function requestCorrelationMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingReqId = typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"].trim() : "";
  const requestId =
    incomingReqId && incomingReqId.length <= 128 && /^[a-zA-Z0-9._:-]+$/.test(incomingReqId)
      ? incomingReqId
      : crypto.randomUUID();

  const incomingTraceparent =
    typeof req.headers["traceparent"] === "string" ? req.headers["traceparent"].trim() : "";
  const tpMatch = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/i.exec(incomingTraceparent);
  const traceId = tpMatch ? tpMatch[1].toLowerCase() : crypto.randomBytes(16).toString("hex");
  const spanId = crypto.randomBytes(8).toString("hex");
  const responseTraceparent = `00-${traceId}-${spanId}-01`;

  (req as any).requestId = requestId;
  (req as any).traceId = traceId;
  (req as any).spanId = spanId;

  res.setHeader("X-Request-Id", requestId);
  res.setHeader("traceparent", responseTraceparent);

  const startedAt = process.hrtime.bigint();
  const rawForwarded =
    typeof req.headers["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0].trim()
      : "";
  const rawIp = rawForwarded || req.ip || req.socket?.remoteAddress || "";
  const ipAddress = rawIp ? rawIp.replace(/^::ffff:/, "").slice(0, 45) : undefined;
  const userAgent =
    typeof req.headers["user-agent"] === "string"
      ? req.headers["user-agent"].slice(0, 255)
      : undefined;
  const ctx: RequestLogContext = { requestId, traceId, spanId, ipAddress, userAgent };

  requestContextStorage.run(ctx, () => {
    res.on("finish", () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const user = (req as any).user;
      if (user?.tenantId) ctx.tenantId = user.tenantId;
      if (user?.userId || user?.id) ctx.userId = user.userId || user.id;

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
        logger.error(logPayload, "http_request_error");
      } else if (res.statusCode >= 400) {
        logger.warn(logPayload, "http_request_warn");
      } else {
        logger.info(logPayload, "http_request_completed");
      }
    });
    next();
  });
}

export function getRequestContext(): RequestLogContext | undefined {
  return requestContextStorage.getStore();
}
