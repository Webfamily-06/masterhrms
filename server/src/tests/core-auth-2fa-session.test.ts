import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";
import jwt from "jsonwebtoken";

const {
  mockPrisma,
  mockVerifyPassword,
  mockHashPassword,
  mockCheckTenantIpAccess,
  mockCheckPartnerLoginApproval,
  mockSendTwoFactorOtpEmail,
  mockCreateOrReplaceOtp,
  mockVerifyOtpCode,
  mockVerifyTotpOrBackup,
  mockPushSubscriptionStore,
} = vi.hoisted(() => {
  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $queryRawUnsafe: vi.fn(async () => []),
    $executeRawUnsafe: vi.fn(async () => 0),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "t1" || where?.slug === "acme"
          ? { id: "t1", name: "Acme Corp", slug: "acme", isOnboarded: true }
          : null
      ),
      findFirst: vi.fn(async () => null),
    },
    tenantDomain: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => null),
    },
    tenantModule: {
      findMany: vi.fn(async () => []),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async () => null),
    },
    userPermissionOverride: {
      findMany: vi.fn(async () => []),
    },
    user: {
      findUnique: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    deviceSession: {
      create: vi.fn(async ({ data }: any) => ({
        id: "sess-created-1",
        ...data,
      })),
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    auditLog: {
      create: vi.fn(async () => ({ id: "aud-1" })),
    },
    loginHistory: {
      create: vi.fn(async () => ({ id: "lh-1" })),
    },
  };

  return {
    mockPrisma: dbOps,
    mockVerifyPassword: vi.fn(async (pw: string) => pw === "ValidPass#2026"),
    mockHashPassword: vi.fn(async () => "$argon2id$v=19$m=65536,t=3,p=1$mockhash"),
    mockCheckTenantIpAccess: vi.fn(async () => ({ allowed: true, clientIp: "127.0.0.1" })),
    mockCheckPartnerLoginApproval: vi.fn(async () => ({ allowed: true })),
    mockSendTwoFactorOtpEmail: vi.fn(async () => ({ success: true })),
    mockCreateOrReplaceOtp: vi.fn(async () => ({ otp: "654321", expiresAt: new Date(Date.now() + 300_000) })),
    mockVerifyOtpCode: vi.fn(async (_userId: string, code: string) =>
      code === "654321"
        ? { valid: true }
        : { valid: false, error: "Invalid verification code." }
    ),
    mockVerifyTotpOrBackup: vi.fn(async (_userId: string, code: string) =>
      code === "112233"
        ? { valid: true }
        : { valid: false, error: "Invalid authenticator code." }
    ),
    mockPushSubscriptionStore: {
      revokeDeviceSubscription: vi.fn(async () => undefined),
    },
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../lib/password-worker-pool", () => ({
  verifyPasswordQueued: mockVerifyPassword,
  hashPasswordQueued: mockHashPassword,
  isLegacyBcryptHash: vi.fn(() => false),
  PasswordQueueOverloadedError: class extends Error {
    code = "LOGIN_QUEUE_OVERLOADED";
    retryAfterSeconds = 5;
  },
}));
vi.mock("../middleware/security-hardening.middleware", () => ({
  authCredentialRateLimiter: [(_req: any, _res: any, next: any) => next()],
  sensitiveEndpointLimiter: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/turnstile.middleware", () => ({
  requireTurnstile: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../services/workspace-policy.service", () => ({
  getWorkspacePolicy: vi.fn(async () => ({ active: true })),
  assertWorkspaceActive: vi.fn(() => undefined),
}));
vi.mock("../services/tenant-ip-restriction.service", () => ({
  checkTenantIpAccess: mockCheckTenantIpAccess,
}));
vi.mock("../services/partner-portal-auth.service", () => ({
  checkPartnerLoginApproval: mockCheckPartnerLoginApproval,
}));
vi.mock("../services/login-history.service", () => ({
  recordLoginHistory: vi.fn(async () => undefined),
  parseUserAgent: vi.fn(() => ({
    browser_name: "Chrome",
    os_name: "macOS",
    device_type: "desktop",
  })),
}));
vi.mock("../services/push-subscription.store", () => ({
  PushSubscriptionStore: mockPushSubscriptionStore,
}));
vi.mock("../lib/email", () => ({
  sendTwoFactorOtpEmail: mockSendTwoFactorOtpEmail,
  sendPasswordResetEmail: vi.fn(async () => ({ success: true })),
  sendEmailVerificationEmail: vi.fn(async () => ({ success: true })),
  sendWelcomeEmail: vi.fn(async () => ({ success: true })),
  sendPasswordChangedEmail: vi.fn(async () => ({ success: true })),
  sendTwoFactorSecurityEmail: vi.fn(async () => ({ success: true })),
  sendTrialActivatedEmail: vi.fn(async () => ({ success: true })),
}));
vi.mock("../lib/otp", () => ({
  createOrReplaceOtp: mockCreateOrReplaceOtp,
  verifyOtpCode: mockVerifyOtpCode,
  checkResendEligibility: vi.fn(async () => ({ allowed: true, secondsRemaining: 0 })),
  maskEmail: (email: string) => email.replace(/(^.).*(@.*$)/, "$1***$2"),
}));
vi.mock("../modules/two-factor-auth/two-factor.service", () => ({
  TwoFactorService: {
    verifyTotpOrBackup: mockVerifyTotpOrBackup,
  },
  generateRandomBackupCodes: vi.fn(() => ["ABCD-1234"]),
}));

