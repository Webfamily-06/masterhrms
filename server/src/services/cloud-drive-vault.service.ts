import crypto from "crypto";
import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { getSettingsEncryptionKeys, timingSafeEqualHex } from "../lib/crypto-config";
import { CredentialVaultService } from "./security/credential-vault.service";
import {
  assertSafeOutboundUrl,
  type DnsLookupFn,
  type SsrfGuardOptions,
} from "./security/ssrf-guard.service";
import { HtmlSanitizerService } from "./security/html-sanitizer.service";

/**
 * MASTERHRMS — Unified 4-Provider Cloud Storage OAuth Vault, Expiring Public File Shares
 * & Versioned XSS-Safe Knowledge Base Service
 *
 * Consolidates WorkDo's Cloud Storage (Google Drive, OneDrive, Dropbox, Box),
 * File Sharing, Document Templates, and Internal Knowledge Base add-ons into:
 *  1. Vault-encrypted Cloud Storage OAuth Hub (AES-256-GCM bound to
 *     `${tenantId}:cloud_drive:${providerKey}` AAD, PKCE S256 OAuth start,
 *     masked reads, and SSRF validation on custom endpoints & indexed file links).
 *  2. Expiring Password-Protected Public File Shares (SHA-256 hashed-only tokens,
 *     salted `crypto.scryptSync` + `crypto.timingSafeEqual` password verification,
 *     HTTP 401 on wrong password, HTTP 410 on expiry / download cap / revocation).
 *  3. Knowledge Base Revision & Helpfulness Engine (`KbRevisionService`) with
 *     `HtmlSanitizerService` XSS stripping, incremental SHA-256 hashed revisions,
 *     append-only one-click rollback, and voter-deduplicated helpfulness scoring.
 */

export const CLOUD_DRIVE_KB_SETTING_GROUP = "cloud_drive_kb";

const KEY_CLOUD_DRIVES = "cloud_drives";
const KEY_CLOUD_DRIVE_PKCE = "cloud_drive_pkce";
const KEY_CLOUD_DRIVE_FILES = "cloud_drive_files";
const KEY_PUBLIC_SHARES = "public_shares";
const KEY_KB_REVISIONS = "kb_revisions";
const KEY_KB_VOTES = "kb_votes";

const PKCE_SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes
const DEFAULT_SHARE_EXPIRES_IN_HOURS = 24;
const MAX_SHARE_EXPIRES_IN_HOURS = 24 * 365; // 1 year
const MAX_ACCESS_AUDIT_ENTRIES = 200;

function getDb(): any {
  return (rawPrisma || proxiedPrisma) as any;
}

// ─── Error Taxonomy ──────────────────────────────────────────────────────────

export type CloudDriveVaultErrorCode =
  | "INVALID_TENANT"
  | "UNKNOWN_PROVIDER"
  | "INVALID_CONFIG"
  | "DRIVE_NOT_CONFIGURED"
  | "INVALID_OAUTH_STATE"
  | "INVALID_OAUTH_CALLBACK"
  | "PKCE_SESSION_NOT_FOUND"
  | "OAUTH_TOKEN_EXCHANGE_FAILED"
  | "INVALID_FILE_LINK"
  | "INVALID_SHARE_INPUT"
  | "SHARE_NOT_FOUND"
  | "SHARE_EXPIRED"
  | "SHARE_REVOKED"
  | "SHARE_DOWNLOAD_LIMIT_REACHED"
  | "INVALID_SHARE_PASSWORD"
  | "INVALID_KB_INPUT"
  | "REVISION_NOT_FOUND";

export class CloudDriveVaultError extends Error {
  public readonly code: CloudDriveVaultErrorCode;
  public readonly statusCode: number;

