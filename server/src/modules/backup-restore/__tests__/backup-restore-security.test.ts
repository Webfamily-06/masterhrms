import fs from "fs";
import os from "os";
import path from "path";
import http from "http";
import crypto from "crypto";
import express from "express";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const {
  mockAuditLogMutation,
  mockOutboxCreateEvent,
  mockDb,
  mockAuthState,
} = vi.hoisted(() => {
  const auditFn = vi.fn().mockResolvedValue({ id: "audit-1" });
  const outboxFn = vi.fn().mockResolvedValue({ id: "outbox-1" });

  const createModelMock = () => ({
    findMany: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
    upsert: vi.fn().mockResolvedValue({}),
  });

  const db = {
    tenant: {
      findUnique: vi.fn(),
    },
    department: createModelMock(),
    leaveType: createModelMock(),
    leaveRequest: createModelMock(),
    announcement: createModelMock(),
    workspaceTodo: createModelMock(),
    workspaceNote: createModelMock(),
    customer: createModelMock(),
    assetCategory: createModelMock(),
    $transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => cb(db)),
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

vi.mock("../../../prisma", () => ({
  prisma: mockDb,
  rawPrisma: mockDb,
}));

vi.mock("../../../services/audit.service", () => ({
  AuditService: {
    logMutation: (...args: any[]) => mockAuditLogMutation(...args),
  },
}));

vi.mock("../../../services/outbox.service", () => ({
  OutboxService: {
    createOutboxEvent: (...args: any[]) => mockOutboxCreateEvent(...args),
  },
}));

vi.mock("../../../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.tenantId = mockAuthState.tenantId;
    req.user = {
      userId: mockAuthState.userId,
      tenantId: mockAuthState.tenantId,
      roles: [...mockAuthState.roles],
    };
    next();
  },
  requireRole: (...allowedRoles: string[]) => (req: any, res: any, next: any) => {
    const roles: string[] = req.user?.roles || [];
    if (!roles.some((r) => allowedRoles.includes(r))) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions" });
    }
    return next();
  },
}));

