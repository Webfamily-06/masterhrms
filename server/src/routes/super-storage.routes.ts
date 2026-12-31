import { Router, Response } from "express";
import { requireAuth, requireSuperAdmin, AuthRequest } from "../middleware/auth";
import { StorageAdminService } from "../services/files/storage-admin.service";
import { StorageReconciliationService } from "../services/files/storage-reconciliation.service";
import { QuotaGovernanceService } from "../services/files/quota-governance.service";
import { StorageForecastService } from "../services/files/storage-forecast.service";
import { StorageRetentionService } from "../services/files/storage-retention.service";
import { StorageMigrationService } from "../services/files/storage-migration.service";
import { R2TenantStorageService } from "../services/storage/r2-tenant-storage.service";
import { StorageProviderFactory } from "../services/storage/storage-provider.factory";
import { StorageFactory } from "../services/factories/storage.factory";
import { superAuditMiddleware } from "../lib/super-audit";

export const superStorageRouter = Router();

// Platform audit trail for quota overrides, retention sweeps, snapshot captures and migrations
superStorageRouter.use(superAuditMiddleware("super-storage"));

/**
 * GET /api/v1/super/storage/overview
 * Platform-wide storage consumption, capacity, quotas, and at-risk tenants.
 */
superStorageRouter.get("/overview", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { search, plan, status, utilization, page, limit } = req.query as any;
    const overview = await StorageAdminService.getPlatformOverview({
      search,
      plan,
      status,
      utilization,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
    return res.json(overview);
  } catch (err: any) {
    console.error("[Super Storage Overview Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve platform storage overview." });
  }
});

/**
 * GET /api/v1/super/storage/tenants
 * Searchable, filterable list of tenants and their storage usage.
 */
superStorageRouter.get("/tenants", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { search, plan, status, utilization, page, limit } = req.query as any;
    const overview = await StorageAdminService.getPlatformOverview({
      search,
      plan,
      status,
      utilization,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
    return res.json({
      tenants: overview.tenants,
      pagination: overview.pagination,
      platform: overview.platform,
    });
  } catch (err: any) {
    console.error("[Super Storage Tenants Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve tenant storage list." });
  }
});

/**
 * GET /api/v1/super/storage/tenants/:id
 * Deep storage inspection for a single tenant (metadata & usage only, no unrestricted file access).
 */
superStorageRouter.get("/tenants/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const summary = await StorageAdminService.getTenantStorageSummary(id);
    return res.json(summary);
  } catch (err: any) {
    console.error("[Super Storage Tenant Detail Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to inspect tenant storage." });
  }
});

/**
 * GET /api/v1/super/storage/tenants/:id/quota
 * Inspect tenant quota governance and child allocations.
 */
superStorageRouter.get("/tenants/:id/quota", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const summary = await QuotaGovernanceService.getTenantQuotaGovernanceSummary(id);
    return res.json(summary);
  } catch (err: any) {
    console.error("[Super Storage Tenant Quota Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to inspect tenant quota." });
  }
});

/**
 * PUT /api/v1/super/storage/tenants/:id/quota
 * Set or override tenant storage quota.
 */
superStorageRouter.put("/tenants/:id/quota", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { quotaBytes } = req.body || {};
    const rawStr = String(quotaBytes ?? "").trim();
    if (!/^\d+$/.test(rawStr)) {
      return res.status(400).json({ error: "quotaBytes must be a positive whole integer." });
    }
    const parsedQuota = BigInt(rawStr);
    const MAX_QUOTA_BYTES = BigInt(100) * BigInt(1024) * BigInt(1024) * BigInt(1024) * BigInt(1024); // 100 TB cap
    if (parsedQuota <= BigInt(0) || parsedQuota > MAX_QUOTA_BYTES) {
      return res.status(400).json({ error: "quotaBytes must be between 1 byte and 100 TB." });
    }
    const actorId = req.user?.id || req.user?.userId;
    const updated = await QuotaGovernanceService.setTenantQuotaOverride(id, parsedQuota, actorId);
    return res.json({
      success: true,
      quota: {
        tenantId: updated.tenantId,
        quotaBytes: Number(updated.quotaBytes),
        formattedQuota: updated.formattedQuota,
        source: updated.source,
      },
    });
  } catch (err: any) {
    console.error("[Super Storage Tenant Quota Override Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to override tenant quota." });
  }
});

