# Plan 1.2 Summary: Encrypted Private Tenant Backup & Presigned S3/R2 Restore Hardening

> **Phase:** 1 · **Plan:** 02 · **Wave:** 1 · **Status:** `COMPLETED`

## Changes Implemented

### 1. `server/src/modules/backup-restore/backup-restore.service.ts`
- **Private Storage Root Guard (`assertPrivateBackupRoot` / `getTenantBackupsRoot`)**: Enforced at both startup and runtime; resolves realpaths (blocking symlink escapes) and throws `BackupSecurityError` if `TENANT_BACKUPS_ROOT` resolves inside `public/`, `CMS/public/`, `storage/app/public/`, `uploads/`, `static/`, `wwwroot/`, `webroot/`, `public_html/`, or `htdocs/`, or contains null bytes.
- **AES-256-GCM Encryption at Rest (`.backup.enc`)**: Added `encryptBackupBundle` / `decryptBackupBundle` using gzip compression + AES-256-GCM with random 12-byte IV, `MHBK\x01` binary envelope header, per-tenant HKDF-SHA256 keys derived from `server/src/lib/crypto-config.ts` (`getStorageEncryptionKeys` / `getStorageDecryptionKeys` with rotation ring support), and `tenantId`-bound AAD. New backups write `.backup.enc` with mode `0o600` (zero plaintext records on disk), while `listTenantBackups` and `validateBackupBundle` preserve read compatibility for legacy `.json` snapshots flagged `encrypted: false`.
- **Optional Offsite S3/R2 Replication & Presigned URLs**: Added `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` integration activated when `BACKUP_S3_BUCKET` is set (supporting `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, and R2/AWS credentials). Replicates encrypted `.backup.enc` objects to `tenants/<tenantId>/<backupId>.backup.enc`, supports S3 delete/fallback decrypt, and exposes `getPresignedDownloadUrl(tenantId, backupId, expiresInSeconds = 300)` strictly capped at `300s`.
- **Strict Path-Traversal & Integrity Enforcement**: Added `assertValidTenantId`, `assertValidBackupId`, `isSafeBackupId`, strict directory/symlink containment checks, short-lived `<= 300s` HMAC download tokens (`issueDownloadToken` / `verifyDownloadToken`), constant-time SHA-256 checksum verification (`timingSafeEqualHex`), `manifest.tenantId === targetTenantId` + per-record `tenantId` contamination checks in `validateBackupBundle`, `dryRunRestore`, `restoreTenantBackup`, and `executeRestore` (backward-compatible signatures preserved).

### 2. `server/src/modules/backup-restore/backup-restore.routes.ts`
- **Tenant-Admin Authorization & Verified Tenant Isolation**: Enforced `requireRole` (`super_admin`, `tenant_admin`, `workspace_admin`, `admin`, `Workspace Admin`, `owner`), strictly derived `tenantId` from verified `req.tenantId` (never trusting query/body `tenantId`), and blocked/audited cross-tenant query/body spoof attempts with HTTP `403`.
- **Path Traversal & Token Hardening**: Rejected `../`, null bytes, and non-basename IDs with HTTP `400` across download, download-url/token, delete, validate, dry-run, and restore routes. Added `GET /backups/:id/download-url` and `POST /backups/:id/download-token` (issuing `<= 300s` S3 presigned URLs or HMAC download tokens) and wired `POST /restore/execute` alongside `POST /restore`.
- **Hardened Direct Downloads & Audit Logging**: Direct downloads verify ownership and SHA-256 integrity, stream decrypted JSON strictly from memory (no plaintext temp files) with `Content-Disposition: attachment` and `Cache-Control: no-store`, or issue `<= 300s` S3 presigned URLs when S3 is enabled. Every download, token issuance, dry-run, restore, and denied attempt is logged via `AuditService.logMutation`.

### 3. `server/src/modules/backup-restore/__tests__/backup-restore-security.test.ts`
- Added a 29-test Vitest security suite verifying:
  - `.backup.enc` encryption at rest contains zero plaintext PII/emails/JSON and uses unique random 12-byte IVs.
  - Legacy `.json` snapshots remain readable and flagged `encrypted: false`.
  - Wrong-`tenantId` decryption and cross-tenant file copy fail GCM/ownership checks.
  - Tampered ciphertext, auth tag, or IV fail AES-256-GCM authentication.
  - SHA-256 tampering and cross-tenant / row-contaminated bundles are rejected before `dryRunRestore` and `executeRestore`.
  - `TENANT_BACKUPS_ROOT` inside `public/`, `CMS/public/`, `storage/app/public/`, `uploads/`, `static/`, `wwwroot/`, or with null bytes throws `BackupSecurityError`.
  - Path traversal payloads (`../../etc/passwd`, Windows traversal, null bytes, non-basename IDs) are rejected in service helpers and return HTTP `400` on routes.
  - Non-admin roles and spoofed `tenantId` receive HTTP `403`, direct downloads return `Content-Disposition: attachment` + `Cache-Control: no-store`, short-lived tokens enforce `<= 300s`, and `AuditService.logMutation` records download/restore/denied events.
  - S3/R2 replication uploads encrypted `.backup.enc` ciphertext to `tenants/<tenantId>/<backupId>.backup.enc` and presigned URLs are strictly capped at `X-Amz-Expires=300` without requiring live AWS credentials.

## Verification Outputs

### 1. Security Test Suite
Command:
```powershell
npm --prefix server run test -- src/modules/backup-restore/__tests__/backup-restore-security.test.ts
```
Result: **PASSED (exit code 0)**
```text
Test Files  1 passed (1)
     Tests  29 passed (29)
```

### 2. Server TypeScript Typecheck
Command:
```powershell
npm run typecheck:server
```
Result: **PASSED (exit code 0, 0 errors)**
```text
> typecheck:server
> npm --prefix server exec -- tsc -p tsconfig.json --noEmit
```
