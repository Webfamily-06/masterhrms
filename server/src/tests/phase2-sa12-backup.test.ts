import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-12: Backup Security, PGPASSWORD Env & Honest Non-Destructive Verification", () => {
  const backupSvcPath = path.resolve(__dirname, "../services/backup.service.ts");

  it("P2-SA12-001: pg_dump passes PGPASSWORD via env (never --dbname CLI argv), uses 60s timeout, and tracks fallback row truncation", () => {
    const src = fs.readFileSync(backupSvcPath, "utf8");
    expect(src).not.toContain("--dbname=");
    expect(src).toContain("PGPASSWORD: dumpPass");
    expect(src).toContain("60_000");
    expect(src).toContain("truncatedTables");
    expect(src).toContain("encryptedAtRest: false");
  });

  it("P2-SA12-001: verifyBackupIntegrityAndDisposableRestore runs read-only archive check with zero production DDL and honest disposableRestorePassed=false", () => {
    const src = fs.readFileSync(backupSvcPath, "utf8");
    expect(src).not.toContain("_recovery_probe");
    expect(src).not.toContain("CREATE SCHEMA IF NOT EXISTS");
    expect(src).toContain('verificationType: "archive_integrity_and_sql_parse"');
    expect(src).toContain("disposableRestorePassed: false");
    expect(src).toContain("liveRestoreNotExecutedReason");
  });
});
