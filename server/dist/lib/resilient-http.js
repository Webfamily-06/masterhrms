"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CircuitBreaker = exports.CircuitOpenError = void 0;
exports.getCircuitBreaker = getCircuitBreaker;
exports.getAllCircuitBreakerStates = getAllCircuitBreakerStates;
exports.computeFullJitterDelay = computeFullJitterDelay;
exports.isTransientHttpStatus = isTransientHttpStatus;
exports.isTransientError = isTransientError;
exports.isExternalProviderMockEnabled = isExternalProviderMockEnabled;
exports.resilientFetch = resilientFetch;
const logger_1 = require("./logger");
const metrics_1 = require("./metrics");
const telemetry_1 = require("./telemetry");
class CircuitOpenError extends Error {
    provider;
    retryAfterMs;
    statusCode = 503;
    code = "UPSTREAM_CIRCUIT_OPEN";
    constructor(provider, retryAfterMs) {
        super(`Upstream provider '${provider}' is temporarily unavailable (circuit OPEN). Retry in ${Math.ceil(retryAfterMs / 1000)}s.`);
        this.provider = provider;
        this.retryAfterMs = retryAfterMs;
        this.name = "CircuitOpenError";
    }
}
exports.CircuitOpenError = CircuitOpenError;
class CircuitBreaker {
    provider;
    state = "CLOSED";
    consecutiveFailures = 0;
    openedAt = 0;
    halfOpenProbes = 0;
    failureThreshold;
    cooldownMs;
    halfOpenMaxProbes;
    constructor(provider, options = {}) {
        this.provider = provider;
        this.failureThreshold = Math.max(2, options.failureThreshold ?? 5);
        this.cooldownMs = Math.max(5_000, options.cooldownMs ?? 30_000);
        this.halfOpenMaxProbes = Math.max(1, options.halfOpenMaxProbes ?? 1);
        (0, metrics_1.recordCircuitBreakerState)(this.provider, this.state);
    }
    getState() {
        if (this.state === "OPEN" && Date.now() - this.openedAt >= this.cooldownMs) {
            this.transition("HALF_OPEN");
        }
        return this.state;
    }
    transition(next) {
        if (this.state === next)
            return;
        const prev = this.state;
        this.state = next;
        if (next === "OPEN") {
            this.openedAt = Date.now();
            this.halfOpenProbes = 0;
        }
        else if (next === "CLOSED") {
            this.consecutiveFailures = 0;
            this.halfOpenProbes = 0;
        }
        else if (next === "HALF_OPEN") {
            this.halfOpenProbes = 0;
        }
        (0, metrics_1.recordCircuitBreakerState)(this.provider, next);
        logger_1.logger.warn({ provider: this.provider, prev, next }, "circuit_breaker_transition");
    }
    beforeCall() {
        const current = this.getState();
        if (current === "OPEN") {
            const remainingMs = Math.max(1000, this.cooldownMs - (Date.now() - this.openedAt));
            throw new CircuitOpenError(this.provider, remainingMs);
        }
        if (current === "HALF_OPEN") {
            if (this.halfOpenProbes >= this.halfOpenMaxProbes) {
                throw new CircuitOpenError(this.provider, 2000);
            }
            this.halfOpenProbes++;
        }
    }
    onSuccess() {
        this.transition("CLOSED");
    }
    onFailure() {
        if (this.state === "HALF_OPEN") {
            this.transition("OPEN");
            return;
        }
        this.consecutiveFailures++;
        if (this.consecutiveFailures >= this.failureThreshold) {
            this.transition("OPEN");
        }
    }
    reset() {
        this.transition("CLOSED");
    }
}
exports.CircuitBreaker = CircuitBreaker;
const breakerRegistry = new Map();
function getCircuitBreaker(provider, options) {
    const key = provider.trim().toLowerCase() || "default";
    let breaker = breakerRegistry.get(key);
    if (!breaker) {
        breaker = new CircuitBreaker(key, options);
        breakerRegistry.set(key, breaker);
    }
    return breaker;
}
function getAllCircuitBreakerStates() {
    const snapshot = {};
    for (const [k, b] of breakerRegistry.entries()) {
        snapshot[k] = b.getState();
    }
    return snapshot;
}
/**
 * Full Jitter Exponential Backoff (AWS Architecture standard — CHK-08.03):
 * `random(0, min(maxDelayMs, baseDelayMs * 2^attempt))`
 */
function computeFullJitterDelay(attempt, baseDelayMs = 250, maxDelayMs = 30_000) {
    const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, Math.max(0, attempt)));
    return Math.floor(Math.random() * exp);
}
/**
 * Ring 2 predicate: strictly transient HTTP codes ONLY (never 400, 401, 403, 404, 422).
 */
function isTransientHttpStatus(status) {
    return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}
