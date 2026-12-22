"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.backgroundQueueDepthGauge = exports.circuitBreakerStateGauge = exports.externalApiDurationSeconds = exports.externalApiCallsTotal = exports.eventLoopLagP99Gauge = exports.httpRequestsInFlight = exports.httpRequestDurationSeconds = exports.httpRequestsTotal = exports.metricsRegistry = void 0;
exports.resolveLowCardinalityRoute = resolveLowCardinalityRoute;
exports.redMetricsMiddleware = redMetricsMiddleware;
exports.getRuntimeTelemetrySnapshot = getRuntimeTelemetrySnapshot;
exports.recordExternalApiTelemetry = recordExternalApiTelemetry;
exports.recordCircuitBreakerState = recordCircuitBreakerState;
exports.requireMetricsAccess = requireMetricsAccess;
exports.metricsRouteHandler = metricsRouteHandler;
const prom_client_1 = __importDefault(require("prom-client"));
const perf_hooks_1 = require("perf_hooks");
const crypto_config_1 = require("./crypto-config");
const auth_1 = require("../middleware/auth");
exports.metricsRegistry = new prom_client_1.default.Registry();
exports.metricsRegistry.setDefaultLabels({ service: "masterhrms-api" });
// Standard Node.js USE metrics (CPU, memory RSS/heap, GC, active handles/requests)
if (process.env.NODE_ENV !== "test") {
    prom_client_1.default.collectDefaultMetrics({
        register: exports.metricsRegistry,
        prefix: "masterhrms_",
    });
}
// Event-loop lag monitor (CHK-09.08, CHK-11.05)
let elHistogram = null;
try {
    elHistogram = (0, perf_hooks_1.monitorEventLoopDelay)({ resolution: 20 });
    elHistogram.enable();
}
catch {
    elHistogram = null;
}
exports.httpRequestsTotal = new prom_client_1.default.Counter({
    name: "http_requests_total",
    help: "Total HTTP requests processed by route template, method, and status class",
    labelNames: ["method", "route", "status_code"],
    registers: [exports.metricsRegistry],
});
exports.httpRequestDurationSeconds = new prom_client_1.default.Histogram({
    name: "http_request_duration_seconds",
    help: "HTTP request latency distribution in seconds (p50/p95/p99)",
    labelNames: ["method", "route", "status_code"],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.2, 0.4, 0.75, 1.5, 3, 5, 10],
    registers: [exports.metricsRegistry],
});
exports.httpRequestsInFlight = new prom_client_1.default.Gauge({
    name: "http_requests_in_flight",
    help: "Current number of in-flight HTTP requests",
    registers: [exports.metricsRegistry],
});
exports.eventLoopLagP99Gauge = new prom_client_1.default.Gauge({
    name: "nodejs_eventloop_lag_p99_seconds",
    help: "Node.js event loop delay p99 in seconds",
    registers: [exports.metricsRegistry],
});
exports.externalApiCallsTotal = new prom_client_1.default.Counter({
    name: "external_api_requests_total",
    help: "Total outbound third-party API calls by provider, operation, and outcome",
    labelNames: ["provider", "operation", "outcome"],
    registers: [exports.metricsRegistry],
});
exports.externalApiDurationSeconds = new prom_client_1.default.Histogram({
    name: "external_api_duration_seconds",
    help: "Outbound third-party API call duration in seconds",
    labelNames: ["provider", "operation"],
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20, 30],
    registers: [exports.metricsRegistry],
});
exports.circuitBreakerStateGauge = new prom_client_1.default.Gauge({
    name: "external_api_circuit_breaker_state",
    help: "Circuit breaker state per provider (0=CLOSED, 1=HALF_OPEN, 2=OPEN)",
    labelNames: ["provider"],
    registers: [exports.metricsRegistry],
});
exports.backgroundQueueDepthGauge = new prom_client_1.default.Gauge({
    name: "background_queue_depth",
    help: "Current pending and dead-letter queue counts",
    labelNames: ["queue", "state"],
    registers: [exports.metricsRegistry],
});
/**
 * Normalizes URL paths into low-cardinality route templates (NEVER raw UUIDs, emails, or numeric IDs).
 */
