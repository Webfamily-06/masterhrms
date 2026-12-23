import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import {
  setAuthCookies,
  clearAuthCookies,
  resolveCookieDomain,
  csrfCookieProtectionMiddleware,
  AUTH_ACCESS_COOKIE,
  AUTH_REFRESH_COOKIE,
  AUTH_SESSION_HINT_COOKIE,
} from "../lib/auth-cookies";
import { isOriginAllowed, isSameHostOrigin } from "../lib/cors-origin";
import { TurnstileService } from "../services/security/turnstile.service";

const { mockSettingStore, mockPrisma } = vi.hoisted(() => {
  const store = new Map<string, any>();
  const db: any = {
    setting: {
      create: vi.fn(async ({ data }: any) => {
        store.set(data.key, data.valueJson);
        return data;
      }),
    },
    $queryRawUnsafe: vi.fn(async (sql: string, ...params: any[]) => {
      if (sql.includes("DELETE FROM settings") && sql.includes("RETURNING value_json")) {
        const key = params[2];
        if (store.has(key)) {
          const val = store.get(key);
          store.delete(key);
          return [{ value_json: val }];
        }
        return [];
      }
      return [];
    }),
    $executeRawUnsafe: vi.fn(async () => 0),
  };
  return { mockSettingStore: store, mockPrisma: db };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));

import {
  persistHandoffCodeRecord,
  consumePersistentHandoffCodeRecord,
  clearHandoffCodeStore,
} from "../routes/auth.routes";