/**
 * GET /api/v1/super/storage/analytics
 * Fleet-wide growth trends and forecasting.
 */
superStorageRouter.get("/analytics", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const lookbackDays = Math.min(365, Math.max(1, Math.trunc(Number(req.query.lookbackDays) || 30)));
    const [growth, forecast, watchlist, anomalies] = await Promise.all([
      StorageForecastService.getFleetGrowthHistory({ lookbackDays }),
      StorageForecastService.calculateFleetForecast({ lookbackDays }),
      StorageForecastService.getExhaustionWatchlist(10),
      StorageForecastService.getStorageAnomalies(10),
    ]);
    return res.json({ growth, forecast, watchlist, anomalies });
  } catch (err: any) {
    console.error("[Super Storage Analytics Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve platform storage analytics." });
  }
});

/**
 * GET /api/v1/super/storage/analytics/fleet
 * Fleet aggregate capacity forecast with least squares regression
 */
superStorageRouter.get("/analytics/fleet", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const lookbackDays = req.query.lookbackDays ? Number(req.query.lookbackDays) : 30;
    const forecast = await StorageForecastService.calculateFleetForecast({ lookbackDays });
    return res.json(forecast);
  } catch (err: any) {
    console.error("[Super Storage Fleet Forecast Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to calculate fleet forecast." });
  }
});

/**
 * GET /api/v1/super/storage/analytics/growth
 * Fleet historical snapshots + forward projections
 */
superStorageRouter.get("/analytics/growth", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const lookbackDays = req.query.lookbackDays ? Number(req.query.lookbackDays) : 30;
    const growth = await StorageForecastService.getFleetGrowthHistory({ lookbackDays });
    return res.json(growth);
  } catch (err: any) {
    console.error("[Super Storage Fleet Growth Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve fleet growth history." });
  }
});

/**
 * GET /api/v1/super/storage/analytics/watchlist
 * Tenants approaching quota or capacity exhaustion
 */
superStorageRouter.get("/analytics/watchlist", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const limit = Math.min(100, Math.max(1, Math.trunc(Number(req.query.limit) || 10)));
    const watchlist = await StorageForecastService.getExhaustionWatchlist(limit);
    return res.json({ watchlist });
  } catch (err: any) {
    console.error("[Super Storage Watchlist Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve exhaustion watchlist." });
  }
});

/**
 * GET /api/v1/super/storage/analytics/anomalies
 * Storage consumption anomalies (spikes, trash bloat, stalled uploads)
 */
superStorageRouter.get("/analytics/anomalies", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const limit = Math.min(100, Math.max(1, Math.trunc(Number(req.query.limit) || 10)));
    const anomalies = await StorageForecastService.getStorageAnomalies(limit);
    return res.json({ anomalies });
  } catch (err: any) {
    console.error("[Super Storage Anomalies Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve storage anomalies." });
  }
});

/**
 * GET /api/v1/super/storage/analytics/tenants/:id/forecast
 * Deep single-tenant capacity forecast
 */
superStorageRouter.get("/analytics/tenants/:id/forecast", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const lookbackDays = req.query.lookbackDays ? Number(req.query.lookbackDays) : 30;
    const history = await StorageForecastService.getTenantGrowthHistory(id, { lookbackDays });
    const forecast = history.forecast;
    return res.json({ forecast, history });
  } catch (err: any) {
    console.error("[Super Storage Tenant Forecast Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to calculate tenant forecast." });
  }
});

/**
 * POST /api/v1/super/storage/snapshots/capture
 * Explicit trigger for daily snapshot capture (scheduler or manual)
 */
superStorageRouter.post("/snapshots/capture", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const result = await StorageForecastService.captureDailySnapshots();
    return res.json({ success: true, ...result });
  } catch (err: any) {
    console.error("[Super Storage Capture Snapshots Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to capture storage snapshots." });
  }
});

/**
 * POST /api/v1/super/storage/reconcile
 * Trigger reconciliation for a specific tenant or the entire fleet.
 */
