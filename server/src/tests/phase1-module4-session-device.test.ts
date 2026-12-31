import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";
import fs from "fs";
import path from "path";

const REPO_ROOT = path.resolve(__dirname, "../../..");

const {
  mockPrisma,
  mockSessions,
  mockBindings,
  mockEmployees,
  mockUsers,
  mockSettings,
  mockHashPassword,
  mockCheckTenantIpAccess,
  mockGetWorkspacePolicy,
  mockAssertWorkspaceActive,
  mockPushSubscriptionStore,
} = vi.hoisted(() => {
  const sessions = new Map<string, any>();
  const bindings = new Map<string, any>();
  const employees = new Map<string, any>();
  const users = new Map<string, any>();
  const settings = new Map<string, any>();

  let sessCounter = 1;

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $queryRawUnsafe: vi.fn(async () => []),
    $executeRawUnsafe: vi.fn(async () => 0),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.id === "t1" || where?.slug === "acme") {
          return {
            id: "t1",
            name: "Acme Corp",
            slug: "acme",
            isOnboarded: true,
            profiles: [
              {
                user: users.get("u-admin") || {
                  id: "u-admin",
                  email: "admin@acme.test",
                  roles: [{ role: "hr_admin", tenantId: "t1" }],
                },
              },
            ],
            subscription: { id: "sub-1", status: "active", plan: { name: "Pro" } },
          };
        }
        return null;
      }),
      findFirst: vi.fn(async () => null),
    },
    tenantSubscription: {
      upsert: vi.fn(async ({ where, update }: any) => ({
        id: "sub-1",
        tenantId: where.tenantId,
        status: update?.status || "suspended",
        plan: { name: "Pro" },
      })),
    },
    subscriptionNotificationEvent: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => ({ id: "evt-1" })),
    },
    tenantModule: {
      findMany: vi.fn(async () => []),
    },
    userRole: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.tenantId === "t1" && where?.role === "hr_admin") {
          return { userId: "u-owner", user: users.get("u-owner") || { id: "u-owner", email: "owner@acme.test", profile: { fullName: "Owner" } } };
        }
        return null;
      }),
      findMany: vi.fn(async () => []),
      deleteMany: vi.fn(async () => ({ count: 1 })),
      create: vi.fn(async ({ data }: any) => data),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async ({ where }: any) => {
        const uid = where?.userId_tenantId?.userId;
        if (uid === "u-admin" || uid === "u-owner") {
          return {
            userId: uid,
            tenantId: "t1",
            role: { id: "r-admin", name: "Workspace Admin", isActive: true, permissions: [] },
          };
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        if (where?.tenantId === "t1" && where?.role?.name?.in) {
          return [{ userId: "u-owner" }];
        }
        return [];
      }),
      deleteMany: vi.fn(async () => ({ count: 1 })),
      upsert: vi.fn(async () => ({})),
    },
    userPermissionOverride: {
      findMany: vi.fn(async () => []),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const key = `${where?.scopeId}:${where?.key}`;
        return settings.get(key) || null;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const k = `${where.scope_scopeId_key.scopeId}:${where.scope_scopeId_key.key}`;
        const val = { valueJson: update?.valueJson ?? create?.valueJson };
        settings.set(k, val);
        return val;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        const k = `${where?.scopeId}:${where?.key}`;
        settings.delete(k);
        return { count: 1 };
      }),
    },
    profile: {
      findFirst: vi.fn(async ({ where }: any) => {
        const u = users.get(where?.userId);
        if (!u) return null;
        return {
          id: `prof-${u.id}`,
          userId: u.id,
          tenantId: where.tenantId || u.profile?.tenantId || "t1",
          fullName: u.profile?.fullName || u.email,
          email: u.email,
          user: u,
        };
      }),
      create: vi.fn(async ({ data }: any) => data),
      update: vi.fn(async ({ data }: any) => data),
      updateMany: vi.fn(async () => ({ count: 1 })),
      upsert: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
      count: vi.fn(async () => 0),
    },
    workspaceRole: {
      findFirst: vi.fn(async () => null),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.id) return users.get(where.id) || null;
        if (where?.email) {
          for (const u of users.values()) {
            if (u.email === where.email) return u;
          }
        }
        return null;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.id) return users.get(where.id) || null;
        if (where?.OR) {
          for (const clause of where.OR) {
            if (clause.id && users.has(clause.id)) return users.get(clause.id);
          }
        }
        return null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const u = users.get(where.id);
        if (u) Object.assign(u, data);
        return u || { id: where.id, ...data };
      }),
      delete: vi.fn(async ({ where }: any) => {
        const u = users.get(where.id);
        users.delete(where.id);
        return u;
      }),
    },
    employee: {
      findUnique: vi.fn(async ({ where }: any) => {
        const emp = employees.get(where.id);
        return emp ? { ...emp } : null;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const emp of employees.values()) {
          if (typeof where?.id === "string" && emp.id !== where.id) continue;
          if (where?.id?.not && emp.id === where.id.not) continue;
          if (where?.tenantId && emp.tenantId !== where.tenantId) continue;
          if (where?.userId && emp.userId !== where.userId) continue;
          if (where?.OR) {
            const matched = where.OR.some(
              (c: any) => (c.userId && emp.userId === c.userId) || (c.email && emp.email === c.email)
            );
            if (!matched) continue;
          }
          return emp;
        }
        return null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const emp = employees.get(where.id);
        if (!emp) return null;
        Object.assign(emp, data);
        return emp;
      }),
      updateMany: vi.fn(async () => ({ count: 1 })),
      count: vi.fn(async () => 0),
    },
    employeeDeviceBinding: {
      findUnique: vi.fn(async ({ where }: any) => {
        const k = where?.tenantId_employeeId_deviceUid;
        if (!k) return null;
        return bindings.get(`${k.tenantId}:${k.employeeId}:${k.deviceUid}`) || null;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const b of bindings.values()) {
          if (where?.id && b.id !== where.id) continue;
          if (where?.tenantId && b.tenantId !== where.tenantId) continue;
          if (where?.employeeId && b.employeeId !== where.employeeId) continue;
          if (where?.deviceUid && b.deviceUid !== where.deviceUid) continue;
          if (where?.status && b.status !== where.status) continue;
          return b;
        }
        return null;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const k = where.tenantId_employeeId_deviceUid;
        const mapKey = `${k.tenantId}:${k.employeeId}:${k.deviceUid}`;
        const existing = bindings.get(mapKey);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const rec = { id: `bind-${bindings.size + 1}`, status: "active", ...create };
        bindings.set(mapKey, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const b of bindings.values()) {
          if (b.id === where.id) {
            Object.assign(b, data);
            return b;
          }
        }
        return null;
      }),
    },
    fieldTelemetryLog: {
      create: vi.fn(async ({ data }: any) => ({ id: "tel-1", ...data })),
      findFirst: vi.fn(async () => null),
    },
    deviceSession: {
      create: vi.fn(async ({ data }: any) => {
        const id = `sess-gen-${sessCounter++}`;
        const rec = { id, createdAt: new Date(), ...data };
        sessions.set(id, rec);
        return rec;
      }),
      findUnique: vi.fn(async ({ where, include }: any) => {
        const rec = sessions.get(where.id);
        if (!rec) return null;
        if (include?.user) {
          return { ...rec, user: users.get(rec.userId) || null };
        }
        return { ...rec };
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const rec of sessions.values()) {
          if (where?.refreshTokenHash && rec.refreshTokenHash !== where.refreshTokenHash) continue;
          if (typeof where?.revoked === "boolean" && rec.revoked !== where.revoked) continue;
          return { ...rec };
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const out: any[] = [];
        for (const rec of sessions.values()) {
          if (where?.userId && typeof where.userId === "string" && rec.userId !== where.userId) continue;
          if (where?.userId?.notIn && where.userId.notIn.includes(rec.userId)) continue;
          if (where?.tenantId && rec.tenantId !== where.tenantId) continue;
          if (where?.id?.not && rec.id === where.id.not) continue;
          if (typeof where?.revoked === "boolean" && rec.revoked !== where.revoked) continue;
          out.push({ ...rec });
        }
        return out;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const rec = sessions.get(where.id);
        if (!rec) return null;
        Object.assign(rec, data);
        return { ...rec };
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const rec of sessions.values()) {
          if (where?.id && typeof where.id === "string" && rec.id !== where.id) continue;
          if (where?.id?.not && rec.id === where.id.not) continue;
          if (where?.userId && typeof where.userId === "string" && rec.userId !== where.userId) continue;
          if (where?.userId?.notIn && where.userId.notIn.includes(rec.userId)) continue;
          if (where?.tenantId && rec.tenantId !== where.tenantId) continue;
          if (where?.refreshTokenHash && rec.refreshTokenHash !== where.refreshTokenHash) continue;
          if (typeof where?.revoked === "boolean" && rec.revoked !== where.revoked) continue;
          Object.assign(rec, data);
          count++;
        }
        return { count };
      }),
    },
    auditLog: { create: vi.fn(async () => ({ id: "aud-1" })) },
    loginHistory: { create: vi.fn(async () => ({ id: "lh-1" })) },
  };

  return {
    mockPrisma: dbOps,
    mockSessions: sessions,
    mockBindings: bindings,
    mockEmployees: employees,
    mockUsers: users,
    mockSettings: settings,
    mockHashPassword: vi.fn(async (pw: string) => `$argon2id$hashed:${pw}`),
    mockCheckTenantIpAccess: vi.fn(async () => ({ allowed: true, clientIp: "127.0.0.1" })),
    mockGetWorkspacePolicy: vi.fn(async () => ({ active: true, status: "active" })),
    mockAssertWorkspaceActive: vi.fn(() => undefined),
    mockPushSubscriptionStore: { revokeDeviceSubscription: vi.fn(async () => undefined) },
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../lib/password-worker-pool", () => ({
  verifyPasswordQueued: vi.fn(async () => true),
  hashPasswordQueued: mockHashPassword,
  isLegacyBcryptHash: vi.fn(() => false),
  PasswordQueueOverloadedError: class extends Error {},
}));
vi.mock("../middleware/security-hardening.middleware", () => ({
  authCredentialRateLimiter: [(_req: any, _res: any, next: any) => next()],
  sensitiveEndpointLimiter: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/turnstile.middleware", () => ({
  requireTurnstile: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../services/workspace-policy.service", () => ({
  getWorkspacePolicy: mockGetWorkspacePolicy,
  assertWorkspaceActive: mockAssertWorkspaceActive,
  lockWorkspaceCapacity: vi.fn(async () => undefined),
  WorkspacePolicyError: class extends Error {},
}));
vi.mock("../services/tenant-ip-restriction.service", () => ({
  checkTenantIpAccess: mockCheckTenantIpAccess,
  extractClientIp: vi.fn(() => "127.0.0.1"),
  invalidateTenantIpCache: vi.fn(),
  isValidIpOrCidr: vi.fn(() => true),
}));
vi.mock("../services/login-history.service", () => ({
  recordLoginHistory: vi.fn(async () => undefined),
  parseUserAgent: vi.fn(() => ({ browser_name: "Chrome", os_name: "macOS", device_type: "desktop" })),
}));
vi.mock("../services/push-subscription.store", () => ({
  PushSubscriptionStore: mockPushSubscriptionStore,
}));
vi.mock("../services/audit.service", () => ({
  AuditService: { logMutation: vi.fn(async () => undefined) },
}));
vi.mock("../socket", () => ({
  getIO: vi.fn(() => ({ in: vi.fn(() => ({ disconnectSockets: vi.fn() })) })),
  broadcastToTenant: vi.fn(),
  broadcastToUser: vi.fn(),
}));
vi.mock("../lib/email", () => ({
  sendTwoFactorOtpEmail: vi.fn(async () => ({ success: true })),
  sendPasswordResetEmail: vi.fn(async () => ({ success: true })),
  sendEmailVerificationEmail: vi.fn(async () => ({ success: true })),
  sendWelcomeEmail: vi.fn(async () => ({ success: true })),
  sendPasswordChangedEmail: vi.fn(async () => ({ success: true })),
  sendTwoFactorSecurityEmail: vi.fn(async () => ({ success: true })),
  sendTrialActivatedEmail: vi.fn(async () => ({ success: true })),
  sendSubscriptionLifecycleEmail: vi.fn(async () => ({ success: true })),
  sendPaymentConfirmationEmail: vi.fn(async () => ({ success: true })),
  sendPaymentRejectionEmail: vi.fn(async () => ({ success: true })),
  sendCalendarNotificationEmail: vi.fn(async () => ({ success: true })),
  sendTodoNotificationEmail: vi.fn(async () => ({ success: true })),
  getDynamicEmailConfig: vi.fn(async () => ({ smtpFromEmail: "noreply@acme.test" })),
}));
vi.mock("../services/whatsapp-template.service", () => ({
  WhatsAppTemplateService: {
    resolveTenantWhatsAppPhone: vi.fn(async () => null),
    dispatchEventTemplate: vi.fn(async () => ({ ok: true })),
  },
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.tenantId || req.user?.tenantId || "t1";
    next();
  },
}));

