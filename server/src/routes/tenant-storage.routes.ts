import { Router, Request, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { isWorkspaceAdminActor } from "../middleware/domain-rbac.middleware";
import { StorageAdminService } from "../services/files/storage-admin.service";
import { StorageReconciliationService } from "../services/files/storage-reconciliation.service";
import { StorageUsageEngine } from "../services/files/storage-usage.engine";
import { QuotaGovernanceService } from "../services/files/quota-governance.service";
import {
  QuotaService,
  PLAN_STORAGE_CAPACITIES_GB,
  DEFAULT_USER_QUOTA_BYTES,
} from "../services/files/quota.service";
import { StorageForecastService } from "../services/files/storage-forecast.service";
import { StorageRetentionService } from "../services/files/storage-retention.service";
import { R2TenantStorageService } from "../services/storage/r2-tenant-storage.service";
import {
  CloudDriveVaultError,
  CloudDriveVaultService,
} from "../services/cloud-drive-vault.service";
import { SsrfGuardError } from "../services/security/ssrf-guard.service";
import { sensitiveEndpointLimiter } from "../middleware/security-hardening.middleware";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";

const prisma = proxiedPrisma;

export const tenantStorageRouter = Router();

// P1-TENANT-002: Enforce request-scoped TenantContext on all authenticated storage routes
// (preserving unauthenticated /public/shares/:token endpoints)
tenantStorageRouter.use((req, res, next) => {
  if (req.path.startsWith("/public/shares/")) {
    return next();
  }
  return requireAuth(req as any, res, (authErr?: any) => {
    if (authErr) return next(authErr);
    const isPlatformSuper = Boolean(
      (req as any).user?.roles?.includes("super_admin") && !(req as any).user?.isImpersonating
    );
    if (isPlatformSuper && !(req as any).user?.tenantId && !req.query?.tenantId) {
      return next();
    }
    return resolveTenantContext(req as any, res, next);
  });
});

// ============================================================================
// PER-TENANT 30s IN-MEMORY CACHE & PARALLEL AGGREGATION FOR /storage/summary
// (Phase 2 optimization: 11+ sequential queries & full row scans -> 2 parallel
// aggregate waves + 30s tenant-isolated cache with X-Storage-Summary-Cache)
// ============================================================================

export const STORAGE_SUMMARY_CACHE_TTL_MS = 30_000;
const MAX_STORAGE_SUMMARY_CACHE_ENTRIES = 500;

interface StorageSummaryCacheEntry {
  data: any;
  expiresAt: number;
}

const storageSummaryCache = new Map<string, StorageSummaryCacheEntry>();

export function invalidateTenantStorageSummaryCache(tenantId?: string): void {
  if (!tenantId) {
    storageSummaryCache.clear();
    return;
  }
  storageSummaryCache.delete(tenantId);
}

export function clearTenantStorageSummaryCache(): void {
  storageSummaryCache.clear();
}

export function getStorageSummaryCacheSize(): number {
  return storageSummaryCache.size;
}

function setStorageSummaryCache(tenantId: string, data: any): void {
  if (storageSummaryCache.size >= MAX_STORAGE_SUMMARY_CACHE_ENTRIES && !storageSummaryCache.has(tenantId)) {
    const oldestKey = storageSummaryCache.keys().next().value;
    if (oldestKey !== undefined) {
      storageSummaryCache.delete(oldestKey);
    }
  }
  storageSummaryCache.set(tenantId, {
    data,
    expiresAt: Date.now() + STORAGE_SUMMARY_CACHE_TTL_MS,
  });
}

function formatBytesSafe(bytes: number | bigint): string {
  if (typeof StorageAdminService?.formatBytes === "function") {
    return StorageAdminService.formatBytes(bytes);
  }
  const b = Number(bytes);
  if (b === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(Math.max(b, 1)) / Math.log(k));
  return parseFloat((b / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function getThresholdLevelSafe(percentUsed: number) {
  if (typeof StorageAdminService?.getThresholdLevel === "function") {
    return StorageAdminService.getThresholdLevel(percentUsed);
  }
  if (percentUsed >= 100) return "LOCKED_100";
  if (percentUsed >= 95) return "CRITICAL_95";
  if (percentUsed >= 85) return "HIGH_85";
  if (percentUsed >= 70) return "WARNING_70";
  return "NORMAL";
}

function hasParallelStoragePrismaDelegates(): boolean {
  const db: any = prisma;
  return Boolean(
    db?.tenant?.findUnique &&
      db?.storageQuota?.findFirst &&
      db?.storageUsage?.findFirst &&
      db?.storageUsage?.findMany &&
      db?.fileVersion?.aggregate &&
      db?.mediaFile?.count &&
      db?.mediaFile?.groupBy &&
      db?.mediaFile?.aggregate &&
      db?.fileTeam?.findMany
  );
}

/**
 * Computes the exact tenant storage summary payload using 2 parallel Prisma
 * waves and lean DB-level aggregate/groupBy/count queries (zero full mediaFile
 * row loading). Falls back gracefully to StorageAdminService if running under
 * a partial mock client.
 */
async function computeFastTenantStorageSummary(tenantId: string) {
  if (!hasParallelStoragePrismaDelegates()) {
    return StorageAdminService.getTenantStorageSummary(tenantId);
  }

  // Wave 1: All independent tenant metadata, quota, usage, version sum,
  // folder count, category GROUP BY, top-10 users, teams, and R2 assignment in parallel.
  const [
    tenant,
    quotaOverride,
    existingUsage,
    versionAgg,
    folderCount,
    categoryGroups,
    usersUsage,
    teams,
    r2Storage,
  ] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        slug: true,
        subscription: {
          select: {
            status: true,
            planId: true,
            storageLimitGb: true,
            plan: {
              select: {
                name: true,
                storageLimitGb: true,
              },
            },
          },
        },
      },
    }),
    prisma.storageQuota.findFirst({
      where: { tenantId, userId: null },
      select: { quotaBytes: true },
    }),
    prisma.storageUsage.findFirst({
      where: { tenantId, userId: null },
      select: {
        usedBytes: true,
        trashBytes: true,
        reservedBytes: true,
        fileCount: true,
      },
    }),
    prisma.fileVersion.aggregate({
      where: {
        file: { tenantId },
        isCurrent: false,
      },
      _sum: { sizeBytes: true },
    }),
    prisma.mediaFile.count({
      where: { tenantId, isFolder: true, status: "ACTIVE", deletedAt: null },
    }),
    prisma.mediaFile.groupBy({
      by: ["category"],
      where: { tenantId, isFolder: false, status: "ACTIVE", deletedAt: null },
      _sum: { fileSize: true },
      _count: { _all: true },
    }),
    prisma.storageUsage.findMany({
      where: {
        tenantId,
        userId: { not: null },
      },
      orderBy: { usedBytes: "desc" },
      take: 10,
      select: {
        userId: true,
        usedBytes: true,
        fileCount: true,
      },
    }),
    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN computeFastTenantStorageSummary (fileTeam) totals
    prisma.fileTeam.findMany({
      where: { tenantId },
      select: {
        id: true,
        name: true,
        quotaBytes: true,
        rootFolderId: true,
        _count: { select: { members: true } },
      },
    }),
    R2TenantStorageService.getTenantR2Assignment(tenantId).catch(() => null),
  ]);

  if (!tenant) {
    throw new Error(`Tenant with ID ${tenantId} not found.`);
  }

  // Quota resolution matching QuotaService.getTenantQuotaBytes + StorageAdminService semantics
  const sub = tenant.subscription;
  const planKey = String(sub?.planId || "starter").toLowerCase();
  let quotaBytes = BigInt(10) * BigInt(1024 * 1024 * 1024);
  let quotaSource = "DEFAULT";

  if (quotaOverride && quotaOverride.quotaBytes > BigInt(0)) {
    quotaBytes = quotaOverride.quotaBytes;
    quotaSource = "OVERRIDE";
  } else if (sub?.storageLimitGb) {
    quotaBytes = BigInt(sub.storageLimitGb) * BigInt(1024 * 1024 * 1024);
    quotaSource = "SUBSCRIPTION";
  } else if (sub?.plan?.storageLimitGb) {
    quotaBytes = BigInt(sub.plan.storageLimitGb) * BigInt(1024 * 1024 * 1024);
    quotaSource = "PLAN";
  } else if (PLAN_STORAGE_CAPACITIES_GB[planKey]) {
    quotaBytes = BigInt(PLAN_STORAGE_CAPACITIES_GB[planKey]) * BigInt(1024 * 1024 * 1024);
    quotaSource = "DEFAULT";
  }

  // Only materialize missing StorageUsage row on demand (avoids extra roundtrip on normal reads)
  const usage =
    existingUsage ?? (await QuotaService.getOrCreateUsage(prisma, tenantId, null));

  const activeBytes = Number(usage.usedBytes || 0);
  const trashBytes = Number(usage.trashBytes || 0);
  const reservedBytes = Number(usage.reservedBytes || 0);
  const quotaNum = Number(quotaBytes);
  const versionBytes = Number(versionAgg?._sum?.sizeBytes || 0);

  const totalBillableBytes = activeBytes + trashBytes + versionBytes;
  const availableBytes = Math.max(0, quotaNum - (totalBillableBytes + reservedBytes));
  const percentUsed =
    quotaNum > 0
      ? Math.min(100, parseFloat(((activeBytes / quotaNum) * 100).toFixed(1)))
      : 0;
  const thresholdState = getThresholdLevelSafe(percentUsed);

  // Category distribution computed directly from DB GROUP BY results (zero full row loading)
  const categoryMap: Record<string, { bytes: number; count: number }> = {
    Documents: { bytes: 0, count: 0 },
    Images: { bytes: 0, count: 0 },
    Videos: { bytes: 0, count: 0 },
    Audio: { bytes: 0, count: 0 },
    Archives: { bytes: 0, count: 0 },
    Code: { bytes: 0, count: 0 },
    Other: { bytes: 0, count: 0 },
  };

  for (const grp of categoryGroups || []) {
    const rawCat = grp.category;
    const cat = rawCat && categoryMap[rawCat] ? rawCat : "Documents";
    categoryMap[cat].bytes += Number(grp._sum?.fileSize || 0);
    categoryMap[cat].count += Number(grp._count?._all || 0);
  }

  const categories = Object.entries(categoryMap).map(([category, d]) => ({
    category,
    bytes: d.bytes,
    formatted: formatBytesSafe(d.bytes),
    count: d.count,
    percentage: activeBytes > 0 ? parseFloat(((d.bytes / activeBytes) * 100).toFixed(1)) : 0,
  }));

  // Wave 2: Dependent user metadata, user quota overrides, and lean team aggregates in parallel
  const userIds = usersUsage.map((u) => u.userId).filter(Boolean) as string[];

  const [users, customQuotas, teamAggResults] = await Promise.all([
    userIds.length > 0
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN computeFastTenantStorageSummary (user) totals
      ? prisma.user.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            email: true,
            profile: { select: { fullName: true } },
            employees: {
              where: { tenantId },
              select: {
                department: { select: { name: true } },
              },
              take: 1,
            },
          },
        })
      : Promise.resolve([]),
    userIds.length > 0
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN computeFastTenantStorageSummary (storageQuota) totals
      ? prisma.storageQuota.findMany({
          where: {
            tenantId,
            userId: { in: userIds },
          },
          select: { userId: true, quotaBytes: true },
        })
      : Promise.resolve([]),
    teams.length > 0
      ? Promise.all(
          teams.map((team) =>
            prisma.mediaFile.aggregate({
              where: {
                tenantId,
                OR: [
                  { ownerType: "TEAM", ownerId: team.id },
                  ...(team.rootFolderId
                    ? [{ materializedPath: { contains: `/${team.rootFolderId}/` } }]
                    : []),
                ],
                status: "ACTIVE",
                deletedAt: null,
                isFolder: false,
              },
              _sum: { fileSize: true },
              _count: { _all: true },
            })
          )
        )
      : Promise.resolve([]),
  ]);

  const userInfoMap = new Map<string, any>();
  for (const u of users) userInfoMap.set(u.id, u);

  const quotaMap = new Map<string, bigint>();
  for (const q of customQuotas) {
    if (q.userId) quotaMap.set(q.userId, q.quotaBytes);
  }

  const topUsers = usersUsage.map((u) => {
    const uInfo = userInfoMap.get(u.userId!);
    const name = uInfo?.profile?.fullName || uInfo?.email || "User";
    const department = uInfo?.employees?.[0]?.department?.name || "General";
    const uUsed = Number(u.usedBytes);
    const userQuotaBigInt = quotaMap.get(u.userId!) ?? DEFAULT_USER_QUOTA_BYTES;
    const uQuota = Number(userQuotaBigInt);
    return {
      userId: u.userId,
      name: name || u.userId,
      email: uInfo?.email || "",
      department,
      usedBytes: uUsed,
      formattedUsed: formatBytesSafe(uUsed),
      quotaBytes: uQuota,
      formattedQuota: formatBytesSafe(uQuota),
      percentUsed: uQuota > 0 ? Math.min(100, Math.round((uUsed / uQuota) * 100)) : 0,
      fileCount: u.fileCount,
    };
  });

  const teamSummaries = teams.map((team, idx) => {
    const agg = teamAggResults[idx];
    const teamUsedBytes = Number(agg?._sum?.fileSize || 0);
    const teamFileCount = Number(agg?._count?._all || 0);
    const tQuota = Number(team.quotaBytes || BigInt(5) * BigInt(1024 * 1024 * 1024));
    return {
      id: team.id,
      name: team.name,
      memberCount: team._count.members,
      usedBytes: teamUsedBytes,
      formattedUsed: formatBytesSafe(teamUsedBytes),
      quotaBytes: tQuota,
      formattedQuota: formatBytesSafe(tQuota),
      percentUsed: tQuota > 0 ? Math.min(100, Math.round((teamUsedBytes / tQuota) * 100)) : 0,
      fileCount: teamFileCount,
    };
  });

  return {
    tenantId: tenant.id,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      planName: sub?.plan?.name || "Starter",
      status: sub?.status || "Active",
    },
    r2Storage,
    quota: {
      quotaBytes: quotaNum,
      formattedQuota: formatBytesSafe(quotaBytes),
      quotaSource,
    },
    usage: {
      activeBytes,
      formattedActive: formatBytesSafe(activeBytes),
      trashBytes,
      formattedTrash: formatBytesSafe(trashBytes),
      versionBytes,
      formattedVersion: formatBytesSafe(versionBytes),
      reservedBytes,
      formattedReserved: formatBytesSafe(reservedBytes),
      totalBillableBytes,
      formattedTotalBillable: formatBytesSafe(totalBillableBytes),
      availableBytes,
      formattedAvailable: formatBytesSafe(availableBytes),
      percentUsed,
      thresholdState,
      fileCount: usage.fileCount,
      folderCount,
    },
    categories,
    topUsers,
    teams: teamSummaries,
  };
}

