import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-phase2-sa01";
process.env.JWT_SECRET = JWT_SECRET;

const mockState = {
  maintenanceMode: true,
  users: new Map<string, any>(),
  sessions: new Map<string, any>(),
  tenants: [] as any[],
  invoices: [] as any[],
  gatewayTxns: [] as any[],
  tickets: [] as any[],
  smtpResult: { success: false, error: "SMTP is not configured on this server" } as any,
  lastTenantFindManyArgs: null as any,
  lastInvoiceFindManyArgs: null as any,
  lastGatewayFindManyArgs: null as any,
};

vi.mock("../prisma", () => {
  const client: any = {
    cmsPage: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.slug === "system-platform-settings") {
          return {
            slug: "system-platform-settings",
            content: {
              maintenanceMode: mockState.maintenanceMode,
              maintenanceNoticeMessage: "Scheduled platform upgrade",
            },
          };
        }
        return null;
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => {
        return mockState.users.get(where?.id) || null;
      }),
    },
    deviceSession: {
      findUnique: vi.fn(async ({ where }: any) => {
        return mockState.sessions.get(where?.id) || null;
      }),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    tenant: {
      findMany: vi.fn(async (args: any) => {
        mockState.lastTenantFindManyArgs = args;
        return mockState.tenants;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        return mockState.tenants.find((t) => t.id === where?.id) || null;
      }),
      count: vi.fn(async () => mockState.tenants.length),
    },
    userCount: vi.fn(async () => 12),
    employee: {
      count: vi.fn(async () => 25),
    },
    billingInvoice: {
      findMany: vi.fn(async (args: any) => {
        mockState.lastInvoiceFindManyArgs = args;
        return mockState.invoices;
      }),
    },
    paymentGatewayTransaction: {
      findMany: vi.fn(async (args: any) => {
        mockState.lastGatewayFindManyArgs = args;
        return mockState.gatewayTxns;
      }),
    },
    platformSupportTicket: {
      findMany: vi.fn(async () => mockState.tickets),
    },
    settingAudit: {
      create: vi.fn(async () => ({ id: "audit-1" })),
    },
  };
  client.user.count = vi.fn(async () => 12);
  return { prisma: client, rawPrisma: client };
});

vi.mock("../services/settings/settings.service", () => ({
  SettingsService: {
    get: vi.fn(async () => null),
  },
}));

vi.mock("../lib/security-cache", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    isTokenRevokedInSecurityCache: vi.fn(async (sessionId: string) => {
      const s = mockState.sessions.get(sessionId);
      return Boolean(s?.revokedInCache);
    }),
    isUserDisabledInSecurityCache: vi.fn(async () => false),
    getEffectivePermissionVersion: vi.fn(async () => 1),
  };
});

vi.mock("../lib/email", () => ({
  sendSubscriptionLifecycleEmail: vi.fn(async () => mockState.smtpResult),
}));

vi.mock("../lib/workspace-host", () => ({
  getBaseDomain: () => "masterhrms.com",
  getWorkspaceUrl: (slug: string) => `https://${slug}.masterhrms.com`,
}));

import { maintenanceMiddleware, invalidateMaintenanceCache } from "../middleware/maintenance";
import { superInsightsRouter } from "../routes/super-insights.routes";

function signTestJwt(payload: Record<string, any>): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "1h" });
}

