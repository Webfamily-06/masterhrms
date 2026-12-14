"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
const http_1 = __importDefault(require("http"));
const crypto_1 = __importDefault(require("crypto"));
const express_1 = __importDefault(require("express"));
const client_s3_1 = require("@aws-sdk/client-s3");
const vitest_1 = require("vitest");
const { mockAuditLogMutation, mockOutboxCreateEvent, mockDb, mockAuthState, } = vitest_1.vi.hoisted(() => {
    const auditFn = vitest_1.vi.fn().mockResolvedValue({ id: "audit-1" });
    const outboxFn = vitest_1.vi.fn().mockResolvedValue({ id: "outbox-1" });
    const createModelMock = () => ({
        findMany: vitest_1.vi.fn().mockResolvedValue([]),
        count: vitest_1.vi.fn().mockResolvedValue(0),
        upsert: vitest_1.vi.fn().mockResolvedValue({}),
    });
    const db = {
        tenant: {
            findUnique: vitest_1.vi.fn(),
        },
        department: createModelMock(),
        leaveType: createModelMock(),
        leaveRequest: createModelMock(),
        announcement: createModelMock(),
        workspaceTodo: createModelMock(),
        workspaceNote: createModelMock(),
        customer: createModelMock(),
        assetCategory: createModelMock(),
        $transaction: vitest_1.vi.fn(async (cb) => cb(db)),
    };
    const authState = {
        tenantId: "tenant-alpha",
        userId: "user-admin-1",
        roles: ["tenant_admin", "admin"],
    };
    return {
        mockAuditLogMutation: auditFn,
        mockOutboxCreateEvent: outboxFn,
        mockDb: db,
        mockAuthState: authState,
    };
});
vitest_1.vi.mock("../../../prisma", () => ({
    prisma: mockDb,
    rawPrisma: mockDb,
}));
vitest_1.vi.mock("../../../services/audit.service", () => ({
    AuditService: {
        logMutation: (...args) => mockAuditLogMutation(...args),
    },
}));
vitest_1.vi.mock("../../../services/outbox.service", () => ({
    OutboxService: {
        createOutboxEvent: (...args) => mockOutboxCreateEvent(...args),
    },
}));
vitest_1.vi.mock("../../../middleware/auth", () => ({
    requireAuth: (req, _res, next) => {
        req.tenantId = mockAuthState.tenantId;
        req.user = {
            userId: mockAuthState.userId,
            tenantId: mockAuthState.tenantId,
            roles: [...mockAuthState.roles],
        };
        next();
    },
    requireRole: (...allowedRoles) => (req, res, next) => {
        const roles = req.user?.roles || [];
        if (!roles.some((r) => allowedRoles.includes(r))) {
            return res.status(403).json({ error: "Forbidden: Insufficient permissions" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../../middleware/entitlements", () => ({
    requireEntitlement: () => (_req, _res, next) => next(),
}));
const backup_restore_service_1 = require("../backup-restore.service");
const backup_restore_routes_1 = require("../backup-restore.routes");
function seedMockTenantData(tenantId, slug) {
    mockDb.tenant.findUnique.mockImplementation(async ({ where }) => {
        if (where?.id === tenantId) {
            return { id: tenantId, slug, name: `${slug.toUpperCase()} Corp` };
        }
        if (where?.id === "tenant-beta") {
            return { id: "tenant-beta", slug: "beta-corp", name: "Beta Corp" };
        }
        return null;
    });
    mockDb.department.findMany.mockResolvedValue([
        { id: "dept-1", tenantId, name: "Executive Payroll" },
    ]);
    mockDb.customer.findMany.mockResolvedValue([
        {
            id: "cust-1",
            tenantId,
            name: "Alice Confidential",
            email: "ceo.secret@acme-corp.internal",
            phone: "+1-555-0199-8877",
        },
    ]);
    mockDb.workspaceNote.findMany.mockResolvedValue([
        {
            id: "note-1",
            tenantId,
            title: "Board Compensation Memo",
            content: "SSN-REDACTED-SENSITIVE-RECORD-99123",
        },
    ]);
    mockDb.leaveType.findMany.mockResolvedValue([]);
    mockDb.leaveRequest.findMany.mockResolvedValue([]);
    mockDb.announcement.findMany.mockResolvedValue([]);
    mockDb.workspaceTodo.findMany.mockResolvedValue([]);
    mockDb.assetCategory.findMany.mockResolvedValue([]);
}
function createTestServer() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/backup-restore", backup_restore_routes_1.backupRestoreRouter);
    return app;
}
async function withServer(app, fn) {
    const server = http_1.default.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const address = server.address();
    if (!address || typeof address === "string") {
        server.close();
        throw new Error("Failed to bind ephemeral test server.");
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;
    try {
        return await fn(baseUrl);
    }
    finally {
        await new Promise((resolve) => server.close(() => resolve()));
    }
}
(0, vitest_1.describe)("Backup & Restore Security Hardening (Plan 1.2)", () => {
    let tempRoot;
    const originalEnv = {};
    const ENV_KEYS = [
        "TENANT_BACKUPS_ROOT",
        "STORAGE_ENCRYPTION_KEY",
        "FILE_SIGNING_SECRET",
        "BACKUP_S3_BUCKET",
        "BACKUP_S3_ENDPOINT",
        "BACKUP_S3_REGION",
        "BACKUP_S3_ACCESS_KEY_ID",
        "BACKUP_S3_SECRET_ACCESS_KEY",
    ];
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        for (const k of ENV_KEYS) {
            originalEnv[k] = process.env[k];
        }
        tempRoot = fs_1.default.mkdtempSync(path_1.default.join(os_1.default.tmpdir(), "hrms-backup-sec-"));
        process.env.TENANT_BACKUPS_ROOT = tempRoot;
        process.env.STORAGE_ENCRYPTION_KEY = crypto_1.default.randomBytes(32).toString("hex");
        process.env.FILE_SIGNING_SECRET = "test-file-signing-secret-with-high-entropy-64-chars-0123456789ab";
        delete process.env.BACKUP_S3_BUCKET;
        delete process.env.BACKUP_S3_ENDPOINT;
        delete process.env.BACKUP_S3_REGION;
        delete process.env.BACKUP_S3_ACCESS_KEY_ID;
        delete process.env.BACKUP_S3_SECRET_ACCESS_KEY;
        mockAuthState.tenantId = "tenant-alpha";
        mockAuthState.userId = "user-admin-1";
        mockAuthState.roles = ["tenant_admin", "admin"];
        seedMockTenantData("tenant-alpha", "acme");
    });
    (0, vitest_1.afterEach)(() => {
        vitest_1.vi.restoreAllMocks();
        for (const k of ENV_KEYS) {
            if (originalEnv[k] === undefined) {
                delete process.env[k];
            }
            else {
                process.env[k] = originalEnv[k];
            }
        }
        if (tempRoot && fs_1.default.existsSync(tempRoot)) {
            fs_1.default.rmSync(tempRoot, { recursive: true, force: true });
        }
    });
    (0, vitest_1.describe)("1. AES-256-GCM Encryption at Rest & Zero Plaintext Leakage", () => {
        (0, vitest_1.it)("writes .backup.enc encrypted artifacts on disk containing zero plaintext tenant PII/emails or JSON", async () => {
            const bundle = await backup_restore_service_1.BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1", {
                ipAddress: "127.0.0.1",
                userAgent: "vitest",
            });
            const tenantDir = path_1.default.join(tempRoot, "tenant-alpha");
            const files = fs_1.default.readdirSync(tenantDir);
            (0, vitest_1.expect)(files).toEqual([`${bundle.manifest.backupId}.backup.enc`]);
            const encPath = path_1.default.join(tenantDir, `${bundle.manifest.backupId}.backup.enc`);
            const rawDiskBytes = fs_1.default.readFileSync(encPath);
            const rawUtf8 = rawDiskBytes.toString("utf8");
            const rawLatin1 = rawDiskBytes.toString("latin1");
            // Envelope starts with MHBK\x01 magic header
            (0, vitest_1.expect)(rawDiskBytes.subarray(0, 4).toString("ascii")).toBe("MHBK");
            (0, vitest_1.expect)(rawDiskBytes[4]).toBe(0x01);
            // Zero plaintext PII, emails, notes, or JSON structure on disk
            for (const secretString of [
                "ceo.secret@acme-corp.internal",
                "Alice Confidential",
                "+1-555-0199-8877",
                "SSN-REDACTED-SENSITIVE-RECORD-99123",
                "Executive Payroll",
                "Board Compensation Memo",
                "checksumSha256",
                "WorkspaceNote",
            ]) {
                (0, vitest_1.expect)(rawUtf8).not.toContain(secretString);
                (0, vitest_1.expect)(rawLatin1).not.toContain(secretString);
            }
            (0, vitest_1.expect)(() => JSON.parse(rawUtf8)).toThrow();
            // Decryption with correct tenantId restores exact original data
            const decrypted = backup_restore_service_1.BackupRestoreService.decryptBackupBundle(rawDiskBytes, "tenant-alpha");
            (0, vitest_1.expect)(decrypted.manifest.backupId).toBe(bundle.manifest.backupId);
            (0, vitest_1.expect)(decrypted.data.Customer[0].email).toBe("ceo.secret@acme-corp.internal");
            // Listing reports encrypted: true metadata
            const listed = backup_restore_service_1.BackupRestoreService.listTenantBackups("tenant-alpha");
            (0, vitest_1.expect)(listed).toHaveLength(1);
            (0, vitest_1.expect)(listed[0].encrypted).toBe(true);
            (0, vitest_1.expect)(listed[0].encryptionAlgorithm).toBe("aes-256-gcm");
            (0, vitest_1.expect)(listed[0].filename).toBe(`${bundle.manifest.backupId}.backup.enc`);
        });
        (0, vitest_1.it)("uses a fresh random 12-byte IV on every encryption so identical bundles produce distinct ciphertexts", async () => {
            const bundle = await backup_restore_service_1.BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
            const enc1 = backup_restore_service_1.BackupRestoreService.encryptBackupBundle(bundle, "tenant-alpha");
            const enc2 = backup_restore_service_1.BackupRestoreService.encryptBackupBundle(bundle, "tenant-alpha");
            (0, vitest_1.expect)(enc1.subarray(5, 17).equals(enc2.subarray(5, 17))).toBe(false);
            (0, vitest_1.expect)(enc1.equals(enc2)).toBe(false);
        });
        (0, vitest_1.it)("maintains transition read compatibility for legacy unencrypted .json snapshots flagged encrypted: false", async () => {
            const data = {
                Department: [{ id: "d-legacy", tenantId: "tenant-alpha", name: "Legacy Dept" }],
                LeaveType: [],
                LeaveRequest: [],
                Announcement: [],
                WorkspaceTodo: [],
                WorkspaceNote: [],
                Customer: [],
                AssetCategory: [],
            };
            const checksumSha256 = crypto_1.default.createHash("sha256").update(JSON.stringify(data)).digest("hex");
            const legacyBundle = {
                manifest: {
                    version: "1.0.0",
                    backupId: "backup_legacy_001",
                    tenantId: "tenant-alpha",
                    workspaceSlug: "acme",
                    createdAt: "2026-01-01T00:00:00.000Z",
                    modulesIncluded: Object.keys(data),
                    modelCounts: { Department: 1 },
                    checksumSha256,
                    totalRecords: 1,
                },
                data,
            };
            const tenantDir = path_1.default.join(tempRoot, "tenant-alpha");
            fs_1.default.mkdirSync(tenantDir, { recursive: true });
            fs_1.default.writeFileSync(path_1.default.join(tenantDir, "backup_legacy_001.json"), JSON.stringify(legacyBundle), "utf8");
            const list = backup_restore_service_1.BackupRestoreService.listTenantBackups("tenant-alpha");
            (0, vitest_1.expect)(list).toHaveLength(1);
            (0, vitest_1.expect)(list[0].id).toBe("backup_legacy_001");
            (0, vitest_1.expect)(list[0].encrypted).toBe(false);
            const validation = backup_restore_service_1.BackupRestoreService.validateBackupBundle("tenant-alpha", "backup_legacy_001");
            (0, vitest_1.expect)(validation.valid).toBe(true);
            (0, vitest_1.expect)(validation.encrypted).toBe(false);
        });
    });
    (0, vitest_1.describe)("2. Tenant AAD Binding, Tamper Detection & Restore Verification", () => {
        (0, vitest_1.it)("fails decryption when attempting to decrypt with a different tenantId", async () => {
            const bundle = await backup_restore_service_1.BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
            const encPath = backup_restore_service_1.BackupRestoreService.getTenantBackupFilePath("tenant-alpha", bundle.manifest.backupId);
            const encBytes = fs_1.default.readFileSync(encPath);
            (0, vitest_1.expect)(() => backup_restore_service_1.BackupRestoreService.decryptBackupBundle(encBytes, "tenant-beta")).toThrow(backup_restore_service_1.BackupSecurityError);
            // Even if someone physically copied the .backup.enc file into tenant-beta's folder
            const betaDir = path_1.default.join(tempRoot, "tenant-beta");
            fs_1.default.mkdirSync(betaDir, { recursive: true });
            fs_1.default.copyFileSync(encPath, path_1.default.join(betaDir, `${bundle.manifest.backupId}.backup.enc`));
            const crossValidation = backup_restore_service_1.BackupRestoreService.validateBackupBundle("tenant-beta", bundle.manifest.backupId);
            (0, vitest_1.expect)(crossValidation.valid).toBe(false);
            await (0, vitest_1.expect)(backup_restore_service_1.BackupRestoreService.dryRunRestore("tenant-beta", bundle.manifest.backupId)).rejects.toThrow();
            await (0, vitest_1.expect)(backup_restore_service_1.BackupRestoreService.executeRestore("tenant-beta", bundle.manifest.backupId, "CONFIRM_RESTORE_beta-corp")).rejects.toThrow();
            (0, vitest_1.expect)(mockDb.$transaction).not.toHaveBeenCalled();
        });
        (0, vitest_1.it)("fails AES-256-GCM authentication tag check on tampered ciphertext, authTag, or IV", async () => {
            const bundle = await backup_restore_service_1.BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
            const original = backup_restore_service_1.BackupRestoreService.encryptBackupBundle(bundle, "tenant-alpha");
            // Tamper ciphertext byte
            const tamperedCiphertext = Buffer.from(original);
            tamperedCiphertext[tamperedCiphertext.length - 1] ^= 0xff;
            (0, vitest_1.expect)(() => backup_restore_service_1.BackupRestoreService.decryptBackupBundle(tamperedCiphertext, "tenant-alpha")).toThrow(/GCM authentication tag/i);
            // Tamper GCM auth tag byte (offset 17..32)
            const tamperedTag = Buffer.from(original);
            tamperedTag[20] ^= 0x01;
            (0, vitest_1.expect)(() => backup_restore_service_1.BackupRestoreService.decryptBackupBundle(tamperedTag, "tenant-alpha")).toThrow(backup_restore_service_1.BackupSecurityError);
            // Tamper IV byte (offset 5..16)
            const tamperedIv = Buffer.from(original);
            tamperedIv[8] ^= 0x80;
            (0, vitest_1.expect)(() => backup_restore_service_1.BackupRestoreService.decryptBackupBundle(tamperedIv, "tenant-alpha")).toThrow(backup_restore_service_1.BackupSecurityError);
            // Write tampered ciphertext onto disk and ensure dry-run & executeRestore reject it
            const encPath = backup_restore_service_1.BackupRestoreService.getTenantBackupFilePath("tenant-alpha", bundle.manifest.backupId);
            fs_1.default.writeFileSync(encPath, tamperedCiphertext);
            await (0, vitest_1.expect)(backup_restore_service_1.BackupRestoreService.dryRunRestore("tenant-alpha", bundle.manifest.backupId)).rejects.toThrow();
            await (0, vitest_1.expect)(backup_restore_service_1.BackupRestoreService.executeRestore("tenant-alpha", bundle.manifest.backupId, "CONFIRM_RESTORE_acme")).rejects.toThrow();
            (0, vitest_1.expect)(mockDb.$transaction).not.toHaveBeenCalled();
        });
        (0, vitest_1.it)("rejects SHA-256 tampered or cross-tenant bundles in dryRunRestore and executeRestore", async () => {
            const bundle = await backup_restore_service_1.BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
            // Tamper in-memory payload without updating SHA-256 checksum
            const tamperedBundle = {
                manifest: { ...bundle.manifest },
                data: {
                    ...bundle.data,
                    Department: [{ id: "dept-hacked", tenantId: "tenant-alpha", name: "Injected" }],
                },
            };
            await (0, vitest_1.expect)(backup_restore_service_1.BackupRestoreService.dryRunRestore("tenant-alpha", tamperedBundle)).rejects.toThrow(/SHA-256 checksum mismatch/i);
            await (0, vitest_1.expect)(backup_restore_service_1.BackupRestoreService.executeRestore("tenant-alpha", tamperedBundle, "CONFIRM_RESTORE_acme")).rejects.toThrow(/SHA-256 checksum mismatch/i);
            // Cross-tenant bundle rejection even with valid SHA-256
            await (0, vitest_1.expect)(backup_restore_service_1.BackupRestoreService.dryRunRestore("tenant-beta", bundle)).rejects.toThrow(/Cross-tenant restore forbidden/i);
            await (0, vitest_1.expect)(backup_restore_service_1.BackupRestoreService.executeRestore("tenant-beta", bundle, "CONFIRM_RESTORE_beta-corp")).rejects.toThrow(/Cross-tenant restore forbidden/i);
            // Record-level cross-tenant contamination check (manifest forged to tenant-beta with valid SHA-256)
            const forgedData = { ...bundle.data };
            const forgedBundle = {
                manifest: {
                    ...bundle.manifest,
                    tenantId: "tenant-beta",
                    workspaceSlug: "beta-corp",
                    checksumSha256: crypto_1.default.createHash("sha256").update(JSON.stringify(forgedData)).digest("hex"),
                },
                data: forgedData,
            };
            await (0, vitest_1.expect)(backup_restore_service_1.BackupRestoreService.executeRestore("tenant-beta", forgedBundle, "CONFIRM_RESTORE_beta-corp")).rejects.toThrow(/Cross-tenant record contamination/i);
            (0, vitest_1.expect)(mockDb.$transaction).not.toHaveBeenCalled();
        });
    });
    (0, vitest_1.describe)("3. Public / Web-Served Directory Refusal Guard", () => {
        vitest_1.it.each([
            path_1.default.join(os_1.default.tmpdir(), "public", "backups"),
            path_1.default.join(os_1.default.tmpdir(), "CMS", "public", "media", "backups"),
            path_1.default.join(os_1.default.tmpdir(), "storage", "app", "public", "media", "backups"),
            path_1.default.join(os_1.default.tmpdir(), "uploads", "backups"),
            path_1.default.join(os_1.default.tmpdir(), "server", "uploads", "tenants"),
            path_1.default.join(os_1.default.tmpdir(), "static", "backups"),
            path_1.default.join(os_1.default.tmpdir(), "wwwroot", "backups"),
        ])("rejects TENANT_BACKUPS_ROOT inside forbidden directory: %s", (forbiddenDir) => {
            process.env.TENANT_BACKUPS_ROOT = forbiddenDir;
            (0, vitest_1.expect)(() => (0, backup_restore_service_1.getTenantBackupsRoot)()).toThrow(backup_restore_service_1.BackupSecurityError);
            (0, vitest_1.expect)(() => (0, backup_restore_service_1.getTenantBackupsRoot)()).toThrow(/public|uploads|static|web-served/i);
        });
        (0, vitest_1.it)("rejects null bytes in TENANT_BACKUPS_ROOT", () => {
            (0, vitest_1.expect)(() => (0, backup_restore_service_1.assertPrivateBackupRoot)(`${tempRoot}\0evil`)).toThrow(backup_restore_service_1.BackupSecurityError);
        });
        (0, vitest_1.it)("allows a private directory outside public/uploads/static web roots", () => {
            const privateDir = path_1.default.join(tempRoot, "private-vault", "tenants");
            process.env.TENANT_BACKUPS_ROOT = privateDir;
            (0, vitest_1.expect)((0, backup_restore_service_1.getTenantBackupsRoot)()).toBe(path_1.default.resolve(privateDir));
        });
    });
    (0, vitest_1.describe)("4. Path Traversal & Non-Basename Identifier Rejection", () => {
        const traversalPayloads = [
            "../../etc/passwd",
            "..\\..\\windows\\win.ini",
            "../tenant-beta/backup_123",
            "subdir/backup_123",
            "backup_123\0.json",
            "%2e%2e%2fetc%2fpasswd",
            "..",
            ".",
            "C:\\secrets\\backup",
            "backup_123.txt",
        ];
        vitest_1.it.each(traversalPayloads)("rejects malicious backup identifier '%s' in service helpers", (maliciousId) => {
            (0, vitest_1.expect)(() => (0, backup_restore_service_1.assertValidBackupId)(maliciousId)).toThrow(backup_restore_service_1.BackupSecurityError);
            (0, vitest_1.expect)(() => backup_restore_service_1.BackupRestoreService.getTenantBackupFilePath("tenant-alpha", maliciousId)).toThrow(backup_restore_service_1.BackupSecurityError);
        });
        (0, vitest_1.it)("rejects path traversal and null bytes with HTTP 400 on download, delete, dry-run, and restore routes", async () => {
            const app = createTestServer();
            await withServer(app, async (baseUrl) => {
                // Encoded ../../etc/passwd in download URL
                const dlTraversal = await fetch(`${baseUrl}/api/backup-restore/backups/${encodeURIComponent("../../etc/passwd")}/download`);
                (0, vitest_1.expect)(dlTraversal.status).toBe(400);
                // Null byte injection in download URL
                const dlNullByte = await fetch(`${baseUrl}/api/backup-restore/backups/${encodeURIComponent("backup_1\0.json")}/download`);
                (0, vitest_1.expect)(dlNullByte.status).toBe(400);
                // Non-basename path in download URL
                const dlSubdir = await fetch(`${baseUrl}/api/backup-restore/backups/${encodeURIComponent("nested/backup_1")}/download`);
                (0, vitest_1.expect)(dlSubdir.status).toBe(400);
                // Delete with traversal
                const delTraversal = await fetch(`${baseUrl}/api/backup-restore/backups/${encodeURIComponent("../../etc/passwd")}`, { method: "DELETE" });
                (0, vitest_1.expect)(delTraversal.status).toBe(400);
                // Dry-run with traversal
                const dryRunTraversal = await fetch(`${baseUrl}/api/backup-restore/dry-run`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ backupId: "../../etc/passwd" }),
                });
                (0, vitest_1.expect)(dryRunTraversal.status).toBe(400);
                // Restore with traversal
                const restoreTraversal = await fetch(`${baseUrl}/api/backup-restore/restore/execute`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        backupId: "../../etc/passwd",
                        confirmationPhrase: "CONFIRM_RESTORE_acme",
                    }),
                });
                (0, vitest_1.expect)(restoreTraversal.status).toBe(400);
            });
            // Verify denied attempts were audited
            (0, vitest_1.expect)(mockAuditLogMutation).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                tenantId: "tenant-alpha",
                action: "backup.download_denied",
            }));
        });
    });
    (0, vitest_1.describe)("5. Route Authorization, Tenant Isolation, Download Headers & Short-Lived Tokens", () => {
        (0, vitest_1.it)("enforces tenant-admin role authorization and blocks cross-tenant query/body spoofing", async () => {
            const app = createTestServer();
            await withServer(app, async (baseUrl) => {
                // Non-admin employee is denied with 403
                mockAuthState.roles = ["employee"];
                const nonAdminRes = await fetch(`${baseUrl}/api/backup-restore/backups`);
                (0, vitest_1.expect)(nonAdminRes.status).toBe(403);
                // Restore admin role; try spoofing foreign tenantId in query string
                mockAuthState.roles = ["tenant_admin"];
                const spoofQueryRes = await fetch(`${baseUrl}/api/backup-restore/backups?tenantId=tenant-victim`);
                (0, vitest_1.expect)(spoofQueryRes.status).toBe(403);
                // Try spoofing foreign tenantId in request body on dry-run
                const spoofBodyRes = await fetch(`${baseUrl}/api/backup-restore/dry-run`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tenantId: "tenant-victim", backupId: "backup_1" }),
                });
                (0, vitest_1.expect)(spoofBodyRes.status).toBe(403);
            });
            (0, vitest_1.expect)(mockAuditLogMutation).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                tenantId: "tenant-alpha",
                action: "backup.cross_tenant_attempt_blocked",
            }));
        });
        (0, vitest_1.it)("streams decrypted backup with Content-Disposition: attachment, Cache-Control: no-store, short-lived tokens, and audit logs", async () => {
            const bundle = await backup_restore_service_1.BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
            const app = createTestServer();
            await withServer(app, async (baseUrl) => {
                // Issue short-lived download token requesting excessive TTL (99999s) -> capped at 300s
                const tokenRes = await fetch(`${baseUrl}/api/backup-restore/backups/${bundle.manifest.backupId}/download-token`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ expiresInSeconds: 99999 }),
                });
                (0, vitest_1.expect)(tokenRes.status).toBe(200);
                const tokenJson = await tokenRes.json();
                (0, vitest_1.expect)(tokenJson.expiresInSeconds).toBe(backup_restore_service_1.MAX_PRESIGNED_URL_TTL_SECONDS);
                (0, vitest_1.expect)(tokenJson.mode).toBe("signed_token");
                // Download with valid short-lived token succeeds and streams decrypted JSON
                const dlRes = await fetch(`${baseUrl}${tokenJson.downloadUrl}`);
                (0, vitest_1.expect)(dlRes.status).toBe(200);
                (0, vitest_1.expect)(dlRes.headers.get("content-disposition")).toBe(`attachment; filename="${bundle.manifest.backupId}.json"`);
                (0, vitest_1.expect)(dlRes.headers.get("cache-control")).toContain("no-store");
                const downloadedBundle = await dlRes.json();
                (0, vitest_1.expect)(downloadedBundle.manifest.backupId).toBe(bundle.manifest.backupId);
                (0, vitest_1.expect)(downloadedBundle.data.Customer[0].email).toBe("ceo.secret@acme-corp.internal");
                // Tampered token is rejected with 403
                const badTokenRes = await fetch(`${baseUrl}/api/backup-restore/backups/${bundle.manifest.backupId}/download?downloadToken=deadbeef&exp=${Date.now() + 60_000}`);
                (0, vitest_1.expect)(badTokenRes.status).toBe(403);
                // Execute valid restore via /restore/execute
                const restoreRes = await fetch(`${baseUrl}/api/backup-restore/restore/execute`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        backupId: bundle.manifest.backupId,
                        confirmationPhrase: "CONFIRM_RESTORE_acme",
                    }),
                });
                (0, vitest_1.expect)(restoreRes.status).toBe(200);
                const restoreJson = await restoreRes.json();
                (0, vitest_1.expect)(restoreJson.success).toBe(true);
                (0, vitest_1.expect)(mockDb.$transaction).toHaveBeenCalledTimes(1);
            });
            (0, vitest_1.expect)(mockAuditLogMutation).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                tenantId: "tenant-alpha",
                action: "backup.downloaded",
                entityId: bundle.manifest.backupId,
            }));
            (0, vitest_1.expect)(mockAuditLogMutation).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                tenantId: "tenant-alpha",
                action: "backup.restored",
                entityId: bundle.manifest.backupId,
            }));
        });
    });
    (0, vitest_1.describe)("6. Optional Offsite S3/R2 Replication & <= 300s Presigned URL Enforcement", () => {
        (0, vitest_1.it)("uploads encrypted .backup.enc payload to tenants/<tenantId>/<backupId>.backup.enc and caps presigned URL expiry at 300s", async () => {
            process.env.BACKUP_S3_BUCKET = "masterhrms-private-backups-test";
            process.env.BACKUP_S3_ENDPOINT = "https://mock-r2.cloudflarestorage.local";
            process.env.BACKUP_S3_REGION = "auto";
            process.env.BACKUP_S3_ACCESS_KEY_ID = "test-access-key-id";
            process.env.BACKUP_S3_SECRET_ACCESS_KEY = "test-secret-access-key";
            const uploadedObjects = new Map();
            const sendSpy = vitest_1.vi
                .spyOn(client_s3_1.S3Client.prototype, "send")
                .mockImplementation(async (command) => {
                if (command instanceof client_s3_1.PutObjectCommand) {
                    const key = command.input.Key;
                    uploadedObjects.set(key, Buffer.from(command.input.Body));
                    return {};
                }
                if (command instanceof client_s3_1.HeadObjectCommand) {
                    const key = command.input.Key;
                    if (uploadedObjects.has(key)) {
                        return { ContentLength: uploadedObjects.get(key).length };
                    }
                    const err = new Error("NotFound");
                    err.name = "NotFound";
                    err.$metadata = { httpStatusCode: 404 };
                    throw err;
                }
                return {};
            });
            const bundle = await backup_restore_service_1.BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
            const expectedKey = `tenants/tenant-alpha/${bundle.manifest.backupId}.backup.enc`;
            (0, vitest_1.expect)(sendSpy).toHaveBeenCalled();
            (0, vitest_1.expect)(uploadedObjects.has(expectedKey)).toBe(true);
            // Verify uploaded S3 object is encrypted ciphertext with zero plaintext PII
            const s3Body = uploadedObjects.get(expectedKey);
            (0, vitest_1.expect)(s3Body.subarray(0, 4).toString("ascii")).toBe("MHBK");
            (0, vitest_1.expect)(s3Body.toString("utf8")).not.toContain("ceo.secret@acme-corp.internal");
            // Presigned URL requested with 86400s MUST be capped strictly at 300s
            const capped = await backup_restore_service_1.BackupRestoreService.getPresignedDownloadUrl("tenant-alpha", bundle.manifest.backupId, 86400);
            (0, vitest_1.expect)(capped.expiresInSeconds).toBe(300);
            (0, vitest_1.expect)(capped.key).toBe(expectedKey);
            const parsedCappedUrl = new URL(capped.url);
            (0, vitest_1.expect)(parsedCappedUrl.searchParams.get("X-Amz-Expires")).toBe("300");
            (0, vitest_1.expect)(parsedCappedUrl.pathname).toContain(expectedKey);
            // Presigned URL requested with 120s preserves 120s (<= 300s)
            const shortLived = await backup_restore_service_1.BackupRestoreService.getPresignedDownloadUrl("tenant-alpha", bundle.manifest.backupId, 120);
            (0, vitest_1.expect)(shortLived.expiresInSeconds).toBe(120);
            (0, vitest_1.expect)(new URL(shortLived.url).searchParams.get("X-Amz-Expires")).toBe("120");
            // Download route returns <= 300s presigned URL when S3 is enabled
            const app = createTestServer();
            await withServer(app, async (baseUrl) => {
                const res = await fetch(`${baseUrl}/api/backup-restore/backups/${bundle.manifest.backupId}/download?expiresIn=7200`);
                (0, vitest_1.expect)(res.status).toBe(200);
                (0, vitest_1.expect)(res.headers.get("cache-control")).toContain("no-store");
                const json = await res.json();
                (0, vitest_1.expect)(json.mode).toBe("s3_presigned");
                (0, vitest_1.expect)(json.expiresInSeconds).toBe(300);
                (0, vitest_1.expect)(new URL(json.downloadUrl).searchParams.get("X-Amz-Expires")).toBe("300");
            });
        });
    });
});
