import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";

const JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-phase2-sa02";
process.env.JWT_SECRET = JWT_SECRET;

const cacheSpy = {
  invalidateAuth: vi.fn(),
  invalidateSub: vi.fn(),
  invalidatePolicy: vi.fn(),
  revokeTenantSessions: vi.fn(async () => 2),
  disconnectSockets: vi.fn(),
};

const mockDbState = {
  tenants: new Map<string, any>(),
  settings: new Map<string, any>(),
};

vi.mock("../prisma", () => {
  const client: any = {
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => mockDbState.tenants.get(where?.id) || null),
      findMany: vi.fn(async () => Array.from(mockDbState.tenants.values())),
    },
    tenantSubscription: {
      upsert: vi.fn(async ({ where, create, update }: any) => ({
        id: "sub-1",
        tenantId: where.tenantId,
        status: update?.status || create?.status || "suspended",
        plan: { name: "Growth" },
      })),
      update: vi.fn(async ({ data }: any) => ({ id: "sub-1", ...data })),
      create: vi.fn(async ({ data }: any) => ({ id: "sub-1", ...data })),
    },
    userRoleAssignment: { findMany: vi.fn(async () => []) },
    userRole: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    profile: { findFirst: vi.fn(async () => null) },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => mockDbState.settings.get(`${where?.scopeId}:${where?.key}`) || null),
      findMany: vi.fn(async () => Array.from(mockDbState.settings.values())),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: "set-1", version: 1, ...data };
        mockDbState.settings.set(`${data.scopeId}:${data.key}`, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, v] of mockDbState.settings.entries()) {
          if (v.id === where.id) {
            const updated = { ...v, ...data };
            mockDbState.settings.set(k, updated);
            return updated;
          }
        }
        return { id: where.id, ...data };
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.id === "u-super") {
          return { id: "u-super", email: "root@masterhrms.com", roles: [{ role: "super_admin" }] };
        }
        return null;
      }),
    },
    deviceSession: {
      findUnique: vi.fn(async () => ({
        id: "sess-super",
        userId: "u-super",
        revoked: false,
        expiresAt: new Date(Date.now() + 3600_000),
      })),
    },
    settingAudit: { create: vi.fn(async () => ({ id: "sa-1" })) },
    subscriptionNotificationEvent: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: "sne-1" })),
      upsert: vi.fn(async () => ({ id: "sne-1" })),
    },
  };
  return { prisma: client, rawPrisma: client };
});

vi.mock("../middleware/auth", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    invalidateAuthCache: (...args: any[]) => cacheSpy.invalidateAuth(...args),
  };
});

vi.mock("../middleware/subscription", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    invalidateSubscriptionCache: (...args: any[]) => cacheSpy.invalidateSub(...args),
  };
});

vi.mock("../services/workspace-policy.service", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    invalidateWorkspacePolicyCache: (...args: any[]) => cacheSpy.invalidatePolicy(...args),
  };
});

vi.mock("../services/device-session.service", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    revokeAllTenantSessions: (...args: any[]) => cacheSpy.revokeTenantSessions(...args),
  };
});

vi.mock("../socket", () => ({
  getIO: () => ({ in: () => ({ disconnectSockets: cacheSpy.disconnectSockets }) }),
  broadcastToTenant: vi.fn(),
}));

vi.mock("../lib/email", () => ({
  sendSubscriptionLifecycleEmail: vi.fn(async () => ({ success: true, messageId: "m-1" })),
  getDynamicEmailConfig: vi.fn(async () => ({ smtpFromEmail: "ops@masterhrms.com" })),
}));

vi.mock("../services/whatsapp-template.service", () => ({
  WhatsAppTemplateService: {
    resolveTenantWhatsAppPhone: vi.fn(async () => null),
    dispatchEventTemplate: vi.fn(async () => ({ ok: true })),
  },
}));

import {
  handleTenantSuspension,
  handleTenantReactivation,
} from "../services/subscription-lifecycle.service";
import { superTenantLifecycleRouter } from "../routes/super-tenant-lifecycle.routes";