describe("Phase 2 — Module SA-01: Maintenance Middleware, Insights Overview & Reminder Security", () => {
  beforeEach(() => {
    invalidateMaintenanceCache();
    mockState.maintenanceMode = true;
    mockState.users.clear();
    mockState.sessions.clear();
    mockState.tenants = [];
    mockState.invoices = [];
    mockState.gatewayTxns = [];
    mockState.tickets = [];
    mockState.smtpResult = { success: false, error: "SMTP is not configured on this server" };
    mockState.lastTenantFindManyArgs = null;
    mockState.lastInvoiceFindManyArgs = null;
    mockState.lastGatewayFindManyArgs = null;

    mockState.users.set("u-super", {
      id: "u-super",
      email: "root@masterhrms.com",
      roles: [{ role: "super_admin" }],
    });
    mockState.users.set("u-hr", {
      id: "u-hr",
      email: "hr@acme.com",
      roles: [{ role: "hr_admin" }],
    });
    mockState.sessions.set("sess-active", {
      id: "sess-active",
      userId: "u-super",
      revoked: false,
      expiresAt: new Date(Date.now() + 3600_000),
    });
    mockState.sessions.set("sess-revoked", {
      id: "sess-revoked",
      userId: "u-super",
      revoked: true,
      expiresAt: new Date(Date.now() + 3600_000),
    });
    mockState.sessions.set("sess-hr", {
      id: "sess-hr",
      userId: "u-hr",
      revoked: false,
      expiresAt: new Date(Date.now() + 3600_000),
    });
  });

  describe("P2-SA01-001: maintenanceMiddleware Super Admin auth & bypass hardening", () => {
    function buildMaintApp() {
      const app = express();
      app.use(maintenanceMiddleware);
      app.all("*", (_req, res) => res.json({ ok: true }));
      return app;
    }

    it("whitelists super-login, v1 login, 2FA verify-login, and leave-impersonation during maintenance", async () => {
      const app = buildMaintApp();
      const allowedPaths = [
        "/api/auth/super-login",
        "/api/v1/auth/super-login",
        "/api/v1/auth/login",
        "/api/auth/2fa/verify-login",
        "/api/v1/auth/2fa/verify-login",
        "/api/super/leave-impersonation",
      ];
      for (const path of allowedPaths) {
        const res = await request(app).post(path);
        expect(res.status, `Expected 200 for ${path}`).toBe(200);
      }
    });

    it("allows HttpOnly cookie-authenticated active Super Admin during active maintenance", async () => {
      const app = buildMaintApp();
      const superToken = signTestJwt({
        userId: "u-super",
        email: "root@masterhrms.com",
        roles: ["super_admin"],
        sessionId: "sess-active",
      });

      const res = await request(app)
        .get("/api/super/settings")
        .set("Cookie", `hrms_auth_token=${encodeURIComponent(superToken)}`);
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    });

    it("blocks (503) revoked session, MFA-pending token, impersonating token, and non-super users during maintenance", async () => {
      const app = buildMaintApp();

      const revokedToken = signTestJwt({
        userId: "u-super",
        roles: ["super_admin"],
        sessionId: "sess-revoked",
      });
      const mfaPendingToken = signTestJwt({
        userId: "u-super",
        roles: ["super_admin"],
        sessionId: "sess-active",
        mfaPending: true,
      });
      const impersonatingToken = signTestJwt({
        userId: "u-super",
        roles: ["tenant_admin"],
        sessionId: "sess-active",
        isImpersonating: true,
      });
      const hrToken = signTestJwt({
        userId: "u-hr",
        roles: ["hr_admin"],
        sessionId: "sess-hr",
      });

      for (const tok of [revokedToken, mfaPendingToken, impersonatingToken, hrToken]) {
        const res = await request(app)
          .get("/api/super/settings")
          .set("Authorization", `Bearer ${tok}`);
        expect(res.status).toBe(503);
      }
    });
  });

  describe("P2-SA01-006: super-insights bounded queries, multi-currency breakdown & honest SMTP failure", () => {
    function buildInsightsApp() {
      const app = express();
      app.use(express.json());
      app.use("/api/super/insights", superInsightsRouter);
      return app;
    }

    it("bounds overview queries and groups multi-currency paid earnings cleanly", async () => {
      mockState.tenants = [
        {
          id: "t-1",
          name: "Acme India",
          slug: "acme-india",
          logoUrl: null,
          createdAt: new Date(),
          subscription: {
            id: "sub-1",
            planId: "plan-1",
            status: "active",
            billingCycle: "monthly",
            expiresAt: new Date(Date.now() + 86400_000 * 30),
            trialEndsAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            plan: { id: "plan-1", name: "Growth", isTrial: false },
          },
          tenantDomains: [],
          profiles: [{ email: "owner@acme.in", fullName: "Owner" }],
          _count: { profiles: 5, employees: 12 },
        },
      ];
      mockState.invoices = [
        {
          id: "inv-1",
          invoiceNo: "INV-001",
          tenantId: "t-1",
          amount: 5000,
          currency: "INR",
          status: "paid",
          billingCycle: "monthly",
          paymentMethod: "razorpay",
          gatewayOrderId: "ord-1",
          gatewayPaymentId: "pay-1",
          paidAt: new Date(),
          createdAt: new Date(),
          tenant: { id: "t-1", name: "Acme India", slug: "acme-india", logoUrl: null },
          subscription: { plan: { id: "plan-1", name: "Growth" } },
        },
        {
          id: "inv-2",
          invoiceNo: "INV-002",
          tenantId: "t-1",
          amount: 200,
          currency: "USD",
          status: "paid",
          billingCycle: "monthly",
          paymentMethod: "stripe",
          gatewayOrderId: "ord-2",
          gatewayPaymentId: "pay-2",
          paidAt: new Date(),
          createdAt: new Date(),
          tenant: { id: "t-1", name: "Acme India", slug: "acme-india", logoUrl: null },
          subscription: { plan: { id: "plan-1", name: "Growth" } },
        },
      ];

      const app = buildInsightsApp();
      const superToken = signTestJwt({
        userId: "u-super",
        email: "root@masterhrms.com",
        roles: ["super_admin"],
        sessionId: "sess-active",
      });

      const res = await request(app)
        .get("/api/super/insights/overview")
        .set("Authorization", `Bearer ${superToken}`);

      expect(res.status).toBe(200);
      expect(mockState.lastTenantFindManyArgs?.take).toBe(5000);
      expect(mockState.lastInvoiceFindManyArgs?.take).toBe(5000);
      expect(mockState.lastGatewayFindManyArgs?.take).toBe(5000);
      expect(res.body.revenue.currency).toBe("INR");
      expect(res.body.revenue.revenueByCurrency).toEqual([
        { currency: "INR", total: 5000 },
        { currency: "USD", total: 200 },
      ]);
    });

    it("rejects invalid tenant IDs with 400 and returns 503 SMTP_NOT_CONFIGURED instead of fake 200 when SMTP is absent", async () => {
      mockState.tenants = [
        {
          id: "t-1",
          name: "Acme India",
          slug: "acme-india",
          subscription: { expiresAt: new Date(Date.now() - 86400_000), plan: { name: "Growth" } },
          profiles: [
            {
              email: "owner@acme.in",
              fullName: "Owner",
              user: { email: "owner@acme.in", roles: [{ role: "tenant_admin" }] },
            },
          ],
        },
      ];
      const app = buildInsightsApp();
      const superToken = signTestJwt({
        userId: "u-super",
        email: "root@masterhrms.com",
        roles: ["super_admin"],
        sessionId: "sess-active",
      });

      const badRes = await request(app)
        .post("/api/super/insights/tenants/bad$id!/remind")
        .set("Authorization", `Bearer ${superToken}`);
      expect(badRes.status).toBe(400);

      const unconfRes = await request(app)
        .post("/api/super/insights/tenants/t-1/remind")
        .set("Authorization", `Bearer ${superToken}`);
      expect(unconfRes.status).toBe(503);
      expect(unconfRes.body.code).toBe("SMTP_NOT_CONFIGURED");
      expect(unconfRes.body.smtpConfigured).toBe(false);

      mockState.smtpResult = { success: true, messageId: "msg-123" };
      const okRes = await request(app)
        .post("/api/super/insights/tenants/t-1/remind")
        .set("Authorization", `Bearer ${superToken}`);
      expect(okRes.status).toBe(200);
      expect(okRes.body.success).toBe(true);
      expect(okRes.body.smtpConfigured).toBe(true);
    });
  });
});
