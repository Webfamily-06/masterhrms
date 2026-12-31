# MASTERHRMS — CLOUDFLARE R2 INTEGRATION AUDIT & DEDICATED BACKUP BUCKET PROVISIONING CHECKLIST

**Date:** 31 December 2026  
**Gate Reference:** `P2-SA12-003` / `REM-04` (Private Off-Site Encrypted Backup Storage)  
**Audit Mode:** **STRICTLY READ-ONLY** — Zero buckets created, zero tokens minted, zero files uploaded, zero existing R2 settings or credentials modified, zero secrets exposed.

---

## 1. Existing Cloudflare R2 Integration Audit (Task 1)

Inspected directly across `server/src/services/storage/r2-tenant-storage.service.ts`, `server/src/services/storage/r2-storage.provider.ts`, `server/src/services/factories/storage.factory.ts`, production Supabase (`ofzbhbcnizyegroggkxl` `public.settings` & `public.cms_pages`), Vercel Production/Staging (`masterhrms`, `masterhrms-staging`), and local `.env` / `server/.env`.

### 1.1 Verified Platform R2 Configuration (`public.settings`, `scope='PLATFORM'`, `group='storage'`)

| Configuration Field | Verified Value | Status |
|---|---|---|
| **Storage Provider** | `r2` (`storage.provider`) | Configured in DB |
| **Cloudflare Account ID** | **`6ee2405f8bca6108f0ce4f9d57058214`** (`storage.r2_account_id`) | Verified |
| **R2 S3 API Endpoint** | **`https://6ee2405f8bca6108f0ce4f9d57058214.r2.cloudflarestorage.com`** (`storage.s3_endpoint`) | Verified |
| **Existing Application Master Bucket** | **`masterhrms`** (`storage.s3_bucket`) | Verified — **MUST REMAIN UNTOUCHED** |
| **Location / Region Hint** | **`APAC`** (`storage.r2_location`, `storage.s3_region`) | Verified |
| **Isolation Mode** | `dedicated_bucket` (`storage.r2_auto_provision = true`, `storage.r2_bucket_prefix = "masterhrms"`) | Verified |
| **Public Access URL** | `""` (empty — private bucket) | Verified |
| **Client-Side Encryption Toggle** | `true` (`storage.encryption_enabled`) | Verified |
| **R2 Data Catalog / Warehouse** | `https://catalog.cloudflarestorage.com/6ee2405f8bca6108f0ce4f9d57058214/masterhrms` / `6ee2405f8bca6108f0ce4f9d57058214_masterhrms` | Verified |
| **DB Provision Status** | `assigned_pending_credentials` (`storage.r2_provision_status`) | See Section 2 |

### 1.2 Assigned Tenant R2 Buckets (`5` Active Tenants in `public.settings`)

| Tenant Slug | Organization Name | Assigned Bucket Name | Region | DB Provision Status |
|---|---|---|---|---|
| `apexnova-demo` | ApexNova Tech Pvt Ltd | `masterhrms-apexnova-demo` | `APAC` | `assigned_pending_credentials` |
| `default-tenant` | TSV Global Solutions Pvt Ltd | `masterhrms-default-tenant` | `APAC` | `assigned_pending_credentials` |
| `gokul-manufacturings-private-limited` | Gokul Manufacturings Private Limited | `masterhrms-gokul-manufacturings-private-limited` | `APAC` | `assigned_pending_credentials` |
| `kovai-textails` | Kovai Textails | `masterhrms-kovai-textails` | `APAC` | `assigned_pending_credentials` |
| `preced` | PRECEDE WORKFORCE SOLUTIONS INDIA PRIVATE LIMITED | `masterhrms-preced` | `APAC` | `assigned_pending_credentials` |

*(Note: `21` orphaned historical test `s4-tenant-a-*` rows also exist in `public.settings` for deleted test tenants; zero deletions performed during this audit.)*

---

