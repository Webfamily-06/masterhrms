import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import jwt from "jsonwebtoken";
import speakeasy from "speakeasy";

const REPO_ROOT = path.resolve(__dirname, "../../..");

const {
  mockPrisma,
  mockSettingsStore,
  mockOtpRows,
  mockResetTokens,
  mockVerifyPassword,
  mockHashPassword,
  mockCheckTenantIpAccess,
  mockCheckPartnerLoginApproval,
  mockSendTwoFactorOtpEmail,
  mockSendPasswordResetEmail,
  mockSendEmailVerificationEmail,
  mockSendPasswordChangedEmail,
  mockSendTwoFactorSecurityEmail,
} = vi.hoisted(() => {
  const settingsStore = new Map<string, any>();
  const otpRows: Array<{
    id: string;
    userId: string;
    codeHash: string;
    attemptCount: number;
    usedAt: Date | null;
    verifiedAt: Date | null;
    expiresAt: Date;
    createdAt: Date;
  }> = [];
  const resetTokens = new Map<
    string,
    { id: string; user_id: string; token_hash: string; expires_at: Date; used_at: Date | null }
  >();

  const matchesOtpWhere = (r: any, where: any): boolean => {
    if (!where) return true;
    if (where.id && r.id !== where.id) return false;
    if (where.userId && r.userId !== where.userId) return false;
    if (where.usedAt === null && r.usedAt !== null) return false;
    if (where.expiresAt?.gt && !(r.expiresAt.getTime() > where.expiresAt.gt.getTime())) return false;
    if (typeof where.attemptCount?.lt === "number" && !(r.attemptCount < where.attemptCount.lt)) return false;
    if (where.codeHash?.startsWith && !r.codeHash.startsWith(where.codeHash.startsWith)) return false;
    if (where.OR) {
      const matched = where.OR.some((clause: any) => {
        if (clause.codeHash?.startsWith) return r.codeHash.startsWith(clause.codeHash.startsWith);
        if (clause.NOT?.codeHash?.contains) return !r.codeHash.includes(clause.NOT.codeHash.contains);
        return false;
      });
      if (!matched) return false;
    }
    return true;
  };

  const settingKey = (scope: string, scopeId: string, group: string, key: string) =>
    `${scope}:${scopeId}:${group}:${key}`;

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $queryRawUnsafe: vi.fn(async (sql: string, ...params: any[]) => {
      // Atomic single-use handoff consume
      if (sql.includes("DELETE FROM settings") && sql.includes("RETURNING value_json")) {
        const k = settingKey("GLOBAL", params[0], params[1], params[2]);
        if (settingsStore.has(k)) {
          const row = settingsStore.get(k);
          settingsStore.delete(k);
          return [{ value_json: row.valueJson }];
        }
        return [];
      }
      // Atomic single-use password_reset_tokens consume
      if (sql.includes("UPDATE password_reset_tokens SET used_at = NOW()") && sql.includes("RETURNING id")) {
        const [tokenHash, userId] = params;
        const now = Date.now();
        for (const rec of resetTokens.values()) {
          if (
            rec.token_hash === tokenHash &&
            rec.user_id === userId &&
            rec.used_at === null &&
            rec.expires_at.getTime() > now
          ) {
            rec.used_at = new Date();
            return [{ id: rec.id }];
          }
        }
        return [];
      }
      return [];
    }),
    $executeRawUnsafe: vi.fn(async (sql: string, ...params: any[]) => {
      if (sql.includes("INSERT INTO password_reset_tokens")) {
        const [id, userId, tokenHash, expiresAt] = params;
        resetTokens.set(id, {
          id,
          user_id: userId,
          token_hash: tokenHash,
          expires_at: new Date(expiresAt),
          used_at: null,
        });
        return 1;
      }
      if (sql.includes("UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1")) {
        const [userId] = params;
        let count = 0;
        for (const rec of resetTokens.values()) {
          if (rec.user_id === userId && rec.used_at === null) {
            rec.used_at = new Date();
            count++;
          }
        }
        return count;
      }
      return 0;
    }),
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const k = settingKey(where.scope, where.scopeId, where.group, where.key);
        return settingsStore.get(k) || null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const results: any[] = [];
        for (const row of settingsStore.values()) {
          if (where?.scope && row.scope !== where.scope) continue;
          if (where?.scopeId && row.scopeId !== where.scopeId) continue;
          if (where?.group && row.group !== where.group) continue;
          results.push(row);
        }
        return results;
      }),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `set-${settingsStore.size + 1}`, ...data };
        settingsStore.set(settingKey(row.scope, row.scopeId, row.group, row.key), row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, row] of settingsStore.entries()) {
          if (row.id === where.id) {
            const updated = { ...row, ...data };
            settingsStore.set(k, updated);
            return updated;
          }
        }
        return null;
      }),
      delete: vi.fn(async ({ where }: any) => {
        for (const [k, row] of settingsStore.entries()) {
          if (row.id === where.id) {
            settingsStore.delete(k);
            return row;
          }
        }
        return null;
      }),
    },
    twoFactorOtp: {
      create: vi.fn(async ({ data }: any) => {
        const row = {
          id: `otp-${otpRows.length + 1}`,
          attemptCount: 0,
          usedAt: null,
          verifiedAt: null,
          createdAt: new Date(),
          ...data,
        };
        otpRows.push(row);
        return row;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const filtered = otpRows
          .filter((r) => matchesOtpWhere(r, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return filtered[0] || null;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const r of otpRows) {
          if (!matchesOtpWhere(r, where)) continue;
          if (data?.attemptCount?.increment) {
            r.attemptCount += Number(data.attemptCount.increment);
          }
          for (const [k, v] of Object.entries(data || {})) {
            if (k === "attemptCount" && typeof v === "object" && v !== null && "increment" in (v as any)) {
              continue;
            }
            (r as any)[k] = v;
          }
          count++;
        }
        return { count };
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        const before = otpRows.length;
        for (let i = otpRows.length - 1; i >= 0; i--) {
          if (!where?.userId || otpRows[i].userId === where.userId) {
            otpRows.splice(i, 1);
          }
        }
        return { count: before - otpRows.length };
      }),
    },
    payrollApprovalGuardrail: {
      findUnique: vi.fn(async () => null),
    },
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
    cmsPage: {
      findUnique: vi.fn(async () => null),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async () => null),
    },
    userPermissionOverride: {
      findMany: vi.fn(async () => []),
    },
    userOAuthAccount: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "oauth-link-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    user: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    employee: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    profile: {
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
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
    outboxEvent: {
      create: vi.fn(async () => ({ id: "outbox-1" })),
    },
    loginHistory: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({ id: "lh-1", ...data })),
    },
  };

  return {
    mockPrisma: dbOps,
    mockSettingsStore: settingsStore,
    mockOtpRows: otpRows,
    mockResetTokens: resetTokens,
    mockVerifyPassword: vi.fn(async (pw: string) => pw === "ValidPass#2026"),
    mockHashPassword: vi.fn(async () => "$argon2id$v=19$m=65536,t=3,p=1$mockhash"),
    mockCheckTenantIpAccess: vi.fn(async () => ({ allowed: true, clientIp: "127.0.0.1" })),
    mockCheckPartnerLoginApproval: vi.fn(async () => ({ allowed: true })),
    mockSendTwoFactorOtpEmail: vi.fn(async () => ({ success: true })),
    mockSendPasswordResetEmail: vi.fn(async () => ({ success: true })),
    mockSendEmailVerificationEmail: vi.fn(async () => ({ success: true })),
    mockSendPasswordChangedEmail: vi.fn(async () => ({ success: true })),
    mockSendTwoFactorSecurityEmail: vi.fn(async () => ({ success: true })),
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockPrisma,
  getTenantContext: () => null,
}));
vi.mock("../lib/password-worker-pool", () => ({
  verifyPasswordQueued: mockVerifyPassword,
  hashPasswordQueued: mockHashPassword,
  isLegacyBcryptHash: vi.fn(() => false),
  PasswordQueueOverloadedError: class extends Error {
    code = "LOGIN_QUEUE_OVERLOADED";
    retryAfterSeconds = 5;
  },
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
vi.mock("../services/push-subscription.store", () => ({
  PushSubscriptionStore: { revokeDeviceSubscription: vi.fn(async () => undefined) },
}));
vi.mock("../lib/email", async () => {
  const actual = await vi.importActual<typeof import("../lib/email")>("../lib/email");
  return {
    ...actual,
    sendTwoFactorOtpEmail: mockSendTwoFactorOtpEmail,
    sendPasswordResetEmail: mockSendPasswordResetEmail,
    sendEmailVerificationEmail: mockSendEmailVerificationEmail,
    sendWelcomeEmail: vi.fn(async () => ({ success: true })),
    sendPasswordChangedEmail: mockSendPasswordChangedEmail,
    sendTwoFactorSecurityEmail: mockSendTwoFactorSecurityEmail,
    sendTrialActivatedEmail: vi.fn(async () => ({ success: true })),
  };
});

import {
  authRouter,
  resolveTrustedAppOrigin,
  persistHandoffCodeRecord,
  clearHandoffCodeStore,
} from "../routes/auth.routes";
import { OAuthFactory, MOBILE_OAUTH_ALLOWED_REDIRECT } from "../services/factories/oauth.factory";
import {
  TwoFactorService,
  resetTwoFactorSecurityCachesForTest,
  createHashedBackupCodeEntries,
} from "../modules/two-factor-auth/two-factor.service";
import { createOrReplaceOtp, verifyOtpCode, checkResendEligibility } from "../lib/otp";
import { generateMfaToken, verifyMfaToken, verifyToken } from "../lib/jwt";
import { invalidateAuthCache } from "../middleware/auth";
import { clearRevokedTokensForTest } from "../lib/security-cache";
import { resetAllAccountLockoutsForTest } from "../lib/login-protection";
import { detectSuspiciousNewDevice } from "../services/login-history.service";
import { encryptSecret } from "../services/settings/settings.service";
import { requireTurnstile } from "../middleware/turnstile.middleware";
import { TurnstileService } from "../services/security/turnstile.service";
import { sendTwoFactorOtpEmail as realSendTwoFactorOtpEmail } from "../lib/email";

const TEST_JWT_SECRET = "phase1-module1-auth-security-vitest-secret-32chars!!";

async function sendRequest(
  app: express.Express,
  method: string,
  reqPath: string,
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
          path: reqPath,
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

function makeAuthApp() {
  const app = express();
  app.use(express.json());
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
    twoFactorBackupCodes: null,
    profile: { tenantId: "t1", fullName: "Alice Employee", tenant: { id: "t1", slug: "acme", name: "Acme", isOnboarded: true } },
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

describe("Phase 1 — Module 1: Authentication & Identity Management Security Suite (16 Findings)", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingsStore.clear();
    mockOtpRows.length = 0;
    mockResetTokens.clear();
    clearHandoffCodeStore();
    clearRevokedTokensForTest();
    invalidateAuthCache();
    resetAllAccountLockoutsForTest();
    resetTwoFactorSecurityCachesForTest();
    TurnstileService.clearCache();

    process.env = { ...origEnv };
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.BASE_DOMAIN = "masterhrms.com";
    process.env.FRONTEND_URL = "https://www.masterhrms.com";
    process.env.ENABLE_2FA = "false";
    process.env.TURNSTILE_ENABLED = "false";

    mockCheckTenantIpAccess.mockResolvedValue({ allowed: true, clientIp: "127.0.0.1" });
    mockCheckPartnerLoginApproval.mockResolvedValue({ allowed: true });
    mockPrisma.payrollApprovalGuardrail.findUnique.mockResolvedValue(null);
    mockPrisma.deviceSession.findUnique.mockImplementation(async ({ where }: any) => {
      if (where?.id === "sess-active-1") {
        return {
          id: "sess-active-1",
          userId: "u-alice",
          tenantId: "t1",
          revoked: false,
          expiresAt: new Date(Date.now() + 3600_000),
        };
      }
      return null;
    });
    mockPrisma.user.findUnique.mockImplementation(async ({ where }: any) => {
      if (where?.email === "alice@acme.com" || where?.id === "u-alice") {
        return buildUserFixture();
      }
      return null;
    });
  });

  afterEach(() => {
    process.env = { ...origEnv };
    vi.restoreAllMocks();
  });

  // =========================================================================
  // 1. P0-AUTH-001: Origin Poisoning Rejected
  // =========================================================================
  it("P0-AUTH-001: rejects attacker Origin & malformed Referer headers in password reset & verification URLs", async () => {
    // Direct helper tests
    const poisoned = resolveTrustedAppOrigin(
      { headers: { origin: "https://evil-phisher.com", referer: "https://evil-phisher.com/pwn" } } as any,
      "https://www.masterhrms.com"
    );
    expect(poisoned).toBe("https://www.masterhrms.com");

    const malformedReferer = resolveTrustedAppOrigin(
      { headers: { referer: "not a valid url://??" } } as any,
      "https://www.masterhrms.com"
    );
    expect(malformedReferer).toBe("https://www.masterhrms.com");

    const validSubdomain = resolveTrustedAppOrigin(
      { headers: { origin: "https://acme.masterhrms.com" } } as any,
      "https://www.masterhrms.com"
    );
    expect(validSubdomain).toBe("https://acme.masterhrms.com");

    // End-to-end /forgot-password rejects attacker Origin header
    const app = makeAuthApp();
    const res = await sendRequest(app, "POST", "/api/auth/forgot-password", {
      headers: { origin: "https://attacker.evil.example", referer: "javascript:alert(1)" },
      body: { email: "alice@acme.com" },
    });
    expect(res.status).toBe(200);
    expect(mockSendPasswordResetEmail).toHaveBeenCalledTimes(1);
    const sentArgs = mockSendPasswordResetEmail.mock.calls[0][0] as any;
    expect(sentArgs.resetUrl.startsWith("https://www.masterhrms.com/")).toBe(true);
    expect(sentArgs.resetUrl).not.toContain("attacker.evil.example");
  });

  // =========================================================================
  // 2. P0-AUTH-002: TOTP -> Email OTP Downgrade Blocked
  // =========================================================================
  it("P0-AUTH-002: blocks /2fa/resend for TOTP accounts and prevents Email OTP fallback in /2fa/verify-login", async () => {
    const totpSecret = speakeasy.generateSecret({ length: 20 }).base32;
    const enc = encryptSecret(totpSecret);
    const encryptedStr = `${enc.iv}:${enc.authTag}:${enc.ciphertext}`;

    mockPrisma.user.findUnique.mockResolvedValue(
      buildUserFixture({
        twoFactorEnabled: true,
        twoFactorSecret: encryptedStr,
      })
    );

    const app = makeAuthApp();
    const mfaToken = generateMfaToken({ userId: "u-alice", email: "alice@acme.com", method: "totp" });

    // 1. /2fa/resend MUST reject with 400 TOTP_RESEND_NOT_APPLICABLE
    const resendRes = await sendRequest(app, "POST", "/api/auth/2fa/resend", {
      body: { mfaToken },
    });
    expect(resendRes.status).toBe(400);
    expect(resendRes.body.code).toBe("TOTP_RESEND_NOT_APPLICABLE");

    // 2. Even if an active login_2fa Email OTP exists in DB, /2fa/verify-login MUST NOT fall back to it!
    const { otp: emailOtp } = await createOrReplaceOtp("u-alice", "login_2fa");
    const downgradeAttempt = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
      body: { mfaToken, code: emailOtp },
    });
    expect(downgradeAttempt.status).toBe(400);

    // 3. Real RFC 6238 TOTP code succeeds
    const validTotp = speakeasy.totp({ secret: totpSecret, encoding: "base32" });
    const okRes = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
      body: { mfaToken, code: validTotp },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.token).toBeTruthy();
  });

  // =========================================================================
  // 3. P0-AUTH-003: Mobile OAuth Deep-Link, Handoff, Super Admin & 2FA Guards
  // =========================================================================
  it("P0-AUTH-003: allows masterhrms://auth/login ONLY for mobile, rejects arbitrary schemes, and returns refreshToken+sessionId on mobile handoff while blocking super_admin", async () => {
    expect(
      OAuthFactory.sanitizeReturnOrigin("masterhrms://auth/login", "https://www.masterhrms.com", {
        allowMobileScheme: true,
      })
    ).toBe(MOBILE_OAUTH_ALLOWED_REDIRECT);

    // Without mobile flag, custom scheme is rejected
    expect(
      OAuthFactory.sanitizeReturnOrigin("masterhrms://auth/login", "https://www.masterhrms.com")
    ).toBe("https://www.masterhrms.com");

    // Arbitrary custom schemes ALWAYS rejected even with allowMobileScheme: true
    for (const bad of ["evil://steal", "javascript:alert(1)", "masterhrms://evil/path", "masterhrms://auth/login@evil.com"]) {
      expect(
        OAuthFactory.sanitizeReturnOrigin(bad, "https://www.masterhrms.com", { allowMobileScheme: true })
      ).toBe("https://www.masterhrms.com");
    }

    const app = makeAuthApp();

    // Mobile exchange-handoff returns refreshToken + sessionId for normal tenant user
    const handoffEmp = await persistHandoffCodeRecord({
      userId: "u-alice",
      tenantId: "t1",
      token: makeSessionJwt(),
      refreshToken: "mobile-refresh-tok-1",
      sessionId: "sess-active-1",
      roles: ["employee"],
      redirect: "/me/dashboard",
    });

    const empExchange = await sendRequest(app, "POST", "/api/auth/exchange-handoff", {
      headers: { "x-client-platform": "mobile" },
      body: { code: handoffEmp.code, client: "mobile" },
    });
    expect(empExchange.status).toBe(200);
    expect(empExchange.body.token).toBeTruthy();
    expect(empExchange.body.refreshToken).toBe("mobile-refresh-tok-1");
    expect(empExchange.body.sessionId).toBe("sess-active-1");

    // Mobile exchange-handoff blocks super_admin with 403 SUPER_ADMIN_MOBILE_ACCESS_DENIED
    const handoffSuper = await persistHandoffCodeRecord({
      userId: "u-super",
      tenantId: null,
      token: makeSessionJwt({ userId: "u-super", roles: ["super_admin"] }),
      refreshToken: "super-refresh",
      sessionId: "sess-super",
      roles: ["super_admin"],
    });
    const superExchange = await sendRequest(app, "POST", "/api/auth/exchange-handoff", {
      headers: { "x-client-platform": "mobile" },
      body: { code: handoffSuper.code, client: "mobile" },
    });
    expect(superExchange.status).toBe(403);
    expect(superExchange.body.code).toBe("SUPER_ADMIN_MOBILE_ACCESS_DENIED");

    // OAuth 2FA handoff returns requires2FA + mfaToken without Set-Cookie or access token
    const mfaHandoff = await persistHandoffCodeRecord({
      userId: "u-alice",
      tenantId: "t1",
      token: "",
      roles: ["employee"],
      requires2FA: true,
      mfaToken: generateMfaToken({ userId: "u-alice", email: "alice@acme.com", method: "totp" }),
      twoFactorMethod: "TOTP",
      maskedEmail: "a••••e@acme.com",
      email: "alice@acme.com",
    });
    const mfaExchange = await sendRequest(app, "POST", "/api/auth/exchange-handoff", {
      headers: { "x-client-platform": "mobile" },
      body: { code: mfaHandoff.code, client: "mobile" },
    });
    expect(mfaExchange.status).toBe(200);
    expect(mfaExchange.body.requires2FA).toBe(true);
    expect(mfaExchange.body.mfaToken).toBeTruthy();
    expect(mfaExchange.body.token).toBeUndefined();
    expect(mfaExchange.headers["set-cookie"]).toBeUndefined();

    // Live OAuth callback tests: mobile deep-link redirect, 2FA mfaToken issuance, status/disabled/super_admin/Google-SSO blocks
    process.env.GOOGLE_CLIENT_ID = "google-client-id-test";
    process.env.GOOGLE_CLIENT_SECRET = "google-client-secret-test";
    OAuthFactory.invalidate();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
      const u = String(url);
      if (u.includes("oauth2.googleapis.com/token")) {
        return { json: async () => ({ access_token: "g-access-tok" }) } as any;
      }
      if (u.includes("googleapis.com/oauth2/v2/userinfo")) {
        return {
          json: async () => ({ id: "google-sub-1", email: "alice@acme.com", name: "Alice Google" }),
        } as any;
      }
      throw new Error(`Unexpected fetch URL: ${u}`);
    });

    const mobileState = OAuthFactory.createSignedState({
      mode: "login",
      provider: "google",
      client: "mobile",
      returnOrigin: MOBILE_OAUTH_ALLOWED_REDIRECT,
    });

    // 3a. Mobile OAuth with 2FA enabled redirects to masterhrms://auth/login?code=...&requires2FA=true (NO Set-Cookie!)
    mockPrisma.user.findFirst.mockResolvedValueOnce(
      buildUserFixture({ twoFactorEnabled: true, twoFactorSecret: null })
    );
    const cb2fa = await sendRequest(
      app,
      "GET",
      `/api/auth/oauth/google/callback?code=g-auth-code&state=${encodeURIComponent(mobileState)}`
    );
    expect(cb2fa.status).toBe(302);
    expect(String(cb2fa.headers.location)).toContain("masterhrms://auth/login?");
    expect(String(cb2fa.headers.location)).toContain("requires2FA=true");
    expect(cb2fa.headers["set-cookie"]).toBeUndefined();

    // 3b. Mobile OAuth blocks super_admin
    mockPrisma.user.findFirst.mockResolvedValueOnce(
      buildUserFixture({
        id: "u-super",
        roles: [{ role: "super_admin", tenantId: null }],
        profile: { tenantId: null, fullName: "Root" },
        employees: [],
      })
    );
    const cbSuper = await sendRequest(
      app,
      "GET",
      `/api/auth/oauth/google/callback?code=g-auth-code&state=${encodeURIComponent(mobileState)}`
    );
    expect(cbSuper.status).toBe(302);
    expect(String(cbSuper.headers.location)).toContain("masterhrms://auth/login?error=");
    expect(String(cbSuper.headers.location)).toContain("Super");

    // 3c. OAuth blocks suspended employee
    mockPrisma.user.findFirst.mockResolvedValueOnce(
      buildUserFixture({ employees: [{ id: "emp-alice", tenantId: "t1", status: "suspended" }] })
    );
    const cbSusp = await sendRequest(
      app,
      "GET",
      `/api/auth/oauth/google/callback?code=g-auth-code&state=${encodeURIComponent(mobileState)}`
    );
    expect(cbSusp.status).toBe(302);
    expect(String(cbSusp.headers.location)).toContain("error=");

    // 3d. OAuth blocks tenant guardrail allowGoogleSso: false
    mockPrisma.payrollApprovalGuardrail.findUnique.mockResolvedValueOnce({
      tenantId: "t1",
      allowGoogleSso: false,
      require2faSignIn: false,
    });
    mockPrisma.user.findFirst.mockResolvedValueOnce(buildUserFixture());
    const cbNoSso = await sendRequest(
      app,
      "GET",
      `/api/auth/oauth/google/callback?code=g-auth-code&state=${encodeURIComponent(mobileState)}`
    );
    expect(cbNoSso.status).toBe(302);
    expect(String(cbNoSso.headers.location)).toContain("Google");

    fetchSpy.mockRestore();
  });

  // =========================================================================
  // 4. P0-AUTH-004: Production Turnstile Fail-Closed + Verified Mobile Attestation
  // =========================================================================
  it("P0-AUTH-004: blocks spoofed mobile header in production and accepts verified HMAC & single-use challenge attestation", async () => {
    process.env.NODE_ENV = "production";
    process.env.TURNSTILE_SECRET_KEY = "prod-turnstile-secret";
    process.env.MOBILE_APP_ATTESTATION_SECRET = "super-secret-mobile-hmac-key-2026";

    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRouter);
    app.post("/test/forgot", requireTurnstile("forgot_password"), (_req, res) => res.json({ ok: true }));

    // 1. Spoofed x-client-platform: mobile WITHOUT attestation -> 403 TURNSTILE_TOKEN_MISSING
    const spoofed = await sendRequest(app, "POST", "/test/forgot", {
      headers: { "x-client-platform": "mobile", "x-mobile-app": "true" },
      body: { email: "alice@acme.com" },
    });
    expect(spoofed.status).toBe(403);
    expect(spoofed.body.code).toBe("TURNSTILE_TOKEN_MISSING");

    // 2. Verified HMAC static attestation succeeds
    const ts = String(Date.now());
    const sig = crypto
      .createHmac("sha256", process.env.MOBILE_APP_ATTESTATION_SECRET)
      .update(`${ts}:/test/forgot`)
      .digest("hex");
    const attested = await sendRequest(app, "POST", "/test/forgot", {
      headers: {
        "x-client-platform": "mobile",
        "x-mobile-attestation": sig,
        "x-mobile-attestation-ts": ts,
      },
      body: { email: "alice@acme.com" },
    });
    expect(attested.status).toBe(200);
    expect(attested.body.ok).toBe(true);

    // 3. Challenge-based single-use attestation succeeds once and rejects replay!
    const chalRes = await sendRequest(app, "POST", "/api/auth/mobile-attestation/challenge", {
      headers: { "x-client-platform": "mobile" },
      body: { action: "forgot_password", path: "/test/forgot" },
    });
    expect(chalRes.status).toBe(200);
    expect(chalRes.body.token).toBeTruthy();
    expect(chalRes.body.challenge).toBeTruthy();

    const proofTs = String(Date.now());
    const proof = crypto
      .createHash("sha256")
      .update(`${chalRes.body.challenge}:forgot_password:${proofTs}`)
      .digest("hex");

    const firstUse = await sendRequest(app, "POST", "/test/forgot", {
      headers: {
        "x-client-platform": "mobile",
        "x-mobile-attestation-token": chalRes.body.token,
        "x-mobile-attestation-proof": proof,
        "x-mobile-attestation-ts": proofTs,
      },
      body: { email: "alice@acme.com" },
    });
    expect(firstUse.status).toBe(200);

    const replayUse = await sendRequest(app, "POST", "/test/forgot", {
      headers: {
        "x-client-platform": "mobile",
        "x-mobile-attestation-token": chalRes.body.token,
        "x-mobile-attestation-proof": proof,
        "x-mobile-attestation-ts": proofTs,
      },
      body: { email: "alice@acme.com" },
    });
    expect(replayUse.status).toBe(403);
  });

  // =========================================================================
  // 5. P1-AUTH-006 + P1-AUTH-008: Super Admin 2FA Portal Claim + mfaToken Single-Use Replay + Guards
  // =========================================================================
  it("P1-AUTH-006 & P1-AUTH-008: honors portal='super' in mfaToken, blocks mfaToken replay, suspended user, disabled account & IP restriction", async () => {
    const app = makeAuthApp();

    // Super Admin login with 2FA enabled embeds portal: "super" and jti
    const superUser = buildUserFixture({
      id: "u-super",
      email: "root@masterhrms.com",
      twoFactorEnabled: true,
      twoFactorSecret: null,
      profile: { tenantId: null, fullName: "Platform Root" },
      roles: [{ role: "super_admin", tenantId: null }],
      employees: [],
    });
    mockPrisma.user.findUnique.mockResolvedValue(superUser);

    const superMfaToken = generateMfaToken({
      userId: "u-super",
      email: "root@masterhrms.com",
      method: "email",
      portal: "super",
    });
    const decoded = verifyMfaToken(superMfaToken);
    expect(decoded.portal).toBe("super");
    expect(decoded.jti).toBeTruthy();

    // 1. Tenant host rejects super portal mfaToken with 404 NOT_FOUND
    const { otp: superOtp } = await createOrReplaceOtp("u-super", "login_2fa");
    const onTenantHost = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
      headers: { host: "acme.masterhrms.com" },
      body: { mfaToken: superMfaToken, code: superOtp },
    });
    expect(onTenantHost.status).toBe(404);
    expect(onTenantHost.body.code).toBe("NOT_FOUND");

    // 2. Mobile client rejects Super Admin 2FA with 403 SUPER_ADMIN_MOBILE_ACCESS_DENIED
    const onMobile = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
      headers: { "x-client-platform": "mobile" },
      body: { mfaToken: superMfaToken, code: superOtp },
    });
    expect(onMobile.status).toBe(403);
    expect(onMobile.body.code).toBe("SUPER_ADMIN_MOBILE_ACCESS_DENIED");

    // 3. Root host succeeds using embedded portal: "super" claim
    const onRoot = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
      headers: { host: "www.masterhrms.com" },
      body: { mfaToken: superMfaToken, code: superOtp },
    });
    expect(onRoot.status).toBe(200);
    expect(onRoot.body.token).toBeTruthy();

    // 4. Replaying the exact same mfaToken MUST fail with 401 MFA_TOKEN_REPLAYED
    const { otp: freshOtp } = await createOrReplaceOtp("u-super", "login_2fa");
    const replay = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
      headers: { host: "www.masterhrms.com" },
      body: { mfaToken: superMfaToken, code: freshOtp },
    });
    expect(replay.status).toBe(401);
    expect(replay.body.code).toBe("MFA_TOKEN_REPLAYED");

    // 5. Suspended employee blocked on /2fa/verify-login
    mockPrisma.user.findUnique.mockResolvedValue(
      buildUserFixture({
        employees: [{ id: "emp-alice", tenantId: "t1", status: "suspended" }],
      })
    );
    const suspMfa = generateMfaToken({ userId: "u-alice", email: "alice@acme.com", method: "email" });
    const { otp: aliceOtp } = await createOrReplaceOtp("u-alice", "login_2fa");
    const suspRes = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
      body: { mfaToken: suspMfa, code: aliceOtp },
    });
    expect(suspRes.status).toBe(403);
    expect(suspRes.body.code).toBe("EMPLOYMENT_TERMINATED");

    // 6. Workspace-disabled user blocked on /2fa/verify-login
    mockPrisma.user.findUnique.mockResolvedValue(buildUserFixture());
    mockSettingsStore.set("TENANT:t1:user_access:user_disabled:u-alice", {
      id: "dis-1",
      scope: "TENANT",
      scopeId: "t1",
      group: "user_access",
      key: "user_disabled:u-alice",
      valueJson: { disabled: true },
    });
    const disRes = await sendRequest(app, "POST", "/api/auth/2fa/verify-login", {
      body: { mfaToken: suspMfa, code: aliceOtp },
    });
    expect(disRes.status).toBe(403);
    expect(disRes.body.code).toBe("ACCOUNT_DEACTIVATED");
  });

  // =========================================================================
  // 6. P1-AUTH-007: /change-password Strong Policy, OTP Attempt Cap, Cookie Clear
  // =========================================================================
  it("P1-AUTH-007: enforces strong password policy, otp.ts 5-attempt cap & clears auth cookies on /change-password", async () => {
    const app = makeAuthApp();
    const jwtTok = makeSessionJwt();

    // 1. Weak password rejected with 400 WEAK_PASSWORD
    const weakRes = await sendRequest(app, "POST", "/api/auth/change-password", {
      headers: { authorization: `Bearer ${jwtTok}` },
      body: { currentPassword: "ValidPass#2026", newPassword: "weak", otp: "123456" },
    });
    expect(weakRes.status).toBe(400);
    expect(weakRes.body.code).toBe("WEAK_PASSWORD");

    // 2. Request OTP uses otp.ts password_change purpose & enforces 30s resend cooldown
    const req1 = await sendRequest(app, "POST", "/api/auth/change-password/request-otp", {
      headers: { authorization: `Bearer ${jwtTok}` },
      body: { currentPassword: "ValidPass#2026" },
    });
    expect(req1.status).toBe(200);

    const reqCooldown = await sendRequest(app, "POST", "/api/auth/change-password/request-otp", {
      headers: { authorization: `Bearer ${jwtTok}` },
      body: { currentPassword: "ValidPass#2026" },
    });
    expect(reqCooldown.status).toBe(429);

    // 3. Valid strong password + OTP clears auth cookies after revoking all sessions
    const { otp: validPwdOtp } = await createOrReplaceOtp("u-alice", "password_change");
    const okRes = await sendRequest(app, "POST", "/api/auth/change-password", {
      headers: { authorization: `Bearer ${jwtTok}` },
      body: {
        currentPassword: "ValidPass#2026",
        newPassword: "StrongNew#Pass2026",
        otp: validPwdOtp,
      },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.requireRelogin).toBe(true);
    const setCookies = (okRes.headers["set-cookie"] as string[] | undefined) || [];
    expect(setCookies.some((c) => c.startsWith("hrms_auth_token=;"))).toBe(true);
  });

  // =========================================================================
  // 7. P1-AUTH-009 & P1-AUTH-005: TOTP Pending Storage, Bounded Cache & Atomic Backup Code Consume
  // =========================================================================
  it("P1-AUTH-009 & P1-AUTH-005: stores pending TOTP in Setting without overwriting live secret, consumes backup codes atomically, and accepts code/token aliases", async () => {
    // Verify zero raw new Map() in two-factor.service.ts
    const tfSrc = fs.readFileSync(
      path.join(REPO_ROOT, "server/src/modules/two-factor-auth/two-factor.service.ts"),
      "utf8"
    );
    expect(tfSrc).not.toMatch(/\bnew\s+Map\s*[<(]/);

    // Existing active secret MUST NOT be overwritten by initiateTotpSetup
    const activeSecret = speakeasy.generateSecret({ length: 20 }).base32;
    const activeEnc = encryptSecret(activeSecret);
    const activeStored = `${activeEnc.iv}:${activeEnc.authTag}:${activeEnc.ciphertext}`;
    const rawBackupCodes = ["ABCD-1234", "EFGH-5678"];
    const hashedBackupsStr = JSON.stringify(createHashedBackupCodeEntries(rawBackupCodes));

    const liveUser = buildUserFixture({
      twoFactorEnabled: true,
      twoFactorSecret: activeStored,
      twoFactorBackupCodes: hashedBackupsStr,
    });
    mockPrisma.user.findUnique.mockResolvedValue(liveUser);

    // Re-initiation while already enabled requires re-authentication
    await expect(TwoFactorService.initiateTotpSetup("u-alice", "t1")).rejects.toThrow(
      /Re-authentication|already enabled/i
    );

    // With valid currentPassword, pending setup is stored in Setting and User.twoFactorSecret is untouched!
    mockPrisma.user.update.mockClear();
    const pending = await TwoFactorService.initiateTotpSetup("u-alice", "t1", undefined, {
      currentPassword: "ValidPass#2026",
    });
    expect(pending.secret).toBeTruthy();
    expect(pending.backupCodes).toHaveLength(8);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
    expect(mockSettingsStore.has("USER:u-alice:2fa_pending_setup:totp")).toBe(true);

    // Atomic backup code consumption: simulate CAS failure (count = 0) on concurrent replay
    mockPrisma.user.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const firstConsume = await TwoFactorService.verifyTotpOrBackup("u-alice", "ABCD-1234", "t1");
    expect(firstConsume.valid).toBe(true);
    expect(firstConsume.method).toBe("BACKUP_CODE");

    const concurrentReplay = await TwoFactorService.verifyTotpOrBackup("u-alice", "ABCD-1234", "t1");
    expect(concurrentReplay.valid).toBe(false);

    // P1-AUTH-005: /2fa/totp/confirm accepts { code } alias and promotes pending secret
    const pendingTotp = speakeasy.totp({ secret: pending.secret, encoding: "base32" });
    const app = makeAuthApp();
    const confirmRes = await sendRequest(app, "POST", "/api/auth/2fa/totp/confirm", {
      headers: { authorization: `Bearer ${makeSessionJwt()}` },
      body: { code: pendingTotp },
    });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.twoFactorEnabled).toBe(true);
    expect(mockSettingsStore.has("USER:u-alice:2fa_pending_setup:totp")).toBe(false);

    // P1-AUTH-005: /2fa/disable accepts { password } alias
    const disableRes = await sendRequest(app, "POST", "/api/auth/2fa/disable", {
      headers: { authorization: `Bearer ${makeSessionJwt()}` },
      body: { password: "ValidPass#2026" },
    });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.twoFactorEnabled).toBe(false);
  });

  // =========================================================================
  // 8. P1-AUTH-010: Zero Plaintext OTP Logs in Production
  // =========================================================================
  it("P1-AUTH-010: emits zero plaintext OTP console logs in production when SMTP is unconfigured", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.DEBUG_OTP_LOGS;
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const actualEmail = await vi.importActual<typeof import("../lib/email")>("../lib/email");
    await actualEmail.sendTwoFactorOtpEmail({
      toEmail: "alice@acme.com",
      otp: "987654",
      isSetup: false,
    });
    await actualEmail.sendPasswordResetEmail({
      toEmail: "alice@acme.com",
      userName: "Alice",
      resetUrl: "https://www.masterhrms.com/auth?mode=reset&token=SUPERSECRETTOKEN",
      otp: "987654",
    });

    const logged = logSpy.mock.calls.flat().join(" ");
    expect(logged).not.toContain("987654");
    expect(logged).not.toContain("SUPERSECRETTOKEN");
    expect(realSendTwoFactorOtpEmail).toBeDefined();
  });

  // =========================================================================
  // 9. P2-AUTH-012: Atomic OTP & Reset Token Single-Use, Uniform Error & Forgot Cooldown
  // =========================================================================
  it("P2-AUTH-012: enforces atomic OTP/reset-token single-use, 5-attempt invalidation, uniform /verify-reset-otp error, and 30s forgot-password cooldown", async () => {
    // 1. OTP 5-attempt invalidation & purpose-scoped resend eligibility
    const { otp } = await createOrReplaceOtp("u-alice", "password_reset");
    const loginEligibility = await checkResendEligibility("u-alice", "login_2fa");
    expect(loginEligibility.allowed).toBe(true);
    const resetEligibility = await checkResendEligibility("u-alice", "password_reset");
    expect(resetEligibility.allowed).toBe(false);

    for (let i = 0; i < 5; i++) {
      const bad = await verifyOtpCode("u-alice", "000000", "password_reset");
      expect(bad.valid).toBe(false);
    }
    // After 5 failures, even the correct OTP is invalidated
    const afterCap = await verifyOtpCode("u-alice", otp, "password_reset");
    expect(afterCap.valid).toBe(false);

    // 2. Uniform error string on /verify-reset-otp (existent vs non-existent user identical!)
    const app = makeAuthApp();
    await createOrReplaceOtp("u-alice", "password_reset");
    const existingErr = await sendRequest(app, "POST", "/api/auth/verify-reset-otp", {
      body: { email: "alice@acme.com", code: "000000" },
    });
    const unknownErr = await sendRequest(app, "POST", "/api/auth/verify-reset-otp", {
      body: { email: "nobody@acme.com", code: "000000" },
    });
    expect(existingErr.status).toBe(400);
    expect(unknownErr.status).toBe(400);
    expect(existingErr.body.error).toBe(unknownErr.body.error);

    // 3. Forgot-password 30s cooldown returns generic 200 without re-dispatching email
    mockSendPasswordResetEmail.mockClear();
    const cooldownRes = await sendRequest(app, "POST", "/api/auth/forgot-password", {
      body: { email: "alice@acme.com" },
    });
    expect(cooldownRes.status).toBe(200);
    expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();

    // 4. Reset token atomic single-use: second attempt with same token fails
    const rawResetTok = crypto.randomBytes(32).toString("hex");
    const tokHash = crypto.createHash("sha256").update(rawResetTok).digest("hex");
    mockResetTokens.set("rt-1", {
      id: "rt-1",
      user_id: "u-alice",
      token_hash: tokHash,
      expires_at: new Date(Date.now() + 300_000),
      used_at: null,
    });
    const r1 = await sendRequest(app, "POST", "/api/auth/reset-password", {
      body: { email: "alice@acme.com", token: rawResetTok, newPassword: "ResetPass#2026" },
    });
    expect(r1.status).toBe(200);

    const r2 = await sendRequest(app, "POST", "/api/auth/reset-password", {
      body: { email: "alice@acme.com", token: rawResetTok, newPassword: "ResetPass#2026" },
    });
    expect(r2.status).toBe(400);
  });

  // =========================================================================
  // 10. P2-AUTH-013: Tenant Guardrails Enforcement & Suspicious New-Device Detection
  // =========================================================================
  it("P2-AUTH-013: enforces tenant require2faSignIn guardrail on login and flags unseen new-device logins for returning users", async () => {
    // 1. Guardrail require2faSignIn=true forces 2FA challenge even when ENABLE_2FA=false
    process.env.ENABLE_2FA = "false";
    mockPrisma.payrollApprovalGuardrail.findUnique.mockResolvedValue({
      tenantId: "t1",
      require2faSignIn: true,
      allowGoogleSso: false,
      idleLogoutMinutes: 60,
    });
    const app = makeAuthApp();
    const res = await sendRequest(app, "POST", "/api/auth/login", {
      body: { email: "  alice@acme.com  ", password: "ValidPass#2026" }, // Also exercises P3-AUTH-016 email trim!
    });
    expect(res.status).toBe(200);
    expect(res.body.requires2FA).toBe(true);
    expect(res.body.mfaToken).toBeTruthy();
    expect(res.body.token).toBeUndefined();

    // 2. Suspicious new-device detection
    const firstLogin = detectSuspiciousNewDevice([], {
      browser_name: "Google Chrome",
      os_name: "macOS",
      country: "IN",
    });
    expect(firstLogin.isReturningUser).toBe(false);
    expect(firstLogin.isNewDevice).toBe(false);

    const knownDevice = detectSuspiciousNewDevice(
      [{ details: JSON.stringify({ browser_name: "Google Chrome", os_name: "macOS", country: "IN" }) }],
      { browser_name: "Google Chrome", os_name: "macOS", country: "IN" }
    );
    expect(knownDevice.isReturningUser).toBe(true);
    expect(knownDevice.isNewDevice).toBe(false);

    const unseenDevice = detectSuspiciousNewDevice(
      [{ details: JSON.stringify({ browser_name: "Google Chrome", os_name: "macOS", country: "IN" }) }],
      { browser_name: "Mozilla Firefox", os_name: "Linux", country: "DE" }
    );
    expect(unseenDevice.isReturningUser).toBe(true);
    expect(unseenDevice.isNewDevice).toBe(true);
  });

  // =========================================================================
  // 11. P1-AUTH-011, P2-AUTH-014, P2-AUTH-015, P3-AUTH-016: Static & Contract Verifications
  // =========================================================================
  it("P1-AUTH-011 / P2-AUTH-014 / P2-AUTH-015 / P3-AUTH-016: verifies JWT clockTolerance, rate-limiter order/keys, onboarding security, CMS middleware & password space preservation", () => {
    // JWT clockTolerance: 30 accepts token with nbf 20s in future, rejects nbf 60s in future
    const nowSec = Math.floor(Date.now() / 1000);
    const slightlyFutureJwt = jwt.sign(
      { userId: "u-alice", email: "alice@acme.com", roles: ["employee"], nbf: nowSec + 20, exp: nowSec + 3600 },
      TEST_JWT_SECRET,
      { algorithm: "HS256" }
    );
    expect(verifyToken(slightlyFutureJwt).userId).toBe("u-alice");

    const tooFutureJwt = jwt.sign(
      { userId: "u-alice", email: "alice@acme.com", roles: ["employee"], nbf: nowSec + 60, exp: nowSec + 3600 },
      TEST_JWT_SECRET,
      { algorithm: "HS256" }
    );
    expect(() => verifyToken(tooFutureJwt)).toThrow();

    // P1-AUTH-011: authCredentialAccountLimiter keys on phone & mfaToken
    const secHardeningSrc = fs.readFileSync(
      path.join(REPO_ROOT, "server/src/middleware/security-hardening.middleware.ts"),
      "utf8"
    );
    expect(secHardeningSrc).toContain("body.email || body.phone || body.mfaToken");

    // P2-AUTH-014: tenant-onboarding.routes.ts rate-limits verify-email & setup-password + revokes all sessions
    const onboardingSrc = fs.readFileSync(
      path.join(REPO_ROOT, "server/src/routes/tenant-onboarding.routes.ts"),
      "utf8"
    );
    expect(onboardingSrc).toContain('"/invitation/:token/verify-email", ...authCredentialRateLimiter');
    expect(onboardingSrc).toContain('"/setup-password", ...authCredentialRateLimiter');
    expect(onboardingSrc).toContain("revokeAllSessions(record.userId)");

    // P2-AUTH-015: CMS/src/proxy.ts (Next.js 16 Node.js runtime) protects workspace prefixes and exempts public onboarding/auth routes
    const cmsMiddlewareSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/proxy.ts"), "utf8");
    expect(cmsMiddlewareSrc).toContain("hrms_auth_token");
    expect(cmsMiddlewareSrc).toContain("hrms_refresh_token");
    expect(cmsMiddlewareSrc).toContain("/tenant/activate");
    expect(cmsMiddlewareSrc).toContain("/tenant/setup-password");
    expect(cmsMiddlewareSrc).toContain("/super06");

    // P3-AUTH-016: UnifiedAuthPage does NOT trim password; security-tab has one-time-code & backup codes
    const unifiedSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/auth/UnifiedAuthPage.tsx"), "utf8");
    expect(unifiedSrc).not.toContain("const cleanPassword = password.trim()");

    const securityTabSrc = fs.readFileSync(
      path.join(REPO_ROOT, "CMS/src/app/(workspace)/me/profile/_tabs/security-tab.tsx"),
      "utf8"
    );
    expect(securityTabSrc).toContain('autoComplete="one-time-code"');
    expect(securityTabSrc).toContain("confirmedBackupCodes");
    expect(securityTabSrc).toContain("{ token: totpVerifyCode.trim() }");
    expect(securityTabSrc).toContain("currentPassword: disablePassword || undefined");

    // P1-AUTH-006: Super06AuthPage sends portal: 'super' on 2FA verify
    const super06Src = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/auth/Super06AuthPage.tsx"), "utf8");
    expect(super06Src).toContain("portal: 'super'");
  });
});
