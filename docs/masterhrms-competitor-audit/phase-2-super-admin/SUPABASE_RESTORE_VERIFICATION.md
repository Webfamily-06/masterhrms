# MASTERHRMS — ISOLATED RESTORE & PARITY VERIFICATION REPORT

**Date:** 31 December 2026 (`2026-12-31T05:38:54Z`)  
**Gate Reference:** `P2-SA12-003` / `REM-04` (Task 3 — Isolated Disposable Restore)  
**Overall Task 3 Status:** **PASS (100% Application Schema, Data, Index, Constraint, Function, Trigger, Prisma & PII Decryption Parity Verified on Isolated Disposable PostgreSQL 17.11 Container)**

---

## 1. Isolated Restore Target Verification (Zero Production Touch)

| Attribute | Verified Value |
|---|---|
| **Restore Target** | Disposable local Docker container `masterhrms-restore-verify-20261231` |
| **Network Binding** | Strictly `127.0.0.1:54399` (ephemeral local password) |
| **Docker Image** | `postgres:17` |
| **Restored Engine Version** | **`PostgreSQL 17.11 (Debian 17.11-1.pgdg13+2) on x86_64-pc-linux-gnu`** *(exact major+minor version match `17.11` with production Supabase!)* |
| **Production Database Impact** | **ZERO** — container was destroyed (`docker rm -f`) immediately after verification |
| **Input Source Used** | **AES-256-GCM encrypted `.enc` artifacts** decrypted into a temporary verify directory (`3/3` decrypted SHA-256 checksums verified `100%` match before restore!) |

---

## 2. Step-by-Step Restore Execution & Unfiltered Error Log

### 2.1 Pre-Restore Role & Extension Bootstrap
Created standard Supabase non-login compatibility roles (`anon`, `authenticated`, `service_role`, `supabase_admin`, `authenticator`, `dashboard_user`, `supabase_auth_admin`, `supabase_storage_admin`, `supabase_read_only_user`, `supabase_privileged_role`, etc.) plus `extensions` schema and standard extensions (`uuid-ossp`, `pgcrypto`, `pg_stat_statements`) on the disposable container (`exitCode: 0`, `131 ms`).

### 2.2 Restore Execution Results

| Step | Artifact Restored | Exit Code | Duration | Error Lines Observed |
|---|---|---:|---:|---:|
| 1 | `masterhrms_20261231_roles.sql` (decrypted from `.enc`) | **`0`** | `126 ms` | **`0`** |
| 2 | `masterhrms_20261231_schema.sql` (decrypted from `.enc`) | **`0`** | `2,971 ms` | **`4`** *(non-fatal Supabase-proprietary extensions/publication — see Section 2.3)* |
| 3 | `masterhrms_20261231_data.sql` (decrypted from `.enc`) | **`0`** | `1,207 ms` | **`0`** |

### 2.3 Complete Unfiltered List of Every Error Observed (Zero Errors Hidden)
All 4 error lines occurred exclusively on Supabase-proprietary extensions/publications not bundled inside vanilla Debian `postgres:17`, and none affect any of the `431` `public` application tables or live application functionality:

1. `ERROR:  extension "pg_cron" is not available` — Verified `0` rows in production `cron.job` (MasterHRMS runs scheduling in Node.js `public.system_cron_jobs`).
2. `ERROR:  extension "pgmq" is not available` — Unused by `public` schema.
3. `ERROR:  extension "supabase_vault" is not available` — Verified `0` rows in production `vault.secrets`.
4. `ERROR:  publication "supabase_realtime" does not exist` — Supabase Realtime internal publication (MasterHRMS realtime runs via Socket.IO + Pusher; if restoring into a fresh Supabase project, this publication already exists natively).

**Application Table/Index/Constraint/Function/Trigger/Data Errors:** **`0`** (including clean resolution of the `employees`, `okr_objectives`, `chart_of_accounts`, and `media_files` circular foreign keys via `SET session_replication_role = replica;`).

---

## 3. Source vs. Restored Database Inventory Parity

Full table-by-table diff across all `431` public tables is recorded in `SUPABASE_BACKUP_INVENTORY.csv`.