import { authRouter } from "../routes/auth.routes";
import { superRouter } from "../routes/super.routes";
import { workspaceRouter } from "../routes/workspace.routes";
import { employeesRouter } from "../routes/employees.routes";
import { fieldOperationsRouter } from "../routes/field-operations.routes";
import {
  createDeviceSession,
  hashRefreshToken,
  parseSessionIdFromRefreshToken,
} from "../services/device-session.service";
import {
  requireAuth,
  invalidateAuthCache,
  markWorkspaceUserDisabled,
  buildDistributedUserDisabledCacheKey,
} from "../middleware/auth";
import {
  isTokenRevokedInSecurityCache,
  setDefaultSecurityCacheStoreForTest,
  resetDefaultSecurityCacheStoreForTest,
  type DistributedCounterStore,
} from "../lib/security-cache";
import { generateToken, verifyToken } from "../lib/jwt";
import { STRONG_PASSWORD_REGEX } from "../lib/password-policy";
import { handleTenantSuspension } from "../services/subscription-lifecycle.service";

function parseCookiesMiddleware(req: any, _res: any, next: any) {
  req.cookies = {};
  const header = req.headers.cookie;
  if (typeof header === "string" && header.trim()) {
    for (const part of header.split(";")) {
      const idx = part.indexOf("=");
      if (idx > 0) {
        req.cookies[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
  }
  next();
}

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(parseCookiesMiddleware);
  app.use("/api/auth", authRouter);
  app.use("/api/super", superRouter);
  app.use("/api/workspace", workspaceRouter);
  app.use("/api/employees", employeesRouter);
  app.use("/api/field-operations", fieldOperationsRouter);
  app.get("/api/protected-ping", requireAuth, (req: any, res) => {
    res.json({ ok: true, userId: req.user.userId, sessionId: req.user.sessionId });
  });
  return app;
}

async function sendReq(
  app: express.Express,
  method: string,
  urlPath: string,
  opts: { headers?: Record<string, string>; body?: any } = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: any; cookies: Record<string, string> }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as any;
      const payload = opts.body !== undefined ? JSON.stringify(opts.body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path: urlPath,
          method,
          headers: {
            ...(payload ? { "content-type": "application/json", "content-length": Buffer.byteLength(payload) } : {}),
            ...(opts.headers || {}),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            server.close();
            const raw = Buffer.concat(chunks).toString("utf8");
            let parsed: any = raw;
            try {
              parsed = raw ? JSON.parse(raw) : {};
            } catch {}
            const setCookies = res.headers["set-cookie"] || [];
            const cookies: Record<string, string> = {};
            for (const c of setCookies) {
              const eq = c.indexOf("=");
              const semi = c.indexOf(";");
              if (eq > 0) {
                const name = c.slice(0, eq).trim();
                const val = c.slice(eq + 1, semi > eq ? semi : undefined).trim();
                cookies[name] = decodeURIComponent(val);
              }
            }
            resolve({ status: res.statusCode || 0, headers: res.headers, body: parsed, cookies });
          });
        }
      );
      req.on("error", (e) => {
        server.close();
        reject(e);
      });
      if (payload) req.write(payload);
      req.end();
    });
  });
}