vi.mock("../../../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../../middleware/entitlements", () => ({
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));

import {
  BackupRestoreService,
  BackupSecurityError,
  BackupBundle,
  getTenantBackupsRoot,
  assertPrivateBackupRoot,
  assertValidBackupId,
  MAX_PRESIGNED_URL_TTL_SECONDS,
} from "../backup-restore.service";
import { backupRestoreRouter } from "../backup-restore.routes";

function seedMockTenantData(tenantId: string, slug: string) {
  mockDb.tenant.findUnique.mockImplementation(async ({ where }: any) => {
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
  const app = express();
  app.use(express.json());
  app.use("/api/backup-restore", backupRestoreRouter);
  return app;
}

async function withServer<T>(
  app: express.Express,
  fn: (baseUrl: string) => Promise<T>
): Promise<T> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Failed to bind ephemeral test server.");
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("Backup & Restore Security Hardening (Plan 1.2)", () => {
  let tempRoot: string;
  const originalEnv: Record<string, string | undefined> = {};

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

  beforeEach(() => {
    vi.clearAllMocks();
    for (const k of ENV_KEYS) {
      originalEnv[k] = process.env[k];
    }

    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "hrms-backup-sec-"));
    process.env.TENANT_BACKUPS_ROOT = tempRoot;
    process.env.STORAGE_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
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

  afterEach(() => {
    vi.restoreAllMocks();
    for (const k of ENV_KEYS) {
      if (originalEnv[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = originalEnv[k];
      }
    }
    if (tempRoot && fs.existsSync(tempRoot)) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  describe("1. AES-256-GCM Encryption at Rest & Zero Plaintext Leakage", () => {
    it("writes .backup.enc encrypted artifacts on disk containing zero plaintext tenant PII/emails or JSON", async () => {
      const bundle = await BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1", {
        ipAddress: "127.0.0.1",
        userAgent: "vitest",
      });

      const tenantDir = path.join(tempRoot, "tenant-alpha");
      const files = fs.readdirSync(tenantDir);
      expect(files).toEqual([`${bundle.manifest.backupId}.backup.enc`]);

      const encPath = path.join(tenantDir, `${bundle.manifest.backupId}.backup.enc`);
      const rawDiskBytes = fs.readFileSync(encPath);
      const rawUtf8 = rawDiskBytes.toString("utf8");
      const rawLatin1 = rawDiskBytes.toString("latin1");

      // Envelope starts with MHBK\x01 magic header
      expect(rawDiskBytes.subarray(0, 4).toString("ascii")).toBe("MHBK");
      expect(rawDiskBytes[4]).toBe(0x01);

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
        expect(rawUtf8).not.toContain(secretString);
        expect(rawLatin1).not.toContain(secretString);
      }

      expect(() => JSON.parse(rawUtf8)).toThrow();

      // Decryption with correct tenantId restores exact original data
      const decrypted = BackupRestoreService.decryptBackupBundle(rawDiskBytes, "tenant-alpha");
      expect(decrypted.manifest.backupId).toBe(bundle.manifest.backupId);
      expect(decrypted.data.Customer[0].email).toBe("ceo.secret@acme-corp.internal");

      // Listing reports encrypted: true metadata
      const listed = BackupRestoreService.listTenantBackups("tenant-alpha");
      expect(listed).toHaveLength(1);
      expect(listed[0].encrypted).toBe(true);
      expect(listed[0].encryptionAlgorithm).toBe("aes-256-gcm");
      expect(listed[0].filename).toBe(`${bundle.manifest.backupId}.backup.enc`);
    });

    it("uses a fresh random 12-byte IV on every encryption so identical bundles produce distinct ciphertexts", async () => {
      const bundle = await BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
      const enc1 = BackupRestoreService.encryptBackupBundle(bundle, "tenant-alpha");
      const enc2 = BackupRestoreService.encryptBackupBundle(bundle, "tenant-alpha");

      expect(enc1.subarray(5, 17).equals(enc2.subarray(5, 17))).toBe(false);
      expect(enc1.equals(enc2)).toBe(false);
    });

    it("maintains transition read compatibility for legacy unencrypted .json snapshots flagged encrypted: false", async () => {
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
      const checksumSha256 = crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex");
      const legacyBundle: BackupBundle = {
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

      const tenantDir = path.join(tempRoot, "tenant-alpha");
      fs.mkdirSync(tenantDir, { recursive: true });
      fs.writeFileSync(
        path.join(tenantDir, "backup_legacy_001.json"),
        JSON.stringify(legacyBundle),
        "utf8"
      );

      const list = BackupRestoreService.listTenantBackups("tenant-alpha");
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe("backup_legacy_001");
      expect(list[0].encrypted).toBe(false);

      const validation = BackupRestoreService.validateBackupBundle("tenant-alpha", "backup_legacy_001");
      expect(validation.valid).toBe(true);
      expect(validation.encrypted).toBe(false);
    });
  });

  describe("2. Tenant AAD Binding, Tamper Detection & Restore Verification", () => {
    it("fails decryption when attempting to decrypt with a different tenantId", async () => {
      const bundle = await BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
      const encPath = BackupRestoreService.getTenantBackupFilePath(
        "tenant-alpha",
        bundle.manifest.backupId
      )!;
      const encBytes = fs.readFileSync(encPath);

      expect(() => BackupRestoreService.decryptBackupBundle(encBytes, "tenant-beta")).toThrow(
        BackupSecurityError
      );

      // Even if someone physically copied the .backup.enc file into tenant-beta's folder
      const betaDir = path.join(tempRoot, "tenant-beta");
      fs.mkdirSync(betaDir, { recursive: true });
      fs.copyFileSync(encPath, path.join(betaDir, `${bundle.manifest.backupId}.backup.enc`));

      const crossValidation = BackupRestoreService.validateBackupBundle(
        "tenant-beta",
        bundle.manifest.backupId
      );
      expect(crossValidation.valid).toBe(false);
      await expect(
        BackupRestoreService.dryRunRestore("tenant-beta", bundle.manifest.backupId)
      ).rejects.toThrow();
      await expect(
        BackupRestoreService.executeRestore(
          "tenant-beta",
          bundle.manifest.backupId,
          "CONFIRM_RESTORE_beta-corp"
        )
      ).rejects.toThrow();
      expect(mockDb.$transaction).not.toHaveBeenCalled();
    });

    it("fails AES-256-GCM authentication tag check on tampered ciphertext, authTag, or IV", async () => {
      const bundle = await BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
      const original = BackupRestoreService.encryptBackupBundle(bundle, "tenant-alpha");

      // Tamper ciphertext byte
      const tamperedCiphertext = Buffer.from(original);
      tamperedCiphertext[tamperedCiphertext.length - 1] ^= 0xff;
      expect(() =>
        BackupRestoreService.decryptBackupBundle(tamperedCiphertext, "tenant-alpha")
      ).toThrow(/GCM authentication tag/i);

      // Tamper GCM auth tag byte (offset 17..32)
      const tamperedTag = Buffer.from(original);
      tamperedTag[20] ^= 0x01;
      expect(() => BackupRestoreService.decryptBackupBundle(tamperedTag, "tenant-alpha")).toThrow(
        BackupSecurityError
      );

      // Tamper IV byte (offset 5..16)
      const tamperedIv = Buffer.from(original);
      tamperedIv[8] ^= 0x80;
      expect(() => BackupRestoreService.decryptBackupBundle(tamperedIv, "tenant-alpha")).toThrow(
        BackupSecurityError
      );

      // Write tampered ciphertext onto disk and ensure dry-run & executeRestore reject it
      const encPath = BackupRestoreService.getTenantBackupFilePath(
        "tenant-alpha",
        bundle.manifest.backupId
      )!;
      fs.writeFileSync(encPath, tamperedCiphertext);

      await expect(
        BackupRestoreService.dryRunRestore("tenant-alpha", bundle.manifest.backupId)
      ).rejects.toThrow();
      await expect(
        BackupRestoreService.executeRestore(
          "tenant-alpha",
          bundle.manifest.backupId,
          "CONFIRM_RESTORE_acme"
        )
      ).rejects.toThrow();
      expect(mockDb.$transaction).not.toHaveBeenCalled();
    });

    it("rejects SHA-256 tampered or cross-tenant bundles in dryRunRestore and executeRestore", async () => {
      const bundle = await BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");

      // Tamper in-memory payload without updating SHA-256 checksum
      const tamperedBundle: BackupBundle = {
        manifest: { ...bundle.manifest },
        data: {
          ...bundle.data,
          Department: [{ id: "dept-hacked", tenantId: "tenant-alpha", name: "Injected" }],
        },
      };

      await expect(
        BackupRestoreService.dryRunRestore("tenant-alpha", tamperedBundle)
      ).rejects.toThrow(/SHA-256 checksum mismatch/i);

      await expect(
        BackupRestoreService.executeRestore("tenant-alpha", tamperedBundle, "CONFIRM_RESTORE_acme")
      ).rejects.toThrow(/SHA-256 checksum mismatch/i);

      // Cross-tenant bundle rejection even with valid SHA-256
      await expect(
        BackupRestoreService.dryRunRestore("tenant-beta", bundle)
      ).rejects.toThrow(/Cross-tenant restore forbidden/i);

      await expect(
        BackupRestoreService.executeRestore("tenant-beta", bundle, "CONFIRM_RESTORE_beta-corp")
      ).rejects.toThrow(/Cross-tenant restore forbidden/i);

      // Record-level cross-tenant contamination check (manifest forged to tenant-beta with valid SHA-256)
      const forgedData = { ...bundle.data };
      const forgedBundle: BackupBundle = {
        manifest: {
          ...bundle.manifest,
          tenantId: "tenant-beta",
          workspaceSlug: "beta-corp",
          checksumSha256: crypto.createHash("sha256").update(JSON.stringify(forgedData)).digest("hex"),
        },
        data: forgedData,
      };
      await expect(
        BackupRestoreService.executeRestore("tenant-beta", forgedBundle, "CONFIRM_RESTORE_beta-corp")
      ).rejects.toThrow(/Cross-tenant record contamination/i);

      expect(mockDb.$transaction).not.toHaveBeenCalled();
    });
  });

  describe("3. Public / Web-Served Directory Refusal Guard", () => {
    it.each([
      path.join(os.tmpdir(), "public", "backups"),
      path.join(os.tmpdir(), "CMS", "public", "media", "backups"),
      path.join(os.tmpdir(), "storage", "app", "public", "media", "backups"),
      path.join(os.tmpdir(), "uploads", "backups"),
      path.join(os.tmpdir(), "server", "uploads", "tenants"),
      path.join(os.tmpdir(), "static", "backups"),
      path.join(os.tmpdir(), "wwwroot", "backups"),
    ])("rejects TENANT_BACKUPS_ROOT inside forbidden directory: %s", (forbiddenDir) => {
      process.env.TENANT_BACKUPS_ROOT = forbiddenDir;
      expect(() => getTenantBackupsRoot()).toThrow(BackupSecurityError);
      expect(() => getTenantBackupsRoot()).toThrow(/public|uploads|static|web-served/i);
    });

    it("rejects null bytes in TENANT_BACKUPS_ROOT", () => {
      expect(() => assertPrivateBackupRoot(`${tempRoot}\0evil`)).toThrow(BackupSecurityError);
    });

    it("allows a private directory outside public/uploads/static web roots", () => {
      const privateDir = path.join(tempRoot, "private-vault", "tenants");
      process.env.TENANT_BACKUPS_ROOT = privateDir;
      expect(getTenantBackupsRoot()).toBe(path.resolve(privateDir));
    });
  });

  describe("4. Path Traversal & Non-Basename Identifier Rejection", () => {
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

    it.each(traversalPayloads)(
      "rejects malicious backup identifier '%s' in service helpers",
      (maliciousId) => {
        expect(() => assertValidBackupId(maliciousId)).toThrow(BackupSecurityError);
        expect(() =>
          BackupRestoreService.getTenantBackupFilePath("tenant-alpha", maliciousId)
        ).toThrow(BackupSecurityError);
      }
    );

    it("rejects path traversal and null bytes with HTTP 400 on download, delete, dry-run, and restore routes", async () => {
      const app = createTestServer();

      await withServer(app, async (baseUrl) => {
        // Encoded ../../etc/passwd in download URL
        const dlTraversal = await fetch(
          `${baseUrl}/api/backup-restore/backups/${encodeURIComponent("../../etc/passwd")}/download`
        );
        expect(dlTraversal.status).toBe(400);

        // Null byte injection in download URL
        const dlNullByte = await fetch(
          `${baseUrl}/api/backup-restore/backups/${encodeURIComponent("backup_1\0.json")}/download`
        );
        expect(dlNullByte.status).toBe(400);

        // Non-basename path in download URL
        const dlSubdir = await fetch(
          `${baseUrl}/api/backup-restore/backups/${encodeURIComponent("nested/backup_1")}/download`
        );
        expect(dlSubdir.status).toBe(400);

        // Delete with traversal
        const delTraversal = await fetch(
          `${baseUrl}/api/backup-restore/backups/${encodeURIComponent("../../etc/passwd")}`,
          { method: "DELETE" }
        );
        expect(delTraversal.status).toBe(400);

        // Dry-run with traversal
        const dryRunTraversal = await fetch(`${baseUrl}/api/backup-restore/dry-run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ backupId: "../../etc/passwd" }),
        });
        expect(dryRunTraversal.status).toBe(400);

        // Restore with traversal
        const restoreTraversal = await fetch(`${baseUrl}/api/backup-restore/restore/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            backupId: "../../etc/passwd",
            confirmationPhrase: "CONFIRM_RESTORE_acme",
          }),
        });
        expect(restoreTraversal.status).toBe(400);
      });

      // Verify denied attempts were audited
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: "tenant-alpha",
          action: "backup.download_denied",
        })
      );
    });
  });

  describe("5. Route Authorization, Tenant Isolation, Download Headers & Short-Lived Tokens", () => {
    it("enforces tenant-admin role authorization and blocks cross-tenant query/body spoofing", async () => {
      const app = createTestServer();

      await withServer(app, async (baseUrl) => {
        // Non-admin employee is denied with 403
        mockAuthState.roles = ["employee"];
        const nonAdminRes = await fetch(`${baseUrl}/api/backup-restore/backups`);
        expect(nonAdminRes.status).toBe(403);

        // Restore admin role; try spoofing foreign tenantId in query string
        mockAuthState.roles = ["tenant_admin"];
        const spoofQueryRes = await fetch(
          `${baseUrl}/api/backup-restore/backups?tenantId=tenant-victim`
        );
        expect(spoofQueryRes.status).toBe(403);

        // Try spoofing foreign tenantId in request body on dry-run
        const spoofBodyRes = await fetch(`${baseUrl}/api/backup-restore/dry-run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenantId: "tenant-victim", backupId: "backup_1" }),
        });
        expect(spoofBodyRes.status).toBe(403);
      });

      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: "tenant-alpha",
          action: "backup.cross_tenant_attempt_blocked",
        })
      );
    });

    it("streams decrypted backup with Content-Disposition: attachment, Cache-Control: no-store, short-lived tokens, and audit logs", async () => {
      const bundle = await BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
      const app = createTestServer();

      await withServer(app, async (baseUrl) => {
        // Issue short-lived download token requesting excessive TTL (99999s) -> capped at 300s
        const tokenRes = await fetch(
          `${baseUrl}/api/backup-restore/backups/${bundle.manifest.backupId}/download-token`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ expiresInSeconds: 99999 }),
          }
        );
        expect(tokenRes.status).toBe(200);
        const tokenJson: any = await tokenRes.json();
        expect(tokenJson.expiresInSeconds).toBe(MAX_PRESIGNED_URL_TTL_SECONDS);
        expect(tokenJson.mode).toBe("signed_token");

        // Download with valid short-lived token succeeds and streams decrypted JSON
        const dlRes = await fetch(`${baseUrl}${tokenJson.downloadUrl}`);
        expect(dlRes.status).toBe(200);
        expect(dlRes.headers.get("content-disposition")).toBe(
          `attachment; filename="${bundle.manifest.backupId}.json"`
        );
        expect(dlRes.headers.get("cache-control")).toContain("no-store");

        const downloadedBundle: BackupBundle = await dlRes.json();
        expect(downloadedBundle.manifest.backupId).toBe(bundle.manifest.backupId);
        expect(downloadedBundle.data.Customer[0].email).toBe("ceo.secret@acme-corp.internal");

        // Tampered token is rejected with 403
        const badTokenRes = await fetch(
          `${baseUrl}/api/backup-restore/backups/${bundle.manifest.backupId}/download?downloadToken=deadbeef&exp=${Date.now() + 60_000}`
        );
        expect(badTokenRes.status).toBe(403);

        // Execute valid restore via /restore/execute
        const restoreRes = await fetch(`${baseUrl}/api/backup-restore/restore/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            backupId: bundle.manifest.backupId,
            confirmationPhrase: "CONFIRM_RESTORE_acme",
          }),
        });
        expect(restoreRes.status).toBe(200);
        const restoreJson: any = await restoreRes.json();
        expect(restoreJson.success).toBe(true);
        expect(mockDb.$transaction).toHaveBeenCalledTimes(1);
      });

      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: "tenant-alpha",
          action: "backup.downloaded",
          entityId: bundle.manifest.backupId,
        })
      );
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: "tenant-alpha",
          action: "backup.restored",
          entityId: bundle.manifest.backupId,
        })
      );
    });
  });

  describe("6. Optional Offsite S3/R2 Replication & <= 300s Presigned URL Enforcement", () => {
    it("uploads encrypted .backup.enc payload to tenants/<tenantId>/<backupId>.backup.enc and caps presigned URL expiry at 300s", async () => {
      process.env.BACKUP_S3_BUCKET = "masterhrms-private-backups-test";
      process.env.BACKUP_S3_ENDPOINT = "https://mock-r2.cloudflarestorage.local";
      process.env.BACKUP_S3_REGION = "auto";
      process.env.BACKUP_S3_ACCESS_KEY_ID = "test-access-key-id";
      process.env.BACKUP_S3_SECRET_ACCESS_KEY = "test-secret-access-key";

      const uploadedObjects = new Map<string, Buffer>();
      const sendSpy = vi
        .spyOn(S3Client.prototype, "send")
        .mockImplementation(async (command: any) => {
          if (command instanceof PutObjectCommand) {
            const key = command.input.Key as string;
            uploadedObjects.set(key, Buffer.from(command.input.Body as Buffer));
            return {} as any;
          }
          if (command instanceof HeadObjectCommand) {
            const key = command.input.Key as string;
            if (uploadedObjects.has(key)) {
              return { ContentLength: uploadedObjects.get(key)!.length } as any;
            }
            const err: any = new Error("NotFound");
            err.name = "NotFound";
            err.$metadata = { httpStatusCode: 404 };
            throw err;
          }
          return {} as any;
        });

      const bundle = await BackupRestoreService.createTenantBackup("tenant-alpha", "user-admin-1");
      const expectedKey = `tenants/tenant-alpha/${bundle.manifest.backupId}.backup.enc`;

      expect(sendSpy).toHaveBeenCalled();
      expect(uploadedObjects.has(expectedKey)).toBe(true);

      // Verify uploaded S3 object is encrypted ciphertext with zero plaintext PII
      const s3Body = uploadedObjects.get(expectedKey)!;
      expect(s3Body.subarray(0, 4).toString("ascii")).toBe("MHBK");
      expect(s3Body.toString("utf8")).not.toContain("ceo.secret@acme-corp.internal");

      // Presigned URL requested with 86400s MUST be capped strictly at 300s
      const capped = await BackupRestoreService.getPresignedDownloadUrl(
        "tenant-alpha",
        bundle.manifest.backupId,
        86400
      );
      expect(capped.expiresInSeconds).toBe(300);
      expect(capped.key).toBe(expectedKey);
      const parsedCappedUrl = new URL(capped.url);
      expect(parsedCappedUrl.searchParams.get("X-Amz-Expires")).toBe("300");
      expect(parsedCappedUrl.pathname).toContain(expectedKey);

      // Presigned URL requested with 120s preserves 120s (<= 300s)
      const shortLived = await BackupRestoreService.getPresignedDownloadUrl(
        "tenant-alpha",
        bundle.manifest.backupId,
        120
      );
      expect(shortLived.expiresInSeconds).toBe(120);
      expect(new URL(shortLived.url).searchParams.get("X-Amz-Expires")).toBe("120");

      // Download route returns <= 300s presigned URL when S3 is enabled
      const app = createTestServer();
      await withServer(app, async (baseUrl) => {
        const res = await fetch(
          `${baseUrl}/api/backup-restore/backups/${bundle.manifest.backupId}/download?expiresIn=7200`
        );
        expect(res.status).toBe(200);
        expect(res.headers.get("cache-control")).toContain("no-store");
        const json: any = await res.json();
        expect(json.mode).toBe("s3_presigned");
        expect(json.expiresInSeconds).toBe(300);
        expect(new URL(json.downloadUrl).searchParams.get("X-Amz-Expires")).toBe("300");
      });
    });
  });
});