  constructor(code: CloudDriveVaultErrorCode, message: string, statusCode = 400) {
    super(message);
    this.name = "CloudDriveVaultError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

// ─── Cloud Storage Provider Catalog (Exact 4 Providers) ──────────────────────

export const CLOUD_STORAGE_PROVIDER_KEYS = [
  "google_drive",
  "onedrive",
  "dropbox",
  "box",
] as const;

export type CloudStorageProviderKey = (typeof CLOUD_STORAGE_PROVIDER_KEYS)[number];

export interface CloudStorageProviderDefinition {
  providerKey: CloudStorageProviderKey;
  name: string;
  description: string;
  authorizationUrl: string;
  tokenEndpoint: string;
  defaultScopes: readonly string[];
  requiredConfigFields: readonly string[];
  optionalConfigFields: readonly string[];
  extraAuthorizeParams?: Readonly<Record<string, string>>;
}

export const CLOUD_STORAGE_PROVIDERS: readonly CloudStorageProviderDefinition[] = [
  {
    providerKey: "google_drive",
    name: "Google Drive",
    description:
      "Google Workspace Drive OAuth 2.0 + PKCE S256 vault integration for enterprise document sync and unified search.",
    authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenEndpoint: "https://oauth2.googleapis.com/token",
    defaultScopes: [
      "https://www.googleapis.com/auth/drive.file",
      "https://www.googleapis.com/auth/userinfo.email",
    ],
    requiredConfigFields: ["clientId", "clientSecret"],
    optionalConfigFields: ["accessToken", "refreshToken", "accountEmail", "customEndpointUrl", "rootFolderPath"],
    extraAuthorizeParams: {
      access_type: "offline",
      prompt: "consent",
    },
  },
  {
    providerKey: "onedrive",
    name: "Microsoft OneDrive",
    description:
      "Microsoft 365 OneDrive & SharePoint Graph OAuth 2.0 + PKCE S256 connector with encrypted token storage.",
    authorizationUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenEndpoint: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    defaultScopes: ["Files.ReadWrite", "User.Read", "offline_access"],
    requiredConfigFields: ["clientId", "clientSecret"],
    optionalConfigFields: ["accessToken", "refreshToken", "accountEmail", "customEndpointUrl", "rootFolderPath"],
  },
  {
    providerKey: "dropbox",
    name: "Dropbox",
    description:
      "Dropbox Business OAuth 2.0 + PKCE S256 vault connector for shared team folders and file indexing.",
    authorizationUrl: "https://www.dropbox.com/oauth2/authorize",
    tokenEndpoint: "https://api.dropboxapi.com/oauth2/token",
    defaultScopes: [
      "files.metadata.read",
      "files.content.read",
      "files.content.write",
      "account_info.read",
    ],
    requiredConfigFields: ["clientId", "clientSecret"],
    optionalConfigFields: ["accessToken", "refreshToken", "accountEmail", "customEndpointUrl", "rootFolderPath"],
    extraAuthorizeParams: {
      token_access_type: "offline",
    },
  },
  {
    providerKey: "box",
    name: "Box",
    description:
      "Box Enterprise Content Cloud OAuth 2.0 + PKCE S256 integration for governed document workflows.",
    authorizationUrl: "https://account.box.com/api/oauth2/authorize",
    tokenEndpoint: "https://api.box.com/oauth2/token",
    defaultScopes: ["root_readwrite"],
    requiredConfigFields: ["clientId", "clientSecret"],
    optionalConfigFields: ["accessToken", "refreshToken", "accountEmail", "customEndpointUrl", "rootFolderPath"],
  },
] as const;

export const CLOUD_STORAGE_PROVIDERS_BY_KEY: Readonly<
  Record<CloudStorageProviderKey, CloudStorageProviderDefinition>
> = CLOUD_STORAGE_PROVIDERS.reduce(
  (acc, def) => {
    acc[def.providerKey] = def;
    return acc;
  },
  {} as Record<CloudStorageProviderKey, CloudStorageProviderDefinition>
);

// ─── Data Models & Contracts ─────────────────────────────────────────────────

export interface CloudDriveSecretBundle {
  clientSecret?: string;
  accessToken?: string;
  refreshToken?: string;
}

export interface StoredCloudDriveRecord {
  tenantId: string;
  providerKey: CloudStorageProviderKey;
  clientId: string;
  enabled: boolean;
  accountEmail: string | null;
  customEndpointUrl: string | null;
  rootFolderPath: string;
  scopes: string[];
  /** AES-256-GCM versioned Vault envelope (`v1:<iv>:<tag>:<cipher>`). Plaintext secrets are NEVER stored. */
  encryptedSecrets: string | null;
  hasClientSecret: boolean;
  maskedClientSecret: string;
  hasAccessToken: boolean;
  maskedAccessToken: string;
  hasRefreshToken: boolean;
  maskedRefreshToken: string;
  connectedAt: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface MaskedCloudDriveConfig {
  providerKey: CloudStorageProviderKey;
  name: string;
  description: string;
  authorizationUrl: string;
  tokenEndpoint: string;
  defaultScopes: readonly string[];
  requiredConfigFields: readonly string[];
  enabled: boolean;
  configured: boolean;
  connected: boolean;
  clientId: string | null;
  accountEmail: string | null;
  customEndpointUrl: string | null;
  rootFolderPath: string;
  scopes: string[];
  syncedFileCount: number;
  hasClientSecret: boolean;
  maskedClientSecret: string;
  hasAccessToken: boolean;
  maskedAccessToken: string;
  hasRefreshToken: boolean;
  maskedRefreshToken: string;
  connectedAt: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface SaveCloudDriveConfigInput {
  clientId?: string | null;
  clientSecret?: string | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  accountEmail?: string | null;
  customEndpointUrl?: string | null;
  rootFolderPath?: string | null;
  scopes?: string[];
  enabled?: boolean;
}

export interface StoredPkceSession {
  id: string;
  tenantId: string;
  providerKey: CloudStorageProviderKey;
  stateHash: string;
  /** Vault-encrypted PKCE verifier bound to `${tenantId}:cloud_drive_pkce:${providerKey}`. */
  encryptedCodeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  redirectUri: string;
  createdAt: string;
  expiresAt: string;
}

export interface OAuthPkceStartResult {
  providerKey: CloudStorageProviderKey;
  authorizeUrl: string;
  state: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  expiresAt: string;
}

export interface IndexCloudFileInput {
  externalFileId: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
  webUrl: string;
  folderPath?: string;
}

export interface IndexedCloudFile {
  id: string;
  tenantId: string;
  providerKey: CloudStorageProviderKey;
  externalFileId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  webUrl: string;
  folderPath: string;
  indexedAt: string;
  updatedAt: string;
}

export interface ShareAccessAuditEntry {
  accessedAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  downloadNumber: number;
}

export interface StoredPublicFileShare {
  id: string;
  tenantId: string;
  /** Strictly SHA-256 hex digest of raw URL-safe share token. Raw token is NEVER stored. */
  tokenHash: string;
  fileName: string;
  fileId: string | null;
  storageProvider: string;
  mimeType: string;
  sizeBytes: number;
  requiresPassword: boolean;
  /** Strictly `<saltHex>:<scryptHashHex>` (32-byte scrypt key). Plaintext password is NEVER stored. */
  passwordHash: string | null;
  maxDownloads: number | null;
  downloadCount: number;
  expiresAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  createdBy: string | null;
  createdAt: string;
  lastAccessedAt: string | null;
  accessLog: ShareAccessAuditEntry[];
}

export interface CreateSecureShareInput {
  fileName: string;
  fileId?: string | null;
  storageProvider?: string;
  mimeType?: string;
  sizeBytes?: number;
  password?: string | null;
  maxDownloads?: number | null;
  expiresInHours?: number | null;
  expiresAt?: string | Date | null;
  createdBy?: string | null;
}

export type PublicShareStatus = "active" | "expired" | "exhausted" | "revoked";

export interface SafePublicShareSummary {
  id: string;
  fileName: string;
  fileId: string | null;
  storageProvider: string;
  mimeType: string;
  sizeBytes: number;
  requiresPassword: boolean;
  maxDownloads: number | null;
  downloadCount: number;
  remainingDownloads: number | null;
  expiresAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  status: PublicShareStatus;
  createdBy: string | null;
  createdAt: string;
  lastAccessedAt: string | null;
  accessCount: number;
}

export interface CreateSecureShareResult {
  share: SafePublicShareSummary;
  /** Returned ONCE at creation time; only its SHA-256 hash is persisted. */
  token: string;
  shareUrl: string;
}

export interface PublicShareMetadata {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  requiresPassword: boolean;
  remainingDownloads: number | null;
  expiresAt: string | null;
}

export interface AccessPublicShareInput {
  password?: string;
  ipAddress?: string;
  userAgent?: string;
  now?: Date;
}

export interface AuthorizedShareDownloadEnvelope {
  authorized: true;
  shareId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  downloadNumber: number;
  remainingDownloads: number | null;
  expiresAt: string | null;
  accessedAt: string;
  downloadGrant: {
    grantId: string;
    issuedAt: string;
    expiresAt: string;
    contentDisposition: string;
  };
}

export interface KbArticleRevision {
  id: string;
  tenantId: string;
  articleId: string;
  version: number;
  versionLabel: string;
  title: string;
  summary?: string;
  content: string;
  contentHash: string;
  editedBy: string;
  changeNote: string | null;
  restoredFromRevisionId: string | null;
  createdAt: string;
}

export interface RecordKbRevisionInput {
  title: string;
  content: string;
  summary?: string;
  changeNote?: string;
  editedBy?: string;
  restoredFromRevisionId?: string | null;
}

export interface KbRollbackResult {
  restoredFrom: KbArticleRevision;
  revision: KbArticleRevision;
  title: string;
  content: string;
  summary?: string;
}

export interface StoredKbArticleVotes {
  articleId: string;
  votesByVoter: Record<string, boolean>;
  updatedAt: string;
}

export interface KbArticleVoteResult {
  articleId: string;
  helpfulCount: number;
  unhelpfulCount: number;
  totalVotes: number;
  helpfulRatio: number;
  voterHelpful?: boolean;
}

// ─── Persistence Store Interface (Prisma Setting + In-Memory Injectable) ─────

export interface ShareTokenLookupMatch {
  tenantId: string;
  share: StoredPublicFileShare;
}

export interface CloudDriveKbStore {
  loadCloudDrives(tenantId: string): Promise<Record<string, StoredCloudDriveRecord>>;
  saveCloudDrives(
    tenantId: string,
    drives: Record<string, StoredCloudDriveRecord>,
    actorId?: string | null
  ): Promise<void>;

  loadPkceSessions(tenantId: string): Promise<StoredPkceSession[]>;
  savePkceSessions(
    tenantId: string,
    sessions: StoredPkceSession[],
    actorId?: string | null
  ): Promise<void>;

  loadIndexedFiles(tenantId: string): Promise<IndexedCloudFile[]>;
  saveIndexedFiles(
    tenantId: string,
    files: IndexedCloudFile[],
    actorId?: string | null
  ): Promise<void>;

  loadShares(tenantId: string): Promise<StoredPublicFileShare[]>;
  saveShares(
    tenantId: string,
    shares: StoredPublicFileShare[],
    actorId?: string | null
  ): Promise<void>;
  findShareByTokenHash(tokenHash: string): Promise<ShareTokenLookupMatch | null>;

  loadKbRevisions(tenantId: string): Promise<Record<string, KbArticleRevision[]>>;
  saveKbRevisions(
    tenantId: string,
    revisionsByArticle: Record<string, KbArticleRevision[]>,
    actorId?: string | null
  ): Promise<void>;

  loadKbVotes(tenantId: string): Promise<Record<string, StoredKbArticleVotes>>;
  saveKbVotes(
    tenantId: string,
    votesByArticle: Record<string, StoredKbArticleVotes>,
    actorId?: string | null
  ): Promise<void>;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function isStrictSha256Hex(value: unknown): value is string {
  return typeof value === "string" && value.length === 64 && /^[0-9a-f]{64}$/i.test(value);
}

function constantTimeTokenHashEquals(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!isStrictSha256Hex(a) || !isStrictSha256Hex(b)) {
    return false;
  }
  return timingSafeEqualHex(a.toLowerCase(), b.toLowerCase());
}

function validateTenantId(tenantId: string): string {
  if (typeof tenantId !== "string") {
    throw new CloudDriveVaultError("INVALID_TENANT", "tenantId must be a non-empty string.", 400);
  }
  const clean = tenantId.trim();
  if (!clean || clean === "default" || clean.includes(":") || clean.includes("\0")) {
    throw new CloudDriveVaultError(
      "INVALID_TENANT",
      "Valid isolated tenantId is required and cannot contain ':' or null characters.",
      400
    );
  }
  return clean;
}

function assertProviderKey(providerKey: string): CloudStorageProviderKey {
  const normalized = typeof providerKey === "string" ? providerKey.trim().toLowerCase() : "";
  if (
    !Object.prototype.hasOwnProperty.call(CLOUD_STORAGE_PROVIDERS_BY_KEY, normalized)
  ) {
    throw new CloudDriveVaultError(
      "UNKNOWN_PROVIDER",
      `Unsupported cloud storage provider '${String(providerKey)}'. Expected one of: ${CLOUD_STORAGE_PROVIDER_KEYS.join(", ")}.`,
      400
    );
  }
  return normalized as CloudStorageProviderKey;
}

function buildDriveVaultNamespace(providerKey: CloudStorageProviderKey): string {
  return `cloud_drive:${providerKey}`;
}

function buildPkceVaultNamespace(providerKey: CloudStorageProviderKey): string {
  return `cloud_drive_pkce:${providerKey}`;
}

let cachedOAuthStateKey: { fingerprint: string; key: Buffer } | null = null;

function deriveOAuthStateSigningKey(): Buffer {
  const fingerprint = [
    process.env.NODE_ENV || "",
    process.env.SETTINGS_ENCRYPTION_KEY || "",
    process.env.ENCRYPTION_KEY || "",
    process.env.JWT_SECRET || "",
  ].join("\0");

  if (cachedOAuthStateKey && cachedOAuthStateKey.fingerprint === fingerprint) {
    return cachedOAuthStateKey.key;
  }

  const { active } = getSettingsEncryptionKeys();
  const derived = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      active,
      Buffer.from("master-hrms-cloud-drive-oauth-state-salt-v1", "utf8"),
      Buffer.from("master-hrms-cloud-drive-oauth-state-hmac-v1", "utf8"),
      32
    )
  );
  cachedOAuthStateKey = { fingerprint, key: derived };
  return derived;
}

function signOAuthState(payload: {
  n: string;
  t: string;
  p: CloudStorageProviderKey;
  exp: number;
}): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", deriveOAuthStateSigningKey())
    .update(encodedPayload, "utf8")
    .digest("base64url");
  return `${encodedPayload}.${sig}`;
}

function hashSharePassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

function verifySharePassword(password: string, storedHash: string): boolean {
  if (typeof password !== "string" || typeof storedHash !== "string") {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !isStrictSha256Hex(expectedHex)) {
    return false;
  }
  const derivedBuf = crypto.scryptSync(password, salt, 32);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function computeShareStatus(share: StoredPublicFileShare, now: Date): PublicShareStatus {
  if (share.revokedAt) {
    return "revoked";
  }
  if (share.expiresAt && now.getTime() >= new Date(share.expiresAt).getTime()) {
    return "expired";
  }
  if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads) {
    return "exhausted";
  }
  return "active";
}

function toSafeShareSummary(share: StoredPublicFileShare, now = new Date()): SafePublicShareSummary {
  const remainingDownloads =
    share.maxDownloads === null ? null : Math.max(0, share.maxDownloads - share.downloadCount);
  return {
    id: share.id,
    fileName: share.fileName,
    fileId: share.fileId,
    storageProvider: share.storageProvider,
    mimeType: share.mimeType,
    sizeBytes: share.sizeBytes,
    requiresPassword: share.requiresPassword,
    maxDownloads: share.maxDownloads,
    downloadCount: share.downloadCount,
    remainingDownloads,
    expiresAt: share.expiresAt,
    revokedAt: share.revokedAt,
    revokedBy: share.revokedBy,
    status: computeShareStatus(share, now),
    createdBy: share.createdBy,
    createdAt: share.createdAt,
    lastAccessedAt: share.lastAccessedAt,
    accessCount: Array.isArray(share.accessLog) ? share.accessLog.length : share.downloadCount,
  };
}

function assertShareAccessible(share: StoredPublicFileShare, now: Date): void {
  if (share.revokedAt) {
    throw new CloudDriveVaultError("SHARE_REVOKED", "This public share link has been revoked.", 410);
  }
  if (share.expiresAt && now.getTime() >= new Date(share.expiresAt).getTime()) {
    throw new CloudDriveVaultError("SHARE_EXPIRED", "This public share link has expired.", 410);
  }
  if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads) {
    throw new CloudDriveVaultError(
      "SHARE_DOWNLOAD_LIMIT_REACHED",
      "This public share link has reached its maximum download limit.",
      410
    );
  }
}

