import { Router, Response } from "express";
import { Readable } from "stream";
import { requireAuth, requireRole, AuthRequest } from "../../middleware/auth";
import { resolveTenantContext } from "../../middleware/tenant-context.middleware";
import { requireEntitlement } from "../../middleware/entitlements";
import { AuditService } from "../../services/audit.service";
import {
  BackupRestoreService,
  BackupSecurityError,
  MAX_PRESIGNED_URL_TTL_SECONDS,
} from "./backup-restore.service";

export const backupRestoreRouter = Router();

const BACKUP_ADMIN_ROLES = [
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "Workspace Admin",
  "owner",
] as const;

// Enforce auth -> verified tenant resolution -> entitlement check -> tenant-admin authorization
backupRestoreRouter.use(
  requireAuth,
  resolveTenantContext,
  requireEntitlement("backup-restore"),
  requireRole(...BACKUP_ADMIN_ROLES)
);

function setNoStoreHeaders(res: Response): void {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("X-Content-Type-Options", "nosniff");
}

function getActorContext(req: AuthRequest): { ipAddress?: string; userAgent?: string } {
  return {
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  };
}

/**
 * Strictly derives the tenant scope from verified `req.tenantId` (never trusting
 * query/body `tenantId`). Blocks any attempt to supply a conflicting tenantId in query/body.
 */
async function resolveVerifiedTenantId(req: AuthRequest, res: Response): Promise<string | null> {
  const verifiedTenantId = req.tenantId ?? req.user?.tenantId ?? undefined;
  if (!verifiedTenantId || typeof verifiedTenantId !== "string") {
    res.status(403).json({
      error: "Forbidden: Verified tenant context is required.",
      code: "TENANT_CONTEXT_REQUIRED",
    });
    return null;
  }

  if (req.tenantId && req.user?.tenantId && req.tenantId !== req.user.tenantId) {
    res.status(403).json({
      error: "Forbidden: Verified tenant context mismatch.",
      code: "TENANT_CONTEXT_MISMATCH",
    });
    return null;
  }

  let safeTenantId: string;
  try {
    safeTenantId = BackupRestoreService.assertValidTenantId(verifiedTenantId);
  } catch (err: any) {
    res.status(400).json({
      error: err?.message || "Invalid verified tenant identifier.",
      code: err?.code || "INVALID_TENANT_ID",
    });
    return null;
  }

  const rawQueryTenant =
    typeof req.query?.tenantId === "string" ? req.query.tenantId.trim() : "";
  const rawBodyTenant =
    req.body && typeof req.body === "object" && typeof req.body.tenantId === "string"
      ? req.body.tenantId.trim()
      : "";

  const spoofedTenantId =
    (rawQueryTenant && rawQueryTenant !== safeTenantId && rawQueryTenant) ||
    (rawBodyTenant && rawBodyTenant !== safeTenantId && rawBodyTenant) ||
    "";

  if (spoofedTenantId) {
    await AuditService.logMutation({
      tenantId: safeTenantId,
      actorId: req.user?.userId,
      action: "backup.cross_tenant_attempt_blocked",
      entityType: "Backup",
      entityId: String(req.params?.id || req.body?.backupId || "unknown").slice(0, 128),
      ...getActorContext(req),
      metadata: {
        attemptedTenantId: spoofedTenantId.slice(0, 128),
        path: req.path,
        method: req.method,
      },
    });
    res.status(403).json({
      error: "Forbidden: Cross-tenant backup access is prohibited.",
      code: "CROSS_TENANT_FORBIDDEN",
    });
    return null;
  }

  return safeTenantId;
}

/**
 * Validates a backup ID from route params or request body, rejecting path traversal (`../`),
 * null bytes, or non-basename IDs with HTTP 400 and recording an audit event.
 */
