"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BackupRestoreService = exports.BackupSecurityError = exports.MAX_PRESIGNED_URL_TTL_SECONDS = exports.BACKUP_LEGACY_JSON_EXT = exports.BACKUP_ENCRYPTED_EXT = void 0;
exports.assertPrivateBackupRoot = assertPrivateBackupRoot;
exports.assertValidTenantId = assertValidTenantId;
exports.assertValidBackupId = assertValidBackupId;
exports.isSafeBackupId = isSafeBackupId;
exports.getTenantBackupsRoot = getTenantBackupsRoot;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const os_1 = __importDefault(require("os"));
const zlib_1 = __importDefault(require("zlib"));
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const prisma_1 = require("../../prisma");
const audit_service_1 = require("../../services/audit.service");
const outbox_service_1 = require("../../services/outbox.service");
const crypto_config_1 = require("../../lib/crypto-config");
/**
 * Encrypted backup envelope constants.
 * Binary wire format:
 *   [0..3]   Magic header: "MHBK" (4 bytes)
 *   [4]      Format version: 0x01 (1 byte)
 *   [5..16]  AES-256-GCM IV (12 random bytes)
 *   [17..32] AES-256-GCM AuthTag (16 bytes)
 *   [33..]   AES-256-GCM Ciphertext of gzipped JSON bundle
 *
 * Additional Authenticated Data (AAD):
 *   Buffer.concat([header (5 bytes), Buffer.from(`:${tenantId}`, "utf8")])
 */
const BACKUP_ENC_MAGIC = Buffer.from("MHBK", "ascii");
const BACKUP_ENC_VERSION = 0x01;
const BACKUP_IV_BYTES = 12;
const BACKUP_AUTH_TAG_BYTES = 16;
const BACKUP_HEADER_BYTES = BACKUP_ENC_MAGIC.length + 1;
const BACKUP_MIN_ENVELOPE_BYTES = BACKUP_HEADER_BYTES + BACKUP_IV_BYTES + BACKUP_AUTH_TAG_BYTES + 1;
const BACKUP_HKDF_SALT = Buffer.from("masterhrms-backup-at-rest-v1", "utf8");
exports.BACKUP_ENCRYPTED_EXT = ".backup.enc";
exports.BACKUP_LEGACY_JSON_EXT = ".json";
exports.MAX_PRESIGNED_URL_TTL_SECONDS = 300;
/**
 * Directory segments that MUST NEVER host tenant backups because they are
 * commonly served directly as static web assets or public upload roots.
 */
const FORBIDDEN_PUBLIC_DIR_SEGMENTS = new Set([
    "public",
    "uploads",
    "static",
    "wwwroot",
    "webroot",
    "public_html",
    "htdocs",
]);
class BackupSecurityError extends Error {
    code;
    statusCode;
    constructor(message, code = "BACKUP_SECURITY_VIOLATION", statusCode = 400) {
        super(message);
        this.name = "BackupSecurityError";
        this.code = code;
        this.statusCode = statusCode;
    }
}
exports.BackupSecurityError = BackupSecurityError;
function resolveNearestExistingRealpath(targetPath) {
    const resolved = path_1.default.resolve(targetPath);
    const trailingSegments = [];
    let current = resolved;
    while (true) {
        if (fs_1.default.existsSync(current)) {
            try {
                const real = fs_1.default.realpathSync(current);
                return trailingSegments.length > 0
                    ? path_1.default.join(real, ...trailingSegments.reverse())
                    : real;
            }
            catch {
                return resolved;
            }
        }
        const parent = path_1.default.dirname(current);
        if (parent === current) {
            return resolved;
        }
        trailingSegments.push(path_1.default.basename(current));
        current = parent;
    }
}
function findForbiddenPublicSegment(absPath) {
    const segments = absPath
        .replace(/\\/g, "/")
        .split("/")
        .filter(Boolean)
        .map((s) => s.toLowerCase());
    for (const seg of segments) {
        if (FORBIDDEN_PUBLIC_DIR_SEGMENTS.has(seg)) {
            return seg;
        }
    }
    return null;
}
/**
 * Enforces that a configured backup root never resolves inside public/,
 * CMS/public/, uploads/, or any static web-served directory (including via symlinks).
 */
function assertPrivateBackupRoot(candidatePath) {
    if (typeof candidatePath !== "string" || candidatePath.trim().length === 0) {
        throw new BackupSecurityError("Backup storage root path must be a non-empty private directory path.", "INVALID_BACKUP_ROOT", 500);
    }
    if (candidatePath.includes("\0")) {
        throw new BackupSecurityError("Security Violation: Null bytes are forbidden in TENANT_BACKUPS_ROOT.", "INVALID_BACKUP_ROOT", 500);
    }
    const resolved = path_1.default.resolve(candidatePath.trim());
    const realResolved = resolveNearestExistingRealpath(resolved);
    for (const candidate of [resolved, realResolved]) {
        const forbiddenSeg = findForbiddenPublicSegment(candidate);
        if (forbiddenSeg) {
            throw new BackupSecurityError(`Security Violation: TENANT_BACKUPS_ROOT ('${candidate}') must never resolve inside public, uploads, or static web-served directory '${forbiddenSeg}/'. Configure a private directory outside web roots.`, "FORBIDDEN_PUBLIC_BACKUP_ROOT", 500);
        }
    }
    return resolved;
}
/**
 * Validates and normalizes a tenant identifier for filesystem and S3 key scoping.
 */
function assertValidTenantId(tenantId) {
    if (typeof tenantId !== "string" || tenantId.trim().length === 0) {
        throw new BackupSecurityError("Invalid tenant identifier: non-empty tenantId is required.", "INVALID_TENANT_ID", 400);
    }
    const trimmed = tenantId.trim();
    if (trimmed.includes("\0") ||
        trimmed.includes("/") ||
        trimmed.includes("\\") ||
        trimmed.includes("..") ||
        trimmed.includes(":") ||
        path_1.default.basename(trimmed) !== trimmed ||
        !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(trimmed)) {
        throw new BackupSecurityError("Invalid tenant identifier: path traversal or illegal characters detected.", "INVALID_TENANT_ID", 400);
    }
    return trimmed;
}
/**
 * Strictly validates a backup identifier or filename, rejecting any path traversal
 * (`../`), null bytes (`\0`), drive letters, or non-basename path components.
 * Returns the canonical bare backupId (without `.backup.enc` or `.json` suffix).
 */