export async function getTenantStorageSummaryCached(
  tenantId: string,
  options?: { bypassCache?: boolean }
): Promise<{ data: any; cacheStatus: "HIT" | "MISS" }> {
  const now = Date.now();
  if (!options?.bypassCache) {
    const cached = storageSummaryCache.get(tenantId);
    if (cached && cached.expiresAt > now) {
      return { data: cached.data, cacheStatus: "HIT" };
    }
    if (cached) {
      storageSummaryCache.delete(tenantId);
    }
  }

  const fresh = await computeFastTenantStorageSummary(tenantId);
  setStorageSummaryCache(tenantId, fresh);
  return { data: fresh, cacheStatus: "MISS" };
}

function getTenantContext(req: any) {
  const isSuper = req.user?.roles?.includes("super_admin") || false;
  let tenantId: string | null = null;
  if (isSuper && req.query.tenantId) {
    tenantId = String(req.query.tenantId);
  } else {
    tenantId = req.user?.tenantId || null;
  }
  const userId = req.user?.userId || req.user?.id;
  const userRoles: string[] = req.user?.roles || (req.user?.workspaceRole ? [req.user.workspaceRole] : []);
  // M-P1-05: Tenant storage administration is strictly restricted to Workspace/Tenant/Super Admins
  // (explicitly rejecting hr_admin / hr_manager with 403).
  const isAdmin =
    isSuper ||
    isWorkspaceAdminActor(req as AuthRequest) ||
    userRoles.some((r) =>
      ["admin", "tenantadmin", "tenant_admin", "workspaceadmin", "workspace_admin", "organization_admin", "company_admin", "owner", "super_admin"].includes(
        String(r).toLowerCase().trim()
      )
    );
  return { isSuper, isAdmin, tenantId, userId, userRoles };
}