function toMaskedCloudDriveView(
  def: CloudStorageProviderDefinition,
  record: StoredCloudDriveRecord | undefined,
  syncedFileCount: number
): MaskedCloudDriveConfig {
  const configured = Boolean(record?.clientId && record?.hasClientSecret);
  const connected = Boolean(
    record?.enabled && configured && (record?.hasAccessToken || record?.hasRefreshToken)
  );
  return {
    providerKey: def.providerKey,
    name: def.name,
    description: def.description,
    authorizationUrl: def.authorizationUrl,
    tokenEndpoint: def.tokenEndpoint,
    defaultScopes: def.defaultScopes,
    requiredConfigFields: def.requiredConfigFields,
    enabled: Boolean(record?.enabled),
    configured,
    connected,
    clientId: record?.clientId || null,
    accountEmail: record?.accountEmail || null,
    customEndpointUrl: record?.customEndpointUrl || null,
    rootFolderPath: record?.rootFolderPath || "/",
    scopes: record?.scopes && record.scopes.length > 0 ? [...record.scopes] : [...def.defaultScopes],
    syncedFileCount,
    hasClientSecret: Boolean(record?.hasClientSecret),
    maskedClientSecret: record?.maskedClientSecret || "",
    hasAccessToken: Boolean(record?.hasAccessToken),
    maskedAccessToken: record?.maskedAccessToken || "",
    hasRefreshToken: Boolean(record?.hasRefreshToken),
    maskedRefreshToken: record?.maskedRefreshToken || "",
    connectedAt: record?.connectedAt || null,
    updatedAt: record?.updatedAt || null,
    updatedBy: record?.updatedBy || null,
  };
}

// ─── Prisma Setting Persistence Store ────────────────────────────────────────

export class PrismaCloudDriveKbStore implements CloudDriveKbStore {
  private async readSetting<T>(tenantId: string, key: string, fallback: T): Promise<T> {
    const db = getDb();
    if (!db?.setting?.findFirst) return deepClone(fallback);
    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: CLOUD_DRIVE_KB_SETTING_GROUP,
        key,
      },
    });
    if (!row?.valueJson || typeof row.valueJson !== "object") {
      return deepClone(fallback);
    }
    const payload = row.valueJson as any;
    if (payload.data !== undefined) {
      return deepClone(payload.data as T);
    }
    return deepClone(fallback);
  }

  private async writeSetting<T>(
    tenantId: string,
    key: string,
    data: T,
    actorId?: string | null
  ): Promise<void> {
    const db = getDb();
    if (!db?.setting) return;
    const valueJson = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      data: deepClone(data),
    };

    if (typeof db.setting.upsert === "function") {
      await db.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key,
          },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: CLOUD_DRIVE_KB_SETTING_GROUP,
          key,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
          updatedBy: actorId || null,
        },
        update: {
          group: CLOUD_DRIVE_KB_SETTING_GROUP,
          valueJson: valueJson as any,
          updatedBy: actorId || null,
        },
      });
      return;
    }

    const existing = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: CLOUD_DRIVE_KB_SETTING_GROUP,
        key,
      },
    });
    if (existing) {
      await db.setting.update({
        where: { id: existing.id },
        data: { valueJson: valueJson as any, updatedBy: actorId || null, version: { increment: 1 } },
      });
    } else {
      await db.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: CLOUD_DRIVE_KB_SETTING_GROUP,
          key,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
          version: 1,
          updatedBy: actorId || null,
        },
      });
    }
  }

  async loadCloudDrives(tenantId: string): Promise<Record<string, StoredCloudDriveRecord>> {
    return this.readSetting<Record<string, StoredCloudDriveRecord>>(tenantId, KEY_CLOUD_DRIVES, {});
  }

  async saveCloudDrives(
    tenantId: string,
    drives: Record<string, StoredCloudDriveRecord>,
    actorId?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, KEY_CLOUD_DRIVES, drives, actorId);
  }

  async loadPkceSessions(tenantId: string): Promise<StoredPkceSession[]> {
    return this.readSetting<StoredPkceSession[]>(tenantId, KEY_CLOUD_DRIVE_PKCE, []);
  }

  async savePkceSessions(
    tenantId: string,
    sessions: StoredPkceSession[],
    actorId?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, KEY_CLOUD_DRIVE_PKCE, sessions, actorId);
  }

  async loadIndexedFiles(tenantId: string): Promise<IndexedCloudFile[]> {
    return this.readSetting<IndexedCloudFile[]>(tenantId, KEY_CLOUD_DRIVE_FILES, []);
  }

  async saveIndexedFiles(
    tenantId: string,
    files: IndexedCloudFile[],
    actorId?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, KEY_CLOUD_DRIVE_FILES, files, actorId);
  }

  async loadShares(tenantId: string): Promise<StoredPublicFileShare[]> {
    return this.readSetting<StoredPublicFileShare[]>(tenantId, KEY_PUBLIC_SHARES, []);
  }

  async saveShares(
    tenantId: string,
    shares: StoredPublicFileShare[],
    actorId?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, KEY_PUBLIC_SHARES, shares, actorId);
  }

  async findShareByTokenHash(tokenHash: string): Promise<ShareTokenLookupMatch | null> {
    if (!isStrictSha256Hex(tokenHash)) return null;
    const db = getDb();
    if (!db?.setting?.findMany) return null;
    const rows = await db.setting.findMany({
      where: {
        scope: "TENANT",
        group: CLOUD_DRIVE_KB_SETTING_GROUP,
        key: KEY_PUBLIC_SHARES,
      },
    });

    for (const row of rows) {
      const tenantId = row.scopeId;
      if (!tenantId) continue;
      const shares = Array.isArray((row.valueJson as any)?.data)
        ? ((row.valueJson as any).data as StoredPublicFileShare[])
        : [];
      for (const share of shares) {
        if (constantTimeTokenHashEquals(share.tokenHash, tokenHash)) {
          return {
            tenantId,
            share: deepClone(share),
          };
        }
      }
    }

    return null;
  }

  async loadKbRevisions(tenantId: string): Promise<Record<string, KbArticleRevision[]>> {
    return this.readSetting<Record<string, KbArticleRevision[]>>(tenantId, KEY_KB_REVISIONS, {});
  }

  async saveKbRevisions(
    tenantId: string,
    revisionsByArticle: Record<string, KbArticleRevision[]>,
    actorId?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, KEY_KB_REVISIONS, revisionsByArticle, actorId);
  }

  async loadKbVotes(tenantId: string): Promise<Record<string, StoredKbArticleVotes>> {
    return this.readSetting<Record<string, StoredKbArticleVotes>>(tenantId, KEY_KB_VOTES, {});
  }

  async saveKbVotes(
    tenantId: string,
    votesByArticle: Record<string, StoredKbArticleVotes>,
    actorId?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, KEY_KB_VOTES, votesByArticle, actorId);
  }
}

