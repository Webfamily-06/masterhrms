import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const {
  memSettings,
  memTenants,
  memRedirects,
  memHistory,
  memRegularizations,
  authState,
  mockPrisma,
} = vi.hoisted(() => {
  const memSettings = new Map<string, any>();
  const memTenants = new Map<string, any>();
  const memRedirects = new Map<string, any>();
  const memHistory: any[] = [];
  const memRegularizations: any[] = [];
  const authState = {
    user: {
      userId: "user-admin-a",
      email: "admin@tenanta.com",
      tenantId: "tenant-a",
      roles: ["tenant_admin"],
      workspaceRole: "Tenant Admin",
    } as any,
  };

  const mockPrisma: any = {
    $transaction: vi.fn(async (ops: any) => {
      if (typeof ops === "function") return ops(mockPrisma);
      return Promise.all(ops);
    }),
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const v of memSettings.values()) {
          if (where.scope && v.scope !== where.scope) continue;
          if (where.scopeId !== undefined && v.scopeId !== where.scopeId) continue;
          if (where.group && v.group !== where.group) continue;
          if (where.key && typeof where.key === "string" && v.key !== where.key) continue;
          if (where.key?.in && !where.key.in.includes(v.key)) continue;
          return v;
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `set-${memSettings.size + 1}`, ...data };
        memSettings.set(`${rec.scope}:${rec.scopeId}:${rec.group}:${rec.key}`, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, v] of memSettings.entries()) {
          if (v.id === where.id) {
            const next = { ...v, ...data };
            memSettings.set(k, next);
            return next;
          }
        }
        return null;
      }),
    },
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where.id) return memTenants.get(where.id) || null;
        if (where.slug) {
          for (const t of memTenants.values()) {
            if (t.slug === where.slug) return t;
          }
        }
        return null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = memTenants.get(where.id);
        if (!cur) return null;
        const next = { ...cur, ...data };
        memTenants.set(where.id, next);
        return next;
      }),
    },
    workspaceSlugHistory: {
      findFirst: vi.fn(async ({ where }: any) => {
        const minDate = where?.changedAt?.gte ? new Date(where.changedAt.gte).getTime() : 0;
        return (
          memHistory.find(
            (h) => h.tenantId === where.tenantId && new Date(h.changedAt).getTime() >= minDate
          ) || null
        );
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `hist-${memHistory.length + 1}`, ...data };
        memHistory.push(rec);
        return rec;
      }),
    },
    workspaceSlugRedirect: {
      findFirst: vi.fn(async ({ where }: any) => {
        const rec = memRedirects.get(where.oldSlug);
        if (!rec) return null;
        if (where.redirectUntil?.gte && new Date(rec.redirectUntil) < new Date(where.redirectUntil.gte)) {
          return null;
        }
        return rec;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const existing = memRedirects.get(where.oldSlug);
        const next = existing ? { ...existing, ...update } : { ...create };
        memRedirects.set(where.oldSlug, next);
        return next;
      }),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => ({
        id: `emp-${where.tenantId}-${where.userId}`,
        tenantId: where.tenantId,
        userId: where.userId,
        status: "active",
      })),
    },
    attendanceRegularization: {
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `reg-${memRegularizations.length + 1}`, ...data };
        memRegularizations.push(rec);
        return rec;
      }),
      findMany: vi.fn(async () => memRegularizations),
    },
  };

  return {
    memSettings,
    memTenants,
    memRedirects,
    memHistory,
    memRegularizations,
    authState,
    mockPrisma,
  };
});

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { ...authState.user };
    next();
  },
  invalidateAuthCache: vi.fn(),
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId;
    next();
  },
}));

