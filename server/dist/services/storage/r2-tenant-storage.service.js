"use strict";
/**
 * MASTERHRMS — Cloudflare R2 Master & Dedicated Per-Organization Storage Service
 *
 * Governs:
 * 1. Super Admin master Cloudflare R2 configuration (`masterhrms`, APAC, S3 API, Catalog URL, Warehouse)
 * 2. Dedicated R2 bucket assignment & remote bucket provisioning per organization
 * 3. Tenant-isolated R2StorageProvider resolution & live R2 bucket explorer
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.R2TenantStorageService = exports.DEFAULT_R2_CONFIG = void 0;
exports.buildDedicatedBucketName = buildDedicatedBucketName;
exports.validateR2BucketName = validateR2BucketName;
exports.buildDedicatedOrgPrefix = buildDedicatedOrgPrefix;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const settings_service_1 = require("../settings/settings.service");
const r2_storage_provider_1 = require("./r2-storage.provider");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
exports.DEFAULT_R2_CONFIG = {
    accountId: "6ee2405f8bca6108f0ce4f9d57058214",
    masterBucket: "masterhrms",
    location: "APAC",
    s3Endpoint: "https://6ee2405f8bca6108f0ce4f9d57058214.r2.cloudflarestorage.com",
    catalogUrl: "https://catalog.cloudflarestorage.com/6ee2405f8bca6108f0ce4f9d57058214/masterhrms",
    warehouseName: "6ee2405f8bca6108f0ce4f9d57058214_masterhrms",
    bucketPrefix: "masterhrms",
    isolationMode: "dedicated_bucket",
    autoProvisionOnTenantCreate: true,
};
/**
 * Generates a deterministic, Cloudflare R2-compliant bucket name for an organization.
 * R2 bucket name rules: lowercase a-z, 0-9, hyphens only, 3-63 chars, no leading/trailing hyphens.
 */
function buildDedicatedBucketName(orgSlugOrId, bucketPrefix = exports.DEFAULT_R2_CONFIG.bucketPrefix) {
    const cleanPrefix = String(bucketPrefix || exports.DEFAULT_R2_CONFIG.bucketPrefix)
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
        const hash = crypto_1.default.createHash("sha256").update(candidate).digest("hex").slice(0, 6);
        const trimmed = candidate.slice(0, 56).replace(/-+$/g, "");
        return `${trimmed}-${hash}`;
    }
    return `${candidate}-org`.slice(0, 63);
}
/**
 * Validates a custom Cloudflare R2 bucket name.
 */
