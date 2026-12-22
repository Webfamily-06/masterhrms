import { logger } from "./logger";
import { recordCircuitBreakerState, recordExternalApiTelemetry } from "./metrics";
import { getOutboundTraceHeaders } from "./telemetry";

/**
 * 5-Ring External HTTP Resilience Engine (CHK-08.01 – CHK-08.06, CHK-13.09):
 * 1. Ring 1: Mandatory AbortController bounded timeouts (2–5s interactive, 10–30s workers, 0.5–1s health)
 * 2. Ring 2: Selective transient retries ONLY (network errors, timeouts, 429, 502, 503, 504 — NEVER 400/401/403/404/422)
 * 3. Ring 3: Exponential Backoff + Full Jitter (`random(0, min(maxDelay, base * 2^attempt))`)
 * 4. Ring 4: 3-state per-provider CircuitBreaker (`CLOSED` / `OPEN` / `HALF_OPEN`)
 * 5. Ring 5: Structured Pino logging, Prometheus telemetry & non-production load-test mock mode
 */

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export class CircuitOpenError extends Error {
  public readonly statusCode = 503;
  public readonly code = "UPSTREAM_CIRCUIT_OPEN";
  constructor(public readonly provider: string, public readonly retryAfterMs: number) {
    super(`Upstream provider '${provider}' is temporarily unavailable (circuit OPEN). Retry in ${Math.ceil(retryAfterMs / 1000)}s.`);
    this.name = "CircuitOpenError";
  }
}

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  cooldownMs?: number;
  halfOpenMaxProbes?: number;
}

export class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private consecutiveFailures = 0;
  private openedAt = 0;
  private halfOpenProbes = 0;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly halfOpenMaxProbes: number;

  constructor(public readonly provider: string, options: CircuitBreakerOptions = {}) {
    this.failureThreshold = Math.max(2, options.failureThreshold ?? 5);
    this.cooldownMs = Math.max(5_000, options.cooldownMs ?? 30_000);
    this.halfOpenMaxProbes = Math.max(1, options.halfOpenMaxProbes ?? 1);
    recordCircuitBreakerState(this.provider, this.state);
  }

  getState(): CircuitState {
    if (this.state === "OPEN" && Date.now() - this.openedAt >= this.cooldownMs) {
      this.transition("HALF_OPEN");
    }
    return this.state;
  }

  private transition(next: CircuitState): void {
    if (this.state === next) return;
    const prev = this.state;
    this.state = next;
    if (next === "OPEN") {
      this.openedAt = Date.now();
      this.halfOpenProbes = 0;
    } else if (next === "CLOSED") {
      this.consecutiveFailures = 0;
      this.halfOpenProbes = 0;
    } else if (next === "HALF_OPEN") {
      this.halfOpenProbes = 0;
    }
    recordCircuitBreakerState(this.provider, next);
    logger.warn({ provider: this.provider, prev, next }, "circuit_breaker_transition");
  }

  beforeCall(): void {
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

  onSuccess(): void {
    this.transition("CLOSED");
  }

  onFailure(): void {
    if (this.state === "HALF_OPEN") {
      this.transition("OPEN");
      return;
    }
    this.consecutiveFailures++;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.transition("OPEN");
    }
  }

  reset(): void {
    this.transition("CLOSED");
  }
}

const breakerRegistry = new Map<string, CircuitBreaker>();

export function getCircuitBreaker(provider: string, options?: CircuitBreakerOptions): CircuitBreaker {
  const key = provider.trim().toLowerCase() || "default";
  let breaker = breakerRegistry.get(key);
  if (!breaker) {
    breaker = new CircuitBreaker(key, options);
    breakerRegistry.set(key, breaker);
  }
  return breaker;
}

export function getAllCircuitBreakerStates(): Record<string, CircuitState> {
  const snapshot: Record<string, CircuitState> = {};
  for (const [k, b] of breakerRegistry.entries()) {
    snapshot[k] = b.getState();
  }
  return snapshot;
}

/**
 * Full Jitter Exponential Backoff (AWS Architecture standard — CHK-08.03):
 * `random(0, min(maxDelayMs, baseDelayMs * 2^attempt))`
 */
export function computeFullJitterDelay(attempt: number, baseDelayMs = 250, maxDelayMs = 30_000): number {
  const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, Math.max(0, attempt)));
  return Math.floor(Math.random() * exp);
}