vi.mock("../services/company-profile/company-profile.service", async (importOriginal) => {
  const actual: any = await importOriginal();
  const profilesByTenant = new Map<string, any>();
  return {
    ...actual,
    CompanyProfileService: {
      getProfile: vi.fn(async (tenantId: string) => profilesByTenant.get(tenantId) || null),
      upsertProfile: vi.fn(async (tenantId: string, body: any) => {
        const rec = {
          id: `cp-${tenantId}`,
          tenantId,
          legalName: body.legalName,
          email: body.email,
          gstRegistrations: [],
        };
        profilesByTenant.set(tenantId, rec);
        return rec;
      }),
    },
  };
});

vi.mock("../services/attendance.service", () => ({
  AttendanceService: {
    assertMonthUnlocked: vi.fn(async () => true),
  },
}));

vi.mock("../routes/alumni-lms.routes", () => ({
  requireNonAlumniActiveEmployee: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../services/tenant-lifecycle-sync.service", () => ({
  invalidateTenantCaches: vi.fn(),
}));

import { companyProfileRouter } from "../routes/company-profile.routes";
import { workspaceRoutingRouter } from "../routes/workspace-routing.routes";
import { meAttendanceRouter } from "../routes/me-attendance.routes";

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/company-profile", companyProfileRouter);
  app.use("/api/workspace", workspaceRoutingRouter);
  app.use("/api/v1/me/attendance", meAttendanceRouter);
  return app;
}