// ─── Injectable Serialized In-Memory Store (Deterministic Tests) ─────────────

export class InMemoryCloudDriveKbStore implements CloudDriveKbStore {
  private readonly backing: Map<string, string>;

  constructor(backing?: Map<string, string>) {
    this.backing = backing || new Map<string, string>();
  }

  private bucketKey(tenantId: string, key: string): string {
    return `${tenantId}::${key}`;
  }

  private read<T>(tenantId: string, key: string, fallback: T): T {
    const raw = this.backing.get(this.bucketKey(tenantId, key));
    if (!raw) return deepClone(fallback);
    return JSON.parse(raw) as T;
  }

  private write<T>(tenantId: string, key: string, value: T): void {
    this.backing.set(this.bucketKey(tenantId, key), JSON.stringify(value));
  }

  async loadCloudDrives(tenantId: string): Promise<Record<string, StoredCloudDriveRecord>> {
    return this.read<Record<string, StoredCloudDriveRecord>>(tenantId, KEY_CLOUD_DRIVES, {});
  }

  async saveCloudDrives(
    tenantId: string,
    drives: Record<string, StoredCloudDriveRecord>
  ): Promise<void> {
    this.write(tenantId, KEY_CLOUD_DRIVES, drives);
  }

  async loadPkceSessions(tenantId: string): Promise<StoredPkceSession[]> {
    return this.read<StoredPkceSession[]>(tenantId, KEY_CLOUD_DRIVE_PKCE, []);
  }

  async savePkceSessions(tenantId: string, sessions: StoredPkceSession[]): Promise<void> {
    this.write(tenantId, KEY_CLOUD_DRIVE_PKCE, sessions);
  }

  async loadIndexedFiles(tenantId: string): Promise<IndexedCloudFile[]> {
    return this.read<IndexedCloudFile[]>(tenantId, KEY_CLOUD_DRIVE_FILES, []);
  }

  async saveIndexedFiles(tenantId: string, files: IndexedCloudFile[]): Promise<void> {
    this.write(tenantId, KEY_CLOUD_DRIVE_FILES, files);
  }

  async loadShares(tenantId: string): Promise<StoredPublicFileShare[]> {
    return this.read<StoredPublicFileShare[]>(tenantId, KEY_PUBLIC_SHARES, []);
  }

  async saveShares(tenantId: string, shares: StoredPublicFileShare[]): Promise<void> {
    this.write(tenantId, KEY_PUBLIC_SHARES, shares);
  }

  async findShareByTokenHash(tokenHash: string): Promise<ShareTokenLookupMatch | null> {
    if (!isStrictSha256Hex(tokenHash)) return null;
    const suffix = `::${KEY_PUBLIC_SHARES}`;
    for (const [key, serialized] of this.backing.entries()) {
      if (!key.endsWith(suffix)) continue;
      const tenantId = key.slice(0, -suffix.length);
      const shares = JSON.parse(serialized) as StoredPublicFileShare[];
      if (!Array.isArray(shares)) continue;
      for (const share of shares) {
        if (constantTimeTokenHashEquals(share.tokenHash, tokenHash)) {
          return { tenantId, share: deepClone(share) };
        }
      }
    }
    return null;
  }

  async loadKbRevisions(tenantId: string): Promise<Record<string, KbArticleRevision[]>> {
    return this.read<Record<string, KbArticleRevision[]>>(tenantId, KEY_KB_REVISIONS, {});
  }

  async saveKbRevisions(
    tenantId: string,
    revisionsByArticle: Record<string, KbArticleRevision[]>
  ): Promise<void> {
    this.write(tenantId, KEY_KB_REVISIONS, revisionsByArticle);
  }

  async loadKbVotes(tenantId: string): Promise<Record<string, StoredKbArticleVotes>> {
    return this.read<Record<string, StoredKbArticleVotes>>(tenantId, KEY_KB_VOTES, {});
  }

  async saveKbVotes(
    tenantId: string,
    votesByArticle: Record<string, StoredKbArticleVotes>
  ): Promise<void> {
    this.write(tenantId, KEY_KB_VOTES, votesByArticle);
  }

  getRawSnapshot(): Record<string, string> {
    return Object.fromEntries(this.backing.entries());
  }
}

let activeStore: CloudDriveKbStore = new PrismaCloudDriveKbStore();

// ─── Cloud Drive OAuth Vault & Secure Expiring Public Shares Service ─────────

export class CloudDriveVaultService {
  private static dnsLookupOverride: DnsLookupFn | undefined = undefined;

  static setStore(store: CloudDriveKbStore): void {
    activeStore = store;
  }

  static resetStore(): void {
    activeStore = new PrismaCloudDriveKbStore();
  }

  static setDnsLookup(fn: DnsLookupFn | undefined): void {
    CloudDriveVaultService.dnsLookupOverride = fn;
  }

  static resetDnsLookup(): void {
    CloudDriveVaultService.dnsLookupOverride = undefined;
  }

  private static resolveSsrfOptions(options?: { ssrfOptions?: SsrfGuardOptions }): SsrfGuardOptions {
    return {
      ...(CloudDriveVaultService.dnsLookupOverride
        ? { dnsLookup: CloudDriveVaultService.dnsLookupOverride }
        : {}),
      ...(options?.ssrfOptions || {}),
    };
  }

  /**
   * Lists all 4 Cloud Storage providers (`google_drive`, `onedrive`, `dropbox`, `box`)
   * with live configured/connected state, linked account email, synced file count,
   * and strictly masked credentials.
   */
  static async listCloudDrives(tenantId: string): Promise<MaskedCloudDriveConfig[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const [drives, files] = await Promise.all([
      activeStore.loadCloudDrives(cleanTenantId),
      activeStore.loadIndexedFiles(cleanTenantId),
    ]);

    const countByProvider = new Map<CloudStorageProviderKey, number>();
    for (const file of files) {
      countByProvider.set(file.providerKey, (countByProvider.get(file.providerKey) || 0) + 1);
    }

    return CLOUD_STORAGE_PROVIDERS.map((def) =>
      toMaskedCloudDriveView(def, drives[def.providerKey], countByProvider.get(def.providerKey) || 0)
    );
  }

  /**
   * Internal / test audit helper: returns the raw persisted drive record (containing ONLY
   * encrypted Vault envelopes, never plaintext secrets).
   */
  static async getStoredCloudDriveRecord(
    tenantId: string,
    providerKey: string
  ): Promise<StoredCloudDriveRecord | null> {
    const cleanTenantId = validateTenantId(tenantId);
    const key = assertProviderKey(providerKey);
    const drives = await activeStore.loadCloudDrives(cleanTenantId);
    return drives[key] ? deepClone(drives[key]) : null;
  }

  /**
   * Server-internal helper to decrypt stored OAuth secrets using tenant+provider Vault AAD.
   * NEVER expose this output directly over HTTP APIs.
   */
  static async decryptCloudDriveSecrets(
    tenantId: string,
    providerKey: string
  ): Promise<CloudDriveSecretBundle> {
    const cleanTenantId = validateTenantId(tenantId);
    const key = assertProviderKey(providerKey);
    const drives = await activeStore.loadCloudDrives(cleanTenantId);
    const record = drives[key];
    if (!record?.encryptedSecrets) {
      return {};
    }
    return CredentialVaultService.decryptJson<CloudDriveSecretBundle>(
      cleanTenantId,
      buildDriveVaultNamespace(key),
      record.encryptedSecrets
    );
  }