function seedCoreFixtures() {
  mockSessions.clear();
  mockBindings.clear();
  mockEmployees.clear();
  mockUsers.clear();
  mockSettings.clear();
  resetDefaultSecurityCacheStoreForTest();
  invalidateAuthCache();
  mockCheckTenantIpAccess.mockResolvedValue({ allowed: true, clientIp: "127.0.0.1" });
  mockGetWorkspacePolicy.mockResolvedValue({ active: true, status: "active" });
  mockAssertWorkspaceActive.mockImplementation(() => undefined);
  mockHashPassword.mockClear();

  mockUsers.set("u-super", {
    id: "u-super",
    email: "super@platform.test",
    passwordHash: "hashed",
    profile: { userId: "u-super", fullName: "Super Admin", tenantId: null },
    roles: [{ role: "super_admin", tenantId: null }],
    workspaceRoleAssignments: [],
  });

  mockUsers.set("u-owner", {
    id: "u-owner",
    email: "owner@acme.test",
    passwordHash: "hashed",
    profile: { userId: "u-owner", fullName: "Acme Owner", tenantId: "t1" },
    roles: [{ role: "hr_admin", tenantId: "t1" }],
    workspaceRoleAssignments: [{ tenantId: "t1", role: { id: "r-admin", name: "Workspace Admin", isActive: true, permissions: [] } }],
  });

  mockUsers.set("u-admin", {
    id: "u-admin",
    email: "admin@acme.test",
    passwordHash: "hashed",
    profile: { userId: "u-admin", fullName: "Acme Admin", tenantId: "t1" },
    roles: [{ role: "hr_admin", tenantId: "t1" }],
    workspaceRoleAssignments: [{ tenantId: "t1", role: { id: "r-admin", name: "Workspace Admin", isActive: true, permissions: [] } }],
  });

  mockUsers.set("u-emp", {
    id: "u-emp",
    email: "emp@acme.test",
    passwordHash: "hashed",
    profile: { userId: "u-emp", fullName: "Field Employee", tenantId: "t1" },
    roles: [{ role: "employee", tenantId: "t1" }],
    workspaceRoleAssignments: [{ tenantId: "t1", role: { id: "r-emp", name: "Employee", isActive: true, permissions: [] } }],
  });

  mockEmployees.set("emp-1", {
    id: "emp-1",
    tenantId: "t1",
    userId: "u-emp",
    email: "emp@acme.test",
    firstName: "Field",
    lastName: "Employee",
    phone: "+919999999999",
    status: "active",
    user: mockUsers.get("u-emp"),
  });
}

