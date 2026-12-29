import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import fs from "fs";
import path from "path";

// Hoisted in-memory store & mocks so Vitest vi.mock factories can reference them safely
const {
  memSettings,
  memTenants,
  memUsers,
  memProfiles,
  memWarehouses,
  memCmsPages,
  mockOtpMap,
  mockEmailCalls,
  mockWaCalls,
  mockState,
  mockDb,
  settingMapKey,
} = vi.hoisted(() => {
  const memSettings = new Map<string, any>();
  const memTenants = new Map<string, any>();
  const memUsers = new Map<string, any>();
  const memProfiles = new Map<string, any>();
  const memWarehouses = new Map<string, any>();
  const memCmsPages = new Map<string, any>();
  const mockOtpMap = new Map<string, { otp: string; expiresAt: Date }>();
  const mockEmailCalls: any[] = [];
  const mockWaCalls: any[] = [];
  const mockState = {
    authUser: null as any,
    resendEligible: { allowed: true, secondsRemaining: 0 },
    failTaskOnce: null as string | null,
  };

  function settingMapKey(scope: string, scopeId: string | null, key: string) {
    return `${scope}::${scopeId ?? "NULL"}::${key}`;
  }

  const mockDb: any = {
    setting: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.scope_scopeId_key) {
          const { scope, scopeId, key } = where.scope_scopeId_key;
          return memSettings.get(settingMapKey(scope, scopeId ?? null, key)) || null;
        }
        return null;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const rec of memSettings.values()) {
          if (where.scope !== undefined && rec.scope !== where.scope) continue;
          if (where.scopeId !== undefined && (rec.scopeId ?? null) !== (where.scopeId ?? null)) continue;
          if (where.key !== undefined && rec.key !== where.key) continue;
          if (where.group !== undefined && rec.group !== where.group) continue;
          return rec;
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const out: any[] = [];
        for (const rec of memSettings.values()) {
          if (where?.scope !== undefined && rec.scope !== where.scope) continue;
          if (where?.scopeId !== undefined && (rec.scopeId ?? null) !== (where.scopeId ?? null)) continue;
          if (where?.key !== undefined && rec.key !== where.key) continue;
          if (where?.group !== undefined && rec.group !== where.group) continue;
          out.push(rec);
        }
        return out;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `set-${memSettings.size + 1}`, ...data, scopeId: data.scopeId ?? null };
        memSettings.set(settingMapKey(rec.scope, rec.scopeId, rec.key), rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, rec] of memSettings.entries()) {
          if (rec.id === where.id) {
            const updated = { ...rec, ...data };
            memSettings.set(k, updated);
            return updated;
          }
        }
        throw new Error("Setting not found");
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const { scope, scopeId, key } = where.scope_scopeId_key;
        const mk = settingMapKey(scope, scopeId ?? null, key);
        const existing = memSettings.get(mk);
        if (existing) {
          const updated = { ...existing, ...update };
          memSettings.set(mk, updated);
          return updated;
        }
        const created = { id: `set-${memSettings.size + 1}`, ...create, scopeId: create.scopeId ?? null };
        memSettings.set(mk, created);
        return created;
      }),
    },
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => memTenants.get(where.id) || null),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = memTenants.get(where.id);
        if (!existing) throw new Error("Tenant not found");
        const updated = { ...existing, ...data };
        memTenants.set(where.id, updated);
        return updated;
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => memUsers.get(where.id) || null),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = memUsers.get(where.id) || { id: where.id };
        const updated = { ...existing, ...data };
        memUsers.set(where.id, updated);
        return updated;
      }),
    },
    profile: {
      findUnique: vi.fn(async ({ where }: any) => memProfiles.get(where.userId) || null),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const existing = memProfiles.get(where.userId);
        const saved = existing ? { ...existing, ...update } : { ...create };
        memProfiles.set(where.userId, saved);
        return saved;
      }),
    },
    employee: {
      findFirst: vi.fn(async () => null),
      update: vi.fn(async () => null),
    },
    companyProfile: {
      findUnique: vi.fn(async () => null),
    },
    gSTRegistration: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async () => null),
      update: vi.fn(async () => null),
    },
    cmsPage: {
      findUnique: vi.fn(async ({ where }: any) => memCmsPages.get(where.slug) || null),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const existing = memCmsPages.get(where.slug);
        const saved = existing ? { ...existing, ...update } : { ...create };
        memCmsPages.set(where.slug, saved);
        return saved;
      }),
    },
    userRole: {
      findMany: vi.fn(async () => [{ role: "tenant_admin" }]),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => ({ id: "ura-1" })),
    },
    workspaceRole: {
      findUnique: vi.fn(async () => ({ id: "role-ws-admin" })),
    },
    warehouse: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const w of memWarehouses.values()) {
          if (w.tenantId === where.tenantId) return w;
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `wh-${memWarehouses.size + 1}`, ...data };
        memWarehouses.set(rec.id, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = memWarehouses.get(where.id);
        const updated = { ...existing, ...data };
        memWarehouses.set(where.id, updated);
        return updated;
      }),
    },
    tenantSubscription: {
      findFirst: vi.fn(async () => ({ planId: "plan-ent" })),
    },
  };

  return {
    memSettings,
    memTenants,
    memUsers,
    memProfiles,
    memWarehouses,
    memCmsPages,
    mockOtpMap,
    mockEmailCalls,
    mockWaCalls,
    mockState,
    mockDb,
    settingMapKey,
  };
});

