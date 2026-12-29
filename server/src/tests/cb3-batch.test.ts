import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

import { rawPrisma } from "../prisma";
import { authAccountCache, invalidateAuthCache } from "../middleware/auth";
import { AuditService } from "../services/audit.service";
import { TenantConnectionManager } from "../services/tenant-connection-manager.service";
import {
  getPublicSignupStatus,
  requestPublicRegistrationOtp,
  verifyPublicRegistrationOtp,
  submitPublicRegistration,
  resetPublicRegistrationCaches,
} from "../services/public-registration.service";
import {
  getEmployeeBiometricConsent,
  recordEmployeeBiometricConsentDecision,
  withdrawEmployeeBiometricConsent,
  listTenantBiometricConsentStatuses,
} from "../services/privacy/biometric-consent.service";
import { authRouter } from "../routes/auth.routes";
import { employeeSelfServiceRouter } from "../routes/employee-self-service.routes";
import { hrSmartAttendanceRouter, meSmartAttendanceRouter } from "../routes/smart-attendance.routes";
import { hrEmployeesRouter } from "../routes/hr-employees.routes";
import { EmployeeService } from "../services/employee.service";
import { TurnstileService } from "../services/security/turnstile.service";

const TEST_SECRET = process.env.JWT_SECRET || "dev-only-jwt-secret-key-change-in-production";

function makeAuthToken(opts: {
  userId: string;
  email: string;
  tenantId: string;
  sessionId: string;
  roles: string[];
  permissions?: string[];
}) {
  return jwt.sign(
    {
      userId: opts.userId,
      email: opts.email,
      tenantId: opts.tenantId,
      sessionId: opts.sessionId,
      roles: opts.roles,
      permissions: opts.permissions || [],
    },
    TEST_SECRET,
    { expiresIn: "15m" }
  );
}

function seedCachedUser(opts: {
  userId: string;
  email: string;
  tenantId: string;
  roles: string[];
  permissions?: string[];
}) {
  authAccountCache.set(`${opts.userId}:${opts.tenantId}`, {
    account: {
      id: opts.userId,
      email: opts.email,
      isActive: true,
      profile: { tenantId: opts.tenantId, fullName: opts.email },
      roles: opts.roles.map((r) => ({ role: r, tenantId: opts.tenantId })),
      employees: [{ id: `emp-${opts.userId}`, tenantId: opts.tenantId, status: "active" }],
      workspaceRoleAssignments: [],
    },
    userPermissions: opts.permissions || [],
    deniedPermissions: [],
    permissionScopes: {},
    permissionVersion: 1,
    roleAssignmentLoaded: true,
    isWorkspaceDisabled: false,
    expiresAt: Date.now() + 60_000,
  });
}

