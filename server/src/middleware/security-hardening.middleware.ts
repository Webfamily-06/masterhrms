import { Request, Response, NextFunction } from "express";

/**
 * Standard HTTP Security Headers Middleware (PENTEST-005 Hardened).
 * Hardens against MIME confusion, clickjacking, XSS, framing, and server info leakage.
 */
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  // 1. Prevent MIME-type sniffing
  res.setHeader("X-Content-Type-Options", "nosniff");

  // 2. Clickjacking protection (disallow framing except from same origin)
  res.setHeader("X-Frame-Options", "SAMEORIGIN");

  // 3. Strict Content-Security-Policy for API responses (PT-HDR-01)
  if (!res.getHeader("Content-Security-Policy")) {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    );
  }

  // 4. Cross-Site Scripting filter for legacy browsers
  res.setHeader("X-XSS-Protection", "1; mode=block");

  // 5. Strict Referrer Policy
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  // 6. Restrict sensitive browser features/permissions
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  // 7. Strict Transport Security (HSTS) when running over HTTPS or in production
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  const isProd = process.env.NODE_ENV === "production";
  if (isHttps || isProd) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }

  // 8. Remove identifying headers
  res.removeHeader("X-Powered-By");

  next();
}

export interface RateLimitOptions {
  windowMs: number; // e.g. 60000 (1 minute)
  max: number; // maximum requests per window
  prefix?: string; // Redis key namespace
  keyGenerator?: (req: Request) => string;
  message?: string;
}

interface WindowBucket {
  count: number;
  resetAt: number;
}

const MAX_MEMORY_BUCKETS = 100_000;

// Optional distributed Redis client (lazily initialized with retry backoff when REDIS_URL is configured)
let redisRateLimitClient: any = null;
let lastRedisAttemptAt = 0;
const REDIS_RETRY_COOLDOWN_MS = 30_000;

async function getRedisClient(): Promise<any | null> {
  if (!process.env.REDIS_URL) return null;
  if (redisRateLimitClient?.isReady) return redisRateLimitClient;
  if (Date.now() - lastRedisAttemptAt < REDIS_RETRY_COOLDOWN_MS) return null;

  lastRedisAttemptAt = Date.now();
  try {
    const redisPkgName = "redis";
    const { createClient } = await import(redisPkgName);
    const client = createClient({
      url: process.env.REDIS_URL,
      socket: {
        connectTimeout: 3000,
        reconnectStrategy: (retries: number) => Math.min(retries * 500, 10_000),
      },
    });
    client.on("error", (err: any) => {
      console.warn("[RateLimiter] Redis error (falling back to in-memory):", err?.message);
    });
    await client.connect();
    redisRateLimitClient = client;
    return redisRateLimitClient;
  } catch (err: any) {
    console.warn("[RateLimiter] REDIS_URL unavailable; using bounded in-memory fallback:", err?.message);
    return null;
  }
}

/**
 * Distributed-ready sliding window rate limiter.
 * Uses Redis atomic INCR + PEXPIRE when REDIS_URL is configured for multi-instance deployments,
 * with bounded in-memory Map fallback for single-instance / local environments.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const { windowMs, max, prefix = "default", keyGenerator, message } = options;
  const store = new Map<string, WindowBucket>();

  // Cleanup expired buckets every minute to prevent memory leak
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of store.entries()) {
      if (bucket.resetAt <= now) {
        store.delete(key);
      }
    }
  }, Math.max(windowMs, 60000));

  if (cleanupInterval.unref) {
    cleanupInterval.unref();
  }

  return async (req: Request, res: Response, next: NextFunction) => {
    const rawKey = keyGenerator
      ? keyGenerator(req)
      : (req.ip || req.socket.remoteAddress || "global_anonymous");

    let count = 0;
    let resetSeconds = Math.ceil(windowMs / 1000);

    // 1. Try distributed Redis counter if REDIS_URL is configured
    const redis = await getRedisClient();
    if (redis) {
      try {
        const redisKey = `rl:${prefix}:${rawKey}`;
        count = Number(await redis.incr(redisKey));
        if (count === 1) {
          await redis.pExpire(redisKey, windowMs);
        }
        const ttlMs = Number(await redis.pTTL(redisKey));
        if (ttlMs > 0) {
          resetSeconds = Math.ceil(ttlMs / 1000);
        }
      } catch {
        count = 0;
      }
    }

    // 2. Bounded in-memory fallback (single-instance or Redis unavailable)
    if (count === 0) {
      const now = Date.now();
      let bucket = store.get(rawKey);
      if (!bucket || bucket.resetAt <= now) {
        if (store.size >= MAX_MEMORY_BUCKETS) {
          const firstKey = store.keys().next().value;
          if (firstKey) store.delete(firstKey);
        }
        bucket = { count: 1, resetAt: now + windowMs };
        store.set(rawKey, bucket);
      } else {
        bucket.count += 1;
      }
      count = bucket.count;
      resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    }

    const remaining = Math.max(0, max - count);

    res.setHeader("RateLimit-Limit", max.toString());
    res.setHeader("RateLimit-Remaining", remaining.toString());
    res.setHeader("RateLimit-Reset", resetSeconds.toString());

    if (count > max) {
      res.setHeader("Retry-After", resetSeconds.toString());
      return res.status(429).json({
        error: message || "Too many requests. Please try again later.",
        code: "RATE_LIMIT_EXCEEDED",
        retryAfter: resetSeconds,
      });
    }

    next();
  };
}

/**
 * PERF-001 Tier 1 — Per-(IP + Email) Credential Brute-Force Limiter:
 * Blocks single-account credential stuffing (max 15 attempts/min per account+IP)
 * WITHOUT blocking 1,000 distinct employees signing in behind the same corporate office NAT IP!
 */