async function validateBackupIdOrReject(
  rawBackupId: unknown,
  tenantId: string,
  req: AuthRequest,
  res: Response,
  auditActionOnFail: string
): Promise<string | null> {
  try {
    return BackupRestoreService.assertValidBackupId(rawBackupId as string);
  } catch (err: any) {
    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      action: auditActionOnFail,
      entityType: "Backup",
      entityId: "invalid_backup_id",
      ...getActorContext(req),
      metadata: {
        reason: err?.code || "INVALID_BACKUP_ID",
        path: req.path,
      },
    });
    res.status(400).json({
      error: err?.message || "Invalid backup identifier.",
      code: err?.code || "INVALID_BACKUP_ID",
    });
    return null;
  }
}

function parseOptionalTtl(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    return MAX_PRESIGNED_URL_TTL_SECONDS;
  }
  return Math.max(1, Math.min(Math.floor(n), MAX_PRESIGNED_URL_TTL_SECONDS));
}

/**
 * POST /api/backup-restore/export & POST /api/backup-restore/backups
 * Triggers a manual tenant-scoped encrypted backup snapshot creation.
 */
const handleExportBackup = async (req: AuthRequest, res: Response) => {
  try {
    setNoStoreHeaders(res);
    const tenantId = await resolveVerifiedTenantId(req, res);
    if (!tenantId) return;
    const userId = req.user?.userId;

    const bundle = await BackupRestoreService.createTenantBackup(
      tenantId,
      userId,
      getActorContext(req)
    );

    return res.status(201).json({
      success: true,
      message: "Workspace backup created and encrypted successfully.",
      manifest: bundle.manifest,
      backup: bundle.manifest,
    });
  } catch (err: any) {
    const status = err instanceof BackupSecurityError ? err.statusCode : 500;
    return res.status(status).json({ error: err.message || "Failed to create workspace backup." });
  }
};

backupRestoreRouter.post("/export", handleExportBackup);
backupRestoreRouter.post("/backups", handleExportBackup);

/**
 * GET /api/backup-restore/backups
 * Lists all available backup snapshots for the verified tenant workspace.
 */
backupRestoreRouter.get("/backups", async (req: AuthRequest, res: Response) => {
  try {
    setNoStoreHeaders(res);
    const tenantId = await resolveVerifiedTenantId(req, res);
    if (!tenantId) return;

    const backups = BackupRestoreService.listTenantBackups(tenantId);
    return res.json({ success: true, backups });
  } catch (err: any) {
    const status = err instanceof BackupSecurityError ? err.statusCode : 500;
    return res.status(status).json({ error: err.message || "Failed to list workspace backups." });
  }
});

/**
 * GET /api/backup-restore/backups/:id/download-url & POST /api/backup-restore/backups/:id/download-token
 * Issues a short-lived (<= 300s) S3 presigned URL (when S3 is configured) or HMAC-signed download token.
 */
