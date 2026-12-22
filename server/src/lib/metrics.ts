import { Request, Response, NextFunction } from "express";
import client from "prom-client";
import { monitorEventLoopDelay, IntervalHistogram } from "perf_hooks";
import { timingSafeEqualString } from "./crypto-config";
import { requireAuth, requireSuperAdmin } from "../middleware/auth";

export const metricsRegistry = new client.Registry();
metricsRegistry.setDefaultLabels({ service: "masterhrms-api" });

// Standard Node.js USE metrics (CPU, memory RSS/heap, GC, active handles/requests)
if (process.env.NODE_ENV !== "test") {
  client.collectDefaultMetrics({
    register: metricsRegistry,
    prefix: "masterhrms_",
  });
}

// Event-loop lag monitor (CHK-09.08, CHK-11.05)
let elHistogram: IntervalHistogram | null = null;
try {
  elHistogram = monitorEventLoopDelay({ resolution: 20 });
  elHistogram.enable();
} catch {
  elHistogram = null;
}

export const httpRequestsTotal = new client.Counter({
  name: "http_requests_total",
  help: "Total HTTP requests processed by route template, method, and status class",
  labelNames: ["method", "route", "status_code"] as const,
  registers: [metricsRegistry],
});

export const httpRequestDurationSeconds = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request latency distribution in seconds (p50/p95/p99)",
  labelNames: ["method", "route", "status_code"] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.2, 0.4, 0.75, 1.5, 3, 5, 10],
  registers: [metricsRegistry],
});

export const httpRequestsInFlight = new client.Gauge({
  name: "http_requests_in_flight",
  help: "Current number of in-flight HTTP requests",
  registers: [metricsRegistry],
});

export const eventLoopLagP99Gauge = new client.Gauge({
  name: "nodejs_eventloop_lag_p99_seconds",
  help: "Node.js event loop delay p99 in seconds",
  registers: [metricsRegistry],
});

export const externalApiCallsTotal = new client.Counter({
  name: "external_api_requests_total",
  help: "Total outbound third-party API calls by provider, operation, and outcome",
  labelNames: ["provider", "operation", "outcome"] as const,
  registers: [metricsRegistry],
});

export const externalApiDurationSeconds = new client.Histogram({
  name: "external_api_duration_seconds",
  help: "Outbound third-party API call duration in seconds",
  labelNames: ["provider", "operation"] as const,
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20, 30],
  registers: [metricsRegistry],
});

export const circuitBreakerStateGauge = new client.Gauge({
  name: "external_api_circuit_breaker_state",
  help: "Circuit breaker state per provider (0=CLOSED, 1=HALF_OPEN, 2=OPEN)",
  labelNames: ["provider"] as const,
  registers: [metricsRegistry],
});

export const backgroundQueueDepthGauge = new client.Gauge({
  name: "background_queue_depth",
  help: "Current pending and dead-letter queue counts",
  labelNames: ["queue", "state"] as const,
  registers: [metricsRegistry],
});

/**
 * Normalizes URL paths into low-cardinality route templates (NEVER raw UUIDs, emails, or numeric IDs).
 */
export function resolveLowCardinalityRoute(req: Request): string {
  const baseUrl = req.baseUrl || "";
  const routePath = typeof req.route?.path === "string" ? req.route.path : "";
  if (routePath) {
    return `${baseUrl}${routePath}`.replace(/\/+/g, "/") || "/";
  }
  const rawPath = (req.originalUrl || req.path || "/").split("?")[0];
  return (
    rawPath
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":uuid")
      .replace(/\/[a-z0-9]{20,}/gi, "/:id")
      .replace(/\/\d+(?=\/|$)/g, "/:num")
      .slice(0, 120) || "/"
  );
}

export function redMetricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.path === "/metrics" || req.path === "/api/metrics") {
    return next();
  }
  httpRequestsInFlight.inc();
  const endTimer = httpRequestDurationSeconds.startTimer();

  res.on("finish", () => {
    httpRequestsInFlight.dec();
    const route = resolveLowCardinalityRoute(req);
    const labels = {
      method: req.method.toUpperCase(),
      route,
      status_code: String(res.statusCode || 500),
    };
    httpRequestsTotal.inc(labels);
    endTimer(labels);
  });

  next();
}

export function getRuntimeTelemetrySnapshot() {
  const mem = process.memoryUsage();
  const elP99Ms = elHistogram ? Math.round((elHistogram.percentile(99) / 1e6) * 100) / 100 : null;
  const elMeanMs = elHistogram ? Math.round((elHistogram.mean / 1e6) * 100) / 100 : null;
  if (elP99Ms !== null) {
    eventLoopLagP99Gauge.set(elP99Ms / 1000);
  }
  return {
    uptimeSeconds: Math.floor(process.uptime()),
    memoryMb: {
      rss: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotal: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
      external: Math.round((mem.external / 1024 / 1024) * 10) / 10,
    },
    eventLoopLagMs: {
      mean: elMeanMs,
      p99: elP99Ms,
    },
    activeHandles: typeof (process as any)._getActiveHandles === "function"
      ? (process as any)._getActiveHandles().length
      : null,
  };
}

export function recordExternalApiTelemetry(params: {
  provider: string;
  operation: string;
  outcome: "success" | "failure" | "timeout" | "circuit_open";
  durationMs: number;
}): void {
  externalApiCallsTotal.inc({
    provider: params.provider,
    operation: params.operation,
    outcome: params.outcome,
  });
  externalApiDurationSeconds.observe(
    { provider: params.provider, operation: params.operation },
    Math.max(0, params.durationMs) / 1000
  );
}

export function recordCircuitBreakerState(provider: string, state: "CLOSED" | "HALF_OPEN" | "OPEN"): void {
  const numeric = state === "CLOSED" ? 0 : state === "HALF_OPEN" ? 1 : 2;
  circuitBreakerStateGauge.set({ provider }, numeric);
}

/**
 * Secured Prometheus `/metrics` route handler (CHK-11.06).
 * Requires either matching `METRICS_TOKEN` (`Authorization: Bearer <token>` or `X-Metrics-Token`)
 * or an authenticated Super Admin session.
 */
export function requireMetricsAccess(req: Request, res: Response, next: NextFunction): void {
  const configuredToken = process.env.METRICS_TOKEN || process.env.DIAG_TOKEN;
  const headerToken =
    (typeof req.headers["x-metrics-token"] === "string" ? req.headers["x-metrics-token"].trim() : "") ||
    (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : "");

  if (configuredToken && headerToken && timingSafeEqualString(headerToken, configuredToken)) {
    next();
    return;
  }

  void requireAuth(req as any, res, (authErr?: any) => {
    if (authErr) return next(authErr);
    return requireSuperAdmin(req as any, res, next);
  });
}

export async function metricsRouteHandler(_req: Request, res: Response): Promise<void> {
  if (elHistogram) {
    eventLoopLagP99Gauge.set(elHistogram.percentile(99) / 1e9);
  }
  res.setHeader("Content-Type", metricsRegistry.contentType);
  res.setHeader("Cache-Control", "no-store");
  res.end(await metricsRegistry.metrics());
}