  /**
   * Validates optional `customEndpointUrl` against SSRF, encrypts `clientSecret`,
   * `accessToken`, and `refreshToken` via `CredentialVaultService.encryptJson` bound
   * to `${tenantId}:cloud_drive:${providerKey}` AAD, and returns a masked view.
   */
  static async saveCloudDriveConfig(
    tenantId: string,
    providerKey: string,
    input: SaveCloudDriveConfigInput,
    actor?: string | null,
    options?: { ssrfOptions?: SsrfGuardOptions }
  ): Promise<MaskedCloudDriveConfig> {
    const cleanTenantId = validateTenantId(tenantId);
    const key = assertProviderKey(providerKey);
    const def = CLOUD_STORAGE_PROVIDERS_BY_KEY[key];

    const [drives, files] = await Promise.all([
      activeStore.loadCloudDrives(cleanTenantId),
      activeStore.loadIndexedFiles(cleanTenantId),
    ]);
    const existing = drives[key];

    let validatedCustomEndpointUrl: string | null = existing?.customEndpointUrl ?? null;
    if (input.customEndpointUrl !== undefined) {
      if (input.customEndpointUrl === null || input.customEndpointUrl.trim() === "") {
        validatedCustomEndpointUrl = null;
      } else {
        const safeResult = await assertSafeOutboundUrl(
          input.customEndpointUrl,
          CloudDriveVaultService.resolveSsrfOptions(options)
        );
        validatedCustomEndpointUrl = safeResult.url;
      }
    }

    const clientId =
      input.clientId !== undefined
        ? (input.clientId || "").trim()
        : existing?.clientId || "";

    const enabled = input.enabled !== undefined ? Boolean(input.enabled) : Boolean(existing?.enabled);

    if (enabled && !clientId) {
      throw new CloudDriveVaultError(
        "INVALID_CONFIG",
        `Cloud drive '${key}' requires a non-empty clientId when enabled.`,
        400
      );
    }

    // Load existing secret bundle (if any) so omitted secret fields are preserved on partial updates
    const namespace = buildDriveVaultNamespace(key);
    let mergedSecrets: CloudDriveSecretBundle = {};
    if (existing?.encryptedSecrets) {
      mergedSecrets = CredentialVaultService.decryptJson<CloudDriveSecretBundle>(
        cleanTenantId,
        namespace,
        existing.encryptedSecrets
      );
    }

    const applySecretField = (
      field: keyof CloudDriveSecretBundle,
      incoming: string | null | undefined
    ) => {
      if (incoming === undefined) return;
      if (incoming === null || incoming.trim() === "") {
        delete mergedSecrets[field];
      } else {
        mergedSecrets[field] = incoming.trim();
      }
    };

    applySecretField("clientSecret", input.clientSecret);
    applySecretField("accessToken", input.accessToken);
    applySecretField("refreshToken", input.refreshToken);

    const hasClientSecret = Boolean(mergedSecrets.clientSecret);
    const hasAccessToken = Boolean(mergedSecrets.accessToken);
    const hasRefreshToken = Boolean(mergedSecrets.refreshToken);

    const encryptedSecrets =
      hasClientSecret || hasAccessToken || hasRefreshToken
        ? CredentialVaultService.encryptJson(cleanTenantId, namespace, mergedSecrets)
        : null;

    const nowIso = new Date().toISOString();
    const isNowConnected = Boolean(
      enabled && clientId && hasClientSecret && (hasAccessToken || hasRefreshToken)
    );

    const cleanScopes =
      Array.isArray(input.scopes) && input.scopes.length > 0
        ? Array.from(new Set(input.scopes.map((s) => String(s).trim()).filter(Boolean)))
        : existing?.scopes && existing.scopes.length > 0
          ? [...existing.scopes]
          : [...def.defaultScopes];

    const record: StoredCloudDriveRecord = {
      tenantId: cleanTenantId,
      providerKey: key,
      clientId,
      enabled,
      accountEmail:
        input.accountEmail !== undefined
          ? input.accountEmail?.trim() || null
          : existing?.accountEmail ?? null,
      customEndpointUrl: validatedCustomEndpointUrl,
      rootFolderPath:
        input.rootFolderPath !== undefined
          ? (input.rootFolderPath || "/").trim() || "/"
          : existing?.rootFolderPath || "/",
      scopes: cleanScopes,
      encryptedSecrets,
      hasClientSecret,
      maskedClientSecret: CredentialVaultService.maskSecret(mergedSecrets.clientSecret),
      hasAccessToken,
      maskedAccessToken: CredentialVaultService.maskSecret(mergedSecrets.accessToken),
      hasRefreshToken,
      maskedRefreshToken: CredentialVaultService.maskSecret(mergedSecrets.refreshToken),
      connectedAt: isNowConnected ? existing?.connectedAt || nowIso : null,
      updatedAt: nowIso,
      updatedBy: actor || null,
    };

    drives[key] = record;
    await activeStore.saveCloudDrives(cleanTenantId, drives, actor);

    const syncedFileCount = files.filter((f) => f.providerKey === key).length;
    return toMaskedCloudDriveView(def, record, syncedFileCount);
  }

  /**
   * Generates a PKCE S256 OAuth authorization start URL with signed anti-CSRF `state`
   * and Vault-encrypted `codeVerifier` persisted server-side.
   */
  static async generateOAuthPkceStart(
    tenantId: string,
    providerKey: string,
    redirectUri: string,
    options?: { ssrfOptions?: SsrfGuardOptions; scopes?: string[]; now?: Date }
  ): Promise<OAuthPkceStartResult> {
    const cleanTenantId = validateTenantId(tenantId);
    const key = assertProviderKey(providerKey);
    const def = CLOUD_STORAGE_PROVIDERS_BY_KEY[key];

    const safeRedirect = await assertSafeOutboundUrl(
      redirectUri,
      CloudDriveVaultService.resolveSsrfOptions(options)
    );

    const drives = await activeStore.loadCloudDrives(cleanTenantId);
    const config = drives[key];
    if (!config || !config.clientId) {
      throw new CloudDriveVaultError(
        "DRIVE_NOT_CONFIGURED",
        `Cloud drive '${key}' must have a configured clientId before initiating OAuth PKCE flow.`,
        400
      );
    }

    const now = options?.now ?? new Date();
    const expiresAtMs = now.getTime() + PKCE_SESSION_TTL_MS;
    const expiresAt = new Date(expiresAtMs).toISOString();

    // RFC 7636 PKCE S256: 32 random bytes -> base64url verifier -> SHA-256 base64url challenge
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto.createHash("sha256").update(codeVerifier, "ascii").digest("base64url");

    // Signed anti-CSRF state bound to tenantId + providerKey + expiration
    const nonce = crypto.randomBytes(16).toString("hex");
    const state = signOAuthState({
      n: nonce,
      t: cleanTenantId,
      p: key,
      exp: expiresAtMs,
    });

    const encryptedCodeVerifier = CredentialVaultService.encryptString(
      cleanTenantId,
      buildPkceVaultNamespace(key),
      codeVerifier
    );

    const existingSessions = await activeStore.loadPkceSessions(cleanTenantId);
    const activeSessions = existingSessions.filter(
      (s) => new Date(s.expiresAt).getTime() > now.getTime()
    );
    activeSessions.push({
      id: crypto.randomUUID(),
      tenantId: cleanTenantId,
      providerKey: key,
      stateHash: sha256Hex(state),
      encryptedCodeVerifier,
      codeChallenge,
      codeChallengeMethod: "S256",
      redirectUri: safeRedirect.url,
      createdAt: now.toISOString(),
      expiresAt,
    });
    // Retain at most 50 active pending sessions per tenant
    const trimmedSessions = activeSessions.slice(-50);
    await activeStore.savePkceSessions(cleanTenantId, trimmedSessions);

    const scopes =
      Array.isArray(options?.scopes) && options!.scopes!.length > 0
        ? options!.scopes!
        : config.scopes && config.scopes.length > 0
          ? config.scopes
          : [...def.defaultScopes];

    const authUrl = new URL(def.authorizationUrl);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", config.clientId);
    authUrl.searchParams.set("redirect_uri", safeRedirect.url);
    authUrl.searchParams.set("scope", scopes.join(" "));
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");

    if (def.extraAuthorizeParams) {
      for (const [paramKey, paramVal] of Object.entries(def.extraAuthorizeParams)) {
        authUrl.searchParams.set(paramKey, paramVal);
      }
    }

    return {
      providerKey: key,
      authorizeUrl: authUrl.toString(),
      state,
      codeChallenge,
      codeChallengeMethod: "S256",
      expiresAt,
    };
  }

