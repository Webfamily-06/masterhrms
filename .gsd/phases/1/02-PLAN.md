---
phase: 1
plan: 2
wave: 1
depends_on: []
files_modified:
  - server/src/modules/backup-restore/backup-restore.service.ts
  - server/src/modules/backup-restore/backup-restore.routes.ts
  - server/src/modules/backup-restore/__tests__/backup-restore-security.test.ts
autonomous: true
user_setup:
  - service: s3_compatible_storage
    why: "Optional offsite encrypted backup replication and presigned download URLs (falls back to encrypted private disk outside public web roots when S3 env vars are unset)"
    env_vars:
      - name: BACKUP_S3_BUCKET
        source: "AWS S3 / Cloudflare R2 / MinIO bucket settings"
      - name: BACKUP_S3_ENDPOINT
        source: "S3-compatible endpoint URL (optional for standard AWS S3)"

must_haves:
  truths:
    - "Every tenant backup artifact is encrypted at rest with AES-256-GCM bound to tenantId before touching disk or object storage"
    - "Backup storage root strictly refuses any path inside public/, uploads/, or static web-served directories"
    - "Backup downloads require authenticated tenant-admin authorization and either stream decrypted content with strict path-traversal rejection or issue short-lived (<= 300s) S3 presigned URLs"
    - "Backup integrity SHA-256 checksum and tenant ownership are verified before any dry-run or restore operation"
  artifacts:
    - "server/src/modules/backup-restore/backup-restore.service.ts writes .enc encrypted bundles and supports optional S3/R2 upload + presigned download"
    - "server/src/modules/backup-restore/backup-restore.routes.ts enforces tenant ownership, short-lived download tokens, and audit logging"
    - "server/src/modules/backup-restore/__tests__/backup-restore-security.test.ts verifies encryption-at-rest, path traversal blocking, and cross-tenant rejection"
  key_links:
    - "backup-restore.service.ts uses server/src/lib/crypto-config.ts for key derivation and @aws-sdk/client-s3 + @aws-sdk/s3-request-presigner for offsite replication"
    - "backup-restore.routes.ts wires authenticated download and restore verification to BackupRestoreService"
---

# Plan 1.2: Encrypted Private Tenant Backup & Presigned S3/R2 Restore Hardening

<objective>
Harden Master HRMS's `backup-restore` module so tenant database/JSON backups are encrypted at rest with AES-256-GCM, strictly isolated from any public web directory (closing the critical `storage/app/public/media/backups` vulnerability discovered in WorkDo's Backup & Restore add-on), and support optional offsite S3/R2 replication with short-lived presigned URLs.

Purpose: Guarantee zero unauthenticated backup leakage and cryptographic integrity verification before every restore.
Output: Hardened `backup-restore.service.ts`, hardened `backup-restore.routes.ts`, and passing security verification tests.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/modules/backup-restore/backup-restore.service.ts
- server/src/modules/backup-restore/backup-restore.routes.ts
- server/src/lib/crypto-config.ts
- docs/workdo-dash-saas-research/addons/security/backup-restore-dash-saas-add-on/Addon_Documentation.md
</context>

<tasks>

<task type="auto">
  <name>Add AES-256-GCM encryption at rest, private-root guard, and optional S3/R2 presigned storage in BackupRestoreService</name>
  <files>server/src/modules/backup-restore/backup-restore.service.ts</files>
  <action>
    Inspect the full `backup-restore.service.ts` first, then upgrade it cleanly:
    1. Enforce a startup/runtime guard in `getTenantBackupsRoot()` rejecting any configured `TENANT_BACKUPS_ROOT` resolving inside `public/`, `CMS/public/`, or `uploads/` to guarantee backups can NEVER be exposed as static assets.
    2. Encrypt serialized tenant backup bundles (gzip + AES-256-GCM with random 12-byte IV and `tenantId` AAD using key material from `server/src/lib/crypto-config.ts`) writing `.backup.enc` files with mode `0o600` (while keeping read compatibility for legacy unencrypted `.json` snapshots during transition, flagged as `encrypted: false` in metadata).
    3. Add optional offsite replication using already-installed `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` when `BACKUP_S3_BUCKET` is configured: upload encrypted object to `tenants/<tenantId>/<backupId>.backup.enc` and expose `getPresignedDownloadUrl(tenantId, backupId, expiresInSeconds = 300)` capped at 300 seconds.
    4. Enforce SHA-256 checksum & `manifest.tenantId === targetTenantId` verification inside `dryRunRestore` and `executeRestore`, rejecting any tampered or cross-tenant bundle.
    AVOID: Breaking existing exported method signatures used by `backup-restore.routes.ts` or writing unencrypted temp files into `public/`.
  </action>
  <verify>npm run typecheck:server</verify>
  <done>BackupRestoreService encrypts all new tenant backups, rejects public roots, verifies checksums/tenant ownership, and compiles cleanly.</done>
</task>

<task type="auto">
  <name>Harden backup download/restore routes and add Vitest security test suite</name>
  <files>server/src/modules/backup-restore/backup-restore.routes.ts, server/src/modules/backup-restore/__tests__/backup-restore-security.test.ts</files>
  <action>
    1. Audit `backup-restore.routes.ts`: ensure every download, delete, dry-run, and restore endpoint strictly derives `tenantId` from verified `req.tenantId` (never trusting query/body `tenantId`), rejects path traversal (`../`, null bytes, non-basename IDs) with HTTP 400, returns `Content-Disposition: attachment` + `Cache-Control: no-store` on direct downloads or a <=300s presigned URL when S3 is enabled, and logs every download/restore attempt via `AuditService`.
    2. Write `backup-restore-security.test.ts` testing: (a) encrypted bundle on disk does not contain plaintext tenant PII/emails, (b) decrypting with wrong `tenantId` fails, (c) tampered ciphertext fails GCM auth tag check, (d) `TENANT_BACKUPS_ROOT` pointing into `public/` throws a security error, (e) path traversal filenames like `../../etc/passwd` are rejected.
    AVOID: Relying on live AWS credentials in unit tests (test local encrypted storage and mock/stub S3 client cleanly when checking presigned expiry cap).
  </action>
  <verify>npm --prefix server run test -- src/modules/backup-restore/__tests__/backup-restore-security.test.ts && npm run typecheck:server</verify>
  <done>All backup security tests pass and `typecheck:server` exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/modules/backup-restore/__tests__/backup-restore-security.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Encrypted backup files on disk contain zero plaintext JSON/SQL records
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