const handleIssueDownloadToken = async (req: AuthRequest, res: Response) => {
  try {
    setNoStoreHeaders(res);
    const tenantId = await resolveVerifiedTenantId(req, res);
    if (!tenantId) return;

    const safeBackupId = await validateBackupIdOrReject(
      req.params.id,
      tenantId,
      req,
      res,
      "backup.download_denied"
    );
    if (!safeBackupId) return;

    const userId = req.user?.userId;
    const requestedTtl = parseOptionalTtl(req.query.expiresIn ?? req.body?.expiresInSeconds);

    const localPath = BackupRestoreService.getTenantBackupFilePath(tenantId, safeBackupId);
    const s3Enabled = BackupRestoreService.isS3BackupEnabled();
    const s3Exists = s3Enabled
      ? await BackupRestoreService.hasS3BackupObject(tenantId, safeBackupId)
      : false;

    if (!localPath && !s3Exists) {
      await AuditService.logMutation({
        tenantId,
        actorId: userId,
        action: "backup.download_denied",
        entityType: "Backup",
        entityId: safeBackupId,
        ...getActorContext(req),
        metadata: { reason: "not_found" },
      });
      return res.status(404).json({ error: "Backup file not found or inaccessible." });
    }

    if (s3Enabled && s3Exists) {
      const presigned = await BackupRestoreService.getPresignedDownloadUrl(
        tenantId,
        safeBackupId,
        requestedTtl
      );

      await AuditService.logMutation({
        tenantId,
        actorId: userId,
        action: "backup.download_url_issued",
        entityType: "Backup",
        entityId: safeBackupId,
        ...getActorContext(req),
        metadata: {
          mode: "s3_presigned",
          expiresInSeconds: presigned.expiresInSeconds,
          storageKey: presigned.key,
        },
      });

      return res.json({
        success: true,
        mode: "s3_presigned",
        backupId: safeBackupId,
        url: presigned.url,
        downloadUrl: presigned.url,
        expiresInSeconds: presigned.expiresInSeconds,
        expiresAt: presigned.expiresAt,
        encrypted: true,
      });
    }

    const signed = BackupRestoreService.issueDownloadToken(
      tenantId,
      safeBackupId,
      userId,
      requestedTtl
    );
    const downloadUrl = `/api/backup-restore/backups/${encodeURIComponent(safeBackupId)}/download?downloadToken=${encodeURIComponent(signed.token)}&exp=${signed.expiresAtMs}`;

    await AuditService.logMutation({
      tenantId,
      actorId: userId,
      action: "backup.download_token_issued",
      entityType: "Backup",
      entityId: safeBackupId,
      ...getActorContext(req),
      metadata: {
        mode: "signed_token",
        expiresInSeconds: signed.expiresInSeconds,
      },
    });

    return res.json({
      success: true,
      mode: "signed_token",
      backupId: safeBackupId,
      token: signed.token,
      expiresAt: signed.expiresAt,
      expiresAtMs: signed.expiresAtMs,
      expiresInSeconds: signed.expiresInSeconds,
      url: downloadUrl,
      downloadUrl,
    });
  } catch (err: any) {
    const status = err instanceof BackupSecurityError ? err.statusCode : 500;
    return res.status(status).json({ error: err.message || "Failed to issue backup download token." });
  }
};

backupRestoreRouter.get("/backups/:id/download-url", handleIssueDownloadToken);
backupRestoreRouter.post("/backups/:id/download-token", handleIssueDownloadToken);

/**
 * GET /api/backup-restore/backups/:id/download
 * Downloads a verified tenant backup with strict path-traversal rejection,
 * optional short-lived token verification, Content-Disposition: attachment + Cache-Control: no-store
 * on direct decrypted streaming, or a <= 300s S3 presigned URL when S3 is enabled.
 */