## 2. Existing R2 Credential & Permission Verification (Tasks 2 & 3)

Checked all four possible credential stores **without exposing or decrypting any secret values**:

| Credential Store Inspected | R2 Credential Keys Checked | Verified Presence | Live Permission Probe Result |
|---|---|---|---|
| **Production DB (`public.settings`, `PLATFORM`)** | `storage.s3_access_key`, `storage.s3_secret_key`, `storage.r2_cf_api_token` | **EMPTY (`str_len = 0`)** | Cannot probe from DB (`assigned_pending_credentials`) |
| **Production DB (`public.cms_pages`)** | `system-platform-settings`, `system-platform-integrations` | **ABSENT** | None stored (by security design) |
| **Vercel Production (`masterhrms`, `70` env vars) & Staging (`0` env vars)** | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `STORAGE_S3_*`, `CLOUDFLARE_API_TOKEN` | **ABSENT** *(checked env names only, `decrypt=false`)* | Not stored on Vercel |
| **Local `.env` & `server/.env`** | `STORAGE_PROVIDER`, `R2_*`, `STORAGE_S3_*`, `CLOUDFLARE_API_TOKEN` | **`STORAGE_PROVIDER=local`; R2 keys ABSENT** | Not present locally |

### Key Architectural Finding & Scope Verification (Task 3)
1. **Live Application Credential Status:** No R2 S3 Access Key ID, Secret Access Key, or Cloudflare API Token is stored in the Supabase DB, Vercel Production env vars, or local `.env`. If an operational R2 token exists on an external backend server or inside your Cloudflare dashboard, it is already isolated from this workstation and will **NOT** be touched, inspected, or reused.
2. **Compatibility of Dedicated Bucket-Scoped R2 Credentials (Verified in Code):**
   - MasterHRMS already uses `@aws-sdk/client-s3` (`^3.1181.0` in `server/package.json`) configured with `region: "auto"`, `forcePathStyle: true`, `endpoint: "https://6ee2405f8bca6108f0ce4f9d57058214.r2.cloudflarestorage.com"`, and `requestChecksumCalculation: "WHEN_REQUIRED"` (`r2-storage.provider.ts:111-125`).
   - Cloudflare R2 natively supports **Bucket-Scoped API Tokens** (**Object Read & Write** restricted exclusively to `masterhrms-production-backups`).
   - A bucket-scoped token grants `HeadBucket`, `PutObject`, `GetObject`, `HeadObject`, and `ListObjectsV2` **strictly on `masterhrms-production-backups`**, while Cloudflare R2 rejects (`403 AccessDenied`) any attempt to read, list, write, or delete `masterhrms` or any `masterhrms-*` tenant bucket.
   - **Isolation Guarantee:** Using a dedicated bucket-scoped token for `masterhrms-production-backups` eliminates blast radius in BOTH directions:
     - Application compromise cannot read or overwrite `masterhrms-production-backups`.
     - Backup script/credential compromise cannot read, modify, or delete `masterhrms` or tenant media buckets.

---

## 3. Bucket Creation & Permission Configuration Checklist (Task 4 — Awaiting Approval)

**Do NOT execute until separately approved.** When approved, execute in Cloudflare Dashboard (Account `6ee2405f8bca6108f0ce4f9d57058214`):

### 3.1 Create Dedicated Private Backup Bucket
- [ ] Navigate to **Cloudflare Dashboard → Account `6ee2405f8bca6108f0ce4f9d57058214` → R2 Object Storage → Create bucket**.
- [ ] **Bucket Name:** `masterhrms-production-backups` *(verified compliant with `validateR2BucketName()`: 29 chars, lowercase alphanumeric + hyphens, no consecutive hyphens)*.
- [ ] **Location:** `Asia-Pacific (APAC)` *(matches `ap-south-1` Supabase region and existing `APAC` R2 footprint for lowest latency and regional compliance)*.
- [ ] **Storage Class:** `Standard` *(required for immediate disaster recovery retrieval without retrieval fees)*.
- [ ] **Public Access (CRITICAL):**
  - [ ] Confirm **R2.dev subdomain** is **DISABLED**.
  - [ ] Confirm **Custom Domains** has **ZERO domains attached**.
  - [ ] Confirm **CORS Policy** is **EMPTY** (no browser access permitted).