function isTransientError(err) {
    if (!err || typeof err !== "object")
        return false;
    const e = err;
    if (e.name === "AbortError" || e.name === "TimeoutError")
        return true;
    const code = String(e.code || e.cause?.code || "").toUpperCase();
    if (["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_SOCKET"].includes(code)) {
        return true;
    }
    const msg = String(e.message || "").toLowerCase();
    return msg.includes("fetch failed") || msg.includes("socket hang up") || msg.includes("timeout") || msg.includes("aborted");
}
function isExternalProviderMockEnabled() {
    if (process.env.NODE_ENV === "production")
        return false;
    return process.env.EXTERNAL_PROVIDERS_MOCK === "true" || process.env.EXTERNAL_PROVIDERS_MOCK === "1";
}
function sleep(ms) {
    return new Promise((resolve) => {
        const t = setTimeout(resolve, ms);
        if (t.unref)
            t.unref();
    });
}
async function resilientFetch(url, options) {
    const { provider, operation = "request", timeoutMs = 5000, maxRetries = 2, baseDelayMs = 250, maxDelayMs = 5000, idempotencyKey, useCircuitBreaker = true, retryNonIdempotent = false, headers: rawHeaders, ...fetchInit } = options;
    // CHK-13.09: Safe non-production stub mode for k6 load/stress tests
    if (isExternalProviderMockEnabled()) {
        (0, metrics_1.recordExternalApiTelemetry)({ provider, operation, outcome: "success", durationMs: 2 });
        return new Response(JSON.stringify({ ok: true, mocked: true, provider, operation, id: `mock_${Date.now()}` }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    const breaker = useCircuitBreaker ? getCircuitBreaker(provider) : null;
    const method = String(fetchInit.method || "GET").toUpperCase();
    const canRetryMethod = method === "GET" ||
        method === "HEAD" ||
        method === "OPTIONS" ||
        method === "PUT" ||
        method === "DELETE" ||
        Boolean(idempotencyKey) ||
        retryNonIdempotent;
    const allowedAttempts = canRetryMethod ? Math.max(1, maxRetries + 1) : 1;
    let lastError;
    for (let attempt = 0; attempt < allowedAttempts; attempt++) {
        if (breaker) {
            try {
                breaker.beforeCall();
            }
            catch (err) {
                (0, metrics_1.recordExternalApiTelemetry)({ provider, operation, outcome: "circuit_open", durationMs: 0 });
                throw err;
            }
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), Math.max(250, timeoutMs));
        if (timer.unref)
            timer.unref();
        const headers = new Headers(rawHeaders || {});
        const traceHeaders = (0, telemetry_1.getOutboundTraceHeaders)();
        for (const [k, v] of Object.entries(traceHeaders)) {
            if (!headers.has(k))
                headers.set(k, v);
        }
        if (idempotencyKey && !headers.has("Idempotency-Key")) {
            headers.set("Idempotency-Key", idempotencyKey);
        }
        const startedAt = Date.now();
        try {
            const response = await fetch(url, {
                ...fetchInit,
                headers,
                signal: controller.signal,
            });
            const durationMs = Date.now() - startedAt;
            if (response.ok) {
                breaker?.onSuccess();
                (0, metrics_1.recordExternalApiTelemetry)({ provider, operation, outcome: "success", durationMs });
                return response;
            }
            if (isTransientHttpStatus(response.status)) {
                breaker?.onFailure();
                (0, metrics_1.recordExternalApiTelemetry)({ provider, operation, outcome: "failure", durationMs });
                logger_1.logger.warn({ provider, operation, status: response.status, attempt: attempt + 1, durationMs }, "external_api_transient_failure");
                if (attempt + 1 < allowedAttempts) {
                    const retryAfterHeader = response.headers.get("retry-after");
                    const retryAfterMs = retryAfterHeader ? Math.min(maxDelayMs, (Number(retryAfterHeader) || 1) * 1000) : null;
                    const delayMs = retryAfterMs ?? computeFullJitterDelay(attempt, baseDelayMs, maxDelayMs);
                    await sleep(delayMs);
                    continue;
                }
                return response;
            }
            // Permanent 4xx client error (400/401/403/404/422): NEVER retry and do not trip circuit breaker
            (0, metrics_1.recordExternalApiTelemetry)({ provider, operation, outcome: "failure", durationMs });
            return response;
        }
        catch (err) {
            const durationMs = Date.now() - startedAt;
            lastError = err;
            const isTimeout = err?.name === "AbortError";
            breaker?.onFailure();
            (0, metrics_1.recordExternalApiTelemetry)({
                provider,
                operation,
                outcome: isTimeout ? "timeout" : "failure",
                durationMs,
            });
            logger_1.logger.warn({ provider, operation, attempt: attempt + 1, durationMs, timeout: isTimeout, err: err?.message }, "external_api_network_error");
            if (attempt + 1 < allowedAttempts && isTransientError(err)) {
                await sleep(computeFullJitterDelay(attempt, baseDelayMs, maxDelayMs));
                continue;
            }
            throw err;
        }
        finally {
            clearTimeout(timer);
        }
    }
    throw lastError instanceof Error ? lastError : new Error(`External request to ${provider} failed`);
}
