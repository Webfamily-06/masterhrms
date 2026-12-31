# MASTERHRMS — SUPABASE ENCRYPTED BACKUP CLOUDFLARE R2 UPLOAD REPORT

**Date:** 31 December 2026 (`2026-12-31T07:05:05Z` – `2026-12-31T07:05:09Z`)  
**Gate Reference:** `P2-SA12-003` / `REM-04` (Section 4 — Database Backup Upload)  
**Destination:** Cloudflare R2 Account `6ee2405f8bca6108f0ce4f9d57058214` · Private Bucket `masterhrms-production-backups` (`APAC`, `Standard`)  
**Prefix:** `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/`  
**Overall Upload Verdict:** **PASS (`4 / 4` Authorized Objects Uploaded · `61,722,328` Bytes · Zero Plaintext SQL · Zero Encryption Keys Uploaded)**

---

## 1. Pre-Upload Security & Non-Overwrite Guardrails Verified

- **Bucket Isolation Gate Verified First:** Passed (`200 OK` on `masterhrms-production-backups`; `403 AccessDenied` on `masterhrms`).
- **Zero-Overwrite Check (`HeadObjectCommand`):** Confirmed `404 NotFound` on all 4 target object keys prior to upload (zero existing backup objects overwritten).
- **Prohibited File Filter:** Script programmatically blocked any `.sql` plaintext dump or `.key` / `*aes256gcm*` encryption key file from upload.
- **Original Local Encrypted Artifacts:** Preserved unmodified in `%LOCALAPPDATA%\MasterHRMS\backups\pre-migration-20261231\`.
- **Upload Integrity Headers:** Every object uploaded atomically with S3 `ChecksumSHA256` (base64) + custom metadata (`source-project=ofzbhbcnizyegroggkxl`, `pg-version=17.11`, `sha256-hex`, and `cipher=aes-256-gcm` + `key-fingerprint=6e6dce7ea356ff6c` for `.enc` artifacts).

---

## 2. Uploaded Object Manifest

| # | Local Artifact | Remote Object Key in `masterhrms-production-backups` | Size (Bytes) | HTTP Status | Duration | Uploaded At (UTC) | Local SHA-256 |
|---:|---|---|---:|---:|---:|---|---|
| 1 | `masterhrms_20261231_roles.sql.enc` | `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/masterhrms_20261231_roles.sql.enc` | `334` | `200` | `412 ms` | `2026-12-31T07:05:05.318Z` | `31cee148c8ebbbaed72535477f135ba3149c47f53d141806d3488df494f88cc5` |
| 2 | `masterhrms_20261231_schema.sql.enc` | `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/masterhrms_20261231_schema.sql.enc` | `823,914` | `200` | `334 ms` | `2026-12-31T07:05:05.749Z` | `d33d53014cd51f50b4bf6844eabcfc911bf4d78d7ac29a7b18437f4a2a838a41` |
| 3 | `masterhrms_20261231_data.sql.enc` | `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/masterhrms_20261231_data.sql.enc` | `60,896,805` | `200` | `2,653 ms` | `2026-12-31T07:05:08.576Z` | `e0ac2ee5bff7fba4a7559f047b69e6e47196573a1c432b0124141d8b7f25e3d9` |
| 4 | `SUPABASE_BACKUP_SHA256SUMS.txt` | `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/SUPABASE_BACKUP_SHA256SUMS.txt` | `1,275` | `200` | `284 ms` | `2026-12-31T07:05:09.262Z` | `92297036ba0c20a93c98456efb0f7c5a95f2925cc85b5fae0bc815945ddb1c93` |
| **Total** | **4 objects** | — | **`61,722,328` (`58.86 MB`)** | **`4 / 4` HTTP 200** | **`3.68 s`** | — | **Verified in Remote Checksum Report** |

---

## 3. Prohibited Artifact Exclusion Verification

- Plaintext `.sql` files in `masterhrms-production-backups`: **`0`**
- `.backup_aes256gcm.key` in `masterhrms-production-backups`: **`0` (strictly excluded — held separately outside R2)**
