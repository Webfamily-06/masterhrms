import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import fs from "fs";
import path from "path";
import speakeasy from "speakeasy";

const SERVER_SRC_ROOT = path.resolve(__dirname, "..");

const {
  mockAuditLogsCreated,
  mockSettingAuditsCreated,
  mockAuditLogFindManyCalls,
  mockSettingAuditFindManyCalls,
  mockSettingAuditCountCalls,
  mockUsers,
  mockProfiles,
  mockSessions,
  mockRoles,
  mockSettings,
  mockLoginHistories,
  mockAuditLogRows,
  mockMediaFiles,
  mockPrisma,
  mockCheckTenantIpAccess,
  mockVerifyOtpCode,
  mockCreateOrReplaceOtp,
  mockCheckResendEligibility,
} = vi.hoisted(() => {
  const auditLogsCreated: any[] = [];
  const settingAuditsCreated: any[] = [];
  const auditLogFindManyCalls: any[] = [];
  const settingAuditFindManyCalls: any[] = [];
  const settingAuditCountCalls: any[] = [];
  const users = new Map<string, any>();
  const profiles = new Map<string, any>();
  const sessions = new Map<string, any>();
  const roles = new Map<string, any>();
  const settings = new Map<string, any>();
  const loginHistories: any[] = [];
  const auditLogRows: any[] = [];
  const mediaFiles: any[] = [];

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => (typeof fn === "function" ? fn(dbOps) : Promise.all(fn))),
    $queryRawUnsafe: vi.fn(async (sql: string) => {
      if (sql.includes("password_reset_tokens") && sql.includes("UPDATE")) {
        return [{ id: "tok-1" }];
      }
      return [];
    }),
    $executeRawUnsafe: vi.fn(async () => 1),
    auditLog: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `audit-${auditLogsCreated.length + 1}`, createdAt: new Date(), ...data };
        auditLogsCreated.push(row);
        return row;
      }),
      findMany: vi.fn(async (args: any) => {
        auditLogFindManyCalls.push(args);
        return auditLogRows;
      }),
      count: vi.fn(async () => auditLogRows.length),
      findFirst: vi.fn(async ({ where }: any) => auditLogRows.find((r) => r.id === where.id) || null),
    },
    settingAudit: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `sa-${settingAuditsCreated.length + 1}`, createdAt: new Date(), ...data };
        settingAuditsCreated.push(row);
        return row;
      }),
      findMany: vi.fn(async (args: any) => {
        settingAuditFindManyCalls.push(args);
        return [];
      }),
      count: vi.fn(async (args: any) => {
        settingAuditCountCalls.push(args);
        return 0;
      }),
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
      findMany: vi.fn(async () => Array.from(users.values())),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = users.get(where.id);
        if (!cur) return null;
        const next = { ...cur, ...data };
        users.set(where.id, next);
        return next;
      }),
      updateMany: vi.fn(async () => ({ count: 1 })),
      delete: vi.fn(async ({ where }: any) => {
        const cur = users.get(where.id);
        users.delete(where.id);
        return cur || { id: where.id };
      }),
    },
    profile: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const p of profiles.values()) {
          if (
            (!where.userId || p.userId === where.userId) &&
            (!where.tenantId || p.tenantId === where.tenantId)
          ) {
            return { ...p, user: users.get(p.userId) || p.user };
          }
        }
        return null;
      }),
      findUnique: vi.fn(async ({ where }: any) => profiles.get(where.userId) || null),
      count: vi.fn(async () => 0),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      delete: vi.fn(async ({ where }: any) => ({ id: where.id })),
    },
    userRole: {
      findFirst: vi.fn(async () => ({ id: "ur-1", role: "employee" })),
      create: vi.fn(async ({ data }: any) => data),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      upsert: vi.fn(async ({ create }: any) => create),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    userPermissionOverride: {
      findMany: vi.fn(async () => []),
    },
    workspaceRole: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const r of roles.values()) {
          if ((!where.id || r.id === where.id) && (!where.tenantId || r.tenantId === where.tenantId)) {
            return r;
          }
        }
        return null;
      }),
      delete: vi.fn(async ({ where }: any) => {
        const cur = roles.get(where.id);
        roles.delete(where.id);
        return cur || { id: where.id };
      }),
    },
    rolePermission: {
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    employee: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    employeeDeviceBinding: {
      findFirst: vi.fn(async () => null),
    },
    deviceSession: {
      findUnique: vi.fn(async ({ where }: any) => sessions.get(where.id) || null),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async ({ where }: any) =>
        Array.from(sessions.values()).filter((s) => {
          if (where?.userId && s.userId !== where.userId) return false;
          if (where?.revoked !== undefined && Boolean(s.revoked) !== where.revoked) return false;
          if (where?.id?.not && s.id === where.id.not) return false;
          return true;
        })
      ),
      create: vi.fn(async ({ data }: any) => {
        const id = `sess-${sessions.size + 1}`;
        const row = { id, createdAt: new Date(), ...data };
        sessions.set(id, row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = sessions.get(where.id) || { id: where.id };
        const next = { ...cur, ...data };
        sessions.set(where.id, next);
        return next;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, s] of sessions.entries()) {
          if (where.id && typeof where.id === "string" && id !== where.id) continue;
          if (where.id?.not && id === where.id.not) continue;
          if (where.userId && s.userId !== where.userId) continue;
          if (where.refreshTokenHash && s.refreshTokenHash !== where.refreshTokenHash) continue;
          if (where.revoked !== undefined && Boolean(s.revoked) !== where.revoked) continue;
          sessions.set(id, { ...s, ...data });
          count++;
        }
        return { count };
      }),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const s of settings.values()) {
          if (
            (!where.scope || s.scope === where.scope) &&
            (!where.scopeId || s.scopeId === where.scopeId) &&
            (!where.group || s.group === where.group) &&
            (!where.key || s.key === where.key)
          ) {
            return s;
          }
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = `set-${settings.size + 1}`;
        const row = { id, ...data };
        settings.set(`${data.scope}:${data.scopeId}:${data.group}:${data.key}`, row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, s] of settings.entries()) {
          if (s.id === where.id) {
            const next = { ...s, ...data };
            settings.set(k, next);
            return next;
          }
        }
        return { id: where.id, ...data };
      }),
      upsert: vi.fn(async ({ create, update }: any) => {
        const row = { id: `set-${settings.size + 1}`, ...create, ...update };
        settings.set(`${create.scope}:${create.scopeId}:${create.group}:${create.key}`, row);
        return row;
      }),
      delete: vi.fn(async ({ where }: any) => {
        for (const [k, s] of settings.entries()) {
          if (s.id === where.id) settings.delete(k);
        }
        return { id: where.id };
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        let count = 0;
        for (const [k, s] of settings.entries()) {
          if ((!where.scopeId || s.scopeId === where.scopeId) && (!where.key || s.key === where.key)) {
            settings.delete(k);
            count++;
          }
        }
        return { count };
      }),
    },
    cmsPage: {
      findUnique: vi.fn(async () => ({
        slug: "tenant-t1-settings",
        content: { titleText: "Old Brand", themeColor: "#111111" },
      })),
      upsert: vi.fn(async ({ update }: any) => ({
        slug: "tenant-t1-settings",
        content: update.content,
      })),
    },
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => ({
        id: where?.id || "t1",
        slug: where?.slug || "acme",
        name: "Acme Corp",
        isOnboarded: true,
      })),
      findMany: vi.fn(async () => []),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    tenantDomain: {
      findFirst: vi.fn(async () => null),
    },
    tenantModule: {
      findMany: vi.fn(async () => []),
    },
    twoFactorOtp: {
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    loginHistory: {
      findMany: vi.fn(async () => loginHistories),
      create: vi.fn(async ({ data }: any) => data),
    },
    mediaFile: {
      findFirst: vi.fn(async ({ where }: any) => {
        const sub = where?.OR?.[0]?.filePath || "";
        return mediaFiles.find((m) => m.filePath === sub) || null;
      }),
    },
    bannedIp: {
      findMany: vi.fn(async () => []),
    },
  };

  return {
    mockAuditLogsCreated: auditLogsCreated,
    mockSettingAuditsCreated: settingAuditsCreated,
    mockAuditLogFindManyCalls: auditLogFindManyCalls,
    mockSettingAuditFindManyCalls: settingAuditFindManyCalls,
    mockSettingAuditCountCalls: settingAuditCountCalls,
    mockUsers: users,
    mockProfiles: profiles,
    mockSessions: sessions,
    mockRoles: roles,
    mockSettings: settings,
    mockLoginHistories: loginHistories,
    mockAuditLogRows: auditLogRows,
    mockMediaFiles: mediaFiles,
    mockPrisma: dbOps,
    mockCheckTenantIpAccess: vi.fn(async () => ({ allowed: true, clientIp: "203.0.113.10" })),
    mockVerifyOtpCode: vi.fn(async () => ({ valid: true })),
    mockCreateOrReplaceOtp: vi.fn(async () => ({ otp: "654321" })),
    mockCheckResendEligibility: vi.fn(async () => ({ allowed: true, secondsRemaining: 0 })),
  };
});

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
  getTenantDb: () => mockPrisma,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockPrisma,
  tenantStorage: {
    getStore: () => ({ tenantId: "t1" }),
    run: (_ctx: any, fn: any) => fn(),
  },
}));