/**
 * Ring 2 predicate: strictly transient HTTP codes ONLY (never 400, 401, 403, 404, 422).
 */
export function isTransientHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}

export function isTransientError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as any;
  if (e.name === "AbortError" || e.name === "TimeoutError") return true;
  const code = String(e.code || e.cause?.code || "").toUpperCase();
  if (["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_SOCKET"].includes(code)) {
    return true;
  }
  const msg = String(e.message || "").toLowerCase();
  return msg.includes("fetch failed") || msg.includes("socket hang up") || msg.includes("timeout") || msg.includes("aborted");
}

export function isExternalProviderMockEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return process.env.EXTERNAL_PROVIDERS_MOCK === "true" || process.env.EXTERNAL_PROVIDERS_MOCK === "1";
}

export interface ResilientFetchOptions extends Omit<RequestInit, "signal"> {
  provider: string;
  operation?: string;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  idempotencyKey?: string;
  useCircuitBreaker?: boolean;
  /** Allow retrying non-idempotent POST/PATCH when an Idempotency-Key or explicit safe retry is confirmed */
  retryNonIdempotent?: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    if (t.unref) t.unref();
  });
}

export async function resilientFetch(url: string, options: ResilientFetchOptions): Promise<Response> {
  const {
    provider,
    operation = "request",
    timeoutMs = 5000,
    maxRetries = 2,
    baseDelayMs = 250,
    maxDelayMs = 5000,
    idempotencyKey,
    useCircuitBreaker = true,
    retryNonIdempotent = false,
    headers: rawHeaders,
    ...fetchInit
  } = options;

  // CHK-13.09: Safe non-production stub mode for k6 load/stress tests
  if (isExternalProviderMockEnabled()) {
    recordExternalApiTelemetry({ provider, operation, outcome: "success", durationMs: 2 });
    return new Response(
      JSON.stringify({ ok: true, mocked: true, provider, operation, id: `mock_${Date.now()}` }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  const breaker = useCircuitBreaker ? getCircuitBreaker(provider) : null;
  const method = String(fetchInit.method || "GET").toUpperCase();
  const canRetryMethod =
    method === "GET" ||
    method === "HEAD" ||
    method === "OPTIONS" ||
    method === "PUT" ||
    method === "DELETE" ||
    Boolean(idempotencyKey) ||
    retryNonIdempotent;

  const allowedAttempts = canRetryMethod ? Math.max(1, maxRetries + 1) : 1;
  let lastError: unknown;

  for (let attempt = 0; attempt < allowedAttempts; attempt++) {
    if (breaker) {
      try {
        breaker.beforeCall();
      } catch (err) {
        recordExternalApiTelemetry({ provider, operation, outcome: "circuit_open", durationMs: 0 });
        throw err;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(250, timeoutMs));
    if (timer.unref) timer.unref();

    const headers = new Headers(rawHeaders || {});
    const traceHeaders = getOutboundTraceHeaders();
    for (const [k, v] of Object.entries(traceHeaders)) {
      if (!headers.has(k)) headers.set(k, v);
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
        recordExternalApiTelemetry({ provider, operation, outcome: "success", durationMs });
        return response;
      }

      if (isTransientHttpStatus(response.status)) {
        breaker?.onFailure();
        recordExternalApiTelemetry({ provider, operation, outcome: "failure", durationMs });
        logger.warn(
          { provider, operation, status: response.status, attempt: attempt + 1, durationMs },
          "external_api_transient_failure"
        );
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
      recordExternalApiTelemetry({ provider, operation, outcome: "failure", durationMs });
      return response;
    } catch (err: any) {
      const durationMs = Date.now() - startedAt;
      lastError = err;
      const isTimeout = err?.name === "AbortError";
      breaker?.onFailure();
      recordExternalApiTelemetry({
        provider,
        operation,
        outcome: isTimeout ? "timeout" : "failure",
        durationMs,
      });
      logger.warn(
        { provider, operation, attempt: attempt + 1, durationMs, timeout: isTimeout, err: err?.message },
        "external_api_network_error"
      );
      if (attempt + 1 < allowedAttempts && isTransientError(err)) {
        await sleep(computeFullJitterDelay(attempt, baseDelayMs, maxDelayMs));
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`External request to ${provider} failed`);
}