vi.mock("../prisma", () => ({
  prisma: mockDb,
  rawPrisma: mockDb,
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!mockState.authUser) return res.status(401).json({ error: "Unauthorized" });
    req.user = { ...mockState.authUser };
    next();
  },
  invalidateAuthCache: vi.fn(),
}));

vi.mock("../lib/otp", () => ({
  OTP_EXPIRY_MINUTES: 5,
  createOrReplaceOtp: vi.fn(async (userId: string) => {
    const entry = { otp: "654321", expiresAt: new Date(Date.now() + 10 * 60 * 1000) };
    mockOtpMap.set(userId, entry);
    return entry;
  }),
  verifyOtpCode: vi.fn(async (userId: string, code: string) => {
    const entry = mockOtpMap.get(userId);
    if (!entry) return { valid: false, error: "No active verification code found." };
    if (entry.otp !== code) return { valid: false, error: "Invalid verification code." };
    mockOtpMap.delete(userId);
    return { valid: true };
  }),
  checkResendEligibility: vi.fn(async () => mockState.resendEligible),
  maskEmail: (email: string) => {
    const [u, d] = email.split("@");
    return `${u.slice(0, 2)}***@${d}`;
  },
}));

vi.mock("../lib/email", () => ({
  sendTenantInvitationEmail: vi.fn(async (opts: any) => {
    mockEmailCalls.push({ type: "invitation", ...opts });
    return { success: true, messageId: "msg-invite-1", mode: "outbox" };
  }),
  sendEmailVerificationEmail: vi.fn(async (opts: any) => {
    mockEmailCalls.push({ type: "otp", ...opts });
    return { success: true, messageId: "msg-otp-1" };
  }),
  renderTenantOnboardingInvitationMail: vi.fn(async (opts: any) => ({
    subject: `Activate Your ${opts.companyName} Workspace on MasterHRMS`,
    html: `<!DOCTYPE html><html><body><h1>Activate ${opts.companyName}</h1><a href="${opts.activationUrl}">Verify &amp; Activate Workspace</a></body></html>`,
    text: `Activate ${opts.companyName}: ${opts.activationUrl}`,
    templateId: "tenant-onboarding-invitation",
    fromName: "MasterHRMS",
    fromEmail: "noreply@masterhrms.com",
    supportEmail: "support@masterhrms.com",
    variables: { company_name: opts.companyName, activation_url: opts.activationUrl },
  })),
}));

vi.mock("../services/whatsapp-template.service", () => ({
  WhatsAppTemplateService: {
    dispatchEventTemplate: vi.fn(async (opts: any) => {
      mockWaCalls.push(opts);
      return { attempted: true, ok: true, templateName: "tenant_welcome_v1" };
    }),
  },
}));

vi.mock("../lib/password-worker-pool", () => ({
  hashPasswordQueued: vi.fn(async (pw: string) => `bcrypt::${pw}`),
}));

vi.mock("../lib/jwt", () => ({
  issueHybridSessionToken: vi.fn(() => ({ token: "mock-session-jwt", pqcProof: { alg: "mock" } })),
}));

vi.mock("../lib/auth-cookies", () => ({
  setAuthCookies: vi.fn(),
}));

vi.mock("../services/device-session.service", () => ({
  createDeviceSession: vi.fn(async () => ({ sessionId: "sess-1", refreshToken: "ref-1" })),
}));

vi.mock("../services/company-profile/company-profile.service", () => ({
  CompanyProfileService: {
    upsertProfile: vi.fn(async () => ({ id: "cp-1" })),
  },
}));

vi.mock("../services/tenant-lifecycle-sync.service", () => ({
  invalidateTenantCaches: vi.fn(),
  syncTenantEntitlementsAndRoles: vi.fn(async () => {
    if (mockState.failTaskOnce === "configure_roles") {
      mockState.failTaskOnce = null;
      throw new Error("Simulated transient RBAC sync failure");
    }
    return true;
  }),
}));

vi.mock("../lib/hrm-permissions-catalog", () => ({
  ensureHrmPermissionsSeeded: vi.fn(async () => {
    if (mockState.failTaskOnce === "configure_roles") {
      mockState.failTaskOnce = null;
      throw new Error("Simulated transient RBAC sync failure");
    }
  }),
}));

vi.mock("../lib/retail-roles-sync", () => ({
  ensureTenantRetailRoles: vi.fn(async () => true),
}));

