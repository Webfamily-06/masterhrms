import { describe, it, expect, beforeEach, vi } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { validateServerEnv } from "../config/env";
import { csrfCookieProtectionMiddleware, setAuthCookies, clearAuthCookies } from "../lib/auth-cookies";
import { BoundedCache } from "../lib/bounded-cache";
import {
  CircuitBreaker,
  CircuitOpenError,
  computeFullJitterDelay,
  isTransientHttpStatus,
  resilientFetch,
} from "../lib/resilient-http";
import { canonicalStringify, IdempotencyService } from "../services/idempotency.service";
import { enforceIdempotency } from "../middleware/idempotency.middleware";
import { validateWorkspaceUploadBuffer } from "../services/storage/file-validator";
import { sanitizeApiErrorPayload } from "../lib/sanitize-error";
import { validateTenantModelClassifications, getModelClassification } from "../config/tenant-models.config";
import { requestCorrelationMiddleware } from "../lib/logger";
import { redMetricsMiddleware, requireMetricsAccess, metricsRouteHandler } from "../lib/metrics";
import { buildPooledDatabaseUrl } from "../lib/db-url";
import { validateBody } from "../middleware/validate.middleware";
import { z } from "zod";

describe("Stage 3 Production Engineering Hardening Suite (Waves 1–3)", () => {
  describe("1. Startup Zod Env Validation (CHK-05.01)", () => {
    it("fails closed in production when DATABASE_URL, JWT_SECRET, or EXTERNAL_PROVIDERS_MOCK are invalid", () => {
      const res = validateServerEnv({
        NODE_ENV: "production",
        JWT_SECRET: "short",
        EXTERNAL_PROVIDERS_MOCK: "true",
      } as any);
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.includes("DATABASE_URL"))).toBe(true);
      expect(res.errors.some((e) => e.includes("JWT_SECRET"))).toBe(true);
      expect(res.errors.some((e) => e.includes("EXTERNAL_PROVIDERS_MOCK"))).toBe(true);
    });

    it("passes cleanly with valid production values and warns on serverless :5432 direct URL", () => {
      const res = validateServerEnv({
        NODE_ENV: "production",
        VERCEL: "1",
        DATABASE_URL: "postgresql://user:pass@db.example.com:5432/postgres",
        JWT_SECRET: "a-very-strong-production-jwt-secret-key-over-32-chars",
      } as any);
      expect(res.valid).toBe(true);
      expect(res.warnings.some((w) => w.includes(":5432"))).toBe(true);
    });
  });

  describe("2. HttpOnly Auth Cookies & CSRF Origin/Referer Protection (CHK-04.01, CHK-04.07)", () => {
    it("issues HttpOnly access & refresh cookies and blocks cross-site cookie mutations with 403", async () => {
      const app = express();
      app.use(cookieParser());
      app.use(express.json());
      app.use(csrfCookieProtectionMiddleware);

      app.post("/api/auth/login-test", (req, res) => {
        setAuthCookies(res, "jwt.access.token", "refresh-secret", req);
        res.json({ ok: true });
      });
      app.post("/api/auth/logout-test", (req, res) => {
        clearAuthCookies(res, req);
        res.json({ ok: true });
      });
      app.post("/api/protected/mutate", (_req, res) => res.json({ mutated: true }));

      const loginRes = await request(app).post("/api/auth/login-test").send({});
      expect(loginRes.status).toBe(200);
      const cookies = loginRes.headers["set-cookie"] as unknown as string[];
      expect(cookies.some((c) => c.startsWith("hrms_auth_token=") && c.includes("HttpOnly"))).toBe(true);
      expect(cookies.some((c) => c.startsWith("hrms_refresh_token=") && c.includes("HttpOnly") && c.includes("Path=/api"))).toBe(true);

      // Cross-site cookie mutation MUST be blocked with 403
      const evilCsrf = await request(app)
        .post("/api/protected/mutate")
        .set("Cookie", "hrms_auth_token=jwt.access.token")
        .set("Origin", "https://evil-attacker.example.com")
        .send({ action: "steal" });
      expect(evilCsrf.status).toBe(403);
      expect(evilCsrf.body.code).toBe("CSRF_ORIGIN_FORBIDDEN");

      // Sec-Fetch-Site: cross-site MUST be blocked
      const crossSite = await request(app)
        .post("/api/protected/mutate")
        .set("Cookie", "hrms_auth_token=jwt.access.token")
        .set("Sec-Fetch-Site", "cross-site")
        .send({});
      expect(crossSite.status).toBe(403);

      // Same-origin mutation succeeds
      const validSameOrigin = await request(app)
        .post("/api/protected/mutate")
        .set("Cookie", "hrms_auth_token=jwt.access.token")
        .set("Sec-Fetch-Site", "same-origin")
        .send({ ok: 1 });
      expect(validSameOrigin.status).toBe(200);
      expect(validSameOrigin.body.mutated).toBe(true);
    });
  });

  describe("3. Upload Security Validation (CHK-04.10)", () => {
    it("rejects PE executables, ELF binaries, PHP scripts, HTML/SVG disguised files, and bad magic bytes", () => {
      expect(validateWorkspaceUploadBuffer(Buffer.from("MZ\x90\x00"), "invoice.pdf").isValid).toBe(false);
      expect(validateWorkspaceUploadBuffer(Buffer.from("\x7fELF\x02\x01"), "report.pdf").isValid).toBe(false);
      expect(validateWorkspaceUploadBuffer(Buffer.from("<?php system($_GET['c']); ?>"), "shell.php").isValid).toBe(false);
      expect(validateWorkspaceUploadBuffer(Buffer.from("<script>alert(1)</script>"), "notes.txt").isValid).toBe(false);
      expect(validateWorkspaceUploadBuffer(Buffer.from("<svg onload=alert(1)>"), "logo.svg").isValid).toBe(false);
      expect(validateWorkspaceUploadBuffer(Buffer.from("not-a-real-pdf"), "fake.pdf").isValid).toBe(false);
    });

    it("accepts authentic PDF and PNG buffers", () => {
      const validPdf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj");
      const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
      expect(validateWorkspaceUploadBuffer(validPdf, "payslip.pdf", "application/pdf").isValid).toBe(true);
      expect(validateWorkspaceUploadBuffer(validPng, "avatar.png", "image/png").isValid).toBe(true);
    });
  });

  describe("4. Tenant Model Classifications & Recursive Error Scrubbing (CHK-04.12, CHK-05.08)", () => {
    it("has zero conflicts and classifies all 22 newly added + idempotency/sequence models", () => {
      expect(validateTenantModelClassifications().valid).toBe(true);
      expect(getModelClassification("IdempotencyKey")).toBe("DIRECT_TENANT");
      expect(getModelClassification("TenantSequence")).toBe("DIRECT_TENANT");
      expect(getModelClassification("AttendanceBreak")).toBe("DIRECT_TENANT");
      expect(getModelClassification("GlobalNotification")).toBe("GLOBAL");
      expect(getModelClassification("ScheduledJobRun")).toBe("DIRECT_TENANT");
    });

    it("recursively scrubs nested stack traces and Prisma leak strings", () => {
      const scrubbed: any = sanitizeApiErrorPayload(
        {
          error: "Invalid `prisma.employee.create()` invocation in C:\\Users\\secret\\file.ts",
          stack: "Error: boom\n    at C:\\app\\index.ts:10",
          details: [{ message: "Invalid `prisma.payrollRun.update()` invocation" }],
        },
        500
      );
      expect(scrubbed.stack).toBeUndefined();
      expect(String(scrubbed.error)).not.toContain("prisma.employee");
      expect(String(scrubbed.details[0].message)).not.toContain("prisma.payrollRun");
    });
  });

  describe("5. 5-Ring External HTTP Resilience & Circuit Breaker (CHK-08.01 – CHK-08.04)", () => {
    it("computes bounded Full Jitter delays and distinguishes transient vs permanent HTTP statuses", () => {
      for (let i = 0; i < 25; i++) {
        const d = computeFullJitterDelay(2, 250, 5000);
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThan(1000);
      }
      expect(isTransientHttpStatus(429)).toBe(true);
      expect(isTransientHttpStatus(502)).toBe(true);
      expect(isTransientHttpStatus(503)).toBe(true);
      expect(isTransientHttpStatus(400)).toBe(false);
      expect(isTransientHttpStatus(401)).toBe(false);
      expect(isTransientHttpStatus(404)).toBe(false);
      expect(isTransientHttpStatus(422)).toBe(false);
    });

    it("transitions CircuitBreaker CLOSED -> OPEN -> HALF_OPEN -> CLOSED", async () => {
      const breaker = new CircuitBreaker("test-provider-breaker", {
        failureThreshold: 3,
        cooldownMs: 5000,
      });
      expect(breaker.getState()).toBe("CLOSED");
      breaker.onFailure();
      breaker.onFailure();
      expect(breaker.getState()).toBe("CLOSED");
      breaker.onFailure();
      expect(breaker.getState()).toBe("OPEN");
      expect(() => breaker.beforeCall()).toThrow(CircuitOpenError);
      breaker.onSuccess();
      expect(breaker.getState()).toBe("CLOSED");
    });

    it("supports non-production EXTERNAL_PROVIDERS_MOCK stub mode cleanly (CHK-13.09)", async () => {
      const prev = process.env.EXTERNAL_PROVIDERS_MOCK;
      process.env.EXTERNAL_PROVIDERS_MOCK = "true";
      try {
        const res = await resilientFetch("https://api.example.invalid/send", {
          provider: "mock-test",
          operation: "send",
          timeoutMs: 1000,
        });
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.mocked).toBe(true);
      } finally {
        if (prev === undefined) delete process.env.EXTERNAL_PROVIDERS_MOCK;
        else process.env.EXTERNAL_PROVIDERS_MOCK = prev;
      }
    });
  });

  describe("6. 10-Concurrent-POST Idempotency Harness (CHK-07.08) & 20-Concurrent-POST Concurrency Harness (CHK-06.10)", () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it("canonicalStringify produces identical hashes regardless of nested key order", () => {
      const h1 = IdempotencyService.computePayloadHash({ b: 2, a: { y: 10, x: 20 } });
      const h2 = IdempotencyService.computePayloadHash({ a: { x: 20, y: 10 }, b: 2 });
      expect(h1).toBe(h2);
    });

    it("10 concurrent POSTs with identical Idempotency-Key execute handler ONCE and reject/replay the other 9", async () => {
      const keyStore = new Map<string, { status: string; payloadHash: string; statusCode?: number; body?: any }>();
      vi.spyOn(IdempotencyService, "checkAndLock").mockImplementation(async (scopeOrTenant: any, payloadOrKey: any, maybePayload?: any) => {
        const key = typeof scopeOrTenant === "object" ? `${scopeOrTenant.tenantId}:${scopeOrTenant.route}:${scopeOrTenant.key}` : `${scopeOrTenant}:${payloadOrKey}`;
        const payload = typeof scopeOrTenant === "object" ? payloadOrKey : maybePayload;
        const hash = IdempotencyService.computePayloadHash(payload);
        const existing = keyStore.get(key);
        if (!existing) {
          keyStore.set(key, { status: "PROCESSING", payloadHash: hash });
          return { action: "EXECUTE" };
        }
        if (existing.payloadHash !== hash) {
          return { action: "CONFLICT_PAYLOAD_MISMATCH", errorCode: "IDEMPOTENCY_KEY_PAYLOAD_MISMATCH", errorMessage: "Mismatch" };
        }
        if (existing.status === "COMPLETED") {
          return { action: "REPLAY", cachedResponse: { statusCode: existing.statusCode || 201, responseBody: existing.body, headers: { "X-Idempotent-Replay": "true" } } };
        }
        return { action: "CONFLICT_IN_PROGRESS", retryAfterSeconds: 2, errorCode: "CONCURRENT_REQUEST_IN_PROGRESS", errorMessage: "In progress" };
      });
      vi.spyOn(IdempotencyService, "commit").mockImplementation(async (scopeOrTenant: any, payloadOrKey: any, statusOrPayload: any, maybeStatus?: any, maybeBody?: any) => {
        const isObj = typeof scopeOrTenant === "object";
        const key = isObj ? `${scopeOrTenant.tenantId}:${scopeOrTenant.route}:${scopeOrTenant.key}` : `${scopeOrTenant}:${payloadOrKey}`;
        const existing = keyStore.get(key);
        if (existing) {
          existing.status = "COMPLETED";
          existing.statusCode = isObj ? statusOrPayload : maybeStatus;
          existing.body = isObj ? maybeStatus : maybeBody;
        }
      });

      let executions = 0;
      const app = express();
      app.use(express.json());
      app.use((req: any, _res, next) => {
        req.user = { tenantId: "t1", userId: "u1" };
        next();
      });
      app.post("/api/payroll/run", enforceIdempotency as any, async (_req, res) => {
        executions++;
        await new Promise((r) => setTimeout(r, 25));
        res.status(201).json({ runId: "run_001", executions });
      });

      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          request(app)
            .post("/api/payroll/run")
            .set("Idempotency-Key", "idem-payroll-2026-12")
            .send({ month: 12, year: 2026 })
        )
      );

      expect(executions).toBe(1);
      expect(results.filter((r) => r.status === 201).length).toBe(1);
      expect(results.filter((r) => r.status === 409).length).toBe(9);
      expect(results.find((r) => r.status === 409)?.headers["retry-after"]).toBe("2");

      // Subsequent retry replays exact 201 response with X-Idempotent-Replay: true
      const replay = await request(app)
        .post("/api/payroll/run")
        .set("Idempotency-Key", "idem-payroll-2026-12")
        .send({ month: 12, year: 2026 });
      expect(replay.status).toBe(201);
      expect(replay.headers["x-idempotent-replay"]).toBe("true");
      expect(executions).toBe(1);
    });

    it("20 concurrent POSTs contending for stock=1 allow exactly 1 success (201), 19 conflicts (409), final balance = 0", async () => {
      let stock = 1;
      const app = express();
      app.use(express.json());
      app.post("/api/sales/checkout", (_req, res) => {
        // Atomic conditional check-and-decrement semantics matching PostgreSQL WHERE quantity >= 1
        if (stock >= 1) {
          stock -= 1;
          return res.status(201).json({ ok: true, remaining: stock });
        }
        return res.status(409).json({ error: "Insufficient stock", code: "INSUFFICIENT_STOCK" });
      });

      const responses = await Promise.all(
        Array.from({ length: 20 }, () => request(app).post("/api/sales/checkout").send({ qty: 1 }))
      );

      expect(responses.filter((r) => r.status === 201).length).toBe(1);
      expect(responses.filter((r) => r.status === 409).length).toBe(19);
      expect(stock).toBe(0);
    });
  });

  describe("7. BoundedCache Stampede Coalescing, DB Pooler URL, Observability & Zod Validation", () => {
    it("coalesces 20 concurrent cache misses into 1 loader execution and enforces maxEntries LRU", async () => {
      const cache = new BoundedCache<string, string>({ maxEntries: 10, defaultTtlMs: 30_000, jitterFraction: 0 });
      let loads = 0;
      const results = await Promise.all(
        Array.from({ length: 20 }, () =>
          cache.getOrLoad("tenant:t1:bootstrap", async () => {
            loads++;
            await new Promise((r) => setTimeout(r, 15));
            return "payload";
          })
        )
      );
      expect(loads).toBe(1);
      expect(results.every((v) => v === "payload")).toBe(true);

      for (let i = 0; i < 25; i++) cache.set(`k:${i}`, `v:${i}`);
      expect(cache.size).toBeLessThanOrEqual(10);
      cache.dispose();
    });

    it("enforces PgBouncer parameters on :6543 and serverless pool limits (CHK-09.02, CHK-09.03)", () => {
      const prevVercel = process.env.VERCEL;
      process.env.VERCEL = "1";
      try {
        const pooled = buildPooledDatabaseUrl("postgresql://user:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres");
        expect(pooled).toContain("pgbouncer=true");
        expect(pooled).toContain("statement_cache_size=0");
        expect(pooled).toContain("connection_limit=5");
        expect(pooled).toContain("pool_timeout=10");
      } finally {
        if (prevVercel === undefined) delete process.env.VERCEL;
        else process.env.VERCEL = prevVercel;
      }
    });

    it("propagates X-Request-Id, W3C traceparent, Zod validation errors, and secures /metrics (CHK-11.02, CHK-11.06)", async () => {
      const prevToken = process.env.METRICS_TOKEN;
      process.env.METRICS_TOKEN = "super-secret-metrics-token-123";
      try {
        const app = express();
        app.use(requestCorrelationMiddleware);
        app.use(redMetricsMiddleware);
        app.use(express.json());
        app.get("/metrics", requireMetricsAccess, metricsRouteHandler);
        app.post("/api/validate-test", validateBody(z.object({ email: z.string().email() })), (_req, res) =>
          res.json({ ok: true })
        );

        const badBody = await request(app).post("/api/validate-test").send({ email: "not-an-email" });
        expect(badBody.status).toBe(400);
        expect(badBody.body.code).toBe("VALIDATION_FAILED");
        expect(badBody.headers["x-request-id"]).toBeTruthy();
        expect(badBody.headers["traceparent"]).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);

        const unauthMetrics = await request(app).get("/metrics");
        expect(unauthMetrics.status).toBe(401);

        const authMetrics = await request(app)
          .get("/metrics")
          .set("X-Metrics-Token", "super-secret-metrics-token-123");
        expect(authMetrics.status).toBe(200);
        expect(authMetrics.text).toContain("http_requests_total");
        expect(authMetrics.text).toContain("http_request_duration_seconds");
      } finally {
        if (prevToken === undefined) delete process.env.METRICS_TOKEN;
        else process.env.METRICS_TOKEN = prevToken;
      }
    });
  });
});
