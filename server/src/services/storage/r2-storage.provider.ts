/**
 * MASTERHRMS — Production Cloudflare R2 S3-Compatible Storage Provider
 *
 * Implements IStorageProvider against Cloudflare R2 using AWS SDK v3 with:
 * - Dedicated per-organization bucket or strict tenant key-prefix isolation
 * - Presigned PUT/GET URLs compatible with Cloudflare R2 SigV4 requirements
 * - Bucket administration (HeadBucket, CreateBucket with APAC location hint, ListBuckets)
 * - Live virtual-folder object explorer (ListObjectsV2 with delimiter support)
 */

import path from "path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
  ListBucketsCommand,
  ListObjectsV2Command,
  BucketLocationConstraint,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  IStorageProvider,
  InitiateUploadParams,
  UploadAuthorization,
  VerifyUploadResult,
  StorageObjectItem,
  StorageObjectListResult,
  buildStorageKey,
} from "./storage-provider.interface";

export interface R2StorageProviderConfig {
  accountId: string;
  endpoint: string;
  bucketName: string;
  accessKeyId: string;
  secretAccessKey: string;
  location?: string;
  keyPrefix?: string;
  publicUrl?: string;
  cfApiToken?: string;
}

/**
 * Strips any accidental trailing bucket path from a Cloudflare R2 S3 API URL.
 * Example:
 *   https://<acct>.r2.cloudflarestorage.com/masterhrms -> https://<acct>.r2.cloudflarestorage.com
 */
export function normalizeR2S3Endpoint(rawEndpoint?: string | null, accountId?: string | null): string {
  const cleaned = String(rawEndpoint || "").trim().replace(/\/+$/, "");
  if (cleaned) {
    try {
      const parsed = new URL(cleaned);
      // Cloudflare R2 S3 endpoint origin is always https://<accountId>.r2.cloudflarestorage.com
      if (parsed.hostname.endsWith(".r2.cloudflarestorage.com")) {
        return `${parsed.protocol}//${parsed.host}`;
      }
      return cleaned;
    } catch {
      // Fall back to accountId below
    }
  }
  const acct = String(accountId || "").trim();
  if (acct) {
    return `https://${acct}.r2.cloudflarestorage.com`;
  }
  return "";
}

/**
 * Sanitizes and normalizes a key prefix (always empty or ends with single '/').
 */
export function normalizeKeyPrefix(prefix?: string | null): string {
  const cleaned = String(prefix || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "")
    .trim();
  if (!cleaned) return "";
  if (cleaned.includes("..")) {
    throw new Error("Invalid R2 key prefix: path traversal is forbidden.");
  }
  return `${cleaned}/`;
}

export class R2StorageProvider implements IStorageProvider {
  public readonly providerName = "r2";
  public readonly bucketName: string;
  public readonly endpoint: string;
  public readonly location: string;
  public readonly keyPrefix: string;
  public readonly publicUrl: string;
  private readonly accountId: string;
  private readonly cfApiToken: string;
  private readonly client: S3Client;