function assertValidBackupId(rawBackupId) {
    if (typeof rawBackupId !== "string" || rawBackupId.trim().length === 0) {
        throw new BackupSecurityError("Invalid backup identifier: backupId is required.", "INVALID_BACKUP_ID", 400);
    }
    if (rawBackupId !== rawBackupId.trim() ||
        rawBackupId.includes("\0") ||
        rawBackupId.includes("/") ||
        rawBackupId.includes("\\") ||
        rawBackupId.includes("..") ||
        rawBackupId.includes(":") ||
        rawBackupId.includes("%") ||
        path_1.default.basename(rawBackupId) !== rawBackupId) {
        throw new BackupSecurityError("Invalid backup identifier: path traversal, null bytes, or non-basename characters are forbidden.", "INVALID_BACKUP_ID", 400);
    }
    let normalized = rawBackupId;
    if (normalized.endsWith(exports.BACKUP_ENCRYPTED_EXT)) {
        normalized = normalized.slice(0, -exports.BACKUP_ENCRYPTED_EXT.length);
    }
    else if (normalized.endsWith(exports.BACKUP_LEGACY_JSON_EXT)) {
        normalized = normalized.slice(0, -exports.BACKUP_LEGACY_JSON_EXT.length);
    }
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(normalized)) {
        throw new BackupSecurityError("Invalid backup identifier: must be a strict alphanumeric basename identifier.", "INVALID_BACKUP_ID", 400);
    }
    return normalized;
}
function isSafeBackupId(rawBackupId) {
    if (typeof rawBackupId !== "string")
        return false;
    try {
        assertValidBackupId(rawBackupId);
        return true;
    }
    catch {
        return false;
    }
}
function getTenantBackupsRoot() {
    let root;
    if (process.env.TENANT_BACKUPS_ROOT) {
        root = path_1.default.resolve(process.env.TENANT_BACKUPS_ROOT);
    }
    else if (process.env.VERCEL ||
        process.env.VERCEL_ENV ||
        process.env.AWS_LAMBDA_FUNCTION_NAME ||
        process.env.LAMBDA_TASK_ROOT ||
        (process.env.NODE_ENV === "production" && process.cwd().startsWith("/var/task"))) {
        root = path_1.default.resolve(os_1.default.tmpdir(), "backups", "tenants");
    }
    else {
        root = path_1.default.resolve(__dirname, "../../../backups/tenants");
    }
    return assertPrivateBackupRoot(root);
}
// Fail-closed startup guard: refuse initialization if TENANT_BACKUPS_ROOT points to a public directory.
getTenantBackupsRoot();
const DEFAULT_POLICY = {
    retentionDays: 30,
    frequency: "daily",
    requireApproval: false,
    autoDeleteExpired: true,
};
function formatBytes(bytes) {
    if (bytes === 0)
        return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}
