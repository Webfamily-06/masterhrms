# MasterHRMS — Phase 0 to Phase 6 Database Migration Execution Report

**Execution Date:** 2026-12-31 (`2026-12-31T11:35:09Z` – `2026-12-31T11:35:23Z`)  
**Target Database:** Supabase PostgreSQL `17.11` (`masterhrms` / `ofzbhbcnizyegroggkxl`, `ap-south-1`, `105 MB`)  
**Gate Closed:** **`DEP-002` → `VERIFIED_COMPLETED`**  
**Overall Phase 0–6 Status:** **PARTIALLY COMPLETED** *(all approved Phase 0–6 DB migrations verified complete; 4 external owner/vendor gates `DEP-001`, `DEP-003`, `DEP-004`, `DEP-005` remain open)*

---

## 1. Authorized Migration Execution Matrix

| Migration / Scope | File | Pre-Execution Live State | Action Taken | Final Status | Verified Objects |
|---|---|---|---|---|---|
| `FIX-025` | `20261229010000_fix025_org_entities_payroll_position_links` | `31/31` present | **Skipped (no duplicate DDL)** | `ALREADY_APPLIED_VERIFIED` | 5 tables, 5 cols, 12 FKs, 9 indexes |
| `FIX-028` | `20261229020000_fix028_statutory_bonus_act_persistence` | `24/24` present | **Skipped (no duplicate DDL)** | `ALREADY_APPLIED_VERIFIED` | 3 tables, 14 constraints, 7 indexes |
| `FIX-031` | `20261229030000_fix031_cron_locks_history_scheduled_reports` | `19/19` present | **Skipped (no duplicate DDL)** | `ALREADY_APPLIED_VERIFIED` | 3 tables, 10 constraints, 6 indexes |
| `FIX-039` | `20261229040000_fix039_employee_education_experience` | `13/13` present | **Skipped (no duplicate DDL)** | `ALREADY_APPLIED_VERIFIED` | 2 tables, 7 constraints, 4 indexes |
| `FIX-053` | `20261229050000_fix053_shift_rotation_canonical_working_days` | `24/24` present + backfill `1/1` & `2/2` | **Skipped (no duplicate DDL)** | `ALREADY_APPLIED_VERIFIED` | 2 tables, 3 cols, 14 constraints, 5 indexes |
| `FIX-058` | `20261229060000_fix058_kra_definitions_assignments_peer_approval` | `32/32` present | **Skipped (no duplicate DDL)** | `ALREADY_APPLIED_VERIFIED` | 2 tables, 6 cols, 15 constraints, 6 indexes, 2 fns, 1 trigger |
| `FIX-062` | `20261229070000_fix062_resignation_multistage_notice_rehire` | `32/32` present | **Skipped (no duplicate DDL)** | `ALREADY_APPLIED_VERIFIED` | 19 cols, 8 constraints, 5 indexes |
| `AUDIT-005` | `staged_p1_audit005_immutability_trigger.sql` | `1/3` present (0 audit triggers) | **EXECUTED (additive DDL only)** | `EXECUTED_AND_VERIFIED` | `public.prevent_audit_log_mutation()` + `trg_audit_logs_immutable` (`enabled=O`) |

*(Target 1 total: `175/175` objects verified present in live DB. `FIX-012` `ctc_annual`, `FIX-017` `13` `*_enc`/`*_bidx` cols, and `FIX-054` `attendance_policies` enforcement cols also verified present.)*

---

## 2. Out-of-Scope / Unapproved Items (NOT Executed)

| Item | Reason Excluded |
|---|---|
| `staged_fix066_multi_role_proposal.sql` | Optional multi-role junction upgrade — not approved in this execution scope (`user_role_assignments_user_id_tenant_id_key` remains intact). |
| `staged_wave1_fix017_drop_plaintext_after_verification.sql` | Destructive column-drop template — explicitly forbidden and gated behind `DEP-003` key rotation. |
| **33 non-HRMS models in `schema.prisma`** (`464` models vs `431` live tables) | Retail POS v2 (`stores`, `product_variants`, `gift_cards`, `sales_quotations`, etc.), Calendar Booking (`booking_types`, `booking_appointments`, `tenant_usages`), and Stage 3 (`idempotency_keys`, `tenant_sequences`) — outside the authorized Phase 0–6 `FIX-025..062` + `AUDIT-005` scope. Disclosed honestly; zero unapproved DDL executed. |

---

## 3. Pre-Migration Backup & Recovery Verification

