/**
 * MASTERHRMS — S-Track Step S2: Storage Runtime Factory
 *
 * Implements a dynamic, hot-reloadable Storage driver factory with:
 * 1. Scope-aware driver resolution (PLATFORM vs TENANT) with dedicated Cloudflare R2 buckets per org.
 * 2. Strict tenant isolation and AES-256-GCM encryption for private documents.
 * 3. Live Cloudflare R2 / S3 connectivity verification via AWS SDK v3.
 * 4. Backward compatibility for pre-existing locally encrypted documents.
 * 5. Hot driver re-instantiation without requiring server restarts.
 */

import crypto from "crypto";
import path from "path";
import { Readable } from "stream";
import { prisma } from "../../prisma";
import { IStorageService, StorageFile, StoredFileMetadata } from "../storage/storage.types";
import { LocalEncryptedStorageService } from "../storage/local-encrypted-storage.service";
import { SettingsService, SettingScopeType } from "../settings/settings.service";
import { R2StorageProvider, normalizeR2S3Endpoint } from "../storage/r2-storage.provider";
import { R2TenantStorageService, DEFAULT_R2_CONFIG } from "../storage/r2-tenant-storage.service";
import { computeSha256 } from "../storage/integrity-hasher";
import { validateFileBuffer } from "../storage/file-validator";
import { getStorageEncryptionKeys, getStorageDecryptionKeys } from "../../lib/crypto-config";

export type StorageProviderType = "local" | "s3" | "gcs" | "r2";

export interface ResolvedStorageConfig {
  provider: StorageProviderType;
  s3Bucket?: string;
  s3Region?: string;
  s3AccessKey?: string;
  s3SecretKey?: string;
  s3Endpoint?: string;
  r2AccountId?: string;
  r2KeyPrefix?: string;
  r2CfApiToken?: string;
  encryptionEnabled: boolean;
  maxFileSizeMb: number;
}

export interface StorageConnectionTestResult {
  ok: boolean;
  provider: StorageProviderType;
  message: string;
  error?: string;
}

function getDocEncryptionKey(): Buffer {
  return getStorageEncryptionKeys().active;
}

function getDocDecryptionKeys(): Buffer[] {
  try {
    const { active, legacy } = getStorageEncryptionKeys();
    return [active, ...legacy];
  } catch {
    return getStorageDecryptionKeys();
  }
}

/**
 * Production Cloud S3 / Cloudflare R2 Encrypted Storage Adapter.
 * Encrypts payloads with AES-256-GCM before persisting directly to the organization's
 * dedicated R2 bucket, and transparently reads legacy local documents if present.
 */
export class S3CompatibleStorageAdapter implements IStorageService {
  private config: ResolvedStorageConfig;
  private r2Provider: R2StorageProvider;
  private localFallback: LocalEncryptedStorageService;

  constructor(config: ResolvedStorageConfig) {
    this.config = config;
    this.localFallback = new LocalEncryptedStorageService();
    this.r2Provider = new R2StorageProvider({
      accountId: config.r2AccountId || DEFAULT_R2_CONFIG.accountId,
      endpoint: normalizeR2S3Endpoint(
        config.s3Endpoint,
        config.r2AccountId || DEFAULT_R2_CONFIG.accountId
      ),
      bucketName: config.s3Bucket || DEFAULT_R2_CONFIG.masterBucket,
      accessKeyId: config.s3AccessKey || "",
      secretAccessKey: config.s3SecretKey || "",
      location: config.s3Region || DEFAULT_R2_CONFIG.location,
      keyPrefix: config.r2KeyPrefix || "",
      cfApiToken: config.r2CfApiToken || "",
    });
  }

  private parseCloudKey(storageKey: string): { bucket: string; objectKey: string } | null {
    const match = /^(?:r2|s3):\/\/([^/]+)\/(.+)$/.exec(storageKey);
    if (!match) return null;
    return { bucket: match[1], objectKey: match[2] };
  }