function clampDownloadTtlSeconds(requested) {
    if (typeof requested !== "number" || !Number.isFinite(requested) || requested <= 0) {
        return exports.MAX_PRESIGNED_URL_TTL_SECONDS;
    }
    return Math.max(1, Math.min(Math.floor(requested), exports.MAX_PRESIGNED_URL_TTL_SECONDS));
}
function deriveTenantBackupKey(baseKey, tenantId) {
    const info = Buffer.from(`tenant-backup:${tenantId}`, "utf8");
    return Buffer.from(crypto_1.default.hkdfSync("sha256", baseKey, BACKUP_HKDF_SALT, info, 32));
}
function buildBackupAad(header, tenantId) {
    return Buffer.concat([header, Buffer.from(`:${tenantId}`, "utf8")]);
}
function isStrictlyInsideDir(parentDir, childPath) {
    const rel = path_1.default.relative(parentDir, childPath);
    return Boolean(rel) && !rel.startsWith("..") && !path_1.default.isAbsolute(rel);
}
function getBackupS3Config() {
    const bucket = process.env.BACKUP_S3_BUCKET?.trim();
    if (!bucket)
        return null;
    const endpoint = process.env.BACKUP_S3_ENDPOINT?.trim() || undefined;
    const region = process.env.BACKUP_S3_REGION?.trim() ||
        process.env.AWS_REGION?.trim() ||
        (endpoint ? "auto" : "us-east-1");
    const accessKeyId = process.env.BACKUP_S3_ACCESS_KEY_ID?.trim() ||
        process.env.R2_ACCESS_KEY_ID?.trim() ||
        process.env.AWS_ACCESS_KEY_ID?.trim() ||
        undefined;
    const secretAccessKey = process.env.BACKUP_S3_SECRET_ACCESS_KEY?.trim() ||
        process.env.R2_SECRET_ACCESS_KEY?.trim() ||
        process.env.AWS_SECRET_ACCESS_KEY?.trim() ||
        undefined;
    return {
        bucket,
        endpoint,
        region,
        accessKeyId,
        secretAccessKey,
    };
}
let cachedS3ClientKey = null;
let cachedS3Client = null;
function getOrCreateS3Client(config) {
    const cacheKey = `${config.bucket}|${config.endpoint || ""}|${config.region}|${config.accessKeyId || ""}`;
    if (cachedS3Client && cachedS3ClientKey === cacheKey) {
        return cachedS3Client;
    }
    cachedS3Client = new client_s3_1.S3Client({
        region: config.region,
        ...(config.endpoint ? { endpoint: config.endpoint, forcePathStyle: true } : {}),
        ...(config.accessKeyId && config.secretAccessKey
            ? {
                credentials: {
                    accessKeyId: config.accessKeyId,
                    secretAccessKey: config.secretAccessKey,
                },
            }
            : {}),
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
    });
    cachedS3ClientKey = cacheKey;
    return cachedS3Client;
}
class BackupRestoreService {
    static getDb() {
        return prisma_1.rawPrisma || prisma_1.prisma;
    }
    static assertValidTenantId(tenantId) {
        return assertValidTenantId(tenantId);
    }
    static assertValidBackupId(backupId) {
        return assertValidBackupId(backupId);
    }
    static isS3BackupEnabled() {
        return Boolean(getBackupS3Config());
    }
    static getBackupS3ObjectKey(tenantId, backupId) {
        const safeTenantId = assertValidTenantId(tenantId);
        const safeBackupId = assertValidBackupId(backupId);
        return `tenants/${safeTenantId}/${safeBackupId}${exports.BACKUP_ENCRYPTED_EXT}`;
    }
    static ensureTenantDir(tenantId) {
        const safeTenantId = assertValidTenantId(tenantId);
        const backupsRoot = getTenantBackupsRoot();
        const dir = path_1.default.resolve(backupsRoot, safeTenantId);
        if (!isStrictlyInsideDir(backupsRoot, dir)) {
            throw new BackupSecurityError("Security Violation: Resolved tenant backup directory escapes private backup root.", "PATH_TRAVERSAL_BLOCKED", 400);
        }
        if (!fs_1.default.existsSync(dir)) {
            fs_1.default.mkdirSync(dir, { recursive: true, mode: 0o700 });
        }
        return dir;
    }
    /**
     * Compresses (gzip) and encrypts a BackupBundle using AES-256-GCM with a random
     * 12-byte IV, per-tenant HKDF key derived from `crypto-config.ts`, and `tenantId` AAD.
     */
    static encryptBackupBundle(bundle, tenantId) {
        const safeTenantId = assertValidTenantId(tenantId);
        const activeStorageKey = (0, crypto_config_1.getStorageEncryptionKeys)().active;
        const derivedKey = deriveTenantBackupKey(activeStorageKey, safeTenantId);
        const plaintextJson = Buffer.from(JSON.stringify(bundle), "utf8");
        const compressedPayload = zlib_1.default.gzipSync(plaintextJson);
        const header = Buffer.concat([BACKUP_ENC_MAGIC, Buffer.from([BACKUP_ENC_VERSION])]);
        const iv = crypto_1.default.randomBytes(BACKUP_IV_BYTES);
        const aad = buildBackupAad(header, safeTenantId);
        const cipher = crypto_1.default.createCipheriv("aes-256-gcm", derivedKey, iv);
        cipher.setAAD(aad);
        const ciphertext = Buffer.concat([cipher.update(compressedPayload), cipher.final()]);
        const authTag = cipher.getAuthTag();
        return Buffer.concat([header, iv, authTag, ciphertext]);
    }
    /**
     * Decrypts and decompresses an AES-256-GCM `.backup.enc` payload bound to `tenantId`.
     * Tries the active key followed by rotation ring keys from `crypto-config.ts`.
     * Fails closed on wrong tenantId AAD, corrupted header, or tampered ciphertext/tag.
     */
    static decryptBackupBundle(payload, tenantId) {
        const safeTenantId = assertValidTenantId(tenantId);
        if (!Buffer.isBuffer(payload) || payload.length < BACKUP_MIN_ENVELOPE_BYTES) {
            throw new BackupSecurityError("Encrypted backup payload is truncated or malformed.", "BACKUP_DECRYPT_FAILED", 400);
        }
        const magic = payload.subarray(0, BACKUP_ENC_MAGIC.length);
        const version = payload[BACKUP_ENC_MAGIC.length];
        if (!magic.equals(BACKUP_ENC_MAGIC) || version !== BACKUP_ENC_VERSION) {
            throw new BackupSecurityError("Invalid or unsupported encrypted backup envelope header.", "BACKUP_DECRYPT_FAILED", 400);
        }
        const header = payload.subarray(0, BACKUP_HEADER_BYTES);
        const ivStart = BACKUP_HEADER_BYTES;
        const tagStart = ivStart + BACKUP_IV_BYTES;
        const ciphertextStart = tagStart + BACKUP_AUTH_TAG_BYTES;
        const iv = payload.subarray(ivStart, tagStart);
        const authTag = payload.subarray(tagStart, ciphertextStart);
        const ciphertext = payload.subarray(ciphertextStart);
        const aad = buildBackupAad(header, safeTenantId);
        const candidateBaseKeys = (0, crypto_config_1.getStorageDecryptionKeys)();
        for (const baseKey of candidateBaseKeys) {
            const derivedKey = deriveTenantBackupKey(baseKey, safeTenantId);
            try {
                const decipher = crypto_1.default.createDecipheriv("aes-256-gcm", derivedKey, iv);
                decipher.setAuthTag(authTag);
                decipher.setAAD(aad);
                const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
                const decompressed = zlib_1.default.gunzipSync(compressed);
                const parsed = JSON.parse(decompressed.toString("utf8"));
                if (!parsed || typeof parsed !== "object") {
                    throw new Error("Decrypted payload is not a JSON object.");
                }
                return parsed;
            }
            catch {
                // Try next candidate key in the rotation ring
            }
        }
        throw new BackupSecurityError("Failed to decrypt backup bundle: GCM authentication tag check failed (tampered ciphertext or unauthorized tenant).", "BACKUP_DECRYPT_FAILED", 403);
    }
    /**
     * Replicates an already-encrypted `.backup.enc` payload to S3/R2 when BACKUP_S3_BUCKET is configured.
     */
    static async uploadEncryptedBackupToS3(tenantId, backupId, encryptedPayload, checksumSha256) {
        const s3Config = getBackupS3Config();
        if (!s3Config)
            return null;
        const key = this.getBackupS3ObjectKey(tenantId, backupId);
        const client = getOrCreateS3Client(s3Config);
        await client.send(new client_s3_1.PutObjectCommand({
            Bucket: s3Config.bucket,
            Key: key,
            Body: encryptedPayload,
            ContentType: "application/octet-stream",
            ContentLength: encryptedPayload.length,
            Metadata: {
                "hrms-tenant-id": tenantId,
                "hrms-backup-id": backupId,
                "hrms-sha256": checksumSha256,
                "hrms-encryption": "aes-256-gcm",
            },
        }));
        return key;
    }
    /**
     * Checks whether an encrypted backup object exists in S3/R2 for the given tenant.
     */
    static async hasS3BackupObject(tenantId, backupId) {
        const s3Config = getBackupS3Config();
        if (!s3Config)
            return false;
        const key = this.getBackupS3ObjectKey(tenantId, backupId);
        const client = getOrCreateS3Client(s3Config);
        try {
            await client.send(new client_s3_1.HeadObjectCommand({
                Bucket: s3Config.bucket,
                Key: key,
            }));
            return true;
        }
        catch (err) {
            const code = err?.$metadata?.httpStatusCode || err?.name;
            if (code === 404 || code === "NotFound" || code === "NoSuchKey") {
                return false;
            }
            throw err;
        }
    }
    /**
     * Fetches and decrypts an encrypted backup object directly from S3/R2.
     */
    static async downloadAndDecryptBackupFromS3(tenantId, backupId) {
        const s3Config = getBackupS3Config();
        if (!s3Config)
            return null;
        const safeTenantId = assertValidTenantId(tenantId);
        const key = this.getBackupS3ObjectKey(safeTenantId, backupId);
        const client = getOrCreateS3Client(s3Config);
        try {
            const response = await client.send(new client_s3_1.GetObjectCommand({
                Bucket: s3Config.bucket,
                Key: key,
            }));
            if (!response.Body)
                return null;
            const bytes = await response.Body.transformToByteArray();
            return this.decryptBackupBundle(Buffer.from(bytes), safeTenantId);
        }
        catch (err) {
            const code = err?.$metadata?.httpStatusCode || err?.name;
            if (code === 404 || code === "NotFound" || code === "NoSuchKey") {
                return null;
            }
            throw err;
        }
    }
    /**
     * Issues a short-lived S3/R2 presigned download URL for the encrypted tenant backup,
     * strictly capped at `MAX_PRESIGNED_URL_TTL_SECONDS` (300 seconds).
     */
    static async getPresignedDownloadUrl(tenantId, backupId, expiresInSeconds = exports.MAX_PRESIGNED_URL_TTL_SECONDS) {
        const s3Config = getBackupS3Config();
        if (!s3Config) {
            throw new BackupSecurityError("Offsite S3/R2 backup storage is not configured (BACKUP_S3_BUCKET is unset).", "BACKUP_S3_NOT_CONFIGURED", 503);
        }
        const safeTenantId = assertValidTenantId(tenantId);
        const safeBackupId = assertValidBackupId(backupId);
        const key = this.getBackupS3ObjectKey(safeTenantId, safeBackupId);
        const cappedTtl = clampDownloadTtlSeconds(expiresInSeconds);
        const client = getOrCreateS3Client(s3Config);
        const downloadFileName = `${safeBackupId}${exports.BACKUP_ENCRYPTED_EXT}`;
        const command = new client_s3_1.GetObjectCommand({
            Bucket: s3Config.bucket,
            Key: key,
            ResponseContentDisposition: `attachment; filename="${downloadFileName}"`,
            ResponseContentType: "application/octet-stream",
            ResponseCacheControl: "no-store",
        });
        const url = await (0, s3_request_presigner_1.getSignedUrl)(client, command, {
            expiresIn: cappedTtl,
        });
        return {
            url,
            expiresInSeconds: cappedTtl,
            expiresAt: new Date(Date.now() + cappedTtl * 1000).toISOString(),
            bucket: s3Config.bucket,
            key,
            encrypted: true,
        };
    }
    /**
     * Issues a short-lived (<= 300s) HMAC-SHA256 download token bound to tenantId, backupId, and optional userId.
     */
    static issueDownloadToken(tenantId, backupId, userId, expiresInSeconds = exports.MAX_PRESIGNED_URL_TTL_SECONDS) {
        const safeTenantId = assertValidTenantId(tenantId);
        const safeBackupId = assertValidBackupId(backupId);
        const cappedTtl = clampDownloadTtlSeconds(expiresInSeconds);
        const expiresAtMs = Date.now() + cappedTtl * 1000;
        const actor = userId || "tenant-admin";
        const token = crypto_1.default
            .createHmac("sha256", (0, crypto_config_1.getFileSigningSecret)())
            .update(`backup-download:v1:${safeTenantId}:${safeBackupId}:${actor}:${expiresAtMs}`)
            .digest("hex");
        return {
            token,
            expiresAtMs,
            expiresAt: new Date(expiresAtMs).toISOString(),
            expiresInSeconds: cappedTtl,
        };
    }
    /**
     * Verifies a short-lived HMAC-SHA256 backup download token in constant time.
     */
    static verifyDownloadToken(tenantId, backupId, token, expiresAtMs, userId) {
        if (typeof token !== "string" || token.length === 0 || !Number.isFinite(expiresAtMs)) {
            return false;
        }
        const now = Date.now();
        if (now > expiresAtMs) {
            return false;
        }
        // Reject tokens claiming a lifetime beyond the 300s ceiling (+5s clock jitter allowance)
        if (expiresAtMs - now > exports.MAX_PRESIGNED_URL_TTL_SECONDS * 1000 + 5000) {
            return false;
        }
        let safeTenantId;
        let safeBackupId;
        try {
            safeTenantId = assertValidTenantId(tenantId);
            safeBackupId = assertValidBackupId(backupId);
        }
        catch {
            return false;
        }
        const actor = userId || "tenant-admin";
        const signingPayload = `backup-download:v1:${safeTenantId}:${safeBackupId}:${actor}:${expiresAtMs}`;
        try {
            const expected = crypto_1.default
                .createHmac("sha256", (0, crypto_config_1.getFileSigningSecret)())
                .update(signingPayload)
                .digest("hex");
            if ((0, crypto_config_1.timingSafeEqualHex)(token, expected)) {
                return true;
            }
        }
        catch {
            // Proceed to legacy rotation keys if active key resolution failed
        }
        for (const legacySecret of (0, crypto_config_1.getLegacyFileSigningSecrets)()) {
            const legacyExpected = crypto_1.default
                .createHmac("sha256", legacySecret)
                .update(signingPayload)
                .digest("hex");
            if ((0, crypto_config_1.timingSafeEqualHex)(token, legacyExpected)) {
                return true;
            }
        }
        return false;
    }
    /**
     * Generates an encrypted tenant-scoped backup export bundle.
     * Extracts data across tenant business tables, computes SHA-256 checksum,
     * writes AES-256-GCM `.backup.enc` to private storage (mode 0o600), and
     * optionally replicates the encrypted object to S3/R2.
     */
    static async createTenantBackup(tenantId, createdByUserId, actorContext) {
        const safeTenantId = assertValidTenantId(tenantId);
        const db = this.getDb();
        // Verify tenant exists
        const tenant = await db.tenant.findUnique({
            where: { id: safeTenantId },
            select: { id: true, slug: true, name: true },
        });
        if (!tenant) {
            throw new Error("Tenant workspace not found.");
        }
        // Query tenant-scoped tables strictly filtered by tenantId
        const [departments, leaveTypes, leaveRequests, announcements, todos, notes, customers, assetCategories,] = await Promise.all([
            db.department.findMany({ where: { tenantId: safeTenantId } }),
            db.leaveType.findMany({ where: { tenantId: safeTenantId } }),
            db.leaveRequest.findMany({ where: { tenantId: safeTenantId } }),
            db.announcement.findMany({ where: { tenantId: safeTenantId } }),
            db.workspaceTodo.findMany({ where: { tenantId: safeTenantId } }),
            db.workspaceNote.findMany({ where: { tenantId: safeTenantId } }),
            db.customer.findMany({ where: { tenantId: safeTenantId } }),
            db.assetCategory.findMany({ where: { tenantId: safeTenantId } }),
        ]);
        const data = {
            Department: departments,
            LeaveType: leaveTypes,
            LeaveRequest: leaveRequests,
            Announcement: announcements,
            WorkspaceTodo: todos,
            WorkspaceNote: notes,
            Customer: customers,
            AssetCategory: assetCategories,
        };
        const modelCounts = {};
        let totalRecords = 0;
        for (const [model, rows] of Object.entries(data)) {
            modelCounts[model] = rows.length;
            totalRecords += rows.length;
        }
        // Calculate SHA-256 checksum over the canonical data payload
        const dataString = JSON.stringify(data);
        const checksumSha256 = crypto_1.default.createHash("sha256").update(dataString).digest("hex");
        const backupId = `backup_${Date.now()}_${crypto_1.default.randomBytes(4).toString("hex")}`;
        const s3Enabled = this.isS3BackupEnabled();
        const storageKey = s3Enabled ? this.getBackupS3ObjectKey(safeTenantId, backupId) : undefined;
        const manifest = {
            version: "1.0.0",
            backupId,
            tenantId: safeTenantId,
            workspaceSlug: tenant.slug,
            createdAt: new Date().toISOString(),
            createdByUserId,
            modulesIncluded: Object.keys(data),
            modelCounts,
            checksumSha256,
            totalRecords,
            encrypted: true,
            encryptionAlgorithm: "aes-256-gcm",
            ...(storageKey ? { storageKey } : {}),
        };
        const bundle = { manifest, data };
        // Encrypt bundle in memory (gzip + AES-256-GCM bound to tenantId AAD) before touching disk or S3
        const encryptedPayload = this.encryptBackupBundle(bundle, safeTenantId);
        // Write encrypted artifact to isolated private tenant storage directory (mode 0o600)
        const tenantDir = this.ensureTenantDir(safeTenantId);
        const filePath = path_1.default.resolve(tenantDir, `${backupId}${exports.BACKUP_ENCRYPTED_EXT}`);
        if (!isStrictlyInsideDir(tenantDir, filePath)) {
            throw new BackupSecurityError("Security Violation: Computed backup file path escapes tenant directory.", "PATH_TRAVERSAL_BLOCKED", 400);
        }
        fs_1.default.writeFileSync(filePath, encryptedPayload, { mode: 0o600 });
        // Optional offsite S3/R2 replication of the encrypted ciphertext object
        let offsiteReplicated = false;
        if (s3Enabled) {
            await this.uploadEncryptedBackupToS3(safeTenantId, backupId, encryptedPayload, checksumSha256);
            offsiteReplicated = true;
        }
        // Record audit log
        await audit_service_1.AuditService.logMutation({
            tenantId: safeTenantId,
            actorId: createdByUserId,
            action: "backup.created",
            entityType: "Backup",
            entityId: backupId,
            ipAddress: actorContext?.ipAddress,
            userAgent: actorContext?.userAgent,
            metadata: {
                totalRecords,
                checksumSha256,
                encrypted: true,
                encryptionAlgorithm: "aes-256-gcm",
                offsiteReplicated,
                ...(storageKey ? { storageKey } : {}),
            },
        });
        // Queue outbox event
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId: safeTenantId,
            eventType: "backup.created",
            entityType: "Backup",
            entityId: backupId,
            actorId: createdByUserId,
            payload: { backupId, totalRecords, checksumSha256, encrypted: true, offsiteReplicated },
        });
        return bundle;
    }
    /**
     * Lists available backups for the given tenant workspace.
     * Supports both encrypted `.backup.enc` snapshots (`encrypted: true`) and
     * legacy unencrypted `.json` snapshots during transition (`encrypted: false`).
     */
    static listTenantBackups(tenantId) {
        const safeTenantId = assertValidTenantId(tenantId);
        const tenantDir = this.ensureTenantDir(safeTenantId);
        const files = fs_1.default.readdirSync(tenantDir);
        const list = [];
        const s3Enabled = this.isS3BackupEnabled();
        for (const file of files) {
            const isEncryptedFile = file.endsWith(exports.BACKUP_ENCRYPTED_EXT);
            const isLegacyJsonFile = !isEncryptedFile && file.endsWith(exports.BACKUP_LEGACY_JSON_EXT);
            if (!isEncryptedFile && !isLegacyJsonFile) {
                continue;
            }
            const fullPath = path_1.default.resolve(tenantDir, file);
            if (!isStrictlyInsideDir(tenantDir, fullPath)) {
                continue;
            }
            try {
                const lstat = fs_1.default.lstatSync(fullPath);
                if (!lstat.isFile() || lstat.isSymbolicLink()) {
                    continue;
                }
                let bundle;
                if (isEncryptedFile) {
                    const rawBuf = fs_1.default.readFileSync(fullPath);
                    bundle = this.decryptBackupBundle(rawBuf, safeTenantId);
                }
                else {
                    const rawStr = fs_1.default.readFileSync(fullPath, "utf-8");
                    bundle = JSON.parse(rawStr);
                }
                // Strict tenant ownership check before exposing metadata
                if (!bundle?.manifest || bundle.manifest.tenantId !== safeTenantId) {
                    continue;
                }
                list.push({
                    id: bundle.manifest.backupId,
                    filename: file,
                    sizeBytes: lstat.size,
                    sizeFormatted: formatBytes(lstat.size),
                    createdAt: bundle.manifest.createdAt,
                    modelCounts: bundle.manifest.modelCounts,
                    totalRecords: bundle.manifest.totalRecords,
                    checksumSha256: bundle.manifest.checksumSha256,
                    encrypted: isEncryptedFile,
                    ...(isEncryptedFile ? { encryptionAlgorithm: "aes-256-gcm" } : {}),
                    ...(isEncryptedFile && s3Enabled ? { offsiteReplicated: true } : {}),
                });
            }
            catch {
                // Skip invalid, tampered, or unreadable files
            }
        }
        return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    /**
     * Resolves a safe file path for a tenant backup with strict path-traversal rejection,
     * private-root enforcement, symlink containment, and tenant isolation.
     * Prefers encrypted `.backup.enc` and falls back to legacy `.json` during transition.
     *
     * Throws `BackupSecurityError` (400) on path traversal, null bytes, or illegal identifiers.
     * Returns `null` when a valid identifier does not exist on local disk.
     */
    static getTenantBackupFilePath(tenantId, backupId) {
        const safeTenantId = assertValidTenantId(tenantId);
        const safeBackupId = assertValidBackupId(backupId);
        const backupsRoot = getTenantBackupsRoot();
        const tenantDir = path_1.default.resolve(backupsRoot, safeTenantId);
        if (!isStrictlyInsideDir(backupsRoot, tenantDir)) {
            throw new BackupSecurityError("Security Violation: Resolved tenant directory escapes backup root.", "PATH_TRAVERSAL_BLOCKED", 400);
        }
        const candidates = [
            path_1.default.resolve(tenantDir, `${safeBackupId}${exports.BACKUP_ENCRYPTED_EXT}`),
            path_1.default.resolve(tenantDir, `${safeBackupId}${exports.BACKUP_LEGACY_JSON_EXT}`),
        ];
        const realTenantDir = fs_1.default.existsSync(tenantDir) ? fs_1.default.realpathSync(tenantDir) : tenantDir;
        for (const filePath of candidates) {
            if (!isStrictlyInsideDir(tenantDir, filePath)) {
                throw new BackupSecurityError("Security Violation: Backup path escapes tenant directory.", "PATH_TRAVERSAL_BLOCKED", 400);
            }
            if (fs_1.default.existsSync(filePath)) {
                const lstat = fs_1.default.lstatSync(filePath);
                if (lstat.isSymbolicLink() || !lstat.isFile()) {
                    throw new BackupSecurityError("Security Violation: Symbolic links and non-regular files are forbidden in backup storage.", "SYMLINK_FORBIDDEN", 400);
                }
                const realFilePath = fs_1.default.realpathSync(filePath);
                if (!isStrictlyInsideDir(realTenantDir, realFilePath)) {
                    throw new BackupSecurityError("Security Violation: Backup file realpath escapes tenant directory.", "PATH_TRAVERSAL_BLOCKED", 400);
                }
                return filePath;
            }
        }
        return null;
    }
    /**
     * Reads and decrypts (when `.backup.enc`) or parses (when legacy `.json`) a local tenant backup.
     */
    static readTenantBackupBundle(tenantId, backupId) {
        const safeTenantId = assertValidTenantId(tenantId);
        const filePath = this.getTenantBackupFilePath(safeTenantId, backupId);
        if (!filePath) {
            return null;
        }
        const isEncrypted = filePath.endsWith(exports.BACKUP_ENCRYPTED_EXT);
        const bundle = isEncrypted
            ? this.decryptBackupBundle(fs_1.default.readFileSync(filePath), safeTenantId)
            : JSON.parse(fs_1.default.readFileSync(filePath, "utf-8"));
        return {
            bundle,
            encrypted: isEncrypted,
            filePath,
            filename: path_1.default.basename(filePath),
        };
    }
    /**
     * Delete a tenant backup artifact from private local disk (and offsite S3/R2 when enabled).
     */
    static async deleteTenantBackup(tenantId, backupId, userId, actorContext) {
        const safeTenantId = assertValidTenantId(tenantId);
        const safeBackupId = assertValidBackupId(backupId);
        const filePath = this.getTenantBackupFilePath(safeTenantId, safeBackupId);
        let deletedAny = false;
        if (filePath && fs_1.default.existsSync(filePath)) {
            fs_1.default.unlinkSync(filePath);
            deletedAny = true;
        }
        const s3Config = getBackupS3Config();
        if (s3Config) {
            const key = this.getBackupS3ObjectKey(safeTenantId, safeBackupId);
            const client = getOrCreateS3Client(s3Config);
            try {
                const existedInS3 = await this.hasS3BackupObject(safeTenantId, safeBackupId);
                if (existedInS3) {
                    await client.send(new client_s3_1.DeleteObjectCommand({
                        Bucket: s3Config.bucket,
                        Key: key,
                    }));
                    deletedAny = true;
                }
            }
            catch (err) {
                if (!deletedAny) {
                    throw err;
                }
            }
        }
        if (!deletedAny) {
            return false;
        }
        await audit_service_1.AuditService.logMutation({
            tenantId: safeTenantId,
            actorId: userId,
            action: "backup.deleted",
            entityType: "Backup",
            entityId: safeBackupId,
            ipAddress: actorContext?.ipAddress,
            userAgent: actorContext?.userAgent,
        });
        return true;
    }
    /**
     * Validates cryptographic integrity (AES-256-GCM auth tag when encrypted on disk,
     * SHA-256 checksum over canonical data payload) and strict multi-tenant ownership
     * (`manifest.tenantId === tenantId` and per-record `tenantId` scoping).
     */
    static validateBackupBundle(tenantId, bundleOrId) {
        let safeTenantId;
        try {
            safeTenantId = assertValidTenantId(tenantId);
        }
        catch (err) {
            return { valid: false, error: err?.message || "Invalid tenant identifier." };
        }
        let bundle;
        let encrypted;
        if (typeof bundleOrId === "string") {
            try {
                const loaded = this.readTenantBackupBundle(safeTenantId, bundleOrId);
                if (!loaded) {
                    return { valid: false, error: "Backup file not found." };
                }
                bundle = loaded.bundle;
                encrypted = loaded.encrypted;
            }
            catch (err) {
                if (err instanceof BackupSecurityError) {
                    return { valid: false, error: err.message };
                }
                return { valid: false, error: "Corrupted backup file format." };
            }
        }
        else if (bundleOrId && typeof bundleOrId === "object") {
            bundle = bundleOrId;
            encrypted = bundle.manifest?.encrypted;
        }
        else {
            return { valid: false, error: "Missing backup bundle or backup identifier." };
        }
        if (!bundle.manifest || !bundle.data || typeof bundle.data !== "object") {
            return { valid: false, error: "Missing required manifest or data sections." };
        }
        // STRICT Multi-Tenant Isolation Check:
        // A backup generated by Tenant A can NEVER be restored into Tenant B.
        if (bundle.manifest.tenantId !== safeTenantId) {
            return {
                valid: false,
                error: `Cross-tenant restore forbidden. Backup belongs to workspace ${bundle.manifest.workspaceSlug} (${bundle.manifest.tenantId}), but active workspace is ${safeTenantId}.`,
            };
        }
        // Defense-in-depth: ensure no embedded data row references a foreign tenantId
        for (const [modelName, rows] of Object.entries(bundle.data)) {
            if (!Array.isArray(rows)) {
                return { valid: false, error: `Invalid backup data section for model '${modelName}'.` };
            }
            for (const row of rows) {
                if (row &&
                    typeof row === "object" &&
                    "tenantId" in row &&
                    row.tenantId !== undefined &&
                    row.tenantId !== null &&
                    row.tenantId !== safeTenantId) {
                    return {
                        valid: false,
                        error: `Cross-tenant record contamination detected in model '${modelName}'.`,
                    };
                }
            }
        }
        // Cryptographic SHA-256 Checksum Validation (constant-time comparison):
        if (typeof bundle.manifest.checksumSha256 !== "string" ||
            !/^[0-9a-fA-F]{64}$/.test(bundle.manifest.checksumSha256)) {
            return {
                valid: false,
                error: "Backup integrity check failed: missing or malformed SHA-256 checksum.",
            };
        }
        const recomputedHash = crypto_1.default
            .createHash("sha256")
            .update(JSON.stringify(bundle.data))
            .digest("hex");
        if (!(0, crypto_config_1.timingSafeEqualHex)(recomputedHash, bundle.manifest.checksumSha256.toLowerCase())) {
            return {
                valid: false,
                error: "Backup integrity check failed: SHA-256 checksum mismatch (corrupted or tampered data).",
            };
        }
        return { valid: true, bundle, encrypted };
    }
    /**
     * Resolves and validates a backup bundle from local encrypted/legacy storage,
     * in-memory payload, or offsite S3/R2 fallback.
     */
    static async resolveAndValidateBundle(tenantId, bundleOrId) {
        const safeTenantId = assertValidTenantId(tenantId);
        if (typeof bundleOrId === "string") {
            // Explicitly reject path traversal before attempting local or S3 lookup
            const safeBackupId = assertValidBackupId(bundleOrId);
            const localValidation = this.validateBackupBundle(safeTenantId, safeBackupId);
            if (localValidation.valid && localValidation.bundle) {
                return { bundle: localValidation.bundle, encrypted: localValidation.encrypted };
            }
            if (localValidation.error === "Backup file not found." && this.isS3BackupEnabled()) {
                const s3Bundle = await this.downloadAndDecryptBackupFromS3(safeTenantId, safeBackupId);
                if (s3Bundle) {
                    const s3Validation = this.validateBackupBundle(safeTenantId, s3Bundle);
                    if (!s3Validation.valid || !s3Validation.bundle) {
                        throw new BackupSecurityError(s3Validation.error || "Invalid backup bundle.", "BACKUP_VALIDATION_FAILED", 400);
                    }
                    return { bundle: s3Validation.bundle, encrypted: true };
                }
            }
            throw new BackupSecurityError(localValidation.error || "Invalid backup bundle.", "BACKUP_VALIDATION_FAILED", 400);
        }
        const validation = this.validateBackupBundle(safeTenantId, bundleOrId);
        if (!validation.valid || !validation.bundle) {
            throw new BackupSecurityError(validation.error || "Invalid backup bundle.", "BACKUP_VALIDATION_FAILED", 400);
        }
        return { bundle: validation.bundle, encrypted: validation.encrypted };
    }
    /**
     * Performs a safe dry-run simulation of restore.
     * Verifies SHA-256 checksum & tenant ownership before reporting affected records and conflicts.
     */
    static async dryRunRestore(tenantId, bundleOrId) {
        const safeTenantId = assertValidTenantId(tenantId);
        const { bundle, encrypted } = await this.resolveAndValidateBundle(safeTenantId, bundleOrId);
        const db = this.getDb();
        // Query existing record counts in target workspace
        const [depCount, leaveTypeCount, leaveReqCount, annCount, todoCount, noteCount, custCount, assetCatCount,] = await Promise.all([
            db.department.count({ where: { tenantId: safeTenantId } }),
            db.leaveType.count({ where: { tenantId: safeTenantId } }),
            db.leaveRequest.count({ where: { tenantId: safeTenantId } }),
            db.announcement.count({ where: { tenantId: safeTenantId } }),
            db.workspaceTodo.count({ where: { tenantId: safeTenantId } }),
            db.workspaceNote.count({ where: { tenantId: safeTenantId } }),
            db.customer.count({ where: { tenantId: safeTenantId } }),
            db.assetCategory.count({ where: { tenantId: safeTenantId } }),
        ]);
        const existingRecordCounts = {
            Department: depCount,
            LeaveType: leaveTypeCount,
            LeaveRequest: leaveReqCount,
            Announcement: annCount,
            WorkspaceTodo: todoCount,
            WorkspaceNote: noteCount,
            Customer: custCount,
            AssetCategory: assetCatCount,
        };
        const conflicts = [];
        if (depCount > 0 && (bundle.data.Department || []).length > 0) {
            conflicts.push(`Department: Target workspace already contains ${depCount} departments.`);
        }
        return {
            valid: true,
            backupId: bundle.manifest.backupId,
            sourceTenantId: bundle.manifest.tenantId,
            targetTenantId: safeTenantId,
            compatible: true,
            modelCounts: bundle.manifest.modelCounts,
            totalRecords: bundle.manifest.totalRecords,
            existingRecordCounts,
            conflictsDetected: conflicts,
            estimatedDurationMs: Math.max(50, bundle.manifest.totalRecords * 5),
            encrypted,
        };
    }
    /**
     * Alias for `restoreTenantBackup` matching the Plan 1.2 specification and `/restore/execute` route.
     */
    static async executeRestore(tenantId, bundleOrId, confirmationPhrase, userId, actorContext) {
        return this.restoreTenantBackup(tenantId, bundleOrId, confirmationPhrase, userId, actorContext);
    }
    /**
     * Executes a guarded restore for the tenant workspace.
     * Strict preconditions:
     * 1. Confirmation phrase matches: "CONFIRM_RESTORE_<workspaceSlug>"
     * 2. AES-256-GCM decryption (for `.backup.enc`) & SHA-256 checksum validation pass
     * 3. manifest.tenantId === targetTenantId (Never cross-tenant)
     * 4. Executed inside an interactive transaction with full audit logging
     */
    static async restoreTenantBackup(tenantId, bundleOrId, confirmationPhrase, userId, actorContext) {
        const safeTenantId = assertValidTenantId(tenantId);
        const db = this.getDb();
        const tenant = await db.tenant.findUnique({
            where: { id: safeTenantId },
            select: { id: true, slug: true },
        });
        if (!tenant) {
            throw new Error("Tenant workspace not found.");
        }
        const expectedPhrase = `CONFIRM_RESTORE_${tenant.slug}`;
        if (!(0, crypto_config_1.timingSafeEqualString)(String(confirmationPhrase || ""), expectedPhrase)) {
            throw new Error(`Confirmation phrase mismatch. Please enter '${expectedPhrase}' to authorize restoration.`);
        }
        const { bundle } = await this.resolveAndValidateBundle(safeTenantId, bundleOrId);
        // Execute restore inside transaction
        const restoredCounts = {};
        await db.$transaction(async (tx) => {
            // 1. Departments
            if (Array.isArray(bundle.data.Department)) {
                let count = 0;
                for (const item of bundle.data.Department) {
                    await tx.department.upsert({
                        where: { id: item.id },
                        create: { ...item, tenantId: safeTenantId },
                        update: { ...item, tenantId: safeTenantId },
                    });
                    count++;
                }
                restoredCounts.Department = count;
            }
            // 2. Leave Types
            if (Array.isArray(bundle.data.LeaveType)) {
                let count = 0;
                for (const item of bundle.data.LeaveType) {
                    await tx.leaveType.upsert({
                        where: { id: item.id },
                        create: { ...item, tenantId: safeTenantId },
                        update: { ...item, tenantId: safeTenantId },
                    });
                    count++;
                }
                restoredCounts.LeaveType = count;
            }
            // 3. Announcements
            if (Array.isArray(bundle.data.Announcement)) {
                let count = 0;
                for (const item of bundle.data.Announcement) {
                    await tx.announcement.upsert({
                        where: { id: item.id },
                        create: { ...item, tenantId: safeTenantId },
                        update: { ...item, tenantId: safeTenantId },
                    });
                    count++;
                }
                restoredCounts.Announcement = count;
            }
            // 4. Workspace Todos
            if (Array.isArray(bundle.data.WorkspaceTodo)) {
                let count = 0;
                for (const item of bundle.data.WorkspaceTodo) {
                    await tx.workspaceTodo.upsert({
                        where: { id: item.id },
                        create: { ...item, tenantId: safeTenantId },
                        update: { ...item, tenantId: safeTenantId },
                    });
                    count++;
                }
                restoredCounts.WorkspaceTodo = count;
            }
            // 5. Workspace Notes
            if (Array.isArray(bundle.data.WorkspaceNote)) {
                let count = 0;
                for (const item of bundle.data.WorkspaceNote) {
                    await tx.workspaceNote.upsert({
                        where: { id: item.id },
                        create: { ...item, tenantId: safeTenantId },
                        update: { ...item, tenantId: safeTenantId },
                    });
                    count++;
                }
                restoredCounts.WorkspaceNote = count;
            }
            // 6. Customers
            if (Array.isArray(bundle.data.Customer)) {
                let count = 0;
                for (const item of bundle.data.Customer) {
                    await tx.customer.upsert({
                        where: { id: item.id },
                        create: { ...item, tenantId: safeTenantId },
                        update: { ...item, tenantId: safeTenantId },
                    });
                    count++;
                }
                restoredCounts.Customer = count;
            }
            // 7. Asset Categories
            if (Array.isArray(bundle.data.AssetCategory)) {
                let count = 0;
                for (const item of bundle.data.AssetCategory) {
                    await tx.assetCategory.upsert({
                        where: { id: item.id },
                        create: { ...item, tenantId: safeTenantId },
                        update: { ...item, tenantId: safeTenantId },
                    });
                    count++;
                }
                restoredCounts.AssetCategory = count;
            }
        });
        await audit_service_1.AuditService.logMutation({
            tenantId: safeTenantId,
            actorId: userId,
            action: "backup.restored",
            entityType: "Backup",
            entityId: bundle.manifest.backupId,
            ipAddress: actorContext?.ipAddress,
            userAgent: actorContext?.userAgent,
            metadata: { restoredCounts, checksumSha256: bundle.manifest.checksumSha256 },
        });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId: safeTenantId,
            eventType: "backup.restored",
            entityType: "Backup",
            entityId: bundle.manifest.backupId,
            actorId: userId,
            payload: { backupId: bundle.manifest.backupId, restoredCounts },
        });
        return {
            success: true,
            backupId: bundle.manifest.backupId,
            restoredCounts,
            message: "Workspace restoration completed successfully.",
        };
    }
    /**
     * Get policy configuration
     */
    static async getBackupPolicy(_tenantId) {
        return DEFAULT_POLICY;
    }
    /**
     * Update policy configuration
     */
    static async updateBackupPolicy(tenantId, policy, userId) {
        const safeTenantId = assertValidTenantId(tenantId);
        const updated = { ...DEFAULT_POLICY, ...policy };
        await audit_service_1.AuditService.logMutation({
            tenantId: safeTenantId,
            actorId: userId,
            action: "backup.policy_updated",
            entityType: "BackupPolicy",
            entityId: safeTenantId,
            metadata: updated,
        });
        return updated;
    }
}
exports.BackupRestoreService = BackupRestoreService;