backupRestoreRouter.get("/backups/:id/download", async (req: AuthRequest, res: Response) => {
  try {
    setNoStoreHeaders(res);
    const tenantId = await resolveVerifiedTenantId(req, res);
    if (!tenantId) return;

    const safeBackupId = await validateBackupIdOrReject(
      req.params.id,
      tenantId,
      req,
      res,
      "backup.download_denied"
    );
    if (!safeBackupId) return;

    const userId = req.user?.userId;

    // If a short-lived download token is presented, verify it strictly against tenantId & backupId
    if (req.query.downloadToken !== undefined || req.query.exp !== undefined) {
      const token = typeof req.query.downloadToken === "string" ? req.query.downloadToken : "";
      const exp = Number(req.query.exp);
      const tokenValid = BackupRestoreService.verifyDownloadToken(
        tenantId,
        safeBackupId,
        token,
        exp,
        userId
      );
      if (!tokenValid) {
        await AuditService.logMutation({
          tenantId,
          actorId: userId,
          action: "backup.download_denied",
          entityType: "Backup",
          entityId: safeBackupId,
          ...getActorContext(req),
          metadata: { reason: "invalid_or_expired_download_token" },
        });
        return res.status(403).json({
          error: "Forbidden: Invalid or expired backup download token.",
          code: "INVALID_DOWNLOAD_TOKEN",
        });
      }
    }

    const s3Enabled = BackupRestoreService.isS3BackupEnabled();
    const forceDirectStream = req.query.direct === "true";

    // When S3/R2 is enabled (and direct stream not explicitly requested), issue a <= 300s presigned URL
    if (s3Enabled && !forceDirectStream) {
      const localPath = BackupRestoreService.getTenantBackupFilePath(tenantId, safeBackupId);
      const s3Exists = await BackupRestoreService.hasS3BackupObject(tenantId, safeBackupId);

      if (!localPath && !s3Exists) {
        await AuditService.logMutation({
          tenantId,
          actorId: userId,
          action: "backup.download_denied",
          entityType: "Backup",
          entityId: safeBackupId,
          ...getActorContext(req),
          metadata: { reason: "not_found" },
        });
        return res.status(404).json({ error: "Backup file not found or inaccessible." });
      }

      if (s3Exists) {
        const requestedTtl = parseOptionalTtl(req.query.expiresIn);
        const presigned = await BackupRestoreService.getPresignedDownloadUrl(
          tenantId,
          safeBackupId,
          requestedTtl
        );

        await AuditService.logMutation({
          tenantId,
          actorId: userId,
          action: "backup.downloaded",
          entityType: "Backup",
          entityId: safeBackupId,
          ...getActorContext(req),
          metadata: {
            mode: "s3_presigned",
            expiresInSeconds: presigned.expiresInSeconds,
            storageKey: presigned.key,
          },
        });

        if (req.query.redirect === "true") {
          return res.redirect(302, presigned.url);
        }

        return res.json({
          success: true,
          backupId: safeBackupId,
          mode: "s3_presigned",
          url: presigned.url,
          downloadUrl: presigned.url,
          expiresInSeconds: presigned.expiresInSeconds,
          expiresAt: presigned.expiresAt,
          encrypted: true,
        });
      }
    }

    // Direct decrypted streaming from private local encrypted storage (zero plaintext temp files)
    let loaded = BackupRestoreService.readTenantBackupBundle(tenantId, safeBackupId);
    if (!loaded && s3Enabled) {
      const s3Bundle = await BackupRestoreService.downloadAndDecryptBackupFromS3(
        tenantId,
        safeBackupId
      );
      if (s3Bundle) {
        loaded = {
          bundle: s3Bundle,
          encrypted: true,
          filePath: "",
          filename: `${safeBackupId}.backup.enc`,
        };
      }
    }

    if (!loaded) {
      await AuditService.logMutation({
        tenantId,
        actorId: userId,
        action: "backup.download_denied",
        entityType: "Backup",
        entityId: safeBackupId,
        ...getActorContext(req),
        metadata: { reason: "not_found" },
      });
      return res.status(404).json({ error: "Backup file not found or inaccessible." });
    }

    // Verify ownership & SHA-256 integrity before streaming decrypted payload
    const validation = BackupRestoreService.validateBackupBundle(tenantId, loaded.bundle);
    if (!validation.valid) {
      await AuditService.logMutation({
        tenantId,
        actorId: userId,
        action: "backup.download_denied",
        entityType: "Backup",
        entityId: safeBackupId,
        ...getActorContext(req),
        metadata: { reason: validation.error || "integrity_check_failed" },
      });
      return res.status(403).json({
        error: validation.error || "Backup integrity or tenant ownership verification failed.",
      });
    }

    await AuditService.logMutation({
      tenantId,
      actorId: userId,
      action: "backup.downloaded",
      entityType: "Backup",
      entityId: safeBackupId,
      ...getActorContext(req),
      metadata: {
        mode: "direct_decrypted_stream",
        encryptedAtRest: loaded.encrypted,
        checksumSha256: loaded.bundle.manifest.checksumSha256,
      },
    });

    const downloadFilename = `${safeBackupId}.json`;
    const serialized = Buffer.from(JSON.stringify(loaded.bundle, null, 2), "utf8");

    res.setHeader("Content-Disposition", `attachment; filename="${downloadFilename}"`);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Length", String(serialized.length));
    setNoStoreHeaders(res);

    const stream = Readable.from([serialized]);
    stream.on("error", (err) => {
      if (!res.headersSent) {
        res.status(500).json({ error: err.message });
      }
    });
    return stream.pipe(res);
  } catch (err: any) {
    const status = err instanceof BackupSecurityError ? err.statusCode : 500;
    const tenantId = req.tenantId ?? req.user?.tenantId;
    if (tenantId) {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId,
        action: "backup.download_denied",
        entityType: "Backup",
        entityId: String(req.params?.id || "unknown").slice(0, 128),
        ...getActorContext(req),
        metadata: { reason: err?.code || "download_failed" },
      });
    }
    return res.status(status).json({ error: err.message || "Failed to download backup." });
  }
});