/**
 * GET /api/v1/tenant/storage/summary
 * Multi-dimensional tenant storage summary against plan quota.
 * Uses 2 parallel Prisma aggregate waves + 30s per-tenant in-memory cache.
 */
tenantStorageRouter.get("/summary", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const bypassCache = req.query.refresh === "true" || req.query.nocache === "1";
    const { data: summary, cacheStatus } = await getTenantStorageSummaryCached(tenantId, {
      bypassCache,
    });
    res.setHeader("X-Storage-Summary-Cache", cacheStatus);
    return res.json(summary);
  } catch (err: any) {
    console.error("[Tenant Storage Summary Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve tenant storage summary." });
  }
});

/**
 * POST /api/v1/tenant/storage/summary/invalidate
 * Explicitly invalidates this tenant's cached storage summary (e.g., after upload/delete).
 */
tenantStorageRouter.post("/summary/invalidate", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: true, invalidatedTenantId: tenantId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to invalidate storage summary cache." });
  }
});

/**
 * GET /api/v1/tenant/storage/breakdown
 * File category, MIME type, and format distribution.
 */
tenantStorageRouter.get("/breakdown", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const { data: summary, cacheStatus } = await getTenantStorageSummaryCached(tenantId);
    res.setHeader("X-Storage-Summary-Cache", cacheStatus);
    return res.json({
      categories: summary.categories,
      activeBytes: summary.usage.activeBytes,
      fileCount: summary.usage.fileCount,
    });
  } catch (err: any) {
    console.error("[Tenant Storage Breakdown Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve storage breakdown." });
  }
});