describe("Wave 5 Completion Sprint — Express Route Integration Tests (RBAC, Tenant Isolation, API Contracts)", () => {
  beforeEach(() => {
    memSettings.clear();
    memTenants.clear();
    memRedirects.clear();
    memHistory.length = 0;
    memRegularizations.length = 0;

    memTenants.set("tenant-a", { id: "tenant-a", name: "Acme India", slug: "acme-old" });
    memTenants.set("tenant-b", { id: "tenant-b", name: "Beta Corp", slug: "taken-corp" });

    authState.user = {
      userId: "user-admin-a",
      email: "admin@tenanta.com",
      tenantId: "tenant-a",
      roles: ["tenant_admin"],
      workspaceRole: "Tenant Admin",
    };
  });

  it("FIX-081 API: enforces RBAC, validates incorporationDate & financialYearStartMonth, and isolates tenants", async () => {
    const app = createTestApp();

    // Non-admin employee forbidden from mutating company profile
    authState.user = { userId: "emp-1", email: "e@a.com", tenantId: "tenant-a", roles: ["employee"] };
    const forbid = await request(app).put("/api/v1/company-profile").send({
      legalName: "Acme Pvt Ltd",
      email: "hr@acme.com",
    });
    expect(forbid.status).toBe(403);

    // Switch back to Tenant A Admin
    authState.user = { userId: "user-admin-a", email: "admin@a.com", tenantId: "tenant-a", roles: ["tenant_admin"] };

    const futureInc = await request(app).put("/api/v1/company-profile").send({
      legalName: "Acme Pvt Ltd",
      email: "hr@acme.com",
      incorporationDate: "2099-05-01",
      financialYearStartMonth: 4,
    });
    expect(futureInc.status).toBe(400);
    expect(futureInc.body.code).toBe("INVALID_INCORPORATION_DATE");

    const badFy = await request(app).put("/api/v1/company-profile").send({
      legalName: "Acme Pvt Ltd",
      email: "hr@acme.com",
      incorporationDate: "2020-04-01",
      financialYearStartMonth: 13,
    });
    expect(badFy.status).toBe(400);
    expect(badFy.body.code).toBe("INVALID_FINANCIAL_YEAR");

    const okSave = await request(app).put("/api/v1/company-profile").send({
      legalName: "Acme Pvt Ltd",
      email: "hr@acme.com",
      incorporationDate: "2020-04-01",
      financialYearStartMonth: 1,
    });
    expect(okSave.status).toBe(200);
    expect(okSave.body.profile.incorporationDate).toBe("2020-04-01");
    expect(okSave.body.profile.financialYearStartMonth).toBe(1);

    // Verify Tenant B cannot see Tenant A's fiscal metadata
    authState.user = { userId: "user-admin-b", email: "admin@b.com", tenantId: "tenant-b", roles: ["tenant_admin"] };
    const tenantBGet = await request(app).get("/api/v1/company-profile");
    expect(tenantBGet.status).toBe(200);
    expect(tenantBGet.body.profile.incorporationDate).toBeNull();
    expect(tenantBGet.body.profile.financialYearStartMonth).toBe(4);
  });

  it("FIX-090 API: enforces RBAC, handles invalid/duplicate/throttled slugs, and renames tenant atomically", async () => {
    const app = createTestApp();

    // Non-admin employee blocked
    authState.user = { userId: "emp-1", email: "e@a.com", tenantId: "tenant-a", roles: ["employee"] };
    const forbid = await request(app).post("/api/workspace/rename").send({ newSlug: "new-acme" });
    expect(forbid.status).toBe(403);
    expect(forbid.body.code).toBe("FORBIDDEN_WORKSPACE_RENAME");

    // Tenant Admin: invalid slug
    authState.user = { userId: "user-admin-a", email: "admin@a.com", tenantId: "tenant-a", roles: ["tenant_admin"] };
    const badSlug = await request(app).post("/api/workspace/rename").send({ newSlug: "-bad-" });
    expect(badSlug.status).toBe(400);
    expect(badSlug.body.code).toBe("INVALID_SLUG");

    // Tenant Admin: duplicate slug taken by tenant-b
    const dupSlug = await request(app).post("/api/workspace/rename").send({ newSlug: "taken-corp" });
    expect(dupSlug.status).toBe(409);
    expect(dupSlug.body.code).toBe("SLUG_TAKEN");

    // Tenant Admin: valid rename succeeds, updates tenant slug & records 30-day redirect
    const okRename = await request(app).post("/api/workspace/rename").send({ newSlug: "acme-india-hq" });
    expect(okRename.status).toBe(200);
    expect(okRename.body.success).toBe(true);
    expect(okRename.body.oldSlug).toBe("acme-old");
    expect(okRename.body.newSlug).toBe("acme-india-hq");
    expect(memTenants.get("tenant-a").slug).toBe("acme-india-hq");
    expect(memRedirects.get("acme-old")?.newSlug).toBe("acme-india-hq");

    // Immediate second rename within 30 days is throttled
    const throttled = await request(app).post("/api/workspace/rename").send({ newSlug: "acme-second-try" });
    expect(throttled.status).toBe(400);
    expect(throttled.body.code).toBe("RENAME_THROTTLED");
    expect(throttled.body.nextAllowedAt).toBeTruthy();
  });

  it("FIX-084 API: POST /api/v1/me/attendance/regularizations persists exact UTC instants from explicit ISO offsets", async () => {
    const app = createTestApp();
    authState.user = { userId: "emp-1", email: "e@a.com", tenantId: "tenant-a", roles: ["employee"] };

    const istRes = await request(app).post("/api/v1/me/attendance/regularizations").send({
      attendanceDate: "2026-06-15",
      proposedIn: "2026-06-15T09:30:00+05:30",
      proposedOut: "2026-06-15T18:15:00+05:30",
      reason: "Forgot biometric punch",
    });
    expect(istRes.status).toBe(201);
    expect(new Date(istRes.body.proposedIn).toISOString()).toBe("2026-06-15T04:00:00.000Z");
    expect(new Date(istRes.body.proposedOut).toISOString()).toBe("2026-06-15T12:45:00.000Z");

    const edtRes = await request(app).post("/api/v1/me/attendance/regularizations").send({
      attendanceDate: "2026-06-15",
      proposedIn: "2026-06-15T09:30:00-04:00",
      proposedOut: "2026-06-15T17:30:00-04:00",
      reason: "US remote shift punch",
    });
    expect(edtRes.status).toBe(201);
    expect(new Date(edtRes.body.proposedIn).toISOString()).toBe("2026-06-15T13:30:00.000Z");
    expect(new Date(edtRes.body.proposedOut).toISOString()).toBe("2026-06-15T21:30:00.000Z");
  });
});