  /**
   * Verifies a signed anti-CSRF OAuth state token in constant time and checks
   * tenant binding, provider binding, and TTL expiration.
   */
  static verifyOAuthState(
    tenantId: string,
    providerKey: string,
    state: string,
    now = new Date()
  ): { valid: boolean; reason?: string } {
    const cleanTenantId = validateTenantId(tenantId);
    const key = assertProviderKey(providerKey);

    if (typeof state !== "string" || !state.includes(".")) {
      return { valid: false, reason: "Malformed state token" };
    }
    const parts = state.split(".");
    if (parts.length !== 2) {
      return { valid: false, reason: "Malformed state token" };
    }
    const [encodedPayload, providedSig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", deriveOAuthStateSigningKey())
      .update(encodedPayload, "utf8")
      .digest("base64url");

    const sigA = Buffer.from(providedSig, "utf8");
    const sigB = Buffer.from(expectedSig, "utf8");
    if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
      return { valid: false, reason: "Invalid state signature" };
    }

    try {
      const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as {
        t?: string;
        p?: string;
        exp?: number;
      };
      if (payload.t !== cleanTenantId || payload.p !== key) {
        return { valid: false, reason: "State tenant or provider mismatch" };
      }
      if (!payload.exp || now.getTime() >= payload.exp) {
        return { valid: false, reason: "State token expired" };
      }
      return { valid: true };
    } catch {
      return { valid: false, reason: "Unparseable state payload" };
    }
  }

  /**
   * Completes the OAuth 2.0 PKCE S256 callback handshake: verifies anti-CSRF state,
   * consumes the one-time PKCE verifier session, exchanges the authorization code for tokens,
   * and encrypts the resulting tokens inside the tenant vault.
   */
  static async completeOAuthPkceCallback(
    tenantId: string,
    providerKey: string,
    input: { code: string; state: string },
    options?: { actor?: string; ssrfOptions?: SsrfGuardOptions; now?: Date }
  ): Promise<{
    providerKey: CloudStorageProviderKey;
    connected: boolean;
    provider: MaskedCloudDriveConfig;
  }> {
    const cleanTenantId = validateTenantId(tenantId);
    const key = assertProviderKey(providerKey);
    const def = CLOUD_STORAGE_PROVIDERS_BY_KEY[key];
    const now = options?.now ?? new Date();

    const code = typeof input?.code === "string" ? input.code.trim() : "";
    const state = typeof input?.state === "string" ? input.state.trim() : "";
    if (!code || !state) {
      throw new CloudDriveVaultError("INVALID_OAUTH_CALLBACK", "Authorization code and state are required.", 400);
    }

    const stateCheck = CloudDriveVaultService.verifyOAuthState(cleanTenantId, key, state, now);
    if (!stateCheck.valid) {
      throw new CloudDriveVaultError(
        "INVALID_OAUTH_STATE",
        stateCheck.reason || "OAuth anti-CSRF state validation failed.",
        400
      );
    }

    const existingSessions = await activeStore.loadPkceSessions(cleanTenantId);
    const expectedHash = sha256Hex(state);
    const sessionIdx = existingSessions.findIndex(
      (s) =>
        s.providerKey === key &&
        s.stateHash === expectedHash &&
        new Date(s.expiresAt).getTime() > now.getTime()
    );
    if (sessionIdx === -1) {
      throw new CloudDriveVaultError(
        "PKCE_SESSION_NOT_FOUND",
        "OAuth PKCE session expired or already consumed. Please initiate authorization again.",
        400
      );
    }

    const session = existingSessions[sessionIdx];
    const remainingSessions = existingSessions.filter((_, idx) => idx !== sessionIdx);
    await activeStore.savePkceSessions(cleanTenantId, remainingSessions);

    const codeVerifier = CredentialVaultService.decryptString(
      cleanTenantId,
      buildPkceVaultNamespace(key),
      session.encryptedCodeVerifier
    );

    const drives = await activeStore.loadCloudDrives(cleanTenantId);
    const config = drives[key];
    if (!config || !config.clientId) {
      throw new CloudDriveVaultError(
        "DRIVE_NOT_CONFIGURED",
        `Cloud drive '${key}' is not configured for this workspace.`,
        400
      );
    }
    const existingSecrets = await CloudDriveVaultService.decryptCloudDriveSecrets(cleanTenantId, key);

    const safeTokenUrl = await assertSafeOutboundUrl(
      def.tokenEndpoint,
      CloudDriveVaultService.resolveSsrfOptions(options)
    );

    const form = new URLSearchParams();
    form.set("grant_type", "authorization_code");
    form.set("code", code);
    form.set("client_id", config.clientId);
    if (existingSecrets.clientSecret) {
      form.set("client_secret", existingSecrets.clientSecret);
    }
    form.set("redirect_uri", session.redirectUri);
    form.set("code_verifier", codeVerifier);

    const tokenRes = await fetch(safeTokenUrl.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: form.toString(),
      redirect: "error",
    });