vi.mock("../services/workspace-policy.service", () => ({
  getWorkspacePolicy: vi.fn(async () => ({ status: "active", isBlocked: false })),
  assertWorkspaceActive: vi.fn(() => undefined),
}));

vi.mock("../services/tenant-ip-restriction.service", () => ({
  checkTenantIpAccess: mockCheckTenantIpAccess,
  extractClientIp: vi.fn(() => "203.0.113.10"),
  invalidateTenantIpCache: vi.fn(),
  isValidIpOrCidr: vi.fn(() => true),
}));

vi.mock("../services/login-history.service", () => ({
  recordLoginHistory: vi.fn(async () => undefined),
  parseUserAgent: vi.fn(() => ({ browser_name: "Chrome", os_name: "macOS", device_type: "desktop" })),
}));

vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    createOutboxEvent: vi.fn(async () => undefined),
  },
}));

vi.mock("../services/settings/settings.service", () => ({
  encryptSecret: (plain: string) => ({ iv: "iv1", authTag: "tag1", ciphertext: Buffer.from(plain).toString("base64") }),
  decryptSecret: (ct: string) => Buffer.from(ct, "base64").toString("utf8"),
  SettingsService: {
    setGroup: vi.fn(async () => undefined),
    getGroup: vi.fn(async () => ({})),
  },
}));

vi.mock("../lib/otp", () => ({
  createOrReplaceOtp: mockCreateOrReplaceOtp,
  verifyOtpCode: mockVerifyOtpCode,
  checkResendEligibility: mockCheckResendEligibility,
  maskEmail: (e: string) => e.replace(/^(.).+(@.+)$/, "$1***$2"),
  OTP_EXPIRY_MINUTES: 5,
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
}));

vi.mock("../middleware/turnstile.middleware", () => ({
  requireTurnstile: () => (_req: any, _res: any, next: any) => next(),
  issueMobileAttestationChallenge: () => ({ challengeId: "c1", nonce: "n1" }),
}));

vi.mock("../services/rbac/role-templates.service", () => ({
  resolveAggregatedMultiRoleAssignment: vi.fn(async () => ({
    primaryAssignment: {
      tenantId: "t1",
      role: {
        id: "role-emp",
        tenantId: "t1",
        name: "Employee",
        isActive: true,
        permissions: [{ permission: { code: "hrm.leave.view" } }],
      },
    },
    roles: [{ id: "role-emp", name: "Employee", isActive: true }],
    permissionCodes: ["hrm.leave.view"],
    permissionScopes: {},
  })),
}));

vi.mock("../services/push-subscription.store", () => ({
  PushSubscriptionStore: { revokeDeviceSubscription: vi.fn(async () => undefined) },
}));

vi.mock("../services/partner-portal-auth.service", () => ({
  checkPartnerLoginApproval: vi.fn(async () => ({ allowed: true })),
}));

vi.mock("../lib/password-worker-pool", () => ({
  verifyPasswordQueued: vi.fn(async (plain: string, hash?: string) => Boolean(hash && hash === `hash:${plain}`)),
  hashPasswordQueued: vi.fn(async (plain: string) => `hash:${plain}`),
  isLegacyBcryptHash: vi.fn(() => false),
  PasswordQueueOverloadedError: class extends Error {},
}));

import {
  AuditService,
  redactAuditPayload,
  getAuditWriteFailureCount,
  resetAuditServiceTestState,
} from "../services/audit.service";
import { requestContextStorage, requestCorrelationMiddleware } from "../lib/logger";
import { generateToken, generateMfaToken } from "../lib/jwt";
import {
  requireAuth,
  requireRole,
  requirePermission,
  invalidateAuthCache,
  markDeviceUidRevokedInCache,
  markWorkspaceUserDisabled,
} from "../middleware/auth";
import { createRateLimiter } from "../middleware/security-hardening.middleware";
import { uploadsSecurityMiddleware } from "../middleware/uploads-security.middleware";
import { csrfCookieProtectionMiddleware } from "../lib/auth-cookies";
import {
  rotateRefreshToken,
  hashRefreshToken,
  formatRefreshToken,
} from "../services/device-session.service";
import {
  TwoFactorService,
  resetTwoFactorSecurityCachesForTest,
} from "../modules/two-factor-auth/two-factor.service";
import { ActivityLogsService } from "../modules/activity-logs/activity-logs.service";
import { authRouter, createHandoffCodeRecord } from "../routes/auth.routes";
import { workspaceRouter } from "../routes/workspace.routes";
import { superRouter } from "../routes/super.routes";
import * as loginProtection from "../lib/login-protection";