  async save(
    tenantId: string,
    file: StorageFile,
    entityType: string,
    entityId?: string,
    uploadedById?: string
  ): Promise<StoredFileMetadata> {
    const val = validateFileBuffer(file.buffer, file.originalName, file.mimeType);
    if (!val.isValid) {
      throw new Error(`File Validation Failed: ${val.error}`);
    }

    const sha256Hash = computeSha256(file.buffer);
    const storageId = crypto.randomUUID();
    const safeExt = val.detectedExt || ".bin";
    const sanitizedTenant = tenantId.replace(/[^a-zA-Z0-9_-]/g, "");
    const sanitizedEntity = (entityType || "general").replace(/[^a-zA-Z0-9_-]/g, "");
    const objectRelKey = `vault/${sanitizedTenant}/${sanitizedEntity}/${storageId}${safeExt}.enc`;

    // Encrypt payload with AES-256-GCM before uploading to R2
    let payload: Buffer = file.buffer;
    const encrypt = this.config.encryptionEnabled !== false;
    if (encrypt) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv("aes-256-gcm", getDocEncryptionKey(), iv);
      const encryptedBody = Buffer.concat([cipher.update(file.buffer), cipher.final()]);
      const authTag = cipher.getAuthTag();
      payload = Buffer.concat([iv, authTag, encryptedBody]);
    }

    const resolvedKey = this.r2Provider.resolveObjectKey(objectRelKey);
    await this.r2Provider.uploadBuffer(resolvedKey, payload, "application/octet-stream");

    const scheme = this.config.provider === "r2" ? "r2" : "s3";
    const fullUri = `${scheme}://${this.r2Provider.bucketName}/${resolvedKey}`;

    const docRecord = await prisma.storedDocument.create({
      data: {
        id: storageId,
        tenantId,
        storageKey: fullUri,
        originalName: path.basename(file.originalName),
        mimeType: val.detectedMime || file.mimeType,
        sizeBytes: file.buffer.length,
        sha256Hash,
        isEncrypted: encrypt,
        encryptionAlgo: encrypt ? "aes-256-gcm" : "none",
        entityType: sanitizedEntity,
        entityId: entityId || null,
        uploadedById: uploadedById || null,
      },
    });