describe("Batch CB-3: Registration Wizard, DPDP Biometric Consent & Employee Search (FIX-041, FIX-035, FIX-042)", () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    invalidateAuthCache();
    resetPublicRegistrationCaches();
    TurnstileService.clearCache();
    process.env = { ...savedEnv };
    vi.spyOn(AuditService, "log").mockResolvedValue(undefined as any);
    vi.spyOn(AuditService, "logMutation").mockResolvedValue(undefined as any);
    vi.spyOn(rawPrisma.auditLog, "create").mockResolvedValue({ id: "audit-cb3-mock" } as any);
    vi.spyOn(rawPrisma.setting, "findMany").mockResolvedValue([] as any);
    vi.spyOn(TenantConnectionManager.getInstance(), "getClientForTenant").mockResolvedValue({
      client: rawPrisma as any,
      strategy: "SHARED",
      status: "ACTIVE",
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    invalidateAuthCache();
    resetPublicRegistrationCaches();
    TurnstileService.clearCache();
    process.env = { ...savedEnv };
  });

  // =========================================================================
  // FIX-041: Feature-Gated Public Registration Security
  // =========================================================================
  describe("FIX-041: Public Registration Feature Flag, OTP, Turnstile & Anti-Abuse", () => {
    it("is strictly disabled by default across /signup-status, /register/request-otp, /register/verify-otp, and /register", async () => {
      delete process.env.SELF_SERVICE_SIGNUP_ENABLED;
      const app = express();
      app.use(express.json());
      app.use("/api/auth", authRouter);

      const statusRes = await request(app).get("/api/auth/signup-status");
      expect(statusRes.status).toBe(200);
      expect(statusRes.body?.enabled).toBe(false);
      expect(statusRes.body?.mode).toBe("super_admin_only");

      const reqOtp = await request(app).post("/api/auth/register/request-otp").send({});
      expect(reqOtp.status).toBe(403);
      expect(reqOtp.body?.code).toBe("SIGNUP_DISABLED");

      const verOtp = await request(app).post("/api/auth/register/verify-otp").send({});
      expect(verOtp.status).toBe(403);
      expect(verOtp.body?.code).toBe("SIGNUP_DISABLED");

      const regRes = await request(app).post("/api/auth/register").send({});
      expect(regRes.status).toBe(403);
      expect(regRes.body?.code).toBe("SIGNUP_DISABLED");
    });

    it("rejects invalid company/admin emails, enforces 30s OTP resend cooldown, hides OTP in responses, and blocks brute-force after 5 invalid attempts", async () => {
      process.env.SELF_SERVICE_SIGNUP_ENABLED = "true";

      const badCompany = await requestPublicRegistrationOtp({
        companyName: "Acme Corp",
        companyEmail: "not-an-email",
        adminFullName: "Priya N",
        adminEmail: "priya@acme.in",
      });
      expect(badCompany.status).toBe(400);
      expect(badCompany.body.code).toBe("VALIDATION_ERROR");

      const badAdmin = await requestPublicRegistrationOtp({
        companyName: "Acme Corp",
        companyEmail: "hr@acme.in",
        adminFullName: "Priya N",
        adminEmail: "bad-admin-email",
      });
      expect(badAdmin.status).toBe(400);

      let dispatchedOtp = "";
      const sendMock = vi.fn(async (opts: any) => {
        dispatchedOtp = opts.otpCode;
        return { success: true, messageId: "msg-1" };
      });

      const sent = await requestPublicRegistrationOtp(
        {
          companyName: "Acme Corp",
          companyEmail: "hr@acme.in",
          adminFullName: "Priya N",
          adminEmail: "priya@acme.in",
        },
        { sendEmail: sendMock }
      );
      expect(sent.status).toBe(200);
      expect(sent.body.code).toBe("OTP_SENT");
      expect(JSON.stringify(sent.body)).not.toContain(dispatchedOtp);
      expect(/^\d{6}$/.test(dispatchedOtp)).toBe(true);

      // Resend cooldown within 30s -> 429
      const resendEarly = await requestPublicRegistrationOtp(
        {
          companyName: "Acme Corp",
          companyEmail: "hr@acme.in",
          adminFullName: "Priya N",
          adminEmail: "priya@acme.in",
        },
        { sendEmail: sendMock }
      );
      expect(resendEarly.status).toBe(429);
      expect(resendEarly.body.code).toBe("OTP_RESEND_COOLDOWN");

      // 4 invalid attempts decrement remainingAttempts, 5th invalidates with 429 OTP_MAX_ATTEMPTS
      const wrongCode = dispatchedOtp === "000000" ? "111111" : "000000";
      for (let i = 1; i <= 4; i++) {
        const res = await verifyPublicRegistrationOtp({
          adminEmail: "priya@acme.in",
          companyEmail: "hr@acme.in",
          otp: wrongCode,
        });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe("INVALID_OTP");
        expect(res.body.remainingAttempts).toBe(5 - i);
      }
      const fifth = await verifyPublicRegistrationOtp({
        adminEmail: "priya@acme.in",
        companyEmail: "hr@acme.in",
        otp: wrongCode,
      });
      expect(fifth.status).toBe(429);
      expect(fifth.body.code).toBe("OTP_MAX_ATTEMPTS");

      // Even correct OTP is now rejected because brute-force invalidated it
      const afterLock = await verifyPublicRegistrationOtp({
        adminEmail: "priya@acme.in",
        companyEmail: "hr@acme.in",
        otp: dispatchedOtp,
      });
      expect(afterLock.status).toBe(400);
      expect(afterLock.body.code).toBe("OTP_EXPIRED");
    });

    it("fails closed on missing/invalid Turnstile, blocks duplicates & token replay, and never auto-creates tenants on valid submit", async () => {
      process.env.SELF_SERVICE_SIGNUP_ENABLED = "true";

      let otp = "";
      await requestPublicRegistrationOtp(
        {
          companyName: "Nova Tech India",
          companyEmail: "ops@novatech.in",
          adminFullName: "Karthik R",
          adminEmail: "karthik@novatech.in",
        },
        {
          sendEmail: async (opts) => {
            otp = opts.otpCode;
            return { success: true };
          },
        }
      );

      const verified = await verifyPublicRegistrationOtp({
        adminEmail: "karthik@novatech.in",
        companyEmail: "ops@novatech.in",
        otp,
      });
      expect(verified.status).toBe(200);
      const verificationToken = String(verified.body.verificationToken);
      expect(verificationToken.length).toBeGreaterThan(20);

      const basePayload = {
        companyName: "Nova Tech India",
        companyEmail: "ops@novatech.in",
        companyPhone: "+91 98400 12345",
        country: "India",
        businessType: "IT / SaaS",
        companyWebsite: "https://novatech.in",
        adminFullName: "Karthik R",
        adminEmail: "karthik@novatech.in",
        adminPhone: "+91 98400 12346",
        adminDesignation: "CTO",
        password: "StrongPassword@2026!",
        confirmPassword: "StrongPassword@2026!",
        verificationToken,
        acceptedTerms: true,
        acceptedPrivacy: true,
      };

      const tenantCreateSpy = vi.spyOn(rawPrisma.tenant, "create");

      // 1. Missing Turnstile config fails closed -> 503
      delete process.env.TURNSTILE_SECRET_KEY;
      delete process.env.TURNSTILE_SECRET;
      delete process.env.TURNSTILE_SITE_KEY;
      delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
      expect(getPublicSignupStatus().turnstileConfigured).toBe(false);
      const missingTs = await submitPublicRegistration({ ...basePayload, turnstileToken: "any-tok" });
      expect(missingTs.status).toBe(503);
      expect(missingTs.body.code).toBe("TURNSTILE_NOT_CONFIGURED");
      expect(tenantCreateSpy).not.toHaveBeenCalled();

      // 2. Invalid Turnstile token rejected -> 403
      process.env.TURNSTILE_ENABLED = "true";
      process.env.TURNSTILE_SECRET_KEY = "real-test-secret";
      process.env.TURNSTILE_SITE_KEY = "0x4AAAAAAA_test_site_key";
      const badTs = await submitPublicRegistration(
        { ...basePayload, turnstileToken: "bad-token" },
        {
          verifyTurnstile: async () => ({
            success: false,
            status: "rejected",
            code: "TURNSTILE_CHALLENGE_FAILED",
            reason: "Rejected bot token.",
          }),
        }
      );
      expect(badTs.status).toBe(403);
      expect(badTs.body.code).toBe("TURNSTILE_CHALLENGE_FAILED");
      expect(tenantCreateSpy).not.toHaveBeenCalled();

      // 3. Duplicate registration rejected -> 409 (after OTP + Turnstile verification)
      vi.spyOn(rawPrisma.user, "findFirst").mockResolvedValueOnce({ id: "u-existing" } as any);
      vi.spyOn(rawPrisma.tenant, "findFirst").mockResolvedValueOnce(null);
      const dupRes = await submitPublicRegistration(
        { ...basePayload, turnstileToken: "valid-token" },
        { verifyTurnstile: async () => ({ success: true, status: "verified", action: "public_register" }) }
      );
      expect(dupRes.status).toBe(409);
      expect(dupRes.body.code).toBe("DUPLICATE_REGISTRATION");
      expect(tenantCreateSpy).not.toHaveBeenCalled();

      // 4. Valid flow submits pending request -> 202 with tenantAutoCreated: false (never bypasses Super Admin!)
      vi.spyOn(rawPrisma.user, "findFirst").mockResolvedValueOnce(null);
      vi.spyOn(rawPrisma.tenant, "findFirst").mockResolvedValueOnce(null);
      const okRes = await submitPublicRegistration(
        { ...basePayload, turnstileToken: "valid-token" },
        { verifyTurnstile: async () => ({ success: true, status: "verified", action: "public_register" }) }
      );
      expect(okRes.status).toBe(202);
      expect(okRes.body.code).toBe("SIGNUP_REQUEST_SUBMITTED");
      expect(okRes.body.tenantAutoCreated).toBe(false);
      expect(tenantCreateSpy).not.toHaveBeenCalled();

      // 5. Replaying same verificationToken blocked -> 409
      const replayRes = await submitPublicRegistration(
        { ...basePayload, turnstileToken: "valid-token-2" },
        { verifyTurnstile: async () => ({ success: true, status: "verified", action: "public_register" }) }
      );
      expect(replayRes.status).toBe(409);
      expect(replayRes.body.code).toBe("VERIFICATION_TOKEN_REPLAYED");
    });
  });

  // =========================================================================
  // FIX-035: DPDP Biometric Consent Persistence, Enforcement & Isolation
  // =========================================================================
  describe("FIX-035: DPDP Biometric Consent Service, Enrollment Gate & RBAC", () => {
    it("requires explicit opt-in, records grant/decline/withdrawal cleanly without biometric payloads, and enforces self/tenant ownership", async () => {
      const store = new Map<string, any>();
      const fakeDb: any = {
        employee: {
          findFirst: vi.fn(async ({ where }: any) => {
            if (where.id === "emp-1" && where.tenantId === "t-1") {
              return { id: "emp-1", tenantId: "t-1", userId: "u-1", employeeCode: "E001" };
            }
            return null;
          }),
        },
        setting: {
          findFirst: vi.fn(async ({ where }: any) => store.get(`${where.scopeId}:${where.key}`) || null),
          create: vi.fn(async ({ data }: any) => {
            const row = { id: `set-${store.size + 1}`, ...data };
            store.set(`${data.scopeId}:${data.key}`, row);
            return row;
          }),
          update: vi.fn(async ({ where, data }: any) => {
            for (const [k, v] of store.entries()) {
              if (v.id === where.id) {
                const updated = { ...v, ...data };
                store.set(k, updated);
                return updated;
              }
            }
            return null;
          }),
          findMany: vi.fn(async ({ where }: any) =>
            Array.from(store.values()).filter((r) => r.scopeId === where.scopeId && r.group === where.group)
          ),
        },
        employeeFaceProfile: {
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
      };

      // 1. Default status is not_recorded with supported non-biometric fallbacks
      const initial = await getEmployeeBiometricConsent(fakeDb, {
        tenantId: "t-1",
        employeeId: "emp-1",
        userId: "u-1",
      });
      expect(initial.consent.status).toBe("not_recorded");
      expect(initial.notice.supportedFallbacks.map((f) => f.method)).toEqual([
        "web_check_in",
        "regularization_approval",
        "kiosk_pin",
      ]);

      // 2. Cross-employee / cross-tenant access rejected
      await expect(
        getEmployeeBiometricConsent(fakeDb, { tenantId: "t-1", employeeId: "emp-1", userId: "u-other" })
      ).rejects.toMatchObject({ statusCode: 403, code: "BIOMETRIC_CONSENT_IDENTITY_MISMATCH" });
      await expect(
        getEmployeeBiometricConsent(fakeDb, { tenantId: "t-2", employeeId: "emp-1", userId: "u-1" })
      ).rejects.toMatchObject({ statusCode: 404 });

      // 3. Implicit grant without explicitConfirmation === true rejected
      await expect(
        recordEmployeeBiometricConsentDecision(fakeDb, {
          tenantId: "t-1",
          employeeId: "emp-1",
          userId: "u-1",
          decision: "granted",
          explicitConfirmation: false,
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "EXPLICIT_CONSENT_REQUIRED" });

      // 4. Decline works without penalty
      const declined = await recordEmployeeBiometricConsentDecision(fakeDb, {
        tenantId: "t-1",
        employeeId: "emp-1",
        userId: "u-1",
        decision: "declined",
        preferredFallbackMethod: "regularization_approval",
      });
      expect(declined.consent.status).toBe("declined");
      expect(declined.consent.preferredFallbackMethod).toBe("regularization_approval");

      // 5. Explicit grant succeeds and never includes biometric payload
      const granted = await recordEmployeeBiometricConsentDecision(fakeDb, {
        tenantId: "t-1",
        employeeId: "emp-1",
        userId: "u-1",
        decision: "granted",
        explicitConfirmation: true,
      });
      expect(granted.consent.status).toBe("granted");
      expect(granted.consent.consentedAt).toBeTruthy();
      expect(JSON.stringify(granted)).not.toContain("faceSignatureHash");
      expect(JSON.stringify(granted)).not.toContain("enrolledPhotoUrl");

      // 6. Withdraw deactivates active face profile and records withdrawnAt
      const withdrawn = await withdrawEmployeeBiometricConsent(fakeDb, {
        tenantId: "t-1",
        employeeId: "emp-1",
        userId: "u-1",
        preferredFallbackMethod: "web_check_in",
      });
      expect(withdrawn.consent.status).toBe("withdrawn");
      expect(withdrawn.consent.withdrawnAt).toBeTruthy();
      expect(withdrawn.faceProfileDeactivated).toBe(true);
      expect(fakeDb.employeeFaceProfile.updateMany).toHaveBeenCalledWith({
        where: { tenantId: "t-1", employeeId: "emp-1", status: "active" },
        data: { status: "revoked" },
      });

      // 7. Tenant HR list isolates by tenantId and strips history/biometrics
      const t1List = await listTenantBiometricConsentStatuses(fakeDb, "t-1");
      const t2List = await listTenantBiometricConsentStatuses(fakeDb, "t-2");
      expect(t1List).toHaveLength(1);
      expect(t1List[0].status).toBe("withdrawn");
      expect((t1List[0] as any).faceSignatureHash).toBeUndefined();
      expect(t2List).toHaveLength(0);
    });

    it("blocks /me/smart-attendance/enroll-face with 403 BIOMETRIC_CONSENT_REQUIRED until consent is granted, and enforces HR RBAC on /biometric-consents", async () => {
      vi.spyOn(rawPrisma.deviceSession, "findUnique").mockImplementation(async ({ where }: any) => {
        if (where?.id === "sess-emp-bio") {
          return { id: "sess-emp-bio", userId: "u-bio", tenantId: "t-bio", revoked: false, expiresAt: new Date(Date.now() + 3600_000) } as any;
        }
        return null;
      });
      vi.spyOn(rawPrisma.deviceSession, "updateMany").mockResolvedValue({ count: 1 } as any);
      vi.spyOn(rawPrisma.tenantModule, "findFirst").mockResolvedValue({ isEnabled: true } as any);
      vi.spyOn(rawPrisma.tenantAddon, "findFirst").mockResolvedValue({ id: "ta-smart", status: "active" } as any);
      vi.spyOn(rawPrisma.tenantAddon, "findMany").mockResolvedValue([{ addon: { slug: "smart-attendance" }, status: "active" }] as any);
      vi.spyOn(rawPrisma.tenant, "findUnique").mockResolvedValue({ id: "t-bio", slug: "bio-corp", status: "active", plan: { featuresJson: { addons: ["smart-attendance"] } } } as any);
      vi.spyOn(rawPrisma.employee, "findFirst").mockResolvedValue({
        id: "emp-bio-1",
        tenantId: "t-bio",
        userId: "u-bio",
        email: "emp@bio.test",
        employeeCode: "BIO01",
      } as any);
      vi.spyOn(rawPrisma.setting, "findFirst").mockResolvedValue(null);

      seedCachedUser({
        userId: "u-bio",
        email: "emp@bio.test",
        tenantId: "t-bio",
        roles: ["employee"],
      });

      const empToken = makeAuthToken({
        userId: "u-bio",
        email: "emp@bio.test",
        tenantId: "t-bio",
        sessionId: "sess-emp-bio",
        roles: ["employee"],
      });

      const app = express();
      app.use(express.json());
      app.use("/api/v1/me", employeeSelfServiceRouter);
      app.use("/api/me/smart-attendance", meSmartAttendanceRouter);
      app.use("/api/hr/smart-attendance", hrSmartAttendanceRouter);

      // 1. Employee tries to enroll without consent -> 403 BIOMETRIC_CONSENT_REQUIRED
      const blockedEnroll = await request(app)
        .post("/api/me/smart-attendance/enroll-face")
        .set("Authorization", `Bearer ${empToken}`)
        .send({ selfiePhotoUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/" });
      expect(blockedEnroll.status).toBe(403);
      expect(blockedEnroll.body?.code).toBe("BIOMETRIC_CONSENT_REQUIRED");

      // 2. Employee cannot access HR biometric-consents overview -> 403
      const blockedHr = await request(app)
        .get("/api/hr/smart-attendance/biometric-consents")
        .set("Authorization", `Bearer ${empToken}`);
      expect(blockedHr.status).toBe(403);

      // 3. Employee can read own /api/v1/me/privacy/biometric-consent -> 200
      const selfConsent = await request(app)
        .get("/api/v1/me/privacy/biometric-consent")
        .set("Authorization", `Bearer ${empToken}`);
      expect(selfConsent.status).toBe(200);
      expect(selfConsent.body?.consent?.status).toBe("not_recorded");
      expect(selfConsent.body?.notice?.supportedFallbacks?.length).toBe(3);
    });
  });

  // =========================================================================
  // FIX-042: EmployeeCombobox Backend Search, Pagination, Active Filter & Isolation
  // =========================================================================
  describe("FIX-042: Tenant-Isolated Paginated Employee Search Contract", () => {
    it("enforces authentication, strips client dataScope, passes search/status/limit to EmployeeService, and prevents unbounded reads", async () => {
      vi.spyOn(rawPrisma.deviceSession, "findUnique").mockResolvedValue({
        id: "sess-hr-cb3",
        userId: "u-hr-cb3",
        tenantId: "t-emp-cb3",
        revoked: false,
        expiresAt: new Date(Date.now() + 3600_000),
      } as any);
      vi.spyOn(rawPrisma.deviceSession, "updateMany").mockResolvedValue({ count: 1 } as any);
      vi.spyOn(rawPrisma.tenant, "findUnique").mockResolvedValue({
        id: "t-emp-cb3",
        slug: "emp-cb3",
        status: "active",
      } as any);
      vi.spyOn(rawPrisma.employee, "findFirst").mockResolvedValue({
        id: "emp-hr-1",
        tenantId: "t-emp-cb3",
        userId: "u-hr-cb3",
      } as any);

      seedCachedUser({
        userId: "u-hr-cb3",
        email: "hr@cb3.test",
        tenantId: "t-emp-cb3",
        roles: ["hr_manager"],
        permissions: ["hrm.employees.view"],
      });

      const hrToken = makeAuthToken({
        userId: "u-hr-cb3",
        email: "hr@cb3.test",
        tenantId: "t-emp-cb3",
        sessionId: "sess-hr-cb3",
        roles: ["hr_manager"],
        permissions: ["hrm.employees.view"],
      });

      const listSpy = vi.spyOn(EmployeeService, "listEmployees").mockResolvedValue({
        data: [{ id: "emp-a", firstName: "Ananya", lastName: "Iyer", employeeCode: "EMP001" }],
        meta: { total: 42, page: 1, limit: 25, totalPages: 2 },
      } as any);

      const app = express();
      app.use(express.json());
      app.use("/api/v1/hr/employees", hrEmployeesRouter);

      // 1. Unauthenticated blocked -> 401
      const unauth = await request(app).get("/api/v1/hr/employees?search=Ananya&limit=25");
      expect(unauth.status).toBe(401);

      // 2. Authenticated search forwards search, status=active, page, limit & strips client dataScope
      const res = await request(app)
        .get("/api/v1/hr/employees?search=Ananya&status=active&page=1&limit=25&dataScope=ALL")
        .set("Authorization", `Bearer ${hrToken}`);
      expect(res.status).toBe(200);
      expect(res.body?.data).toHaveLength(1);
      expect(res.body?.meta?.totalPages).toBe(2);

      expect(listSpy).toHaveBeenCalledTimes(1);
      const [passedTenant, , , passedQuery] = listSpy.mock.calls[0];
      expect(passedTenant).toBe("t-emp-cb3");
      expect(passedQuery.search).toBe("Ananya");
      expect(passedQuery.status).toBe("active");
      expect(passedQuery.limit).toBe("25");
      expect(passedQuery.dataScope).toBeUndefined();
    });
  });
});
