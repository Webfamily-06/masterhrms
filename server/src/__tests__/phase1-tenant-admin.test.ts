import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const {
  state,
  mockPrisma,
  mockAuditLogMutation,
  mockInvalidateTenantCaches,
  mockGetTenantStorageSummary,
  mockRepairTenantStorage,
} = vi.hoisted(() => {
  let activeUser: any = null;
  const settingRows = new Map<string, any>();

  const dbOps: any = {
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") return arg(dbOps);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    }),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => ({
        id: where?.id || "t1",
        name: "Acme Corp",
        slug: "acme",
        logoUrl: null,
        timezone: "Asia/Kolkata",
        createdAt: new Date("2026-01-01T00:00:00Z"),
      })),
      update: vi.fn(async ({ data }: any) => ({ id: "t1", ...data })),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const key = `${where?.scope}:${where?.scopeId}:${where?.group}:${where?.key}`;
        return settingRows.get(key) || null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const prefix = `${where?.scope}:${where?.scopeId}:${where?.group}:`;
        const out: any[] = [];
        for (const [k, v] of settingRows.entries()) {
          if (k.startsWith(prefix)) out.push(v);
        }
        return out;
      }),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `set-${settingRows.size + 1}`, ...data };
        const key = `${data.scope}:${data.scopeId}:${data.group}:${data.key}`;
        settingRows.set(key, row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, v] of settingRows.entries()) {
          if (v.id === where.id) {
            const next = { ...v, ...data };
            settingRows.set(k, next);
            return next;
          }
        }
        return data;
      }),
      upsert: vi.fn(async ({ create }: any) => create),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    auditLog: {
      findMany: vi.fn(async () => [
        {
          id: "aud-1",
          tenantId: "t1",
          action: "SETTINGS_UPDATE_WORKING_DAYS",
          entityType: "TenantSystemSettings",
          entityId: "working_days",
          actorId: "u-ta",
          actorEmail: "company@acme.com",
          ipAddress: "127.0.0.1",
          afterJson: { saturday: false },
          createdAt: new Date("2026-12-22T08:00:00Z"),
        },
      ]),
      count: vi.fn(async () => 719),
      create: vi.fn(async ({ data }: any) => ({ id: "aud-new", ...data })),
    },
    user: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({
        id: "u-new-1",
        email: data.email,
        profile: {
          id: "prof-new-1",
          userId: "u-new-1",
          fullName: data.profile?.create?.fullName || "New User",
          email: data.email,
          phone: data.profile?.create?.phone || null,
          tenantId: data.profile?.create?.tenantId || "t1",
        },
      })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    profile: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.userId === "u-emp-sync" && where?.tenantId === "t1") {
          return {
            id: "prof-sync",
            userId: "u-emp-sync",
            tenantId: "t1",
            fullName: "Alex Rivera",
            email: "alex.old@acme.com",
            phone: "+919000000001",
            user: {
              id: "u-emp-sync",
              email: "alex.old@acme.com",
              roles: [{ id: "ur-1", userId: "u-emp-sync", tenantId: "t1", role: "employee" }],
            },
          };
        }
        return null;
      }),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    workspaceRole: {
      findFirst: vi.fn(async () => null),
    },
    userRole: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => data),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => data),
      upsert: vi.fn(async ({ create }: any) => create),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    employee: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 12),
      create: vi.fn(async ({ data }: any) => ({
        id: "emp-created-1",
        employeeCode: data.employeeCode,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        userId: data.userId,
      })),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        employeeCode: "EMP-EXIST-01",
        ...data,
      })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    branch: { findMany: vi.fn(async () => []) },
    department: { findMany: vi.fn(async () => []) },
    designation: { findMany: vi.fn(async () => []) },
    leaveType: { findMany: vi.fn(async () => []) },
    holiday: { findMany: vi.fn(async () => []) },
    payrollRun: { findMany: vi.fn(async () => []) },
    tenantDomain: {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.id === "dom-1") {
          return {
            id: "dom-1",
            tenantId: "t1",
            domain: "hr.acme.com",
            status: "approved",
            dnsStatus: "verified",
            isPrimary: false,
            verificationToken: "tok",
          };
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => ({
        id: "dom-new",
        ...data,
        createdAt: new Date("2026-12-22T08:00:00Z"),
      })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      delete: vi.fn(async ({ where }: any) => ({ id: where.id })),
    },
    subscriptionPlan: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.id === "plan-pro") {
          return {
            id: "plan-pro",
            name: "Pro Plan",
            status: "active",
            pricingModel: "fixed",
            priceMonthly: 1000,
            priceAnnual: 10000,
            maxEmployees: 100,
            maxUsers: 100,
            storageLimitGb: 50,
          };
        }
        if (where?.id === "plan-starter") {
          return {
            id: "plan-starter",
            name: "Starter Plan",
            status: "active",
            pricingModel: "fixed",
            priceMonthly: 499,
            priceAnnual: 4990,
            maxEmployees: 25,
            maxUsers: 25,
            storageLimitGb: 10,
          };
        }
        return null;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const clauses = where?.OR || [];
        const hasStarter = clauses.some(
          (c: any) => c.id === "plan-starter" || String(c.name?.equals || "").toLowerCase() === "starter plan"
        );
        if (hasStarter) {
          return { id: "plan-starter", name: "Starter Plan", status: "active" };
        }
        const hasCurrent = clauses.some((c: any) => c.id === "plan-enterprise");
        if (hasCurrent) {
          return { id: "plan-enterprise", name: "Enterprise Plan", status: "active" };
        }
        return null;
      }),
      findMany: vi.fn(async () => [
        { id: "plan-pro", name: "Pro Plan" },
        { id: "plan-starter", name: "Starter Plan" },
      ]),
    },
    tenantSubscription: {
      findFirst: vi.fn(async () => ({
        id: "sub-1",
        tenantId: "t1",
        planId: "plan-enterprise",
        status: "active",
        billingCycle: "annual",
        currentPeriodStart: new Date("2026-01-01T00:00:00Z"),
        currentPeriodEnd: new Date("2027-01-01T00:00:00Z"),
        expiresAt: new Date("2027-01-01T00:00:00Z"),
        scheduledPlanId: null,
        scheduledEffectiveDate: null,
        cancelledAt: null,
        plan: {
          id: "plan-enterprise",
          name: "Enterprise Plan",
          priceMonthly: 799,
          priceAnnual: 7990,
        },
      })),
      findUnique: vi.fn(async () => ({
        id: "sub-1",
        tenantId: "t1",
        planId: "plan-enterprise",
        status: "active",
        billingCycle: "annual",
        currentPeriodEnd: new Date("2027-01-01T00:00:00Z"),
        expiresAt: new Date("2027-01-01T00:00:00Z"),
        scheduledPlanId: null,
        cancelledAt: null,
      })),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id || "sub-1",
        tenantId: "t1",
        planId: "plan-enterprise",
        currentPeriodEnd: new Date("2027-01-01T00:00:00Z"),
        expiresAt: new Date("2027-01-01T00:00:00Z"),
        ...data,
      })),
    },
    billingInvoice: {
      count: vi.fn(async () => 1),
      findMany: vi.fn(async () => [
        {
          id: "inv-1",
          tenantId: "t1",
          invoiceNo: "SUB-INV-2026-0001",
          planId: "plan-pro",
          amount: 7990,
          currency: "INR",
          status: "paid",
          billingCycle: "annual",
          periodStart: new Date("2026-01-01T00:00:00Z"),
          periodEnd: new Date("2027-01-01T00:00:00Z"),
          paidAt: new Date("2026-01-01T00:05:00Z"),
          createdAt: new Date("2026-01-01T00:00:00Z"),
        },
      ]),
      findFirst: vi.fn(async () => ({
        id: "inv-1",
        tenantId: "t1",
        invoiceNo: "SUB-INV-2026-0001",
        amount: 7990,
        currency: "INR",
        status: "open",
      })),
      create: vi.fn(async ({ data }: any) => ({ id: "inv-new", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
  };

  return {
    state: {
      setUser(u: any) {
        activeUser = u;
      },
      getUser() {
        return activeUser;
      },
      clearSettings() {
        settingRows.clear();
      },
      settingRows,
    },
    mockPrisma: dbOps,
    mockAuditLogMutation: vi.fn(async () => ({})),
    mockInvalidateTenantCaches: vi.fn(async () => {}),
    mockGetTenantStorageSummary: vi.fn(async () => ({
      tenant: { id: "t1", planName: "Enterprise" },
      usage: { activeBytes: 1024, percentUsed: 1 },
      quota: { quotaBytes: 10737418240 },
      categories: [],
      topUsers: [],
      teams: [],
    })),
    mockRepairTenantStorage: vi.fn(async () => ({ repaired: false, before: { hasDrift: false } })),
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../middleware/auth", () => ({
  WORKSPACE_USER_ACCESS_GROUP: "user_access",
  buildWorkspaceUserDisabledKey: (userId: string) => `user_disabled:${userId}`,
  invalidateAuthCache: vi.fn(),
  requireAuth: (req: any, res: any, next: any) => {
    const u = state.getUser();
    if (!u) return res.status(401).json({ error: "Unauthorized" });
    req.user = u;
    req.tenantId = u.tenantId;
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/entitlements", () => ({
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../lib/password-worker-pool", () => ({
  hashPasswordQueued: vi.fn(async () => "$2b$10$hashedpasswordmock"),
}));
vi.mock("../services/audit.service", () => ({
  AuditService: {
    log: vi.fn(async () => ({})),
    logMutation: mockAuditLogMutation,
  },
}));
vi.mock("../services/tenant-lifecycle-sync.service", () => ({
  invalidateTenantCaches: mockInvalidateTenantCaches,
  syncTenantEntitlementsAndRoles: vi.fn(async () => {}),
}));
vi.mock("../services/device-session.service", () => ({
  createDeviceSession: vi.fn(async () => ({ id: "sess-1" })),
  revokeAllSessions: vi.fn(async () => {}),
}));
vi.mock("../services/settings/settings.service", () => ({
  SettingsService: {
    getGroup: vi.fn(async () => ({ values: {}, sources: {} })),
    setGroup: vi.fn(async () => ({})),
  },
  encryptSecret: (s: string) => s,
}));
vi.mock("../services/branding/branding-resolver.service", () => ({
  resolveBranding: vi.fn(async () => ({
    appName: "MasterHRMS",
    locale: { defaultCurrency: "INR", currencySymbol: "₹" },
  })),
}));
vi.mock("../services/company-profile/company-profile.service", () => ({
  CompanyProfileService: { upsertProfile: vi.fn(async () => ({})) },
}));
vi.mock("../services/files/storage-admin.service", () => ({
  StorageAdminService: {
    getTenantStorageSummary: mockGetTenantStorageSummary,
    getStorageActivity: vi.fn(async () => []),
  },
}));
vi.mock("../services/files/storage-reconciliation.service", () => ({
  StorageReconciliationService: {
    auditTenantStorage: vi.fn(async () => ({ hasDrift: false })),
    repairTenantStorage: mockRepairTenantStorage,
  },
}));
vi.mock("../socket", () => ({
  broadcastToTenant: vi.fn(),
}));
vi.mock("../lib/email", () => ({
  sendSubscriptionLifecycleEmail: vi.fn(async () => {}),
  sendPaymentConfirmationEmail: vi.fn(async () => {}),
}));
vi.mock("../services/whatsapp-template.service", () => ({
  WhatsAppTemplateService: {
    dispatchEventTemplate: vi.fn(async () => {}),
    resolveTenantWhatsAppPhone: vi.fn(async () => null),
  },
}));

import { workspaceRouter, HR_POLICY_SETTING_SECTIONS } from "../routes/workspace.routes";
import { billingRouter } from "../routes/billing.routes";
import { tenantStorageRouter } from "../routes/tenant-storage.routes";
import { tenantDomainRouter } from "../routes/tenant-domain.routes";

async function reqJson(
  app: express.Express,
  method: string,
  path: string,
  body?: any
): Promise<{ status: number; body: any }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload = body !== undefined ? JSON.stringify(body) : undefined;
  try {
    const res = await new Promise<{ status: number; text: string }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: payload
            ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
            : {},
        },
        (r) => {
          let text = "";
          r.setEncoding("utf8");
          r.on("data", (chunk) => (text += chunk));
          r.on("end", () => resolve({ status: r.statusCode || 0, text }));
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
    return { status: res.status, body: parsed };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const TENANT_ADMIN = {
  userId: "u-ta",
  id: "u-ta",
  email: "company@acme.com",
  tenantId: "t1",
  roles: ["tenant_admin"],
  workspaceRole: "Tenant Admin",
  permissions: ["*"],
};

const WORKSPACE_ADMIN = {
  userId: "u-wa",
  id: "u-wa",
  email: "workspace@acme.com",
  tenantId: "t1",
  roles: ["workspace_admin"],
  workspaceRole: "Workspace Admin",
  permissions: ["*"],
};

const SUPER_ADMIN = {
  userId: "u-sa",
  id: "u-sa",
  email: "super@masterhrms.com",
  tenantId: "t1",
  roles: ["super_admin"],
  workspaceRole: "Super Administrator",
  permissions: ["*"],
};

const HR_ADMIN = {
  userId: "u-hr",
  id: "u-hr",
  email: "hr@acme.com",
  tenantId: "t1",
  roles: ["hr_admin", "hr_manager"],
  workspaceRole: "HR Manager",
  permissions: ["hrm.company-policies.view", "hrm.company-policies.manage", "hrm.employees.manage"],
};

const PLAIN_EMPLOYEE = {
  userId: "u-emp",
  id: "u-emp",
  email: "emp@acme.com",
  tenantId: "t1",
  roles: ["employee"],
  workspaceRole: "Employee",
  permissions: ["me.dashboard.view", "hrm.attendance.view"],
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/workspace/custom-domain", tenantDomainRouter);
  app.use("/api/workspace", workspaceRouter);
  app.use("/api/billing", billingRouter);
  app.use("/api/v1/tenant/storage", tenantStorageRouter);
  return app;
}

describe("Phase 1 Tenant Admin — HR Policy Access, RBAC Hardening, Audit Logs, User Sync & Billing Self-Serve", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.clearSettings();
    state.setUser(null);
  });

  // -------------------------------------------------------------------------
  // M-P1-03: HR scoped access to HR policy groups vs 403 on core tenant groups
  // -------------------------------------------------------------------------
  describe("M-P1-03: /api/workspace/system-settings HR policy scoping", () => {
    it("allows hr_admin to read ONLY HR policy setting groups and blocks non-HR groups with 403", async () => {
      const app = createTestApp();
      state.setUser(HR_ADMIN);

      const res = await reqJson(app, "GET", "/api/workspace/system-settings");
      expect(res.status).toBe(200);
      expect(res.body.scope).toBe("hr");

      const returnedKeys = Object.keys(res.body.data.settings);
      for (const expectedKey of [
        "working_days",
        "email_notifications",
        "hr_policies",
        "letter_templates",
        "attendance_policies",
        "leave_policies",
        "noc",
        "experience_certificate",
        "joining_letter",
      ]) {
        expect(returnedKeys).toContain(expectedKey);
        expect(HR_POLICY_SETTING_SECTIONS.has(expectedKey)).toBe(true);
      }

      // Core tenant security/SMTP/branding/billing settings MUST NOT be returned to HR
      for (const forbiddenKey of ["system", "company", "brand", "currency", "email", "ip_restriction", "slack", "twilio"]) {
        expect(res.body.data.settings[forbiddenKey]).toBeUndefined();
      }

      // Explicitly querying a non-HR section returns 403
      const blockedQuery = await reqJson(app, "GET", "/api/workspace/system-settings?section=ip_restriction");
      expect(blockedQuery.status).toBe(403);
      expect(blockedQuery.body.code).toBe("HR_POLICY_SCOPE_REQUIRED");
    });

    it("allows hr_admin to PUT HR policy sections and rejects core tenant/security/branding sections with 403", async () => {
      const app = createTestApp();
      state.setUser(HR_ADMIN);

      for (const section of [
        "working_days",
        "email_notifications",
        "hr_policies",
        "letter_templates",
        "attendance_policies",
        "leave_policies",
        "noc",
        "experience_certificate",
        "joining_letter",
      ]) {
        const okRes = await reqJson(app, "PUT", `/api/workspace/system-settings/${section}`, {
          updatedByTest: true,
        });
        expect(okRes.status, `Expected 200 for HR PUT ${section}`).toBe(200);
      }

      for (const forbiddenSection of ["system", "company", "brand", "currency", "email", "ip_restriction", "slack"]) {
        const denyRes = await reqJson(app, "PUT", `/api/workspace/system-settings/${forbiddenSection}`, {
          tampered: true,
        });
        expect(denyRes.status, `Expected 403 for HR PUT ${forbiddenSection}`).toBe(403);
        expect(denyRes.body.code).toBe("WORKSPACE_ADMIN_REQUIRED");
      }

      // Auxiliary security/branding/SMTP endpoints remain strictly Workspace Admin only
      expect((await reqJson(app, "GET", "/api/workspace/system-settings/my-ip")).status).toBe(403);
      expect((await reqJson(app, "POST", "/api/workspace/system-settings/brand/upload", {})).status).toBe(403);
      expect((await reqJson(app, "POST", "/api/workspace/system-settings/test-email", {})).status).toBe(403);
    });

    it("denies plain employee with 403 on system-settings GET & PUT while allowing tenant_admin full access", async () => {
      const app = createTestApp();

      state.setUser(PLAIN_EMPLOYEE);
      expect((await reqJson(app, "GET", "/api/workspace/system-settings")).status).toBe(403);
      expect((await reqJson(app, "PUT", "/api/workspace/system-settings/working_days", { saturday: true })).status).toBe(403);

      state.setUser(TENANT_ADMIN);
      const fullRes = await reqJson(app, "GET", "/api/workspace/system-settings");
      expect(fullRes.status).toBe(200);
      expect(fullRes.body.scope).toBe("full");
      expect(fullRes.body.data.settings.ip_restriction).toBeDefined();
      expect(fullRes.body.data.settings.brand).toBeDefined();
      expect((await reqJson(app, "PUT", "/api/workspace/system-settings/ip_restriction", { enabled: false, allowedIps: [] })).status).toBe(200);
    });
  });

  // -------------------------------------------------------------------------
  // M-P1-04: Admin Audit Logs API filtering & RBAC
  // -------------------------------------------------------------------------
  describe("M-P1-04: GET /api/workspace/audit-logs", () => {
    it("serves filtered admin audit logs to tenant_admin and rejects hr_admin/employee with 403", async () => {
      const app = createTestApp();

      state.setUser(HR_ADMIN);
      expect((await reqJson(app, "GET", "/api/workspace/audit-logs")).status).toBe(403);

      state.setUser(PLAIN_EMPLOYEE);
      expect((await reqJson(app, "GET", "/api/workspace/audit-logs")).status).toBe(403);

      state.setUser(TENANT_ADMIN);
      const res = await reqJson(
        app,
        "GET",
        "/api/workspace/audit-logs?action=SETTINGS&entityType=TenantSystemSettings&search=company"
      );
      expect(res.status).toBe(200);
      expect(res.body.data.total).toBe(719);
      expect(res.body.data.logs.length).toBe(1);

      const findCall = mockPrisma.auditLog.findMany.mock.calls[0][0];
      expect(findCall.where.entityType).toEqual({ contains: "TenantSystemSettings", mode: "insensitive" });
      expect(findCall.where.action).toEqual({ contains: "SETTINGS", mode: "insensitive" });
    });
  });

  // -------------------------------------------------------------------------
  // M-P1-05: Strict Workspace Admin Lockdown (Rejecting hr_admin with 403)
  // -------------------------------------------------------------------------
  describe("M-P1-05: Tenant Admin APIs strictly reject hr_admin (403) and allow tenant_admin/workspace_admin/super_admin", () => {
    it("rejects hr_admin with 403 on data-export, storage summary/reconcile, billing invoices, custom-domain CRUD, and change-plan", async () => {
      const app = createTestApp();
      state.setUser(HR_ADMIN);

      const hrForbiddenProbes: Array<[string, string, any?]> = [
        ["GET", "/api/workspace/data-export"],
        ["GET", "/api/v1/tenant/storage/summary"],
        ["POST", "/api/v1/tenant/storage/reconcile", { dryRun: true }],
        ["GET", "/api/workspace/billing/invoices"],
        ["GET", "/api/workspace/custom-domain"],
        ["POST", "/api/workspace/custom-domain", { domain: "hr.acme.com" }],
        ["PUT", "/api/workspace/custom-domain/dom-1/primary", {}],
        ["DELETE", "/api/workspace/custom-domain/dom-1"],
        ["POST", "/api/billing/change-plan", { planId: "plan-pro", duration: "1_year" }],
        ["GET", "/api/billing/invoices"],
        ["POST", "/api/billing/downgrade", { planId: "plan-starter" }],
        ["POST", "/api/billing/cancel", { reason: "pricing" }],
      ];

      for (const [method, url, body] of hrForbiddenProbes) {
        const res = await reqJson(app, method, url, body);
        expect(res.status, `Expected 403 for hr_admin on ${method} ${url}, got ${res.status}`).toBe(403);
      }
    });

    it("allows tenant_admin, workspace_admin, and super_admin on all locked tenant admin APIs", async () => {
      const app = createTestApp();

      for (const actor of [TENANT_ADMIN, WORKSPACE_ADMIN, SUPER_ADMIN]) {
        state.setUser(actor);
        expect((await reqJson(app, "GET", "/api/workspace/data-export")).status).toBe(200);
        expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).status).toBe(200);
        expect((await reqJson(app, "GET", "/api/workspace/billing/invoices")).status).toBe(200);
        expect((await reqJson(app, "POST", "/api/workspace/custom-domain", { domain: "portal.acme.com" })).status).toBe(201);
        expect((await reqJson(app, "PUT", "/api/workspace/custom-domain/dom-1/primary", {})).status).toBe(200);
        expect((await reqJson(app, "DELETE", "/api/workspace/custom-domain/dom-1")).status).toBe(200);
        expect(
          (await reqJson(app, "POST", "/api/billing/change-plan", { planId: "plan-pro", duration: "1_year" })).status
        ).toBe(201);
      }
    });
  });

  // -------------------------------------------------------------------------
  // M-P1-06: Tenant Users <-> HR Employees Bidirectional Sync
  // -------------------------------------------------------------------------
  describe("M-P1-06: Workspace User create/edit bidirectional sync to Employee", () => {
    it("creates a linked Employee record when POST /api/workspace/users receives createEmployeeProfile: true", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      const res = await reqJson(app, "POST", "/api/workspace/users", {
        fullName: "Priya Menon",
        email: "priya.menon@acme.com",
        phone: "+919876543210",
        password: "Password@123",
        createEmployeeProfile: true,
      });

      expect(res.status).toBe(201);
      expect(mockPrisma.employee.create).toHaveBeenCalledTimes(1);
      const empCreateArg = mockPrisma.employee.create.mock.calls[0][0].data;
      expect(empCreateArg.userId).toBe("u-new-1");
      expect(empCreateArg.firstName).toBe("Priya");
      expect(empCreateArg.lastName).toBe("Menon");
      expect(empCreateArg.email).toBe("priya.menon@acme.com");
      expect(empCreateArg.phone).toBe("+919876543210");
      expect(res.body.employee?.id).toBe("emp-created-1");
    });

    it("links an existing unlinked Employee by email instead of creating a duplicate", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      mockPrisma.employee.findFirst.mockResolvedValueOnce({
        id: "emp-unlinked-1",
        employeeCode: "EMP-EXIST-01",
        firstName: "Existing",
        lastName: "Hire",
      });

      const res = await reqJson(app, "POST", "/api/workspace/users", {
        fullName: "Existing Hire",
        email: "existing.hire@acme.com",
        phone: "+919111122222",
        password: "Password@123",
        createEmployeeProfile: true,
      });

      expect(res.status).toBe(201);
      expect(mockPrisma.employee.create).not.toHaveBeenCalled();
      expect(mockPrisma.employee.update).toHaveBeenCalledTimes(1);
      expect(mockPrisma.employee.update.mock.calls[0][0].data.userId).toBe("u-new-1");
    });

    it("does NOT create an Employee profile when createEmployeeProfile is false", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      const res = await reqJson(app, "POST", "/api/workspace/users", {
        fullName: "External Auditor",
        email: "auditor@external.com",
        password: "Password@123",
        createEmployeeProfile: false,
      });

      expect(res.status).toBe(201);
      expect(mockPrisma.employee.create).not.toHaveBeenCalled();
      expect(res.body.employee).toBeNull();
    });

    it("atomically syncs fullName (firstName/lastName), email, and phone to linked Employee on PUT /api/workspace/users/:userId", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      const res = await reqJson(app, "PUT", "/api/workspace/users/u-emp-sync", {
        fullName: "Sarah Jane Connor",
        email: "sarah.connor@acme.com",
        phone: "+919988776655",
      });

      expect(res.status).toBe(200);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: "u-emp-sync" },
        data: { email: "sarah.connor@acme.com" },
      });
      expect(mockPrisma.profile.update).toHaveBeenCalledWith({
        where: { id: "prof-sync" },
        data: {
          fullName: "Sarah Jane Connor",
          email: "sarah.connor@acme.com",
          phone: "+919988776655",
        },
      });
      expect(mockPrisma.employee.updateMany).toHaveBeenCalledWith({
        where: { userId: "u-emp-sync", tenantId: "t1" },
        data: {
          firstName: "Sarah",
          lastName: "Jane Connor",
          email: "sarah.connor@acme.com",
          phone: "+919988776655",
        },
      });
    });
  });

  // -------------------------------------------------------------------------
  // M-P1-23: Self-Serve Billing Downgrade & Cancel + Annual Billing Metadata
  // -------------------------------------------------------------------------
  describe("M-P1-23: Billing self-serve downgrade & cancel + accurate annual pricing metadata", () => {
    it("schedules a self-serve plan downgrade via POST /api/billing/downgrade", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      const res = await reqJson(app, "POST", "/api/billing/downgrade", {
        planId: "plan-starter",
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.scheduledPlanId).toBe("plan-starter");
      expect(res.body.scheduledPlanName).toBe("Starter Plan");
      expect(mockPrisma.tenantSubscription.update).toHaveBeenCalledTimes(1);
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({ action: "SUBSCRIPTION_DOWNGRADE_SCHEDULED" })
      );

      // Attempting to downgrade to current active plan returns 400
      const samePlanRes = await reqJson(app, "POST", "/api/billing/downgrade", {
        planId: "plan-enterprise",
      });
      expect(samePlanRes.status).toBe(400);
    });

    it("records a self-serve subscription cancellation via POST /api/billing/cancel", async () => {
      const app = createTestApp();
      state.setUser(WORKSPACE_ADMIN);

      const res = await reqJson(app, "POST", "/api/billing/cancel", {
        reason: "temporary",
        feedback: "Pausing for Q2 restructuring",
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.cancelledAt).toBeTruthy();
      expect(res.body.reason).toBe("temporary");
      expect(mockPrisma.tenantSubscription.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "sub-1" },
          data: expect.objectContaining({ cancelledAt: expect.any(Date) }),
        })
      );
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({ action: "SUBSCRIPTION_CANCELLATION_RECORDED" })
      );
    });

    it("returns annual pricing and renewal metadata on GET /api/workspace/billing/invoices", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      const res = await reqJson(app, "GET", "/api/workspace/billing/invoices");
      expect(res.status).toBe(200);
      expect(res.body.data.subscription.billingCycle).toBe("annual");
      expect(res.body.data.subscription.priceAnnual).toBe(7990);
      expect(res.body.data.subscription.priceMonthly).toBe(799);
      expect(res.body.data.subscription.expiresAt).toBeTruthy();
    });
  });
});