  constructor(config: R2StorageProviderConfig) {
    this.accountId = String(config.accountId || "").trim();
    this.endpoint = normalizeR2S3Endpoint(config.endpoint, this.accountId);
    this.bucketName = String(config.bucketName || "").trim();
    this.location = String(config.location || "APAC").trim().toUpperCase();
    this.keyPrefix = normalizeKeyPrefix(config.keyPrefix);
    this.publicUrl = String(config.publicUrl || "").trim().replace(/\/+$/, "");
    this.cfApiToken = String(config.cfApiToken || "").trim();

    if (!this.endpoint) {
      throw new Error("Cloudflare R2 S3 endpoint or accountId is required.");
    }
    if (!this.bucketName) {
      throw new Error("Cloudflare R2 bucketName is required.");
    }

    this.client = new S3Client({
      region: "auto",
      endpoint: this.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      // Critical for AWS SDK v3 >= 3.729 with Cloudflare R2 presigned PUT URLs
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }

  /**
   * Resolves a logical storage key to the exact R2 object key, enforcing strict
   * prefix containment and blocking path traversal.
   */
  public resolveObjectKey(rawKey: string): string {
    const clean = String(rawKey || "")
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .trim();

    if (!clean || clean.includes("..")) {
      throw new Error("Invalid storage key: path traversal or empty key is forbidden.");
    }

    if (!this.keyPrefix) {
      return clean;
    }

    if (clean.startsWith(this.keyPrefix)) {
      return clean;
    }

    return `${this.keyPrefix}${clean}`;
  }

  /**
   * Strips the provider's internal keyPrefix so tenant callers see clean relative keys.
   */
  public stripPrefix(fullKey: string): string {
    if (!this.keyPrefix) return fullKey;
    return fullKey.startsWith(this.keyPrefix) ? fullKey.slice(this.keyPrefix.length) : fullKey;
  }

  public async initiateUpload(params: InitiateUploadParams): Promise<UploadAuthorization> {
    const expiresInSeconds = params.expiresInSeconds || 300;
    const baseKey = buildStorageKey(params.tenantId, params.fileId, params.versionNo);
    const storageKey = this.resolveObjectKey(baseKey);

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: storageKey,
      ContentType: params.mimeType || "application/octet-stream",
      Metadata: {
        "hrms-tenant-id": params.tenantId || "platform",
        "hrms-file-id": params.fileId,
        "hrms-version": String(params.versionNo),
      },
    });

    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: expiresInSeconds,
    });

    return {
      uploadUrl,
      storageKey,
      provider: "r2",
      bucketName: this.bucketName,
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
      headers: {
        "Content-Type": params.mimeType || "application/octet-stream",
      },
    };
  }

  public async verifyUpload(storageKey: string, _expectedSize?: number): Promise<VerifyUploadResult> {
    try {
      const resolvedKey = this.resolveObjectKey(storageKey);
      const response = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucketName,
          Key: resolvedKey,
        })
      );

      return {
        exists: true,
        sizeBytes: Number(response.ContentLength || 0),
        checksum: response.ETag ? response.ETag.replace(/"/g, "") : undefined,
      };
    } catch (err: any) {
      const code = err?.$metadata?.httpStatusCode || err?.name;
      if (code === 404 || code === "NotFound" || code === "NoSuchKey") {
        return { exists: false, sizeBytes: 0 };
      }
      console.error("[R2StorageProvider] verifyUpload error:", err?.message || err);
      return { exists: false, sizeBytes: 0 };
    }
  }

  public async getSignedDownloadUrl(
    storageKey: string,
    fileName?: string,
    expiresInSeconds: number = 300
  ): Promise<string> {
    const resolvedKey = this.resolveObjectKey(storageKey);
    const safeFileName = (fileName || path.basename(resolvedKey) || "download")
      .replace(/["\r\n]/g, "")
      .trim();
    const encodedName = encodeURIComponent(safeFileName);

    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: resolvedKey,
      ResponseContentDisposition: `attachment; filename="${safeFileName}"; filename*=UTF-8''${encodedName}`,
    });

    return await getSignedUrl(this.client, command, {
      expiresIn: Math.max(30, Math.min(expiresInSeconds, 604800)),
    });
  }

  public async getSignedPreviewUrl(
    storageKey: string,
    mimeType?: string,
    expiresInSeconds: number = 300
  ): Promise<string> {
    const resolvedKey = this.resolveObjectKey(storageKey);

    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: resolvedKey,
      ResponseContentDisposition: "inline",
      ...(mimeType ? { ResponseContentType: mimeType } : {}),
    });

    return await getSignedUrl(this.client, command, {
      expiresIn: Math.max(30, Math.min(expiresInSeconds, 604800)),
    });
  }

  public async deleteObject(storageKey: string): Promise<boolean> {
    try {
      const resolvedKey = this.resolveObjectKey(storageKey);
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucketName,
          Key: resolvedKey,
        })
      );
      return true;
    } catch (err: any) {
      console.error("[R2StorageProvider] deleteObject error:", err?.message || err);
      return false;
    }
  }

  public async uploadBuffer(storageKey: string, buffer: Buffer, mimeType: string): Promise<boolean> {
    const resolvedKey = this.resolveObjectKey(storageKey);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: resolvedKey,
        Body: buffer,
        ContentType: mimeType || "application/octet-stream",
        ContentLength: buffer.length,
      })
    );
    return true;
  }

  public async getObjectBuffer(storageKey: string): Promise<Buffer | null> {
    try {
      const resolvedKey = this.resolveObjectKey(storageKey);
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucketName,
          Key: resolvedKey,
        })
      );
      if (!response.Body) return null;
      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (err: any) {
      const code = err?.$metadata?.httpStatusCode || err?.name;
      if (code === 404 || code === "NoSuchKey" || code === "NotFound") {
        return null;
      }
      throw err;
    }
  }

  /**
   * Lists folders (CommonPrefixes) and objects inside the dedicated bucket / tenant prefix.
   */
  public async listObjects(options: {
    prefix?: string;
    search?: string;
    maxKeys?: number;
    continuationToken?: string;
  } = {}): Promise<StorageObjectListResult> {
    const subPrefixRaw = String(options.prefix || "")
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .trim();
    if (subPrefixRaw.includes("..")) {
      throw new Error("Invalid prefix parameter.");
    }
    const normalizedSubPrefix = subPrefixRaw
      ? subPrefixRaw.endsWith("/")
        ? subPrefixRaw
        : `${subPrefixRaw}/`
      : "";
    const fullPrefix = `${this.keyPrefix}${normalizedSubPrefix}`;
    const maxKeys = Math.min(200, Math.max(1, Number(options.maxKeys) || 100));

    const response = await this.client.send(
      new ListObjectsV2Command({
        Bucket: this.bucketName,
        Prefix: fullPrefix || undefined,
        Delimiter: "/",
        MaxKeys: maxKeys,
        ContinuationToken: options.continuationToken || undefined,
      })
    );

    const searchLower = String(options.search || "").trim().toLowerCase();

    const folders: StorageObjectItem[] = (response.CommonPrefixes || [])
      .map((cp) => cp.Prefix || "")
      .filter(Boolean)
      .map((pref) => {
        const relative = this.stripPrefix(pref);
        const trimmed = relative.replace(/\/$/, "");
        const name = trimmed.split("/").pop() || trimmed;
        return {
          key: pref,
          relativeKey: relative,
          name,
          sizeBytes: 0,
          lastModified: null,
          etag: null,
          isFolder: true,
        };
      })
      .filter((f) => !searchLower || f.name.toLowerCase().includes(searchLower));

    let totalBytes = 0;
    const objects: StorageObjectItem[] = (response.Contents || [])
      .filter((obj) => obj.Key && obj.Key !== fullPrefix)
      .map((obj) => {
        const fullKey = obj.Key!;
        const relative = this.stripPrefix(fullKey);
        const name = relative.split("/").pop() || relative;
        const sizeBytes = Number(obj.Size || 0);
        totalBytes += sizeBytes;
        return {
          key: fullKey,
          relativeKey: relative,
          name,
          sizeBytes,
          lastModified: obj.LastModified ? obj.LastModified.toISOString() : null,
          etag: obj.ETag ? obj.ETag.replace(/"/g, "") : null,
          isFolder: false,
        };
      })
      .filter(
        (o) =>
          !searchLower ||
          o.name.toLowerCase().includes(searchLower) ||
          o.relativeKey.toLowerCase().includes(searchLower)
      );

    return {
      bucketName: this.bucketName,
      prefix: normalizedSubPrefix,
      folders,
      objects,
      totalObjects: objects.length,
      totalBytes,
      isTruncated: Boolean(response.IsTruncated),
      nextContinuationToken: response.NextContinuationToken || null,
    };
  }

  /**
   * Checks whether a target bucket exists and is accessible with the configured credentials.
   */
  public async headBucket(targetBucket?: string): Promise<{
    exists: boolean;
    accessible: boolean;
    statusCode?: number;
    error?: string;
  }> {
    const bucket = targetBucket || this.bucketName;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: bucket }));
      return { exists: true, accessible: true, statusCode: 200 };
    } catch (err: any) {
      const statusCode = err?.$metadata?.httpStatusCode;
      if (statusCode === 404 || err?.name === "NotFound" || err?.name === "NoSuchBucket") {
        return { exists: false, accessible: false, statusCode: 404, error: "Bucket not found" };
      }
      return {
        exists: statusCode === 403,
        accessible: false,
        statusCode,
        error: err?.message || "Failed to access R2 bucket",
      };
    }
  }

  /**
   * Lists all buckets visible to the configured Cloudflare R2 S3 credentials.
   */
  public async listBuckets(): Promise<Array<{ name: string; creationDate: string | null }>> {
    const response = await this.client.send(new ListBucketsCommand({}));
    return (response.Buckets || [])
      .filter((b) => Boolean(b.Name))
      .map((b) => ({
        name: b.Name!,
        creationDate: b.CreationDate ? b.CreationDate.toISOString() : null,
      }));
  }

  /**
   * Ensures a dedicated Cloudflare R2 bucket exists in the desired location (default APAC).
   * Tries HeadBucket -> S3 CreateBucket -> optional Cloudflare REST API fallback.
   */
  public async ensureBucket(
    targetBucket?: string,
    locationHint?: string
  ): Promise<{
    created: boolean;
    existed: boolean;
    verified: boolean;
    method: "head" | "s3_create" | "cf_api" | "failed";
    error?: string;
  }> {
    const bucket = (targetBucket || this.bucketName).trim().toLowerCase();
    const loc = (locationHint || this.location || "APAC").trim().toUpperCase();

    // 1. Check if bucket already exists and is accessible
    const head = await this.headBucket(bucket);
    if (head.exists && head.accessible) {
      return { created: false, existed: true, verified: true, method: "head" };
    }

    // 2. Attempt S3 CreateBucket (works with Cloudflare R2 Admin Read & Write S3 tokens)
    let s3Error = "";
    try {
      await this.client.send(
        new CreateBucketCommand({
          Bucket: bucket,
          CreateBucketConfiguration: {
            LocationConstraint: loc as BucketLocationConstraint,
          },
        })
      );
      return { created: true, existed: false, verified: true, method: "s3_create" };
    } catch (err: any) {
      const code = String(err?.Code || err?.name || "");
      const status = err?.$metadata?.httpStatusCode;
      if (code === "BucketAlreadyOwnedByYou" || status === 409) {
        return { created: false, existed: true, verified: true, method: "s3_create" };
      }
      s3Error = err?.message || code || "S3 CreateBucket rejected";
    }

    // 3. Optional Cloudflare REST API fallback if Account API token is configured
    if (this.cfApiToken && this.accountId) {
      try {
        const cfResp = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.accountId)}/r2/buckets`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${this.cfApiToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              name: bucket,
              locationHint: loc.toLowerCase(),
            }),
          }
        );

        const cfJson: any = await cfResp.json().catch(() => ({}));
        if (cfResp.ok && cfJson?.success) {
          return { created: true, existed: false, verified: true, method: "cf_api" };
        }
        // 10004 = bucket already exists in Cloudflare R2 API
        const alreadyExists =
          cfResp.status === 409 ||
          (Array.isArray(cfJson?.errors) && cfJson.errors.some((e: any) => Number(e?.code) === 10004));
        if (alreadyExists) {
          return { created: false, existed: true, verified: true, method: "cf_api" };
        }

        const cfMsg =
          Array.isArray(cfJson?.errors) && cfJson.errors[0]?.message
            ? cfJson.errors[0].message
            : `HTTP ${cfResp.status}`;
        return {
          created: false,
          existed: false,
          verified: false,
          method: "failed",
          error: `S3 CreateBucket: ${s3Error} | Cloudflare API: ${cfMsg}`,
        };
      } catch (cfErr: any) {
        return {
          created: false,
          existed: false,
          verified: false,
          method: "failed",
          error: `S3 CreateBucket: ${s3Error} | Cloudflare API: ${cfErr?.message || "request failed"}`,
        };
      }
    }

    return {
      created: false,
      existed: false,
      verified: false,
      method: "failed",
      error: s3Error || "Unable to create bucket in Cloudflare R2. Ensure your R2 API token has Admin Read & Write permissions.",
    };
  }
}
