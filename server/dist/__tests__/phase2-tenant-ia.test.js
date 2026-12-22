"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockPrisma, mockRepairTenantStorage, mockSetUserQuota, mockSetTeamQuota, mockSetDepartmentQuota, mockExecuteRetentionJob, mockGetTenantR2Assignment, } = vitest_1.vi.hoisted(() => {
    let activeUser = null;
    const tenantData = {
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
    const dbOps = {
        tenant: {
            findUnique: vitest_1.vi.fn(async ({ where }) => {
                const rec = tenantData[where?.id];
                if (!rec)
                    return null;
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
            findFirst: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => []),
        },
        storageUsage: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const rec = tenantData[where?.tenantId];
                if (!rec)
                    return null;
                return {
                    usedBytes: rec.usedBytes,
                    trashBytes: rec.trashBytes,
                    reservedBytes: rec.reservedBytes,
                    fileCount: rec.fileCount,
                };
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const rec = tenantData[where?.tenantId];
                return rec ? rec.topUsers : [];
            }),
        },
        fileVersion: {
            aggregate: vitest_1.vi.fn(async ({ where }) => {
                const tid = where?.file?.tenantId;
                const rec = tenantData[tid];
                return { _sum: { sizeBytes: rec ? rec.versionBytes : BigInt(0) } };
            }),
        },
        mediaFile: {
            count: vitest_1.vi.fn(async ({ where }) => {
                const rec = tenantData[where?.tenantId];
                return rec ? rec.folderCount : 0;
            }),
            groupBy: vitest_1.vi.fn(async ({ where }) => {
                const rec = tenantData[where?.tenantId];
                return rec ? rec.categories : [];
            }),
            aggregate: vitest_1.vi.fn(async ({ where }) => {
                const rec = tenantData[where?.tenantId];
                if (!rec)
                    return { _sum: { fileSize: 0 }, _count: { _all: 0 } };
                const ownerCond = where?.OR?.find((c) => c.ownerType === "TEAM");
                const team = rec.teams.find((t) => t.id === ownerCond?.ownerId);
                return {
                    _sum: { fileSize: team ? team.usedBytes : 0 },
                    _count: { _all: team ? team.fileCount : 0 },
                };
            }),
            // Explicitly tracked to prove we NEVER load full rows via findMany!
            findMany: vitest_1.vi.fn(async () => {
                throw new Error("mediaFile.findMany should not be called by optimized summary!");
            }),
        },
        fileTeam: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const rec = tenantData[where?.tenantId];
                if (!rec)
                    return [];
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
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const ids = where?.id?.in || [];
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
            setUser: (u) => {
                activeUser = u;
            },
            getUser: () => activeUser,
            tenantData,
        },
        mockPrisma: dbOps,
        mockRepairTenantStorage: vitest_1.vi.fn(async () => ({ repaired: true, driftResolvedBytes: 1024 })),
        mockSetUserQuota: vitest_1.vi.fn(async (_tid, uid, bytes) => ({
            userId: uid,
            quotaBytes: bytes,
            formattedQuota: "10 GB",
            source: "OVERRIDE",
        })),
        mockSetTeamQuota: vitest_1.vi.fn(async () => ({ teamId: "team-a1", quotaBytes: 2048 })),
        mockSetDepartmentQuota: vitest_1.vi.fn(async () => ({ departmentId: "dept-1", quotaBytes: 4096 })),
        mockExecuteRetentionJob: vitest_1.vi.fn(async () => ({ executed: true, purgedFiles: 2 })),
        mockGetTenantR2Assignment: vitest_1.vi.fn(async (tid) => ({
            tenantId: tid,
            bucketName: `masterhrms-${tid}`,
            provisionStatus: "provisioned",
        })),
    };
});
vitest_1.vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        const u = state.getUser();
        if (!u)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = u;
        req.tenantId = u.tenantId;
        next();
    },
}));
vitest_1.vi.mock("../services/files/storage-reconciliation.service", () => ({
    StorageReconciliationService: {
        auditTenantStorage: vitest_1.vi.fn(async () => ({ hasDrift: false })),
        repairTenantStorage: mockRepairTenantStorage,
    },
}));
vitest_1.vi.mock("../services/files/quota-governance.service", () => ({
    QuotaGovernanceService: {
        getTenantQuotaGovernanceSummary: vitest_1.vi.fn(async () => ({})),
        setUserQuota: mockSetUserQuota,
        setTeamQuota: mockSetTeamQuota,
        setDepartmentQuota: mockSetDepartmentQuota,
    },
}));
vitest_1.vi.mock("../services/files/storage-retention.service", () => ({
    StorageRetentionService: {
        getTenantPolicy: vitest_1.vi.fn(async () => ({})),
        upsertTenantPolicy: vitest_1.vi.fn(async () => ({})),
        createDryRunPreview: vitest_1.vi.fn(async () => ({})),
        executeRetentionJob: mockExecuteRetentionJob,
        requestJobApproval: vitest_1.vi.fn(async () => ({})),
        approveJob: vitest_1.vi.fn(async () => ({})),
        rejectJob: vitest_1.vi.fn(async () => ({})),
        listJobs: vitest_1.vi.fn(async () => ({ jobs: [] })),
        listLegalHolds: vitest_1.vi.fn(async () => ({ holds: [] })),
        createLegalHold: vitest_1.vi.fn(async () => ({})),
        releaseLegalHold: vitest_1.vi.fn(async () => ({})),
    },
}));
vitest_1.vi.mock("../services/storage/r2-tenant-storage.service", () => ({
    R2TenantStorageService: {
        getTenantR2Assignment: mockGetTenantR2Assignment,
        verifyTenantBucket: vitest_1.vi.fn(async () => ({ ok: true })),
        listObjectsForScope: vitest_1.vi.fn(async () => ({ objects: [] })),
        getSignedObjectUrlForScope: vitest_1.vi.fn(async () => ({ url: "https://signed.example" })),
    },
}));
vitest_1.vi.mock("../services/files/storage-usage.engine", () => ({
    StorageUsageEngine: {
        calculateDepartmentBreakdown: vitest_1.vi.fn(async () => []),
    },
}));
vitest_1.vi.mock("../services/files/storage-forecast.service", () => ({
    StorageForecastService: {
        getTenantGrowthHistory: vitest_1.vi.fn(async () => ({ forecast: {} })),
    },
}));
const tenant_storage_routes_1 = require("../routes/tenant-storage.routes");
async function reqJson(app, method, path, body) {
    const server = http_1.default.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const payload = body !== undefined ? JSON.stringify(body) : undefined;
    try {
        const res = await new Promise((resolve, reject) => {
            const req = http_1.default.request({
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
            }, (resp) => {
                const chunks = [];
                resp.on("data", (c) => chunks.push(c));
                resp.on("end", () => resolve({
                    status: resp.statusCode || 0,
                    text: Buffer.concat(chunks).toString("utf8"),
                    headers: resp.headers,
                }));
            });
            req.on("error", reject);
            if (payload !== undefined)
                req.write(payload);
            req.end();
        });
        let parsed = res.text;
        try {
            parsed = JSON.parse(res.text);
        }
        catch { }
        return { status: res.status, body: parsed, headers: res.headers };
    }
    finally {
        await new Promise((resolve) => server.close(() => resolve()));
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
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/v1/tenant/storage", tenant_storage_routes_1.tenantStorageRouter);
    return app;
}
(0, vitest_1.describe)("Phase 2 Tenant IA — /api/v1/tenant/storage/summary Parallel Aggregates, Cache & Isolation", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        (0, tenant_storage_routes_1.clearTenantStorageSummaryCache)();
        state.setUser(null);
    });
    (0, vitest_1.afterEach)(() => {
        vitest_1.vi.restoreAllMocks();
    });
    (0, vitest_1.it)("computes accurate storage summary using lean groupBy/aggregate/count queries without full mediaFile.findMany scans", async () => {
        const app = createTestApp();
        state.setUser(TENANT_ALPHA_ADMIN);
        const res = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.headers["x-storage-summary-cache"]).toBe("MISS");
        // Verify lean aggregate usage — NEVER loads full mediaFile rows
        (0, vitest_1.expect)(mockPrisma.mediaFile.groupBy).toHaveBeenCalledTimes(1);
        (0, vitest_1.expect)(mockPrisma.mediaFile.aggregate).toHaveBeenCalledTimes(1);
        (0, vitest_1.expect)(mockPrisma.mediaFile.count).toHaveBeenCalledTimes(1);
        (0, vitest_1.expect)(mockPrisma.fileVersion.aggregate).toHaveBeenCalledTimes(1);
        (0, vitest_1.expect)(mockPrisma.mediaFile.findMany).not.toHaveBeenCalled();
        // Verify mathematical accuracy of computed summary
        (0, vitest_1.expect)(res.body.tenantId).toBe("tenant-alpha");
        (0, vitest_1.expect)(res.body.tenant.name).toBe("Alpha Corp");
        (0, vitest_1.expect)(res.body.quota.quotaSource).toBe("SUBSCRIPTION");
        (0, vitest_1.expect)(res.body.quota.quotaBytes).toBe(100 * 1024 * 1024 * 1024);
        (0, vitest_1.expect)(res.body.usage.activeBytes).toBe(5 * 1024 * 1024);
        (0, vitest_1.expect)(res.body.usage.trashBytes).toBe(1 * 1024 * 1024);
        (0, vitest_1.expect)(res.body.usage.versionBytes).toBe(2 * 1024 * 1024);
        (0, vitest_1.expect)(res.body.usage.totalBillableBytes).toBe(8 * 1024 * 1024);
        (0, vitest_1.expect)(res.body.usage.fileCount).toBe(14);
        (0, vitest_1.expect)(res.body.usage.folderCount).toBe(6);
        const docsCat = res.body.categories.find((c) => c.category === "Documents");
        const imgsCat = res.body.categories.find((c) => c.category === "Images");
        (0, vitest_1.expect)(docsCat).toMatchObject({ bytes: 3 * 1024 * 1024, count: 9, percentage: 60 });
        (0, vitest_1.expect)(imgsCat).toMatchObject({ bytes: 2 * 1024 * 1024, count: 5, percentage: 40 });
        (0, vitest_1.expect)(res.body.topUsers).toHaveLength(1);
        (0, vitest_1.expect)(res.body.topUsers[0]).toMatchObject({
            userId: "u-alpha-1",
            name: "Alice Admin",
            department: "Platform",
            usedBytes: 4 * 1024 * 1024,
            fileCount: 10,
        });
        (0, vitest_1.expect)(res.body.teams).toHaveLength(1);
        (0, vitest_1.expect)(res.body.teams[0]).toMatchObject({
            id: "team-a1",
            name: "Engineering",
            memberCount: 8,
            usedBytes: 3 * 1024 * 1024,
            fileCount: 7,
        });
    });
    (0, vitest_1.it)("serves warm cache HIT with X-Storage-Summary-Cache: HIT and zero duplicate DB queries, then expires after 30s TTL", async () => {
        const app = createTestApp();
        state.setUser(TENANT_ALPHA_ADMIN);
        const baseNow = 1_700_000_000_000;
        const nowSpy = vitest_1.vi.spyOn(Date, "now").mockReturnValue(baseNow);
        // 1. Cold call -> MISS
        const first = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
        (0, vitest_1.expect)(first.status).toBe(200);
        (0, vitest_1.expect)(first.headers["x-storage-summary-cache"]).toBe("MISS");
        (0, vitest_1.expect)(mockPrisma.mediaFile.groupBy).toHaveBeenCalledTimes(1);
        // 2. Warm call within 30s -> HIT, zero new DB queries
        nowSpy.mockReturnValue(baseNow + 10_000);
        const second = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
        (0, vitest_1.expect)(second.status).toBe(200);
        (0, vitest_1.expect)(second.headers["x-storage-summary-cache"]).toBe("HIT");
        (0, vitest_1.expect)(second.body.usage.activeBytes).toBe(first.body.usage.activeBytes);
        (0, vitest_1.expect)(mockPrisma.mediaFile.groupBy).toHaveBeenCalledTimes(1);
        // 3. Call after 30s TTL -> MISS and fresh DB query
        nowSpy.mockReturnValue(baseNow + tenant_storage_routes_1.STORAGE_SUMMARY_CACHE_TTL_MS + 1);
        const third = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
        (0, vitest_1.expect)(third.status).toBe(200);
        (0, vitest_1.expect)(third.headers["x-storage-summary-cache"]).toBe("MISS");
        (0, vitest_1.expect)(mockPrisma.mediaFile.groupBy).toHaveBeenCalledTimes(2);
    });
    (0, vitest_1.it)("enforces strict per-tenant cache isolation and isolated invalidation", async () => {
        const app = createTestApp();
        // Prime Tenant Alpha
        state.setUser(TENANT_ALPHA_ADMIN);
        const alpha1 = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
        (0, vitest_1.expect)(alpha1.status).toBe(200);
        (0, vitest_1.expect)(alpha1.headers["x-storage-summary-cache"]).toBe("MISS");
        (0, vitest_1.expect)(alpha1.body.tenantId).toBe("tenant-alpha");
        (0, vitest_1.expect)(alpha1.body.usage.fileCount).toBe(14);
        // Prime Tenant Beta — MUST NOT see Alpha's cached summary
        state.setUser(TENANT_BETA_ADMIN);
        const beta1 = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
        (0, vitest_1.expect)(beta1.status).toBe(200);
        (0, vitest_1.expect)(beta1.headers["x-storage-summary-cache"]).toBe("MISS");
        (0, vitest_1.expect)(beta1.body.tenantId).toBe("tenant-beta");
        (0, vitest_1.expect)(beta1.body.tenant.name).toBe("Beta Labs");
        (0, vitest_1.expect)(beta1.body.usage.fileCount).toBe(30);
        // Invalidate ONLY Tenant Alpha (e.g. file upload/delete on Alpha)
        (0, tenant_storage_routes_1.invalidateTenantStorageSummaryCache)("tenant-alpha");
        // Tenant Beta MUST still get a warm HIT
        const beta2 = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
        (0, vitest_1.expect)(beta2.status).toBe(200);
        (0, vitest_1.expect)(beta2.headers["x-storage-summary-cache"]).toBe("HIT");
        (0, vitest_1.expect)(beta2.body.tenantId).toBe("tenant-beta");
        // Tenant Alpha MUST recompute (MISS)
        state.setUser(TENANT_ALPHA_ADMIN);
        const alpha2 = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
        (0, vitest_1.expect)(alpha2.status).toBe(200);
        (0, vitest_1.expect)(alpha2.headers["x-storage-summary-cache"]).toBe("MISS");
        (0, vitest_1.expect)(alpha2.body.tenantId).toBe("tenant-alpha");
    });
    (0, vitest_1.it)("invalidates tenant summary cache automatically on reconcile, quota mutations, retention execution, and explicit invalidate endpoint", async () => {
        const app = createTestApp();
        state.setUser(TENANT_ALPHA_ADMIN);
        const primeAndVerifyHit = async () => {
            const m = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
            (0, vitest_1.expect)(m.headers["x-storage-summary-cache"]).toBe("MISS");
            const h = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
            (0, vitest_1.expect)(h.headers["x-storage-summary-cache"]).toBe("HIT");
        };
        // 1. Reconcile invalidates cache
        await primeAndVerifyHit();
        const rec = await reqJson(app, "POST", "/api/v1/tenant/storage/reconcile", { dryRun: false });
        (0, vitest_1.expect)(rec.status).toBe(200);
        (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");
        // 2. User quota mutation invalidates cache
        (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("HIT");
        const uq = await reqJson(app, "PUT", "/api/v1/tenant/storage/quotas/users/u-alpha-1", {
            quotaBytes: 10 * 1024 * 1024 * 1024,
        });
        (0, vitest_1.expect)(uq.status).toBe(200);
        (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");
        // 3. Team quota mutation invalidates cache
        (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("HIT");
        const tq = await reqJson(app, "PUT", "/api/v1/tenant/storage/quotas/teams/team-a1", {
            quotaBytes: 20 * 1024 * 1024 * 1024,
        });
        (0, vitest_1.expect)(tq.status).toBe(200);
        (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");
        // 4. Retention execute invalidates cache
        (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("HIT");
        const ret = await reqJson(app, "POST", "/api/v1/tenant/storage/retention/execute", {
            isDryRun: false,
            force: true,
        });
        (0, vitest_1.expect)(ret.status).toBe(200);
        (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");
        // 5. Explicit invalidate endpoint clears cache (upload/delete webhook pattern)
        (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("HIT");
        const inv = await reqJson(app, "POST", "/api/v1/tenant/storage/summary/invalidate", {});
        (0, vitest_1.expect)(inv.status).toBe(200);
        (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).headers["x-storage-summary-cache"]).toBe("MISS");
    });
    (0, vitest_1.it)("preserves strict workspace-admin RBAC (rejects hr_admin with 403)", async () => {
        const app = createTestApp();
        state.setUser(HR_ADMIN_ALPHA);
        const res = await reqJson(app, "GET", "/api/v1/tenant/storage/summary");
        (0, vitest_1.expect)(res.status).toBe(403);
        (0, vitest_1.expect)(mockPrisma.mediaFile.groupBy).not.toHaveBeenCalled();
        const inv = await reqJson(app, "POST", "/api/v1/tenant/storage/summary/invalidate", {});
        (0, vitest_1.expect)(inv.status).toBe(403);
    });
});