/**
 * GET /api/v1/tenant/storage/analytics
 * Real growth snapshots and forward runway forecasting.
 */
tenantStorageRouter.get("/analytics", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const lookbackDays = req.query.lookbackDays ? Number(req.query.lookbackDays) : 30;
    const growth = await StorageForecastService.getTenantGrowthHistory(tenantId, { lookbackDays });
    const forecast = growth.forecast;
    return res.json({ growth, forecast });
  } catch (err: any) {
    console.error("[Tenant Storage Analytics Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve growth analytics." });
  }
});

/**
 * GET /api/v1/tenant/storage/users
 * User consumption leaderboard within tenant.
 */
tenantStorageRouter.get("/users", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const { data: summary, cacheStatus } = await getTenantStorageSummaryCached(tenantId);
    res.setHeader("X-Storage-Summary-Cache", cacheStatus);
    return res.json({ users: summary.topUsers });
  } catch (err: any) {
    console.error("[Tenant Storage Users Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve user storage leaderboard." });
  }
});

/**
 * GET /api/v1/tenant/storage/teams
 * Team shared folders storage distribution.
 */
tenantStorageRouter.get("/teams", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const { data: summary, cacheStatus } = await getTenantStorageSummaryCached(tenantId);
    res.setHeader("X-Storage-Summary-Cache", cacheStatus);
    return res.json({ teams: summary.teams });
  } catch (err: any) {
    console.error("[Tenant Storage Teams Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve team storage distribution." });
  }
});

/**
 * GET /api/v1/tenant/storage/departments
 * Department storage breakdown calculated by Storage Usage Calculation Engine (SUCE).
 */
tenantStorageRouter.get("/departments", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const breakdown = await StorageUsageEngine.calculateDepartmentBreakdown(tenantId);
    return res.json(breakdown);
  } catch (err: any) {
    console.error("[Tenant Storage Departments Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve department storage breakdown." });
  }
});

/**
 * GET /api/v1/tenant/storage/maintenance/status
 * Read-only storage audit and drift report.
 */
tenantStorageRouter.get("/maintenance/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const report = await StorageReconciliationService.auditTenantStorage(tenantId);
    return res.json(report);
  } catch (err: any) {
    console.error("[Tenant Storage Maintenance Status Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve maintenance status." });
  }
});

/**
 * POST /api/v1/tenant/storage/maintenance/reconcile
 * Trigger tenant storage audit and safe transactional self-healing.
 */