- [ ] **Zero Application Wiring:** Do **NOT** reference `masterhrms-production-backups` in `public.settings`, `R2TenantStorageService`, `CMS`, or application `.env` upload configs.

### 3.2 Create Dedicated Least-Privilege Backup-Only R2 API Token
- [ ] Navigate to **R2 Object Storage → Manage R2 API Tokens → Create API Token**.
- [ ] **Token Name:** `masterhrms-db-backup-writer-only`
- [ ] **Permissions:** **`Object Read & Write`** *(NOT "Admin Read & Write" — cannot create/delete buckets or modify account settings!)*.
- [ ] **Specify Bucket(s):** **Apply to specific buckets only → `masterhrms-production-backups`** *(explicitly EXCLUDE `masterhrms` and all `masterhrms-*` tenant buckets!)*.
- [ ] **TTL:** `1 year` (or `90 days` with calendar rotation reminder).
- [ ] **Client IP Filtering (Optional Hardening):** Restrict to authorized operator/CI egress IP(s) if running from fixed IPs.
- [ ] **Capture Generated Credentials Securely (NEVER commit to Git or paste into `public.settings`):**
  - Provide to the backup upload execution session strictly via ephemeral process environment variables:
    - `BACKUP_R2_ACCOUNT_ID=6ee2405f8bca6108f0ce4f9d57058214`
    - `BACKUP_R2_BUCKET=masterhrms-production-backups`
    - `BACKUP_R2_ACCESS_KEY_ID=<dedicated-token-access-key-id>`
    - `BACKUP_R2_SECRET_ACCESS_KEY=<dedicated-token-secret-access-key>`
- [ ] **Optional Separate Read-Only Auditor / Restore Token (`masterhrms-db-backup-reader-only`):** Mint a second **Object Read Only** token scoped strictly to `masterhrms-production-backups` for quarterly isolated restore drills so restore jobs cannot overwrite backups.

### 3.3 Negative Isolation Test (Mandatory Immediately After Token Creation)
- [ ] `HeadBucket("masterhrms-production-backups")` with dedicated backup token → MUST return **`200 OK`**.
- [ ] `HeadBucket("masterhrms")` with dedicated backup token → MUST return **`403 AccessDenied`** (proves strict bucket boundary).
- [ ] `ListObjectsV2("masterhrms")` with dedicated backup token → MUST return **`403 AccessDenied`**.

---

## 4. Upload Plan for Encrypted Pre-Migration Backup Artifacts (Task 5 — Awaiting Approval)