- **Note on Backup Method:** Docker Desktop Linux engine was stopped during this session (`DOCKER_INFO_EXIT=1`) and `supabase`/`pg_dump` are not installed natively in PATH. Rather than starting Docker or skipping backup protection, a **dual-layer backup verification** was completed BEFORE executing `AUDIT-005`:
  1. **Same-Day Full-Database Off-Site R2 + Local Backup (Re-Verified):**
     - Source: `C:\Users\TSV Global Solutions\AppData\Local\MasterHRMS\backups\pre-migration-20261231` (captured `2026-12-31T05:37:03Z`, off-site in private Cloudflare R2 `masterhrms-production-backups/supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/`, isolated PG `17.11` restore verified `431/431` tables / `42,264/42,264` rows / `5/5` PII decrypt).
     - Key fingerprint prefix: `6e6dce7ea356ff6c` (32-byte key stored strictly outside Git; never printed).
     - `masterhrms_20261231_roles.sql.enc`: `334 B` | SHA-256 `31cee148c8ebbbaed72535477f135ba3149c47f53d141806d3488df494f88cc5` | **Decrypt OK** (`297 B`).
     - `masterhrms_20261231_schema.sql.enc`: `823,914 B` | SHA-256 `d33d53014cd51f50b4bf6844eabcfc911bf4d78d7ac29a7b18437f4a2a838a41` | **Decrypt OK** (`823,877 B`).
     - `masterhrms_20261231_data.sql.enc`: `60,896,805 B` | SHA-256 `e0ac2ee5bff7fba4a7559f047b69e6e47196573a1c432b0124141d8b7f25e3d9` | **Decrypt OK** (`60,896,768 B`).
  2. **Fresh Pre-DDL Encrypted Target & Catalog Snapshot (`audit_logs` + catalogs):**
     - Directory: `C:\Users\TSV Global Solutions\AppData\Local\MasterHRMS\backups\pre-audit005-20261231` (NTFS ACL locked to current user only).
     - Artifact: `masterhrms_20261231_pre_audit005_audit_logs_and_catalog.json.enc` (`786,991 B` enc / `786,954 B` plain, captured `2026-12-31T11:35:09.905Z`, `431` tables + all `1,136` `public.audit_logs` rows).
     - Encrypted SHA-256: `d7b04c7a46bce8cc43a4829e0ed361818d0f295478286bf0b07bc17f61d3fad9` | **Decrypt round-trip: PASS**.

---

## 4. Before / After Schema & Behavioral Verification (`AUDIT-005`)

- **Pre-DDL Orphan Check:** `0` orphan `tenant_id` rows in `public.audit_logs`; existing FK `audit_logs_tenant_id_fkey` verified present.
- **Execution Window:** `startedAt = 2026-12-31T11:35:22.896Z` → `appliedAt = 2026-12-31T11:35:23.776Z` (inside single transaction with `SET LOCAL lock_timeout = '5s'`, `SET LOCAL statement_timeout = '30s'`).

| Metric | BEFORE | AFTER | Parity |
|---|---:|---:|---|
| Public Base Tables | `431` | `431` | Exact match |
| `public.tenants` rows | `5` | `5` | Exact match |
| `public.employees` rows | `41` | `41` | Exact match |
| `public.audit_logs` rows | `1,136` | `1,136` | Exact match |
| `public.prevent_audit_log_mutation()` | Absent | Present | Added |
| `trg_audit_logs_immutable` (`BEFORE DELETE OR UPDATE`) | Absent | Present (`enabled='O'`) | Added |

- **Rolled-Back Live Behavioral Proof (`BEGIN ... ROLLBACK`, 0 persisted test rows):**
  - `INSERT` into `public.audit_logs`: **`true` (allowed)**
  - `UPDATE` on `public.audit_logs`: **blocked (`SQLSTATE 42501`)** — `AUDIT_LOG_IMMUTABLE: UPDATE is forbidden on public.audit_logs (append-only)`
  - `DELETE` on `public.audit_logs`: **blocked (`SQLSTATE 42501`)** — `AUDIT_LOG_IMMUTABLE: DELETE is forbidden on public.audit_logs (append-only)`
- **Rollback SQL Reference (maintenance window only):**
  ```sql
  DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
  DROP FUNCTION IF EXISTS public.prevent_audit_log_mutation();
  ```

---

## 5. Migration History Evidence

- **`_prisma_migrations` Table:** **Does NOT exist** in the live Supabase database (schema history has been managed via direct/additive SQL execution rather than `prisma migrate deploy`). We intentionally did NOT fabricate a `_prisma_migrations` baseline table in production without separate approval; this report + `DEP002_STAGED_MIGRATIONS_DBA_RUNBOOK.md` serve as the authoritative execution record.

---

## 6. Prisma Validation & Regression Test Results

- `npx prisma validate`: **exit `0`** (`The schema at prisma\schema.prisma is valid`).
- **Targeted Server Vitest (`7/7` files, `88/88` tests passed):**
  - `phase1-module6-audit-logs.test.ts` (`17/17`)
  - `audit-security-remediation.test.ts` (`13/13`)
  - `phase2-sa10-audit-monitoring.test.ts` (`1/1`)
  - `phase5-dep-readiness.test.ts` (`11/11`)
  - `phase5-manager-portal-security-api.test.ts` (`12/12`)
  - `phase6-employee-ess-api.test.ts` (`17/17`)
  - `phase0-hr-flows.test.ts` (`17/17`)

---

## 7. Updated `DEP-001` to `DEP-005` Status

| Gate ID | Category | Status | Summary |
|---|---|---|---|
| **`DEP-002`** | **Database DDL & Audit Immutability** | **`VERIFIED_COMPLETED`** | **7/7 Target 1 migrations verified `175/175` already applied; `AUDIT-005` immutability trigger executed & verified (`42501`).** |
| `DEP-001` | External — Backup / Escrow / Media / PITR | `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` | R2 token rotation, physical key escrow retrieval, `server/uploads/` archive (368 files / ~108.5 MB), Supabase Pro/PITR decision still pending. |
| `DEP-003` | External — Upstash Redis & PII Key Rotation | `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` | External Upstash Redis REST creds & approved `FIX-017` `PII_KEY_VERSION=2` rotation still pending. |
| `DEP-004` | External — Expo EAS Push Binding | `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` | Real `extra.eas.projectId` (`eas init`) & FCM/APNs credentials still pending. |
| `DEP-005` | External — Vendors & Legal Sign-Off | `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` | `@node-saml/node-saml`, CCA Aadhaar eSign ESP, ISO 30107-3 PAD provider, and DPDP legal sign-off still pending. |