| Inventory Dimension | Source Production (`ofzbhbcnizyegroggkxl`) | Restored Isolated PG 17.11 (`127.0.0.1:54399`) | Parity Verdict |
|---|---:|---:|---|
| **Public Tables** | **`431`** | **`431`** (`0` missing, `0` extra) | **100% MATCH** |
| **Total Exact Rows (`COUNT(*)` across all 431 tables)** | **`42,264`** | **`42,264`** (`0` table row mismatches) | **100% MATCH** |
| **Public Indexes** | **`1,345`** | **`1,345`** (`0` table index mismatches) | **100% MATCH** |
| **Public Constraints (Total)** | **`1,137`** | **`1,137`** (`0` table constraint mismatches) | **100% MATCH** |
| — Primary Keys (`PK`) | `431` | `431` | **100% MATCH** |
| — Foreign Keys (`FK`) | `633` | `633` | **100% MATCH** |
| — Unique Constraints (`UNIQUE`) | `43` | `43` | **100% MATCH** |
| — Check Constraints (`CHECK`) | `30` | `30` | **100% MATCH** |
| **Public Sequences** | `0` | `0` | **100% MATCH** |
| **Custom Enums** | **`9`** | **`9`** (`AppRole`, `AttendanceStatus`, `CommerceFulfillmentStatus`, `CommerceOrderStatus`, `EmployeeStatus`, `EmploymentType`, `LeaveStatus`, `PayrollStatus`, `SettingScope`) | **100% MATCH** |
| **Public PL/pgSQL Functions** | **`2`** | **`2`** (`fn_guard_employee_kra_weightage_cap`, `fn_validate_employee_kra_weightage_sum`) | **100% MATCH** |
| **Public Triggers** | **`1`** | **`1`** (`trg_employee_kra_assignments_weightage_cap`) | **100% MATCH** |

---

## 4. MasterHRMS Application & Prisma Connectivity Smoke Tests

Executed `@prisma/client` directly against `postgresql://postgres:<ephemeral>@127.0.0.1:54399/postgres` (strictly isolated localhost container — verified `connectedToIsolatedLocalhostOnly: true`):

| Smoke Test | Result | Verified Output |
|---|---|---|
| Raw connectivity (`SELECT 1`) | **PASS** | `ok = 1` on `127.0.0.1:54399` |
| `prisma.tenant.count()` | **PASS** | `5` (matches prod `5`) |
| `prisma.user.count()` | **PASS** | `706` (matches prod `706`) |
| `prisma.employee.count()` | **PASS** | `41` (matches prod `41`) |
| `prisma.payrollRun.count()` | **PASS** | `3` (matches prod `3`) |
| `prisma.auditLog.count()` | **PASS** | `1,134` (matches prod `1,134`) |
| `prisma.settingAudit.count()` | **PASS** | `2,265` (matches prod `2,265`) |
| `prisma.mediaFile.count()` | **PASS** | `368` (matches prod `368`) |
| `prisma.systemCronJob.count()` | **PASS** | `1,632` (matches prod `1,632`) |
| `prisma.userRole.count()` | **PASS** | `249` (matches prod `249`) |
| `prisma.permission.count()` | **PASS** | `631` (matches prod `631`) |
| `prisma.setting.count()` | **PASS** | `996` (matches prod `996`) |
| `prisma.cmsPage.count()` | **PASS** | `76` (matches prod `76`) |
| **Encrypted Employee PII Envelope Decryption (`PII_ENCRYPTION_KEY`)** | **PASS** | **`5 / 5`** encrypted employees · **`5 / 5`** encrypted PII fields (`pan_enc` / `aadhaar_enc` / `bank_account_enc`) decrypted cleanly via canonical `masterhrms:pii:enc:v1` AES-256-GCM key derivation (zero plaintext PII or keys logged) |
| **KRA PL/pgSQL Functions Present** | **PASS** | `fn_guard_employee_kra_weightage_cap`, `fn_validate_employee_kra_weightage_sum` |

---

## 5. Gate Reconciliation Decision (`P2-SA12-003 / REM-04`)

| Required Verification Gate Criteria | Status | Evidence |
|---|---|---|
| 1. Official Supabase CLI backup completed (roles, schema, data) | **PASS** | `SUPABASE_BACKUP_EXECUTION_REPORT.md` (3/3 `exit 0`) |
| 2. Encrypted backup artifacts & SHA-256 checksums generated | **PASS (Local)** | `SUPABASE_BACKUP_SHA256SUMS.txt` (AES-256-GCM, 3/3 round-trip match) |
| 3. **Off-site encrypted copy uploaded & remote integrity verified** | **BLOCKED** | No approved private off-site backup bucket/credentials configured |
| 4. Isolated disposable PostgreSQL 17.11 restore succeeds | **PASS** | `431/431` tables, `42,264/42,264` exact rows, `1,345/1,345` indexes, `1,137/1,137` constraints |
| 5. Data & MasterHRMS application smoke tests pass | **PASS** | 12 Prisma model counts + `5/5` PII envelope decryption PASS |
| 6. Supplementary resources accounted for & protected | **PARTIAL / ACTION REQUIRED** | Supabase Auth (`0`), Storage (`0`), Edge Functions (`0`), Vault (`0`), `pg_cron` (`0`) verified empty; **separate escrow required for production env encryption keys + production `server/uploads/` & Cloudflare R2 buckets** |

**VERDICT FOR `P2-SA12-003 / REM-04`:** **REMAINS `EXTERNAL_DEPENDENCY` (NOT MARKED `VERIFIED`)** until the encrypted `.enc` artifacts + `SUPABASE_BACKUP_SHA256SUMS.txt` are uploaded to an explicitly approved private off-site backup vault with verified remote checksum parity, encryption keys are escrowed separately, and Supabase PITR / Pro plan readiness is approved.