/**
 * DELETE /api/backup-restore/backups/:id
 * Deletes a backup snapshot for the verified tenant.
 */
backupRestoreRouter.delete("/backups/:id", async (req: AuthRequest, res: Response) => {
  try {
    setNoStoreHeaders(res);
    const tenantId = await resolveVerifiedTenantId(req, res);
    if (!tenantId) return;

    const safeBackupId = await validateBackupIdOrReject(
      req.params.id,
      tenantId,
      req,
      res,
      "backup.delete_denied"
    );
    if (!safeBackupId) return;

    const userId = req.user?.userId;
    const success = await BackupRestoreService.deleteTenantBackup(
      tenantId,
      safeBackupId,
      userId,
      getActorContext(req)
    );

    if (!success) {
      return res.status(404).json({ error: "Backup file not found or could not be removed." });
    }

    return res.json({ success: true, message: "Backup deleted successfully." });
  } catch (err: any) {
    const status = err instanceof BackupSecurityError ? err.statusCode : 500;
    return res.status(status).json({ error: err.message || "Failed to delete backup." });
  }
});

/**
 * POST /api/backup-restore/validate
 * Validates integrity and tenant ownership of a backup snapshot.
 */
backupRestoreRouter.post("/validate", async (req: AuthRequest, res: Response) => {
  try {
    setNoStoreHeaders(res);
    const tenantId = await resolveVerifiedTenantId(req, res);
    if (!tenantId) return;

    const { backupId, bundle } = req.body || {};
    let target: any = bundle;

    if (!target) {
      const safeBackupId = await validateBackupIdOrReject(
        backupId,
        tenantId,
        req,
        res,
        "backup.validate_denied"
      );
      if (!safeBackupId) return;
      target = safeBackupId;
    }

    const result = BackupRestoreService.validateBackupBundle(tenantId, target);
    if (!result.valid) {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId,
        action: "backup.validate_failed",
        entityType: "Backup",
        entityId: typeof target === "string" ? target : String(target?.manifest?.backupId || "bundle"),
        ...getActorContext(req),
        metadata: { reason: result.error },
      });
      return res.status(400).json({ valid: false, error: result.error });
    }

    return res.json({
      valid: true,
      encrypted: result.encrypted,
      manifest: result.bundle?.manifest,
      message: "Backup bundle is valid, untampered, and compatible with this workspace.",
    });
  } catch (err: any) {
    const status = err instanceof BackupSecurityError ? err.statusCode : 500;
    return res.status(status).json({ error: err.message || "Failed to validate backup bundle." });
  }
});

/**
 * POST /api/backup-restore/dry-run & POST /api/backup-restore/restore/dry-run
 * Simulates restore operation after SHA-256 and tenant-ownership verification.
 */
const handleDryRun = async (req: AuthRequest, res: Response) => {
  const tenantId = await resolveVerifiedTenantId(req, res);
  if (!tenantId) return;

  const { backupId, bundle } = req.body || {};
  let target: any = bundle;

  if (!target) {
    const safeBackupId = await validateBackupIdOrReject(
      backupId,
      tenantId,
      req,
      res,
      "backup.restore_dry_run_denied"
    );
    if (!safeBackupId) return;
    target = safeBackupId;
  }

  try {
    setNoStoreHeaders(res);
    const report = await BackupRestoreService.dryRunRestore(tenantId, target);

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      action: "backup.restore_dry_run",
      entityType: "Backup",
      entityId: report.backupId,
      ...getActorContext(req),
      metadata: {
        totalRecords: report.totalRecords,
        conflictsCount: report.conflictsDetected.length,
        encrypted: report.encrypted,
      },
    });

    return res.json({ report, ...report });
  } catch (err: any) {
    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      action: "backup.restore_dry_run_denied",
      entityType: "Backup",
      entityId: typeof target === "string" ? target : String(target?.manifest?.backupId || "bundle"),
      ...getActorContext(req),
      metadata: { reason: err?.message || "dry_run_failed" },
    });
    const status = err instanceof BackupSecurityError ? err.statusCode : 400;
    return res.status(status).json({ error: err.message || "Dry run simulation failed." });
  }
};