export const authCredentialAccountLimiter = createRateLimiter({
  prefix: "auth_cred_acct",
  windowMs: 60 * 1000,
  max: Number(process.env.AUTH_CRED_PER_ACCOUNT_MAX || 15),
  keyGenerator: (req) => {
    const ip = req.ip || req.socket.remoteAddress || "anon";
    const email = String((req.body as any)?.email || (req.body as any)?.mfaToken || "")
      .trim()
      .toLowerCase()
      .slice(0, 120);
    return email ? `${ip}:${email}` : `${ip}:no_email`;
  },
  message: "Too many login attempts for this account. Please wait 60 seconds before trying again.",
});

/**
 * PERF-001 Tier 2 — Corporate-NAT-Safe IP Burst Ceiling for Credential Endpoints:
 * Allows up to 2,000 distinct-account login attempts/min per corporate NAT IP (configurable via AUTH_IP_BURST_MAX),
 * while still protecting against raw unauthenticated HTTP floods.
 */
export const authCredentialIpBurstLimiter = createRateLimiter({
  prefix: "auth_cred_ip_burst",
  windowMs: 60 * 1000,
  max: Number(process.env.AUTH_IP_BURST_MAX || 2000),
  message: "Authentication burst capacity exceeded from this network. Please retry shortly.",
});

/**
 * Combined Credential Rate Limiter middleware chain (Tier 1 + Tier 2).
 */
export const authCredentialRateLimiter = [
  authCredentialIpBurstLimiter,
  authCredentialAccountLimiter,
];

/**
 * PERF-001 Tier 3 — General Auth Router Session Limiter (/auth/me, /refresh, /sessions, etc.):
 * High corporate-NAT-safe ceiling so 1,000 employees loading pages behind one office Wi-Fi IP never hit 429.
 */
export const authSessionRateLimiter = createRateLimiter({
  prefix: "auth_session",
  windowMs: 60 * 1000,
  max: Number(process.env.AUTH_SESSION_IP_MAX || 5000),
  message: "Too many session requests from this network. Please retry shortly.",
});

// Backwards-compatible alias used in server/src/index.ts
export const authRateLimiter = authSessionRateLimiter;

/**
 * Sensitive Public Endpoints Rate Limiter:
 * Allows max 60 requests per IP per minute.
 */
export const sensitiveEndpointLimiter = createRateLimiter({
  prefix: "sensitive",
  windowMs: 60 * 1000,
  max: 60,
  message: "Rate limit exceeded. Please throttle your requests.",
});

/**
 * Global API Tiered Rate Limiter (CHK-10.02):
 * Separates mutating writes from high-volume read bursts with corporate-NAT-safe defaults.
 */
const globalApiReadLimiter = createRateLimiter({
  prefix: "api_read",
  windowMs: 60 * 1000,
  max: Number(process.env.API_READ_RATE_LIMIT_MAX || 600),
  keyGenerator: (req) => {
    const userId = (req as any).user?.userId || (req as any).user?.id;
    const ip = req.ip || req.socket.remoteAddress || "anon";
    return userId ? `u:${userId}` : `ip:${ip}`;
  },
  message: "API read rate limit exceeded. Please retry shortly.",
});

const globalApiWriteLimiter = createRateLimiter({
  prefix: "api_write",
  windowMs: 60 * 1000,
  max: Number(process.env.API_WRITE_RATE_LIMIT_MAX || 180),
  keyGenerator: (req) => {
    const userId = (req as any).user?.userId || (req as any).user?.id;
    const ip = req.ip || req.socket.remoteAddress || "anon";
    return userId ? `u:${userId}` : `ip:${ip}`;
  },
  message: "API mutation rate limit exceeded. Please wait before retrying.",
});

export function globalApiRateLimiter(req: Request, res: Response, next: NextFunction) {
  if (req.path.startsWith("/health") || req.path === "/metrics") {
    return next();
  }
  // Auth routes enforce dedicated tiered limiters (authRateLimiter + authCredentialRateLimiter)
  if (
    req.path === "/auth" ||
    req.path.startsWith("/auth/") ||
    req.path === "/v1/auth" ||
    req.path.startsWith("/v1/auth/")
  ) {
    return next();
  }
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return globalApiReadLimiter(req, res, next);
  }
  return globalApiWriteLimiter(req, res, next);
}

/**
 * Public unauthenticated endpoints limiter (careers, preboarding, common public flows).
 */
export const publicApiRateLimiter = createRateLimiter({
  prefix: "public_api",
  windowMs: 60 * 1000,
  max: Number(process.env.PUBLIC_API_RATE_LIMIT_MAX || 120),
  message: "Too many public requests from this IP. Please retry in a minute.",
});

/**
 * AI Copilot / Gateway endpoint limiter (protects LLM budgets & latencies).
 */
export const aiEndpointRateLimiter = createRateLimiter({
  prefix: "ai_api",
  windowMs: 60 * 1000,
  max: Number(process.env.AI_API_RATE_LIMIT_MAX || 45),
  keyGenerator: (req) => {
    const tenantId = (req as any).user?.tenantId || (req as any).tenantId || "global";
    const userId = (req as any).user?.userId || req.ip || "anon";
    return `${tenantId}:${userId}`;
  },
  message: "AI request rate limit reached. Please pause briefly before sending another prompt.",
});

/**
 * SCIM 2.0 Provisioning endpoint limiter.
 */
export const scimRateLimiter = createRateLimiter({
  prefix: "scim_api",
  windowMs: 60 * 1000,
  max: Number(process.env.SCIM_API_RATE_LIMIT_MAX || 120),
  message: "SCIM provisioning rate limit exceeded.",
});