function resolveLowCardinalityRoute(req) {
    const baseUrl = req.baseUrl || "";
    const routePath = typeof req.route?.path === "string" ? req.route.path : "";
    if (routePath) {
        return `${baseUrl}${routePath}`.replace(/\/+/g, "/") || "/";
    }
    const rawPath = (req.originalUrl || req.path || "/").split("?")[0];
    return (rawPath
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":uuid")
        .replace(/\/[a-z0-9]{20,}/gi, "/:id")
        .replace(/\/\d+(?=\/|$)/g, "/:num")
        .slice(0, 120) || "/");
}
function redMetricsMiddleware(req, res, next) {
    if (req.path === "/metrics" || req.path === "/api/metrics") {
        return next();
    }
    exports.httpRequestsInFlight.inc();
    const endTimer = exports.httpRequestDurationSeconds.startTimer();
    res.on("finish", () => {
        exports.httpRequestsInFlight.dec();
        const route = resolveLowCardinalityRoute(req);
        const labels = {
            method: req.method.toUpperCase(),
            route,
            status_code: String(res.statusCode || 500),
        };
        exports.httpRequestsTotal.inc(labels);
        endTimer(labels);
    });
    next();
}
function getRuntimeTelemetrySnapshot() {
    const mem = process.memoryUsage();
    const elP99Ms = elHistogram ? Math.round((elHistogram.percentile(99) / 1e6) * 100) / 100 : null;
    const elMeanMs = elHistogram ? Math.round((elHistogram.mean / 1e6) * 100) / 100 : null;
    if (elP99Ms !== null) {
        exports.eventLoopLagP99Gauge.set(elP99Ms / 1000);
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
        activeHandles: typeof process._getActiveHandles === "function"
            ? process._getActiveHandles().length
            : null,
    };
}
function recordExternalApiTelemetry(params) {
    exports.externalApiCallsTotal.inc({
        provider: params.provider,
        operation: params.operation,
        outcome: params.outcome,
    });
    exports.externalApiDurationSeconds.observe({ provider: params.provider, operation: params.operation }, Math.max(0, params.durationMs) / 1000);
}
function recordCircuitBreakerState(provider, state) {
    const numeric = state === "CLOSED" ? 0 : state === "HALF_OPEN" ? 1 : 2;
    exports.circuitBreakerStateGauge.set({ provider }, numeric);
}
/**
 * Secured Prometheus `/metrics` route handler (CHK-11.06).
 * Requires either matching `METRICS_TOKEN` (`Authorization: Bearer <token>` or `X-Metrics-Token`)
 * or an authenticated Super Admin session.
 */
function requireMetricsAccess(req, res, next) {
    const configuredToken = process.env.METRICS_TOKEN || process.env.DIAG_TOKEN;
    const headerToken = (typeof req.headers["x-metrics-token"] === "string" ? req.headers["x-metrics-token"].trim() : "") ||
        (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : "");
    if (configuredToken && headerToken && (0, crypto_config_1.timingSafeEqualString)(headerToken, configuredToken)) {
        next();
        return;
    }
    void (0, auth_1.requireAuth)(req, res, (authErr) => {
        if (authErr)
            return next(authErr);
        return (0, auth_1.requireSuperAdmin)(req, res, next);
    });
}
async function metricsRouteHandler(_req, res) {
    if (elHistogram) {
        exports.eventLoopLagP99Gauge.set(elHistogram.percentile(99) / 1e9);
    }
    res.setHeader("Content-Type", exports.metricsRegistry.contentType);
    res.setHeader("Cache-Control", "no-store");
    res.end(await exports.metricsRegistry.metrics());
}
