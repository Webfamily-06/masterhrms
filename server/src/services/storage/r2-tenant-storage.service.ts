/**
 * MASTERHRMS — Cloudflare R2 Master & Dedicated Per-Organization Storage Service
 *
 * Governs:
 * 1. Super Admin master Cloudflare R2 configuration (`masterhrms`, APAC, S3 API, Catalog URL, Warehouse)
 * 2. Dedicated R2 bucket assignment & remote bucket provisioning per organization
 * 3. Tenant-isolated R2StorageProvider resolution & live R2 bucket explorer
 */

import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../../prisma";
import { SettingsService } from "../settings/settings.service";
import {
  R2StorageProvider,
  normalizeKeyPrefix,
  normalizeR2S3Endpoint,
} from "./r2-storage.provider";
import { StorageObjectListResult } from "./storage-provider.interface";

const prisma = rawPrisma || proxiedPrisma;

export type R2IsolationMode = "dedicated_bucket" | "dedicated_prefix";
export type R2ProvisionStatus =
  | "provisioned"
  | "assigned_pending_credentials"
  | "pending_remote_create"
  | "error";

const ENV_R2_ACCOUNT_ID = String(process.env.R2_ACCOUNT_ID || "").trim();
const ENV_R2_MASTER_BUCKET = String(process.env.R2_BUCKET_NAME || "masterhrms").trim() || "masterhrms";

export const DEFAULT_R2_CONFIG = {
  accountId: ENV_R2_ACCOUNT_ID,
  masterBucket: ENV_R2_MASTER_BUCKET,
  location: String(process.env.R2_LOCATION || "APAC").trim().toUpperCase(),
  s3Endpoint: ENV_R2_ACCOUNT_ID ? `https://${ENV_R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : "",
  catalogUrl: ENV_R2_ACCOUNT_ID ? `https://catalog.cloudflarestorage.com/${ENV_R2_ACCOUNT_ID}/${ENV_R2_MASTER_BUCKET}` : "",
  warehouseName: ENV_R2_ACCOUNT_ID ? `${ENV_R2_ACCOUNT_ID}_${ENV_R2_MASTER_BUCKET}` : "",
  bucketPrefix: ENV_R2_MASTER_BUCKET,
  isolationMode: "dedicated_bucket" as R2IsolationMode,
  autoProvisionOnTenantCreate: true,
};

export interface PlatformR2Config {
  provider: string;
  isActive: boolean;
  accountId: string;
  masterBucket: string;
  location: string;
  s3Endpoint: string;
  masterBucketS3Url: string;
  catalogUrl: string;
  warehouseName: string;
  publicUrl: string;
  bucketPrefix: string;
  defaultIsolationMode: R2IsolationMode;
  autoProvisionOnTenantCreate: boolean;
  hasCredentials: boolean;
  credentialSource: "database" | "env" | "none";
  accessKeyPreview: string;
  hasCfApiToken: boolean;
  accessKeyId?: string;
  secretAccessKey?: string;
  cfApiToken?: string;
}

export interface TenantR2Assignment {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  provider: "r2";
  isR2Active: boolean;
  hasCredentials: boolean;
  accountId: string;
  location: string;
  masterBucket: string;
  bucketName: string;
  isolationMode: R2IsolationMode;
  keyPrefix: string;
  s3Endpoint: string;
  bucketS3Url: string;
  catalogUrl: string;
  warehouseName: string;
  provisionStatus: R2ProvisionStatus;
  hasCustomOverride: boolean;
  lastVerifiedAt: string | null;
  provisionedAt: string | null;
  lastError: string | null;
  provisionMethod: string | null;
}

/**
 * Generates a deterministic, Cloudflare R2-compliant bucket name for an organization.
 * R2 bucket name rules: lowercase a-z, 0-9, hyphens only, 3-63 chars, no leading/trailing hyphens.
 */
export function buildDedicatedBucketName(
  orgSlugOrId: string,
  bucketPrefix: string = DEFAULT_R2_CONFIG.bucketPrefix
): string {
  const cleanPrefix = String(bucketPrefix || DEFAULT_R2_CONFIG.bucketPrefix)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "masterhrms";

  const cleanSlug = String(orgSlugOrId || "org")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "org";

  const candidate = `${cleanPrefix}-${cleanSlug}`;
  if (candidate.length >= 3 && candidate.length <= 63) {
    return candidate;
  }

  if (candidate.length > 63) {
    const hash = crypto.createHash("sha256").update(candidate).digest("hex").slice(0, 6);
    const trimmed = candidate.slice(0, 56).replace(/-+$/g, "");
    return `${trimmed}-${hash}`;
  }

  return `${candidate}-org`.slice(0, 63);
}

/**
 * Validates a custom Cloudflare R2 bucket name.
 */
export function validateR2BucketName(name: string): { valid: boolean; error?: string } {
  const trimmed = String(name || "").trim();
  if (trimmed.length < 3 || trimmed.length > 63) {
    return { valid: false, error: "R2 bucket name must be between 3 and 63 characters." };
  }
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(trimmed)) {
    return {
      valid: false,
      error: "R2 bucket name must contain only lowercase letters, numbers, and hyphens (cannot start or end with a hyphen).",
    };
  }
  if (trimmed.includes("--")) {
    return { valid: false, error: "R2 bucket name cannot contain consecutive hyphens." };
  }
  return { valid: true };
}

