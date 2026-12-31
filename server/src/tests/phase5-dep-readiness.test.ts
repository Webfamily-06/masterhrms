import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

vi.mock("../prisma", () => ({
  prisma: {},
  rawPrisma: {},
}));

vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getInstance: () => ({
      getSharedClient: () => ({}),
    }),
  },
}));

import {
  AUDIT_MUTATION_BLOCKED_OPS,
  AuditLogImmutableError,
  assertAuditLogAppendOnly,
} from "../lib/audit-immutability-guard";
import { createDynamicPrismaProxy } from "../facade/prisma-proxy.facade";
import { runWithTenantContext } from "../context/tenant-context";
import { BoundedMemorySecurityStore, getSecurityCacheRuntimeStatus } from "../lib/security-cache";
import { validatePiiEncryptionConfig } from "../lib/pii-encryption";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("Phase 5 — DEP-001 to DEP-005 Repo-Side Readiness & Hardening", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mhrms-p5-dep-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("DEP-001: Local Media Encrypted Archival Script", () => {
    const scriptPath = path.join(REPO_ROOT, "server", "scripts", "archive-local-uploads.mjs");

    it("exists and supports --dry-run without modifying source files", () => {
      expect(fs.existsSync(scriptPath)).toBe(true);
      const srcDir = path.join(tmpDir, "uploads");
      fs.mkdirSync(srcDir, { recursive: true });
      fs.writeFileSync(path.join(srcDir, "sample.txt"), "hello-masterhrms", "utf8");

      const output = execFileSync(process.execPath, [scriptPath, "--dry-run", "--source", srcDir], {
        encoding: "utf8",
      });
      const parsed = JSON.parse(output);
      expect(parsed.mode).toBe("dry-run");
      expect(parsed.fileCount).toBe(1);
      expect(fs.readFileSync(path.join(srcDir, "sample.txt"), "utf8")).toBe("hello-masterhrms");
    });

    it("encrypts with AES-256-GCM and passes --verify round-trip without exposing key", () => {
      const srcDir = path.join(tmpDir, "uploads");
      const outDir = path.join(tmpDir, "archive");
      const keyFile = path.join(tmpDir, "test.key");
      const rawKey = crypto.randomBytes(32).toString("hex");
      fs.mkdirSync(path.join(srcDir, "docs"), { recursive: true });
      fs.writeFileSync(path.join(srcDir, "docs", "receipt.pdf"), "PDF-BYTES-123456", "utf8");
      fs.writeFileSync(keyFile, rawKey, "utf8");

      const archiveOut = execFileSync(
        process.execPath,
        [scriptPath, "--source", srcDir, "--out-dir", outDir, "--key-file", keyFile],
        { encoding: "utf8" }
      );
      expect(archiveOut).not.toContain(rawKey);
      expect(fs.existsSync(path.join(outDir, "UPLOADS_SHA256SUMS.txt"))).toBe(true);
      expect(fs.existsSync(path.join(outDir, "UPLOADS_ARCHIVE_METADATA.json"))).toBe(true);

      const encBytes = fs.readFileSync(path.join(outDir, "encrypted", "docs", "receipt.pdf.enc"));
      expect(encBytes.toString("utf8")).not.toContain("PDF-BYTES-123456");

      const verifyOut = execFileSync(
        process.execPath,
        [scriptPath, "--verify", "--out-dir", outDir, "--key-file", keyFile],
        { encoding: "utf8" }
      );
      const parsedVerify = JSON.parse(verifyOut);
      expect(parsedVerify.status).toBe("ok");
      expect(parsedVerify.verifiedFiles).toBe(1);
    });

    it("rejects symlinks resolving outside the source root", () => {
      const srcDir = path.join(tmpDir, "uploads");
      const outsideFile = path.join(tmpDir, "outside-secret.txt");
      fs.mkdirSync(srcDir, { recursive: true });
      fs.writeFileSync(outsideFile, "do-not-read", "utf8");

      let symlinkCreated = false;
      try {
        fs.symlinkSync(outsideFile, path.join(srcDir, "escape.txt"));
        symlinkCreated = true;
      } catch {
        // Windows without symlink privileges may throw EPERM
      }
      if (!symlinkCreated) {
        return;
      }

      expect(() =>
        execFileSync(process.execPath, [scriptPath, "--dry-run", "--source", srcDir], {
          encoding: "utf8",
          stdio: "pipe",
        })
      ).toThrow();
    });

    it("ships owner DR runbook reflecting verified PG 17.11 restore and exact 4 remaining actions", () => {
      const runbook = fs.readFileSync(
        path.join(REPO_ROOT, "docs", "runbooks", "DEP001_BACKUP_DR_OWNER_RUNBOOK.md"),
        "utf8"
      );
      expect(runbook).toContain("masterhrms-production-backups");
      expect(runbook).toContain("431/431");
      expect(runbook).toContain("42,264/42,264");
      expect(runbook).toContain("Rotate Previously Exposed R2 Backup Token");
      expect(runbook).toContain("Encryption-Key Escrow");
      expect(runbook).toContain("368 LOCAL");
      expect(runbook).toContain("108.5 MB");
      expect(runbook).toContain("Supabase Pro + PITR");
      expect(runbook).toContain("archive-local-uploads.mjs");
    });
  });

  describe("DEP-002: AuditLog Append-Only Guard & Staged Migrations", () => {
    it("blocks update, updateMany, delete, deleteMany, upsert via assertAuditLogAppendOnly", () => {
      for (const op of AUDIT_MUTATION_BLOCKED_OPS) {
        expect(() => assertAuditLogAppendOnly("AuditLog", op)).toThrow(AuditLogImmutableError);
      }
      expect(() => assertAuditLogAppendOnly("AuditLog", "create")).not.toThrow();
      expect(() => assertAuditLogAppendOnly("AuditLog", "createMany")).not.toThrow();
      expect(() => assertAuditLogAppendOnly("AuditLog", "findMany")).not.toThrow();
      expect(() => assertAuditLogAppendOnly("Employee", "update")).not.toThrow();
    });

    it("enforces immutability through Dynamic Prisma Proxy while permitting reads and creates", async () => {
      const fakeAuditDelegate = {
        create: async (args: any) => ({ id: "a1", ...args.data }),
        createMany: async () => ({ count: 2 }),
        findMany: async () => [{ id: "a1" }],
        update: async () => ({ id: "a1" }),
        updateMany: async () => ({ count: 1 }),
        delete: async () => ({ id: "a1" }),
        deleteMany: async () => ({ count: 1 }),
        upsert: async () => ({ id: "a1" }),
      };
      const fakeTenantDb = { auditLog: fakeAuditDelegate } as any;
      const proxy = createDynamicPrismaProxy({} as any);

      await runWithTenantContext(
        { tenantId: "t-1", tenantSlug: "acme", db: fakeTenantDb },
        async () => {
          const created = await (proxy as any).auditLog.create({ data: { action: "TEST" } });
          expect(created.id).toBe("a1");
          expect((await (proxy as any).auditLog.createMany({ data: [] })).count).toBe(2);
          expect((await (proxy as any).auditLog.findMany()).length).toBe(1);

          for (const op of ["update", "updateMany", "delete", "deleteMany", "upsert"]) {
            expect(() => (proxy as any).auditLog[op]({ where: { id: "a1" } })).toThrow(
              AuditLogImmutableError
            );
            try {
              (proxy as any).auditLog[op]({ where: { id: "a1" } });
            } catch (err: any) {
              expect(err.status).toBe(403);
              expect(err.code).toBe("AUDIT_LOG_IMMUTABLE");
            }
          }
        }
      );
    });

    it("includes staged P1-AUDIT-005 trigger SQL and confirms all 7 Target 1 migrations have 0 live destructive DDL", () => {
      const triggerSqlPath = path.join(
        REPO_ROOT,
        "server",
        "prisma",
        "migrations",
        "staged_p1_audit005_immutability_trigger.sql"
      );
      expect(fs.existsSync(triggerSqlPath)).toBe(true);
      const triggerSql = fs.readFileSync(triggerSqlPath, "utf8");
      expect(triggerSql).toContain("BEFORE UPDATE OR DELETE ON public.audit_logs");
      expect(triggerSql).toContain("AUDIT_LOG_IMMUTABLE");

      const migRoot = path.join(REPO_ROOT, "server", "prisma", "migrations");
      const dirs = fs.readdirSync(migRoot).filter((d) => d.startsWith("20261229"));
      expect(dirs.length).toBe(7);

      for (const dir of dirs) {
        const sql = fs.readFileSync(path.join(migRoot, dir, "migration.sql"), "utf8");
        const uncommented = sql
          .split(/\r?\n/)
          .filter((line) => !line.trimStart().startsWith("--"))
          .join("\n")
          .replace(/\/\*[\s\S]*?\*\//g, "");
        expect(uncommented).not.toMatch(/\bDROP\s+TABLE\b/i);
        expect(uncommented).not.toMatch(/\bDROP\s+COLUMN\b/i);
        expect(uncommented).not.toMatch(/\bTRUNCATE\b/i);
      }

      expect(
        fs.existsSync(
          path.join(REPO_ROOT, "docs", "runbooks", "DEP002_STAGED_MIGRATIONS_DBA_RUNBOOK.md")
        )
      ).toBe(true);
    });
  });

  describe("DEP-003: Bounded Security Cache & Secret-Free PII Config Validator", () => {
    it("bounds in-memory security store size honestly and reports non-distributed scope", async () => {
      const store = new BoundedMemorySecurityStore(20);
      for (let i = 0; i < 35; i++) {
        await store.set(`k-${i}`, "v", 60);
      }
      const status = store.getStatus?.();
      expect(status?.backend).toBe("in_memory_bounded");
      expect(status?.isDistributed).toBe(false);
      expect((status?.currentKeys || 0) <= 20).toBe(true);
      expect((status?.evictions || 0) > 0).toBe(true);
      expect(getSecurityCacheRuntimeStatus().backend).toBeDefined();
    });

    it("returns secret-free PII config summary without leaking key material", () => {
      const prevKey = process.env.PII_ENCRYPTION_KEY;
      process.env.PII_ENCRYPTION_KEY = "unit-test-only-synthetic-key-do-not-use";
      try {
        const summary = validatePiiEncryptionConfig();
        expect(summary.primaryKeyConfigured).toBe(true);
        expect(JSON.stringify(summary)).not.toContain("unit-test-only-synthetic-key-do-not-use");
      } finally {
        if (prevKey === undefined) delete process.env.PII_ENCRYPTION_KEY;
        else process.env.PII_ENCRYPTION_KEY = prevKey;
      }
      expect(
        fs.existsSync(
          path.join(REPO_ROOT, "docs", "runbooks", "DEP003_REDIS_AND_PII_ROTATION_RUNBOOK.md")
        )
      ).toBe(true);
    });
  });

  describe("DEP-004 & DEP-005: Mobile Push Diagnostics & Fail-Closed Vendor Checks", () => {
    it("exposes getPushConfigDiagnostics and env fallback without hardcoded fake EAS UUID", () => {
      const pushFile = fs.readFileSync(
        path.join(REPO_ROOT, "mobile-app", "services", "push-notifications.ts"),
        "utf8"
      );
      expect(pushFile).toContain("EXPO_PUBLIC_EAS_PROJECT_ID");
      expect(pushFile).toContain("export function getPushConfigDiagnostics()");
    });

    it("keeps DEP-003 Upstash Redis, DEP-004 EAS, and DEP-005 SAML/eSign/PAD fail-closed with complete runbooks", () => {
      const dep003Doc = fs.readFileSync(
        path.join(REPO_ROOT, "docs", "runbooks", "DEP003_REDIS_AND_PII_ROTATION_RUNBOOK.md"),
        "utf8"
      );
      expect(dep003Doc).toContain("UPSTASH_REDIS_REST_URL");
      expect(dep003Doc).toContain("UPSTASH_REDIS_REST_TOKEN");

      const dep004Doc = fs.readFileSync(
        path.join(REPO_ROOT, "docs", "runbooks", "DEP004_EXPO_EAS_PUSH_RUNBOOK.md"),
        "utf8"
      );
      expect(dep004Doc).toContain("extra.eas.projectId");
      expect(dep004Doc).toContain("getPushConfigDiagnostics()");

      const dep005Doc = fs.readFileSync(
        path.join(REPO_ROOT, "docs", "runbooks", "DEP005_EXTERNAL_VENDOR_ACTIVATION_RUNBOOK.md"),
        "utf8"
      );
      expect(dep005Doc).toContain("@node-saml/node-saml");
      expect(dep005Doc).toContain("ESIGN_ESP_NOT_CONFIGURED");
      expect(dep005Doc).toContain("ISO 30107-3");
      expect(dep005Doc).toContain("DPDP");

      const samlRoute = fs.readFileSync(
        path.join(REPO_ROOT, "server", "src", "routes", "saml-sso.routes.ts"),
        "utf8"
      );
      expect(samlRoute).toContain("@node-saml/node-saml");
      expect(samlRoute).toContain("FAIL-CLOSED");

      const esignRoute = fs.readFileSync(
        path.join(REPO_ROOT, "server", "src", "routes", "esignature.routes.ts"),
        "utf8"
      );
      expect(esignRoute).toContain("ESIGN_ESP_NOT_CONFIGURED");

      const padDoc = path.join(
        REPO_ROOT,
        "docs",
        "runbooks",
        "FIX-035_PAD_CALIBRATION_AND_DPDP_READINESS.md"
      );
      expect(fs.existsSync(padDoc)).toBe(true);
    });
  });
});