import { authRouter } from "../routes/auth.routes";
import { requireAuth, invalidateAuthCache } from "../middleware/auth";
import { generateMfaToken } from "../lib/jwt";
import {
  resetAllAccountLockoutsForTest,
  checkAccountLockout,
} from "../lib/login-protection";
import { hashRefreshToken } from "../services/device-session.service";

const TEST_JWT_SECRET = "core-auth-2fa-session-vitest-secret-32-chars!!";

async function sendRequest(
  app: express.Express,
  method: string,
  path: string,
  options?: { body?: any; headers?: Record<string, string> }
): Promise<{ status: number; body: any; text: string; headers: http.IncomingHttpHeaders }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload = options?.body !== undefined ? JSON.stringify(options.body) : undefined;

  try {
    const res = await new Promise<{ status: number; text: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: {
            ...(payload
              ? { "content-type": "application/json", "content-length": String(Buffer.byteLength(payload)) }
              : {}),
            ...(options?.headers || {}),
          },
        },
        (response) => {
          let data = "";
          response.on("data", (chunk) => (data += chunk));
          response.on("end", () =>
            resolve({ status: response.statusCode || 0, text: data, headers: response.headers })
          );
        }
      );
      req.on("error", reject);
      if (payload) req.write(payload);
      req.end();
    });

    let parsed: any = res.text;
    try {
      parsed = JSON.parse(res.text);
    } catch {}
    return { status: res.status, body: parsed, text: res.text, headers: res.headers };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function parseCookiesMiddleware(req: any, _res: any, next: any) {
  const header = String(req.headers.cookie || "");
  const cookies: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      cookies[k] = decodeURIComponent(v);
    }
  }
  req.cookies = cookies;
  next();
}

function makeAuthApp() {
  const app = express();
  app.use(express.json());
  app.use(parseCookiesMiddleware);
  app.use("/api/auth", authRouter);
  return app;
}

function makeSessionJwt(overrides: Record<string, any> = {}) {
  return jwt.sign(
    {
      userId: "u-alice",
      email: "alice@acme.com",
      tenantId: "t1",
      sessionId: "sess-active-1",
      roles: ["employee"],
      ...overrides,
    },
    TEST_JWT_SECRET,
    { expiresIn: "1h" }
  );
}

function buildUserFixture(overrides: Record<string, any> = {}) {
  return {
    id: "u-alice",
    email: "alice@acme.com",
    passwordHash: "$argon2id$v=19$m=65536,t=3,p=1$stored",
    twoFactorEnabled: false,
    twoFactorSecret: null,
    profile: { tenantId: "t1", fullName: "Alice Employee" },
    roles: [{ role: "employee", tenantId: "t1" }],
    employees: [
      {
        id: "emp-alice",
        tenantId: "t1",
        status: "active",
        position: "Software Engineer",
        designation: { id: "des-1", name: "Software Engineer" },
        department: { id: "dep-1", name: "Engineering" },
      },
    ],
    workspaceRoleAssignments: [],
    ...overrides,
  };
}

