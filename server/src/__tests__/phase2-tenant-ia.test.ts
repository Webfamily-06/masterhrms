import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";

const {
  state,
  mockPrisma,
  mockRepairTenantStorage,
  mockSetUserQuota,
  mockSetTeamQuota,
  mockSetDepartmentQuota,
  mockExecuteRetentionJob,
  mockGetTenantR2Assignment,
} = vi.hoisted(() => {
  let activeUser: any = null;

  const tenantData: Record<
    string,
    {
      name: string;
      slug: string;
      planName: string;
      storageLimitGb: number;
      usedBytes: bigint;
      trashBytes: bigint;
      reservedBytes: bigint;
      fileCount: number;
      folderCount: number;
      versionBytes: bigint;
      categories: Array<{ category: string | null; _sum: { fileSize: number }; _count: { _all: number } }>;
      topUsers: Array<{ userId: string; usedBytes: bigint; fileCount: number }>;
      teams: Array<{
        id: string;
        name: string;
        quotaBytes: bigint;
        rootFolderId: string | null;
        members: number;
        usedBytes: number;
        fileCount: number;
      }>;
    }
  > = {
    "tenant-alpha": {
      name: "Alpha Corp",
      slug: "alpha",
      planName: "Sovereign",
      storageLimitGb: 100,
      usedBytes: BigInt(5 * 1024 * 1024), // 5 MB
      trashBytes: BigInt(1 * 1024 * 1024), // 1 MB
      reservedBytes: BigInt(512 * 1024), // 512 KB
      fileCount: 14,
      folderCount: 6,
      versionBytes: BigInt(2 * 1024 * 1024), // 2 MB
      categories: [
        { category: "Documents", _sum: { fileSize: 3 * 1024 * 1024 }, _count: { _all: 9 } },
        { category: "Images", _sum: { fileSize: 2 * 1024 * 1024 }, _count: { _all: 5 } },
      ],
      topUsers: [
        { userId: "u-alpha-1", usedBytes: BigInt(4 * 1024 * 1024), fileCount: 10 },
      ],
      teams: [
        {
          id: "team-a1",
          name: "Engineering",
          quotaBytes: BigInt(10 * 1024 * 1024 * 1024),
          rootFolderId: "fld-eng",
          members: 8,
          usedBytes: 3 * 1024 * 1024,
          fileCount: 7,
        },
      ],
    },
    "tenant-beta": {
      name: "Beta Labs",
      slug: "beta",
      planName: "Growth",
      storageLimitGb: 25,
      usedBytes: BigInt(12 * 1024 * 1024), // 12 MB
      trashBytes: BigInt(0),
      reservedBytes: BigInt(0),
      fileCount: 30,
      folderCount: 12,
      versionBytes: BigInt(1024 * 1024),
      categories: [
        { category: "Videos", _sum: { fileSize: 12 * 1024 * 1024 }, _count: { _all: 30 } },
      ],
      topUsers: [],
      teams: [],
    },
  };

  const dbOps: any = {
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => {
        const rec = tenantData[where?.id];
        if (!rec) return null;
        return {
          id: where.id,
          name: rec.name,
          slug: rec.slug,
          subscription: {
            status: "Active",
            planId: rec.planName.toLowerCase(),
            storageLimitGb: rec.storageLimitGb,
            plan: {
              name: rec.planName,
              storageLimitGb: rec.storageLimitGb,
            },
          },
        };
      }),
    },
    storageQuota: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    storageUsage: {
      findFirst: vi.fn(async ({ where }: any) => {
        const rec = tenantData[where?.tenantId];
        if (!rec) return null;
        return {
          usedBytes: rec.usedBytes,
          trashBytes: rec.trashBytes,
          reservedBytes: rec.reservedBytes,
          fileCount: rec.fileCount,
        };
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const rec = tenantData[where?.tenantId];
        return rec ? rec.topUsers : [];
      }),
    },
    fileVersion: {
      aggregate: vi.fn(async ({ where }: any) => {
        const tid = where?.file?.tenantId;
        const rec = tenantData[tid];
        return { _sum: { sizeBytes: rec ? rec.versionBytes : BigInt(0) } };
      }),
    },
    mediaFile: {
      count: vi.fn(async ({ where }: any) => {
        const rec = tenantData[where?.tenantId];
        return rec ? rec.folderCount : 0;
      }),
      groupBy: vi.fn(async ({ where }: any) => {
        const rec = tenantData[where?.tenantId];
        return rec ? rec.categories : [];
      }),
      aggregate: vi.fn(async ({ where }: any) => {
        const rec = tenantData[where?.tenantId];
        if (!rec) return { _sum: { fileSize: 0 }, _count: { _all: 0 } };
        const ownerCond = where?.OR?.find((c: any) => c.ownerType === "TEAM");
        const team = rec.teams.find((t) => t.id === ownerCond?.ownerId);
        return {
          _sum: { fileSize: team ? team.usedBytes : 0 },
          _count: { _all: team ? team.fileCount : 0 },
        };
      }),
      // Explicitly tracked to prove we NEVER load full rows via findMany!
      findMany: vi.fn(async () => {
        throw new Error("mediaFile.findMany should not be called by optimized summary!");
      }),
    },
    fileTeam: {
      findMany: vi.fn(async ({ where }: any) => {
        const rec = tenantData[where?.tenantId];
        if (!rec) return [];
        return rec.teams.map((t) => ({
          id: t.id,
          name: t.name,
          quotaBytes: t.quotaBytes,
          rootFolderId: t.rootFolderId,
          _count: { members: t.members },
        }));
      }),
    },
    user: {
      findMany: vi.fn(async ({ where }: any) => {
        const ids: string[] = where?.id?.in || [];
        return ids.map((id) => ({
          id,
          email: `${id}@alpha.test`,
          profile: { fullName: "Alice Admin" },
          employees: [{ department: { name: "Platform" } }],
        }));
      }),
    },
  };

  return {
    state: {
      setUser: (u: any) => {
        activeUser = u;
      },
      getUser: () => activeUser,
      tenantData,
    },
    mockPrisma: dbOps,
    mockRepairTenantStorage: vi.fn(async () => ({ repaired: true, driftResolvedBytes: 1024 })),
    mockSetUserQuota: vi.fn(async (_tid: string, uid: string, bytes: bigint) => ({
      userId: uid,
      quotaBytes: bytes,
      formattedQuota: "10 GB",
      source: "OVERRIDE",
    })),
    mockSetTeamQuota: vi.fn(async () => ({ teamId: "team-a1", quotaBytes: 2048 })),
    mockSetDepartmentQuota: vi.fn(async () => ({ departmentId: "dept-1", quotaBytes: 4096 })),
    mockExecuteRetentionJob: vi.fn(async () => ({ executed: true, purgedFiles: 2 })),
    mockGetTenantR2Assignment: vi.fn(async (tid: string) => ({
      tenantId: tid,
      bucketName: `masterhrms-${tid}`,
      provisionStatus: "provisioned",
    })),
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    const u = state.getUser();
    if (!u) return res.status(401).json({ error: "Unauthorized" });
    req.user = u;
    req.tenantId = u.tenantId;
    next();
  },
}));
vi.mock("../services/files/storage-reconciliation.service", () => ({
  StorageReconciliationService: {
    auditTenantStorage: vi.fn(async () => ({ hasDrift: false })),
    repairTenantStorage: mockRepairTenantStorage,
  },
}));
vi.mock("../services/files/quota-governance.service", () => ({
  QuotaGovernanceService: {
    getTenantQuotaGovernanceSummary: vi.fn(async () => ({})),
    setUserQuota: mockSetUserQuota,
    setTeamQuota: mockSetTeamQuota,
    setDepartmentQuota: mockSetDepartmentQuota,
  },
}));
vi.mock("../services/files/storage-retention.service", () => ({
  StorageRetentionService: {
    getTenantPolicy: vi.fn(async () => ({})),
    upsertTenantPolicy: vi.fn(async () => ({})),
    createDryRunPreview: vi.fn(async () => ({})),
    executeRetentionJob: mockExecuteRetentionJob,
    requestJobApproval: vi.fn(async () => ({})),
    approveJob: vi.fn(async () => ({})),
    rejectJob: vi.fn(async () => ({})),
    listJobs: vi.fn(async () => ({ jobs: [] })),
    listLegalHolds: vi.fn(async () => ({ holds: [] })),
    createLegalHold: vi.fn(async () => ({})),
    releaseLegalHold: vi.fn(async () => ({})),
  },
}));
vi.mock("../services/storage/r2-tenant-storage.service", () => ({
  R2TenantStorageService: {
    getTenantR2Assignment: mockGetTenantR2Assignment,
    verifyTenantBucket: vi.fn(async () => ({ ok: true })),
    listObjectsForScope: vi.fn(async () => ({ objects: [] })),
    getSignedObjectUrlForScope: vi.fn(async () => ({ url: "https://signed.example" })),
  },
}));
vi.mock("../services/files/storage-usage.engine", () => ({
  StorageUsageEngine: {
    calculateDepartmentBreakdown: vi.fn(async () => []),
  },
}));
vi.mock("../services/files/storage-forecast.service", () => ({
  StorageForecastService: {
    getTenantGrowthHistory: vi.fn(async () => ({ forecast: {} })),
  },
}));

