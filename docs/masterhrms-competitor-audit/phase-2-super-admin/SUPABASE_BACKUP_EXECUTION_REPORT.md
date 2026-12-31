# MASTERHRMS — SUPABASE LOGICAL BACKUP EXECUTION REPORT

**Date:** 31 December 2026 (`2026-12-31T05:35:23Z` – `2026-12-31T05:37:03Z`)  
**Gate Reference:** `P2-SA12-003` / `REM-04`  
**Target Production Project:** `masterhrms` (`ofzbhbcnizyegroggkxl`, `ap-south-1`, PostgreSQL `17.11`, Supabase Free `tier_free`)  
**Overall Task 2 Status:** **PARTIAL / BLOCKED AT STEP 8–9 (Local Official CLI Dumps, AES-256-GCM Encryption & SHA-256 Checksums PASSED; Off-Site Private Upload & Remote Integrity Verification BLOCKED pending approved private off-site destination & credentials)**

---

## 1. Safety & Target Verification

- Verified `server/.env` `DIRECT_URL` resolves strictly to `aws-0-ap-south-1.pooler.supabase.com:5432/postgres` with project ref `ofzbhbcnizyegroggkxl` (`masterhrms`).
- **Zero production DDL**, **zero migrations**, **zero production writes**, and **zero credentials/passwords** logged in stdout, stderr, or artifacts.
- Staging path verified strictly **outside Git** with Windows NTFS ACL restricted to the current user (`icacls /inheritance:r /grant:r`):
  `C:\Users\TSV Global Solutions\AppData\Local\MasterHRMS\backups\pre-migration-20261231`
- After AES-256-GCM encryption and Task 3 decrypt-and-restore verification succeeded, plaintext `.sql` files were deleted from the staging folder so **only encrypted `.enc` artifacts** remain on disk.

---

## 2. Official Supabase CLI Execution Log (`supabase@3.8.0`)

Executed via official Supabase CLI (`npx -y supabase@3.8.0 db dump`, backed by `public.ecr.aws/supabase/postgres:17.12.0.012`):

| # | Export Scope | Sanitized Command | Started (UTC) | Finished (UTC) | Duration | Exit Code | Plaintext Size | Observed Warnings / Errors |
|---|---|---|---|---|---:|---:|---:|---|
| 1 | **Custom Roles** | `npx -y supabase@3.8.0 db dump --remote=postgresql://<REDACTED>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres --role-only -f masterhrms_20261231_roles.sql` | `05:35:23.228Z` | `05:36:34.175Z` | `70.95 s` *(incl. first-time Supabase postgres image pull)* | **`0`** | `297 B` | None |
| 2 | **Schema (DDL)** | `npx -y supabase@3.8.0 db dump --remote=postgresql://<REDACTED>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres -f masterhrms_20261231_schema.sql` | `05:36:34.176Z` | `05:36:41.883Z` | `7.71 s` | **`0`** | `823,877 B` (`804.6 KB`) | None |
| 3 | **Data (COPY)** | `npx -y supabase@3.8.0 db dump --remote=postgresql://<REDACTED>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres --data-only --use-copy --schema public -f masterhrms_20261231_data.sql` | `05:36:41.884Z` | `05:37:03.336Z` | `21.45 s` | **`0`** | `60,896,768 B` (`58.08 MB`) | Expected `pg_dump` circular FK advisory warnings on `employees`, `okr_objectives`, `chart_of_accounts`, `media_files` (handled cleanly by `SET session_replication_role = replica;` emitted by Supabase CLI — verified `0` errors in Task 3 restore). |

---

## 3. Authenticated Encryption (AES-256-GCM) & SHA-256 Integrity Verification

- **Cipher:** AES-256-GCM (`MHRMSENC` v1 header + 12-byte random IV + 16-byte authentication tag + ciphertext)
- **Key Management:** Fresh cryptographically secure 256-bit random key generated outside Git (`C:\Users\TSV Global Solutions\AppData\Local\MasterHRMS\backups\pre-migration-20261231\.backup_aes256gcm.key`, user-only ACL; SHA-256 fingerprint prefix `6e6dce7ea356ff6c`; **key value never printed or committed**).
- **Round-Trip Decryption Parity:** All `3 / 3` `.enc` artifacts decrypted and verified bit-for-bit against original plaintext SHA-256 checksums (`SUPABASE_BACKUP_SHA256SUMS.txt`).

| Artifact | Plaintext Size | Encrypted Size (`.enc`) | Encrypted SHA-256 | Decrypt Round-Trip |
|---|---:|---:|---|---|
| `masterhrms_20261231_roles.sql.enc` | `297 B` | `334 B` | `31cee148c8ebbbaed72535477f135ba3149c47f53d141806d3488df494f88cc5` | **PASS** |
| `masterhrms_20261231_schema.sql.enc` | `823,877 B` | `823,914 B` | `d33d53014cd51f50b4bf6844eabcfc911bf4d78d7ac29a7b18437f4a2a838a41` | **PASS** |
| `masterhrms_20261231_data.sql.enc` | `60,896,768 B` | `60,896,805 B` | `e0ac2ee5bff7fba4a7559f047b69e6e47196573a1c432b0124141d8b7f25e3d9` | **PASS** |

*(Full checksum manifest written to `SUPABASE_BACKUP_SHA256SUMS.txt`.)*

---

## 4. Off-Site Private Upload Status (Task 2 Steps 8–9) — **BLOCKED**

- **Status:** **NOT EXECUTED (BLOCKED)**
- **Exact Blocker:**
  1. No approved private off-site backup bucket/destination or off-site upload credentials (`BACKUP_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `R2_*` dedicated backup bucket) are configured in the workspace environment.
  2. While `public.settings` references an application Cloudflare R2 bucket (`masterhrms`), uploading production database backups into a shared application bucket without explicit owner authorization violates backup isolation and approval governance.
  3. Additionally, the AES-256-GCM decryption key (`.backup_aes256gcm.key`) plus production environment secrets (`PII_ENCRYPTION_KEY`, `JWT_SECRET`, `SETTINGS_ENCRYPTION_KEY`, etc.) must be escrowed into a **separate** approved secret vault (never stored alongside the encrypted backup files).

### Required Next Steps Once an Approved Private Off-Site Vault Is Provided
1. Provision or designate a dedicated private, versioned, object-locked off-site bucket (e.g., dedicated AWS S3 bucket in `ap-south-1`/`ap-southeast-1`, Backblaze B2, or dedicated private Cloudflare R2 backup bucket separate from application media bucket `masterhrms`).
2. Upload the 3 `.enc` files + `SUPABASE_BACKUP_SHA256SUMS.txt` to that private bucket with server-side encryption enabled.
3. Re-download or verify remote SHA-256 / ETag integrity against `SUPABASE_BACKUP_SHA256SUMS.txt`.
4. Escrow `.backup_aes256gcm.key` + all production hosting encryption env vars into an independent enterprise secret manager.
5. Upgrade Supabase project `masterhrms` from `tier_free` to **Supabase Pro + PITR add-on** for continuous automated point-in-time recovery.