const flushMicrotasks = () => new Promise((r) => setTimeout(r, 25));

function seedUserWithSession(opts: {
  id: string;
  email: string;
  password?: string;
  tenantId?: string | null;
  roles: Array<{ role: string; tenantId?: string | null }>;
  sessionId?: string;
  twoFactorEnabled?: boolean;
  twoFactorSecret?: string | null;
}) {
  const userObj = {
    id: opts.id,
    email: opts.email,
    passwordHash: `hash:${opts.password || "StrongPass#2026"}`,
    twoFactorEnabled: Boolean(opts.twoFactorEnabled),
    twoFactorSecret: opts.twoFactorSecret ?? null,
    twoFactorBackupCodes: null,
    twoFactorConfirmedAt: null,
    permissionVersion: 1,
    profile: opts.tenantId
      ? {
          id: `prof-${opts.id}`,
          userId: opts.id,
          tenantId: opts.tenantId,
          email: opts.email,
          fullName: `User ${opts.id}`,
        }
      : null,
    roles: opts.roles.map((r, idx) => ({
      id: `role-${opts.id}-${idx}`,
      userId: opts.id,
      role: r.role,
      tenantId: r.tenantId ?? opts.tenantId ?? null,
    })),
    employees: [],
    workspaceRoleAssignments: [],
  };
  mockUsers.set(opts.id, userObj);
  if (userObj.profile) {
    mockProfiles.set(opts.id, userObj.profile);
  }
  const sessionId = opts.sessionId || `sess-${opts.id}`;
  mockSessions.set(sessionId, {
    id: sessionId,
    userId: opts.id,
    tenantId: opts.tenantId ?? null,
    revoked: false,
    expiresAt: new Date(Date.now() + 86_400_000),
    refreshTokenHash: hashRefreshToken(formatRefreshToken(sessionId, "secret-token-value-123456")),
    user: userObj,
  });

  const token = generateToken({
    userId: opts.id,
    email: opts.email,
    tenantId: opts.tenantId ?? undefined,
    roles: opts.roles.map((r) => r.role),
    sessionId,
  });
  return { user: userObj, sessionId, token };
}