superStorageRouter.post("/reconcile", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, dryRun } = req.body;
    if (tenantId) {
      const result = await StorageReconciliationService.repairTenantStorage(tenantId, {
        dryRun: !!dryRun,
        actorId: req.user?.id || req.user?.userId,
      });
      return res.json(result);
    }

    // Fleet-wide reconciliation with mutual exclusion lock and bounded batching
    const fleetResult = await StorageReconciliationService.reconcileFleet({
      dryRun: dryRun === undefined ? true : !!dryRun,
      batchSize: 25,
      limit: req.body.limit ? Number(req.body.limit) : undefined,
      actorId: req.user?.id || req.user?.userId,
    });

    return res.json(fleetResult);
  } catch (err: any) {
    console.error("[Super Storage Reconcile Error]:", err);
    return res.status(500).json({ error: err.message || "Failed to execute reconciliation." });
  }
});

/**
 * GET /api/v1/super/storage/retention/fleet
 * Fleet-wide retention metrics, active policies, and reclaimed storage.
 */
superStorageRouter.get(
  "/retention/fleet",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const summary = await StorageRetentionService.getFleetRetentionSummary();
      return res.json(summary);
    } catch (err: any) {
      console.error("[Super Storage Fleet Retention Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to retrieve fleet retention summary." });
    }
  }
);

/**
 * GET /api/v1/super/storage/retention/history
 * Fleet-wide retention execution history.
 */
superStorageRouter.get(
  "/retention/history",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, page: rawPage, limit: rawLimit } = req.query as any;

      let page = 1;
      if (rawPage !== undefined) {
        const parsedPage = parseInt(String(rawPage), 10);
        if (Number.isFinite(parsedPage) && parsedPage > 0) {
          page = parsedPage;
        }
      }

      let limit = 20;
      if (rawLimit !== undefined) {
        const parsedLimit = parseInt(String(rawLimit), 10);
        if (Number.isFinite(parsedLimit) && parsedLimit > 0) {
          limit = Math.min(parsedLimit, 100);
        }
      }

      const history = await StorageRetentionService.listJobs({
        tenantId: tenantId ? String(tenantId) : undefined,
        page,
        limit,
      });
      return res.json(history);
    } catch (err: any) {
      console.error("[Super Storage Retention History Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to retrieve retention history." });
    }
  }
);

/**
 * POST /api/v1/super/storage/retention/execute
 * Super Admin trigger for tenant retention cleanup (or dry-run).
 */
superStorageRouter.post(
  "/retention/execute",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, jobId, isDryRun, force } = req.body;
      if (!tenantId) {
        return res.status(400).json({ error: "tenantId is required for retention execution." });
      }

      const result = await StorageRetentionService.executeRetentionJob({
        tenantId,
        jobId: jobId ? String(jobId) : undefined,
        actorId: req.user?.id || req.user?.userId,
        isDryRun,
        force,
      });
      return res.json(result);
    } catch (err: any) {
      console.error("[Super Storage Retention Execute Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to execute retention cleanup." });
    }
  }
);

/**
 * POST /api/v1/super/storage/retention/sweep
 * Fleet-wide retention sweep trigger for background schedulers or Super Admin.
 */
superStorageRouter.post(
  "/retention/sweep",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const summary = await StorageRetentionService.runScheduledRetentionSweep();
      return res.json({ success: true, ...summary });
    } catch (err: any) {
      console.error("[Super Storage Retention Sweep Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to execute retention sweep." });
    }
  }
);

// ============================================================================
// PHASE F5: LOCAL-TO-OBJECT STORAGE MIGRATION ENDPOINTS
// ============================================================================

/**
 * POST /api/v1/super/storage/migrate-local
 * Starts or resumes background migration of local disk assets to object storage.
 */
superStorageRouter.post(
  "/migrate-local",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const { batchSize, tenantId } = req.body;
      const telemetry = await StorageMigrationService.runMigration({
        batchSize: batchSize ? Number(batchSize) : 50,
        tenantId: tenantId ? String(tenantId) : null,
        actorId: req.user?.id || req.user?.userId,
      });
      return res.json({ success: true, telemetry });
    } catch (err: any) {
      console.error("[Super Storage Migrate Local Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to start local storage migration." });
    }
  }
);

/**
 * GET /api/v1/super/storage/migrate-local/status
 * Returns current status and telemetry of the storage migration engine.
 */
superStorageRouter.get(
  "/migrate-local/status",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const telemetry = StorageMigrationService.getTelemetry();
      return res.json({ success: true, telemetry });
    } catch (err: any) {
      console.error("[Super Storage Migrate Status Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to retrieve migration status." });
    }
  }
);