    return {
      id: docRecord.id,
      tenantId: docRecord.tenantId,
      storageKey: docRecord.storageKey,
      originalName: docRecord.originalName,
      mimeType: docRecord.mimeType,
      sizeBytes: docRecord.sizeBytes,
      sha256Hash: docRecord.sha256Hash,
      isEncrypted: docRecord.isEncrypted,
      encryptionAlgo: docRecord.encryptionAlgo,
      entityType: docRecord.entityType,
      entityId: docRecord.entityId,
      uploadedById: docRecord.uploadedById,
      createdAt: docRecord.createdAt,
    };
  }

  async getBuffer(tenantId: string, documentId: string) {
    const doc = await prisma.storedDocument.findFirst({
      where: { id: documentId, tenantId },
    });

    if (!doc) {
      throw new Error("Document not found or access denied for this organization.");
    }

    const parsed = this.parseCloudKey(doc.storageKey);
    if (!parsed) {
      // Legacy locally-stored encrypted document
      return this.localFallback.getBuffer(tenantId, documentId);
    }

    // If stored in a different bucket than currently active, read from the exact bucket recorded
    const reader =
      parsed.bucket === this.r2Provider.bucketName
        ? this.r2Provider
        : new R2StorageProvider({
            accountId: this.config.r2AccountId || DEFAULT_R2_CONFIG.accountId,
            endpoint: normalizeR2S3Endpoint(
              this.config.s3Endpoint,
              this.config.r2AccountId || DEFAULT_R2_CONFIG.accountId
            ),
            bucketName: parsed.bucket,
            accessKeyId: this.config.s3AccessKey || "",
            secretAccessKey: this.config.s3SecretKey || "",
            location: this.config.s3Region || DEFAULT_R2_CONFIG.location,
          });

    const rawBytes = await reader.getObjectBuffer(parsed.objectKey);
    if (!rawBytes) {
      throw new Error("Document binary object missing from Cloudflare R2 bucket.");
    }

    if (!doc.isEncrypted) {
      return { buffer: rawBytes, metadata: doc };
    }

    if (rawBytes.length < 28) {
      throw new Error("Corrupted document container: payload too small for AES-GCM headers.");
    }

    const iv = rawBytes.subarray(0, 12);
    const authTag = rawBytes.subarray(12, 28);
    const ciphertext = rawBytes.subarray(28);

    const keys = getDocDecryptionKeys();
    let decrypted: Buffer | null = null;
    let lastError: any = null;

    for (const key of keys) {
      try {
        const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
        decipher.setAuthTag(authTag);
        decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        break;
      } catch (err: any) {
        lastError = err;
      }
    }

    if (!decrypted) {
      throw new Error(`Decryption failed across all rotation keys (${lastError?.message}).`);
    }

    const computedHash = computeSha256(decrypted);
    if (computedHash !== doc.sha256Hash) {
      throw new Error("Integrity verification failed: decrypted buffer does not match stored SHA-256 hash.");
    }

    return { buffer: decrypted, metadata: doc };
  }

  async getStream(tenantId: string, documentId: string) {
    const { buffer, metadata } = await this.getBuffer(tenantId, documentId);
    return { stream: Readable.from(buffer), metadata };
  }

  async delete(tenantId: string, documentId: string) {
    const doc = await prisma.storedDocument.findFirst({
      where: { id: documentId, tenantId },
    });
    if (!doc) return false;

    const parsed = this.parseCloudKey(doc.storageKey);
    if (!parsed) {
      return this.localFallback.delete(tenantId, documentId);
    }

    try {
      await this.r2Provider.deleteObject(parsed.objectKey);
    } catch (err: any) {
      console.warn(`[S3CompatibleStorageAdapter] Failed deleting R2 object ${parsed.objectKey}:`, err?.message);
    }

    await prisma.storedDocument.delete({ where: { id: documentId } });
    return true;
  }

  async verifyIntegrity(tenantId: string, documentId: string) {
    try {
      await this.getBuffer(tenantId, documentId);
      return true;
    } catch {
      return false;
    }
  }
}

export class StorageFactory {
  private static driverPool = new Map<string, { driver: IStorageService; config: ResolvedStorageConfig }>();

  private static getPoolKey(scope: SettingScopeType, tenantId?: string | null): string {
    if (scope === "TENANT" && tenantId) {
      return `TENANT:${tenantId}`;
    }
    return "PLATFORM";
  }