tenantStorageRouter.post(
  ["/maintenance/reconcile", "/reconcile"],
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, isAdmin, userId } = getTenantContext(req);
      if (!tenantId) {
        return res.status(400).json({ error: "Tenant context is required." });
      }
      if (!isAdmin) {
        return res.status(403).json({ error: "Storage administration requires administrator privileges." });
      }

      const { dryRun } = req.body;
      const result = await StorageReconciliationService.repairTenantStorage(tenantId, {
        dryRun: dryRun === undefined ? true : !!dryRun,
        actorId: userId,
      });
      invalidateTenantStorageSummaryCache(tenantId);
      return res.json(result);
    } catch (err: any) {
      console.error("[Tenant Storage Reconcile Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to execute storage reconciliation." });
    }
  }
);

/**
 * GET /api/v1/tenant/storage/quotas
 * Comprehensive quota governance summary (Tenant, Departments, Teams, Users, Alerts).
 */
tenantStorageRouter.get("/quotas", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const summary = await QuotaGovernanceService.getTenantQuotaGovernanceSummary(tenantId);
    return res.json(summary);
  } catch (err: any) {
    console.error("[Tenant Quota Governance Summary Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve quota governance summary." });
  }
});

/**
 * PUT /api/v1/tenant/storage/quotas/teams/:teamId
 * Set team folder quota allocation with oversubscription validation.
 */
tenantStorageRouter.put("/quotas/teams/:teamId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const { teamId } = req.params;
    const { quotaBytes } = req.body;
    if (quotaBytes === undefined || Number(quotaBytes) < 0) {
      return res.status(400).json({ error: "Valid quotaBytes required." });
    }

    const result = await QuotaGovernanceService.setTeamQuota(tenantId, teamId, BigInt(quotaBytes));
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: true, ...result });
  } catch (err: any) {
    console.error("[Tenant Team Quota Allocation Error]:", err);
    const status = err.message && err.message.includes("exceed") ? 400 : 500;
    return res.status(status).json({ error: err.message || "Failed to set team quota." });
  }
});

/**
 * PUT /api/v1/tenant/storage/quotas/departments/:departmentId
 * Set department quota allocation with oversubscription validation.
 */
tenantStorageRouter.put("/quotas/departments/:departmentId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const { departmentId } = req.params;
    const { quotaBytes } = req.body;
    if (quotaBytes === undefined || Number(quotaBytes) < 0) {
      return res.status(400).json({ error: "Valid quotaBytes required." });
    }

    const result = await QuotaGovernanceService.setDepartmentQuota(tenantId, departmentId, BigInt(quotaBytes));
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: true, ...result });
  } catch (err: any) {
    console.error("[Tenant Department Quota Allocation Error]:", err);
    const status = err.message && err.message.includes("exceed") ? 400 : 500;
    return res.status(status).json({ error: err.message || "Failed to set department quota." });
  }
});

/**
 * PUT /api/v1/tenant/storage/quotas/users/:targetUserId
 * Custom user quota override with validation against tenant quota limit.
 */
tenantStorageRouter.put("/quotas/users/:targetUserId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const { targetUserId } = req.params;
    const { quotaBytes } = req.body;
    if (!quotaBytes || Number(quotaBytes) <= 0) {
      return res.status(400).json({ error: "Valid quotaBytes required." });
    }

    const updated = await QuotaGovernanceService.setUserQuota(
      tenantId,
      targetUserId,
      BigInt(quotaBytes),
      userId
    );
    invalidateTenantStorageSummaryCache(tenantId);

    return res.json({
      success: true,
      quota: {
        userId: updated.userId,
        quotaBytes: Number(updated.quotaBytes),
        formattedQuota: updated.formattedQuota,
        source: updated.source,
      },
    });
  } catch (err: any) {
    console.error("[Tenant Storage Quota Override Error]:", err);
    const status = err.message && err.message.includes("exceed") ? 400 : 500;
    return res.status(status).json({ error: err.message || "Failed to update user quota." });
  }
});

/**
 * GET /api/v1/tenant/storage/activity
 * Real-time storage audit events and file activity timeline.
 */
tenantStorageRouter.get("/activity", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const rawLimit = req.query.limit ? Number(req.query.limit) : 25;
    const limit = Math.min(Math.max(1, Math.floor(rawLimit || 50)), 200);
    const activities = await StorageAdminService.getStorageActivity(tenantId, limit);
    return res.json({ activities, data: activities });
  } catch (err: any) {
    console.error("[Tenant Storage Activity Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve storage activity." });
  }
});

/**
 * GET /api/v1/tenant/storage/dashboard
 * Aggregated tenant dashboard endpoint returning summary, quotas, departments, teams, and activity in one call.
 */
tenantStorageRouter.get("/dashboard", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }
    if (!isAdmin) {
      return res.status(403).json({ error: "Storage administration requires administrator privileges." });
    }

    const [summaryRes, departments, activities] = await Promise.all([
      getTenantStorageSummaryCached(tenantId),
      StorageUsageEngine.calculateDepartmentBreakdown(tenantId),
      StorageAdminService.getStorageActivity(tenantId, 15),
    ]);

    res.setHeader("X-Storage-Summary-Cache", summaryRes.cacheStatus);
    return res.json({
      summary: summaryRes.data,
      departments,
      activities,
    });
  } catch (err: any) {
    console.error("[Tenant Storage Dashboard Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve storage dashboard." });
  }
});

/**
 * GET /api/v1/tenant/storage/retention/policy
 * Get active retention policy for tenant
 */
tenantStorageRouter.get("/retention/policy", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const policy = await StorageRetentionService.getTenantPolicy(tenantId);
    return res.json(policy);
  } catch (err: any) {
    console.error("[Tenant Retention Policy Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve retention policy." });
  }
});