// ============================================================================
// CLOUDFLARE R2 MASTER & DEDICATED PER-ORGANIZATION BUCKET GOVERNANCE
// ============================================================================

/**
 * GET /api/v1/super/storage/r2/config
 * Returns Super Admin master Cloudflare R2 configuration (masked secrets)
 * and all organizations' dedicated R2 bucket assignments.
 */
superStorageRouter.get(
  "/r2/config",
  requireAuth,
  requireSuperAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const [config, tenants] = await Promise.all([
        R2TenantStorageService.getPlatformR2Config({ includeSecrets: false }),
        R2TenantStorageService.listAllTenantR2Assignments(),
      ]);
      return res.json({
        success: true,
        config,
        tenants,
        summary: {
          totalOrganizations: tenants.length,
          provisionedCount: tenants.filter((t) => t.provisionStatus === "provisioned").length,
          pendingCredentialsCount: tenants.filter((t) => t.provisionStatus === "assigned_pending_credentials").length,
          pendingRemoteCreateCount: tenants.filter((t) => t.provisionStatus === "pending_remote_create").length,
          errorCount: tenants.filter((t) => t.provisionStatus === "error").length,
        },
      });
    } catch (err: any) {
      console.error("[Super Storage R2 Config GET Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to retrieve Cloudflare R2 configuration." });
    }
  }
);

/**
 * PUT /api/v1/super/storage/r2/config
 * Saves Super Admin master Cloudflare R2 configuration with AES-256-GCM secret encryption.
 */
superStorageRouter.put(
  "/r2/config",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const updated = await R2TenantStorageService.savePlatformR2Config(req.body || {}, {
        userId: req.user?.userId || req.user?.id || "super_admin",
        ipAddress: req.ip,
        userAgent: String(req.headers["user-agent"] || ""),
      });

      StorageProviderFactory.invalidate();
      StorageFactory.invalidate();

      return res.json({
        success: true,
        config: updated,
        message: "Cloudflare R2 master storage configuration saved.",
      });
    } catch (err: any) {
      console.error("[Super Storage R2 Config PUT Error]:", err);
      return res.status(400).json({ error: err.message || "Failed to update Cloudflare R2 configuration." });
    }
  }
);

/**
 * POST /api/v1/super/storage/r2/test
 * Runs a live HeadBucket + ListBuckets connectivity test against Cloudflare R2.
 */
superStorageRouter.post(
  "/r2/test",
  requireAuth,
  requireSuperAdmin,
  async (_req: AuthRequest, res: Response) => {
    try {
      const result = await R2TenantStorageService.testPlatformR2Connection();
      return res.json({ success: result.ok, ...result });
    } catch (err: any) {
      console.error("[Super Storage R2 Test Error]:", err);
      return res.status(500).json({ error: err.message || "Cloudflare R2 connection test failed." });
    }
  }
);

/**
 * POST /api/v1/super/storage/r2/provision-all
 * Assigns and provisions dedicated Cloudflare R2 buckets for every organization.
 */
superStorageRouter.post(
  "/r2/provision-all",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await R2TenantStorageService.provisionAllTenantsDedicatedBuckets({
        actorId: req.user?.userId || req.user?.id || "super_admin",
        createRemoteBucket: req.body?.createRemoteBucket !== false,
      });
      StorageProviderFactory.invalidate();
      StorageFactory.invalidate();
      return res.json({ success: true, ...result });
    } catch (err: any) {
      console.error("[Super Storage R2 Provision All Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to provision dedicated R2 buckets." });
    }
  }
);

/**
 * POST /api/v1/super/storage/r2/tenants/:id/provision
 * Assigns, overrides, or provisions a dedicated Cloudflare R2 bucket for a specific organization.
 */
superStorageRouter.post(
  "/r2/tenants/:id/provision",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const { bucketName, isolationMode, location, createRemoteBucket } = req.body || {};
      const result = await R2TenantStorageService.provisionTenantDedicatedBucket(id, {
        bucketName: bucketName ? String(bucketName).trim() : undefined,
        isolationMode:
          isolationMode === "dedicated_prefix" || isolationMode === "dedicated_bucket"
            ? isolationMode
            : undefined,
        location: location ? String(location).trim().toUpperCase() : undefined,
        createRemoteBucket: createRemoteBucket !== false,
        actorId: req.user?.userId || req.user?.id || "super_admin",
      });

      StorageProviderFactory.invalidate(id);
      StorageFactory.invalidate("TENANT", id);

      return res.json({ success: true, ...result });
    } catch (err: any) {
      console.error("[Super Storage R2 Tenant Provision Error]:", err);
      return res.status(400).json({ error: err.message || "Failed to provision organization R2 bucket." });
    }
  }
);