import {
  tenantStorageRouter,
  clearTenantStorageSummaryCache,
  invalidateTenantStorageSummaryCache,
  STORAGE_SUMMARY_CACHE_TTL_MS,
} from "../routes/tenant-storage.routes";

async function reqJson(
  app: express.Express,
  method: string,
  path: string,
  body?: any
): Promise<{ status: number; body: any; headers: http.IncomingHttpHeaders }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload = body !== undefined ? JSON.stringify(body) : undefined;
  try {
    const res = await new Promise<{ status: number; text: string; headers: http.IncomingHttpHeaders }>(
      (resolve, reject) => {
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port: addr.port,
            path,
            method,
            headers: {
              ...(payload !== undefined
                ? {
                    "Content-Type": "application/json",
                    "Content-Length": Buffer.byteLength(payload),
                  }
                : {}),
            },
          },
          (resp) => {
            const chunks: Buffer[] = [];
            resp.on("data", (c) => chunks.push(c));
            resp.on("end", () =>
              resolve({
                status: resp.statusCode || 0,
                text: Buffer.concat(chunks).toString("utf8"),
                headers: resp.headers,
              })
            );
          }
        );
        req.on("error", reject);
        if (payload !== undefined) req.write(payload);
        req.end();
      }
    );
    let parsed: any = res.text;
    try {
      parsed = JSON.parse(res.text);
    } catch {}
    return { status: res.status, body: parsed, headers: res.headers };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const TENANT_ALPHA_ADMIN = {
  userId: "u-alpha-admin",
  id: "u-alpha-admin",
  email: "admin@alpha.test",
  tenantId: "tenant-alpha",
  roles: ["tenant_admin"],
  workspaceRole: "Workspace Admin",
};

