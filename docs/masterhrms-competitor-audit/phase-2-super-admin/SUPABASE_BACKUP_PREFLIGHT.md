# MASTERHRMS — SUPABASE BACKUP PREFLIGHT & ENVIRONMENT AUDIT

**Date:** 31 December 2026  
**Gate Reference:** `P2-SA12-003` / `REM-04` (Pre-Migration Backup & Restore Verification)  
**Target Environment:** Supabase Production Project `masterhrms` (`ofzbhbcnizyegroggkxl`)  
**Safety Mode:** Strictly Read-Only Preflight — Zero Production DDL, Zero Migrations, Zero Credentials Logged

---

## 1. Verified Supabase Project & Subscription Plan

Verified directly via official Supabase Management API (`list_projects`, `get_organization`) and live read-only SQL (`SELECT version(), pg_database_size(...)`):

| Attribute | Verified Value | Match vs. Expected |
|---|---|---|
| **Supabase Project Name** | `masterhrms` | Exact Match |
| **Project Ref / ID** | `ofzbhbcnizyegroggkxl` | Exact Match |
| **Organization ID / Name** | `lihlcatliqewxkeqwgti` (`masterhrms`) | Verified |
| **Region** | `ap-south-1` | Exact Match |
| **Health Status** | `ACTIVE_HEALTHY` | Verified |
| **Subscription Plan / Tier** | **`free` (`tier_free`)** | Confirmed (NO automated PITR; NO Supabase managed daily backups) |
| **PostgreSQL Version** | **`PostgreSQL 17.11 on aarch64-unknown-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit`** (`17.11.0.002`, `ga`) | Exact Match |
| **Database Name** | `postgres` | Verified |
| **Total Database Size** | **`109,975,219` bytes (`105 MB`)** | Confirmed (~103.5–105 MB) |
| **Local `.env` & `server/.env` Target Parity** | Both resolve to `aws-0-ap-south-1.pooler.supabase.com` with project ref `ofzbhbcnizyegroggkxl` (`DATABASE_URL` port `6543` transaction pooler; `DIRECT_URL` port `5432` session pooler) | Confirmed (Credentials scrubbed — never printed) |

---

## 2. Schema, Object & Application Data Inventory

### 2.1 Database Schemas Breakdown

| Schema | Tables | Views | MatViews | Sequences | Indexes | Purpose |
|---|---:|---:|---:|---:|---:|---|
| **`public`** | **`431`** | `0` | `0` | `0` | **`1,345`** | **Authoritative MasterHRMS application schema** |
| `auth` | `27` | `0` | `0` | `1` | `112` | Supabase managed Auth (`0` users, `0` identities) |
| `storage` | `10` | `0` | `0` | `0` | `27` | Supabase managed Storage (`0` buckets, `0` objects) |
| `cron` | `2` | `0` | `0` | `2` | `3` | `pg_cron` metadata (`0` scheduled jobs) |
| `realtime` | `3` | `0` | `0` | `1` | `4` | Supabase Realtime internal |
| `supabase_migrations` | `1` | `0` | `0` | `0` | `2` | Applied Supabase migration ledger (`7` entries: `fix025`–`fix062` applied 2026-12-29) |
| `vault` | `1` | `1` | `0` | `0` | `2` | Supabase Vault (`0` secrets) |
| `extensions` | `0` | `2` | `0` | `0` | `0` | Extension views (`pg_stat_statements`) |

> **Table Count Delta Note (`431` vs `419`):** Live read-only inspection confirmed **`431`** tables in `public` (compared with the earlier pre-Target-1 count of `419`). The `+12` tables correspond to the `7` Target 1 migrations recorded in `supabase_migrations.schema_migrations` (`fix025_org_entities_payroll_position_links` through `fix062_resignation_multistage_notice_rehire`). Note also that `public._prisma_migrations` does not exist on this database.

### 2.2 Public Schema Structural Dependencies

- **Constraints (`1,137` total):** `431` Primary Keys, `633` Foreign Keys, `43` Unique Constraints, `30` Check Constraints.
- **Custom Enums (`9`):** `AppRole`, `AttendanceStatus`, `CommerceFulfillmentStatus`, `CommerceOrderStatus`, `EmployeeStatus`, `EmploymentType`, `LeaveStatus`, `PayrollStatus`, `SettingScope`.
- **Public Functions (`2`):**
  1. `public.fn_guard_employee_kra_weightage_cap()`
  2. `public.fn_validate_employee_kra_weightage_sum(p_tenant_id varchar, p_cycle_id varchar, p_employee_id varchar)`
- **Public Triggers (`1`):** `trg_employee_kra_assignments_weightage_cap` on `public.employee_kra_assignments`.
- **Public RLS:** `0` tables with RLS enabled; `0` RLS policies in `public`.
- **Custom Cluster Roles:** `supabase_privileged_role` (Supabase-managed non-login role); `0` user-created login roles.

### 2.3 Installed PostgreSQL Extensions (`7`)

| Extension | Version | Schema | Application Impact |
|---|---|---|---|
| `plpgsql` | `1.0` | `pg_catalog` | Required for KRA PL/pgSQL functions & trigger |
| `pgcrypto` | `1.3` | `extensions` | Standard cryptographic helpers |
| `uuid-ossp` | `1.1` | `extensions` | UUID generation |
| `pg_stat_statements` | `1.11` | `extensions` | Query performance monitoring |
| `pg_cron` | `1.6.4` | `pg_catalog` | Installed (currently `0` rows in `cron.job`) |
| `pgmq` | `1.5.1` | `pgmq` | Supabase managed message queue extension |
| `supabase_vault` | `0.3.1` | `vault` | Installed (currently `0` rows in `vault.secrets`) |