/**
 * PUT /api/v1/tenant/storage/retention/policy
 * Update or configure tenant retention policy
 */
tenantStorageRouter.put("/retention/policy", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const policy = await StorageRetentionService.upsertTenantPolicy(tenantId, req.body, userId);
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: true, policy });
  } catch (err: any) {
    console.error("[Tenant Update Retention Policy Error]:", err);
    return res.status(400).json({ error: err.message || "Failed to update retention policy." });
  }
});

/**
 * POST /api/v1/tenant/storage/retention/preview
 * Generate dry-run candidate preview
 */
tenantStorageRouter.post("/retention/preview", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const preview = await StorageRetentionService.createDryRunPreview(tenantId, userId);
    return res.json(preview);
  } catch (err: any) {
    console.error("[Tenant Retention Preview Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to generate retention preview." });
  }
});

/**
 * POST /api/v1/tenant/storage/retention/execute
 * Execute permanent retention cleanup (or dry-run)
 */
tenantStorageRouter.post("/retention/execute", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const { jobId, isDryRun, force } = req.body;
    const result = await StorageRetentionService.executeRetentionJob({
      tenantId,
      jobId,
      actorId: userId,
      isDryRun,
      force,
    });
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json(result);
  } catch (err: any) {
    console.error("[Tenant Retention Execute Error]:", err);
    return res.status(400).json({ error: err.message || "Failed to execute retention cleanup." });
  }
});

/**
 * POST /api/v1/tenant/storage/retention/request-approval
 * Request approval for a retention job
 */
tenantStorageRouter.post("/retention/request-approval", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const job = await StorageRetentionService.requestJobApproval(tenantId, userId);
    return res.json({ success: true, job });
  } catch (err: any) {
    console.error("[Tenant Retention Approval Request Error]:", err);
    return res.status(400).json({ error: err.message || "Failed to request job approval." });
  }
});

/**
 * POST /api/v1/tenant/storage/retention/jobs/:jobId/approve
 * Approve a pending retention job
 */
tenantStorageRouter.post("/retention/jobs/:jobId/approve", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const { jobId } = req.params;
    const job = await StorageRetentionService.approveJob(tenantId, jobId, userId);
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: true, job });
  } catch (err: any) {
    console.error("[Tenant Retention Job Approve Error]:", err);
    return res.status(400).json({ error: err.message || "Failed to approve job." });
  }
});

/**
 * POST /api/v1/tenant/storage/retention/jobs/:jobId/reject
 * Reject a pending retention job
 */
tenantStorageRouter.post("/retention/jobs/:jobId/reject", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const { jobId } = req.params;
    const { reason } = req.body;
    const job = await StorageRetentionService.rejectJob(tenantId, jobId, reason, userId);
    return res.json({ success: true, job });
  } catch (err: any) {
    console.error("[Tenant Retention Job Reject Error]:", err);
    return res.status(400).json({ error: err.message || "Failed to reject job." });
  }
});

/**
 * GET /api/v1/tenant/storage/retention/history
 * Paginated execution history of retention jobs
 */
tenantStorageRouter.get("/retention/history", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 20;
    const history = await StorageRetentionService.listJobs({ tenantId, page, limit });
    return res.json(history);
  } catch (err: any) {
    console.error("[Tenant Retention History Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve retention history." });
  }
});

/**
 * GET /api/v1/tenant/storage/retention/holds
 * List legal holds for this tenant
 */
tenantStorageRouter.get("/retention/holds", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const { fileId, activeOnly, page, limit } = req.query as any;
    const holds = await StorageRetentionService.listLegalHolds(tenantId, {
      fileId,
      activeOnly: activeOnly === "true" || activeOnly === true,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50,
    });
    return res.json(holds);
  } catch (err: any) {
    console.error("[Tenant Legal Holds Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve legal holds." });
  }
});

/**
 * POST /api/v1/tenant/storage/retention/holds
 * Place a legal hold on a file or version
 */
tenantStorageRouter.post("/retention/holds", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const { fileId, fileVersionId, reason, holdScope } = req.body;
    if (!fileId || !reason) {
      return res.status(400).json({ error: "Both fileId and reason are required." });
    }

    const hold = await StorageRetentionService.createLegalHold({
      tenantId,
      fileId,
      fileVersionId,
      reason,
      holdScope,
      actorId: userId,
    });
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: true, hold });
  } catch (err: any) {
    console.error("[Create Legal Hold Error]:", err);
    const status = err.status || 400;
    return res.status(status).json({ error: err.message || "Failed to create legal hold." });
  }
});

/**
 * POST /api/v1/tenant/storage/retention/holds/:id/release
 * Release an active legal hold
 */
tenantStorageRouter.post("/retention/holds/:id/release", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const { id } = req.params;
    const { releaseReason } = req.body;
    if (!releaseReason) {
      return res.status(400).json({ error: "releaseReason is required to release a legal hold." });
    }

    const hold = await StorageRetentionService.releaseLegalHold({
      tenantId,
      holdId: id,
      releaseReason,
      actorId: userId,
    });
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: true, hold });
  } catch (err: any) {
    console.error("[Release Legal Hold Error]:", err);
    const status = err.status || 400;
    return res.status(status).json({ error: err.message || "Failed to release legal hold." });
  }
});