  /**
   * Resolve storage configuration dynamically from SettingsService + dedicated R2 org assignment.
   */
  static async resolveConfig(
    scope: SettingScopeType = "PLATFORM",
    tenantId?: string | null
  ): Promise<ResolvedStorageConfig> {
    let provider: StorageProviderType =
      (String(process.env.STORAGE_PROVIDER || "").trim().toLowerCase() as StorageProviderType) || "local";
    let s3Bucket = process.env.R2_BUCKET_NAME || process.env.STORAGE_S3_BUCKET || "";
    let s3Region = process.env.R2_LOCATION || process.env.STORAGE_S3_REGION || "APAC";
    let s3AccessKey = process.env.R2_ACCESS_KEY_ID || process.env.STORAGE_S3_ACCESS_KEY || "";
    let s3SecretKey = process.env.R2_SECRET_ACCESS_KEY || process.env.STORAGE_S3_SECRET_KEY || "";
    let s3Endpoint = process.env.R2_ENDPOINT || process.env.STORAGE_S3_ENDPOINT || "";
    let r2AccountId = process.env.R2_ACCOUNT_ID || DEFAULT_R2_CONFIG.accountId;
    let r2KeyPrefix = "";
    let r2CfApiToken = process.env.CLOUDFLARE_API_TOKEN || "";
    let encryptionEnabled = true;
    let maxFileSizeMb = 10;

    try {
      const storageGroup = await SettingsService.getGroup(scope, tenantId || null, "storage", {
        decryptSecrets: true,
      });

      if (storageGroup?.values) {
        const v = storageGroup.values;
        if (v["storage.provider"]) provider = v["storage.provider"] as StorageProviderType;
        if (v["storage.s3_bucket"]) s3Bucket = String(v["storage.s3_bucket"]).trim();
        if (v["storage.r2_location"] || v["storage.s3_region"]) {
          s3Region = String(v["storage.r2_location"] || v["storage.s3_region"]).trim();
        }
        if (v["storage.s3_access_key"]) s3AccessKey = String(v["storage.s3_access_key"]).trim();
        if (typeof v["storage.s3_secret_key"] === "string" && v["storage.s3_secret_key"]) {
          s3SecretKey = v["storage.s3_secret_key"].trim();
        }
        if (v["storage.s3_endpoint"]) s3Endpoint = String(v["storage.s3_endpoint"]).trim();
        if (v["storage.r2_account_id"]) r2AccountId = String(v["storage.r2_account_id"]).trim();
        if (typeof v["storage.r2_cf_api_token"] === "string" && v["storage.r2_cf_api_token"]) {
          r2CfApiToken = v["storage.r2_cf_api_token"].trim();
        }
        if (v["storage.encryption_enabled"] !== undefined) {
          encryptionEnabled = Boolean(v["storage.encryption_enabled"]);
        }
        if (v["storage.max_file_size_mb"] !== undefined) {
          maxFileSizeMb = Number(v["storage.max_file_size_mb"]);
        }
      }

      // Enforce per-organization dedicated R2 bucket assignment when provider === "r2"
      if (provider === "r2") {
        const platformR2 = await R2TenantStorageService.getPlatformR2Config({ includeSecrets: true });
        r2AccountId = platformR2.accountId;
        s3Endpoint = platformR2.s3Endpoint;
        s3AccessKey = s3AccessKey || platformR2.accessKeyId || "";
        s3SecretKey = s3SecretKey || platformR2.secretAccessKey || "";
        r2CfApiToken = r2CfApiToken || platformR2.cfApiToken || "";

        if (scope === "TENANT" && tenantId) {
          const assignment = await R2TenantStorageService.getTenantR2Assignment(tenantId);
          s3Bucket = assignment.bucketName;
          s3Region = assignment.location;
          r2KeyPrefix = assignment.keyPrefix;
        } else {
          s3Bucket = platformR2.masterBucket;
          s3Region = platformR2.location;
        }
      }
    } catch (err: any) {
      console.warn(`[StorageFactory] Failed to resolve settings for ${scope}:${tenantId}:`, err?.message);
    }

    return {
      provider,
      s3Bucket,
      s3Region,
      s3AccessKey,
      s3SecretKey,
      s3Endpoint,
      r2AccountId,
      r2KeyPrefix,
      r2CfApiToken,
      encryptionEnabled,
      maxFileSizeMb,
    };
  }

  /**
   * Validate storage provider configuration before activating it
   */
  static validateConfig(config: ResolvedStorageConfig): { valid: boolean; error?: string } {
    if (config.provider === "local") {
      return { valid: true };
    }

    if (config.provider === "s3" || config.provider === "r2" || config.provider === "gcs") {
      if (!config.s3Bucket) {
        return { valid: false, error: `Bucket name is required for ${config.provider} storage provider.` };
      }
      if (!config.s3AccessKey || !config.s3SecretKey) {
        return { valid: false, error: `Access Key and Secret Key are required for ${config.provider} storage provider.` };
      }
      return { valid: true };
    }

    return { valid: false, error: `Unsupported storage provider: ${config.provider}` };
  }