vi.mock("../services/core-modules.service", () => ({
  resolveTenantCoreModules: vi.fn(async () => [
    { key: "hrms", effectiveEnabled: true },
    { key: "payroll", effectiveEnabled: true },
    { key: "calendar", effectiveEnabled: true },
  ]),
}));

vi.mock("../services/storage/r2-tenant-storage.service", () => ({
  R2TenantStorageService: {
    autoProvisionOnTenantCreate: vi.fn(async () => true),
  },
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn(async () => true),
  },
}));

import { tenantOnboardingRouter } from "../routes/tenant-onboarding.routes";
import {
  issueAndDispatchTenantInvitation,
  getTenantOnboardingState,
  resolveOnboardingGateForUser,
  hashInviteToken,
} from "../services/tenant-onboarding.service";

function createApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/onboarding", tenantOnboardingRouter);
  return app;
}

describe("MasterHRMS — Complete Tenant Onboarding & Workspace Initialization Redesign", () => {
  const TENANT_ID = "tenant-new-100";
  const USER_ID = "user-admin-100";
  const ADMIN_EMAIL = "founder@acme-corp.test";

  beforeEach(() => {
    memSettings.clear();
    memTenants.clear();
    memUsers.clear();
    memProfiles.clear();
    memWarehouses.clear();
    memCmsPages.clear();
    mockOtpMap.clear();
    mockEmailCalls.length = 0;
    mockWaCalls.length = 0;
    mockState.resendEligible = { allowed: true, secondsRemaining: 0 };
    mockState.failTaskOnce = null;
    mockState.authUser = null;

    memTenants.set(TENANT_ID, {
      id: TENANT_ID,
      name: "Acme Corp",
      slug: "acme-corp",
      logoUrl: null,
      phone: "+919876543210",
      address: null,
      currency: "INR",
      timezone: "Asia/Kolkata",
      industry: "Technology",
      companySize: "10-50",
      isOnboarded: false,
      createdAt: new Date(),
    });
    memUsers.set(USER_ID, {
      id: USER_ID,
      email: ADMIN_EMAIL,
      passwordHash: "unusable-initial-hash",
    });
    memProfiles.set(USER_ID, {
      userId: USER_ID,
      tenantId: TENANT_ID,
      email: ADMIN_EMAIL,
      fullName: "Arjun Founder",
      phone: "+919876543210",
      avatarUrl: null,
    });
  });

  describe("1. Invitation Creation, Hashing, Delivery & Duplicate Prevention", () => {
    it("generates a 72h token stored ONLY as SHA-256 hash and dispatches Email + WhatsApp", async () => {
      const issued = await issueAndDispatchTenantInvitation({
        tenantId: TENANT_ID,
        tenantName: "Acme Corp",
        tenantSlug: "acme-corp",
        userId: USER_ID,
        adminEmail: ADMIN_EMAIL,
        adminName: "Arjun Founder",
        adminPhone: "+919876543210",
        requestOrigin: "http://localhost:3000",
      });

      expect(issued.rawToken).toMatch(/^[a-f0-9]{64}$/);
      expect(issued.tokenHash).toBe(hashInviteToken(issued.rawToken));
      expect(issued.activationUrl).toBe(`http://localhost:3000/tenant/activate?token=${issued.rawToken}`);

      // Verify raw token is NOT stored in Setting storage (only hashed key)
      for (const [k, v] of memSettings.entries()) {
        expect(k).not.toContain(issued.rawToken);
        expect(JSON.stringify(v)).not.toContain(issued.rawToken);
      }

      // Verify Email + WhatsApp dispatched with activationUrl (no plaintext password)
      expect(mockEmailCalls).toHaveLength(1);
      expect(mockEmailCalls[0].type).toBe("invitation");
      expect(mockEmailCalls[0].activationUrl).toBe(issued.activationUrl);

      expect(mockWaCalls).toHaveLength(1);
      expect(mockWaCalls[0].eventKey).toBe("tenant.onboarding_invitation");
      expect(mockWaCalls[0].variables.activation_url).toBe(issued.activationUrl);

      expect(issued.delivery.email.ok).toBe(true);
      expect(issued.delivery.whatsapp.ok).toBe(true);
      expect(issued.state.status).toBe("INVITED");
      expect(issued.state.invitation.sentCount).toBe(1);
    });

    it("revokes the previous pending token on resend so duplicate active invitations cannot coexist", async () => {
      const app = createApp();
      const first = await issueAndDispatchTenantInvitation({
        tenantId: TENANT_ID,
        tenantName: "Acme Corp",
        tenantSlug: "acme-corp",
        userId: USER_ID,
        adminEmail: ADMIN_EMAIL,
        adminName: "Arjun Founder",
        requestOrigin: "http://localhost:3000",
      });

      const second = await issueAndDispatchTenantInvitation({
        tenantId: TENANT_ID,
        tenantName: "Acme Corp",
        tenantSlug: "acme-corp",
        userId: USER_ID,
        adminEmail: ADMIN_EMAIL,
        adminName: "Arjun Founder",
        requestOrigin: "http://localhost:3000",
      });

      expect(second.rawToken).not.toBe(first.rawToken);
      expect(second.state.invitation.sentCount).toBe(2);

      // Old token MUST return 410 INVITATION_REVOKED
      const oldRes = await request(app).get(`/api/onboarding/invitation/${first.rawToken}`);
      expect(oldRes.status).toBe(410);
      expect(oldRes.body.code).toBe("INVITATION_REVOKED");

      // New token MUST return 200 valid
      const newRes = await request(app).get(`/api/onboarding/invitation/${second.rawToken}`);
      expect(newRes.status).toBe(200);
      expect(newRes.body.valid).toBe(true);
      expect(newRes.body.tenantName).toBe("Acme Corp");
    });
  });

  describe("2. Public Activation, OTP Verification & Password Setup Security", () => {
    it("rejects malformed, unknown, and expired invitation tokens cleanly", async () => {
      const app = createApp();

      const shortRes = await request(app).get("/api/onboarding/invitation/short");
      expect(shortRes.status).toBe(400);

      const unknownRes = await request(app).get("/api/onboarding/invitation/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
      expect(unknownRes.status).toBe(404);
      expect(unknownRes.body.code).toBe("INVITATION_INVALID");

      const issued = await issueAndDispatchTenantInvitation({
        tenantId: TENANT_ID,
        tenantName: "Acme Corp",
        tenantSlug: "acme-corp",
        userId: USER_ID,
        adminEmail: ADMIN_EMAIL,
        adminName: "Arjun Founder",
        sendNotifications: false,
      });

      // Backdate expiry in store
      const key = settingMapKey("PLATFORM", null, `invite:${issued.tokenHash}`);
      const stored = memSettings.get(key);
      stored.valueJson.expiresAt = new Date(Date.now() - 60_000).toISOString();

      const expRes = await request(app).get(`/api/onboarding/invitation/${issued.rawToken}`);
      expect(expRes.status).toBe(410);
      expect(expRes.body.code).toBe("INVITATION_EXPIRED");
    });

    it("executes full Activation -> OTP Verify -> Password Setup -> blocks reuse of used link", async () => {
      const app = createApp();
      const issued = await issueAndDispatchTenantInvitation({
        tenantId: TENANT_ID,
        tenantName: "Acme Corp",
        tenantSlug: "acme-corp",
        userId: USER_ID,
        adminEmail: ADMIN_EMAIL,
        adminName: "Arjun Founder",
        sendNotifications: false,
      });

      // Send OTP
      const sendRes = await request(app).post(`/api/onboarding/invitation/${issued.rawToken}/send-otp`);
      expect(sendRes.status).toBe(200);
      expect(sendRes.body.success).toBe(true);

      // Wrong OTP rejected
      const badOtpRes = await request(app)
        .post(`/api/onboarding/invitation/${issued.rawToken}/verify-email`)
        .send({ code: "000000" });
      expect(badOtpRes.status).toBe(400);

      // Correct OTP transitions INVITED -> ACTIVATED and returns setupToken
      const okOtpRes = await request(app)
        .post(`/api/onboarding/invitation/${issued.rawToken}/verify-email`)
        .send({ code: "654321" });
      expect(okOtpRes.status).toBe(200);
      expect(okOtpRes.body.status).toBe("ACTIVATED");
      expect(typeof okOtpRes.body.setupToken).toBe("string");

      const setupToken = okOtpRes.body.setupToken;

      // Weak password rejected
      const weakRes = await request(app).post("/api/onboarding/setup-password").send({
        token: issued.rawToken,
        setupToken,
        password: "password123",
        confirmPassword: "password123",
      });
      expect(weakRes.status).toBe(400);

      // Strong password succeeds, activates account, transitions ACTIVATED -> PASSWORD_CONFIGURED
      const pwRes = await request(app).post("/api/onboarding/setup-password").send({
        token: issued.rawToken,
        setupToken,
        password: "StrongPassword@2026!",
        confirmPassword: "StrongPassword@2026!",
      });
      expect(pwRes.status).toBe(200);
      expect(pwRes.body.status).toBe("PASSWORD_CONFIGURED");
      expect(pwRes.body.nextRoute).toBe("/onboarding/personal-profile");
      expect(memUsers.get(USER_ID).passwordHash).toBe("bcrypt::StrongPassword@2026!");

      // Revisiting used invitation link returns 409 INVITATION_ALREADY_ACTIVATED
      const reuseRes = await request(app).get(`/api/onboarding/invitation/${issued.rawToken}`);
      expect(reuseRes.status).toBe(409);
      expect(reuseRes.body.code).toBe("INVITATION_ALREADY_ACTIVATED");
    });
  });

  describe("3. Mandatory Step Order, RBAC Isolation & Real 6-Task Idempotent Initialization", () => {
    it("blocks HR Admin and Employee from calling onboarding mutation endpoints (403 TENANT_ADMIN_ONLY)", async () => {
      const app = createApp();
      mockState.authUser = { userId: "hr-1", email: "hr@acme.test", tenantId: TENANT_ID, roles: ["hr_admin"] };

      const hrRes = await request(app).put("/api/onboarding/personal-profile").send({
        fullName: "HR Manager",
        designation: "HR Head",
        phone: "+919876543211",
      });
      expect(hrRes.status).toBe(403);
      expect(hrRes.body.code).toBe("TENANT_ADMIN_ONLY");

      mockState.authUser = { userId: "emp-1", email: "emp@acme.test", tenantId: TENANT_ID, roles: ["employee"] };
      const empRes = await request(app).post("/api/onboarding/initialize");
      expect(empRes.status).toBe(403);
    });

    it("enforces sequential flow: Personal -> Company -> Real 6-Task Init (with safe retry) -> Welcome -> Tour", async () => {
      const app = createApp();
      const issued = await issueAndDispatchTenantInvitation({
        tenantId: TENANT_ID,
        tenantName: "Acme Corp",
        tenantSlug: "acme-corp",
        userId: USER_ID,
        adminEmail: ADMIN_EMAIL,
        adminName: "Arjun Founder",
        sendNotifications: false,
      });

      await request(app).post(`/api/onboarding/invitation/${issued.rawToken}/send-otp`);
      const vRes = await request(app)
        .post(`/api/onboarding/invitation/${issued.rawToken}/verify-email`)
        .send({ code: "654321" });
      await request(app).post("/api/onboarding/setup-password").send({
        token: issued.rawToken,
        setupToken: vRes.body.setupToken,
        password: "StrongPassword@2026!",
        confirmPassword: "StrongPassword@2026!",
      });

      // Authenticate as Tenant Admin
      mockState.authUser = { userId: USER_ID, email: ADMIN_EMAIL, tenantId: TENANT_ID, roles: ["tenant_admin"] };

      // Gate must require onboarding at /onboarding/personal-profile
      const gate1 = await resolveOnboardingGateForUser({
        tenantId: TENANT_ID,
        isSuperAdmin: false,
        isImpersonating: false,
        isTenantAdmin: true,
        tenantIsOnboarded: false,
      });
      expect(gate1.requiresOnboarding).toBe(true);
      expect(gate1.onboardingRoute).toBe("/onboarding/personal-profile");

      // Trying to skip straight to Company Profile BEFORE Personal Profile -> 400!
      const skipCompRes = await request(app).put("/api/onboarding/company-profile").send({
        companyName: "Acme Corp Pvt Ltd",
        industry: "information_technology_it",
        phone: "+919876543210",
        email: "contact@acme-corp.test",
        addressLine1: "42 Tech Park",
        country: "India",
        state: "Tamil Nadu",
        city: "Chennai",
        pincode: "600001",
      });
      expect(skipCompRes.status).toBe(400);

      // Step 1: Complete Personal Profile
      const ppRes = await request(app).put("/api/onboarding/personal-profile").send({
        fullName: "Arjun Founder",
        designation: "Chief Executive Officer",
        phone: "+919876543210",
        personalEmail: "arjun.personal@example.com",
        avatarUrl: "https://cdn.example.com/avatar.png",
      });
      expect(ppRes.status).toBe(200);
      expect(ppRes.body.status).toBe("PERSONAL_PROFILE");
      expect(ppRes.body.nextRoute).toBe("/onboarding/company-profile");

      // Partial resume check: logging back in now routes straight to /onboarding/company-profile!
      const gate2 = await resolveOnboardingGateForUser({
        tenantId: TENANT_ID,
        isSuperAdmin: false,
        isImpersonating: false,
        isTenantAdmin: true,
        tenantIsOnboarded: false,
      });
      expect(gate2.requiresOnboarding).toBe(true);
      expect(gate2.onboardingRoute).toBe("/onboarding/company-profile");

      // Trying to initialize BEFORE Company Profile -> 400!
      const skipInitRes = await request(app).post("/api/onboarding/initialize");
      expect(skipInitRes.status).toBe(400);

      // Step 2: Complete Company Profile (with Light/Dark Horizontal/Vertical Logos + Regional & Mandatory Settings)
      const cpRes = await request(app).put("/api/onboarding/company-profile").send({
        companyName: "Acme Global Technologies",
        legalName: "Acme Global Technologies Pvt Ltd",
        logoHorizontalLight: "/uploads/branding/acme-light-h.png",
        logoHorizontalDark: "/uploads/branding/acme-dark-h.png",
        logoVerticalLight: "/uploads/branding/acme-light-v.png",
        logoVerticalDark: "/uploads/branding/acme-dark-v.png",
        industry: "information_technology_it",
        companyType: "pvt_ltd",
        phone: "+914422334455",
        email: "hello@acme-corp.test",
        emailFromName: "Acme Global HR",
        titleText: "Acme Global Workspace",
        footerText: "© 2026 Acme Global Technologies. All rights reserved.",
        addressLine1: "42 Tech Park Road",
        country: "India",
        state: "Tamil Nadu",
        city: "Chennai",
        pincode: "600001",
        gstin: "33AABCU9603R1ZM",
        currency: "USD",
        symbolPosition: "prefix",
        timezone: "America/New_York",
        dateFormat: "MM/DD/YYYY",
        timeFormat: "12h",
        defaultLanguage: "en",
        workingDays: {
          monday: true,
          tuesday: true,
          wednesday: true,
          thursday: true,
          friday: true,
          saturday: true,
          sunday: false,
        },
      });
      expect(cpRes.status).toBe(200);
      expect(cpRes.body.status).toBe("COMPANY_PROFILE");
      expect(cpRes.body.nextRoute).toBe("/onboarding/initializing");
      // Tenant is NOT marked isOnboarded until initialization completes!
      expect(memTenants.get(TENANT_ID).isOnboarded).toBe(false);

      // Verify authoritative tenant_system_settings sections were synced!
      const sysSystemSetting = memSettings.get(settingMapKey("TENANT", TENANT_ID, "system"));
      const sysBrandSetting = memSettings.get(settingMapKey("TENANT", TENANT_ID, "brand"));
      const sysCurrencySetting = memSettings.get(settingMapKey("TENANT", TENANT_ID, "currency"));
      const sysWorkingDaysSetting = memSettings.get(settingMapKey("TENANT", TENANT_ID, "working_days"));
      const sysCompanySetting = memSettings.get(settingMapKey("TENANT", TENANT_ID, "company"));

      expect(sysSystemSetting?.valueJson?.dateFormat).toBe("MM/DD/YYYY");
      expect(sysSystemSetting?.valueJson?.timeFormat).toBe("12h");
      expect(sysSystemSetting?.valueJson?.defaultTimezone).toBe("America/New_York");
      expect(sysBrandSetting?.valueJson?.logoDark).toBe("/uploads/branding/acme-light-h.png");
      expect(sysBrandSetting?.valueJson?.logoLight).toBe("/uploads/branding/acme-dark-h.png");
      expect(sysBrandSetting?.valueJson?.logoVerticalLight).toBe("/uploads/branding/acme-light-v.png");
      expect(sysBrandSetting?.valueJson?.logoVerticalDark).toBe("/uploads/branding/acme-dark-v.png");
      expect(sysBrandSetting?.valueJson?.titleText).toBe("Acme Global Workspace");
      expect(sysBrandSetting?.valueJson?.footerText).toBe("© 2026 Acme Global Technologies. All rights reserved.");
      expect(sysCurrencySetting?.valueJson?.defaultCurrency).toBe("USD");
      expect(sysCurrencySetting?.valueJson?.symbol).toBe("$");
      expect(sysWorkingDaysSetting?.valueJson?.saturday).toBe(true);
      expect(sysCompanySetting?.valueJson?.emailFromName).toBe("Acme Global HR");

      // Verify GET /api/onboarding/state hydrates all new logo variants and locale/mandatory fields back cleanly
      const hydratedStateRes = await request(app).get("/api/onboarding/state");
      expect(hydratedStateRes.status).toBe(200);
      expect(hydratedStateRes.body.companyProfile.logoHorizontalLight).toBe("/uploads/branding/acme-light-h.png");
      expect(hydratedStateRes.body.companyProfile.logoHorizontalDark).toBe("/uploads/branding/acme-dark-h.png");
      expect(hydratedStateRes.body.companyProfile.logoVerticalLight).toBe("/uploads/branding/acme-light-v.png");
      expect(hydratedStateRes.body.companyProfile.logoVerticalDark).toBe("/uploads/branding/acme-dark-v.png");
      expect(hydratedStateRes.body.companyProfile.dateFormat).toBe("MM/DD/YYYY");
      expect(hydratedStateRes.body.companyProfile.timeFormat).toBe("12h");
      expect(hydratedStateRes.body.companyProfile.currency).toBe("USD");
      expect(hydratedStateRes.body.companyProfile.workingDays.saturday).toBe(true);
      expect(hydratedStateRes.body.companyProfile.emailFromName).toBe("Acme Global HR");
      expect(hydratedStateRes.body.companyProfile.titleText).toBe("Acme Global Workspace");

      // Step 3A: Simulate transient failure on task 4 (configure_roles) -> must NOT fake 100%, must allow safe retry!
      mockState.failTaskOnce = "configure_roles";
      const failInitRes = await request(app).post("/api/onboarding/initialize");
      expect(failInitRes.status).toBe(500);
      expect(failInitRes.body.retryable).toBe(true);
      expect(failInitRes.body.failedTaskId).toBe("configure_roles");

      const midStatus = await request(app).get("/api/onboarding/initialize/status");
      expect(midStatus.status).toBe(200);
      expect(midStatus.body.isInitialized).toBe(false);
      expect(midStatus.body.progressPct).toBe(50); // 3 of 6 tasks genuinely completed!
      expect(memWarehouses.size).toBe(1); // Default HQ warehouse created once

      // Step 3B: Safe retry succeeds without creating duplicate resources!
      const okInitRes = await request(app).post("/api/onboarding/initialize");
      expect(okInitRes.status).toBe(200);
      expect(okInitRes.body.status).toBe("INITIALIZED");
      expect(okInitRes.body.nextRoute).toBe("/onboarding/welcome");
      expect(memWarehouses.size).toBe(1); // Idempotent — zero duplicate warehouses!
      expect(memTenants.get(TENANT_ID).isOnboarded).toBe(true);

      const doneStatus = await request(app).get("/api/onboarding/initialize/status");
      expect(doneStatus.body.progressPct).toBe(100);
      expect(doneStatus.body.isInitialized).toBe(true);

      // Before Welcome action is acknowledged, gate STILL routes to /onboarding/welcome!
      const gate3 = await resolveOnboardingGateForUser({
        tenantId: TENANT_ID,
        isSuperAdmin: false,
        isImpersonating: false,
        isTenantAdmin: true,
        tenantIsOnboarded: true,
      });
      expect(gate3.requiresOnboarding).toBe(true);
      expect(gate3.onboardingRoute).toBe("/onboarding/welcome");

      // Step 4: Welcome screen -> Start Guided Tour -> COMPLETED!
      const welcomeRes = await request(app)
        .post("/api/onboarding/welcome-action")
        .send({ action: "start_tour" });
      expect(welcomeRes.status).toBe(200);
      expect(welcomeRes.body.status).toBe("COMPLETED");
      expect(welcomeRes.body.nextRoute).toBe("/tenant/dashboard?tour=1");
      expect(welcomeRes.body.tour.status).toBe("in_progress");

      // Gate now permanently bypasses onboarding!
      const gateDone = await resolveOnboardingGateForUser({
        tenantId: TENANT_ID,
        isSuperAdmin: false,
        isImpersonating: false,
        isTenantAdmin: true,
        tenantIsOnboarded: true,
      });
      expect(gateDone.requiresOnboarding).toBe(false);
      expect(gateDone.onboardingRoute).toBe("/tenant/dashboard");

      // Step 5: Tour progress & completion persisted
      const tourStepRes = await request(app)
        .put("/api/onboarding/tour")
        .send({ status: "in_progress", currentStep: 3 });
      expect(tourStepRes.status).toBe(200);
      expect(tourStepRes.body.tour.currentStep).toBe(3);

      const tourDoneRes = await request(app)
        .put("/api/onboarding/tour")
        .send({ status: "completed", currentStep: 6 });
      expect(tourDoneRes.status).toBe(200);
      expect(tourDoneRes.body.tour.status).toBe("completed");
      expect(tourDoneRes.body.tour.completedAt).toBeTruthy();

      const persisted = await getTenantOnboardingState(TENANT_ID);
      expect(persisted.status).toBe("COMPLETED");
      expect(persisted.tour.status).toBe("completed");
    });

    it("keeps pre-existing fully onboarded tenants and non-admin roles permanently bypassing onboarding", async () => {
      memTenants.set("tenant-existing", {
        id: "tenant-existing",
        name: "Legacy Onboarded Corp",
        slug: "legacy",
        isOnboarded: true,
        createdAt: new Date("2025-01-01T00:00:00Z"),
      });

      const existingAdminGate = await resolveOnboardingGateForUser({
        tenantId: "tenant-existing",
        isSuperAdmin: false,
        isImpersonating: false,
        isTenantAdmin: true,
        tenantIsOnboarded: true,
      });
      expect(existingAdminGate.requiresOnboarding).toBe(false);
      expect(existingAdminGate.onboardingStatus).toBe("COMPLETED");
      expect(existingAdminGate.onboardingRoute).toBe("/tenant/dashboard");

      const hrGate = await resolveOnboardingGateForUser({
        tenantId: TENANT_ID,
        isSuperAdmin: false,
        isImpersonating: false,
        isTenantAdmin: false,
        tenantIsOnboarded: false,
      });
      expect(hrGate.requiresOnboarding).toBe(false);
    });
  });

  describe("4. Architectural Guard Invariants (Outside Dashboard Shell)", () => {
    const cmsRoot = path.resolve(__dirname, "../../../CMS/src");

    it("places all mandatory onboarding routes OUTSIDE (workspace) route group", () => {
      expect(fs.existsSync(path.join(cmsRoot, "app/(workspace)/onboarding/page.tsx"))).toBe(false);
      expect(fs.existsSync(path.join(cmsRoot, "app/tenant/activate/page.tsx"))).toBe(true);
      expect(fs.existsSync(path.join(cmsRoot, "app/tenant/setup-password/page.tsx"))).toBe(true);
      expect(fs.existsSync(path.join(cmsRoot, "app/onboarding/layout.tsx"))).toBe(true);
      expect(fs.existsSync(path.join(cmsRoot, "app/onboarding/page.tsx"))).toBe(true);
      expect(fs.existsSync(path.join(cmsRoot, "app/onboarding/personal-profile/page.tsx"))).toBe(true);
      expect(fs.existsSync(path.join(cmsRoot, "app/onboarding/company-profile/page.tsx"))).toBe(true);
      expect(fs.existsSync(path.join(cmsRoot, "app/onboarding/initializing/page.tsx"))).toBe(true);
      expect(fs.existsSync(path.join(cmsRoot, "app/onboarding/welcome/page.tsx"))).toBe(true);
      expect(fs.existsSync(path.join(cmsRoot, "app/onboarding/tour/page.tsx"))).toBe(true);
    });

    it("removes the Setup Wizard checklist button from /tenant/dashboard", () => {
      const dashSrc = fs.readFileSync(
        path.join(cmsRoot, "app/(workspace)/tenant/dashboard/_tabs/dashboard-content.tsx"),
        "utf-8"
      );
      expect(dashSrc).not.toContain("Setup Wizard");
      expect(dashSrc).not.toContain('to="/tenant/onboarding"');
    });

    it("enforces early-return pre-dashboard guard and mounts GuidedProductTour in WorkspaceShell", () => {
      const shellSrc = fs.readFileSync(
        path.join(cmsRoot, "components/layout/WorkspaceShell.tsx"),
        "utf-8"
      );
      expect(shellSrc).toContain("needsMandatoryOnboarding");
      expect(shellSrc).toContain('data-testid="onboarding-redirect-guard"');
      expect(shellSrc).toContain("<GuidedProductTour");
      expect(shellSrc).toContain("Help &amp; Guided Tour");
    });

    it("registers onboarding Email & WhatsApp templates in Super Admin template registries without a separate demo mail UI", async () => {
      const { UNIVERSAL_SUPER_ADMIN_TEMPLATES } = await import("../lib/email-design-system/super-templates");
      const emailTpl = UNIVERSAL_SUPER_ADMIN_TEMPLATES.find((t) => t.id === "tenant-onboarding-invitation");
      expect(emailTpl).toBeDefined();
      expect(emailTpl?.category).toBe("Onboarding");
      expect(emailTpl?.html_body).toContain("{{activation_url}}");

      const waSvcSrc = fs.readFileSync(
        path.resolve(__dirname, "../services/whatsapp-template.service.ts"),
        "utf-8"
      );
      expect(waSvcSrc).toContain('id: "tenant-onboarding-invitation"');
      expect(waSvcSrc).toContain('eventKey: "tenant.onboarding_invitation"');
      expect(waSvcSrc).toContain('metaTemplateName: "tenant_onboarding_activation"');

      // Standalone Demo Mail UI is removed — templates live strictly in Super Admin Email & WhatsApp Templates
      expect(fs.existsSync(path.join(cmsRoot, "app/onboarding/mail-demo/page.tsx"))).toBe(false);
      expect(fs.existsSync(path.join(cmsRoot, "components/onboarding/LivePreviewCard.tsx"))).toBe(true);
    });

    it("renders the Compass Otter 404 animation on invalid-token pages and defaults the app to Light Mode", () => {
      const invalidTokenPages = [
        "app/tenant/activate/page.tsx",
        "app/tenant/setup-password/page.tsx",
        "app/portal/preboarding/[token]/page.tsx",
        "app/share/[token]/page.tsx",
        "app/share/project/[token]/page.tsx",
        "app/forms/project/[token]/page.tsx",
        "app/portal/proposals/[id]/page.tsx",
        "app/portal/invoices/[id]/page.tsx",
        "components/calendar/public-booking-client.tsx",
      ];
      for (const rel of invalidTokenPages) {
        const src = fs.readFileSync(path.join(cmsRoot, rel), "utf-8");
        expect(src, `${rel} should use CompassOtterErrorShell`).toContain("CompassOtterErrorShell");
        expect(src, `${rel} should render 404 code`).toContain('code="404"');
      }

      const layoutSrc = fs.readFileSync(path.join(cmsRoot, "app/layout.tsx"), "utf-8");
      expect(layoutSrc).toContain('data-theme="light"');
      expect(layoutSrc).toContain("const isDark = pref === 'dark' ? true : pref === 'system' ? sysDark : false;");

      const toggleSrc = fs.readFileSync(path.join(cmsRoot, "components/theme-toggle.tsx"), "utf-8");
      expect(toggleSrc).toContain('useState<WorkspaceThemePreference>("light")');
      expect(toggleSrc).toContain("useState(false)");
    });
  });
});