describe("Core Domain — Auth, 2FA Challenge, Brute-Force Lockout, DeviceSession & ?token= Isolation", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    invalidateAuthCache();
    resetAllAccountLockoutsForTest();
    process.env = { ...origEnv };
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.ENABLE_2FA = "false";
    mockCheckTenantIpAccess.mockResolvedValue({ allowed: true, clientIp: "127.0.0.1" });
    mockCheckPartnerLoginApproval.mockResolvedValue({ allowed: true });
    mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
    mockPrisma.deviceSession.findUnique.mockImplementation(async ({ where }: any) => {
      if (where?.id === "sess-active-1") {
        return {
          id: "sess-active-1",
          userId: "u-alice",
          tenantId: "t1",
          revoked: false,
          expiresAt: new Date(Date.now() + 3600_000),
          refreshTokenHash: hashRefreshToken("valid-refresh-token-v1"),
          user: buildUserFixture(),
        };
      }
      return null;
    });
    mockPrisma.user.findUnique.mockImplementation(async ({ where }: any) => {
      if (where?.email === "alice@acme.com" || where?.id === "u-alice") {
        return buildUserFixture();
      }
      if (where?.email === "bob@acme.com" || where?.id === "u-bob") {
        return buildUserFixture({
          id: "u-bob",
          email: "bob@acme.com",
          profile: { tenantId: "t1", fullName: "Bob Colleague" },
          employees: [{ id: "emp-bob", tenantId: "t1", status: "active", position: "QA" }],
        });
      }
      return null;
    });
  });

  afterEach(() => {
    process.env = { ...origEnv };
    resetAllAccountLockoutsForTest();
  });

  // =========================================================================
  // 1. Auth Login & Unlock Protections
  // =========================================================================
  describe("Auth Login & Unlock Protections", () => {
    it("blocks /unlock when email is missing and refuses to trust forged/invalid Bearer tokens", async () => {
      const app = makeAuthApp();
      const forgedJwt = jwt.sign({ email: "alice@acme.com" }, "wrong-signing-key-32-characters!!");

      const res = await sendRequest(app, "POST", "/api/auth/unlock", {
        headers: { authorization: `Bearer ${forgedJwt}` },
        body: { password: "ValidPass#2026" },
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain("Email is required");
    });

    it("enforces terminated employee and deactivated account blocks on /unlock and /login", async () => {
      const app = makeAuthApp();

      // Terminated employee cannot unlock session
      mockPrisma.user.findUnique.mockResolvedValue(
        buildUserFixture({
          employees: [{ id: "emp-alice", tenantId: "t1", status: "terminated", position: "Engineer" }],
        })
      );

      const termRes = await sendRequest(app, "POST", "/api/auth/unlock", {
        body: { email: "alice@acme.com", password: "ValidPass#2026" },
      });
      expect(termRes.status).toBe(403);
      expect(termRes.body.code).toBe("EMPLOYMENT_TERMINATED");

      // Deactivated account (no tenant role or workspace assignment) cannot login
      mockPrisma.user.findUnique.mockResolvedValue(
        buildUserFixture({
          roles: [],
          workspaceRoleAssignments: [],
          employees: [{ id: "emp-alice", tenantId: "t1", status: "active" }],
        })
      );
      const deactRes = await sendRequest(app, "POST", "/api/auth/login", {
        body: { email: "alice@acme.com", password: "ValidPass#2026" },
      });
      expect(deactRes.status).toBe(403);
      expect(deactRes.body.code).toBe("ACCOUNT_DEACTIVATED");
    });

    it("enforces Super Admin portal isolation, mobile persona restriction, email verification, and tenant IP policy", async () => {
      const app = makeAuthApp();

      // 1. Platform Super Admin rejected on standard /login with generic 401
      mockPrisma.user.findUnique.mockResolvedValue(
        buildUserFixture({
          id: "u-super",
          email: "super@platform.io",
          profile: { tenantId: null, fullName: "Platform Root" },
          roles: [{ role: "super_admin", tenantId: null }],
          employees: [],
        })
      );
      const superOnNormal = await sendRequest(app, "POST", "/api/auth/login", {
        body: { email: "super@platform.io", password: "ValidPass#2026" },
      });
      expect(superOnNormal.status).toBe(401);

      // 2. Super Admin rejected on mobile app even via /super-login
      const superOnMobile = await sendRequest(app, "POST", "/api/auth/super-login", {
        headers: { "x-client-platform": "mobile" },
        body: { email: "super@platform.io", password: "ValidPass#2026" },
      });
      expect(superOnMobile.status).toBe(403);
      expect(superOnMobile.body.code).toBe("SUPER_ADMIN_MOBILE_ACCESS_DENIED");

      // 3. Regular tenant user rejected on /super-login with 403 SUPER_ADMIN_ONLY
      mockPrisma.user.findUnique.mockResolvedValue(buildUserFixture());
      const empOnSuper = await sendRequest(app, "POST", "/api/auth/super-login", {
        body: { email: "alice@acme.com", password: "ValidPass#2026" },
      });
      expect(empOnSuper.status).toBe(403);
      expect(empOnSuper.body.code).toBe("SUPER_ADMIN_ONLY");

      // 4. Unverified self-registered user blocked with 403 EMAIL_NOT_VERIFIED
      mockPrisma.user.findUnique.mockResolvedValue(
        buildUserFixture({ profile: { tenantId: null, fullName: "Pending User" }, employees: [] })
      );
      mockPrisma.$queryRawUnsafe.mockResolvedValueOnce([{ id: "tok-pending-verify" }]);
      const unverifiedRes = await sendRequest(app, "POST", "/api/auth/login", {
        body: { email: "alice@acme.com", password: "ValidPass#2026" },
      });
      expect(unverifiedRes.status).toBe(403);
      expect(unverifiedRes.body.code).toBe("EMAIL_NOT_VERIFIED");

      // 5. Tenant IP restriction blocks login with 403 TENANT_IP_RESTRICTED
      mockPrisma.user.findUnique.mockResolvedValue(buildUserFixture());
      mockCheckTenantIpAccess.mockResolvedValueOnce({
        allowed: false,
        reason: "IP 203.0.113.99 not in corporate allowlist",
        clientIp: "203.0.113.99",
      });
      const ipBlockedRes = await sendRequest(app, "POST", "/api/auth/login", {
        body: { email: "alice@acme.com", password: "ValidPass#2026" },
      });
      expect(ipBlockedRes.status).toBe(403);
      expect(ipBlockedRes.body.code).toBe("TENANT_IP_RESTRICTED");
    });
  });

  // =========================================================================
  // 2. 2FA Challenge Enforcement
  // =========================================================================
  describe("2FA Challenge Enforcement", () => {
    it("issues TOTP challenge without access token on both /login and /unlock when TOTP is enrolled", async () => {
      const app = makeAuthApp();
      mockPrisma.user.findUnique.mockResolvedValue(
        buildUserFixture({ twoFactorEnabled: true, twoFactorSecret: "JBSWY3DPEHPK3PXP" })
      );

      for (const endpoint of ["/api/auth/login", "/api/auth/unlock"]) {
        const res = await sendRequest(app, "POST", endpoint, {
          body: { email: "alice@acme.com", password: "ValidPass#2026" },
        });
        expect(res.status).toBe(200);
        expect(res.body.requires2FA).toBe(true);
        expect(res.body.twoFactorMethod).toBe("TOTP");
        expect(res.body.mfaToken).toBeTruthy();
        expect(res.body.token).toBeUndefined();
      }
    });

    it("enforces mandatory Email OTP when 2FA is active and never leaks devOtp in NODE_ENV=production", async () => {
      process.env.ENABLE_2FA = "true";
      process.env.MANDATORY_2FA = "true";
      process.env.NODE_ENV = "production";
      const app = makeAuthApp();

      const res = await sendRequest(app, "POST", "/api/auth/login", {
        body: { email: "alice@acme.com", password: "ValidPass#2026" },
      });

      expect(res.status).toBe(200);
      expect(res.body.requires2FA).toBe(true);
      expect(res.body.twoFactorMethod).toBe("EMAIL_OTP");
      expect(res.body.mfaToken).toBeTruthy();
      expect(res.body.token).toBeUndefined();
      expect(res.body.devOtp).toBeUndefined();
      expect(mockCreateOrReplaceOtp).toHaveBeenCalledWith("u-alice");
    });

    it("rejects mfaPending tokens in requireAuth and completes login only after valid /2fa/verify-login", async () => {
      const app = makeAuthApp();
      app.get("/api/protected/ping", requireAuth, (_req, res) => res.json({ ok: true }));

      const mfaToken = generateMfaToken({ userId: "u-alice", email: "alice@acme.com", method: "totp" });

      // 1a. Real generateMfaToken (purpose: "2fa-login", no sessionId) CANNOT bypass requireAuth
      const bypassRes = await sendRequest(app, "GET", "/api/protected/ping", {
        headers: { authorization: `Bearer ${mfaToken}` },
      });
      expect(bypassRes.status).toBe(401);
      expect(bypassRes.body.code).toBe("SESSION_REQUIRED");

      // 1b. Legacy mfaPending token CANNOT bypass requireAuth even with an active sessionId
      const mfaPendingJwt = makeSessionJwt({ mfaPending: true });
      const pendingBypassRes = await sendRequest(app, "GET", "/api/protected/ping", {
        headers: { authorization: `Bearer ${mfaPendingJwt}` },
      });
      expect(pendingBypassRes.status).toBe(401);
      expect(pendingBypassRes.body.error).toContain("two-factor");

      // 2. Wrong TOTP/OTP code rejected with 400
      mockPrisma.user.findUnique.mockResolvedValue(
        buildUserFixture({ twoFactorEnabled: true, twoFactorSecret: "JBSWY3DPEHPK3PXP" })
      );
      const badCodeRes = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
        body: { mfaToken, code: "000000" },
      });
      expect(badCodeRes.status).toBe(400);

      // 3. Invalid/expired mfaToken rejected with 401
      const badTokenRes = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
        body: { mfaToken: "not-a-valid-mfa-jwt", code: "112233" },
      });
      expect(badTokenRes.status).toBe(401);

      // 4. Valid TOTP code issues full hybrid session token + creates DeviceSession
      const okRes = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
        body: { mfaToken, code: "112233" },
      });
      expect(okRes.status).toBe(200);
      expect(okRes.body.token).toBeTruthy();
      expect(okRes.body.sessionId).toBe("sess-created-1");
      expect(mockPrisma.deviceSession.create).toHaveBeenCalledTimes(1);
    });
  });

  // =========================================================================
  // 3. Per-Account Progressive Brute-Force Lockout (423)
  // =========================================================================
  describe("Brute-Force Lockout (423 ACCOUNT_LOCKED)", () => {
    it("locks targeted account after 5 failed attempts with 423 + Retry-After while leaving other accounts unaffected", async () => {
      const app = makeAuthApp();

      // 4 failed attempts -> 401
      for (let i = 1; i <= 4; i++) {
        const res = await sendRequest(app, "POST", "/api/auth/login", {
          body: { email: "alice@acme.com", password: "WrongPassword!" },
        });
        expect(res.status, `Attempt ${i} should be 401`).toBe(401);
      }

      // 5th failed attempt triggers Tier-1 lockout -> 423 ACCOUNT_LOCKED
      const fifth = await sendRequest(app, "POST", "/api/auth/login", {
        body: { email: "alice@acme.com", password: "WrongPassword!" },
      });
      expect(fifth.status).toBe(423);
      expect(fifth.body.code).toBe("ACCOUNT_LOCKED");
      expect(Number(fifth.headers["retry-after"])).toBeGreaterThan(0);
      expect(checkAccountLockout("alice@acme.com").locked).toBe(true);

      // Subsequent attempt with CORRECT password is blocked BEFORE password hashing/verification
      mockVerifyPassword.mockClear();
      const lockedLogin = await sendRequest(app, "POST", "/api/auth/login", {
        body: { email: "alice@acme.com", password: "ValidPass#2026" },
      });
      expect(lockedLogin.status).toBe(423);
      expect(lockedLogin.body.code).toBe("ACCOUNT_LOCKED");
      expect(mockVerifyPassword).not.toHaveBeenCalled();

      // /unlock is equally locked with 423 for the same account
      const lockedUnlock = await sendRequest(app, "POST", "/api/auth/unlock", {
        body: { email: "alice@acme.com", password: "ValidPass#2026" },
      });
      expect(lockedUnlock.status).toBe(423);
      expect(lockedUnlock.body.code).toBe("ACCOUNT_LOCKED");

      // Colleague Bob on the same office IP is completely unaffected -> 200
      const bobRes = await sendRequest(app, "POST", "/api/auth/login", {
        body: { email: "bob@acme.com", password: "ValidPass#2026" },
      });
      expect(bobRes.status).toBe(200);
      expect(bobRes.body.success).toBe(true);
      expect(bobRes.body.token).toBeTruthy();
    });
  });

  // =========================================================================
  // 4. DeviceSession Verification, Atomic Rotation, Reuse Detection & Revocation
  // =========================================================================
  describe("DeviceSession Verification, Rotation & Revocation", () => {
    it("enforces authoritative DeviceSession checks in requireAuth (missing, not found, revoked, expired, user mismatch)", async () => {
      const app = express();
      app.use(express.json());
      app.get("/api/secure/me", requireAuth, (req: any, res) =>
        res.json({ userId: req.user.userId, sessionId: req.user.sessionId })
      );

      // 1. Missing sessionId in JWT -> 401 SESSION_REQUIRED
      const noSessJwt = makeSessionJwt({ sessionId: undefined });
      const r1 = await sendRequest(app, "GET", "/api/secure/me", {
        headers: { authorization: `Bearer ${noSessJwt}` },
      });
      expect(r1.status).toBe(401);
      expect(r1.body.code).toBe("SESSION_REQUIRED");

      // 2. Non-existent sessionId -> 401 SESSION_NOT_FOUND
      const missingJwt = makeSessionJwt({ sessionId: "sess-nonexistent" });
      const r2 = await sendRequest(app, "GET", "/api/secure/me", {
        headers: { authorization: `Bearer ${missingJwt}` },
      });
      expect(r2.status).toBe(401);
      expect(r2.body.code).toBe("SESSION_NOT_FOUND");

      // 3. Revoked session -> 401 SESSION_REVOKED
      mockPrisma.deviceSession.findUnique.mockResolvedValueOnce({
        id: "sess-revoked",
        userId: "u-alice",
        tenantId: "t1",
        revoked: true,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      const r3 = await sendRequest(app, "GET", "/api/secure/me", {
        headers: { authorization: `Bearer ${makeSessionJwt({ sessionId: "sess-revoked" })}` },
      });
      expect(r3.status).toBe(401);
      expect(r3.body.code).toBe("SESSION_REVOKED");

      // 4. Expired session -> 401 SESSION_EXPIRED
      mockPrisma.deviceSession.findUnique.mockResolvedValueOnce({
        id: "sess-expired",
        userId: "u-alice",
        tenantId: "t1",
        revoked: false,
        expiresAt: new Date(Date.now() - 10_000),
      });
      const r4 = await sendRequest(app, "GET", "/api/secure/me", {
        headers: { authorization: `Bearer ${makeSessionJwt({ sessionId: "sess-expired" })}` },
      });
      expect(r4.status).toBe(401);
      expect(r4.body.code).toBe("SESSION_EXPIRED");

      // 5. Session belonging to a different user -> 401 SESSION_USER_MISMATCH
      mockPrisma.deviceSession.findUnique.mockResolvedValueOnce({
        id: "sess-bob",
        userId: "u-bob",
        tenantId: "t1",
        revoked: false,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      const r5 = await sendRequest(app, "GET", "/api/secure/me", {
        headers: { authorization: `Bearer ${makeSessionJwt({ sessionId: "sess-bob" })}` },
      });
      expect(r5.status).toBe(401);
      expect(r5.body.code).toBe("SESSION_USER_MISMATCH");

      // 6. Active matching session -> 200
      const r6 = await sendRequest(app, "GET", "/api/secure/me", {
        headers: { authorization: `Bearer ${makeSessionJwt()}` },
      });
      expect(r6.status).toBe(200);
      expect(r6.body.sessionId).toBe("sess-active-1");
    });

    it("rotates refresh tokens atomically and immediately revokes the session on token reuse detection", async () => {
      const app = makeAuthApp();

      // 1. Valid refresh token rotates cleanly -> 200 with new access & refresh tokens
      const okRefresh = await sendRequest(app, "POST", "/api/auth/refresh", {
        body: { sessionId: "sess-active-1", refreshToken: "valid-refresh-token-v1" },
      });
      expect(okRefresh.status).toBe(200);
      expect(okRefresh.body.token).toBeTruthy();
      expect(okRefresh.body.refreshToken).toBeTruthy();
      expect(okRefresh.body.refreshToken).not.toBe("valid-refresh-token-v1");
      expect(mockPrisma.deviceSession.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "sess-active-1",
            refreshTokenHash: hashRefreshToken("valid-refresh-token-v1"),
            revoked: false,
          }),
        })
      );

      // 2. Stale/reused refresh token triggers reuse-attack detection -> revokes session & returns 401
      const reuseRes = await sendRequest(app, "POST", "/api/auth/refresh", {
        body: { sessionId: "sess-active-1", refreshToken: "stale-stolen-refresh-token" },
      });
      expect(reuseRes.status).toBe(401);
      expect(mockPrisma.deviceSession.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "sess-active-1" },
          data: expect.objectContaining({ revoked: true }),
        })
      );
    });

    it("scopes session revocation strictly to owner and revokes session on /logout & /sessions/revoke-all", async () => {
      const app = makeAuthApp();
      const aliceJwt = makeSessionJwt();

      // Cannot revoke another user's session -> 404
      mockPrisma.deviceSession.findUnique.mockImplementation(async ({ where }: any) => {
        if (
          where?.id === "sess-active-1" ||
          where?.id === "sess-active-2" ||
          where?.id === "sess-active-3"
        ) {
          return {
            id: where.id,
            userId: "u-alice",
            tenantId: "t1",
            revoked: false,
            expiresAt: new Date(Date.now() + 3600_000),
          };
        }
        if (where?.id === "sess-other-user") {
          return {
            id: "sess-other-user",
            userId: "u-bob",
            tenantId: "t1",
            revoked: false,
            expiresAt: new Date(Date.now() + 3600_000),
          };
        }
        return null;
      });

      const foreignRevoke = await sendRequest(app, "DELETE", "/api/auth/sessions/sess-other-user", {
        headers: { authorization: `Bearer ${aliceJwt}` },
      });
      expect(foreignRevoke.status).toBe(404);

      // Own session revocation succeeds -> 200, and FIX-068 security-cache immediately blocks reuse -> 401
      const ownRevoke = await sendRequest(app, "DELETE", "/api/auth/sessions/sess-active-1", {
        headers: { authorization: `Bearer ${aliceJwt}` },
      });
      expect(ownRevoke.status).toBe(200);
      expect(ownRevoke.body.success).toBe(true);

      const postRevokeReuse = await sendRequest(app, "POST", "/api/auth/sessions/revoke-all", {
        headers: { authorization: `Bearer ${aliceJwt}` },
      });
      expect(postRevokeReuse.status).toBe(401);

      // Revoke-all from an active session revokes all active sessions for caller
      const aliceJwt2 = makeSessionJwt({ sessionId: "sess-active-2" });
      mockPrisma.deviceSession.findMany.mockResolvedValueOnce([
        { id: "sess-active-2", tenantId: "t1" },
      ]);
      const prevUpdateManyImpl = mockPrisma.deviceSession.updateMany.getMockImplementation();
      mockPrisma.deviceSession.updateMany.mockImplementation(async (args: any) => {
        if (args?.where?.userId === "u-alice") return { count: 3 };
        return { count: 1 };
      });
      const revokeAll = await sendRequest(app, "POST", "/api/auth/sessions/revoke-all", {
        headers: { authorization: `Bearer ${aliceJwt2}` },
      });
      if (prevUpdateManyImpl) mockPrisma.deviceSession.updateMany.mockImplementation(prevUpdateManyImpl);
      else mockPrisma.deviceSession.updateMany.mockResolvedValue({ count: 1 });
      expect(revokeAll.status).toBe(200);
      expect(revokeAll.body.revokedCount).toBe(3);

      // Logout from an active session revokes active session + push subscription
      const aliceJwt3 = makeSessionJwt({ sessionId: "sess-active-3" });
      const logoutRes = await sendRequest(app, "POST", "/api/auth/logout", {
        headers: { authorization: `Bearer ${aliceJwt3}` },
        body: { deviceId: "dev-push-1" },
      });
      expect(logoutRes.status).toBe(200);
      expect(mockPushSubscriptionStore.revokeDeviceSubscription).toHaveBeenCalledWith(
        "t1",
        "u-alice",
        "dev-push-1"
      );
    });
  });

  // =========================================================================
  // 5. ?token= Query-Param Isolation
  // =========================================================================
  describe("?token= Query-Parameter Isolation", () => {
    it("blocks ?token= on JSON APIs, mutations, and traversal paths while allowing GET/HEAD on allowlisted streams/downloads", async () => {
      const app = express();
      app.use(express.json());
      app.use(parseCookiesMiddleware);
      app.all("*", requireAuth, (req: any, res) => res.json({ ok: true, userId: req.user.userId }));

      const token = makeSessionJwt();

      // Blocked: standard JSON API routes
      for (const blockedPath of [
        `/api/auth/sessions?token=${token}`,
        `/api/employees?token=${token}`,
        `/api/expenses/claims?token=${token}`,
        `/api/v1/files/f1/download/../../employees?token=${token}`,
        `/api/v1/files/%2e%2e/employees?token=${token}`,
      ]) {
        const res = await sendRequest(app, "GET", blockedPath);
        expect(res.status, `Expected 401 for ${blockedPath}`).toBe(401);
        expect(res.body.code).toBe("QUERY_TOKEN_NOT_ALLOWED");
      }

      // Blocked: state-changing HTTP verbs even on allowlisted download path
      for (const verb of ["POST", "PUT", "DELETE"]) {
        const res = await sendRequest(app, verb, `/api/v1/files/f1/download?token=${token}`);
        expect(res.status, `Expected 401 for ${verb}`).toBe(401);
        expect(res.body.code).toBe("QUERY_TOKEN_NOT_ALLOWED");
      }

      // Allowed: GET & HEAD on explicit download/stream/PDF/SSE allowlist
      for (const allowedPath of [
        `/api/v1/files/f1/stream?token=${token}`,
        `/api/payroll/statutory/filings/fil-9/download?token=${token}`,
        `/api/payroll/disbursement/batches/bat-7/download?token=${token}`,
        `/api/invoices/inv-5/pdf?token=${token}`,
        `/api/notifications/stream?token=${token}`,
      ]) {
        const res = await sendRequest(app, "GET", allowedPath);
        expect(res.status, `Expected 200 for ${allowedPath}`).toBe(200);
        expect(res.body.userId).toBe("u-alice");
      }

      const headRes = await sendRequest(app, "HEAD", `/api/v1/files/f1/stream?token=${token}`);
      expect(headRes.status).toBe(200);

      // Auth cookie / Bearer header works on standard JSON API even if ?token= is ignored
      const cookieRes = await sendRequest(app, "GET", "/api/employees", {
        headers: { cookie: `hrms_auth_token=${token}` },
      });
      expect(cookieRes.status).toBe(200);
      expect(cookieRes.body.userId).toBe("u-alice");
    });
  });
});