// ============================================================================
// DEDICATED ORGANIZATION CLOUDFLARE R2 BUCKET VIEW & EXPLORER
// ============================================================================

/**
 * GET /api/v1/tenant/storage/r2
 * Returns THIS organization's dedicated Cloudflare R2 bucket assignment (zero secret leakage).
 */
tenantStorageRouter.get("/r2", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const assignment = await R2TenantStorageService.getTenantR2Assignment(tenantId);
    return res.json({ success: true, r2: assignment });
  } catch (err: any) {
    console.error("[Tenant Storage R2 Assignment Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve dedicated R2 bucket assignment." });
  }
});

/**
 * POST /api/v1/tenant/storage/r2/verify
 * Verifies live connectivity to THIS organization's dedicated Cloudflare R2 bucket.
 */
tenantStorageRouter.post("/r2/verify", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const result = await R2TenantStorageService.verifyTenantBucket(tenantId);
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: result.ok, ...result });
  } catch (err: any) {
    console.error("[Tenant Storage R2 Verify Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to verify dedicated R2 bucket." });
  }
});

/**
 * GET /api/v1/tenant/storage/r2/objects
 * Strictly tenant-isolated object explorer for THIS organization's dedicated Cloudflare R2 bucket.
 */
tenantStorageRouter.get("/r2/objects", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const prefix = req.query.prefix ? String(req.query.prefix) : "";
    const search = req.query.search ? String(req.query.search) : "";
    const maxKeys = req.query.maxKeys ? Number(req.query.maxKeys) : 100;
    const continuationToken = req.query.continuationToken ? String(req.query.continuationToken) : undefined;

    const listing = await R2TenantStorageService.listObjectsForScope(tenantId, {
      prefix,
      search,
      maxKeys,
      continuationToken,
    });

    return res.json({ success: true, ...listing });
  } catch (err: any) {
    console.error("[Tenant Storage R2 Objects Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to browse dedicated R2 bucket." });
  }
});

/**
 * GET /api/v1/tenant/storage/r2/objects/signed-url
 * Generates a short-lived signed preview/download URL strictly for an object in THIS organization's dedicated R2 bucket.
 */
tenantStorageRouter.get("/r2/objects/signed-url", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const key = req.query.key ? String(req.query.key) : "";
    const mode = req.query.mode === "preview" ? "preview" : "download";
    if (!key) {
      return res.status(400).json({ error: "Object key is required." });
    }

    const signed = await R2TenantStorageService.getSignedObjectUrlForScope(tenantId, key, mode, 300);
    return res.json({ success: true, ...signed });
  } catch (err: any) {
    console.error("[Tenant Storage R2 Signed URL Error]:", err);
    return res.status(400).json({ error: err.message || "Failed to generate signed R2 object URL." });
  }
});

// ============================================================================
// UNIFIED 4-PROVIDER CLOUD STORAGE OAUTH VAULT & EXPIRING PUBLIC FILE SHARES
// ============================================================================

function handleCloudDriveRouteError(res: Response, err: any, fallbackMessage: string) {
  if (err instanceof SsrfGuardError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      error: err.message,
    });
  }
  if (err instanceof CloudDriveVaultError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      error: err.message,
    });
  }
  return res.status(500).json({
    success: false,
    error: err?.message || fallbackMessage,
  });
}

/**
 * GET /api/v1/tenant/storage/public/shares/:token
 * Unauthenticated inspection of an expiring public file share (non-sensitive metadata only).
 */
tenantStorageRouter.get("/public/shares/:token", sensitiveEndpointLimiter, async (req: Request, res: Response) => {
  try {
    const share = await CloudDriveVaultService.inspectPublicShare(req.params.token);
    return res.json({ success: true, share });
  } catch (err: any) {
    return handleCloudDriveRouteError(res, err, "Failed to inspect public file share.");
  }
});

/**
 * POST /api/v1/tenant/storage/public/shares/:token/access
 * Unauthenticated password-verified access/download grant for an expiring public file share.
 */
tenantStorageRouter.post("/public/shares/:token/access", sensitiveEndpointLimiter, async (req: Request, res: Response) => {
  try {
    const password =
      typeof req.body?.password === "string" ? req.body.password : undefined;
    const ipAddress =
      (typeof req.headers["x-forwarded-for"] === "string"
        ? req.headers["x-forwarded-for"].split(",")[0].trim()
        : undefined) ||
      req.ip ||
      req.socket?.remoteAddress ||
      undefined;
    const userAgent =
      typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : undefined;

    const result = await CloudDriveVaultService.accessPublicShare(req.params.token, {
      password,
      ipAddress,
      userAgent,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return handleCloudDriveRouteError(res, err, "Failed to access public file share.");
  }
});

/**
 * GET /api/v1/tenant/storage/cloud-drives
 * Lists all 4 Cloud Storage OAuth Vault providers (Google Drive, OneDrive, Dropbox, Box) with masked secrets.
 */
tenantStorageRouter.get("/cloud-drives", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const providers = await CloudDriveVaultService.listCloudDrives(tenantId);
    return res.json({ success: true, providers });
  } catch (err: any) {
    return handleCloudDriveRouteError(res, err, "Failed to list cloud drive configurations.");
  }
});

/**
 * GET /api/v1/tenant/storage/cloud-drives/files
 * Unified cross-cloud indexed file search across connected providers.
 */
