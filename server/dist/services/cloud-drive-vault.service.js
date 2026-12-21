"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.KbRevisionService = exports.CloudDriveVaultService = exports.InMemoryCloudDriveKbStore = exports.PrismaCloudDriveKbStore = exports.CLOUD_STORAGE_PROVIDERS_BY_KEY = exports.CLOUD_STORAGE_PROVIDERS = exports.CLOUD_STORAGE_PROVIDER_KEYS = exports.CloudDriveVaultError = exports.CLOUD_DRIVE_KB_SETTING_GROUP = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const crypto_config_1 = require("../lib/crypto-config");
const credential_vault_service_1 = require("./security/credential-vault.service");
const ssrf_guard_service_1 = require("./security/ssrf-guard.service");
const html_sanitizer_service_1 = require("./security/html-sanitizer.service");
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
exports.CLOUD_DRIVE_KB_SETTING_GROUP = "cloud_drive_kb";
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
function getDb() {
    return (prisma_1.rawPrisma || prisma_1.prisma);
}
class CloudDriveVaultError extends Error {
    code;
    statusCode;
    constructor(code, message, statusCode = 400) {
        super(message);
        this.name = "CloudDriveVaultError";
        this.code = code;
        this.statusCode = statusCode;
    }
}
exports.CloudDriveVaultError = CloudDriveVaultError;
// ─── Cloud Storage Provider Catalog (Exact 4 Providers) ──────────────────────
exports.CLOUD_STORAGE_PROVIDER_KEYS = [
    "google_drive",
    "onedrive",
    "dropbox",
    "box",
];
exports.CLOUD_STORAGE_PROVIDERS = [
    {
        providerKey: "google_drive",
        name: "Google Drive",
        description: "Google Workspace Drive OAuth 2.0 + PKCE S256 vault integration for enterprise document sync and unified search.",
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
        description: "Microsoft 365 OneDrive & SharePoint Graph OAuth 2.0 + PKCE S256 connector with encrypted token storage.",
        authorizationUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        tokenEndpoint: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        defaultScopes: ["Files.ReadWrite", "User.Read", "offline_access"],
        requiredConfigFields: ["clientId", "clientSecret"],
        optionalConfigFields: ["accessToken", "refreshToken", "accountEmail", "customEndpointUrl", "rootFolderPath"],
    },
    {
        providerKey: "dropbox",
        name: "Dropbox",
        description: "Dropbox Business OAuth 2.0 + PKCE S256 vault connector for shared team folders and file indexing.",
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
        description: "Box Enterprise Content Cloud OAuth 2.0 + PKCE S256 integration for governed document workflows.",
        authorizationUrl: "https://account.box.com/api/oauth2/authorize",
        tokenEndpoint: "https://api.box.com/oauth2/token",
        defaultScopes: ["root_readwrite"],
        requiredConfigFields: ["clientId", "clientSecret"],
        optionalConfigFields: ["accessToken", "refreshToken", "accountEmail", "customEndpointUrl", "rootFolderPath"],
    },
];
exports.CLOUD_STORAGE_PROVIDERS_BY_KEY = exports.CLOUD_STORAGE_PROVIDERS.reduce((acc, def) => {
    acc[def.providerKey] = def;
    return acc;
}, {});
function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
}
function sha256Hex(value) {
    return crypto_1.default.createHash("sha256").update(value, "utf8").digest("hex");
}
function isStrictSha256Hex(value) {
    return typeof value === "string" && value.length === 64 && /^[0-9a-f]{64}$/i.test(value);
}
function constantTimeTokenHashEquals(a, b) {
    if (!isStrictSha256Hex(a) || !isStrictSha256Hex(b)) {
        return false;
    }
    return (0, crypto_config_1.timingSafeEqualHex)(a.toLowerCase(), b.toLowerCase());
}
function validateTenantId(tenantId) {
    if (typeof tenantId !== "string") {
        throw new CloudDriveVaultError("INVALID_TENANT", "tenantId must be a non-empty string.", 400);
    }
    const clean = tenantId.trim();
    if (!clean || clean === "default" || clean.includes(":") || clean.includes("\0")) {
        throw new CloudDriveVaultError("INVALID_TENANT", "Valid isolated tenantId is required and cannot contain ':' or null characters.", 400);
    }
    return clean;
}
function assertProviderKey(providerKey) {
    const normalized = typeof providerKey === "string" ? providerKey.trim().toLowerCase() : "";
    if (!Object.prototype.hasOwnProperty.call(exports.CLOUD_STORAGE_PROVIDERS_BY_KEY, normalized)) {
        throw new CloudDriveVaultError("UNKNOWN_PROVIDER", `Unsupported cloud storage provider '${String(providerKey)}'. Expected one of: ${exports.CLOUD_STORAGE_PROVIDER_KEYS.join(", ")}.`, 400);
    }
    return normalized;
}
function buildDriveVaultNamespace(providerKey) {
    return `cloud_drive:${providerKey}`;
}
function buildPkceVaultNamespace(providerKey) {
    return `cloud_drive_pkce:${providerKey}`;
}
let cachedOAuthStateKey = null;
function deriveOAuthStateSigningKey() {
    const fingerprint = [
        process.env.NODE_ENV || "",
        process.env.SETTINGS_ENCRYPTION_KEY || "",
        process.env.ENCRYPTION_KEY || "",
        process.env.JWT_SECRET || "",
    ].join("\0");
    if (cachedOAuthStateKey && cachedOAuthStateKey.fingerprint === fingerprint) {
        return cachedOAuthStateKey.key;
    }
    const { active } = (0, crypto_config_1.getSettingsEncryptionKeys)();
    const derived = Buffer.from(crypto_1.default.hkdfSync("sha256", active, Buffer.from("master-hrms-cloud-drive-oauth-state-salt-v1", "utf8"), Buffer.from("master-hrms-cloud-drive-oauth-state-hmac-v1", "utf8"), 32));
    cachedOAuthStateKey = { fingerprint, key: derived };
    return derived;
}
function signOAuthState(payload) {
    const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = crypto_1.default
        .createHmac("sha256", deriveOAuthStateSigningKey())
        .update(encodedPayload, "utf8")
        .digest("base64url");
    return `${encodedPayload}.${sig}`;
}
function hashSharePassword(password) {
    const salt = crypto_1.default.randomBytes(16).toString("hex");
    const derived = crypto_1.default.scryptSync(password, salt, 32).toString("hex");
    return `${salt}:${derived}`;
}
function verifySharePassword(password, storedHash) {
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
    const derivedBuf = crypto_1.default.scryptSync(password, salt, 32);
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derivedBuf.length !== expectedBuf.length) {
        return false;
    }
    return crypto_1.default.timingSafeEqual(derivedBuf, expectedBuf);
}
function computeShareStatus(share, now) {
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
function toSafeShareSummary(share, now = new Date()) {
    const remainingDownloads = share.maxDownloads === null ? null : Math.max(0, share.maxDownloads - share.downloadCount);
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
function assertShareAccessible(share, now) {
    if (share.revokedAt) {
        throw new CloudDriveVaultError("SHARE_REVOKED", "This public share link has been revoked.", 410);
    }
    if (share.expiresAt && now.getTime() >= new Date(share.expiresAt).getTime()) {
        throw new CloudDriveVaultError("SHARE_EXPIRED", "This public share link has expired.", 410);
    }
    if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads) {
        throw new CloudDriveVaultError("SHARE_DOWNLOAD_LIMIT_REACHED", "This public share link has reached its maximum download limit.", 410);
    }
}
function toMaskedCloudDriveView(def, record, syncedFileCount) {
    const configured = Boolean(record?.clientId && record?.hasClientSecret);
    const connected = Boolean(record?.enabled && configured && (record?.hasAccessToken || record?.hasRefreshToken));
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
class PrismaCloudDriveKbStore {
    async readSetting(tenantId, key, fallback) {
        const db = getDb();
        if (!db?.setting?.findFirst)
            return deepClone(fallback);
        const row = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.CLOUD_DRIVE_KB_SETTING_GROUP,
                key,
            },
        });
        if (!row?.valueJson || typeof row.valueJson !== "object") {
            return deepClone(fallback);
        }
        const payload = row.valueJson;
        if (payload.data !== undefined) {
            return deepClone(payload.data);
        }
        return deepClone(fallback);
    }
    async writeSetting(tenantId, key, data, actorId) {
        const db = getDb();
        if (!db?.setting)
            return;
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
                    group: exports.CLOUD_DRIVE_KB_SETTING_GROUP,
                    key,
                    valueType: "json",
                    valueJson: valueJson,
                    isSecret: false,
                    updatedBy: actorId || null,
                },
                update: {
                    group: exports.CLOUD_DRIVE_KB_SETTING_GROUP,
                    valueJson: valueJson,
                    updatedBy: actorId || null,
                },
            });
            return;
        }
        const existing = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.CLOUD_DRIVE_KB_SETTING_GROUP,
                key,
            },
        });
        if (existing) {
            await db.setting.update({
                where: { id: existing.id },
                data: { valueJson: valueJson, updatedBy: actorId || null, version: { increment: 1 } },
            });
        }
        else {
            await db.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: exports.CLOUD_DRIVE_KB_SETTING_GROUP,
                    key,
                    valueType: "json",
                    valueJson: valueJson,
                    isSecret: false,
                    version: 1,
                    updatedBy: actorId || null,
                },
            });
        }
    }
    async loadCloudDrives(tenantId) {
        return this.readSetting(tenantId, KEY_CLOUD_DRIVES, {});
    }
    async saveCloudDrives(tenantId, drives, actorId) {
        await this.writeSetting(tenantId, KEY_CLOUD_DRIVES, drives, actorId);
    }
    async loadPkceSessions(tenantId) {
        return this.readSetting(tenantId, KEY_CLOUD_DRIVE_PKCE, []);
    }
    async savePkceSessions(tenantId, sessions, actorId) {
        await this.writeSetting(tenantId, KEY_CLOUD_DRIVE_PKCE, sessions, actorId);
    }
    async loadIndexedFiles(tenantId) {
        return this.readSetting(tenantId, KEY_CLOUD_DRIVE_FILES, []);
    }
    async saveIndexedFiles(tenantId, files, actorId) {
        await this.writeSetting(tenantId, KEY_CLOUD_DRIVE_FILES, files, actorId);
    }
    async loadShares(tenantId) {
        return this.readSetting(tenantId, KEY_PUBLIC_SHARES, []);
    }
    async saveShares(tenantId, shares, actorId) {
        await this.writeSetting(tenantId, KEY_PUBLIC_SHARES, shares, actorId);
    }
    async findShareByTokenHash(tokenHash) {
        if (!isStrictSha256Hex(tokenHash))
            return null;
        const db = getDb();
        if (!db?.setting?.findMany)
            return null;
        const rows = await db.setting.findMany({
            where: {
                scope: "TENANT",
                group: exports.CLOUD_DRIVE_KB_SETTING_GROUP,
                key: KEY_PUBLIC_SHARES,
            },
        });
        for (const row of rows) {
            const tenantId = row.scopeId;
            if (!tenantId)
                continue;
            const shares = Array.isArray(row.valueJson?.data)
                ? row.valueJson.data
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
    async loadKbRevisions(tenantId) {
        return this.readSetting(tenantId, KEY_KB_REVISIONS, {});
    }
    async saveKbRevisions(tenantId, revisionsByArticle, actorId) {
        await this.writeSetting(tenantId, KEY_KB_REVISIONS, revisionsByArticle, actorId);
    }
    async loadKbVotes(tenantId) {
        return this.readSetting(tenantId, KEY_KB_VOTES, {});
    }
    async saveKbVotes(tenantId, votesByArticle, actorId) {
        await this.writeSetting(tenantId, KEY_KB_VOTES, votesByArticle, actorId);
    }
}
exports.PrismaCloudDriveKbStore = PrismaCloudDriveKbStore;
// ─── Injectable Serialized In-Memory Store (Deterministic Tests) ─────────────
class InMemoryCloudDriveKbStore {
    backing;
    constructor(backing) {
        this.backing = backing || new Map();
    }
    bucketKey(tenantId, key) {
        return `${tenantId}::${key}`;
    }
    read(tenantId, key, fallback) {
        const raw = this.backing.get(this.bucketKey(tenantId, key));
        if (!raw)
            return deepClone(fallback);
        return JSON.parse(raw);
    }
    write(tenantId, key, value) {
        this.backing.set(this.bucketKey(tenantId, key), JSON.stringify(value));
    }
    async loadCloudDrives(tenantId) {
        return this.read(tenantId, KEY_CLOUD_DRIVES, {});
    }
    async saveCloudDrives(tenantId, drives) {
        this.write(tenantId, KEY_CLOUD_DRIVES, drives);
    }
    async loadPkceSessions(tenantId) {
        return this.read(tenantId, KEY_CLOUD_DRIVE_PKCE, []);
    }
    async savePkceSessions(tenantId, sessions) {
        this.write(tenantId, KEY_CLOUD_DRIVE_PKCE, sessions);
    }
    async loadIndexedFiles(tenantId) {
        return this.read(tenantId, KEY_CLOUD_DRIVE_FILES, []);
    }
    async saveIndexedFiles(tenantId, files) {
        this.write(tenantId, KEY_CLOUD_DRIVE_FILES, files);
    }
    async loadShares(tenantId) {
        return this.read(tenantId, KEY_PUBLIC_SHARES, []);
    }
    async saveShares(tenantId, shares) {
        this.write(tenantId, KEY_PUBLIC_SHARES, shares);
    }
    async findShareByTokenHash(tokenHash) {
        if (!isStrictSha256Hex(tokenHash))
            return null;
        const suffix = `::${KEY_PUBLIC_SHARES}`;
        for (const [key, serialized] of this.backing.entries()) {
            if (!key.endsWith(suffix))
                continue;
            const tenantId = key.slice(0, -suffix.length);
            const shares = JSON.parse(serialized);
            if (!Array.isArray(shares))
                continue;
            for (const share of shares) {
                if (constantTimeTokenHashEquals(share.tokenHash, tokenHash)) {
                    return { tenantId, share: deepClone(share) };
                }
            }
        }
        return null;
    }
    async loadKbRevisions(tenantId) {
        return this.read(tenantId, KEY_KB_REVISIONS, {});
    }
    async saveKbRevisions(tenantId, revisionsByArticle) {
        this.write(tenantId, KEY_KB_REVISIONS, revisionsByArticle);
    }
    async loadKbVotes(tenantId) {
        return this.read(tenantId, KEY_KB_VOTES, {});
    }
    async saveKbVotes(tenantId, votesByArticle) {
        this.write(tenantId, KEY_KB_VOTES, votesByArticle);
    }
    getRawSnapshot() {
        return Object.fromEntries(this.backing.entries());
    }
}
exports.InMemoryCloudDriveKbStore = InMemoryCloudDriveKbStore;
let activeStore = new PrismaCloudDriveKbStore();
// ─── Cloud Drive OAuth Vault & Secure Expiring Public Shares Service ─────────
class CloudDriveVaultService {
    static dnsLookupOverride = undefined;
    static setStore(store) {
        activeStore = store;
    }
    static resetStore() {
        activeStore = new PrismaCloudDriveKbStore();
    }
    static setDnsLookup(fn) {
        CloudDriveVaultService.dnsLookupOverride = fn;
    }
    static resetDnsLookup() {
        CloudDriveVaultService.dnsLookupOverride = undefined;
    }
    static resolveSsrfOptions(options) {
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
    static async listCloudDrives(tenantId) {
        const cleanTenantId = validateTenantId(tenantId);
        const [drives, files] = await Promise.all([
            activeStore.loadCloudDrives(cleanTenantId),
            activeStore.loadIndexedFiles(cleanTenantId),
        ]);
        const countByProvider = new Map();
        for (const file of files) {
            countByProvider.set(file.providerKey, (countByProvider.get(file.providerKey) || 0) + 1);
        }
        return exports.CLOUD_STORAGE_PROVIDERS.map((def) => toMaskedCloudDriveView(def, drives[def.providerKey], countByProvider.get(def.providerKey) || 0));
    }
    /**
     * Internal / test audit helper: returns the raw persisted drive record (containing ONLY
     * encrypted Vault envelopes, never plaintext secrets).
     */
    static async getStoredCloudDriveRecord(tenantId, providerKey) {
        const cleanTenantId = validateTenantId(tenantId);
        const key = assertProviderKey(providerKey);
        const drives = await activeStore.loadCloudDrives(cleanTenantId);
        return drives[key] ? deepClone(drives[key]) : null;
    }
    /**
     * Server-internal helper to decrypt stored OAuth secrets using tenant+provider Vault AAD.
     * NEVER expose this output directly over HTTP APIs.
     */
    static async decryptCloudDriveSecrets(tenantId, providerKey) {
        const cleanTenantId = validateTenantId(tenantId);
        const key = assertProviderKey(providerKey);
        const drives = await activeStore.loadCloudDrives(cleanTenantId);
        const record = drives[key];
        if (!record?.encryptedSecrets) {
            return {};
        }
        return credential_vault_service_1.CredentialVaultService.decryptJson(cleanTenantId, buildDriveVaultNamespace(key), record.encryptedSecrets);
    }
    /**
     * Validates optional `customEndpointUrl` against SSRF, encrypts `clientSecret`,
     * `accessToken`, and `refreshToken` via `CredentialVaultService.encryptJson` bound
     * to `${tenantId}:cloud_drive:${providerKey}` AAD, and returns a masked view.
     */
    static async saveCloudDriveConfig(tenantId, providerKey, input, actor, options) {
        const cleanTenantId = validateTenantId(tenantId);
        const key = assertProviderKey(providerKey);
        const def = exports.CLOUD_STORAGE_PROVIDERS_BY_KEY[key];
        const [drives, files] = await Promise.all([
            activeStore.loadCloudDrives(cleanTenantId),
            activeStore.loadIndexedFiles(cleanTenantId),
        ]);
        const existing = drives[key];
        let validatedCustomEndpointUrl = existing?.customEndpointUrl ?? null;
        if (input.customEndpointUrl !== undefined) {
            if (input.customEndpointUrl === null || input.customEndpointUrl.trim() === "") {
                validatedCustomEndpointUrl = null;
            }
            else {
                const safeResult = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)(input.customEndpointUrl, CloudDriveVaultService.resolveSsrfOptions(options));
                validatedCustomEndpointUrl = safeResult.url;
            }
        }
        const clientId = input.clientId !== undefined
            ? (input.clientId || "").trim()
            : existing?.clientId || "";
        const enabled = input.enabled !== undefined ? Boolean(input.enabled) : Boolean(existing?.enabled);
        if (enabled && !clientId) {
            throw new CloudDriveVaultError("INVALID_CONFIG", `Cloud drive '${key}' requires a non-empty clientId when enabled.`, 400);
        }
        // Load existing secret bundle (if any) so omitted secret fields are preserved on partial updates
        const namespace = buildDriveVaultNamespace(key);
        let mergedSecrets = {};
        if (existing?.encryptedSecrets) {
            mergedSecrets = credential_vault_service_1.CredentialVaultService.decryptJson(cleanTenantId, namespace, existing.encryptedSecrets);
        }
        const applySecretField = (field, incoming) => {
            if (incoming === undefined)
                return;
            if (incoming === null || incoming.trim() === "") {
                delete mergedSecrets[field];
            }
            else {
                mergedSecrets[field] = incoming.trim();
            }
        };
        applySecretField("clientSecret", input.clientSecret);
        applySecretField("accessToken", input.accessToken);
        applySecretField("refreshToken", input.refreshToken);
        const hasClientSecret = Boolean(mergedSecrets.clientSecret);
        const hasAccessToken = Boolean(mergedSecrets.accessToken);
        const hasRefreshToken = Boolean(mergedSecrets.refreshToken);
        const encryptedSecrets = hasClientSecret || hasAccessToken || hasRefreshToken
            ? credential_vault_service_1.CredentialVaultService.encryptJson(cleanTenantId, namespace, mergedSecrets)
            : null;
        const nowIso = new Date().toISOString();
        const isNowConnected = Boolean(enabled && clientId && hasClientSecret && (hasAccessToken || hasRefreshToken));
        const cleanScopes = Array.isArray(input.scopes) && input.scopes.length > 0
            ? Array.from(new Set(input.scopes.map((s) => String(s).trim()).filter(Boolean)))
            : existing?.scopes && existing.scopes.length > 0
                ? [...existing.scopes]
                : [...def.defaultScopes];
        const record = {
            tenantId: cleanTenantId,
            providerKey: key,
            clientId,
            enabled,
            accountEmail: input.accountEmail !== undefined
                ? input.accountEmail?.trim() || null
                : existing?.accountEmail ?? null,
            customEndpointUrl: validatedCustomEndpointUrl,
            rootFolderPath: input.rootFolderPath !== undefined
                ? (input.rootFolderPath || "/").trim() || "/"
                : existing?.rootFolderPath || "/",
            scopes: cleanScopes,
            encryptedSecrets,
            hasClientSecret,
            maskedClientSecret: credential_vault_service_1.CredentialVaultService.maskSecret(mergedSecrets.clientSecret),
            hasAccessToken,
            maskedAccessToken: credential_vault_service_1.CredentialVaultService.maskSecret(mergedSecrets.accessToken),
            hasRefreshToken,
            maskedRefreshToken: credential_vault_service_1.CredentialVaultService.maskSecret(mergedSecrets.refreshToken),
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
    static async generateOAuthPkceStart(tenantId, providerKey, redirectUri, options) {
        const cleanTenantId = validateTenantId(tenantId);
        const key = assertProviderKey(providerKey);
        const def = exports.CLOUD_STORAGE_PROVIDERS_BY_KEY[key];
        const safeRedirect = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)(redirectUri, CloudDriveVaultService.resolveSsrfOptions(options));
        const drives = await activeStore.loadCloudDrives(cleanTenantId);
        const config = drives[key];
        if (!config || !config.clientId) {
            throw new CloudDriveVaultError("DRIVE_NOT_CONFIGURED", `Cloud drive '${key}' must have a configured clientId before initiating OAuth PKCE flow.`, 400);
        }
        const now = options?.now ?? new Date();
        const expiresAtMs = now.getTime() + PKCE_SESSION_TTL_MS;
        const expiresAt = new Date(expiresAtMs).toISOString();
        // RFC 7636 PKCE S256: 32 random bytes -> base64url verifier -> SHA-256 base64url challenge
        const codeVerifier = crypto_1.default.randomBytes(32).toString("base64url");
        const codeChallenge = crypto_1.default.createHash("sha256").update(codeVerifier, "ascii").digest("base64url");
        // Signed anti-CSRF state bound to tenantId + providerKey + expiration
        const nonce = crypto_1.default.randomBytes(16).toString("hex");
        const state = signOAuthState({
            n: nonce,
            t: cleanTenantId,
            p: key,
            exp: expiresAtMs,
        });
        const encryptedCodeVerifier = credential_vault_service_1.CredentialVaultService.encryptString(cleanTenantId, buildPkceVaultNamespace(key), codeVerifier);
        const existingSessions = await activeStore.loadPkceSessions(cleanTenantId);
        const activeSessions = existingSessions.filter((s) => new Date(s.expiresAt).getTime() > now.getTime());
        activeSessions.push({
            id: crypto_1.default.randomUUID(),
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
        const scopes = Array.isArray(options?.scopes) && options.scopes.length > 0
            ? options.scopes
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
    static verifyOAuthState(tenantId, providerKey, state, now = new Date()) {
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
        const expectedSig = crypto_1.default
            .createHmac("sha256", deriveOAuthStateSigningKey())
            .update(encodedPayload, "utf8")
            .digest("base64url");
        const sigA = Buffer.from(providedSig, "utf8");
        const sigB = Buffer.from(expectedSig, "utf8");
        if (sigA.length !== sigB.length || !crypto_1.default.timingSafeEqual(sigA, sigB)) {
            return { valid: false, reason: "Invalid state signature" };
        }
        try {
            const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
            if (payload.t !== cleanTenantId || payload.p !== key) {
                return { valid: false, reason: "State tenant or provider mismatch" };
            }
            if (!payload.exp || now.getTime() >= payload.exp) {
                return { valid: false, reason: "State token expired" };
            }
            return { valid: true };
        }
        catch {
            return { valid: false, reason: "Unparseable state payload" };
        }
    }
    /**
     * Completes the OAuth 2.0 PKCE S256 callback handshake: verifies anti-CSRF state,
     * consumes the one-time PKCE verifier session, exchanges the authorization code for tokens,
     * and encrypts the resulting tokens inside the tenant vault.
     */
    static async completeOAuthPkceCallback(tenantId, providerKey, input, options) {
        const cleanTenantId = validateTenantId(tenantId);
        const key = assertProviderKey(providerKey);
        const def = exports.CLOUD_STORAGE_PROVIDERS_BY_KEY[key];
        const now = options?.now ?? new Date();
        const code = typeof input?.code === "string" ? input.code.trim() : "";
        const state = typeof input?.state === "string" ? input.state.trim() : "";
        if (!code || !state) {
            throw new CloudDriveVaultError("INVALID_OAUTH_CALLBACK", "Authorization code and state are required.", 400);
        }
        const stateCheck = CloudDriveVaultService.verifyOAuthState(cleanTenantId, key, state, now);
        if (!stateCheck.valid) {
            throw new CloudDriveVaultError("INVALID_OAUTH_STATE", stateCheck.reason || "OAuth anti-CSRF state validation failed.", 400);
        }
        const existingSessions = await activeStore.loadPkceSessions(cleanTenantId);
        const expectedHash = sha256Hex(state);
        const sessionIdx = existingSessions.findIndex((s) => s.providerKey === key &&
            s.stateHash === expectedHash &&
            new Date(s.expiresAt).getTime() > now.getTime());
        if (sessionIdx === -1) {
            throw new CloudDriveVaultError("PKCE_SESSION_NOT_FOUND", "OAuth PKCE session expired or already consumed. Please initiate authorization again.", 400);
        }
        const session = existingSessions[sessionIdx];
        const remainingSessions = existingSessions.filter((_, idx) => idx !== sessionIdx);
        await activeStore.savePkceSessions(cleanTenantId, remainingSessions);
        const codeVerifier = credential_vault_service_1.CredentialVaultService.decryptString(cleanTenantId, buildPkceVaultNamespace(key), session.encryptedCodeVerifier);
        const drives = await activeStore.loadCloudDrives(cleanTenantId);
        const config = drives[key];
        if (!config || !config.clientId) {
            throw new CloudDriveVaultError("DRIVE_NOT_CONFIGURED", `Cloud drive '${key}' is not configured for this workspace.`, 400);
        }
        const existingSecrets = await CloudDriveVaultService.decryptCloudDriveSecrets(cleanTenantId, key);
        const safeTokenUrl = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)(def.tokenEndpoint, CloudDriveVaultService.resolveSsrfOptions(options));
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
        const tokenJson = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
            throw new CloudDriveVaultError("OAUTH_TOKEN_EXCHANGE_FAILED", tokenJson?.error_description || tokenJson?.error || `Token exchange failed with HTTP ${tokenRes.status}.`, 502);
        }
        const updatedProvider = await CloudDriveVaultService.saveCloudDriveConfig(cleanTenantId, key, {
            enabled: true,
            accessToken: String(tokenJson.access_token),
            ...(tokenJson.refresh_token ? { refreshToken: String(tokenJson.refresh_token) } : {}),
        }, options?.actor);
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
    static async indexCloudFileLink(tenantId, providerKey, input, options) {
        const cleanTenantId = validateTenantId(tenantId);
        const key = assertProviderKey(providerKey);
        const externalFileId = typeof input?.externalFileId === "string" ? input.externalFileId.trim() : "";
        const name = typeof input?.name === "string" ? input.name.trim() : "";
        if (!externalFileId || !name) {
            throw new CloudDriveVaultError("INVALID_FILE_LINK", "externalFileId and name are required to index a cloud file link.", 400);
        }
        const safeWebUrl = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)(input.webUrl, CloudDriveVaultService.resolveSsrfOptions(options));
        const sizeBytes = input.sizeBytes === undefined || input.sizeBytes === null ? 0 : Number(input.sizeBytes);
        if (!Number.isFinite(sizeBytes) || sizeBytes < 0) {
            throw new CloudDriveVaultError("INVALID_FILE_LINK", "sizeBytes must be a non-negative finite number.", 400);
        }
        const files = await activeStore.loadIndexedFiles(cleanTenantId);
        const nowIso = new Date().toISOString();
        const existingIdx = files.findIndex((f) => f.providerKey === key && f.externalFileId === externalFileId);
        const record = {
            id: existingIdx >= 0 ? files[existingIdx].id : crypto_1.default.randomUUID(),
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
        }
        else {
            files.unshift(record);
        }
        await activeStore.saveIndexedFiles(cleanTenantId, files, options?.actor);
        return deepClone(record);
    }
    /**
     * Lists indexed cloud files for a tenant across all 4 providers or filtered to one provider/search query.
     */
    static async listIndexedFiles(tenantId, providerKey, filters) {
        const cleanTenantId = validateTenantId(tenantId);
        const normalizedProvider = providerKey ? assertProviderKey(providerKey) : undefined;
        let files = await activeStore.loadIndexedFiles(cleanTenantId);
        if (normalizedProvider) {
            files = files.filter((f) => f.providerKey === normalizedProvider);
        }
        if (filters?.search && filters.search.trim()) {
            const q = filters.search.trim().toLowerCase();
            files = files.filter((f) => f.name.toLowerCase().includes(q) ||
                f.folderPath.toLowerCase().includes(q) ||
                f.mimeType.toLowerCase().includes(q) ||
                f.externalFileId.toLowerCase().includes(q));
        }
        return files.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    // ─── Expiring Password-Protected Public File Shares ────────────────────────
    /**
     * Creates an expiring, optionally password-protected public file share link.
     * Returns the raw 32-byte URL-safe token ONCE; persists ONLY its SHA-256 hash
     * and salted `scryptSync` password hash.
     */
    static async createSecureShare(tenantId, input) {
        const cleanTenantId = validateTenantId(tenantId);
        const fileName = typeof input?.fileName === "string" ? input.fileName.trim() : "";
        if (!fileName) {
            throw new CloudDriveVaultError("INVALID_SHARE_INPUT", "fileName is required to create a public share.", 400);
        }
        let maxDownloads = null;
        if (input.maxDownloads !== undefined && input.maxDownloads !== null) {
            const parsedMax = Number(input.maxDownloads);
            if (!Number.isInteger(parsedMax) || parsedMax < 1) {
                throw new CloudDriveVaultError("INVALID_SHARE_INPUT", "maxDownloads must be a positive integer.", 400);
            }
            maxDownloads = parsedMax;
        }
        const sizeBytes = input.sizeBytes === undefined || input.sizeBytes === null ? 0 : Number(input.sizeBytes);
        if (!Number.isFinite(sizeBytes) || sizeBytes < 0) {
            throw new CloudDriveVaultError("INVALID_SHARE_INPUT", "sizeBytes must be a non-negative finite number.", 400);
        }
        const now = new Date();
        let expiresAt = null;
        if (input.expiresAt !== undefined && input.expiresAt !== null) {
            const parsedDate = input.expiresAt instanceof Date ? input.expiresAt : new Date(String(input.expiresAt));
            if (Number.isNaN(parsedDate.getTime())) {
                throw new CloudDriveVaultError("INVALID_SHARE_INPUT", "expiresAt must be a valid ISO timestamp or Date.", 400);
            }
            expiresAt = parsedDate.toISOString();
        }
        else {
            const hours = input.expiresInHours === undefined || input.expiresInHours === null
                ? DEFAULT_SHARE_EXPIRES_IN_HOURS
                : Number(input.expiresInHours);
            if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_SHARE_EXPIRES_IN_HOURS) {
                throw new CloudDriveVaultError("INVALID_SHARE_INPUT", `expiresInHours must be between 0 and ${MAX_SHARE_EXPIRES_IN_HOURS}.`, 400);
            }
            expiresAt = new Date(now.getTime() + Math.round(hours * 3600 * 1000)).toISOString();
        }
        const rawToken = crypto_1.default.randomBytes(32).toString("base64url");
        const tokenHash = sha256Hex(rawToken);
        const hasPassword = typeof input.password === "string" && input.password.length > 0;
        const passwordHash = hasPassword ? hashSharePassword(input.password) : null;
        const storedShare = {
            id: crypto_1.default.randomUUID(),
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
    static async inspectPublicShare(rawToken, options) {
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
        const remainingDownloads = match.share.maxDownloads === null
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
    static async accessPublicShare(rawToken, input = {}) {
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
                throw new CloudDriveVaultError("INVALID_SHARE_PASSWORD", "Invalid or missing share password.", 401);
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
        const remainingDownloads = target.maxDownloads === null ? null : Math.max(0, target.maxDownloads - target.downloadCount);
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
                grantId: crypto_1.default.randomUUID(),
                issuedAt: nowIso,
                expiresAt: new Date(now.getTime() + 5 * 60 * 1000).toISOString(),
                contentDisposition: `attachment; filename="${safeFilename}"`,
            },
        };
    }
    /**
     * Lists all shares for a tenant without ever exposing raw tokens, token hashes, or password hashes.
     */
    static async listShares(tenantId, now = new Date()) {
        const cleanTenantId = validateTenantId(tenantId);
        const shares = await activeStore.loadShares(cleanTenantId);
        return shares.map((s) => toSafeShareSummary(s, now));
    }
    /**
     * Revokes a tenant-owned public share immediately (cross-tenant isolation enforced).
     */
    static async revokeShare(tenantId, shareId, actor) {
        const cleanTenantId = validateTenantId(tenantId);
        const cleanShareId = typeof shareId === "string" ? shareId.trim() : "";
        if (!cleanShareId) {
            throw new CloudDriveVaultError("SHARE_NOT_FOUND", "shareId is required.", 404);
        }
        const shares = await activeStore.loadShares(cleanTenantId);
        const target = shares.find((s) => s.id === cleanShareId);
        if (!target) {
            throw new CloudDriveVaultError("SHARE_NOT_FOUND", "Public share not found for this tenant.", 404);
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
exports.CloudDriveVaultService = CloudDriveVaultService;
// ─── Knowledge Base Revisions, Rollback & Helpfulness Voting Service ─────────
class KbRevisionService {
    static setStore(store) {
        activeStore = store;
    }
    static resetStore() {
        activeStore = new PrismaCloudDriveKbStore();
    }
    /**
     * Sanitizes Knowledge Base article body HTML via `HtmlSanitizerService.sanitizeTemplateHtml`
     * (stripping `<script>`, inline `on*=` event handlers, `javascript:`/`data:` URIs,
     * `<svg>`, `<style>`, and `<iframe>` while preserving safe headings, paragraphs,
     * lists, links, tables, and code blocks).
     */
    static sanitizeArticleContent(htmlOrText) {
        if (typeof htmlOrText !== "string" || htmlOrText.length === 0) {
            return "";
        }
        return html_sanitizer_service_1.HtmlSanitizerService.sanitizeTemplateHtml(htmlOrText, {
            allowIframes: false,
            allowHttpImages: false,
        });
    }
    /**
     * Records an incremental versioned revision (`v1`, `v2`, ...) with SHA-256 content hash
     * and XSS-sanitized content.
     */
    static async recordRevision(tenantId, articleId, input) {
        const cleanTenantId = validateTenantId(tenantId);
        const cleanArticleId = typeof articleId === "string" ? articleId.trim() : "";
        const cleanTitle = typeof input?.title === "string" ? input.title.trim() : "";
        if (!cleanArticleId || !cleanTitle) {
            throw new CloudDriveVaultError("INVALID_KB_INPUT", "articleId and title are required to record a KB revision.", 400);
        }
        const sanitizedContent = KbRevisionService.sanitizeArticleContent(input.content ?? "");
        const sanitizedSummary = input.summary !== undefined
            ? KbRevisionService.sanitizeArticleContent(input.summary)
            : undefined;
        const allRevisions = await activeStore.loadKbRevisions(cleanTenantId);
        const articleRevisions = Array.isArray(allRevisions[cleanArticleId])
            ? allRevisions[cleanArticleId]
            : [];
        const version = articleRevisions.length + 1;
        const versionLabel = `v${version}`;
        const contentHash = sha256Hex(JSON.stringify({
            title: cleanTitle,
            summary: sanitizedSummary ?? "",
            content: sanitizedContent,
        }));
        const revision = {
            id: crypto_1.default.randomUUID(),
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
    static async listRevisions(tenantId, articleId) {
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
    static async getRevisionForRollback(tenantId, articleId, revisionId, options) {
        const cleanTenantId = validateTenantId(tenantId);
        const cleanArticleId = typeof articleId === "string" ? articleId.trim() : "";
        const cleanRevisionId = typeof revisionId === "string" ? revisionId.trim() : "";
        if (!cleanArticleId || !cleanRevisionId) {
            throw new CloudDriveVaultError("REVISION_NOT_FOUND", "articleId and revisionId are required for rollback.", 404);
        }
        const allRevisions = await activeStore.loadKbRevisions(cleanTenantId);
        const list = Array.isArray(allRevisions[cleanArticleId]) ? allRevisions[cleanArticleId] : [];
        const target = list.find((rev) => rev.id === cleanRevisionId);
        if (!target) {
            throw new CloudDriveVaultError("REVISION_NOT_FOUND", `Revision '${cleanRevisionId}' was not found for article '${cleanArticleId}'.`, 404);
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
    static async recordArticleVote(tenantId, articleId, input) {
        const cleanTenantId = validateTenantId(tenantId);
        const cleanArticleId = typeof articleId === "string" ? articleId.trim() : "";
        const cleanVoterKey = typeof input?.voterKey === "string" ? input.voterKey.trim() : "";
        if (!cleanArticleId || !cleanVoterKey) {
            throw new CloudDriveVaultError("INVALID_KB_INPUT", "articleId and voterKey are required to record a vote.", 400);
        }
        const allVotes = await activeStore.loadKbVotes(cleanTenantId);
        const entry = allVotes[cleanArticleId] || {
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
            if (val)
                helpfulCount += 1;
            else
                unhelpfulCount += 1;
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
    static async getArticleVoteStats(tenantId, articleId) {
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
            if (val)
                helpfulCount += 1;
            else
                unhelpfulCount += 1;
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
exports.KbRevisionService = KbRevisionService;