Local verified source directory (outside Git, user-only ACL):
`C:\Users\TSV Global Solutions\AppData\Local\MasterHRMS\backups\pre-migration-20261231\`

### 4.1 Deterministic Object Key Layout inside `masterhrms-production-backups`
Prefix: `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/`

| Local Source File | Size (Bytes) | Target Object Key in `masterhrms-production-backups` | Content-Type | Local Expected SHA-256 |
|---|---:|---|---|---|
| `masterhrms_20261231_roles.sql.enc` | `334` | `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/masterhrms_20261231_roles.sql.enc` | `application/octet-stream` | `31cee148c8ebbbaed72535477f135ba3149c47f53d141806d3488df494f88cc5` |
| `masterhrms_20261231_schema.sql.enc` | `823,914` | `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/masterhrms_20261231_schema.sql.enc` | `application/octet-stream` | `d33d53014cd51f50b4bf6844eabcfc911bf4d78d7ac29a7b18437f4a2a838a41` |
| `masterhrms_20261231_data.sql.enc` | `60,896,805` | `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/masterhrms_20261231_data.sql.enc` | `application/octet-stream` | `e0ac2ee5bff7fba4a7559f047b69e6e47196573a1c432b0124141d8b7f25e3d9` |
| `SUPABASE_BACKUP_SHA256SUMS.txt` | `1,275` | `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/SUPABASE_BACKUP_SHA256SUMS.txt` | `text/plain; charset=utf-8` | *(computed & recorded at upload time)* |

### 4.2 Upload Execution Guardrails
- **NEVER upload `.backup_aes256gcm.key` to `masterhrms-production-backups`** (encryption key MUST remain strictly separated from ciphertext).
- Use `@aws-sdk/client-s3` (`PutObjectCommand` with `ChecksumSHA256` base64 header + `Metadata`: `source-project=ofzbhbcnizyegroggkxl`, `pg-version=17.11`, `cipher=aes-256-gcm`, `key-fingerprint=6e6dce7ea356ff6c`, `plain-sha256=<hex>`).
- For `masterhrms_20261231_data.sql.enc` (`58.08 MB`, well under S3/R2's `5 GB` single-PUT limit), use a **single atomic `PutObjectCommand`** so both R2 server-side SHA-256 checksum validation and single-part MD5 ETag apply cleanly.

---

## 5. Remote SHA-256 Verification Plan (Task 6)

Never rely on HTTP 200 or ETag alone. After uploading all 4 files, the verification script will execute three independent checks for every object:

1. **`HeadObjectCommand` Metadata & Size Parity:** Verify `ContentLength === localBytes` and `Metadata["key-fingerprint"] === "6e6dce7ea356ff6c"` and `ChecksumSHA256` matches local base64 SHA-256.
2. **Full Streaming `GetObjectCommand` Download Re-Hash:** Stream every uploaded object back from `masterhrms-production-backups` directly into `crypto.createHash("sha256")` (in memory, no plaintext written to disk) and assert **`remoteDownloadedSha256 === localSha256 === SUPABASE_BACKUP_SHA256SUMS.txt`** for all 4 files.
3. **End-to-End Remote Decrypt Spot-Check:** Stream-decrypt `masterhrms_20261231_roles.sql.enc` and `masterhrms_20261231_schema.sql.enc` from R2 using the separate local `.backup_aes256gcm.key` and verify decrypted SHA-256 matches the plaintext reference hashes (`25873cec...` and `11a13258...`).
4. Only after checks 1–3 pass `100%` (plus key escrow confirmation in Section 6) can `P2-SA12-003 / REM-04` advance to `VERIFIED` (for pre-migration logical off-site backup readiness; Supabase Pro PITR remains tracked clearly if not upgraded).

---

## 6. Independent Encryption-Key Escrow Plan (Task 7)

Encrypted database dumps are permanently unrecoverable without their decryption keys, and restored database rows (`employees.*_enc`, `settings` secrets, encrypted files, OAuth tokens) are unrecoverable without the production application keys. **Escrow ALL of the following in an independent enterprise vault (e.g., 1Password / Bitwarden Enterprise / AWS Secrets Manager / GCP Secret Manager) — NEVER in Git and NEVER inside `masterhrms-production-backups`:**

| Secret / Key Item | Where It Currently Lives | What It Protects | Escrow Priority |
|---|---|---|---|
| **Backup Archive AES-256-GCM Key** (`.backup_aes256gcm.key`, fingerprint `6e6dce7ea356ff6c`) | `%LOCALAPPDATA%\MasterHRMS\backups\pre-migration-20261231\.backup_aes256gcm.key` | Decrypts `roles.sql.enc`, `schema.sql.enc`, `data.sql.enc` | **P0 — Immediate** |
| **`PII_ENCRYPTION_KEY`** (+ future `PII_ENCRYPTION_KEY_PREVIOUS`, `PII_BLIND_INDEX_KEY`) | `server/.env` & backend prod host | Decrypts `5` employees' `pan_enc`, `aadhaar_enc`, `bank_account_enc` (`FIX-017`) | **P0 — Immediate** |
| **`JWT_SECRET`** | Vercel Production (`sensitive`) & `server/.env` | Session tokens + legacy derivation fallback for settings/email/storage keys | **P0 — Immediate** |
| **`SETTINGS_ENCRYPTION_KEY`** | Vercel Production (`sensitive`) | Decrypts `is_secret = true` rows in `public.settings` (SMTP, Razorpay, R2, etc.) | **P0 — Immediate** |
| **`STORAGE_ENCRYPTION_KEY`** | Vercel Production (`sensitive`) | Decrypts AES-256-GCM encrypted files saved via `StorageFactory` | **P0 — Immediate** |
| **`EMAIL_CRYPTO_SECRET`** | Vercel Production (`sensitive`) | Decrypts user personal mailbox SMTP/IMAP credentials | **P1 — High** |
| **`CONNECTOR_ENCRYPTION_KEY`** | Vercel Production (`sensitive`) | Decrypts external OAuth connector credentials | **P1 — High** |
| **`AI_ENCRYPTION_KEY`** | Vercel Production (`sensitive`) | Decrypts AI provider API credentials | **P1 — High** |
| **`FILE_SIGNING_SECRET`** | Vercel Production (`sensitive`) | HMAC file URL signature verification | **P1 — High** |
| **`VAPID_PRIVATE_KEY`** | Vercel Production (`sensitive`) | Web Push subscription continuity across restores | **P2 — Medium** |

> **Escrow Rule (Split-Knowledge / Two-Vault Rule):** Store the `.enc` SQL backups in Cloudflare R2 (`masterhrms-production-backups`), store the decryption keys in a **completely separate** password manager/KMS with MFA + recovery kit, and test decrypting one archive using the key retrieved from the vault before deleting any local staging files.

---

## 7. Separate Media & File Storage Backup Plan (Task 8)

Our read-only DB audit proved that application file binaries are **NOT** inside PostgreSQL or Supabase Storage (`storage.buckets = 0`, `storage.objects = 0`):

| Media Store | Live Audited Footprint | Backup Target Prefix / Strategy |
|---|---|---|
| **Production Host Local Uploads (`server/uploads/`)** | `368` rows in `public.media_files` (`storage_disk = 'LOCAL'`, `108,538,284` B = `103.5 MB` metadata; local dev workspace `server/uploads/` only holds `2` files / `140` B, meaning real binary files live on the production application host!) | Create a read-only tarball of the production host's `server/uploads/` volume, encrypt with AES-256-GCM, compute SHA-256, and upload to `masterhrms-production-backups` under `media/local-uploads/2026-12-31/server-uploads.tar.gz.enc` (with its own manifest). |
| **Master R2 Media Bucket (`masterhrms`)** | Existing application bucket (`APAC`, private). Must remain untouched. | Once R2 credentials for the media account are verified on the backup host, run read-only `rclone copy` (or S3 sync) from `masterhrms` into a dedicated `media/r2-masterhrms/YYYY-MM-DD/` snapshot prefix (or a separate secondary account/AWS S3 Glacier IR replica) — **never `rclone sync --delete` without retention guard**. |
| **Per-Tenant R2 Buckets (`5` assigned)** | `masterhrms-apexnova-demo`, `masterhrms-default-tenant`, `masterhrms-gokul-manufacturings-private-limited`, `masterhrms-kovai-textails`, `masterhrms-preced` (all currently `assigned_pending_credentials` in DB) | Once tenant R2 buckets are actively populated, enumerate buckets via read-only inventory and mirror each tenant bucket into `media/r2-tenants/<bucket-name>/YYYY-MM-DD/` using a read-only source token + backup-only write token. |
| **External Cloud Connections** | `1` connected Google Drive link (`public.external_storage_connections`) | External user-owned Drive files are linked by reference; OAuth tokens are backed up inside `public.external_storage_connections` (protected by `CONNECTOR_ENCRYPTION_KEY`). |

---

## 8. Retention, Immutability & Disaster Recovery Recommendations (Task 9)

### 8.1 Retention & Lifecycle Policy on `masterhrms-production-backups`
Configure R2 **Object Lifecycle Rules** directly on `masterhrms-production-backups`:
- **Pre-Migration Snapshots (`supabase/*/pre-migration/*`):** Retain **365 days** minimum (compliance & rollback audit trail).
- **Automated Daily Logical Backups (`supabase/*/daily/*`):** Retain **30 days**.
- **Weekly Rollups (`supabase/*/weekly/*`):** Retain **90 days**.
- **Monthly Rollups (`supabase/*/monthly/*`):** Retain **365 days** (Indian statutory payroll/tax audit support).
- **Delete-Protection / Immutability:**
  - Use a **Create/Write-Only** operational schedule where daily backup jobs use unique date-stamped keys (never overwriting prior days).
  - If upgrading to enterprise compliance, replicate monthly snapshots to an AWS S3 Object Lock (`COMPLIANCE` or `GOVERNANCE` mode) vault in a **second cloud provider** (eliminates single-vendor Cloudflare account compromise risk).

### 8.2 RPO / RTO & Supabase Pro PITR Pairing
| Recovery Layer | RPO (Max Data Loss) | RTO (Restore Time) | Cost / Readiness |
|---|---|---|---|
| **Daily Encrypted Logical Backup → R2 (`masterhrms-production-backups`)** | Up to `24 hours` (plus `0` for on-demand pre-migration snapshots!) | `~15–30 min` (proven `11 s` isolated restore for `105 MB`!) | Near-zero (`< \$0.05/mo` on Cloudflare R2 for `< 5 GB`) |
| **Supabase Pro + PITR Add-on (`REM-04` full target)** | `~1–2 minutes` (continuous WAL archiving) | `~5–15 min` (in-place or cloned PITR branch) | Requires Supabase Pro plan upgrade + PITR add-on (separate billing approval) |

### 8.3 Mandatory Recovery Drill Cadence
- **Before EVERY Production Migration:** Run pre-migration dump → encrypt → upload to `masterhrms-production-backups` → verify remote SHA-256 → verify isolated PG 17 restore.
- **Quarterly Automated Restore Drill:** Pull latest `.enc` backup from `masterhrms-production-backups` using the **read-only** token, decrypt using the escrowed key, restore into a disposable Docker PG 17 container, run the `431`-table row/index/constraint parity check + Prisma & PII decryption smoke test, and record a dated drill report.

---

## 9. Explicit Approval Gate — Stop Before Any Resource Creation

**No Cloudflare buckets, API tokens, uploads, environment changes, or migrations have been executed.**

Please review this audit and confirm explicitly how you would like to proceed:
1. **Approve Bucket & Token Creation:** Confirm you will create private bucket `masterhrms-production-backups` (`APAC`, no public URL) and mint a dedicated **Object Read & Write** R2 API token scoped **only** to `masterhrms-production-backups` in Cloudflare Account `6ee2405f8bca6108f0ce4f9d57058214`.
2. **Approve Encrypted Off-Site Upload & Remote Verification:** Once the bucket-scoped token is supplied securely (via environment variables — never pasted into chat/Git), approve running the upload + streaming remote SHA-256 verification for the 3 AES-256-GCM `.enc` files and `SUPABASE_BACKUP_SHA256SUMS.txt`.
3. **Confirm Key Escrow & Media Backup Scope:** Confirm independent escrow of `.backup_aes256gcm.key` + production env keys, and whether live production `server/uploads/` should also be archived into `masterhrms-production-backups`.