backupRestoreRouter.post("/dry-run", handleDryRun);
backupRestoreRouter.post("/restore/dry-run", handleDryRun);

/**
 * POST /api/backup-restore/restore & POST /api/backup-restore/restore/execute
 * Executes guarded restore into the same verified workspace with typed confirmation.
 */
const handleExecuteRestore = async (req: AuthRequest, res: Response) => {
  const tenantId = await resolveVerifiedTenantId(req, res);
  if (!tenantId) return;

  const userId = req.user?.userId;
  const { backupId, bundle, confirmationPhrase } = req.body || {};
  let target: any = bundle;

  if (!target) {
    const safeBackupId = await validateBackupIdOrReject(
      backupId,
      tenantId,
      req,
      res,
      "backup.restore_denied"
    );
    if (!safeBackupId) return;
    target = safeBackupId;
  }

  if (!confirmationPhrase || typeof confirmationPhrase !== "string") {
    await AuditService.logMutation({
      tenantId,
      actorId: userId,
      action: "backup.restore_denied",
      entityType: "Backup",
      entityId: typeof target === "string" ? target : String(target?.manifest?.backupId || "bundle"),
      ...getActorContext(req),
      metadata: { reason: "missing_confirmation_phrase" },
    });
    return res.status(400).json({
      error: "Confirmation phrase is required to execute workspace restore.",
    });
  }

  try {
    setNoStoreHeaders(res);
    const result = await BackupRestoreService.executeRestore(
      tenantId,
      target,
      confirmationPhrase,
      userId,
      getActorContext(req)
    );

    return res.json(result);
  } catch (err: any) {
    await AuditService.logMutation({
      tenantId,
      actorId: userId,
      action: "backup.restore_denied",
      entityType: "Backup",
      entityId: typeof target === "string" ? target : String(target?.manifest?.backupId || "bundle"),
      ...getActorContext(req),
      metadata: { reason: err?.message || "restore_failed" },
    });
    const status = err instanceof BackupSecurityError ? err.statusCode : 400;
    return res.status(status).json({ error: err.message || "Failed to execute restore." });
  }
};

backupRestoreRouter.post("/restore", handleExecuteRestore);
backupRestoreRouter.post("/restore/execute", handleExecuteRestore);

/**
 * GET /api/backup-restore/policy
 * Get backup retention and schedule policy.
 */
backupRestoreRouter.get("/policy", async (req: AuthRequest, res: Response) => {
  try {
    setNoStoreHeaders(res);
    const tenantId = await resolveVerifiedTenantId(req, res);
    if (!tenantId) return;

    const policy = await BackupRestoreService.getBackupPolicy(tenantId);
    return res.json({ ...policy, policy });
  } catch (err: any) {
    const status = err instanceof BackupSecurityError ? err.statusCode : 500;
    return res.status(status).json({ error: err.message || "Failed to get backup policy." });
  }
});

/**
 * PUT /api/backup-restore/policy
 * Update backup retention and schedule policy.
 */
backupRestoreRouter.put("/policy", async (req: AuthRequest, res: Response) => {
  try {
    setNoStoreHeaders(res);
    const tenantId = await resolveVerifiedTenantId(req, res);
    if (!tenantId) return;

    const userId = req.user?.userId;
    const updated = await BackupRestoreService.updateBackupPolicy(tenantId, req.body, userId);
    return res.json({ ...updated, policy: updated });
  } catch (err: any) {
    const status = err instanceof BackupSecurityError ? err.statusCode : 500;
    return res.status(status).json({ error: err.message || "Failed to update backup policy." });
  }
});