describe("Subdomain Login, Cross-Subdomain Cookies, Turnstile & Serverless Handoff", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingStore.clear();
    clearHandoffCodeStore();
    process.env = { ...origEnv };
    process.env.JWT_SECRET = "subdomain-auth-test-secret-over-32-chars-2026!";
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  describe("1. Cross-Subdomain HttpOnly Cookie Domain Resolution", () => {
    it("scopes cookies to .masterhrms.com on root & tenant subdomains while keeping localhost, vercel.app, and custom domains host-only", () => {
      process.env.NODE_ENV = "production";
      process.env.BASE_DOMAIN = "masterhrms.com";

      expect(resolveCookieDomain({ headers: { "x-forwarded-host": "www.masterhrms.com" } } as any)).toBe(".masterhrms.com");
      expect(resolveCookieDomain({ headers: { "x-forwarded-host": "masterhrms.com" } } as any)).toBe(".masterhrms.com");
      expect(resolveCookieDomain({ headers: { "x-forwarded-host": "acme.masterhrms.com" } } as any)).toBe(".masterhrms.com");

      // Host-only cases (MUST be undefined)
      expect(resolveCookieDomain({ headers: { host: "localhost:3000" } } as any)).toBeUndefined();
      expect(resolveCookieDomain({ headers: { host: "acme.localhost:3000" } } as any)).toBeUndefined();
      expect(resolveCookieDomain({ headers: { host: "127.0.0.1:4000" } } as any)).toBeUndefined();
      expect(resolveCookieDomain({ headers: { host: "masterhrms.vercel.app" } } as any)).toBeUndefined();
      expect(resolveCookieDomain({ headers: { "x-forwarded-host": "hr.clientcorp.com" } } as any)).toBeUndefined();
    });

    it("emits HttpOnly access & refresh cookies + non-secret session hint cookie with Domain=.masterhrms.com and clears both variants on logout", async () => {
      process.env.NODE_ENV = "production";
      process.env.BASE_DOMAIN = "masterhrms.com";

      const app = express();
      app.use(cookieParser());
      app.post("/login", (req, res) => {
        setAuthCookies(res, "jwt.token.val", "refresh.token.val", req);
        res.json({ ok: true });
      });
      app.post("/logout", (req, res) => {
        clearAuthCookies(res, req);
        res.json({ ok: true });
      });

      const loginRes = await request(app)
        .post("/login")
        .set("X-Forwarded-Host", "www.masterhrms.com")
        .set("X-Forwarded-Proto", "https");

      const cookies = loginRes.headers["set-cookie"] as unknown as string[];
      expect(
        cookies.some(
          (c) =>
            c.startsWith(`${AUTH_ACCESS_COOKIE}=jwt.token.val`) &&
            c.includes("Domain=.masterhrms.com") &&
            c.includes("HttpOnly") &&
            c.includes("Secure")
        )
      ).toBe(true);
      expect(
        cookies.some(
          (c) =>
            c.startsWith(`${AUTH_REFRESH_COOKIE}=refresh.token.val`) &&
            c.includes("Domain=.masterhrms.com") &&
            c.includes("HttpOnly") &&
            c.includes("Path=/api")
        )
      ).toBe(true);
      expect(
        cookies.some(
          (c) =>
            c.startsWith(`${AUTH_SESSION_HINT_COOKIE}=1`) &&
            c.includes("Domain=.masterhrms.com") &&
            !c.includes("HttpOnly")
        )
      ).toBe(true);

      const logoutRes = await request(app)
        .post("/logout")
        .set("X-Forwarded-Host", "acme.masterhrms.com")
        .set("X-Forwarded-Proto", "https");
      const cleared = logoutRes.headers["set-cookie"] as unknown as string[];
      expect(cleared.some((c) => c.startsWith(`${AUTH_ACCESS_COOKIE}=;`) && c.includes("Domain=.masterhrms.com"))).toBe(true);
      expect(cleared.some((c) => c.startsWith(`${AUTH_SESSION_HINT_COOKIE}=;`) && c.includes("Domain=.masterhrms.com"))).toBe(true);
    });
  });

  describe("2. Serverless PostgreSQL-Backed Single-Use Handoff Code Persistence", () => {
    it("allows Lambda A to mint a handoff code and Lambda B (with empty in-memory Map) to consume it atomically ONCE", async () => {
      // Lambda A creates encrypted single-use handoff code in PostgreSQL `settings` table
      const created = await persistHandoffCodeRecord({
        userId: "u-tenant-1",
        tenantId: "t-acme",
        token: "jwt.access.payload",
        refreshToken: "refresh.secret.xyz",
        redirect: "/tenant/dashboard",
      });
      expect(created.code).toBeTruthy();
      expect(mockPrisma.setting.create).toHaveBeenCalledTimes(1);

      // Simulate Lambda B cold start: process-local Map is completely empty!
      clearHandoffCodeStore();

      // Lambda B consumes atomically from DB
      const consumed = await consumePersistentHandoffCodeRecord(created.code);
      expect(consumed.ok).toBe(true);
      if (consumed.ok) {
        expect(consumed.record.userId).toBe("u-tenant-1");
        expect(consumed.record.tenantId).toBe("t-acme");
        expect(consumed.record.token).toBe("jwt.access.payload");
        expect(consumed.record.refreshToken).toBe("refresh.secret.xyz");
        expect(consumed.record.redirect).toBe("/tenant/dashboard");
      }

      // Replay attempt MUST fail with not_found
      const replay = await consumePersistentHandoffCodeRecord(created.code);
      expect(replay.ok).toBe(false);
    });

    it("rejects expired DB-backed handoff codes even across serverless instances", async () => {
      const past = Date.now() - 120_000;
      const created = await persistHandoffCodeRecord({
        userId: "u-tenant-1",
        tenantId: "t-acme",
        token: "jwt.expired.handoff",
        ttlMs: 1_000,
        now: past,
      });

      clearHandoffCodeStore();

      const consumed = await consumePersistentHandoffCodeRecord(created.code);
      expect(consumed.ok).toBe(false);
      if (!consumed.ok) {
        expect(consumed.reason).toBe("expired");
      }
    });
  });

  describe("3. CORS, Same-Host Custom Domains, CSRF & Turnstile Subdomain Hostnames", () => {
    it("allows *.masterhrms.com over HTTPS and strictly same-host cold-start custom domains", () => {
      process.env.NODE_ENV = "production";
      delete process.env.BASE_DOMAIN;

      expect(isOriginAllowed("https://acme.masterhrms.com")).toBe(true);
      expect(isOriginAllowed("https://www.masterhrms.com")).toBe(true);
      expect(isOriginAllowed("http://acme.masterhrms.com")).toBe(false);
      expect(isOriginAllowed("https://evil.attacker.com")).toBe(false);

      expect(isSameHostOrigin("https://hr.clientcorp.com", "hr.clientcorp.com")).toBe(true);
      expect(isSameHostOrigin("https://evil.com", "hr.clientcorp.com")).toBe(false);
    });

    it("permits cookie-authenticated subdomain mutations from *.masterhrms.com while blocking evil origins", async () => {
      process.env.NODE_ENV = "production";
      process.env.BASE_DOMAIN = "masterhrms.com";

      const app = express();
      app.use(cookieParser());
      app.use(express.json());
      app.use(csrfCookieProtectionMiddleware);
      app.post("/api/auth/handoff-code", (_req, res) => res.json({ ok: true }));

      const subRes = await request(app)
        .post("/api/auth/handoff-code")
        .set("Cookie", `${AUTH_ACCESS_COOKIE}=jwt.val`)
        .set("X-Forwarded-Host", "acme.masterhrms.com")
        .set("Origin", "https://acme.masterhrms.com")
        .send({});
      expect(subRes.status).toBe(200);

      const badRes = await request(app)
        .post("/api/auth/handoff-code")
        .set("Cookie", `${AUTH_ACCESS_COOKIE}=jwt.val`)
        .set("X-Forwarded-Host", "acme.masterhrms.com")
        .set("Origin", "https://evil.example.com")
        .send({});
      expect(badRes.status).toBe(403);
    });

    it("normalizes www.masterhrms.com in TURNSTILE_HOSTNAMES so tenant subdomains (*.masterhrms.com) pass Turnstile hostname verification", () => {
      process.env.NODE_ENV = "production";
      process.env.TURNSTILE_HOSTNAMES = "www.masterhrms.com";

      const expected = TurnstileService.getExpectedHostnames();
      expect(expected.has("www.masterhrms.com")).toBe(true);
      expect(expected.has("masterhrms.com")).toBe(true);

      const receivedHost = "acme.masterhrms.com";
      const matched = Array.from(expected).some(
        (h) => receivedHost === h || receivedHost.endsWith(`.${h}`)
      );
      expect(matched).toBe(true);
    });
  });
});