### 2.4 Core Application Data Baseline (Exact Live Row Counts)

- **Total Exact Rows Across All `431` Public Tables:** Captured in `SUPABASE_BACKUP_INVENTORY.csv` (`258` non-empty tables; `173` empty tables).
- **Key Domain Counts:**
  - `public.tenants`: **`5`**
  - `public.users`: **`706`**
  - `public.employees`: **`41`** (`5` with encrypted PII columns `pan_enc` / `aadhaar_enc` / `bank_account_enc`)
  - `public.payroll_runs`: **`3`**
  - `public.audit_logs`: **`1,134`**
  - `public.setting_audits`: **`2,265`**
  - `public.media_files`: **`368`** (`367` marked `LOCAL`, `1` marked `local`, totaling `108,538,284` bytes in metadata)
  - `public.system_cron_jobs`: **`1,632`**

---

## 3. Task 4 — Supplementary Supabase & Non-DB Resource Coverage Audit

| Resource Category | Live Verified Usage | Included in Logical DB Dump? | Separate Backup / Protection Requirement |
|---|---|---|---|
| **Supabase Auth (`auth.users`, `auth.identities`)** | **`0` users / `0` identities** — MasterHRMS uses custom JWT/bcrypt/2FA auth in `public.users` & `public.device_sessions`. | N/A (`public.users` IS included) | None required for Supabase Auth unless activated in future. |
| **Supabase Storage (`storage.buckets`, `storage.objects`)** | **`0` buckets / `0` objects (`0` bytes)** | N/A | None required for Supabase Storage. |
| **Application File Storage (`media_files` & Cloudflare R2)** | `368` `media_files` records point to `LOCAL` disk (`108.5 MB` metadata; local dev `server/uploads/` has only `2` files / `140` bytes — live production uploads reside on the production host disk or R2); `PLATFORM` `settings` has `storage.provider = "r2"`, private bucket `masterhrms` (`APAC`, `r2_public_url = ""`). | Metadata rows ONLY (`public.media_files`); binary blobs are **EXCLUDED** | **REQUIRED SEPARATE BACKUP:** Snapshot production host `server/uploads/` volume AND Cloudflare R2 bucket `masterhrms` (+ per-tenant R2 buckets `masterhrms-*`) via encrypted off-site sync (`rclone sync` / S3 replication) before migrations or cutovers. |
| **Supabase Edge Functions** | **`0` deployed functions** (`list_edge_functions` returned `[]`). | N/A | None required. |
| **Supabase Vault (`vault.secrets`)** | **`0` secrets** | Excluded | None required. |
| **PostgreSQL `pg_cron` (`cron.job`)** | **`0` cron jobs** (scheduling runs in Node.js via `public.system_cron_jobs`, which IS included in the dump). | App cron table IS included | None required for `pg_cron`. |
| **Application Encryption Keys & Secrets** | Required to decrypt restored PII & DB secrets: `PII_ENCRYPTION_KEY` (5 employees), `JWT_SECRET`, `SETTINGS_ENCRYPTION_KEY` / `ENCRYPTION_KEY` (`public.settings` `is_secret=true` rows incl. R2/SMTP/Razorpay), `EMAIL_CRYPTO_SECRET`, `STORAGE_ENCRYPTION_KEY`, `CONNECTOR_ENCRYPTION_KEY`, `AI_ENCRYPTION_KEY`, `FILE_SIGNING_SECRET`, `DATABASE_URL`, `DIRECT_URL`, plus the backup archive key `.backup_aes256gcm.key`. | **STRICTLY EXCLUDED** (by security design) | **MANDATORY SEPARATE ESCROW:** Export all production hosting secrets (`Vercel` / backend host env vault) + backup AES-256-GCM key into an approved offline/KMS password manager (e.g. 1Password / AWS KMS / GCP Secret Manager / Bitwarden Enterprise) **separately** from the encrypted SQL dump destination. Without these keys, encrypted PII (`pan_enc`, `aadhaar_enc`, `bank_account_enc`) and encrypted `public.settings` rows cannot be decrypted after restore. |

---

## 4. Preflight Tooling & Prerequisite Gate Check

| Prerequisite | Status | Verified Evidence |
|---|---|---|
| Official Supabase CLI | **READY** | `npx -y supabase@3.8.0` (`exit 0`) |
| Local Docker Engine (for `supabase db dump` & isolated PG 17 restore) | **READY** | Docker Desktop `29.10.2` running locally (`public.ecr.aws/supabase/postgres:17.12.0.012` + `postgres:17` available) |
| Secure Local Staging Path Outside Git | **READY** | `C:\Users\TSV Global Solutions\AppData\Local\MasterHRMS\backups\pre-migration-20261231` (NTFS ACL restricted to current user) |
| **Approved Private Off-Site Backup Destination (Task 2 Step 8–9)** | **BLOCKED — REQUIRES EXPLICIT OWNER APPROVAL & CREDENTIALS** | Zero `BACKUP_S3_BUCKET`, `AWS_*`, or `R2_*` off-site backup credentials exist in local `.env` / `server/.env`; no dedicated private off-site backup bucket or destination has been explicitly approved by the project owner (shared application R2 bucket `masterhrms` is NOT an approved independent off-site backup vault). |