/**
 * GET /api/v1/super/storage/r2/objects
 * Dedicated R2 Bucket Object Explorer for either Super Admin master bucket (`tenantId` omitted)
 * or a specific organization's dedicated R2 bucket (`?tenantId=<id>`).
 */
superStorageRouter.get(
  "/r2/objects",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantIdRaw = req.query.tenantId ? String(req.query.tenantId).trim() : "";
      const tenantId = tenantIdRaw && tenantIdRaw !== "platform" && tenantIdRaw !== "master" ? tenantIdRaw : null;
      const prefix = req.query.prefix ? String(req.query.prefix) : "";
      const search = req.query.search ? String(req.query.search) : "";
      const maxKeys = Math.min(1000, Math.max(1, Math.trunc(Number(req.query.maxKeys) || 100)));
      const continuationToken = req.query.continuationToken ? String(req.query.continuationToken) : undefined;

      const listing = await R2TenantStorageService.listObjectsForScope(tenantId, {
        prefix,
        search,
        maxKeys,
        continuationToken,
      });

      return res.json({ success: true, ...listing });
    } catch (err: any) {
      console.error("[Super Storage R2 Objects Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to list Cloudflare R2 bucket objects." });
    }
  }
);

/**
 * GET /api/v1/super/storage/r2/objects/signed-url
 * Generates a short-lived signed preview/download URL for an R2 object.
 */
superStorageRouter.get(
  "/r2/objects/signed-url",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantIdRaw = req.query.tenantId ? String(req.query.tenantId).trim() : "";
      const tenantId = tenantIdRaw && tenantIdRaw !== "platform" && tenantIdRaw !== "master" ? tenantIdRaw : null;
      const key = req.query.key ? String(req.query.key) : "";
      const mode = req.query.mode === "preview" ? "preview" : "download";

      if (!key) {
        return res.status(400).json({ error: "Object key is required." });
      }

      const signed = await R2TenantStorageService.getSignedObjectUrlForScope(tenantId, key, mode, 300);
      return res.json({ success: true, ...signed });
    } catch (err: any) {
      console.error("[Super Storage R2 Signed URL Error]:", err);
      return res.status(400).json({ error: err.message || "Failed to generate signed R2 URL." });
    }
  }
);

/**
 * POST /api/v1/super/storage/r2/objects/test-upload
 * Writes a small verification file into either the master R2 bucket or a tenant's dedicated R2 bucket.
 */
superStorageRouter.post(
  "/r2/objects/test-upload",
  requireAuth,
  requireSuperAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantIdRaw = req.body?.tenantId ? String(req.body.tenantId).trim() : "";
      const tenantId = tenantIdRaw && tenantIdRaw !== "platform" && tenantIdRaw !== "master" ? tenantIdRaw : null;
      const provider = await R2TenantStorageService.getProviderForScope(tenantId);
      if (!provider) {
        return res.status(400).json({
          error: "Cloudflare R2 credentials are not configured yet. Save Access Key ID & Secret Access Key first.",
        });
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const key = `diagnostics/r2-healthcheck-${stamp}.json`;
      const payload = Buffer.from(
        JSON.stringify(
          {
            service: "MasterHRMS",
            scope: tenantId ? `tenant:${tenantId}` : "platform:master",
            bucketName: provider.bucketName,
            location: provider.location,
            verifiedAt: new Date().toISOString(),
            actorId: req.user?.userId || "super_admin",
          },
          null,
          2
        ),
        "utf8"
      );

      await provider.uploadBuffer(key, payload, "application/json");
      const verified = await provider.verifyUpload(key);

      return res.json({
        success: true,
        bucketName: provider.bucketName,
        key: provider.resolveObjectKey(key),
        sizeBytes: verified.sizeBytes || payload.length,
        etag: verified.checksum || null,
        message: `Uploaded & verified live object in Cloudflare R2 bucket "${provider.bucketName}".`,
      });
    } catch (err: any) {
      console.error("[Super Storage R2 Test Upload Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to write test object to Cloudflare R2." });
    }
  }
);