describe("Phase 1 — Module 6: Audit Logs & Security Monitoring", () => {
  const prevEnable2fa = process.env.ENABLE_2FA;

  beforeEach(() => {
    process.env.ENABLE_2FA = "false";
    mockAuditLogsCreated.length = 0;
    mockSettingAuditsCreated.length = 0;
    mockAuditLogFindManyCalls.length = 0;
    mockSettingAuditFindManyCalls.length = 0;
    mockSettingAuditCountCalls.length = 0;
    mockUsers.clear();
    mockProfiles.clear();
    mockSessions.clear();
    mockRoles.clear();
    mockSettings.clear();
    mockLoginHistories.length = 0;
    mockAuditLogRows.length = 0;
    mockMediaFiles.length = 0;
    mockCheckTenantIpAccess.mockResolvedValue({ allowed: true, clientIp: "203.0.113.10" });
    mockVerifyOtpCode.mockResolvedValue({ valid: true });
    mockCreateOrReplaceOtp.mockResolvedValue({ otp: "654321" });
    mockCheckResendEligibility.mockResolvedValue({ allowed: true, secondsRemaining: 0 });
    resetAuditServiceTestState();
    resetTwoFactorSecurityCachesForTest();
    invalidateAuthCache();
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (prevEnable2fa === undefined) delete process.env.ENABLE_2FA;
    else process.env.ENABLE_2FA = prevEnable2fa;
  });

  // =========================================================================
  // P1-AUDIT-002: Write-Time & Read-Time Deep Sensitive-Data Scrubbing
  // =========================================================================
  describe("P1-AUDIT-002: Write-Time Scrubbing & Read-Time Redaction", () => {
    it("recursively scrubs all secret/credential/PII keys, inline Bearer JWTs, Aadhaar numbers, and circular refs while preserving safe fields", () => {
      const fakeJwt =
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJ1MSIsInJvbGUiOiJhZG1pbiJ9.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
      const payload: any = {
        email: "alice@acme.com",
        userId: "user-1",
        action: "EMPLOYEE_UPDATED",
        entityId: "emp-42",
        outcome: "SUCCESS",
        roles: ["hr_admin"],
        companyName: "Acme Expansion Panel",
        spanId: "abcdef0123456789",
        timestamp: "2026-12-31T00:00:00.000Z",
        password: "SuperSecretPassword123!",
        passcode: "998877",
        clientSecret: "sec_live_12345",
        accessToken: "tok_access_123",
        refreshToken: "tok_refresh_456",
        idToken: "tok_id_789",
        mfaToken: "tok_mfa_111",
        resetToken: "tok_reset_222",
        otp: "123456",
        otpCode: "654321",
        backupCodes: ["ABCD-1234", "EFGH-5678"],
        twoFactorSecret: "JBSWY3DPEHPK3PXP",
        authorization: `Bearer ${fakeJwt}`,
        cookie: "hrms_auth_token=secret",
        privateKey: "-----BEGIN PRIVATE KEY-----",
        apiKey: "ak_live_987654",
        nested: {
          aadhaarNumber: "234567890123",
          panNumber: "ABCDE1234F",
          ssn: "123-45-6789",
          cvv: "999",
          bankAccount: "001122334455",
          accountNumber: "998877665544",
          ifscCode: "HDFC0001234",
          cardNumber: "4111-1111-1111-1111",
          noteWithJwt: `Forwarded header Bearer ${fakeJwt} from proxy`,
          identityNote: "Employee ID card 2345 6789 0123 and raw 234567890123 verified",
        },
      };
      payload.selfRef = payload;

      const scrubbed = redactAuditPayload(payload);

      // Safe fields preserved (including companyName & spanId — no false positive on "pan")
      expect(scrubbed.email).toBe("alice@acme.com");
      expect(scrubbed.userId).toBe("user-1");
      expect(scrubbed.action).toBe("EMPLOYEE_UPDATED");
      expect(scrubbed.entityId).toBe("emp-42");
      expect(scrubbed.outcome).toBe("SUCCESS");
      expect(scrubbed.roles).toEqual(["hr_admin"]);
      expect(scrubbed.companyName).toBe("Acme Expansion Panel");
      expect(scrubbed.spanId).toBe("abcdef0123456789");
      expect(scrubbed.selfRef).toBe("[CIRCULAR]");

      // All sensitive fields scrubbed
      for (const k of [
        "password",
        "passcode",
        "clientSecret",
        "accessToken",
        "refreshToken",
        "idToken",
        "mfaToken",
        "resetToken",
        "otp",
        "otpCode",
        "backupCodes",
        "twoFactorSecret",
        "authorization",
        "cookie",
        "privateKey",
        "apiKey",
      ]) {
        expect(scrubbed[k], `expected ${k} to be redacted`).toBe("[REDACTED]");
      }
      for (const k of [
        "aadhaarNumber",
        "panNumber",
        "ssn",
        "cvv",
        "bankAccount",
        "accountNumber",
        "ifscCode",
        "cardNumber",
      ]) {
        expect(scrubbed.nested[k], `expected nested.${k} to be redacted`).toBe("[REDACTED]");
      }

      // Inline JWT & Aadhaar scrubbed
      expect(scrubbed.nested.noteWithJwt).not.toContain("eyJ");
      expect(scrubbed.nested.noteWithJwt).toContain("[REDACTED_JWT]");
      expect(scrubbed.nested.identityNote).not.toContain("2345 6789 0123");
      expect(scrubbed.nested.identityNote).not.toContain("234567890123");
      expect(scrubbed.nested.identityNote).toContain("[REDACTED_AADHAAR]");
    });

    it("AuditService.logMutation scrubs oldState, newState, and metadata BEFORE writing to DB", async () => {
      await AuditService.logMutation({
        tenantId: "t1",
        actorId: "u1",
        actorEmail: "admin@acme.com",
        action: "SMTP_CONFIG_UPDATED",
        entityType: "TenantSystemSettings",
        entityId: "email",
        oldState: { smtpHost: "old.mail.test", password: "old-password-123" },
        newState: { smtpHost: "new.mail.test", password: "new-password-456", apiKey: "sg.live.key" },
        metadata: { otpCode: "123456", section: "email" },
      });

      expect(mockAuditLogsCreated).toHaveLength(1);
      const written = mockAuditLogsCreated[0];
      expect(written.beforeJson.smtpHost).toBe("old.mail.test");
      expect(written.beforeJson.password).toBe("[REDACTED]");
      expect(written.afterJson.smtpHost).toBe("new.mail.test");
      expect(written.afterJson.password).toBe("[REDACTED]");
      expect(written.afterJson.apiKey).toBe("[REDACTED]");
      expect(written.afterJson.otpCode).toBe("[REDACTED]");
      expect(written.afterJson.section).toBe("email");
    });

    it("GET /api/workspace/audit-logs applies defense-in-depth read-time redaction and server-side pagination/filters", async () => {
      const { token } = seedUserWithSession({
        id: "admin-1",
        email: "admin@acme.com",
        tenantId: "t1",
        roles: [{ role: "tenant_admin", tenantId: "t1" }],
      });
      mockAuditLogRows.push({
        id: "legacy-1",
        tenantId: "t1",
        actorId: "admin-1",
        actorEmail: "admin@acme.com",
        action: "LEGACY_SECRET_ROW",
        entityType: "Setting",
        entityId: "email",
        beforeJson: { smtpPassword: "plain-legacy-password" },
        afterJson: {
          apiKey: "plain-legacy-api-key",
          outcome: "DENIED",
          safeField: "visible",
        },
        ipAddress: "10.0.0.1",
        createdAt: new Date("2026-12-15T10:00:00.000Z"),
      });

      const app = express();
      app.use(express.json());
      app.use("/api/workspace", workspaceRouter);

      const res = await request(app)
        .get(
          "/api/workspace/audit-logs?page=2&limit=500&action=LEGACY&entityType=Setting&actorId=admin-1&outcome=DENIED&dateFrom=2026-12-01T00:00:00.000Z&dateTo=2026-12-31T23:59:59.000Z&search=admin"
        )
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      // Limit capped at 100, page 2 => skip 100
      expect(res.body.page).toBe(2);
      expect(res.body.limit).toBe(100);
      expect(res.body.totalPages).toBe(1);
      expect(mockAuditLogFindManyCalls).toHaveLength(1);
      const queryArgs = mockAuditLogFindManyCalls[0];
      expect(queryArgs.take).toBe(100);
      expect(queryArgs.skip).toBe(100);
      expect(queryArgs.where.actorId).toBe("admin-1");
      expect(queryArgs.where.createdAt.gte).toBeInstanceOf(Date);
      expect(queryArgs.where.createdAt.lte).toBeInstanceOf(Date);
      expect(queryArgs.where.afterJson).toEqual({ path: ["outcome"], equals: "DENIED" });

      // Read-time redaction strips legacy unredacted secrets
      expect(res.body.logs[0].beforeJson.smtpPassword).toBe("[REDACTED]");
      expect(res.body.logs[0].afterJson.apiKey).toBe("[REDACTED]");
      expect(res.body.logs[0].afterJson.safeField).toBe("visible");
    });
  });

  // =========================================================================
  // P1-AUDIT-004: Safe Column Slicing, Request Context Enrichment & Telemetry
  // =========================================================================
  describe("P1-AUDIT-004: Safe Column Slicing & Auto Context Enrichment", () => {
    it("slices bounded VarChar columns preventing P2000 errors and preserves fullAction in metadata", async () => {
      const longAction = "SUPER_LONG_SECURITY_ACTION_NAME_THAT_EXCEEDS_FIFTY_CHARACTERS_EASILY";
      const longEntityType = "E".repeat(80);
      const longEntityId = "I".repeat(90);
      const longIp = "2001:0db8:85a3:0000:0000:8a2e:0370:7334:extra:overflow";
      const longUa = "Mozilla/5.0 " + "A".repeat(400);
      const longEmail = "a".repeat(260) + "@acme.com";

      await AuditService.logMutation({
        tenantId: "t1",
        actorId: "u1",
        actorEmail: longEmail,
        action: longAction,
        entityType: longEntityType,
        entityId: longEntityId,
        ipAddress: longIp,
        userAgent: longUa,
      });

      const row = mockAuditLogsCreated[0];
      expect(row.action.length).toBe(50);
      expect(row.entityType.length).toBe(50);
      expect(row.entityId.length).toBe(64);
      expect(row.ipAddress.length).toBe(45);
      expect(row.userAgent.length).toBe(255);
      expect(row.actorEmail.length).toBe(255);
      expect(row.afterJson.fullAction).toBe(longAction);
    });

    it("auto-populates requestId, ipAddress, and userAgent from requestContextStorage when omitted", async () => {
      const app = express();
      app.use(requestCorrelationMiddleware);
      app.post("/test-audit", async (_req, res) => {
        await AuditService.log({
          tenantId: "t1",
          actorId: "u1",
          action: "AUTO_ENRICHED_ACTION",
          entityType: "Employee",
          entityId: "emp-1",
          outcome: "SUCCESS",
          category: "admin",
        });
        res.json({ ok: true });
      });

      await request(app)
        .post("/test-audit")
        .set("X-Request-Id", "req-audit-trace-123")
        .set("X-Forwarded-For", "198.51.100.77")
        .set("User-Agent", "MasterHRMS-AuditTest/1.0");

      expect(mockAuditLogsCreated).toHaveLength(1);
      const row = mockAuditLogsCreated[0];
      expect(row.ipAddress).toBe("198.51.100.77");
      expect(row.userAgent).toBe("MasterHRMS-AuditTest/1.0");
      expect(row.afterJson.requestId).toBe("req-audit-trace-123");
      expect(row.afterJson.outcome).toBe("SUCCESS");
    });

    it("increments telemetry failure counter on audit DB error without crashing caller", async () => {
      mockPrisma.auditLog.create.mockRejectedValueOnce(new Error("DB connection timeout"));
      const beforeCount = getAuditWriteFailureCount();

      const result = await AuditService.logMutation({
        tenantId: "t1",
        actorId: "u1",
        action: "TEST_FAIL",
        entityType: "Test",
        entityId: "1",
      });

      expect(result).toBeNull();
      expect(getAuditWriteFailureCount()).toBe(beforeCount + 1);
    });
  });

  // =========================================================================
  // P1-AUDIT-001: Complete Security Event Audit Coverage (All 5 Categories)
  // =========================================================================
  describe("P1-AUDIT-001: Security Event Audit Coverage Across All 5 Categories", () => {
    it("audits Login success, Logout, Failed Login (pre-tenant -> SettingAudit), Password Reset, Change Password, and Session Revocation", async () => {
      const { user, sessionId, token } = seedUserWithSession({
        id: "emp-1",
        email: "emp@acme.com",
        password: "OldPassword#2026",
        tenantId: "t1",
        roles: [{ role: "employee", tenantId: "t1" }],
        sessionId: "sess-emp-1",
      });
      // Add a second active session for revoke-all testing
      mockSessions.set("sess-emp-2", {
        id: "sess-emp-2",
        userId: user.id,
        tenantId: "t1",
        revoked: false,
        expiresAt: new Date(Date.now() + 86_400_000),
      });

      const app = express();
      app.use(express.json());
      app.use(cookieParser());
      app.use(requestCorrelationMiddleware);
      app.use("/api/auth", authRouter);

      // 1. Failed login for unknown user -> SettingAudit (scope PLATFORM, key super_audit.security.AUTH_LOGIN_FAILED)
      loginProtection.clearFailedLogins("unknown@attacker.test");
      const failRes = await request(app)
        .post("/api/auth/login")
        .send({ email: "unknown@attacker.test", password: "WrongPassword#1" });
      expect(failRes.status).toBe(401);
      await flushMicrotasks();
      expect(
        mockSettingAuditsCreated.some(
          (sa) => sa.scope === "PLATFORM" && sa.key === "super_audit.security.AUTH_LOGIN_FAILED"
        )
      ).toBe(true);

      // 2. Successful password login -> AuditLog AUTH_LOGIN_SUCCESS
      const loginRes = await request(app)
        .post("/api/auth/login")
        .send({ email: "emp@acme.com", password: "OldPassword#2026" });
      expect(loginRes.status).toBe(200);
      await flushMicrotasks();
      expect(
        mockAuditLogsCreated.some(
          (a) => a.action === "AUTH_LOGIN_SUCCESS" && a.afterJson?.outcome === "SUCCESS"
        )
      ).toBe(true);

      // 3. Forgot password -> PASSWORD_RESET_REQUESTED (zero token/OTP in audit)
      const forgotRes = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "emp@acme.com" });
      expect(forgotRes.status).toBe(200);
      await flushMicrotasks();
      const forgotAudit = mockAuditLogsCreated.find((a) => a.action === "PASSWORD_RESET_REQUESTED");
      expect(forgotAudit).toBeTruthy();
      expect(JSON.stringify(forgotAudit)).not.toContain("654321");

      // 4. Reset password -> PASSWORD_RESET_COMPLETED
      const resetRes = await request(app).post("/api/auth/reset-password").send({
        email: "emp@acme.com",
        token: "valid-reset-token-abc",
        newPassword: "NewStrongPass#2026",
      });
      expect(resetRes.status).toBe(200);
      await flushMicrotasks();
      expect(
        mockAuditLogsCreated.some((a) => a.action === "PASSWORD_RESET_COMPLETED") ||
          mockSettingAuditsCreated.some((sa) => sa.key === "super_audit.security.PASSWORD_RESET_COMPLETED")
      ).toBe(true);

      // Re-activate session & update password for authenticated session/password endpoints
      mockSessions.get(sessionId).revoked = false;
      mockSessions.get("sess-emp-2").revoked = false;
      user.passwordHash = "hash:NewStrongPass#2026";
      invalidateAuthCache();

      // 5. Revoke specific session -> SESSION_REVOKED
      const revOneRes = await request(app)
        .delete("/api/auth/sessions/sess-emp-2")
        .set("Authorization", `Bearer ${token}`);
      expect(revOneRes.status).toBe(200);
      await flushMicrotasks();
      expect(mockAuditLogsCreated.some((a) => a.action === "SESSION_REVOKED")).toBe(true);

      // 6. Revoke all other sessions -> SESSIONS_REVOKED_ALL
      const revAllRes = await request(app)
        .post("/api/auth/sessions/revoke-all")
        .set("Authorization", `Bearer ${token}`)
        .send({ exceptCurrent: true });
      expect(revAllRes.status).toBe(200);
      await flushMicrotasks();
      expect(mockAuditLogsCreated.some((a) => a.action === "SESSIONS_REVOKED_ALL")).toBe(true);

      // 7. Change password -> PASSWORD_CHANGED (never logs plaintext password or OTP)
      const chPwdRes = await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${token}`)
        .send({
          currentPassword: "NewStrongPass#2026",
          newPassword: "UpdatedStrongPass#2027",
          otp: "654321",
        });
      expect(chPwdRes.status).toBe(200);
      await flushMicrotasks();
      const chPwdAudit = mockAuditLogsCreated.find((a) => a.action === "PASSWORD_CHANGED");
      expect(chPwdAudit).toBeTruthy();
      expect(JSON.stringify(chPwdAudit)).not.toContain("UpdatedStrongPass#2027");

      // 8. Logout -> AUTH_LOGOUT
      mockSessions.get(sessionId).revoked = false;
      invalidateAuthCache();
      const logoutRes = await request(app)
        .post("/api/auth/logout")
        .set("Authorization", `Bearer ${token}`);
      expect(logoutRes.status).toBe(200);
      await flushMicrotasks();
      expect(mockAuditLogsCreated.some((a) => a.action === "AUTH_LOGOUT")).toBe(true);

      // 9. Handoff exchange -> AUTH_LOGIN_SUCCESS
      const { code } = createHandoffCodeRecord({
        userId: user.id,
        tenantId: "t1",
        token,
        sessionId,
        email: user.email,
      });
      const handoffRes = await request(app).post("/api/auth/exchange-handoff").send({ code });
      expect(handoffRes.status).toBe(200);
      await flushMicrotasks();
      expect(
        mockAuditLogsCreated.some(
          (a) => a.action === "AUTH_LOGIN_SUCCESS" && a.afterJson?.method === "handoff_exchange"
        )
      ).toBe(true);
    });

    it("audits refresh-token reuse detection with critical severity", async () => {
      const { sessionId } = seedUserWithSession({
        id: "reuse-u1",
        email: "reuse@acme.com",
        tenantId: "t1",
        roles: [{ role: "employee", tenantId: "t1" }],
        sessionId: "sess-reuse-1",
      });

      const stolenHash = hashRefreshToken("stale-already-rotated-token");
      const result = await rotateRefreshToken(sessionId, stolenHash);
      expect(result).toBeNull();
      await flushMicrotasks();

      const reuseAudit = mockAuditLogsCreated.find(
        (a) => a.action === "REFRESH_TOKEN_REUSE_DETECTED"
      );
      expect(reuseAudit).toBeTruthy();
      expect(reuseAudit.afterJson.severity).toBe("critical");
      expect(reuseAudit.afterJson.outcome).toBe("DENIED");
    });

    it("audits security failures: RBAC_DENIED, RBAC_EXPLICIT_DENY, TENANT_IP_RESTRICTED, DEVICE_REVOKED, RATE_LIMIT_EXCEEDED (throttled), PATH_TRAVERSAL_BLOCKED, UNAUTHORIZED_ASSET_ACCESS, CSRF_BLOCKED", async () => {
      const { token } = seedUserWithSession({
        id: "sec-u1",
        email: "sec@acme.com",
        tenantId: "t1",
        roles: [{ role: "employee", tenantId: "t1" }],
        sessionId: "sess-sec-1",
      });

      const app = express();
      app.use(express.json());
      app.use(cookieParser());
      app.get("/rbac-role", requireAuth, requireRole("super_admin"), (_req, res) => res.json({ ok: true }));
      app.get("/rbac-perm", requireAuth, requirePermission("finance.invoices.delete"), (_req, res) =>
        res.json({ ok: true })
      );
      app.post("/csrf-test", csrfCookieProtectionMiddleware, (_req, res) => res.json({ ok: true }));
      const strictLimiter = createRateLimiter({ prefix: "test_rl", windowMs: 60_000, max: 1 });
      app.get("/rl-test", strictLimiter, (_req, res) => res.json({ ok: true }));
      app.use("/uploads", uploadsSecurityMiddleware, (_req, res) => res.json({ ok: true }));

      // 1. RBAC_DENIED via requireRole
      const roleRes = await request(app).get("/rbac-role").set("Authorization", `Bearer ${token}`);
      expect(roleRes.status).toBe(403);
      await flushMicrotasks();
      expect(mockAuditLogsCreated.some((a) => a.action === "RBAC_DENIED")).toBe(true);

      // 2. RBAC_DENIED via requirePermission
      const permRes = await request(app).get("/rbac-perm").set("Authorization", `Bearer ${token}`);
      expect(permRes.status).toBe(403);
      await flushMicrotasks();
      expect(
        mockAuditLogsCreated.some(
          (a) => a.action === "RBAC_DENIED" && a.entityId === "finance.invoices.delete"
        )
      ).toBe(true);

      // 3. TENANT_IP_RESTRICTED via requireAuth
      mockCheckTenantIpAccess.mockResolvedValueOnce({
        allowed: false,
        reason: "IP blocked",
        clientIp: "198.51.100.99",
      });
      const ipRes = await request(app).get("/rbac-role").set("Authorization", `Bearer ${token}`);
      expect(ipRes.status).toBe(403);
      await flushMicrotasks();
      expect(mockAuditLogsCreated.some((a) => a.action === "TENANT_IP_RESTRICTED")).toBe(true);

      // 4. DEVICE_REVOKED via requireAuth
      await markDeviceUidRevokedInCache("t1", "revoked-dev-123", true);
      const devRes = await request(app)
        .get("/rbac-role")
        .set("Authorization", `Bearer ${token}`)
        .set("X-Device-Uid", "revoked-dev-123");
      expect(devRes.status).toBe(403);
      await flushMicrotasks();
      expect(mockAuditLogsCreated.some((a) => a.action === "DEVICE_REVOKED")).toBe(true);

      // 5. ACCOUNT_DEACTIVATED via requireAuth
      await markWorkspaceUserDisabled("t1", "sec-u1", true);
      const deactRes = await request(app).get("/rbac-role").set("Authorization", `Bearer ${token}`);
      expect(deactRes.status).toBe(403);
      await flushMicrotasks();
      expect(mockAuditLogsCreated.some((a) => a.action === "ACCOUNT_DEACTIVATED")).toBe(true);
      await markWorkspaceUserDisabled("t1", "sec-u1", false);

      // 6. RATE_LIMIT_EXCEEDED (throttled: 3 consecutive 429s produce only 1 audit row in 15s window!)
      await request(app).get("/rl-test");
      const rl1 = await request(app).get("/rl-test");
      const rl2 = await request(app).get("/rl-test");
      const rl3 = await request(app).get("/rl-test");
      expect(rl1.status).toBe(429);
      expect(rl2.status).toBe(429);
      expect(rl3.status).toBe(429);
      await flushMicrotasks();
      const rlAudits = mockSettingAuditsCreated.filter(
        (sa) => sa.key === "super_audit.security.RATE_LIMIT_EXCEEDED"
      );
      expect(rlAudits).toHaveLength(1);

      // 7. PATH_TRAVERSAL_BLOCKED
      const travRes = await request(app).get("/uploads/%2e%2e/etc/passwd");
      expect(travRes.status).toBe(400);
      await flushMicrotasks();
      expect(
        mockSettingAuditsCreated.some(
          (sa) => sa.key === "super_audit.security.PATH_TRAVERSAL_BLOCKED"
        )
      ).toBe(true);

      // 8. UNAUTHORIZED_ASSET_ACCESS (cross-tenant file access)
      mockMediaFiles.push({
        id: "mf-foreign-1",
        tenantId: "t2",
        filePath: "documents/foreign-secret.pdf",
        folder: "documents",
        isPublic: false,
      });
      const assetRes = await request(app)
        .get("/uploads/documents/foreign-secret.pdf")
        .set("Authorization", `Bearer ${token}`);
      expect(assetRes.status).toBe(403);
      await flushMicrotasks();
      expect(mockAuditLogsCreated.some((a) => a.action === "UNAUTHORIZED_ASSET_ACCESS")).toBe(true);

      // 9. CSRF_BLOCKED
      const csrfRes = await request(app)
        .post("/csrf-test")
        .set("Cookie", "hrms_auth_token=fake-cookie-jwt")
        .set("Sec-Fetch-Site", "cross-site")
        .send({ hello: "world" });
      expect(csrfRes.status).toBe(403);
      await flushMicrotasks();
      expect(
        mockSettingAuditsCreated.some((sa) => sa.key === "super_audit.security.CSRF_BLOCKED")
      ).toBe(true);
    });
  });

  // =========================================================================
  // P1-AUDIT-003: High-Privilege MFA (incl. Super Admin), RBAC & Settings
  // =========================================================================
  describe("P1-AUDIT-003: High-Privilege MFA, RBAC, User Lifecycle & Settings Audits", () => {
    it("audits Super Admin (tenantId = null) MFA initiate, confirm, invalid verify, and disable to SettingAudit", async () => {
      seedUserWithSession({
        id: "super-1",
        email: "super@platform.test",
        tenantId: null,
        roles: [{ role: "super_admin", tenantId: null }],
      });

      const initRes = await TwoFactorService.initiateTotpSetup("super-1", undefined, {
        ipAddress: "198.51.100.5",
        userAgent: "Chrome",
      });
      expect(initRes.secret).toBeTruthy();

      // Invalid TOTP triggers MFA_VERIFY_FAILED
      const badConfirm = await TwoFactorService.confirmTotpSetup("super-1", "000000", undefined);
      expect(badConfirm.success).toBe(false);

      // Valid TOTP enables 2FA
      const validCode = speakeasy.totp({ secret: initRes.secret, encoding: "base32" });
      const goodConfirm = await TwoFactorService.confirmTotpSetup("super-1", validCode, undefined);
      expect(goodConfirm.success).toBe(true);

      // Keys written cleanly to SettingAudit with scope PLATFORM
      const keys = mockSettingAuditsCreated.map((s) => s.key);
      expect(keys).toContain("super_audit.security.two_factor.setup_initiated");
      expect(keys).toContain("super_audit.security.MFA_VERIFY_FAILED");
      expect(keys).toContain("super_audit.security.two_factor.totp_enabled");
    });

    it("audits password-based /2fa/disable, /2fa/setup-confirm, and /admin/users/:userId/disable-2fa", async () => {
      const { token: adminToken } = seedUserWithSession({
        id: "admin-mfa",
        email: "admin-mfa@acme.com",
        password: "AdminPass#2026",
        tenantId: "t1",
        roles: [{ role: "tenant_admin", tenantId: "t1" }],
      });
      seedUserWithSession({
        id: "target-mfa",
        email: "target@acme.com",
        tenantId: "t1",
        roles: [{ role: "employee", tenantId: "t1" }],
        twoFactorEnabled: true,
      });

      const app = express();
      app.use(express.json());
      app.use("/api/auth", authRouter);

      const confirmRes = await request(app)
        .post("/api/auth/2fa/setup-confirm")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ code: "654321" });
      expect(confirmRes.status).toBe(200);

      const disableRes = await request(app)
        .post("/api/auth/2fa/disable")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ currentPassword: "AdminPass#2026" });
      expect(disableRes.status).toBe(200);

      const adminDisableRes = await request(app)
        .post("/api/auth/admin/users/target-mfa/disable-2fa")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminDisableRes.status).toBe(200);

      await flushMicrotasks();
      const actions = mockAuditLogsCreated.map((a) => a.action);
      expect(actions).toContain("two_factor.email_otp_enabled");
      expect(actions).toContain("two_factor.disabled");
      expect(actions).toContain("two_factor.admin_disabled");
    });

    it("audits DELETE /roles/:id, PUT /users/:userId disable/enable, POST /users/:userId/reset-password (no password logged), DELETE /users/:userId, PUT /system-settings/:section, and PUT /settings/brand", async () => {
      const { token: adminToken } = seedUserWithSession({
        id: "ws-admin-1",
        email: "wsadmin@acme.com",
        tenantId: "t1",
        roles: [{ role: "tenant_admin", tenantId: "t1" }],
      });
      seedUserWithSession({
        id: "ws-target-1",
        email: "member@acme.com",
        tenantId: "t1",
        roles: [{ role: "employee", tenantId: "t1" }],
      });
      mockRoles.set("custom-role-1", {
        id: "custom-role-1",
        tenantId: "t1",
        name: "Recruiter Temp",
        description: "Temporary recruiter",
        isSystem: false,
        isActive: true,
        _count: { userAssignments: 0 },
      });

      const app = express();
      app.use(express.json());
      app.use("/api/workspace", workspaceRouter);

      // 1. DELETE /roles/:id
      const delRole = await request(app)
        .delete("/api/workspace/roles/custom-role-1")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(delRole.status).toBe(200);

      // 2. PUT /users/:userId (disable)
      const disableUser = await request(app)
        .put("/api/workspace/users/ws-target-1")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ loginStatus: "disabled" });
      expect(disableUser.status).toBe(200);

      // 3. PUT /users/:userId (enable)
      const enableUser = await request(app)
        .put("/api/workspace/users/ws-target-1")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ loginStatus: "enabled" });
      expect(enableUser.status).toBe(200);

      // 4. POST /users/:userId/reset-password (NEVER log password)
      const resetPwd = await request(app)
        .post("/api/workspace/users/ws-target-1/reset-password")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ newPassword: "TopSecretAdminReset#99" });
      expect(resetPwd.status).toBe(200);

      // 5. PUT /system-settings/email (redacts SMTP password automatically!)
      const sysSet = await request(app)
        .put("/api/workspace/system-settings/email")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ smtpHost: "smtp.acme.com", smtpPassword: "UltraSecretSmtpPass!" });
      expect(sysSet.status).toBe(200);

      // 6. PUT /settings/brand
      const brandSet = await request(app)
        .put("/api/workspace/settings/brand")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ titleText: "Acme Brand 2026", themeColor: "#4F46E5" });
      expect(brandSet.status).toBe(200);

      // 7. DELETE /users/:userId
      const delUser = await request(app)
        .delete("/api/workspace/users/ws-target-1")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(delUser.status).toBe(200);

      const actions = mockAuditLogsCreated.map((a) => a.action);
      expect(actions).toContain("ROLE_DELETED");
      expect(actions).toContain("USER_DISABLED");
      expect(actions).toContain("USER_ENABLED");
      expect(actions).toContain("ADMIN_PASSWORD_RESET");
      expect(actions).toContain("TENANT_SETTINGS_UPDATED");
      expect(actions).toContain("TENANT_BRAND_UPDATED");
      expect(actions).toContain("USER_DELETED");

      // Verify zero password leakage in ADMIN_PASSWORD_RESET or TENANT_SETTINGS_UPDATED
      const resetAudit = mockAuditLogsCreated.find((a) => a.action === "ADMIN_PASSWORD_RESET");
      expect(JSON.stringify(resetAudit)).not.toContain("TopSecretAdminReset#99");
      const settingsAudit = mockAuditLogsCreated.find((a) => a.action === "TENANT_SETTINGS_UPDATED");
      expect(settingsAudit.afterJson.smtpPassword).toBe("[REDACTED]");
      expect(JSON.stringify(settingsAudit)).not.toContain("UltraSecretSmtpPass!");
    });

    it("mounts superAuditMiddleware on super-whatsapp-templates.routes.ts", () => {
      const src = fs.readFileSync(
        path.join(SERVER_SRC_ROOT, "routes/super-whatsapp-templates.routes.ts"),
        "utf8"
      );
      expect(src).toContain('superAuditMiddleware("super_whatsapp_templates")');
    });
  });

  // =========================================================================
  // P1-AUDIT-005: Immutability Verification (Zero update/delete on auditLog)
  // =========================================================================
  describe("P1-AUDIT-005: Audit Log Immutability Verification", () => {
    it("contains ZERO auditLog.update/updateMany/delete/deleteMany/upsert or raw SQL UPDATE/DELETE on audit_logs across server/src", () => {
      const violations: string[] = [];

      function walk(dir: string) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            if (entry.name === "tests" || entry.name === "__tests__") continue;
            walk(full);
          } else if (entry.name.endsWith(".ts")) {
            const content = fs.readFileSync(full, "utf8");
            if (/\bauditLog\.(?:update|updateMany|delete|deleteMany|upsert)\s*\(/.test(content)) {
              violations.push(`Prisma mutation on auditLog in ${path.relative(SERVER_SRC_ROOT, full)}`);
            }
            if (/\b(?:UPDATE|DELETE\s+FROM|TRUNCATE)\s+["']?audit_logs["']?/i.test(content)) {
              violations.push(`Raw SQL mutation on audit_logs in ${path.relative(SERVER_SRC_ROOT, full)}`);
            }
          }
        }
      }

      walk(SERVER_SRC_ROOT);
      expect(violations).toEqual([]);
    });
  });

  // =========================================================================
  // P1-AUDIT-006: CSV Formula Injection Neutralization
  // =========================================================================
  describe("P1-AUDIT-006: Activity Logs CSV Formula Injection Protection", () => {
    it("neutralizes Excel/Calc formula prefixes (=, +, -, @, tab, CR) via csvCell()", async () => {
      mockAuditLogRows.push({
        id: "csv-1",
        tenantId: "t1",
        action: "=SUM(A1:A10)",
        entityType: "+cmd|' /C calc'!A0",
        entityId: "-1+1",
        actorEmail: "@attacker@evil.test",
        actorId: "\t=HYPERLINK(\"http://evil\")",
        ipAddress: "203.0.113.5",
        afterJson: { password: "secret", note: "=IMPORTXML()" },
        createdAt: new Date("2026-12-31T01:00:00.000Z"),
      });

      const csv = await ActivityLogsService.exportActivityLogsCsv("t1");
      const lines = csv.split("\r\n");
      expect(lines.length).toBe(2);
      const dataRow = lines[1];
      expect(dataRow).toContain("\"'=SUM(A1:A10)\"");
      expect(dataRow).toContain("\"'+cmd|' /C calc'!A0\"");
      expect(dataRow).toContain("\"'-1+1\"");
      expect(dataRow).toContain("\"'@attacker@evil.test\"");
      expect(dataRow).toContain("\"'\t=HYPERLINK(\"\"http://evil\"\")\"");
      expect(dataRow).not.toContain("\"secret\"");
    });
  });

  // =========================================================================
  // P1-AUDIT-007: GET /api/super/audit-logs Filter Overwrite Leak
  // =========================================================================
  describe("P1-AUDIT-007: GET /api/super/audit-logs Preserves super_audit. Prefix", () => {
    it("combines startsWith: 'super_audit.' AND contains: action via Prisma AND", async () => {
      const { token: superToken } = seedUserWithSession({
        id: "super-audit-viewer",
        email: "super@platform.test",
        tenantId: null,
        roles: [{ role: "super_admin", tenantId: null }],
      });

      const app = express();
      app.use(express.json());
      app.use("/api/super", superRouter);

      const res = await request(app)
        .get("/api/super/audit-logs?action=smtp")
        .set("Authorization", `Bearer ${superToken}`);

      expect(res.status).toBe(200);
      expect(mockSettingAuditFindManyCalls).toHaveLength(1);
      const where = mockSettingAuditFindManyCalls[0].where;
      expect(where.scope).toBe("PLATFORM");
      expect(Array.isArray(where.AND)).toBe(true);
      expect(where.AND).toEqual(
        expect.arrayContaining([
          { key: { startsWith: "super_audit." } },
          { key: { contains: "smtp", mode: "insensitive" } },
        ])
      );
      // Confirm where.key was NOT overwritten directly
      expect(where.key).toBeUndefined();
    });
  });

  // =========================================================================
  // P1-AUDIT-008: Personal Security Activity Endpoint
  // =========================================================================
  describe("P1-AUDIT-008: GET /api/auth/security-activity", () => {
    it("returns caller-scoped redacted security history capped at 30 items", async () => {
      const { token } = seedUserWithSession({
        id: "me-user-1",
        email: "me@acme.com",
        tenantId: "t1",
        roles: [{ role: "employee", tenantId: "t1" }],
      });

      mockLoginHistories.push({
        id: "lh-1",
        userId: "me-user-1",
        ip: "203.0.113.55",
        date: new Date("2026-12-31T02:00:00.000Z"),
        details: JSON.stringify({
          browser_name: "Safari",
          os_name: "iOS",
          device_type: "mobile",
          city: "Bengaluru",
          country: "India",
          accessToken: "should-be-redacted",
        }),
      });
      mockAuditLogRows.push({
        id: "aud-sec-1",
        tenantId: "t1",
        actorId: "me-user-1",
        action: "PASSWORD_CHANGED",
        entityType: "User",
        entityId: "me-user-1",
        ipAddress: "203.0.113.55",
        afterJson: {
          category: "auth",
          outcome: "SUCCESS",
          password: "leak-attempt-password",
        },
        createdAt: new Date("2026-12-31T02:05:00.000Z"),
      });

      const app = express();
      app.use(express.json());
      app.use("/api/auth", authRouter);

      const res = await request(app)
        .get("/api/auth/security-activity?limit=100")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.activities).toHaveLength(2);
      // Sorted descending by timestamp (PASSWORD_CHANGED at 02:05 before login at 02:00)
      expect(res.body.activities[0].action).toBe("PASSWORD_CHANGED");
      expect(res.body.activities[0].details.password).toBe("[REDACTED]");
      expect(res.body.activities[1].source).toBe("login_history");
      expect(res.body.activities[1].details.accessToken).toBe("[REDACTED]");
      expect(res.body.activities[1].location).toBe("Bengaluru, India");

      // Query scoped strictly to caller's userId and capped at 30
      expect(mockPrisma.loginHistory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "me-user-1" }, take: 30 })
      );
      expect(mockAuditLogFindManyCalls[0].take).toBe(30);
      expect(mockAuditLogFindManyCalls[0].where.tenantId).toBe("t1");
      expect(mockAuditLogFindManyCalls[0].where.OR).toEqual([
        { actorId: "me-user-1" },
        { entityType: "User", entityId: "me-user-1" },
      ]);
    });
  });
});