    const tokenJson: any = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenJson?.access_token) {
      throw new CloudDriveVaultError(
        "OAUTH_TOKEN_EXCHANGE_FAILED",
        tokenJson?.error_description || tokenJson?.error || `Token exchange failed with HTTP ${tokenRes.status}.`,
        502
      );
    }

    const updatedProvider = await CloudDriveVaultService.saveCloudDriveConfig(
      cleanTenantId,
      key,
      {
        enabled: true,
        accessToken: String(tokenJson.access_token),
        ...(tokenJson.refresh_token ? { refreshToken: String(tokenJson.refresh_token) } : {}),
      },
      options?.actor
    );

    return {
      providerKey: key,
      connected: true,
      provider: updatedProvider,
    };
  }

  /**
   * Validates `webUrl` via `assertSafeOutboundUrl` and indexes a cloud file link
   * for unified cross-cloud search (upserting idempotently on `providerKey + externalFileId`).
   */
  static async indexCloudFileLink(
    tenantId: string,
    providerKey: string,
    input: IndexCloudFileInput,
    options?: { ssrfOptions?: SsrfGuardOptions; actor?: string | null }
  ): Promise<IndexedCloudFile> {
    const cleanTenantId = validateTenantId(tenantId);
    const key = assertProviderKey(providerKey);

    const externalFileId = typeof input?.externalFileId === "string" ? input.externalFileId.trim() : "";
    const name = typeof input?.name === "string" ? input.name.trim() : "";
    if (!externalFileId || !name) {
      throw new CloudDriveVaultError(
        "INVALID_FILE_LINK",
        "externalFileId and name are required to index a cloud file link.",
        400
      );
    }

    const safeWebUrl = await assertSafeOutboundUrl(
      input.webUrl,
      CloudDriveVaultService.resolveSsrfOptions(options)
    );

    const sizeBytes =
      input.sizeBytes === undefined || input.sizeBytes === null ? 0 : Number(input.sizeBytes);
    if (!Number.isFinite(sizeBytes) || sizeBytes < 0) {
      throw new CloudDriveVaultError(
        "INVALID_FILE_LINK",
        "sizeBytes must be a non-negative finite number.",
        400
      );
    }

    const files = await activeStore.loadIndexedFiles(cleanTenantId);
    const nowIso = new Date().toISOString();
    const existingIdx = files.findIndex(
      (f) => f.providerKey === key && f.externalFileId === externalFileId
    );

    const record: IndexedCloudFile = {
      id: existingIdx >= 0 ? files[existingIdx].id : crypto.randomUUID(),
      tenantId: cleanTenantId,
      providerKey: key,
      externalFileId,
      name,
      mimeType: (input.mimeType || "application/octet-stream").trim() || "application/octet-stream",
      sizeBytes,
      webUrl: safeWebUrl.url,
      folderPath: (input.folderPath || "/").trim() || "/",
      indexedAt: existingIdx >= 0 ? files[existingIdx].indexedAt : nowIso,
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      files[existingIdx] = record;
    } else {
      files.unshift(record);
    }

    await activeStore.saveIndexedFiles(cleanTenantId, files, options?.actor);
    return deepClone(record);
  }

  /**
   * Lists indexed cloud files for a tenant across all 4 providers or filtered to one provider/search query.
   */
  static async listIndexedFiles(
    tenantId: string,
    providerKey?: string,
    filters?: { search?: string }
  ): Promise<IndexedCloudFile[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const normalizedProvider = providerKey ? assertProviderKey(providerKey) : undefined;
    let files = await activeStore.loadIndexedFiles(cleanTenantId);

    if (normalizedProvider) {
      files = files.filter((f) => f.providerKey === normalizedProvider);
    }

    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      files = files.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.folderPath.toLowerCase().includes(q) ||
          f.mimeType.toLowerCase().includes(q) ||
          f.externalFileId.toLowerCase().includes(q)
      );
    }

    return files.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  // ─── Expiring Password-Protected Public File Shares ────────────────────────

  /**
   * Creates an expiring, optionally password-protected public file share link.
   * Returns the raw 32-byte URL-safe token ONCE; persists ONLY its SHA-256 hash
   * and salted `scryptSync` password hash.
   */
  static async createSecureShare(
    tenantId: string,
    input: CreateSecureShareInput
  ): Promise<CreateSecureShareResult> {
    const cleanTenantId = validateTenantId(tenantId);
    const fileName = typeof input?.fileName === "string" ? input.fileName.trim() : "";
    if (!fileName) {
      throw new CloudDriveVaultError(
        "INVALID_SHARE_INPUT",
        "fileName is required to create a public share.",
        400
      );
    }

    let maxDownloads: number | null = null;
    if (input.maxDownloads !== undefined && input.maxDownloads !== null) {
      const parsedMax = Number(input.maxDownloads);
      if (!Number.isInteger(parsedMax) || parsedMax < 1) {
        throw new CloudDriveVaultError(
          "INVALID_SHARE_INPUT",
          "maxDownloads must be a positive integer.",
          400
        );
      }
      maxDownloads = parsedMax;
    }

    const sizeBytes =
      input.sizeBytes === undefined || input.sizeBytes === null ? 0 : Number(input.sizeBytes);
    if (!Number.isFinite(sizeBytes) || sizeBytes < 0) {
      throw new CloudDriveVaultError(
        "INVALID_SHARE_INPUT",
        "sizeBytes must be a non-negative finite number.",
        400
      );
    }

    const now = new Date();
    let expiresAt: string | null = null;
    if (input.expiresAt !== undefined && input.expiresAt !== null) {
      const parsedDate =
        input.expiresAt instanceof Date ? input.expiresAt : new Date(String(input.expiresAt));
      if (Number.isNaN(parsedDate.getTime())) {
        throw new CloudDriveVaultError(
          "INVALID_SHARE_INPUT",
          "expiresAt must be a valid ISO timestamp or Date.",
          400
        );
      }
      expiresAt = parsedDate.toISOString();
    } else {
      const hours =
        input.expiresInHours === undefined || input.expiresInHours === null
          ? DEFAULT_SHARE_EXPIRES_IN_HOURS
          : Number(input.expiresInHours);
      if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_SHARE_EXPIRES_IN_HOURS) {
        throw new CloudDriveVaultError(
          "INVALID_SHARE_INPUT",
          `expiresInHours must be between 0 and ${MAX_SHARE_EXPIRES_IN_HOURS}.`,
          400
        );
      }
      expiresAt = new Date(now.getTime() + Math.round(hours * 3600 * 1000)).toISOString();
    }

    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = sha256Hex(rawToken);

    const hasPassword = typeof input.password === "string" && input.password.length > 0;
    const passwordHash = hasPassword ? hashSharePassword(input.password!) : null;

    const storedShare: StoredPublicFileShare = {
      id: crypto.randomUUID(),
      tenantId: cleanTenantId,
      tokenHash,
      fileName,
      fileId: input.fileId?.trim() || null,
      storageProvider: (input.storageProvider || "r2").trim() || "r2",
      mimeType: (input.mimeType || "application/octet-stream").trim() || "application/octet-stream",
      sizeBytes,
      requiresPassword: hasPassword,
      passwordHash,
      maxDownloads,
      downloadCount: 0,
      expiresAt,
      revokedAt: null,
      revokedBy: null,
      createdBy: input.createdBy || null,
      createdAt: now.toISOString(),
      lastAccessedAt: null,
      accessLog: [],
    };

    const shares = await activeStore.loadShares(cleanTenantId);
    shares.unshift(storedShare);
    await activeStore.saveShares(cleanTenantId, shares, input.createdBy);

    return {
      share: toSafeShareSummary(storedShare, now),
      token: rawToken,
      shareUrl: `/api/v1/tenant/storage/public/shares/${rawToken}`,
    };
  }

  /**
   * Unauthenticated inspection of a public share link by raw token.
   * Performs constant-time SHA-256 hash lookup, enforces HTTP 410 on
   * revoked / expired / exhausted links, and returns strictly non-sensitive metadata.
   */
  static async inspectPublicShare(
    rawToken: string,
    options?: { now?: Date }
  ): Promise<PublicShareMetadata> {
    if (typeof rawToken !== "string" || rawToken.trim().length < 8) {
      throw new CloudDriveVaultError("SHARE_NOT_FOUND", "Public share link not found.", 404);
    }

    const tokenHash = sha256Hex(rawToken.trim());
    const match = await activeStore.findShareByTokenHash(tokenHash);
    if (!match) {
      throw new CloudDriveVaultError("SHARE_NOT_FOUND", "Public share link not found.", 404);
    }

    const now = options?.now ?? new Date();
    assertShareAccessible(match.share, now);

    const remainingDownloads =
      match.share.maxDownloads === null
        ? null
        : Math.max(0, match.share.maxDownloads - match.share.downloadCount);

    return {
      fileName: match.share.fileName,
      mimeType: match.share.mimeType,
      sizeBytes: match.share.sizeBytes,
      requiresPassword: match.share.requiresPassword,
      remainingDownloads,
      expiresAt: match.share.expiresAt,
    };
  }

  /**
   * Unauthenticated access/download gate for a public share link.
   * Enforces revoked/expired/download-limit (HTTP 410) and constant-time scrypt
   * password verification (HTTP 401 `INVALID_SHARE_PASSWORD`), increments `downloadCount`,
   * appends an audit entry, and returns a short-lived authorized download envelope.
   */
  static async accessPublicShare(
    rawToken: string,
    input: AccessPublicShareInput = {}
  ): Promise<AuthorizedShareDownloadEnvelope> {
    if (typeof rawToken !== "string" || rawToken.trim().length < 8) {
      throw new CloudDriveVaultError("SHARE_NOT_FOUND", "Public share link not found.", 404);
    }

    const tokenHash = sha256Hex(rawToken.trim());
    const match = await activeStore.findShareByTokenHash(tokenHash);
    if (!match) {
      throw new CloudDriveVaultError("SHARE_NOT_FOUND", "Public share link not found.", 404);
    }

    const now = input.now ?? new Date();
    assertShareAccessible(match.share, now);

    if (match.share.requiresPassword) {
      const provided = typeof input.password === "string" ? input.password : "";
      if (!provided || !match.share.passwordHash || !verifySharePassword(provided, match.share.passwordHash)) {
        throw new CloudDriveVaultError(
          "INVALID_SHARE_PASSWORD",
          "Invalid or missing share password.",
          401
        );
      }
    }

    // Reload tenant shares bucket to persist increment cleanly
    const shares = await activeStore.loadShares(match.tenantId);
    const idx = shares.findIndex((s) => s.id === match.share.id);
    if (idx === -1) {
      throw new CloudDriveVaultError("SHARE_NOT_FOUND", "Public share link not found.", 404);
    }

    const target = shares[idx];
    assertShareAccessible(target, now);

    const nowIso = now.toISOString();
    target.downloadCount += 1;
    target.lastAccessedAt = nowIso;
    if (!Array.isArray(target.accessLog)) {
      target.accessLog = [];
    }
    target.accessLog.push({
      accessedAt: nowIso,
      ipAddress: input.ipAddress?.trim() || null,
      userAgent: input.userAgent?.trim()?.slice(0, 256) || null,
      downloadNumber: target.downloadCount,
    });
    if (target.accessLog.length > MAX_ACCESS_AUDIT_ENTRIES) {
      target.accessLog = target.accessLog.slice(-MAX_ACCESS_AUDIT_ENTRIES);
    }

    await activeStore.saveShares(match.tenantId, shares);

    const remainingDownloads =
      target.maxDownloads === null ? null : Math.max(0, target.maxDownloads - target.downloadCount);
    const safeFilename = target.fileName.replace(/["\\\r\n]/g, "_");

    return {
      authorized: true,
      shareId: target.id,
      fileName: target.fileName,
      mimeType: target.mimeType,
      sizeBytes: target.sizeBytes,
      downloadNumber: target.downloadCount,
      remainingDownloads,
      expiresAt: target.expiresAt,
      accessedAt: nowIso,
      downloadGrant: {
        grantId: crypto.randomUUID(),
        issuedAt: nowIso,
        expiresAt: new Date(now.getTime() + 5 * 60 * 1000).toISOString(),
        contentDisposition: `attachment; filename="${safeFilename}"`,
      },
    };
  }

  /**
   * Lists all shares for a tenant without ever exposing raw tokens, token hashes, or password hashes.
   */
  static async listShares(tenantId: string, now = new Date()): Promise<SafePublicShareSummary[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const shares = await activeStore.loadShares(cleanTenantId);
    return shares.map((s) => toSafeShareSummary(s, now));
  }

  /**
   * Revokes a tenant-owned public share immediately (cross-tenant isolation enforced).
   */
  static async revokeShare(
    tenantId: string,
    shareId: string,
    actor?: string | null
  ): Promise<SafePublicShareSummary> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanShareId = typeof shareId === "string" ? shareId.trim() : "";
    if (!cleanShareId) {
      throw new CloudDriveVaultError("SHARE_NOT_FOUND", "shareId is required.", 404);
    }

    const shares = await activeStore.loadShares(cleanTenantId);
    const target = shares.find((s) => s.id === cleanShareId);
    if (!target) {
      throw new CloudDriveVaultError(
        "SHARE_NOT_FOUND",
        "Public share not found for this tenant.",
        404
      );
    }

    const now = new Date();
    if (!target.revokedAt) {
      target.revokedAt = now.toISOString();
      target.revokedBy = actor || null;
      await activeStore.saveShares(cleanTenantId, shares, actor);
    }

    return toSafeShareSummary(target, now);
  }
}