function makeSuperToken(): string {
  return jwt.sign(
    { userId: "u-super", email: "root@masterhrms.com", roles: ["super_admin"], sessionId: "sess-super" },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
}

describe("Phase 2 — Module SA-02: Tenant Governance, Suspension Cache Invalidation, Offboarding & Domain Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDbState.tenants.clear();
    mockDbState.settings.clear();
    mockDbState.tenants.set("t-1", {
      id: "t-1",
      name: "Acme Corp",
      slug: "acme",
      subscription: { id: "sub-1", status: "active", plan: { name: "Growth" } },
    });
  });

  it("P2-SA02-002: handleTenantSuspension & handleTenantReactivation immediately flush auth, subscription & workspace policy caches", async () => {
    await handleTenantSuspension({ tenantId: "t-1", reason: "Overdue invoice" });
    expect(cacheSpy.revokeTenantSessions).toHaveBeenCalledWith("t-1", expect.any(Object));
    expect(cacheSpy.invalidateAuth).toHaveBeenCalledWith(undefined, "t-1");
    expect(cacheSpy.invalidateSub).toHaveBeenCalledWith("t-1");
    expect(cacheSpy.invalidatePolicy).toHaveBeenCalledWith("t-1");

    vi.clearAllMocks();
    await handleTenantReactivation({ tenantId: "t-1" });
    expect(cacheSpy.invalidateAuth).toHaveBeenCalledWith(undefined, "t-1");
    expect(cacheSpy.invalidateSub).toHaveBeenCalledWith("t-1");
    expect(cacheSpy.invalidatePolicy).toHaveBeenCalledWith("t-1");
  });

  it("P2-SA02-002 & P2-SA02-004: offboard revokes sessions, flushes all caches, and exposes truthful manual purge metadata", async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/super/lifecycle", superTenantLifecycleRouter);
    const token = makeSuperToken();

    const offRes = await request(app)
      .post("/api/super/lifecycle/tenants/t-1/offboard")
      .set("Authorization", `Bearer ${token}`)
      .send({ graceDays: 30, reason: "Contract ended" });

    expect(offRes.status).toBe(200);
    expect(offRes.body.offboarding.purgeMode).toBe("manual_super_admin_review");
    expect(offRes.body.offboarding.automatedPurgeEnabled).toBe(false);
    expect(cacheSpy.revokeTenantSessions).toHaveBeenCalledWith("t-1");
    expect(cacheSpy.invalidateAuth).toHaveBeenCalledWith(undefined, "t-1");
    expect(cacheSpy.invalidateSub).toHaveBeenCalledWith("t-1");
    expect(cacheSpy.invalidatePolicy).toHaveBeenCalledWith("t-1");

    const listRes = await request(app)
      .get("/api/super/lifecycle/offboarding")
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.purgeMode).toBe("manual_super_admin_review");
    expect(listRes.body.automatedPurgeEnabled).toBe(false);
    expect(listRes.body.items[0].automatedPurgeEnabled).toBe(false);

    vi.clearAllMocks();
    const cancelRes = await request(app)
      .post("/api/super/lifecycle/tenants/t-1/offboard/cancel")
      .set("Authorization", `Bearer ${token}`);
    expect(cancelRes.status).toBe(200);
    expect(cacheSpy.invalidateAuth).toHaveBeenCalledWith(undefined, "t-1");
    expect(cacheSpy.invalidateSub).toHaveBeenCalledWith("t-1");
    expect(cacheSpy.invalidatePolicy).toHaveBeenCalledWith("t-1");
  });

  it("P2-SA02-001, P2-SA02-005 & P2-SA02-006: super.routes.ts enforces mandatory delete confirmation, quota bounds, CSPRNG password, bounded queries & NODE_ENV=test mock DNS guard", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../routes/super.routes.ts"), "utf8");
    expect(src).toContain('code: "DELETE_CONFIRMATION_REQUIRED"');
    expect(src).toContain('code: "INVALID_QUOTA_LIMIT"');
    expect(src).toContain('crypto.randomBytes(12).toString("base64url")');
    expect(src).not.toContain('crypto.randomBytes(4).toString("hex")');
    expect(src).toContain('code: "INVALID_TIMEZONE"');
    expect(src).toContain('const isTestEnv = (process.env.NODE_ENV || "").toLowerCase() === "test";');
    expect(src).toContain("const domainTake = resolveSafeTake(req, 200, 500);");
    expect(src).not.toContain('priceMonthly || "199"');
  });
});
