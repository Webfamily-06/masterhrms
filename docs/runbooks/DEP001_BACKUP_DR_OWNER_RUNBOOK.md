# DEP-001 — Backup, Disaster Recovery & Supabase PITR Owner Runbook

**Upstream References:** `P4-DEP-001`, `P3-DEP-001`, `P2-SA12-003 / REM-04`  
**Status:** `EXTERNAL_DEPENDENCY` (database backup & isolated restore already verified; 4 remaining owner actions pending)  
**Owner:** Project Owner / Cloud Ops  

> **Safety Rule:** Never upload plaintext SQL dumps, `.env` files, or encryption keys (`.backup_aes256gcm.key`) into the R2 backup bucket. Never paste credentials into chat or reports. Never restore over production.

## Already Verified & Completed (Do NOT Re-Run or Misreport as Pending)

- Private Cloudflare R2 backup bucket (`masterhrms-production-backups`) provisioned (no public access).
- Dedicated bucket-scoped access isolation verified (`403 AccessDenied` on live `masterhrms` media bucket).
- Three AES-256-GCM encrypted backup objects (`roles`, `schema`, `data`) and one checksum manifest (`SUPABASE_BACKUP_SHA256SUMS.txt`) uploaded.
- Remote SHA-256 checksums verified **4/4**.
- AES-256-GCM decryption verified **3/3**.
- Isolated PostgreSQL 17.11 restore verified: **431/431 tables restored**, **42,264/42,264 rows verified**, **5/5 PII decrypt checks passed**.
- Local read-only encrypted media archival script created at `server/scripts/archive-local-uploads.mjs` (tested with `--dry-run`, AES-256-GCM encrypt, `--verify`, and escaping-symlink abort).

## Exact 4 Remaining Owner Actions

### 1. Rotate Previously Exposed R2 Backup Token
- Rotate the previously exposed bucket-scoped `masterhrms-production-backups` API token through Cloudflare Dashboard / approved secure secrets manager.
- Inject the new token only via secure environment / ACL-protected local file outside Git; revoke the old token once smoke-tested.

### 2. Physical Encryption-Key Escrow Transfer & Retrieval Verification
- Transfer offline copies of `.backup_aes256gcm.key`, the uploads archive key, and production cryptographic keys (`PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, `JWT_SECRET`, `SETTINGS_ENCRYPTION_KEY`, `ENCRYPTION_KEY`, `EMAIL_CRYPTO_SECRET`, `STORAGE_ENCRYPTION_KEY`, `CONNECTOR_ENCRYPTION_KEY`, `AI_ENCRYPTION_KEY`, `FILE_SIGNING_SECRET`, `DATABASE_URL`, `DIRECT_URL`) into the approved independent vault/escrow.
- Perform and record a retrieval verification drill proving authorized recovery succeeds without depending on the primary host or Git.

### 3. Archive Production Host Local Media (`server/uploads/`)
- Scope: **368 LOCAL `media_files` records** (approximately **108.5 MB**).
- Dry-run inventory (read-only):
  ```powershell
  node server/scripts/archive-local-uploads.mjs --dry-run
  ```
- Encrypt locally with an offline 32-byte key stored **outside Git** (never commit or upload the key):
  ```powershell
  node server/scripts/archive-local-uploads.mjs --source server/uploads --out-dir "$HOME/mhrms_uploads_archive" --key-file "$HOME/.masterhrms_uploads_aes256gcm.key"
  ```
- Verify integrity & decryption round-trip before upload:
  ```powershell
  node server/scripts/archive-local-uploads.mjs --verify --out-dir "$HOME/mhrms_uploads_archive" --key-file "$HOME/.masterhrms_uploads_aes256gcm.key"
  ```
- Upload only `encrypted/**`, `UPLOADS_SHA256SUMS.txt`, and `UPLOADS_ARCHIVE_METADATA.json` to `masterhrms-production-backups/media/<date>/`, preserving encryption, integrity, and recovery metadata. Verify remote SHA-256 parity and delete local temporary copies.

### 4. Supabase Pro + PITR Decision (vs Documented Free-Tier Exception)
- Decide and record in writing whether to upgrade `masterhrms` (`ap-south-1`, PostgreSQL `17.11`) from Supabase Free to **Supabase Pro + PITR** (automated daily backups + point-in-time recovery) OR accept a formal documented Free-tier backup exception with defined RPO/RTO cadence.

## Sign-Off Criteria

Close `DEP-001` as `VERIFIED_COMPLETED` only after all 4 remaining owner actions above have timestamped verification evidence attached.