// ─── Knowledge Base Revisions, Rollback & Helpfulness Voting Service ─────────

export class KbRevisionService {
  static setStore(store: CloudDriveKbStore): void {
    activeStore = store;
  }

  static resetStore(): void {
    activeStore = new PrismaCloudDriveKbStore();
  }

  /**
   * Sanitizes Knowledge Base article body HTML via `HtmlSanitizerService.sanitizeTemplateHtml`
   * (stripping `<script>`, inline `on*=` event handlers, `javascript:`/`data:` URIs,
   * `<svg>`, `<style>`, and `<iframe>` while preserving safe headings, paragraphs,
   * lists, links, tables, and code blocks).
   */
  static sanitizeArticleContent(htmlOrText: string): string {
    if (typeof htmlOrText !== "string" || htmlOrText.length === 0) {
      return "";
    }
    return HtmlSanitizerService.sanitizeTemplateHtml(htmlOrText, {
      allowIframes: false,
      allowHttpImages: false,
    });
  }

  /**
   * Records an incremental versioned revision (`v1`, `v2`, ...) with SHA-256 content hash
   * and XSS-sanitized content.
   */
  static async recordRevision(
    tenantId: string,
    articleId: string,
    input: RecordKbRevisionInput
  ): Promise<KbArticleRevision> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanArticleId = typeof articleId === "string" ? articleId.trim() : "";
    const cleanTitle = typeof input?.title === "string" ? input.title.trim() : "";

    if (!cleanArticleId || !cleanTitle) {
      throw new CloudDriveVaultError(
        "INVALID_KB_INPUT",
        "articleId and title are required to record a KB revision.",
        400
      );
    }

    const sanitizedContent = KbRevisionService.sanitizeArticleContent(input.content ?? "");
    const sanitizedSummary =
      input.summary !== undefined
        ? KbRevisionService.sanitizeArticleContent(input.summary)
        : undefined;

    const allRevisions = await activeStore.loadKbRevisions(cleanTenantId);
    const articleRevisions = Array.isArray(allRevisions[cleanArticleId])
      ? allRevisions[cleanArticleId]
      : [];

    const version = articleRevisions.length + 1;
    const versionLabel = `v${version}`;
    const contentHash = sha256Hex(
      JSON.stringify({
        title: cleanTitle,
        summary: sanitizedSummary ?? "",
        content: sanitizedContent,
      })
    );

    const revision: KbArticleRevision = {
      id: crypto.randomUUID(),
      tenantId: cleanTenantId,
      articleId: cleanArticleId,
      version,
      versionLabel,
      title: cleanTitle,
      summary: sanitizedSummary,
      content: sanitizedContent,
      contentHash,
      editedBy: (input.editedBy || "system").trim() || "system",
      changeNote: input.changeNote?.trim() || null,
      restoredFromRevisionId: input.restoredFromRevisionId || null,
      createdAt: new Date().toISOString(),
    };

    articleRevisions.push(revision);
    allRevisions[cleanArticleId] = articleRevisions;
    await activeStore.saveKbRevisions(cleanTenantId, allRevisions, revision.editedBy);

    return deepClone(revision);
  }

  /**
   * Lists all recorded revisions for a tenant's KB article (ordered newest-first).
   */
  static async listRevisions(tenantId: string, articleId: string): Promise<KbArticleRevision[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanArticleId = typeof articleId === "string" ? articleId.trim() : "";
    if (!cleanArticleId) {
      return [];
    }

    const allRevisions = await activeStore.loadKbRevisions(cleanTenantId);
    const list = Array.isArray(allRevisions[cleanArticleId]) ? allRevisions[cleanArticleId] : [];
    return deepClone(list).sort((a, b) => b.version - a.version);
  }

  /**
   * Resolves a target revision for rollback and records a NEW incremental revision
   * restoring the target snapshot cleanly (append-only audit trail).
   */
  static async getRevisionForRollback(
    tenantId: string,
    articleId: string,
    revisionId: string,
    options?: { editedBy?: string; changeNote?: string }
  ): Promise<KbRollbackResult> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanArticleId = typeof articleId === "string" ? articleId.trim() : "";
    const cleanRevisionId = typeof revisionId === "string" ? revisionId.trim() : "";

    if (!cleanArticleId || !cleanRevisionId) {
      throw new CloudDriveVaultError(
        "REVISION_NOT_FOUND",
        "articleId and revisionId are required for rollback.",
        404
      );
    }

    const allRevisions = await activeStore.loadKbRevisions(cleanTenantId);
    const list = Array.isArray(allRevisions[cleanArticleId]) ? allRevisions[cleanArticleId] : [];
    const target = list.find((rev) => rev.id === cleanRevisionId);

    if (!target) {
      throw new CloudDriveVaultError(
        "REVISION_NOT_FOUND",
        `Revision '${cleanRevisionId}' was not found for article '${cleanArticleId}'.`,
        404
      );
    }

    const newRevision = await KbRevisionService.recordRevision(cleanTenantId, cleanArticleId, {
      title: target.title,
      content: target.content,
      summary: target.summary,
      editedBy: options?.editedBy || "system",
      changeNote: options?.changeNote || `Rolled back to ${target.versionLabel}`,
      restoredFromRevisionId: target.id,
    });

    return {
      restoredFrom: deepClone(target),
      revision: newRevision,
      title: newRevision.title,
      content: newRevision.content,
      summary: newRevision.summary,
    };
  }

  /**
   * Records or updates a voter's helpfulness vote on a KB article and returns
   * `{ helpfulCount, unhelpfulCount, totalVotes, helpfulRatio }`.
   */
  static async recordArticleVote(
    tenantId: string,
    articleId: string,
    input: { voterKey: string; helpful: boolean }
  ): Promise<KbArticleVoteResult> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanArticleId = typeof articleId === "string" ? articleId.trim() : "";
    const cleanVoterKey = typeof input?.voterKey === "string" ? input.voterKey.trim() : "";

    if (!cleanArticleId || !cleanVoterKey) {
      throw new CloudDriveVaultError(
        "INVALID_KB_INPUT",
        "articleId and voterKey are required to record a vote.",
        400
      );
    }

    const allVotes = await activeStore.loadKbVotes(cleanTenantId);
    const entry: StoredKbArticleVotes = allVotes[cleanArticleId] || {
      articleId: cleanArticleId,
      votesByVoter: {},
      updatedAt: new Date().toISOString(),
    };

    const voteVal = Boolean(input.helpful);
    entry.votesByVoter[cleanVoterKey] = voteVal;
    entry.updatedAt = new Date().toISOString();
    allVotes[cleanArticleId] = entry;

    await activeStore.saveKbVotes(cleanTenantId, allVotes, cleanVoterKey);

    let helpfulCount = 0;
    let unhelpfulCount = 0;
    for (const val of Object.values(entry.votesByVoter)) {
      if (val) helpfulCount += 1;
      else unhelpfulCount += 1;
    }

    const totalVotes = helpfulCount + unhelpfulCount;
    const helpfulRatio = totalVotes > 0 ? Number((helpfulCount / totalVotes).toFixed(4)) : 0;

    return {
      articleId: cleanArticleId,
      helpfulCount,
      unhelpfulCount,
      totalVotes,
      helpfulRatio,
      voterHelpful: voteVal,
    };
  }

  /**
   * Retrieves current helpfulness voting statistics for a KB article.
   */
  static async getArticleVoteStats(
    tenantId: string,
    articleId: string
  ): Promise<KbArticleVoteResult> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanArticleId = typeof articleId === "string" ? articleId.trim() : "";
    if (!cleanArticleId) {
      return {
        articleId: "",
        helpfulCount: 0,
        unhelpfulCount: 0,
        totalVotes: 0,
        helpfulRatio: 0,
      };
    }

    const allVotes = await activeStore.loadKbVotes(cleanTenantId);
    const entry = allVotes[cleanArticleId];
    if (!entry) {
      return {
        articleId: cleanArticleId,
        helpfulCount: 0,
        unhelpfulCount: 0,
        totalVotes: 0,
        helpfulRatio: 0,
      };
    }

    let helpfulCount = 0;
    let unhelpfulCount = 0;
    for (const val of Object.values(entry.votesByVoter)) {
      if (val) helpfulCount += 1;
      else unhelpfulCount += 1;
    }

    const totalVotes = helpfulCount + unhelpfulCount;
    const helpfulRatio = totalVotes > 0 ? Number((helpfulCount / totalVotes).toFixed(4)) : 0;

    return {
      articleId: cleanArticleId,
      helpfulCount,
      unhelpfulCount,
      totalVotes,
      helpfulRatio,
    };
  }
}