function validateR2BucketName(name) {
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
function buildDedicatedOrgPrefix(orgSlugOrId) {
    const cleanSlug = String(orgSlugOrId || "org")
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || "org";
    return `organizations/${cleanSlug}/`;
}
function maskAccessKey(key) {
    if (!key)
        return "";
    if (key.length <= 8)
        return "••••••••";
    return `${key.slice(0, 4)}••••••${key.slice(-4)}`;
}
class R2TenantStorageService {
    static providerCache = new Map();
    static CACHE_TTL_MS = 30_000;
    static invalidateCache(tenantId) {
        if (tenantId === undefined) {
            this.providerCache.clear();
            return;
        }
        this.providerCache.delete(tenantId ? `TENANT:${tenantId}` : "PLATFORM");
    }
    /**
     * Resolves the Super Admin master Cloudflare R2 configuration from SettingsService + env fallback.
     */
    static async getPlatformR2Config(options = {}) {
        let values = {};
        try {
            const group = await settings_service_1.SettingsService.getGroup("PLATFORM", null, "storage", {
                decryptSecrets: true,
            });
            values = group?.values || {};
        }
        catch (err) {
            console.warn("[R2TenantStorageService] Failed reading PLATFORM storage settings:", err?.message);
        }
        const envProvider = String(process.env.STORAGE_PROVIDER || "").trim().toLowerCase();
        const dbProvider = String(values["storage.provider"] || "").trim().toLowerCase();
        const provider = dbProvider || envProvider || "r2";
        const accountId = String(values["storage.r2_account_id"] || "").trim() ||
            String(process.env.R2_ACCOUNT_ID || "").trim() ||
            exports.DEFAULT_R2_CONFIG.accountId;
        const masterBucket = String(values["storage.s3_bucket"] || "").trim() ||
            String(process.env.R2_BUCKET_NAME || "").trim() ||
            exports.DEFAULT_R2_CONFIG.masterBucket;
        const location = (String(values["storage.r2_location"] || "").trim() ||
            String(values["storage.s3_region"] || "").trim() ||
            String(process.env.R2_LOCATION || "").trim() ||
            exports.DEFAULT_R2_CONFIG.location).toUpperCase();
        const rawEndpoint = String(values["storage.s3_endpoint"] || "").trim() ||
            String(process.env.R2_ENDPOINT || "").trim() ||
            exports.DEFAULT_R2_CONFIG.s3Endpoint;
        const s3Endpoint = (0, r2_storage_provider_1.normalizeR2S3Endpoint)(rawEndpoint, accountId);
        const catalogUrl = String(values["storage.r2_catalog_url"] || "").trim() ||
            String(process.env.R2_CATALOG_URL || "").trim() ||
            `https://catalog.cloudflarestorage.com/${accountId}/${masterBucket}`;
        const warehouseName = String(values["storage.r2_warehouse_name"] || "").trim() ||
            String(process.env.R2_WAREHOUSE_NAME || "").trim() ||
            `${accountId}_${masterBucket}`;
        const publicUrl = String(values["storage.r2_public_url"] || "").trim() ||
            String(process.env.R2_PUBLIC_URL || "").trim() ||
            "";
        const bucketPrefix = String(values["storage.r2_bucket_prefix"] || "").trim() || masterBucket || exports.DEFAULT_R2_CONFIG.bucketPrefix;
        const rawIso = String(values["storage.r2_isolation_mode"] || "").trim() ||
            String(process.env.R2_ISOLATION_MODE || "").trim() ||
            exports.DEFAULT_R2_CONFIG.isolationMode;
        const defaultIsolationMode = rawIso === "dedicated_prefix" ? "dedicated_prefix" : "dedicated_bucket";
        const autoProvisionOnTenantCreate = values["storage.r2_auto_provision"] !== undefined && values["storage.r2_auto_provision"] !== null
            ? Boolean(values["storage.r2_auto_provision"])
            : exports.DEFAULT_R2_CONFIG.autoProvisionOnTenantCreate;
        // Credentials resolution: DB first, env fallback
        const dbAccessKey = String(values["storage.s3_access_key"] || "").trim();
        const dbSecretKey = typeof values["storage.s3_secret_key"] === "string"
            ? values["storage.s3_secret_key"].trim()
            : "";
        const dbCfToken = typeof values["storage.r2_cf_api_token"] === "string"
            ? values["storage.r2_cf_api_token"].trim()
            : "";
        const envAccessKey = String(process.env.R2_ACCESS_KEY_ID || process.env.STORAGE_S3_ACCESS_KEY || "").trim();
        const envSecretKey = String(process.env.R2_SECRET_ACCESS_KEY || process.env.STORAGE_S3_SECRET_KEY || "").trim();
        const envCfToken = String(process.env.CLOUDFLARE_API_TOKEN || "").trim();
        const accessKeyId = dbAccessKey || envAccessKey;
        const secretAccessKey = dbSecretKey || envSecretKey;
        const cfApiToken = dbCfToken || envCfToken;
        const hasCredentials = Boolean(accessKeyId && secretAccessKey);
        const credentialSource = dbAccessKey && dbSecretKey
            ? "database"
            : envAccessKey && envSecretKey
                ? "env"
                : "none";
        const isActive = provider === "r2";
        const config = {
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
    static async savePlatformR2Config(input, context = {}) {
        const current = await this.getPlatformR2Config({ includeSecrets: false });
        const accountId = (input.accountId ?? current.accountId).trim() || exports.DEFAULT_R2_CONFIG.accountId;
        const masterBucket = (input.masterBucket ?? current.masterBucket).trim().toLowerCase() || exports.DEFAULT_R2_CONFIG.masterBucket;
        const bucketVal = validateR2BucketName(masterBucket);
        if (!bucketVal.valid) {
            throw new Error(`Invalid master bucket name: ${bucketVal.error}`);
        }
        const location = (input.location ?? current.location).trim().toUpperCase() || "APAC";
        const s3Endpoint = (0, r2_storage_provider_1.normalizeR2S3Endpoint)(input.s3Endpoint ?? current.s3Endpoint, accountId);
        const catalogUrl = (input.catalogUrl ?? current.catalogUrl).trim() ||
            `https://catalog.cloudflarestorage.com/${accountId}/${masterBucket}`;
        const warehouseName = (input.warehouseName ?? current.warehouseName).trim() || `${accountId}_${masterBucket}`;
        const bucketPrefix = (input.bucketPrefix ?? current.bucketPrefix).trim().toLowerCase() || masterBucket;
        const defaultIsolationMode = input.defaultIsolationMode === "dedicated_prefix" ? "dedicated_prefix" : "dedicated_bucket";
        const payload = {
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
            "storage.r2_auto_provision": input.autoProvisionOnTenantCreate !== undefined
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
        await settings_service_1.SettingsService.setGroup("PLATFORM", null, "storage", payload, context);
        this.invalidateCache();
        return await this.getPlatformR2Config({ includeSecrets: false });
    }
    /**
     * Tests live Cloudflare R2 connectivity for the Super Admin master bucket.
     */
    static async testPlatformR2Connection() {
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
                message: "Cloudflare R2 Master Bucket metadata is configured, but R2 Access Key ID and Secret Access Key are required to connect live.",
                error: "Missing R2 S3 API Access Key ID / Secret Access Key.",
            };
        }
        const provider = new r2_storage_provider_1.R2StorageProvider({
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
        let discoveredBuckets = [];
        let canListBuckets = false;
        try {
            discoveredBuckets = await provider.listBuckets();
            canListBuckets = true;
        }
        catch {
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
                message: `Connected to Cloudflare R2 bucket "${cfg.masterBucket}" (${cfg.location}) in ${latencyMs}ms.${canListBuckets ? ` Discovered ${discoveredBuckets.length} bucket(s) on account.` : ""}`,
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
    static async getTenantR2Assignment(tenantId) {
        const [tenant, platformCfg, tenantGroup] = await Promise.all([
            prisma.tenant.findUnique({
                where: { id: tenantId },
                select: { id: true, name: true, slug: true },
            }),
            this.getPlatformR2Config({ includeSecrets: false }),
            settings_service_1.SettingsService.getGroup("TENANT", tenantId, "storage", { decryptSecrets: false }).catch(() => null),
        ]);
        if (!tenant) {
            throw new Error(`Organization "${tenantId}" not found.`);
        }
        const overrides = tenantGroup?.overrides || {};
        const vals = tenantGroup?.values || {};
        const hasCustomMode = Boolean(overrides["storage.r2_isolation_mode"]);
        const isolationMode = hasCustomMode
            ? vals["storage.r2_isolation_mode"] === "dedicated_prefix"
                ? "dedicated_prefix"
                : "dedicated_bucket"
            : platformCfg.defaultIsolationMode;
        const hasCustomBucket = Boolean(overrides["storage.s3_bucket"] && vals["storage.s3_bucket"]);
        const bucketName = isolationMode === "dedicated_prefix"
            ? platformCfg.masterBucket
            : hasCustomBucket
                ? String(vals["storage.s3_bucket"]).trim().toLowerCase()
                : buildDedicatedBucketName(tenant.slug || tenant.id, platformCfg.bucketPrefix);
        const hasCustomPrefix = Boolean(overrides["storage.r2_key_prefix"]);
        const keyPrefix = isolationMode === "dedicated_prefix"
            ? (0, r2_storage_provider_1.normalizeKeyPrefix)(hasCustomPrefix ? vals["storage.r2_key_prefix"] : buildDedicatedOrgPrefix(tenant.slug || tenant.id))
            : (0, r2_storage_provider_1.normalizeKeyPrefix)(hasCustomPrefix ? vals["storage.r2_key_prefix"] : "");
        const location = ((overrides["storage.r2_location"] ? String(vals["storage.r2_location"] || "") : "") ||
            platformCfg.location ||
            "APAC").toUpperCase();
        const meta = overrides["storage.r2_provision_meta"] && typeof vals["storage.r2_provision_meta"] === "object"
            ? vals["storage.r2_provision_meta"]
            : null;
        const storedStatus = overrides["storage.r2_provision_status"]
            ? String(vals["storage.r2_provision_status"])
            : null;
        let provisionStatus = "assigned_pending_credentials";
        if (storedStatus === "provisioned" ||
            storedStatus === "assigned_pending_credentials" ||
            storedStatus === "pending_remote_create" ||
            storedStatus === "error") {
            provisionStatus = storedStatus;
        }
        else if (platformCfg.hasCredentials) {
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
    static async listAllTenantR2Assignments() {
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
    static async provisionTenantDedicatedBucket(tenantId, options = {}) {
        const tenant = await prisma.tenant.findUnique({
            where: { id: tenantId },
            select: { id: true, name: true, slug: true },
        });
        if (!tenant) {
            throw new Error(`Organization "${tenantId}" not found.`);
        }
        const platformCfg = await this.getPlatformR2Config({ includeSecrets: true });
        const existing = await this.getTenantR2Assignment(tenantId);
        const isolationMode = options.isolationMode || existing.isolationMode || platformCfg.defaultIsolationMode;
        const location = (options.location || existing.location || platformCfg.location || "APAC").toUpperCase();
        let targetBucket;
        let targetPrefix = "";
        if (isolationMode === "dedicated_prefix") {
            targetBucket = platformCfg.masterBucket;
            targetPrefix = buildDedicatedOrgPrefix(tenant.slug || tenant.id);
        }
        else {
            targetBucket = (options.bucketName ||
                (existing.hasCustomOverride ? existing.bucketName : "") ||
                buildDedicatedBucketName(tenant.slug || tenant.id, platformCfg.bucketPrefix))
                .trim()
                .toLowerCase();
            const valid = validateR2BucketName(targetBucket);
            if (!valid.valid) {
                throw new Error(`Invalid dedicated R2 bucket name "${targetBucket}": ${valid.error}`);
            }
        }
        let provisionStatus = "assigned_pending_credentials";
        let remoteCreated = false;
        let remoteExisted = false;
        let remoteVerified = false;
        let provisionMethod = null;
        let lastError = null;
        let message = `Assigned dedicated R2 bucket "${targetBucket}" (${location}) to ${tenant.name}.`;
        const shouldAttemptRemote = options.createRemoteBucket !== false;
        if (shouldAttemptRemote && platformCfg.hasCredentials && platformCfg.accessKeyId && platformCfg.secretAccessKey) {
            const provider = new r2_storage_provider_1.R2StorageProvider({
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
                }
                else {
                    provisionStatus = "error";
                    lastError = head.error || `Master bucket "${targetBucket}" is not accessible.`;
                    message = `Assigned namespace "${targetBucket}/${targetPrefix}", but verification failed: ${lastError}`;
                }
            }
            else {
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
                }
                else {
                    provisionStatus = "error";
                    lastError = ensured.error || "Failed to create or verify dedicated bucket in Cloudflare R2.";
                    message = `Assigned "${targetBucket}" to ${tenant.name}, but remote R2 provisioning failed: ${lastError}`;
                }
            }
        }
        else if (!platformCfg.hasCredentials) {
            provisionStatus = "assigned_pending_credentials";
            message = `Assigned dedicated R2 bucket "${targetBucket}" (${location}) to ${tenant.name}. Add R2 API credentials in Super Admin Storage to create & verify the bucket live on Cloudflare R2.`;
        }
        else {
            provisionStatus = "pending_remote_create";
        }
        const nowIso = new Date().toISOString();
        const tenantPayload = {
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
        await settings_service_1.SettingsService.setGroup("TENANT", tenantId, "storage", tenantPayload, {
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
    static async provisionAllTenantsDedicatedBuckets(options = {}) {
        const tenants = await prisma.tenant.findMany({
            select: { id: true, name: true, slug: true },
            orderBy: { createdAt: "asc" },
        });
        const results = [];
        let provisionedCount = 0;
        let pendingCredentialsCount = 0;
        let errorCount = 0;
        for (const t of tenants) {
            try {
                const res = await this.provisionTenantDedicatedBucket(t.id, {
                    actorId: options.actorId,
                    createRemoteBucket: options.createRemoteBucket,
                });
                if (res.assignment.provisionStatus === "provisioned")
                    provisionedCount++;
                else if (res.assignment.provisionStatus === "assigned_pending_credentials")
                    pendingCredentialsCount++;
                else
                    errorCount++;
                results.push({
                    tenantId: t.id,
                    tenantName: t.name,
                    bucketName: res.assignment.bucketName,
                    isolationMode: res.assignment.isolationMode,
                    status: res.assignment.provisionStatus,
                    remoteCreated: res.remoteCreated,
                    message: res.message,
                });
            }
            catch (err) {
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
    static async autoProvisionOnTenantCreate(tenantId, actorId) {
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
        }
        catch (err) {
            console.warn(`[R2TenantStorageService] Auto-provisioning dedicated R2 bucket skipped for tenant ${tenantId}:`, err?.message);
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
    static async getProviderForScope(tenantId) {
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
            }
            catch {
                // Fallback to strict tenant prefix inside master bucket if tenant record lookup fails
                bucketName = platformCfg.masterBucket;
                keyPrefix = buildDedicatedOrgPrefix(tenantId);
            }
        }
        const fingerprint = `${platformCfg.s3Endpoint}|${bucketName}|${keyPrefix}|${platformCfg.accessKeyId}`;
        const cached = this.providerCache.get(cacheKey);
        if (cached &&
            cached.fingerprint === fingerprint &&
            Date.now() - cached.createdAt < this.CACHE_TTL_MS) {
            return cached.provider;
        }
        const provider = new r2_storage_provider_1.R2StorageProvider({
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
    static async listObjectsForScope(tenantId, options = {}) {
        const platformCfg = await this.getPlatformR2Config({ includeSecrets: false });
        const assignment = tenantId ? await this.getTenantR2Assignment(tenantId) : null;
        const bucketName = assignment ? assignment.bucketName : platformCfg.masterBucket;
        const location = assignment ? assignment.location : platformCfg.location;
        const s3BucketUrl = assignment ? assignment.bucketS3Url : platformCfg.masterBucketS3Url;
        const isolationMode = assignment ? assignment.isolationMode : "dedicated_bucket";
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
                source: "database_pending_sync",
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
                warning: "Cloudflare R2 S3 credentials are not configured yet. Showing tracked workspace objects queued for this dedicated bucket.",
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
                objects: listed.objects.map((o) => ({ ...o, source: "r2" })),
                totalObjects: listed.totalObjects,
                totalBytes: listed.totalBytes,
                isTruncated: listed.isTruncated,
                nextContinuationToken: listed.nextContinuationToken || null,
            };
        }
        catch (err) {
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
    static async getSignedObjectUrlForScope(tenantId, key, mode = "download", expiresInSeconds = 300) {
        const provider = await this.getProviderForScope(tenantId);
        if (!provider) {
            throw new Error("Cloudflare R2 credentials are not configured.");
        }
        const resolvedKey = provider.resolveObjectKey(key);
        const fileName = resolvedKey.split("/").pop() || "download";
        const url = mode === "preview"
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
    static async verifyTenantBucket(tenantId) {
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
            await settings_service_1.SettingsService.setGroup("TENANT", tenantId, "storage", {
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
            }, { userId: "system" }).catch(() => null);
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
            message: head.statusCode === 404
                ? `Dedicated bucket "${assignment.bucketName}" has not been created on Cloudflare R2 yet. Ask Super Admin to provision it.`
                : `Bucket verification failed: ${head.error || "Access denied"}`,
        };
    }
}
exports.R2TenantStorageService = R2TenantStorageService;