/**
 * Builds an organization's dedicated prefix inside the master bucket (used in dedicated_prefix mode).
 */
export function buildDedicatedOrgPrefix(orgSlugOrId: string): string {
  const cleanSlug = String(orgSlugOrId || "org")
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "org";
  return `organizations/${cleanSlug}/`;
}

function maskAccessKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••••${key.slice(-4)}`;
}

export class R2TenantStorageService {
  private static providerCache = new Map<
    string,
    { provider: R2StorageProvider; fingerprint: string; createdAt: number }
  >();
  private static readonly CACHE_TTL_MS = 30_000;

  public static invalidateCache(tenantId?: string | null): void {
    if (tenantId === undefined) {
      this.providerCache.clear();
      return;
    }
    this.providerCache.delete(tenantId ? `TENANT:${tenantId}` : "PLATFORM");
  }

  /**
   * Resolves the Super Admin master Cloudflare R2 configuration from SettingsService + env fallback.
   */
  public static async getPlatformR2Config(
    options: { includeSecrets?: boolean } = {}
  ): Promise<PlatformR2Config> {
    let values: Record<string, any> = {};
    try {
      const group = await SettingsService.getGroup("PLATFORM", null, "storage", {
        decryptSecrets: true,
      });
      values = group?.values || {};
    } catch (err: any) {
      console.warn("[R2TenantStorageService] Failed reading PLATFORM storage settings:", err?.message);
    }

    const envProvider = String(process.env.STORAGE_PROVIDER || "").trim().toLowerCase();
    const dbProvider = String(values["storage.provider"] || "").trim().toLowerCase();
    const provider = dbProvider || envProvider || "r2";

    const accountId =
      String(values["storage.r2_account_id"] || "").trim() ||
      String(process.env.R2_ACCOUNT_ID || "").trim() ||
      DEFAULT_R2_CONFIG.accountId;

    const masterBucket =
      String(values["storage.s3_bucket"] || "").trim() ||
      String(process.env.R2_BUCKET_NAME || "").trim() ||
      DEFAULT_R2_CONFIG.masterBucket;

    const location = (
      String(values["storage.r2_location"] || "").trim() ||
      String(values["storage.s3_region"] || "").trim() ||
      String(process.env.R2_LOCATION || "").trim() ||
      DEFAULT_R2_CONFIG.location
    ).toUpperCase();

    const rawEndpoint =
      String(values["storage.s3_endpoint"] || "").trim() ||
      String(process.env.R2_ENDPOINT || "").trim() ||
      DEFAULT_R2_CONFIG.s3Endpoint;
    const s3Endpoint = normalizeR2S3Endpoint(rawEndpoint, accountId);

    const catalogUrl =
      String(values["storage.r2_catalog_url"] || "").trim() ||
      String(process.env.R2_CATALOG_URL || "").trim() ||
      (accountId ? `https://catalog.cloudflarestorage.com/${accountId}/${masterBucket}` : "");

    const warehouseName =
      String(values["storage.r2_warehouse_name"] || "").trim() ||
      String(process.env.R2_WAREHOUSE_NAME || "").trim() ||
      (accountId ? `${accountId}_${masterBucket}` : "");

    const publicUrl =
      String(values["storage.r2_public_url"] || "").trim() ||
      String(process.env.R2_PUBLIC_URL || "").trim() ||
      "";

    const bucketPrefix =
      String(values["storage.r2_bucket_prefix"] || "").trim() || masterBucket || DEFAULT_R2_CONFIG.bucketPrefix;

    const rawIso =
      String(values["storage.r2_isolation_mode"] || "").trim() ||
      String(process.env.R2_ISOLATION_MODE || "").trim() ||
      DEFAULT_R2_CONFIG.isolationMode;
    const defaultIsolationMode: R2IsolationMode =
      rawIso === "dedicated_prefix" ? "dedicated_prefix" : "dedicated_bucket";

    const autoProvisionOnTenantCreate =
      values["storage.r2_auto_provision"] !== undefined && values["storage.r2_auto_provision"] !== null
        ? Boolean(values["storage.r2_auto_provision"])
        : DEFAULT_R2_CONFIG.autoProvisionOnTenantCreate;

    // Credentials resolution: DB first, env fallback
    const dbAccessKey = String(values["storage.s3_access_key"] || "").trim();
    const dbSecretKey =
      typeof values["storage.s3_secret_key"] === "string"
        ? values["storage.s3_secret_key"].trim()
        : "";
    const dbCfToken =
      typeof values["storage.r2_cf_api_token"] === "string"
        ? values["storage.r2_cf_api_token"].trim()
        : "";

    const envAccessKey = String(process.env.R2_ACCESS_KEY_ID || process.env.STORAGE_S3_ACCESS_KEY || "").trim();
    const envSecretKey = String(process.env.R2_SECRET_ACCESS_KEY || process.env.STORAGE_S3_SECRET_KEY || "").trim();
    const envCfToken = String(process.env.CLOUDFLARE_API_TOKEN || "").trim();

    const accessKeyId = dbAccessKey || envAccessKey;
    const secretAccessKey = dbSecretKey || envSecretKey;
    const cfApiToken = dbCfToken || envCfToken;

    const hasCredentials = Boolean(accessKeyId && secretAccessKey);
    const credentialSource: "database" | "env" | "none" =
      dbAccessKey && dbSecretKey
        ? "database"
        : envAccessKey && envSecretKey
        ? "env"
        : "none";

    const isActive = provider === "r2";

    const config: PlatformR2Config = {
      provider,
      isActive,
      accountId,
      masterBucket,
      location,
      s3Endpoint,
      masterBucketS3Url: s3Endpoint ? `${s3Endpoint}/${masterBucket}` : "",
      catalogUrl,
      warehouseName,
      publicUrl,
      bucketPrefix,
      defaultIsolationMode,
      autoProvisionOnTenantCreate,
      hasCredentials,
      credentialSource,
      accessKeyPreview: maskAccessKey(accessKeyId),
      hasCfApiToken: Boolean(cfApiToken),
    };

    if (options.includeSecrets) {
      config.accessKeyId = accessKeyId;
      config.secretAccessKey = secretAccessKey;
      config.cfApiToken = cfApiToken;
    }

    return config;
  }

  /**
   * Saves the Super Admin master Cloudflare R2 configuration securely in SettingsService.
   */
  public static async savePlatformR2Config(
    input: {
      isActive?: boolean;
      accountId?: string;
      masterBucket?: string;
      location?: string;
      s3Endpoint?: string;
      catalogUrl?: string;
      warehouseName?: string;
      publicUrl?: string;
      bucketPrefix?: string;
      defaultIsolationMode?: R2IsolationMode;
      autoProvisionOnTenantCreate?: boolean;
      accessKeyId?: string;
      secretAccessKey?: string;
      cfApiToken?: string;
    },
    context: { userId?: string; ipAddress?: string; userAgent?: string } = {}
  ): Promise<PlatformR2Config> {
    const current = await this.getPlatformR2Config({ includeSecrets: false });

    const accountId = (input.accountId ?? current.accountId).trim() || DEFAULT_R2_CONFIG.accountId;
    const masterBucket = (input.masterBucket ?? current.masterBucket).trim().toLowerCase() || DEFAULT_R2_CONFIG.masterBucket;
    const bucketVal = validateR2BucketName(masterBucket);
    if (!bucketVal.valid) {
      throw new Error(`Invalid master bucket name: ${bucketVal.error}`);
    }

    const location = (input.location ?? current.location).trim().toUpperCase() || "APAC";
    const s3Endpoint = normalizeR2S3Endpoint(input.s3Endpoint ?? current.s3Endpoint, accountId);
    const catalogUrl =
      (input.catalogUrl ?? current.catalogUrl).trim() ||
      `https://catalog.cloudflarestorage.com/${accountId}/${masterBucket}`;
    const warehouseName =
      (input.warehouseName ?? current.warehouseName).trim() || `${accountId}_${masterBucket}`;
    const bucketPrefix =
      (input.bucketPrefix ?? current.bucketPrefix).trim().toLowerCase() || masterBucket;
    const defaultIsolationMode: R2IsolationMode =
      input.defaultIsolationMode === "dedicated_prefix" ? "dedicated_prefix" : "dedicated_bucket";

    const payload: Record<string, any> = {
      "storage.provider": input.isActive === false ? "local" : "r2",
      "storage.r2_account_id": accountId,
      "storage.s3_bucket": masterBucket,
      "storage.s3_region": location,
      "storage.r2_location": location,
      "storage.s3_endpoint": s3Endpoint,
      "storage.r2_catalog_url": catalogUrl,
      "storage.r2_warehouse_name": warehouseName,
      "storage.r2_public_url": (input.publicUrl ?? current.publicUrl).trim(),
      "storage.r2_bucket_prefix": bucketPrefix,
      "storage.r2_isolation_mode": defaultIsolationMode,
      "storage.r2_auto_provision":
        input.autoProvisionOnTenantCreate !== undefined
          ? Boolean(input.autoProvisionOnTenantCreate)
          : current.autoProvisionOnTenantCreate,
    };

    if (input.accessKeyId !== undefined && input.accessKeyId.trim() && !input.accessKeyId.includes("••••")) {
      payload["storage.s3_access_key"] = input.accessKeyId.trim();
    }
    if (input.secretAccessKey !== undefined && input.secretAccessKey.trim() && input.secretAccessKey !== "***") {
      payload["storage.s3_secret_key"] = input.secretAccessKey.trim();
    }
    if (input.cfApiToken !== undefined && input.cfApiToken.trim() && input.cfApiToken !== "***") {
      payload["storage.r2_cf_api_token"] = input.cfApiToken.trim();
    }

    await SettingsService.setGroup("PLATFORM", null, "storage", payload, context);
    this.invalidateCache();

    return await this.getPlatformR2Config({ includeSecrets: false });
  }

  /**
   * Tests live Cloudflare R2 connectivity for the Super Admin master bucket.
   */
  public static async testPlatformR2Connection(): Promise<{
    ok: boolean;
    status: "connected" | "missing_credentials" | "bucket_not_found" | "access_denied" | "error";
    latencyMs: number;
    masterBucket: string;
    s3Endpoint: string;
    location: string;
    discoveredBuckets: Array<{ name: string; creationDate: string | null }>;
    canListBuckets: boolean;
    message: string;
    error?: string;
  }> {
    const start = Date.now();
    const cfg = await this.getPlatformR2Config({ includeSecrets: true });

    if (!cfg.hasCredentials || !cfg.accessKeyId || !cfg.secretAccessKey) {
      return {
        ok: false,
        status: "missing_credentials",
        latencyMs: Date.now() - start,
        masterBucket: cfg.masterBucket,
        s3Endpoint: cfg.s3Endpoint,
        location: cfg.location,
        discoveredBuckets: [],
        canListBuckets: false,
        message:
          "Cloudflare R2 Master Bucket metadata is configured, but R2 Access Key ID and Secret Access Key are required to connect live.",
        error: "Missing R2 S3 API Access Key ID / Secret Access Key.",
      };
    }

    const provider = new R2StorageProvider({
      accountId: cfg.accountId,
      endpoint: cfg.s3Endpoint,
      bucketName: cfg.masterBucket,
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      location: cfg.location,
      publicUrl: cfg.publicUrl,
      cfApiToken: cfg.cfApiToken,
    });

    const head = await provider.headBucket(cfg.masterBucket);
    let discoveredBuckets: Array<{ name: string; creationDate: string | null }> = [];
    let canListBuckets = false;
    try {
      discoveredBuckets = await provider.listBuckets();
      canListBuckets = true;
    } catch {
      canListBuckets = false;
    }

    const latencyMs = Date.now() - start;

    if (head.exists && head.accessible) {
      return {
        ok: true,
        status: "connected",
        latencyMs,
        masterBucket: cfg.masterBucket,
        s3Endpoint: cfg.s3Endpoint,
        location: cfg.location,
        discoveredBuckets,
        canListBuckets,
        message: `Connected to Cloudflare R2 bucket "${cfg.masterBucket}" (${cfg.location}) in ${latencyMs}ms.${
          canListBuckets ? ` Discovered ${discoveredBuckets.length} bucket(s) on account.` : ""
        }`,
      };
    }

    if (head.statusCode === 404) {
      return {
        ok: false,
        status: "bucket_not_found",
        latencyMs,
        masterBucket: cfg.masterBucket,
        s3Endpoint: cfg.s3Endpoint,
        location: cfg.location,
        discoveredBuckets,
        canListBuckets,
        message: `Bucket "${cfg.masterBucket}" was not found at ${cfg.s3Endpoint}.`,
        error: head.error,
      };
    }

    return {
      ok: false,
      status: head.statusCode === 403 ? "access_denied" : "error",
      latencyMs,
      masterBucket: cfg.masterBucket,
      s3Endpoint: cfg.s3Endpoint,
      location: cfg.location,
      discoveredBuckets,
      canListBuckets,
      message: `Cloudflare R2 connection failed for "${cfg.masterBucket}": ${head.error || "Unknown error"}`,
      error: head.error,
    };
  }

  /**
   * Resolves an organization's dedicated Cloudflare R2 storage assignment.
   * Safe for tenant UI consumption (never includes secrets).
   */
  public static async getTenantR2Assignment(tenantId: string): Promise<TenantR2Assignment> {
    const [tenant, platformCfg, tenantGroup] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, name: true, slug: true },
      }),
      this.getPlatformR2Config({ includeSecrets: false }),
      SettingsService.getGroup("TENANT", tenantId, "storage", { decryptSecrets: false }).catch(
        () => null
      ),
    ]);

    if (!tenant) {
      throw new Error(`Organization "${tenantId}" not found.`);
    }

    const overrides = tenantGroup?.overrides || {};
    const vals = tenantGroup?.values || {};

    const hasCustomMode = Boolean(overrides["storage.r2_isolation_mode"]);
    const isolationMode: R2IsolationMode = hasCustomMode
      ? vals["storage.r2_isolation_mode"] === "dedicated_prefix"
        ? "dedicated_prefix"
        : "dedicated_bucket"
      : platformCfg.defaultIsolationMode;

    const hasCustomBucket = Boolean(overrides["storage.s3_bucket"] && vals["storage.s3_bucket"]);
    const bucketName =
      isolationMode === "dedicated_prefix"
        ? platformCfg.masterBucket
        : hasCustomBucket
        ? String(vals["storage.s3_bucket"]).trim().toLowerCase()
        : buildDedicatedBucketName(tenant.slug || tenant.id, platformCfg.bucketPrefix);

    const hasCustomPrefix = Boolean(overrides["storage.r2_key_prefix"]);
    const keyPrefix =
      isolationMode === "dedicated_prefix"
        ? normalizeKeyPrefix(
            hasCustomPrefix ? vals["storage.r2_key_prefix"] : buildDedicatedOrgPrefix(tenant.slug || tenant.id)
          )
        : normalizeKeyPrefix(hasCustomPrefix ? vals["storage.r2_key_prefix"] : "");

    const location = (
      (overrides["storage.r2_location"] ? String(vals["storage.r2_location"] || "") : "") ||
      platformCfg.location ||
      "APAC"
    ).toUpperCase();

    const meta =
      overrides["storage.r2_provision_meta"] && typeof vals["storage.r2_provision_meta"] === "object"
        ? vals["storage.r2_provision_meta"]
        : null;

    const storedStatus = overrides["storage.r2_provision_status"]
      ? String(vals["storage.r2_provision_status"])
      : null;

    let provisionStatus: R2ProvisionStatus = "assigned_pending_credentials";
    if (
      storedStatus === "provisioned" ||
      storedStatus === "assigned_pending_credentials" ||
      storedStatus === "pending_remote_create" ||
      storedStatus === "error"
    ) {
      provisionStatus = storedStatus;
    } else if (platformCfg.hasCredentials) {
      provisionStatus = "pending_remote_create";
    }

    return {
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      provider: "r2",
      isR2Active: platformCfg.isActive,
      hasCredentials: platformCfg.hasCredentials,
      accountId: platformCfg.accountId,
      location,
      masterBucket: platformCfg.masterBucket,
      bucketName,
      isolationMode,
      keyPrefix,
      s3Endpoint: platformCfg.s3Endpoint,
      bucketS3Url: platformCfg.s3Endpoint ? `${platformCfg.s3Endpoint}/${bucketName}` : "",
      catalogUrl: `https://catalog.cloudflarestorage.com/${platformCfg.accountId}/${bucketName}`,
      warehouseName: `${platformCfg.accountId}_${bucketName}`,
      provisionStatus,
      hasCustomOverride: hasCustomBucket || hasCustomMode,
      lastVerifiedAt: meta?.lastVerifiedAt || null,
      provisionedAt: meta?.provisionedAt || null,
      lastError: meta?.lastError || null,
      provisionMethod: meta?.provisionMethod || null,
    };
  }

  /**
   * Lists dedicated R2 assignments for all organizations (Super Admin fleet view).
   */
  public static async listAllTenantR2Assignments(): Promise<TenantR2Assignment[]> {
    const tenants = await prisma.tenant.findMany({
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    return await Promise.all(tenants.map((t) => this.getTenantR2Assignment(t.id)));
  }

  /**
   * Assigns and (when credentials are configured) provisions a dedicated Cloudflare R2 bucket
   * for a single organization.
   */
  public static async provisionTenantDedicatedBucket(
    tenantId: string,
    options: {
      bucketName?: string;
      isolationMode?: R2IsolationMode;
      location?: string;
      createRemoteBucket?: boolean;
      actorId?: string;
    } = {}
  ): Promise<{
    assignment: TenantR2Assignment;
    remoteCreated: boolean;
    remoteExisted: boolean;
    remoteVerified: boolean;
    message: string;
  }> {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, slug: true },
    });
    if (!tenant) {
      throw new Error(`Organization "${tenantId}" not found.`);
    }

    const platformCfg = await this.getPlatformR2Config({ includeSecrets: true });
    const existing = await this.getTenantR2Assignment(tenantId);

    const isolationMode: R2IsolationMode =
      options.isolationMode || existing.isolationMode || platformCfg.defaultIsolationMode;
    const location = (options.location || existing.location || platformCfg.location || "APAC").toUpperCase();

    let targetBucket: string;
    let targetPrefix = "";

    if (isolationMode === "dedicated_prefix") {
      targetBucket = platformCfg.masterBucket;
      targetPrefix = buildDedicatedOrgPrefix(tenant.slug || tenant.id);
    } else {
      targetBucket = (
        options.bucketName ||
        (existing.hasCustomOverride ? existing.bucketName : "") ||
        buildDedicatedBucketName(tenant.slug || tenant.id, platformCfg.bucketPrefix)
      )
        .trim()
        .toLowerCase();

      const valid = validateR2BucketName(targetBucket);
      if (!valid.valid) {
        throw new Error(`Invalid dedicated R2 bucket name "${targetBucket}": ${valid.error}`);
      }
    }

    let provisionStatus: R2ProvisionStatus = "assigned_pending_credentials";
    let remoteCreated = false;
    let remoteExisted = false;
    let remoteVerified = false;
    let provisionMethod: string | null = null;
    let lastError: string | null = null;
    let message = `Assigned dedicated R2 bucket "${targetBucket}" (${location}) to ${tenant.name}.`;

    const shouldAttemptRemote = options.createRemoteBucket !== false;

    if (shouldAttemptRemote && platformCfg.hasCredentials && platformCfg.accessKeyId && platformCfg.secretAccessKey) {
      const provider = new R2StorageProvider({
        accountId: platformCfg.accountId,
        endpoint: platformCfg.s3Endpoint,
        bucketName: targetBucket,
        accessKeyId: platformCfg.accessKeyId,
        secretAccessKey: platformCfg.secretAccessKey,
        location,
        keyPrefix: targetPrefix,
        publicUrl: platformCfg.publicUrl,
        cfApiToken: platformCfg.cfApiToken,
      });

      if (isolationMode === "dedicated_prefix") {
        const head = await provider.headBucket(targetBucket);
        if (head.exists && head.accessible) {
          remoteExisted = true;
          remoteVerified = true;
          provisionStatus = "provisioned";
          provisionMethod = "head_prefix";
          message = `Verified dedicated R2 namespace "${targetBucket}/${targetPrefix}" for ${tenant.name}.`;
        } else {
          provisionStatus = "error";
          lastError = head.error || `Master bucket "${targetBucket}" is not accessible.`;
          message = `Assigned namespace "${targetBucket}/${targetPrefix}", but verification failed: ${lastError}`;
        }
      } else {
        const ensured = await provider.ensureBucket(targetBucket, location);
        remoteCreated = ensured.created;
        remoteExisted = ensured.existed;
        remoteVerified = ensured.verified;
        provisionMethod = ensured.method;

        if (ensured.verified) {
          provisionStatus = "provisioned";
          message = ensured.created
            ? `Created & verified dedicated Cloudflare R2 bucket "${targetBucket}" (${location}) for ${tenant.name}.`
            : `Bound & verified existing Cloudflare R2 bucket "${targetBucket}" (${location}) for ${tenant.name}.`;
        } else {
          provisionStatus = "error";
          lastError = ensured.error || "Failed to create or verify dedicated bucket in Cloudflare R2.";
          message = `Assigned "${targetBucket}" to ${tenant.name}, but remote R2 provisioning failed: ${lastError}`;
        }
      }
    } else if (!platformCfg.hasCredentials) {
      provisionStatus = "assigned_pending_credentials";
      message = `Assigned dedicated R2 bucket "${targetBucket}" (${location}) to ${tenant.name}. Add R2 API credentials in Super Admin Storage to create & verify the bucket live on Cloudflare R2.`;
    } else {
      provisionStatus = "pending_remote_create";
    }

    const nowIso = new Date().toISOString();
    const tenantPayload: Record<string, any> = {
      "storage.provider": "r2",
      "storage.s3_bucket": targetBucket,
      "storage.s3_region": location,
      "storage.r2_location": location,
      "storage.r2_isolation_mode": isolationMode,
      "storage.r2_key_prefix": targetPrefix || "__NONE__",
      "storage.r2_provision_status": provisionStatus,
      "storage.r2_provision_meta": {
        bucketName: targetBucket,
        isolationMode,
        location,
        provisionMethod,
        provisionedAt: remoteVerified ? existing.provisionedAt || nowIso : existing.provisionedAt,
        lastVerifiedAt: remoteVerified ? nowIso : existing.lastVerifiedAt,
        lastError,
        updatedAt: nowIso,
      },
    };

    // Note: SettingsService removes TENANT overrides when value === "", so store "" only when removing;
    // for dedicated_bucket mode we omit key_prefix override or clear it safely.
    if (tenantPayload["storage.r2_key_prefix"] === "__NONE__") {
      tenantPayload["storage.r2_key_prefix"] = "";
    }

    await SettingsService.setGroup("TENANT", tenantId, "storage", tenantPayload, {
      userId: options.actorId || "system",
    });

    this.invalidateCache(tenantId);

    const assignment = await this.getTenantR2Assignment(tenantId);
    return {
      assignment,
      remoteCreated,
      remoteExisted,
      remoteVerified,
      message,
    };
  }

  /**
   * Provisions dedicated R2 buckets for every existing organization in the platform.
   */
  public static async provisionAllTenantsDedicatedBuckets(
    options: { actorId?: string; createRemoteBucket?: boolean } = {}
  ): Promise<{
    total: number;
    provisionedCount: number;
    pendingCredentialsCount: number;
    errorCount: number;
    results: Array<{
      tenantId: string;
      tenantName: string;
      bucketName: string;
      isolationMode: R2IsolationMode;
      status: R2ProvisionStatus;
      remoteCreated: boolean;
      message: string;
    }>;
  }> {
    const tenants = await prisma.tenant.findMany({
      select: { id: true, name: true, slug: true },
      orderBy: { createdAt: "asc" },
    });

    const results: Array<{
      tenantId: string;
      tenantName: string;
      bucketName: string;
      isolationMode: R2IsolationMode;
      status: R2ProvisionStatus;
      remoteCreated: boolean;
      message: string;
    }> = [];

    let provisionedCount = 0;
    let pendingCredentialsCount = 0;
    let errorCount = 0;

    for (const t of tenants) {
      try {
        const res = await this.provisionTenantDedicatedBucket(t.id, {
          actorId: options.actorId,
          createRemoteBucket: options.createRemoteBucket,
        });
        if (res.assignment.provisionStatus === "provisioned") provisionedCount++;
        else if (res.assignment.provisionStatus === "assigned_pending_credentials")
          pendingCredentialsCount++;
        else errorCount++;

        results.push({
          tenantId: t.id,
          tenantName: t.name,
          bucketName: res.assignment.bucketName,
          isolationMode: res.assignment.isolationMode,
          status: res.assignment.provisionStatus,
          remoteCreated: res.remoteCreated,
          message: res.message,
        });
      } catch (err: any) {
        errorCount++;
        results.push({
          tenantId: t.id,
          tenantName: t.name,
          bucketName: buildDedicatedBucketName(t.slug || t.id),
          isolationMode: "dedicated_bucket",
          status: "error",
          remoteCreated: false,
          message: err?.message || "Provisioning failed",
        });
      }
    }

    return {
      total: tenants.length,
      provisionedCount,
      pendingCredentialsCount,
      errorCount,
      results,
    };
  }

  /**
   * Auto-provisioning hook called safely whenever a new organization is created.
   * Never throws to avoid blocking tenant onboarding if R2 credentials are not yet entered.
   */
  public static async autoProvisionOnTenantCreate(
    tenantId: string,
    actorId?: string
  ): Promise<TenantR2Assignment | null> {
    try {
      const platform = await this.getPlatformR2Config({ includeSecrets: false });
      if (!platform.autoProvisionOnTenantCreate) {
        return null;
      }
      const result = await this.provisionTenantDedicatedBucket(tenantId, {
        actorId: actorId || "system",
        createRemoteBucket: platform.hasCredentials,
      });
      return result.assignment;
    } catch (err: any) {
      console.warn(
        `[R2TenantStorageService] Auto-provisioning dedicated R2 bucket skipped for tenant ${tenantId}:`,
        err?.message
      );
      return null;
    }
  }

  /**
   * Resolves a live R2StorageProvider strictly bound to either:
   * - Super Admin master bucket (`masterhrms`) when tenantId is null
   * - Organization's dedicated R2 bucket (or dedicated org prefix) when tenantId is set
   *
   * Returns null if R2 is disabled or credentials are not configured yet (allowing safe fallback).
   */
  public static async getProviderForScope(
    tenantId: string | null
  ): Promise<R2StorageProvider | null> {
    const platformCfg = await this.getPlatformR2Config({ includeSecrets: true });
    if (!platformCfg.isActive || !platformCfg.hasCredentials || !platformCfg.accessKeyId || !platformCfg.secretAccessKey) {
      return null;
    }

    const cacheKey = tenantId ? `TENANT:${tenantId}` : "PLATFORM";
    let bucketName = platformCfg.masterBucket;
    let keyPrefix = "";
    let location = platformCfg.location;

    if (tenantId) {
      try {
        const assignment = await this.getTenantR2Assignment(tenantId);
        bucketName = assignment.bucketName;
        keyPrefix = assignment.keyPrefix;
        location = assignment.location;
      } catch {
        // Fallback to strict tenant prefix inside master bucket if tenant record lookup fails
        bucketName = platformCfg.masterBucket;
        keyPrefix = buildDedicatedOrgPrefix(tenantId);
      }
    }

    const fingerprint = `${platformCfg.s3Endpoint}|${bucketName}|${keyPrefix}|${platformCfg.accessKeyId}`;
    const cached = this.providerCache.get(cacheKey);
    if (
      cached &&
      cached.fingerprint === fingerprint &&
      Date.now() - cached.createdAt < this.CACHE_TTL_MS
    ) {
      return cached.provider;
    }

    const provider = new R2StorageProvider({
      accountId: platformCfg.accountId,
      endpoint: platformCfg.s3Endpoint,
      bucketName,
      accessKeyId: platformCfg.accessKeyId,
      secretAccessKey: platformCfg.secretAccessKey,
      location,
      keyPrefix,
      publicUrl: platformCfg.publicUrl,
      cfApiToken: platformCfg.cfApiToken,
    });

    this.providerCache.set(cacheKey, {
      provider,
      fingerprint,
      createdAt: Date.now(),
    });
    return provider;
  }

  /**
   * Lists objects inside either Super Admin's master R2 bucket (tenantId=null)
   * or an organization's strictly isolated dedicated R2 bucket (tenantId=<id>).
   */
  public static async listObjectsForScope(
    tenantId: string | null,
    options: {
      prefix?: string;
      search?: string;
      maxKeys?: number;
      continuationToken?: string;
    } = {}
  ): Promise<{
    mode: "live_r2" | "pending_credentials" | "r2_error";
    bucketName: string;
    location: string;
    s3BucketUrl: string;
    isolationMode: R2IsolationMode;
    keyPrefix: string;
    prefix: string;
    folders: StorageObjectListResult["folders"];
    objects: Array<
      StorageObjectListResult["objects"][number] & {
        source: "r2" | "database_pending_sync";
        fileId?: string;
        mimeType?: string;
      }
    >;
    totalObjects: number;
    totalBytes: number;
    isTruncated: boolean;
    nextContinuationToken: string | null;
    warning?: string;
  }> {
    const platformCfg = await this.getPlatformR2Config({ includeSecrets: false });
    const assignment = tenantId ? await this.getTenantR2Assignment(tenantId) : null;

    const bucketName = assignment ? assignment.bucketName : platformCfg.masterBucket;
    const location = assignment ? assignment.location : platformCfg.location;
    const s3BucketUrl = assignment ? assignment.bucketS3Url : platformCfg.masterBucketS3Url;
    const isolationMode: R2IsolationMode = assignment ? assignment.isolationMode : "dedicated_bucket";
    const keyPrefix = assignment ? assignment.keyPrefix : "";

    const provider = await this.getProviderForScope(tenantId);

    if (!provider) {
      // Credentials not configured yet — return tracked workspace files ready for R2 sync
      const dbFiles = await prisma.mediaFile.findMany({
        where: {
          tenantId: tenantId || null,
          isFolder: false,
          deletedAt: null,
          ...(options.search
            ? { fileName: { contains: String(options.search), mode: "insensitive" } }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: Math.min(100, Number(options.maxKeys) || 50),
        select: {
          id: true,
          fileName: true,
          filePath: true,
          fileSize: true,
          mimeType: true,
          storageDisk: true,
          createdAt: true,
        },
      });

      const mapped = dbFiles.map((f) => ({
        key: `${keyPrefix}${f.filePath || f.fileName}`,
        relativeKey: f.filePath || f.fileName,
        name: f.fileName,
        sizeBytes: Number(f.fileSize || 0),
        lastModified: f.createdAt ? f.createdAt.toISOString() : null,
        etag: null,
        isFolder: false,
        source: "database_pending_sync" as const,
        fileId: f.id,
        mimeType: f.mimeType || "application/octet-stream",
      }));

      return {
        mode: "pending_credentials",
        bucketName,
        location,
        s3BucketUrl,
        isolationMode,
        keyPrefix,
        prefix: options.prefix || "",
        folders: [],
        objects: mapped,
        totalObjects: mapped.length,
        totalBytes: mapped.reduce((acc, item) => acc + item.sizeBytes, 0),
        isTruncated: false,
        nextContinuationToken: null,
        warning:
          "Cloudflare R2 S3 credentials are not configured yet. Showing tracked workspace objects queued for this dedicated bucket.",
      };
    }

    try {
      const listed = await provider.listObjects(options);
      return {
        mode: "live_r2",
        bucketName: listed.bucketName,
        location,
        s3BucketUrl,
        isolationMode,
        keyPrefix,
        prefix: listed.prefix,
        folders: listed.folders,
        objects: listed.objects.map((o) => ({ ...o, source: "r2" as const })),
        totalObjects: listed.totalObjects,
        totalBytes: listed.totalBytes,
        isTruncated: listed.isTruncated,
        nextContinuationToken: listed.nextContinuationToken || null,
      };
    } catch (err: any) {
      return {
        mode: "r2_error",
        bucketName,
        location,
        s3BucketUrl,
        isolationMode,
        keyPrefix,
        prefix: options.prefix || "",
        folders: [],
        objects: [],
        totalObjects: 0,
        totalBytes: 0,
        isTruncated: false,
        nextContinuationToken: null,
        warning: err?.message || "Failed to list objects from Cloudflare R2 bucket.",
      };
    }
  }

  /**
   * Generates a signed preview or download URL for an object inside the scoped R2 bucket.
   */
  public static async getSignedObjectUrlForScope(
    tenantId: string | null,
    key: string,
    mode: "preview" | "download" = "download",
    expiresInSeconds: number = 300
  ): Promise<{ url: string; bucketName: string; key: string; expiresInSeconds: number }> {
    const provider = await this.getProviderForScope(tenantId);
    if (!provider) {
      throw new Error("Cloudflare R2 credentials are not configured.");
    }
    const resolvedKey = provider.resolveObjectKey(key);
    const fileName = resolvedKey.split("/").pop() || "download";
    const url =
      mode === "preview"
        ? await provider.getSignedPreviewUrl(resolvedKey, undefined, expiresInSeconds)
        : await provider.getSignedDownloadUrl(resolvedKey, fileName, expiresInSeconds);

    return {
      url,
      bucketName: provider.bucketName,
      key: resolvedKey,
      expiresInSeconds,
    };
  }

  /**
   * Verifies live connectivity for an organization's dedicated R2 bucket.
   */
  public static async verifyTenantBucket(tenantId: string): Promise<{
    ok: boolean;
    bucketName: string;
    location: string;
    isolationMode: R2IsolationMode;
    status: R2ProvisionStatus;
    latencyMs: number;
    message: string;
  }> {
    const start = Date.now();
    const assignment = await this.getTenantR2Assignment(tenantId);
    const provider = await this.getProviderForScope(tenantId);

    if (!provider) {
      return {
        ok: false,
        bucketName: assignment.bucketName,
        location: assignment.location,
        isolationMode: assignment.isolationMode,
        status: "assigned_pending_credentials",
        latencyMs: Date.now() - start,
        message: `Dedicated bucket "${assignment.bucketName}" is assigned to ${assignment.tenantName}, awaiting platform R2 S3 credentials.`,
      };
    }

    const head = await provider.headBucket(assignment.bucketName);
    const latencyMs = Date.now() - start;

    if (head.exists && head.accessible) {
      await SettingsService.setGroup(
        "TENANT",
        tenantId,
        "storage",
        {
          "storage.r2_provision_status": "provisioned",
          "storage.r2_provision_meta": {
            bucketName: assignment.bucketName,
            isolationMode: assignment.isolationMode,
            location: assignment.location,
            provisionedAt: assignment.provisionedAt || new Date().toISOString(),
            lastVerifiedAt: new Date().toISOString(),
            lastError: null,
            provisionMethod: assignment.provisionMethod || "head",
          },
        },
        { userId: "system" }
      ).catch(() => null);

      return {
        ok: true,
        bucketName: assignment.bucketName,
        location: assignment.location,
        isolationMode: assignment.isolationMode,
        status: "provisioned",
        latencyMs,
        message: `Dedicated Cloudflare R2 bucket "${assignment.bucketName}" (${assignment.location}) verified in ${latencyMs}ms.`,
      };
    }

    return {
      ok: false,
      bucketName: assignment.bucketName,
      location: assignment.location,
      isolationMode: assignment.isolationMode,
      status: head.statusCode === 404 ? "pending_remote_create" : "error",
      latencyMs,
      message:
        head.statusCode === 404
          ? `Dedicated bucket "${assignment.bucketName}" has not been created on Cloudflare R2 yet. Ask Super Admin to provision it.`
          : `Bucket verification failed: ${head.error || "Access denied"}`,
    };
  }
}