function makeAuthHeader(userId: string, sessionId: string, extra: Record<string, any> = {}) {
  const user = mockUsers.get(userId);
  const roles = extra.roles || user.roles.map((r: any) => r.role);
  const tenantId = "tenantId" in extra ? extra.tenantId : user.profile?.tenantId || undefined;
  if (!mockSessions.has(sessionId)) {
    mockSessions.set(sessionId, {
      id: sessionId,
      userId,
      tenantId: tenantId || null,
      revoked: false,
      expiresAt: new Date(Date.now() + 86_400_000),
      createdAt: new Date(),
      lastActiveAt: new Date(),
      deviceType: "desktop",
      browser: "Chrome",
      operatingSystem: "macOS",
      ipAddress: "127.0.0.1",
    });
  }
  const token = generateToken({
    userId,
    email: user.email,
    tenantId,
    roles,
    sessionId,
    ...extra,
  });
  return { token, header: `Bearer ${token}` };
}

describe("Phase 1 — Module 4: Session & Device Security", () => {
  beforeEach(() => {
    seedCoreFixtures();
  });

  // =========================================================================
  // 1. P1-SESS-001: Refresh Token Reuse Detection on Cookie Refreshes & Checks
  // =========================================================================
  describe("P1-SESS-001: Cookie Refresh Reuse Detection & /api/auth/refresh Security Checks", () => {
    it("encodes refresh tokens as `${sessionId}.${secret}`, rotates cookie-only refreshes, and revokes entire session on replay", async () => {
      const app = buildApp();
      const created = await createDeviceSession({
        userId: "u-emp",
        tenantId: "t1",
        ipAddress: "10.0.0.5",
        userAgent: "Mozilla/5.0 Chrome/120.0",
      });

      expect(created.refreshToken.startsWith(`${created.sessionId}.`)).toBe(true);
      expect(parseSessionIdFromRefreshToken(created.refreshToken)).toBe(created.sessionId);
      expect(parseSessionIdFromRefreshToken("a".repeat(96))).toBeNull();

      // 1. Valid cookie-only refresh (NO body.sessionId!) succeeds & rotates token
      const r1 = await sendReq(app, "POST", "/api/auth/refresh", {
        headers: { cookie: `hrms_refresh_token=${encodeURIComponent(created.refreshToken)}` },
      });
      expect(r1.status).toBe(200);
      expect(r1.body.sessionId).toBe(created.sessionId);
      expect(r1.body.refreshToken).toBeTruthy();
      expect(r1.body.refreshToken).not.toBe(created.refreshToken);
      expect(r1.body.refreshToken.startsWith(`${created.sessionId}.`)).toBe(true);

      // 2. Replay attack with the OLD stolen cookie token (still NO body.sessionId!)
      //    MUST extract sessionId from token prefix, detect hash mismatch, revoke entire session!
      const replay = await sendReq(app, "POST", "/api/auth/refresh", {
        headers: { cookie: `hrms_refresh_token=${encodeURIComponent(created.refreshToken)}` },
      });
      expect(replay.status).toBe(401);
      expect(mockSessions.get(created.sessionId)?.revoked).toBe(true);
      expect(await isTokenRevokedInSecurityCache(created.sessionId, "t1")).toBe(true);

      // 3. Even the legitimately rotated newer token is now dead because the session was revoked
      const postReplay = await sendReq(app, "POST", "/api/auth/refresh", {
        headers: { cookie: `hrms_refresh_token=${encodeURIComponent(r1.body.refreshToken)}` },
      });
      expect(postReplay.status).toBe(401);
    });

    it("rejects disabled user, suspended employee, blocked IP, suspended tenant, and revoked X-Device-Uid on /api/auth/refresh and revokes session", async () => {
      const app = buildApp();

      // A. Disabled workspace user -> 403 ACCOUNT_DEACTIVATED + session revoked
      const sDisabled = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      await markWorkspaceUserDisabled("t1", "u-emp", true);
      const rDisabled = await sendReq(app, "POST", "/api/auth/refresh", {
        headers: { cookie: `hrms_refresh_token=${encodeURIComponent(sDisabled.refreshToken)}` },
      });
      expect(rDisabled.status).toBe(403);
      expect(rDisabled.body.code).toBe("ACCOUNT_DEACTIVATED");
      expect(mockSessions.get(sDisabled.sessionId)?.revoked).toBe(true);
      await markWorkspaceUserDisabled("t1", "u-emp", false);

      // B. Suspended employee -> 403 EMPLOYMENT_SUSPENDED + session revoked
      const sSusp = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      mockEmployees.get("emp-1").status = "suspended";
      const rSusp = await sendReq(app, "POST", "/api/auth/refresh", {
        headers: { cookie: `hrms_refresh_token=${encodeURIComponent(sSusp.refreshToken)}` },
      });
      expect(rSusp.status).toBe(403);
      expect(rSusp.body.code).toBe("EMPLOYMENT_SUSPENDED");
      expect(mockSessions.get(sSusp.sessionId)?.revoked).toBe(true);
      mockEmployees.get("emp-1").status = "active";

      // C. Tenant IP restriction -> 403 TENANT_IP_RESTRICTED + session revoked
      const sIp = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      mockCheckTenantIpAccess.mockResolvedValueOnce({ allowed: false, reason: "IP blocked", clientIp: "198.51.100.9" });
      const rIp = await sendReq(app, "POST", "/api/auth/refresh", {
        headers: { cookie: `hrms_refresh_token=${encodeURIComponent(sIp.refreshToken)}` },
      });
      expect(rIp.status).toBe(403);
      expect(rIp.body.code).toBe("TENANT_IP_RESTRICTED");
      expect(mockSessions.get(sIp.sessionId)?.revoked).toBe(true);

      // D. Suspended tenant workspace -> 402 SUBSCRIPTION_SUSPENDED + session revoked
      const sTenant = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      mockAssertWorkspaceActive.mockImplementationOnce(() => {
        throw new Error("Workspace subscription is suspended.");
      });
      const rTenant = await sendReq(app, "POST", "/api/auth/refresh", {
        headers: { cookie: `hrms_refresh_token=${encodeURIComponent(sTenant.refreshToken)}` },
      });
      expect(rTenant.status).toBe(402);
      expect(rTenant.body.code).toBe("SUBSCRIPTION_SUSPENDED");
      expect(mockSessions.get(sTenant.sessionId)?.revoked).toBe(true);

      // E. Revoked X-Device-Uid -> 403 DEVICE_REVOKED + session revoked
      const sDev = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      mockBindings.set("t1:emp-1:dev-revoked-01", {
        id: "bind-rev-1",
        tenantId: "t1",
        employeeId: "emp-1",
        deviceUid: "dev-revoked-01",
        status: "revoked",
      });
      const rDev = await sendReq(app, "POST", "/api/auth/refresh", {
        headers: {
          cookie: `hrms_refresh_token=${encodeURIComponent(sDev.refreshToken)}`,
          "x-device-uid": "dev-revoked-01",
        },
      });
      expect(rDev.status).toBe(403);
      expect(rDev.body.code).toBe("DEVICE_REVOKED");
      expect(mockSessions.get(sDev.sessionId)?.revoked).toBe(true);
    });

    it("preserves backward compatibility for legacy 96-hex refresh tokens without a dot", async () => {
      const app = buildApp();
      const legacyToken = "b".repeat(96);
      mockSessions.set("sess-legacy-1", {
        id: "sess-legacy-1",
        userId: "u-emp",
        tenantId: "t1",
        revoked: false,
        refreshTokenHash: hashRefreshToken(legacyToken),
        expiresAt: new Date(Date.now() + 86_400_000),
        createdAt: new Date(),
      });

      const res = await sendReq(app, "POST", "/api/auth/refresh", {
        body: { sessionId: "sess-legacy-1", refreshToken: legacyToken },
      });
      expect(res.status).toBe(200);
      expect(res.body.sessionId).toBe("sess-legacy-1");
      // Rotated output upgrades seamlessly to `${sessionId}.${secret}`
      expect(res.body.refreshToken.startsWith("sess-legacy-1.")).toBe(true);
    });
  });

  // =========================================================================
  // 2. P1-SESS-002: Admin Password Resets & Employee Termination Revoke All Sessions
  // =========================================================================
  describe("P1-SESS-002: Admin Password Resets & Termination Revoke All Active Sessions", () => {
    it("Super Admin tenant & user password resets enforce strong policy, use CSPRNG, and revoke all active sessions", async () => {
      const app = buildApp();
      const superAuth = makeAuthHeader("u-super", "sess-super-1");
      const targetSess = await createDeviceSession({ userId: "u-admin", tenantId: "t1" });

      // Weak password rejected
      const weakTenantReset = await sendReq(app, "POST", "/api/super/tenants/t1/reset-password", {
        headers: { authorization: superAuth.header },
        body: { userId: "u-admin", password: "weakpassword" },
      });
      expect(weakTenantReset.status).toBe(400);

      // Generated temporary password meets STRONG_PASSWORD_REGEX and revokes active sessions
      const autoTenantReset = await sendReq(app, "POST", "/api/super/tenants/t1/reset-password", {
        headers: { authorization: superAuth.header },
        body: { userId: "u-admin" },
      });
      expect(autoTenantReset.status).toBe(200);
      expect(STRONG_PASSWORD_REGEX.test(autoTenantReset.body.temporaryPassword)).toBe(true);
      expect(mockSessions.get(targetSess.sessionId)?.revoked).toBe(true);
      expect(await isTokenRevokedInSecurityCache(targetSess.sessionId, "t1")).toBe(true);

      // PUT /api/super/users/:id/reset-password enforces strong policy & revokes sessions
      const empSess = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      const weakUserReset = await sendReq(app, "PUT", "/api/super/users/u-emp/reset-password", {
        headers: { authorization: superAuth.header },
        body: { password: "simplepassword" },
      });
      expect(weakUserReset.status).toBe(400);

      const okUserReset = await sendReq(app, "PUT", "/api/super/users/u-emp/reset-password", {
        headers: { authorization: superAuth.header },
        body: { password: "StrongPass#2026" },
      });
      expect(okUserReset.status).toBe(200);
      expect(mockSessions.get(empSess.sessionId)?.revoked).toBe(true);
    });

    it("Workspace admin reset-password & user delete revoke all sessions; employee set-password hashes once & revokes; PUT termination revokes", async () => {
      const app = buildApp();
      const adminAuth = makeAuthHeader("u-admin", "sess-admin-1");

      // 1. POST /api/workspace/users/:userId/reset-password
      const s1 = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      const weakWs = await sendReq(app, "POST", "/api/workspace/users/u-emp/reset-password", {
        headers: { authorization: adminAuth.header },
        body: { newPassword: "short" },
      });
      expect(weakWs.status).toBe(400);

      const okWs = await sendReq(app, "POST", "/api/workspace/users/u-emp/reset-password", {
        headers: { authorization: adminAuth.header },
        body: {},
      });
      expect(okWs.status).toBe(200);
      expect(STRONG_PASSWORD_REGEX.test(okWs.body.temporaryPassword)).toBe(true);
      expect(mockSessions.get(s1.sessionId)?.revoked).toBe(true);

      // 2. POST /api/employees/:id/set-password (strong policy, single hash, revoke all sessions)
      const s2 = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      mockHashPassword.mockClear();
      const weakEmp = await sendReq(app, "POST", "/api/employees/emp-1/set-password", {
        headers: { authorization: adminAuth.header },
        body: { newPassword: "password123" },
      });
      expect(weakEmp.status).toBe(400);

      const okEmp = await sendReq(app, "POST", "/api/employees/emp-1/set-password", {
        headers: { authorization: adminAuth.header },
        body: { newPassword: "EmpStrong#2026" },
      });
      expect(okEmp.status).toBe(200);
      expect(mockHashPassword).toHaveBeenCalledTimes(1); // Zero double-hashing
      expect(mockSessions.get(s2.sessionId)?.revoked).toBe(true);

      // 3. PUT /api/employees/:id termination revokes all active sessions
      const s3 = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      const termRes = await sendReq(app, "PUT", "/api/employees/emp-1", {
        headers: { authorization: adminAuth.header },
        body: {
          firstName: "Field",
          lastName: "Employee",
          email: "emp@acme.test",
          status: "terminated",
        },
      });
      expect(termRes.status).toBe(200);
      expect(mockSessions.get(s3.sessionId)?.revoked).toBe(true);
      expect(await isTokenRevokedInSecurityCache(s3.sessionId, "t1")).toBe(true);

      // 4. DELETE /api/workspace/users/:userId revokes all active sessions
      const s4 = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      const delRes = await sendReq(app, "DELETE", "/api/workspace/users/u-emp", {
        headers: { authorization: adminAuth.header },
      });
      expect(delRes.status).toBe(200);
      expect(mockSessions.get(s4.sessionId)?.revoked).toBe(true);
    });

    it("replaces bare deviceSession.updateMany calls across HR/lifecycle/SCIM services with revokeAllSessions", () => {
      const files = [
        "server/src/services/employee.service.ts",
        "server/src/routes/employees.routes.ts",
        "server/src/routes/hr-employees.routes.ts",
        "server/src/services/lifecycle.service.ts",
        "server/src/services/supergroups.service.ts",
      ];
      for (const rel of files) {
        const src = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
        expect(src, `${rel} should use revokeAllSessions instead of bare deviceSession.updateMany`).not.toContain(
          "deviceSession.updateMany"
        );
        expect(src, `${rel} should call revokeAllSessions`).toContain("revokeAllSessions(");
      }
    });
  });

  // =========================================================================
  // 3. P1-SESS-003: HttpOnly Impersonation Backup Cookie & Leave-Impersonation
  // =========================================================================
  describe("P1-SESS-003: HttpOnly Impersonation Backup Cookies & Impersonation Session Revocation", () => {
    it("Super Admin impersonate sets HttpOnly hrms_impersonation_backup cookie & leave-impersonation restores + revokes impersonation session", async () => {
      const app = buildApp();
      const superAuth = makeAuthHeader("u-super", "sess-super-orig");

      const impRes = await sendReq(app, "POST", "/api/super/impersonate/t1", {
        headers: { cookie: `hrms_auth_token=${encodeURIComponent(superAuth.token)}` },
      });
      expect(impRes.status).toBe(200);
      expect(impRes.cookies.hrms_impersonation_backup).toBe(superAuth.token);
      expect(impRes.cookies.hrms_auth_token).toBe(impRes.body.token);

      const impDecoded: any = verifyToken(impRes.body.token);
      expect(impDecoded.sessionId).toBeTruthy();
      expect(impDecoded.sessionId).not.toBe("sess-super-orig");

      // Leave impersonation using HttpOnly cookies
      const leaveRes = await sendReq(app, "POST", "/api/super/leave-impersonation", {
        headers: {
          cookie: `hrms_auth_token=${encodeURIComponent(impRes.body.token)}; hrms_impersonation_backup=${encodeURIComponent(superAuth.token)}`,
        },
      });
      expect(leaveRes.status).toBe(200);
      expect(leaveRes.cookies.hrms_auth_token).toBe(superAuth.token);
      expect(leaveRes.cookies.hrms_impersonation_backup).toBe("");
      // Impersonation DeviceSession MUST be revoked so replay fails
      expect(mockSessions.get(impDecoded.sessionId)?.revoked).toBe(true);
      expect(await isTokenRevokedInSecurityCache(impDecoded.sessionId, "t1")).toBe(true);

      // Replaying stolen impersonation JWT fails with 401 SESSION_REVOKED
      const replay = await sendReq(app, "GET", "/api/protected-ping", {
        headers: { authorization: `Bearer ${impRes.body.token}` },
      });
      expect(replay.status).toBe(401);
      expect(replay.body.code).toBe("SESSION_REVOKED");
    });

    it("Tenant Admin login-as sets HttpOnly backup cookie & POST /api/workspace/users/leave-impersonation restores & revokes impersonation session", async () => {
      const app = buildApp();
      const adminAuth = makeAuthHeader("u-admin", "sess-admin-orig", {
        roles: ["tenant_admin", "admin", "hr_admin"],
      });

      const loginAsRes = await sendReq(app, "POST", "/api/workspace/users/u-emp/login-as", {
        headers: { cookie: `hrms_auth_token=${encodeURIComponent(adminAuth.token)}` },
        body: {},
      });
      expect(loginAsRes.status).toBe(200);
      expect(loginAsRes.cookies.hrms_impersonation_backup).toBe(adminAuth.token);
      expect(loginAsRes.cookies.hrms_auth_token).toBe(loginAsRes.body.token);

      const impDecoded: any = verifyToken(loginAsRes.body.token);
      expect(impDecoded.impersonationType).toBe("tenant_admin");
      expect(impDecoded.sessionId).not.toBe("sess-admin-orig");

      // Missing backup cookie rejected cleanly
      const missingRes = await sendReq(app, "POST", "/api/workspace/users/leave-impersonation", {
        headers: { cookie: `hrms_auth_token=${encodeURIComponent(loginAsRes.body.token)}` },
      });
      expect(missingRes.status).toBe(400);
      expect(missingRes.body.code).toBe("IMPERSONATION_BACKUP_MISSING");

      // Valid leave-impersonation restores Tenant Admin cookie & revokes impersonation session
      const leaveRes = await sendReq(app, "POST", "/api/workspace/users/leave-impersonation", {
        headers: {
          cookie: `hrms_auth_token=${encodeURIComponent(loginAsRes.body.token)}; hrms_impersonation_backup=${encodeURIComponent(adminAuth.token)}`,
        },
      });
      expect(leaveRes.status).toBe(200);
      expect(leaveRes.cookies.hrms_auth_token).toBe(adminAuth.token);
      expect(leaveRes.cookies.hrms_impersonation_backup).toBe("");
      expect(mockSessions.get(impDecoded.sessionId)?.revoked).toBe(true);
      expect(await isTokenRevokedInSecurityCache(impDecoded.sessionId, "t1")).toBe(true);
    });
  });

  // =========================================================================
  // 4. P1-SESS-004: Revoked Device Binding Blocks Self-Reactivation, Auth & Telemetry
  // =========================================================================
  describe("P1-SESS-004: Revoked EmployeeDeviceBinding Enforcement", () => {
    it("blocks employee self-reactivation, revokes sessions on PATCH /devices/:id/revoke, and blocks X-Device-Uid in auth & telemetry", async () => {
      const app = buildApp();
      const empAuth = makeAuthHeader("u-emp", "sess-emp-mobile-1");
      const adminAuth = makeAuthHeader("u-admin", "sess-admin-ops-1");

      // 1. Employee registers stable deviceUid -> 201
      const regRes = await sendReq(app, "POST", "/api/field-operations/devices/register", {
        headers: { authorization: empAuth.header },
        body: { deviceUid: "stable-uuid-device-001", deviceName: "iPhone 16", platform: "ios" },
      });
      expect(regRes.status).toBe(201);
      const bindingId = regRes.body.device.id;

      // 2. Manager revokes device -> marks binding revoked AND revokes employee active sessions
      const revRes = await sendReq(app, "PATCH", `/api/field-operations/devices/${bindingId}/revoke`, {
        headers: { authorization: adminAuth.header },
      });
      expect(revRes.status).toBe(200);
      expect(revRes.body.device.status).toBe("revoked");
      expect(mockSessions.get("sess-emp-mobile-1")?.revoked).toBe(true);

      // 3. Even on a fresh session, employee CANNOT self-reactivate revoked deviceUid -> 403 DEVICE_REVOKED
      const empAuth2 = makeAuthHeader("u-emp", "sess-emp-mobile-2");
      const selfReactivate = await sendReq(app, "POST", "/api/field-operations/devices/register", {
        headers: { authorization: empAuth2.header },
        body: { deviceUid: "stable-uuid-device-001", deviceName: "iPhone 16", platform: "ios" },
      });
      expect(selfReactivate.status).toBe(403);
      expect(selfReactivate.body.code).toBe("DEVICE_REVOKED");

      // 4. requireAuth rejects requests carrying revoked X-Device-Uid header -> 403 DEVICE_REVOKED
      const authBlocked = await sendReq(app, "GET", "/api/protected-ping", {
        headers: {
          authorization: empAuth2.header,
          "x-device-uid": "stable-uuid-device-001",
        },
      });
      expect(authBlocked.status).toBe(403);
      expect(authBlocked.body.code).toBe("DEVICE_REVOKED");

      // 5. POST /telemetry rejects revoked body deviceUid even without header -> 403 DEVICE_REVOKED
      const telBlocked = await sendReq(app, "POST", "/api/field-operations/telemetry", {
        headers: { authorization: empAuth2.header },
        body: { latitude: 12.9716, longitude: 77.5946, deviceUid: "stable-uuid-device-001" },
      });
      expect(telBlocked.status).toBe(403);
      expect(telBlocked.body.code).toBe("DEVICE_REVOKED");
    });
  });

  // =========================================================================
  // 5. P2-SESS-005: Active Sessions API (isCurrent + revoke-all exceptCurrent)
  // =========================================================================
  describe("P2-SESS-005: GET /api/auth/sessions isCurrent & POST /sessions/revoke-all exceptCurrent", () => {
    it("marks caller's session isCurrent: true and honors exceptCurrent: true on revoke-all", async () => {
      const app = buildApp();
      const sCurrent = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      const sOther1 = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      const sOther2 = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      const empAuth = makeAuthHeader("u-emp", sCurrent.sessionId);

      // GET /api/auth/sessions returns isCurrent flag accurately
      const listRes = await sendReq(app, "GET", "/api/auth/sessions", {
        headers: { authorization: empAuth.header },
      });
      expect(listRes.status).toBe(200);
      expect(listRes.body.sessions.length).toBe(3);
      const currRow = listRes.body.sessions.find((s: any) => s.id === sCurrent.sessionId);
      const otherRow = listRes.body.sessions.find((s: any) => s.id === sOther1.sessionId);
      expect(currRow?.isCurrent).toBe(true);
      expect(otherRow?.isCurrent).toBe(false);

      // POST /api/auth/sessions/revoke-all { exceptCurrent: true } revokes ONLY other devices
      const revokeOthers = await sendReq(app, "POST", "/api/auth/sessions/revoke-all", {
        headers: { authorization: empAuth.header },
        body: { exceptCurrent: true },
      });
      expect(revokeOthers.status).toBe(200);
      expect(revokeOthers.body.revokedCount).toBe(2);
      expect(mockSessions.get(sCurrent.sessionId)?.revoked).toBe(false);
      expect(mockSessions.get(sOther1.sessionId)?.revoked).toBe(true);
      expect(mockSessions.get(sOther2.sessionId)?.revoked).toBe(true);
      expect(await isTokenRevokedInSecurityCache(sOther1.sessionId, "t1")).toBe(true);
      expect(await isTokenRevokedInSecurityCache(sCurrent.sessionId, "t1")).toBe(false);

      // Current session still works!
      const pingStillOk = await sendReq(app, "GET", "/api/protected-ping", {
        headers: { authorization: empAuth.header },
      });
      expect(pingStillOk.status).toBe(200);
    });
  });

  // =========================================================================
  // 6. P2-SESS-006: Distributed user_disabled Cache & Tenant Suspension Revocation
  // =========================================================================
  describe("P2-SESS-006: Distributed user_disabled Cache & Tenant Suspension Session Revocation", () => {
    it("propagates user_disabled:${tenantId}:${userId} through distributed store immediately across nodes", async () => {
      const sharedRemote = new Map<string, string>();
      const fakeRedisStore: DistributedCounterStore = {
        backend: "upstash_redis_rest",
        isDistributed: true,
        async increment(key) {
          const next = (Number(sharedRemote.get(key)) || 0) + 1;
          sharedRemote.set(key, String(next));
          return { count: next, ttlSeconds: 3600 };
        },
        async get(key) {
          return sharedRemote.has(key) ? sharedRemote.get(key)! : null;
        },
        async set(key, value) {
          sharedRemote.set(key, value);
        },
        async delete(key) {
          sharedRemote.delete(key);
        },
      };
      setDefaultSecurityCacheStoreForTest(fakeRedisStore);

      const app = buildApp();
      const empAuth = makeAuthHeader("u-emp", "sess-dist-emp-1");

      // Warm auth cache on Node A
      const r1 = await sendReq(app, "GET", "/api/protected-ping", {
        headers: { authorization: empAuth.header },
      });
      expect(r1.status).toBe(200);

      // Disable user via distributed cache helper (simulating disable on another serverless node)
      await markWorkspaceUserDisabled("t1", "u-emp", true);
      expect(
        sharedRemote.get(`auth:revoked:t1:${buildDistributedUserDisabledCacheKey("t1", "u-emp")}`)
      ).toBe("1");

      // Next request immediately blocked with 403 ACCOUNT_DEACTIVATED
      const rBlocked = await sendReq(app, "GET", "/api/protected-ping", {
        headers: { authorization: empAuth.header },
      });
      expect(rBlocked.status).toBe(403);
      expect(rBlocked.body.code).toBe("ACCOUNT_DEACTIVATED");

      // Re-enabling clears distributed key and restores access
      await markWorkspaceUserDisabled("t1", "u-emp", false);
      const rRestored = await sendReq(app, "GET", "/api/protected-ping", {
        headers: { authorization: empAuth.header },
      });
      expect(rRestored.status).toBe(200);
    });

    it("handleTenantSuspension revokes non-admin/employee active sessions while preserving Tenant Owner billing recovery", async () => {
      const empSess = await createDeviceSession({ userId: "u-emp", tenantId: "t1" });
      const ownerSess = await createDeviceSession({ userId: "u-owner", tenantId: "t1" });

      const result = await handleTenantSuspension({
        tenantId: "t1",
        reason: "Billing overdue",
        actorEmail: "super@platform.test",
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe("suspended");
      expect(mockSessions.get(empSess.sessionId)?.revoked).toBe(true);
      expect(await isTokenRevokedInSecurityCache(empSess.sessionId, "t1")).toBe(true);
      // Owner session excluded for billing recovery access
      expect(mockSessions.get(ownerSess.sessionId)?.revoked).toBe(false);
    });
  });
});