tenantStorageRouter.get("/cloud-drives/files", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const providerKey = req.query.providerKey ? String(req.query.providerKey) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const files = await CloudDriveVaultService.listIndexedFiles(tenantId, providerKey, { search });
    return res.json({ success: true, files });
  } catch (err: any) {
    return handleCloudDriveRouteError(res, err, "Failed to list indexed cloud files.");
  }
});

/**
 * PUT /api/v1/tenant/storage/cloud-drives/:providerKey
 * Saves Vault-encrypted cloud storage OAuth config with SSRF validation on customEndpointUrl.
 */
tenantStorageRouter.put("/cloud-drives/:providerKey", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const provider = await CloudDriveVaultService.saveCloudDriveConfig(
      tenantId,
      req.params.providerKey,
      req.body || {},
      userId
    );
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: true, provider });
  } catch (err: any) {
    return handleCloudDriveRouteError(res, err, "Failed to save cloud drive configuration.");
  }
});

/**
 * POST /api/v1/tenant/storage/cloud-drives/:providerKey/oauth-start
 * Generates PKCE S256 OAuth authorization URL and signed anti-CSRF state.
 */
tenantStorageRouter.post(
  "/cloud-drives/:providerKey/oauth-start",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, isAdmin } = getTenantContext(req);
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
      if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

      const redirectUri = typeof req.body?.redirectUri === "string" ? req.body.redirectUri : "";
      if (!redirectUri) {
        return res.status(400).json({ success: false, error: "redirectUri is required." });
      }

      const scopes = Array.isArray(req.body?.scopes) ? req.body.scopes : undefined;
      const pkce = await CloudDriveVaultService.generateOAuthPkceStart(
        tenantId,
        req.params.providerKey,
        redirectUri,
        { scopes }
      );
      return res.json({ success: true, ...pkce });
    } catch (err: any) {
      return handleCloudDriveRouteError(res, err, "Failed to initiate cloud drive OAuth flow.");
    }
  }
);

/**
 * POST /api/v1/tenant/storage/cloud-drives/:providerKey/oauth-callback
 * Verifies signed anti-CSRF state and completes RFC 7636 PKCE S256 token exchange.
 */
tenantStorageRouter.post(
  "/cloud-drives/:providerKey/oauth-callback",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, isAdmin, userId } = getTenantContext(req);
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
      if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

      const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
      const state = typeof req.body?.state === "string" ? req.body.state.trim() : "";
      if (!code || !state) {
        return res.status(400).json({ success: false, error: "code and state are required." });
      }

      const result = await CloudDriveVaultService.completeOAuthPkceCallback(
        tenantId,
        req.params.providerKey,
        { code, state },
        { actor: userId }
      );
      invalidateTenantStorageSummaryCache(tenantId);
      return res.json({ success: true, ...result });
    } catch (err: any) {
      return handleCloudDriveRouteError(res, err, "Failed to complete cloud drive OAuth callback.");
    }
  }
);

/**
 * POST /api/v1/tenant/storage/cloud-drives/:providerKey/files
 * Indexes a cloud file link after SSRF validation for unified cross-cloud search.
 */
tenantStorageRouter.post(
  "/cloud-drives/:providerKey/files",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, isAdmin, userId } = getTenantContext(req);
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
      if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

      const file = await CloudDriveVaultService.indexCloudFileLink(
        tenantId,
        req.params.providerKey,
        req.body || {},
        { actor: userId }
      );
      invalidateTenantStorageSummaryCache(tenantId);
      return res.status(201).json({ success: true, file });
    } catch (err: any) {
      return handleCloudDriveRouteError(res, err, "Failed to index cloud file link.");
    }
  }
);

/**
 * GET /api/v1/tenant/storage/shares
 * Lists all public shares created by this tenant (never exposing raw tokens or password hashes).
 */
tenantStorageRouter.get("/shares", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const shares = await CloudDriveVaultService.listShares(tenantId);
    return res.json({ success: true, shares });
  } catch (err: any) {
    return handleCloudDriveRouteError(res, err, "Failed to list public file shares.");
  }
});

/**
 * POST /api/v1/tenant/storage/shares
 * Creates a new expiring, optionally password-protected public file share (token returned ONCE).
 */
tenantStorageRouter.post("/shares", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const created = await CloudDriveVaultService.createSecureShare(tenantId, {
      ...(req.body || {}),
      createdBy: userId || null,
    });
    invalidateTenantStorageSummaryCache(tenantId);
    return res.status(201).json({ success: true, ...created });
  } catch (err: any) {
    return handleCloudDriveRouteError(res, err, "Failed to create public file share.");
  }
});

/**
 * POST /api/v1/tenant/storage/shares/:shareId/revoke
 * Instantly revokes a tenant-owned public file share link.
 */
tenantStorageRouter.post("/shares/:shareId/revoke", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, isAdmin, userId } = getTenantContext(req);
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });
    if (!isAdmin) return res.status(403).json({ error: "Storage administration requires administrator privileges." });

    const share = await CloudDriveVaultService.revokeShare(tenantId, req.params.shareId, userId);
    invalidateTenantStorageSummaryCache(tenantId);
    return res.json({ success: true, share });
  } catch (err: any) {
    return handleCloudDriveRouteError(res, err, "Failed to revoke public file share.");
  }
});