const TENANT_BETA_ADMIN = {
  userId: "u-beta-admin",
  id: "u-beta-admin",
  email: "admin@beta.test",
  tenantId: "tenant-beta",
  roles: ["tenant_admin"],
  workspaceRole: "Workspace Admin",
};

const HR_ADMIN_ALPHA = {
  userId: "u-alpha-hr",
  id: "u-alpha-hr",
  email: "hr@alpha.test",
  tenantId: "tenant-alpha",
  roles: ["hr_admin"],
  workspaceRole: "HR Manager",
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/tenant/storage", tenantStorageRouter);
  return app;
}

describe("Phase 2 Tenant IA — /api/v1/tenant/storage/summary Parallel Aggregates, Cache & Isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearTenantStorageSummaryCache();
    state.setUser(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("computes accurate storage summary using lean groupBy/aggregate/count queries without full mediaFile.findMany scans", async () => {
    const app = createTestApp();
    state.setUser(TENANT_ALPHA_ADMIN);

    const res = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
    expect(res.status).toBe(200);
    expect(res.headers["x-storage-summary-cache"]).toBe("MISS");

    // Verify lean aggregate usage — NEVER loads full mediaFile rows
    expect(mockPrisma.mediaFile.groupBy).toHaveBeenCalledTimes(1);
    expect(mockPrisma.mediaFile.aggregate).toHaveBeenCalledTimes(1);
    expect(mockPrisma.mediaFile.count).toHaveBeenCalledTimes(1);
    expect(mockPrisma.fileVersion.aggregate).toHaveBeenCalledTimes(1);
    expect(mockPrisma.mediaFile.findMany).not.toHaveBeenCalled();

    // Verify mathematical accuracy of computed summary
    expect(res.body.tenantId).toBe("tenant-alpha");
    expect(res.body.tenant.name).toBe("Alpha Corp");
    expect(res.body.quota.quotaSource).toBe("SUBSCRIPTION");
    expect(res.body.quota.quotaBytes).toBe(100 * 1024 * 1024 * 1024);

    expect(res.body.usage.activeBytes).toBe(5 * 1024 * 1024);
    expect(res.body.usage.trashBytes).toBe(1 * 1024 * 1024);
    expect(res.body.usage.versionBytes).toBe(2 * 1024 * 1024);
    expect(res.body.usage.totalBillableBytes).toBe(8 * 1024 * 1024);
    expect(res.body.usage.fileCount).toBe(14);
    expect(res.body.usage.folderCount).toBe(6);

    const docsCat = res.body.categories.find((c: any) => c.category === "Documents");
    const imgsCat = res.body.categories.find((c: any) => c.category === "Images");
    expect(docsCat).toMatchObject({ bytes: 3 * 1024 * 1024, count: 9, percentage: 60 });
    expect(imgsCat).toMatchObject({ bytes: 2 * 1024 * 1024, count: 5, percentage: 40 });

    expect(res.body.topUsers).toHaveLength(1);
    expect(res.body.topUsers[0]).toMatchObject({
      userId: "u-alpha-1",
      name: "Alice Admin",
      department: "Platform",
      usedBytes: 4 * 1024 * 1024,
      fileCount: 10,
    });

    expect(res.body.teams).toHaveLength(1);
    expect(res.body.teams[0]).toMatchObject({
      id: "team-a1",
      name: "Engineering",
      memberCount: 8,
      usedBytes: 3 * 1024 * 1024,
      fileCount: 7,
    });
  });

  it("serves warm cache HIT with X-Storage-Summary-Cache: HIT and zero duplicate DB queries, then expires after 30s TTL", async () => {
    const app = createTestApp();
    state.setUser(TENANT_ALPHA_ADMIN);

    const baseNow = 1_700_000_000_000;
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(baseNow);

    // 1. Cold call -> MISS
    const first = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
    expect(first.status).toBe(200);
    expect(first.headers["x-storage-summary-cache"]).toBe("MISS");
    expect(mockPrisma.mediaFile.groupBy).toHaveBeenCalledTimes(1);

    // 2. Warm call within 30s -> HIT, zero new DB queries
    nowSpy.mockReturnValue(baseNow + 10_000);
    const second = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
    expect(second.status).toBe(200);
    expect(second.headers["x-storage-summary-cache"]).toBe("HIT");
    expect(second.body.usage.activeBytes).toBe(first.body.usage.activeBytes);
    expect(mockPrisma.mediaFile.groupBy).toHaveBeenCalledTimes(1);

    // 3. Call after 30s TTL -> MISS and fresh DB query
    nowSpy.mockReturnValue(baseNow + STORAGE_SUMMARY_CACHE_TTL_MS + 1);
    const third = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
    expect(third.status).toBe(200);
    expect(third.headers["x-storage-summary-cache"]).toBe("MISS");
    expect(mockPrisma.mediaFile.groupBy).toHaveBeenCalledTimes(2);
  });

  it("enforces strict per-tenant cache isolation and isolated invalidation", async () => {
    const app = createTestApp();

    // Prime Tenant Alpha
    state.setUser(TENANT_ALPHA_ADMIN);
    const alpha1 = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
    expect(alpha1.status).toBe(200);
    expect(alpha1.headers["x-storage-summary-cache"]).toBe("MISS");
    expect(alpha1.body.tenantId).toBe("tenant-alpha");
    expect(alpha1.body.usage.fileCount).toBe(14);

    // Prime Tenant Beta — MUST NOT see Alpha's cached summary
    state.setUser(TENANT_BETA_ADMIN);
    const beta1 = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
    expect(beta1.status).toBe(200);
    expect(beta1.headers["x-storage-summary-cache"]).toBe("MISS");
    expect(beta1.body.tenantId).toBe("tenant-beta");
    expect(beta1.body.tenant.name).toBe("Beta Labs");
    expect(beta1.body.usage.fileCount).toBe(30);

    // Invalidate ONLY Tenant Alpha (e.g. file upload/delete on Alpha)
    invalidateTenantStorageSummaryCache("tenant-alpha");

    // Tenant Beta MUST still get a warm HIT
    const beta2 = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
    expect(beta2.status).toBe(200);
    expect(beta2.headers["x-storage-summary-cache"]).toBe("HIT");
    expect(beta2.body.tenantId).toBe("tenant-beta");

    // Tenant Alpha MUST recompute (MISS)
    state.setUser(TENANT_ALPHA_ADMIN);
    const alpha2 = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
    expect(alpha2.status).toBe(200);
    expect(alpha2.headers["x-storage-summary-cache"]).toBe("MISS");
    expect(alpha2.body.tenantId).toBe("tenant-alpha");
  });

  it("invalidates tenant summary cache automatically on reconcile, quota mutations, retention execution, and explicit invalidate endpoint", async () => {
    const app = createTestApp();
    state.setUser(TENANT_ALPHA_ADMIN);

    const primeAndVerifyHit = async () => {
      const m = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
      expect(m.headers["x-storage-summary-cache"]).toBe("MISS");
      const h = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
      expect(h.headers["x-storage-summary-cache"]).toBe("HIT");
    };

    // 1. Reconcile invalidates cache
    await primeAndVerifyHit();
    const rec = await reqJson(app, "POST", "/api/v1/tenant/storage/reconcile", { dryRun: false });
    expect(rec.status).toBe(200);
    expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");

    // 2. User quota mutation invalidates cache
    expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("HIT");
    const uq = await reqJson(app, "PUT", "/api/v1/tenant/storage/quotas/users/u-alpha-1", {
      quotaBytes: 10 * 1024 * 1024 * 1024,
    });
    expect(uq.status).toBe(200);
    expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");

    // 3. Team quota mutation invalidates cache
    expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("HIT");
    const tq = await reqJson(app, "PUT", "/api/v1/tenant/storage/quotas/teams/team-a1", {
      quotaBytes: 20 * 1024 * 1024 * 1024,
    });
    expect(tq.status).toBe(200);
    expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");

    // 4. Retention execute invalidates cache
    expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("HIT");
    const ret = await reqJson(app, "POST", "/api/v1/tenant/storage/retention/execute", {
      isDryRun: false,
      force: true,
    });
    expect(ret.status).toBe(200);
    expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");

    // 5. Explicit invalidate endpoint clears cache (upload/delete webhook pattern)
    expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("HIT");
    const inv = await reqJson(app, "POST", "/api/v1/tenant/storage/summary/invalidate", {});
    expect(inv.status).toBe(200);
    expect((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");
  });

  it("preserves strict workspace-admin RBAC (rejects hr_admin with 403)", async () => {
    const app = createTestApp();
    state.setUser(HR_ADMIN_ALPHA);

    const res = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
    expect(res.status).toBe(403);
    expect(mockPrisma.mediaFile.groupBy).not.toHaveBeenCalled();

    const inv = await reqJson(app, "POST", "/api/v1/tenant/storage/summary/invalidate", {});
    expect(inv.status).toBe(403);
  });
});