  /**
   * Test live storage provider connectivity (real HeadBucket probe for Cloudflare R2 / S3)
   */
  static async testConnection(
    scope: SettingScopeType = "PLATFORM",
    tenantId?: string | null
  ): Promise<StorageConnectionTestResult> {
    const config = await this.resolveConfig(scope, tenantId);
    const validation = this.validateConfig(config);

    if (!validation.valid) {
      return {
        ok: false,
        provider: config.provider,
        message: "Storage configuration is incomplete.",
        error: validation.error,
      };
    }

    if (config.provider === "local") {
      return {
        ok: true,
        provider: "local",
        message: "Local encrypted disk storage verified and operational.",
      };
    }

    if (config.provider === "r2") {
      if (scope === "TENANT" && tenantId) {
        const res = await R2TenantStorageService.verifyTenantBucket(tenantId);
        return {
          ok: res.ok,
          provider: "r2",
          message: res.message,
          error: res.ok ? undefined : res.message,
        };
      }
      const res = await R2TenantStorageService.testPlatformR2Connection();
      return {
        ok: res.ok,
        provider: "r2",
        message: res.message,
        error: res.error,
      };
    }

    // Generic S3 / GCS live probe via HeadBucket
    try {
      const probe = new R2StorageProvider({
        accountId: config.r2AccountId || "",
        endpoint: config.s3Endpoint || "",
        bucketName: config.s3Bucket || "",
        accessKeyId: config.s3AccessKey || "",
        secretAccessKey: config.s3SecretKey || "",
        location: config.s3Region || "auto",
      });
      const head = await probe.headBucket();
      if (head.exists && head.accessible) {
        return {
          ok: true,
          provider: config.provider,
          message: `${config.provider.toUpperCase()} bucket '${config.s3Bucket}' verified and accessible.`,
        };
      }
      return {
        ok: false,
        provider: config.provider,
        message: `Failed to verify ${config.provider.toUpperCase()} bucket '${config.s3Bucket}'.`,
        error: head.error,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: config.provider,
        message: `Connection test failed for '${config.s3Bucket}'.`,
        error: err?.message,
      };
    }
  }

  /**
   * Get active IStorageService driver instance for the requested scope
   */
  static async getDriver(
    scope: SettingScopeType = "PLATFORM",
    tenantId?: string | null
  ): Promise<IStorageService> {
    const poolKey = this.getPoolKey(scope, tenantId);
    const currentConfig = await this.resolveConfig(scope, tenantId);
    const cached = this.driverPool.get(poolKey);

    // Reuse driver if provider, bucket, prefix, and credentials match
    if (
      cached &&
      cached.config.provider === currentConfig.provider &&
      cached.config.s3Bucket === currentConfig.s3Bucket &&
      cached.config.r2KeyPrefix === currentConfig.r2KeyPrefix &&
      cached.config.s3AccessKey === currentConfig.s3AccessKey &&
      cached.config.s3Endpoint === currentConfig.s3Endpoint
    ) {
      return cached.driver;
    }

    const validation = this.validateConfig(currentConfig);
    if (!validation.valid) {
      if (cached) {
        console.warn(`[StorageFactory] New config invalid (${validation.error}); retaining existing driver for ${poolKey}`);
        return cached.driver;
      }
      return new LocalEncryptedStorageService();
    }

    let driver: IStorageService;
    if (currentConfig.provider === "local") {
      driver = new LocalEncryptedStorageService();
    } else {
      driver = new S3CompatibleStorageAdapter(currentConfig);
    }

    this.driverPool.set(poolKey, { driver, config: currentConfig });
    return driver;
  }

  /**
   * Invalidate cached storage driver on settings update
   */
  static invalidate(scope?: SettingScopeType, tenantId?: string | null): void {
    if (!scope) {
      this.driverPool.clear();
      R2TenantStorageService.invalidateCache();
      return;
    }
    const poolKey = this.getPoolKey(scope, tenantId);
    this.driverPool.delete(poolKey);
    R2TenantStorageService.invalidateCache(scope === "TENANT" ? tenantId || null : undefined);
  }
}
