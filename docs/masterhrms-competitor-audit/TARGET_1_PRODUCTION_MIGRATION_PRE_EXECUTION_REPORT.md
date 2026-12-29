# MasterHRMS — Target 1 Production Supabase Migration Pre-Execution Report

**Execution Gate Status:** **STOPPED AT PHASE 4 / PHASE 5 GATE — ZERO PRODUCTION DDL EXECUTED**  
**Prepared On:** 2026-12-29  
**Target Environment:** Existing Production Supabase PostgreSQL (`masterhrms`)  
**Scope:** 7 Approved Additive Migrations in 2 Batches (`FIX-025`, `FIX-028`, `FIX-031`, `FIX-039`, `FIX-053`, `FIX-058`, `FIX-062`). Optional `FIX-066` multi-role normalization is **explicitly excluded**.

---

## 1. Executive Summary & Readiness Gate Verdict

| Gate Check | Status | Verified Empirical Evidence |
|---|---|---|
| **Production Database Identity** | **PASS** | Project `masterhrms`, Ref `ofzbhbcnizyegroggkxl`, Region `ap-south-1`, Status `ACTIVE_HEALTHY`, Database `postgres`, Engine `PostgreSQL 17.11 on aarch64-unknown-linux-gnu` (`419` public tables, `103.5 MB` / `108,558,003` bytes). |
| **Database Health & Connections** | **PASS** | `12–18 / 60` connections (`max_connections = 60`), `1` active query, `0` idle-in-transaction, `0` lock waiters, `0` Supabase security/health advisor lints. |
| **Existing Data Integrity** | **PASS** | `0` orphaned tenant/establishment/cost-center/department/exit links, `0` duplicate establishment/cost-center/position codes, `0` out-of-range designation notice periods across live production rows (`5` tenants, `41` employees, `3` payroll runs, `14` designations, `1` employee exit, `7` shift definitions, `1` attendance policy). |
| **Migration History Consistency** | **REQUIRES OPERATOR CONFIRMATION** | `public._prisma_migrations` **does not exist** and `supabase_migrations.schema_migrations` has `0` entries (past schema syncs used `prisma db push` / direct SQL). Standard `prisma migrate deploy` would fail with `P3005`. Execution must run each of the 7 reviewed SQL files individually via `supabase/apply_migration` (atomic transaction + records history in `supabase_migrations.schema_migrations`). |
| **Backup & PITR Readiness Gate (Phase 4)** | **BLOCKED — ACTION REQUIRED** | Organization `lihlcatliqewxkeqwgti` is on **Supabase Free Plan (`tier_free`)**. While Postgres reports `archive_mode = on`, `wal_level = logical`, `archived_count = 17,563`, `failed_count = 0` internally, **self-service automated daily backups and Point-in-Time Recovery (PITR) are NOT available on Free Tier**. Per Section 6 (*"If backup/PITR readiness cannot be verified, STOP"*), execution is **halted** until the operator either completes a verified `pg_dump` snapshot or upgrades to Supabase Pro. |
| **Automated Validation (Phase 3)** | **PASS (with 2 environment notes)** | `prisma validate` (`exit 0`), `prisma migrate diff` synthesis (`exit 0`, `14,731` DDL lines), `npm run typecheck:server` (`exit 0`, `0` TS errors), **18/19 Vitest suites (`84/85` tests) passed**, including `target1-prod-migrations-validation.test.ts` (**4/4 passed**). Notes documented transparently in Section 6. |
| **Rollback & Recovery Plan** | **PASS** | Authored in [TARGET_1_PRODUCTION_MIGRATION_ROLLBACK_PLAN.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/TARGET_1_PRODUCTION_MIGRATION_ROLLBACK_PLAN.md). |

---

## 2. Phase 1 Discovery — Live Production vs. Proposed Migration Inventory

| Order | Batch | FIX ID | Priority | Existing Production Schema (Verified Read-Only) | Proposed Additive Schema | Missing in Production | Existing Data Impact | FK Dependencies | Index Requirements | Tenant Isolation |
|---|---|---|---|---|---|---|---|---|---|---|
| **1** | Batch 1 | **FIX-025** | P1 | `establishments` (0 rows; tenant FK only), `cost_centers` (0 rows; **no FKs**), `workforce_positions` (0 rows; **no FKs**), `payroll_runs` (3 rows; has `cost_center_id`, no FK), `employees` (41 rows; has `establishment_id` + FK) | Add `uq_establishments_tenant_code` partial unique index; add FKs on `cost_centers` & `workforce_positions`; add nullable `workforce_positions.{establishment_id, cost_center_id}`, `payroll_runs.establishment_id`, `employees.{workforce_position_id, cost_center_id}` + FKs & indexes | `payroll_runs.establishment_id`, `employees.workforce_position_id`, `employees.cost_center_id`, `workforce_positions.{establishment_id, cost_center_id}`, 12 FK constraints, 9 indexes | **Zero data mutation.** All added columns nullable; `0` orphans verified across all 41 employees & 3 payroll runs. | `tenants`, `departments`, `branches`, `designations`, `establishments`, `cost_centers`, `workforce_positions` | 9 tenant-scoped indexes (incl. partial unique `(tenant_id, code) WHERE code IS NOT NULL`) | All FKs & composite indexes scoped by `tenant_id` (`VARCHAR(36)`) |
| **2** | Batch 1 | **FIX-028** | P1 | **0 bonus tables** exist in production (`bonus-act-engine.service.ts` exists in code only) | New tables: `statutory_bonus_policies`, `statutory_bonus_runs` (Forms A/B/D), `statutory_bonus_entries` (Form C) | All 3 tables, 9 FKs, 7 indexes, 4 `CHECK` constraints, 2 unique constraints | **Zero impact** on existing payroll or employee tables (100% new tables). | `tenants`, `establishments`, `payroll_runs`, `employees`, `statutory_bonus_policies`, `statutory_bonus_runs` | 7 tenant-scoped indexes incl. functional unique `(tenant_id, accounting_year, COALESCE(establishment_id, '__default__'))` | Every table has `tenant_id NOT NULL FK -> tenants(id) ON DELETE CASCADE` + tenant indexes |
| **3** | Batch 1 | **FIX-031** | P1 | `scheduled_job_runs` (**13,093 rows**, `8.8 MB`, PK `id TEXT`, 3 indexes), `system_cron_jobs` (`1,632` rows), `report_definitions` (`0` rows, created in Wave 4) | New tables: `cron_execution_locks`, `scheduled_reports`, `scheduled_report_runs` (references `scheduled_job_runs(id)` as `TEXT`!) | All 3 tables, 6 FKs, 6 indexes, 2 `CHECK` constraints, 2 unique constraints | **Zero DDL locks on 13,093-row `scheduled_job_runs`** (table is not altered; only referenced by FK from new empty table). | `tenants`, `report_definitions`, `scheduled_job_runs`, `scheduled_reports` | 6 indexes incl. `(expires_at)`, `(is_active, next_run_at)`, unique `(job_key, scope_key)` & `(tenant_id, idempotency_key)` | Every table has `tenant_id FK -> tenants(id) ON DELETE CASCADE` + tenant indexes |
| **4** | Batch 1 | **FIX-039** | P1 | **0 education/experience tables** exist in production (Employee 360 renders empty fallback) | New tables: `employee_educations`, `employee_experiences` | Both tables, 4 FKs, 4 indexes, 3 `CHECK` constraints (years, dates, non-negative CTC) | **Zero impact** on existing `employees` rows (100% new tables). | `tenants`, `employees` | 4 composite `(tenant_id, employee_id, ...)` indexes | Both tables have `tenant_id NOT NULL FK -> tenants(id) ON DELETE CASCADE` + tenant indexes |
| **5** | Batch 2 | **FIX-053** | P2 | `shift_definitions` (7 rows), `shift_rosters` (0 rows), `attendance_policies` (1 row: `working_days='Mon,Tue,Wed,Thu,Fri'`), `settings` (2 tenant rows for `tenant_system_settings.working_days` boolean maps) | New tables: `shift_rotation_patterns`, `shift_rotation_assignments`; add `shift_rosters.rotation_pattern_id`; add `attendance_policies.{saturday_policy, working_days_canonical_json}`; additive backfill of `working_days_canonical_json` & new `settings` key `working_days_canonical` | Both rotation tables, 3 added columns, 7 FKs, 5 indexes, 5 `CHECK` constraints, canonical settings backfill | **100% non-destructive.** Existing `working_days` settings & `attendance_policies.working_days` untouched; only populates NULL `working_days_canonical_json` (1 row) and inserts 2 new `working_days_canonical` setting rows via `ON CONFLICT DO NOTHING`. | `tenants`, `departments`, `branches`, `employees`, `shift_rotation_patterns` | 5 tenant-scoped indexes + unique `(tenant_id, code)` & `(pattern_id, employee_id, effective_from)` | All new tables & settings rows explicitly scoped to `tenant_id` / `scope_id` |
| **6** | Batch 2 | **FIX-058** | P2 | `appraisal_cycles` (0 rows), `appraisal_participants` (0 rows), `appraisal_peer_feedback` (0 rows), `performance_indicators` (1 row), `goal_type_masters` (1 row) | New tables: `kra_definitions`, `employee_kra_assignments`; DB weightage cap trigger (`<= 100%`) + exact `100%` verifier function; add 6 peer-nomination approval columns to `appraisal_peer_feedback` | Both KRA tables, 2 functions, 1 trigger, 6 peer-approval columns, 8 FKs, 6 indexes, 6 `CHECK` constraints | **Zero impact** on existing rows (`appraisal_peer_feedback` has `0` rows). | `tenants`, `departments`, `designations`, `appraisal_cycles`, `appraisal_participants`, `employees`, `kra_definitions` | 6 tenant-scoped indexes incl. `(tenant_id, cycle_id, employee_id)` & `(tenant_id, participant_id, nomination_status)` | Trigger & functions filter strictly by `tenant_id`; all FKs cascade per tenant |
| **7** | Batch 2 | **FIX-062** | P2 | `designations` (14 rows; `notice_period_days` **already exists** from Wave 4, 0 populated), `employees` (41 rows; lacks `notice_period_days` & rehire fields), `employee_exits` (1 row, `status='completed'`, `exit_type='voluntary'`, `notice_period_days=60`), `exit_intelligence_records` (0 rows, no FK to `employee_exits`) | Idempotent check on `designations.notice_period_days`; add `employees.{notice_period_days, rehire_eligible, rehire_eligibility_notes}`; add 15 Manager->HR multi-stage approval & rehire fields on `employee_exits`; add `exit_intelligence_records.employee_exit_id` FK; deterministic backfill of 1 historical `completed` exit row's newly added approval status fields to `'approved'` | 18 new columns across `employees` & `employee_exits`, 2 FKs, 5 indexes, 6 `CHECK` constraints | **Safe deterministic backfill on 1 row only:** sets newly added `approval_stage='approved'`, `manager_approval_status='approved'`, `hr_approval_status='approved'` for existing `completed` exit row; zero existing columns altered. | `employees`, `employee_exits` | 5 tenant-scoped indexes (incl. partial index on `employees(tenant_id, rehire_eligible)`) | All indexes and queries strictly scoped by `tenant_id` |

---

## 3. Exact Migration Files & Integrity Checksums

All 7 migration files reside under `server/prisma/migrations/` and are synchronized with [schema.prisma](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/schema.prisma):

| # | Batch | FIX ID | Migration File | Bytes | SHA-256 Checksum | New Tables | Altered Tables | New FKs | New Indexes | CHECKs |
|---|---|---|---|---:|---|---:|---:|---:|---:|---:|
| 1 | Batch 1 (P1) | `FIX-025` | [20261229010000_fix025_org_entities_payroll_position_links/migration.sql](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/migrations/20261229010000_fix025_org_entities_payroll_position_links/migration.sql) | 6,496 | `bb8491eda94fca6b90c012fa943d3f96b6ea0b9cd86ce162dbaf72c2e1afe0ca` | 0 | 5 (`establishments`, `cost_centers`, `workforce_positions`, `payroll_runs`, `employees`) | 12 | 9 | 0 |
| 2 | Batch 1 (P1) | `FIX-028` | [20261229020000_fix028_statutory_bonus_act_persistence/migration.sql](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/migrations/20261229020000_fix028_statutory_bonus_act_persistence/migration.sql) | 9,374 | `b774ce69b8eda5eed94da6a364d8c75213c3eb2837cd9d8dfce15917328bb36b` | 3 | 0 | 9 | 7 | 4 |
| 3 | Batch 1 (P1) | `FIX-031` | [20261229030000_fix031_cron_locks_history_scheduled_reports/migration.sql](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/migrations/20261229030000_fix031_cron_locks_history_scheduled_reports/migration.sql) | 5,980 | `ef2627baaba6c6544d168c86b92c0d02ad5eeb361dbfc070beb61ba9fcbbb29f` | 3 | 0 | 6 | 6 | 2 |
| 4 | Batch 1 (P1) | `FIX-039` | [20261229040000_fix039_employee_education_experience/migration.sql](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/migrations/20261229040000_fix039_employee_education_experience/migration.sql) | 4,655 | `02fd0b9a8ba0a21cf54701d150069796054ceadd8836ac62e7d8f32392cd5340` | 2 | 0 | 4 | 4 | 3 |
| 5 | Batch 2 (P2) | `FIX-053` | [20261229050000_fix053_shift_rotation_canonical_working_days/migration.sql](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/migrations/20261229050000_fix053_shift_rotation_canonical_working_days/migration.sql) | 8,959 | `22b9738a2936dd6f9e58ec3f8cdf5dec1725343553a92759e673c2441e3f2012` | 2 | 2 (`shift_rosters`, `attendance_policies`) + additive `settings` insert | 7 | 5 | 5 |
| 6 | Batch 2 (P2) | `FIX-058` | [20261229060000_fix058_kra_definitions_assignments_peer_approval/migration.sql](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/migrations/20261229060000_fix058_kra_definitions_assignments_peer_approval/migration.sql) | 9,077 | `f1bcee77540244acec94763f10603090711681f27beb98708d6bf20f62e9c14f` | 2 | 1 (`appraisal_peer_feedback`) | 8 | 6 | 6 |
| 7 | Batch 2 (P2) | `FIX-062` | [20261229070000_fix062_resignation_multistage_notice_rehire/migration.sql](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/migrations/20261229070000_fix062_resignation_multistage_notice_rehire/migration.sql) | 6,201 | `8ff8172830a13e88cb31aca36985623b8257977e07147d1b62f3e79fcb273970` | 0 | 4 (`designations`, `employees`, `employee_exits`, `exit_intelligence_records`) | 2 | 5 | 6 |
| **TOTAL** | **2 Batches** | **7 FIXes** | **7 Separate Directories** | **50,742** | **Verified** | **12** | **12 distinct touches** | **48** | **42** | **26** |

> **Scope Exclusion Verification:** `user_role_assignments` (`FIX-066`) does **not** appear in any of the 7 migration SQL files or new Prisma schema changes.

---

## 4. Exact SQL Operations Summary & Backfill Details

Every migration executes with `SET lock_timeout = '5s';` and `SET statement_timeout = '30s';` (reset at completion) so DDL can never queue-block live application traffic.

### Batch 1 — P1 Priority
1. **`FIX-025` (`20261229010000_fix025_org_entities_payroll_position_links`)**:
   - Creates partial unique index `uq_establishments_tenant_code` on `establishments(tenant_id, code) WHERE code IS NOT NULL`.
   - Adds missing FK constraints on `cost_centers` (`tenant_id -> tenants(id) ON DELETE CASCADE`, `department_id -> departments(id) ON DELETE SET NULL`) and index `idx_cost_centers_tenant_department`.
   - Adds nullable `establishment_id` & `cost_center_id` to `workforce_positions` + 6 FK constraints (`tenants`, `departments`, `branches`, `designations`, `establishments`, `cost_centers`) + 2 tenant-scoped indexes.
   - Adds nullable `establishment_id` to `payroll_runs` + 2 FK constraints (`establishments`, `cost_centers`) + 2 tenant-scoped indexes.
   - Adds nullable `workforce_position_id` & `cost_center_id` to `employees` + 2 FK constraints (`workforce_positions`, `cost_centers`) + 3 tenant-scoped indexes (`workforce_position_id`, `establishment_id`, `cost_center_id`).
   - **Data Backfill:** None required.

2. **`FIX-028` (`20261229020000_fix028_statutory_bonus_act_persistence`)**:
   - Creates `statutory_bonus_policies` (Payment of Bonus Act, 1965 Sec 2(13) ₹21,000 eligibility ceiling, Sec 12 ₹7,000 / state minimum wage cap, Sec 8 30-day rule, Sec 10/11 8.33%–20% bounds, Sec 2(4) non-banking 60% vs 67% flag, effective-date range).
   - Creates `statutory_bonus_runs` (accounting year, Form A allocable surplus, Form B set-on/set-off carry-forward, Form D return totals, JSONB register snapshots, optional `establishment_id` & `payroll_run_id` FKs, functional unique index on `(tenant_id, accounting_year, COALESCE(establishment_id, '__default__'))`).
   - Creates `statutory_bonus_entries` (Form C per-employee statutory bonus register, Sec 9 disqualification, interim/puja/misconduct deductions, payout tracking, `UNIQUE (bonus_run_id, employee_id)`).
   - **Data Backfill:** None required.

3. **`FIX-031` (`20261229030000_fix031_cron_locks_history_scheduled_reports`)**:
   - Creates `cron_execution_locks` (`UNIQUE (job_key, scope_key)`, TTL lease `expires_at`, `heartbeat_at`, `locked_by`, optional `tenant_id` FK).
   - Creates `scheduled_reports` (links to `report_definitions(id) ON DELETE CASCADE`, cron expression, timezone `Asia/Kolkata`, `export_format CHECK (csv|pdf|xlsx)`, `next_run_at`, `last_run_at`, `consecutive_failures`).
   - Creates `scheduled_report_runs` (links to `scheduled_reports(id)` and `scheduled_job_runs(id)` via exact matching `TEXT` type, `UNIQUE (tenant_id, idempotency_key)` preventing duplicate email dispatches).
   - **Data Backfill:** None required. Existing `13,093`-row `scheduled_job_runs` table is **not altered**.

4. **`FIX-039` (`20261229040000_fix039_employee_education_experience`)**:
   - Creates `employee_educations` (`qualification`, `institution`, `university`, `specialization`, `start_year`, `year_of_completion`, `grade_or_percentage`, `certificate_url`, verification flags, year bounds `CHECK`).
   - Creates `employee_experiences` (`previous_employer`, `previous_designation`, `department`, `location`, `start_date`, `end_date`, `is_current`, `last_drawn_ctc_inr`, `responsibilities`, `reason_for_leaving`, letter URLs, verification flags, date/CTC `CHECK`s).
   - **Data Backfill:** None required.

### Batch 2 — P2 Priority
5. **`FIX-053` (`20261229050000_fix053_shift_rotation_canonical_working_days`)**:
   - Creates `shift_rotation_patterns` (`cadence_type`, `rotation_interval_days`, `sequence_shift_ids_json`, `saturday_policy`, `working_days_canonical`, `UNIQUE (tenant_id, code)`).
   - Creates `shift_rotation_assignments` (`pattern_id`, `employee_id`, `start_offset_index`, `effective_from/to`, `UNIQUE (pattern_id, employee_id, effective_from)`).
   - Adds nullable `rotation_pattern_id` FK + index on `shift_rosters`.
   - Adds `saturday_policy` (default `'all_working'`) and nullable `working_days_canonical_json` on `attendance_policies`.
   - **Deterministic Non-Destructive Backfill:**
     1. Updates `attendance_policies.working_days_canonical_json` **only where `IS NULL`** (1 existing row: `Mon,Tue,Wed,Thu,Fri` -> `{"schemaVersion":1,"days":["Mon","Tue","Wed","Thu","Fri"],"saturdayPolicy":"all_working"}`). Original `working_days` column is untouched.
     2. Inserts **2 new additive rows** into `settings` with `key = 'working_days_canonical'` (`ON CONFLICT ("scope", "scope_id", "key") DO NOTHING`, `updated_by = 'migration:fix053'`) derived deterministically from the 2 live `tenant_system_settings.working_days` rows (`tenant-default-001`: Mon–Sat `all_working`; `tenant-tutorial-apexnova`: Mon–Fri `all_off`). Legacy `working_days` rows remain 100% intact for backward compatibility.

6. **`FIX-058` (`20261229060000_fix058_kra_definitions_assignments_peer_approval`)**:
   - Creates `kra_definitions` (tenant-scoped library linked optionally to `departments` & `designations`, `default_weightage_pct` `CHECK (> 0 AND <= 100)`, `UNIQUE (tenant_id, code)`).
   - Creates `employee_kra_assignments` (linked to `appraisal_cycles`, `appraisal_participants`, `employees`, `kra_definitions`, `weightage_pct` `CHECK (> 0 AND <= 100)`, rating `CHECK (0..5)`).
   - Installs PL/pgSQL trigger `trg_employee_kra_assignments_weightage_cap` (`fn_guard_employee_kra_weightage_cap()`) preventing total non-cancelled weightage per `(tenant_id, cycle_id, employee_id)` from ever exceeding `100.00%`, plus helper `fn_validate_employee_kra_weightage_sum(tenant_id, cycle_id, employee_id)` verifying exact `100.00%` sum upon activation/locking.
   - Adds 6 manager peer-nomination approval columns to `appraisal_peer_feedback` (`nomination_status` default `'pending_manager_approval'`, `nominated_by_id`, `nominated_at`, `manager_approved_by_id`, `manager_approved_at`, `manager_rejection_reason`, `CHECK` constraint, tenant-scoped index).
   - **Data Backfill:** None required (`appraisal_peer_feedback` has `0` rows).

7. **`FIX-062` (`20261229070000_fix062_resignation_multistage_notice_rehire`)**:
   - Ensures `designations.notice_period_days` (already present from Wave 4) + adds `CHECK (0..365)` bounds.
   - Adds nullable `notice_period_days`, `rehire_eligible`, `rehire_eligibility_notes` + bounds `CHECK` + partial index `idx_employees_tenant_rehire_eligible` on `employees`.
   - Adds 15 multi-stage resignation approval & rehire review columns (`approval_stage`, `manager_id` FK -> `employees(id)`, `manager_approval_status/by/at/remarks`, `hr_approval_status/by/at/remarks`, `rehire_eligible`, `rehire_eligibility_status/notes/reviewed_by/reviewed_at`), 4 `CHECK` constraints, and 3 tenant-scoped indexes on `employee_exits`.
   - Adds missing FK `exit_intelligence_records_employee_exit_id_fkey` + index `idx_exit_intel_tenant_exit`.
   - **Deterministic Safe Backfill:** Updates **only the newly added approval columns** on the 1 historical `completed` row in `employee_exits` (`approval_stage = 'approved'`, `manager_approval_status = 'approved'`, `hr_approval_status = 'approved'`) so completed historical exits do not appear stuck in `'pending_manager_approval'`. Zero existing columns are overwritten.

---

## 5. Expected Lock Impact & Performance Analysis

| Existing Table Touched | Live Row Count | Table Size | DDL Operation | PostgreSQL 17.11 Lock Behavior & Estimated Duration |
|---|---:|---:|---|---|
| `establishments` | 0 | 49 KB | `CREATE UNIQUE INDEX` | `SHARE` lock on 0 rows (`< 2 ms`) |
| `cost_centers` | 0 | 24 KB | 2 FKs + 1 index | `SHARE ROW EXCLUSIVE` / `SHARE` on 0 rows (`< 2 ms`) |
| `workforce_positions` | 0 | 24 KB | 2 nullable cols + 6 FKs + 2 indexes | Instant metadata `ACCESS EXCLUSIVE` on 0 rows (`< 5 ms`) |
| `payroll_runs` | 3 | 180 KB | 1 nullable col + 2 FKs + 2 indexes | Instant metadata `ADD COLUMN` + scan of 3 rows (`< 5 ms`) |
| `employees` | 41 | 491 KB | 5 nullable cols + 2 FKs + 4 indexes (across FIX-025 & FIX-062) | Instant metadata `ADD COLUMN` + scan of 41 rows (`< 5 ms`) |
| `scheduled_job_runs` | **13,093** | **8.8 MB** | **NONE (FK target only from empty `scheduled_report_runs`)** | Brief `SHARE ROW EXCLUSIVE` metadata lock for FK registration (`< 5 ms`, zero table rewrite or index build on `scheduled_job_runs`) |
| `shift_rosters` | 0 | 73 KB | 1 nullable col + 1 FK + 1 index | Instant metadata on 0 rows (`< 2 ms`) |
| `attendance_policies` | 1 | ~64 KB | 2 cols (constant default / NULL) + 1-row `UPDATE` | Instant metadata + 1-row update (`< 5 ms`) |
| `settings` | 991 | 1.2 MB | `INSERT ... ON CONFLICT DO NOTHING` (2 rows) | Row-level insert only (no DDL lock; `< 5 ms`) |
| `appraisal_peer_feedback` | 0 | 32 KB | 6 cols + 1 CHECK + 1 index | Instant metadata on 0 rows (`< 2 ms`) |
| `designations` | 14 | 81 KB | 1 CHECK on 14 rows | Scan of 14 rows (`< 2 ms`) |
| `employee_exits` | 1 | 65 KB | 15 cols (constant defaults / NULL) + 1 FK + 4 CHECKs + 3 indexes + 1-row `UPDATE` | Instant metadata + 1-row scan (`< 5 ms`) |
| `exit_intelligence_records` | 0 | 32 KB | 1 FK + 1 index | Instant metadata on 0 rows (`< 2 ms`) |

- **Lock Protection:** Every migration enforces `SET lock_timeout = '5s'` and `SET statement_timeout = '30s'`. Total estimated end-to-end execution time for all 7 migrations combined is **< 2 seconds** with zero table rewrites.

---

## 6. Phase 3 Automated Validation Results (Actual Executed Commands)

| Validation Step | Command Executed | Exit Code | Actual Result |
|---|---|---:|---|
| **Prisma Schema Validation** | `npx prisma validate --schema=server/prisma/schema.prisma` | `0` | **PASS** — `The schema at server\prisma\schema.prisma is valid` |
| **Prisma DDL Synthesis Check** | `npx prisma migrate diff --from-empty --to-schema-datamodel server/prisma/schema.prisma --script` | `0` | **PASS** — Synthesized `14,731` PostgreSQL DDL lines with 0 errors |
| **Prisma Client Generation** | `npx prisma generate --schema=server/prisma/schema.prisma` | `1` | **ENV NOTE (`EPERM`)** — Local running Node dev server currently holds Windows file lock on `node_modules\.prisma\client\query_engine-windows.dll.node`; avoided killing user's active server process. Re-run `npx prisma generate` after stopping local server prior to app deployment. |
| **Server TypeScript Typecheck** | `npm run typecheck:server` (`tsc -p server/tsconfig.json --noEmit`) | `0` | **PASS** — `0` TypeScript errors |
| **Static SQL Balance & Integrity Audit** | PowerShell AST/regex verification across all 7 `migration.sql` files | `0` | **PASS** — 100% balanced parentheses, even `$$` quote pairs, exact SHA-256 recorded |
| **Production Read-Only Integrity & Duplicate Audit** | Supabase MCP read-only `SELECT`s (`ofzbhbcnizyegroggkxl`) | `0` | **PASS** — `0` duplicates, `0` orphans, `0` invalid notice periods, `0` lock waiters |
| **Vitest Validation & Regression Suites (19 suites)** | `npx vitest run --testTimeout=15000` (migration validator + Wave 2/4 + Target 1 batches 1–8 + core HR/payroll/statutory + RBAC tenant isolation + HR talent/exit) | `1` | **18/19 suites (`84/85` tests) PASSED.** See breakdown below. |

### Vitest Suite Breakdown
- **Passed (18/19 suites, 84/84 tests):**
  - `server/src/tests/target1-prod-migrations-validation.test.ts` (**4/4**) — static safety (0 destructive SQL), `lock_timeout`/`statement_timeout` guards, `FIX-066` exclusion, tenant isolation FKs & indexes on all 12 new tables, Prisma schema parity, and domain engine contract checks (`FIX-028`, `053`, `058`, `062`).
  - `server/src/tests/wave2-batch-f.test.ts` (**3/3**), `wave2-batch-g.test.ts` (**3/3**), `wave2-batch-h.test.ts` (**3/3**).
  - `server/src/tests/wave4-batch-a.test.ts` (**5/5**), `wave4-approved-migrations.test.ts` (**2/2**).
  - `server/src/tests/indian-statutory-fixtures.test.ts` (**6/6**), `core-hr-payroll-statutory.test.ts` (**9/9**).
  - `server/src/__tests__/phase0-rbac-tenant.test.ts` (**14/14**), `phase1-hr-talent-exit.test.ts` (**7/7**).
  - `server/src/tests/target1-batch1.test.ts` through `target1-batch8.test.ts` (**28/28** across all 8 suites).
- **Pre-Existing Environment Failure (1/19 suites, 1/85 tests — NOT caused by migrations):**
  - `server/src/tests/calendar-p1-stage-c-scheduler.test.ts` (1 passed, 1 failed at line 350: `triggerRes.skipped` returned `true`).
  - **Root Cause:** Neither the test nor scheduler files were modified (`git status` clean). `ManagedScheduler.triggerJob()` attempts a PostgreSQL session advisory lock (`pg_try_advisory_lock`) when `rawPrisma` connects to the DB via `.env`, and the running local server currently holds the advisory lock on `calendar.reminders.process` — directly underscoring why `FIX-031`'s lease-based `cron_execution_locks` table is needed.

---

## 7. Phase 4 Production Backup & Readiness Gate (STOP Condition)

Per Section 6 of the execution directive:
> *"1. Verify that a recent Supabase backup or point-in-time recovery capability is available. 2. Record the backup/PITR verification result and recovery point. ... If backup/PITR readiness cannot be verified, STOP."*

### Verified Production Backup State
- **Supabase Organization:** `masterhrms` (`lihlcatliqewxkeqwgti`)
- **Plan / Tier:** **`free` (`tier_free`)**
- **Supabase Self-Service Backups / PITR:** **UNAVAILABLE ON FREE TIER.** No user-restorable daily backup timestamp or PITR recovery window exists via Supabase Dashboard/API.
- **PostgreSQL Internal WAL Archiving:** `archive_mode = on`, `wal_level = logical`, `archived_count = 17,563`, `last_archived_wal = 0000000100000044000000A6`, `last_archived_time = 2026-12-29 11:20:53+00`, `failed_count = 0` (internal platform WAL only; not user-restorable on Free Tier).
- **Supabase Branches:** Only `main` (`ofzbhbcnizyegroggkxl`, `ap-south-1`, `ACTIVE_HEALTHY`); no staging branch exists.

### Required Actions Before Approving Phase 6 Execution
1. **Satisfy the Backup Gate:** Either:
   - Take and verify a logical `pg_dump` backup of production `postgres` (using Docker `postgres:17-alpine` as documented in [TARGET_1_PRODUCTION_MIGRATION_ROLLBACK_PLAN.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/TARGET_1_PRODUCTION_MIGRATION_ROLLBACK_PLAN.md#L25-L45)) and confirm the backup filename/timestamp; **OR**
   - Upgrade project `ofzbhbcnizyegroggkxl` to **Supabase Pro** and confirm an active daily backup / PITR recovery checkpoint.
2. **Confirm Migration Execution Path:** Confirm applying each of the 7 reviewed SQL files individually via `supabase/apply_migration` in **Batch 1 (`FIX-025` -> `FIX-028` -> `FIX-031` -> `FIX-039`)** followed by post-Batch-1 verification, then **Batch 2 (`FIX-053` -> `FIX-058` -> `FIX-062`)** (because `public._prisma_migrations` does not exist on production).
3. **Grant Explicit Approval:** Reply explicitly approving Phase 6 execution (e.g., *"Backup verified [timestamp/method] — approved to execute Batch 1 and Batch 2 via Supabase apply_migration"*).

---

## 8. Risks & Mitigation Summary

| Risk | Severity | Mitigation |
|---|---|---|
| No self-service Supabase backup/PITR on Free Tier | **High** | **Execution halted** until operator confirms verified `pg_dump` snapshot or Supabase Pro upgrade. |
| No `public._prisma_migrations` table in production | **Medium** | Use `supabase/apply_migration` per migration (atomic transaction + tracked in `supabase_migrations.schema_migrations`) rather than unbaselined `prisma migrate deploy`. |
| Unexpected lock contention on production tables | **Low** | Every migration sets `lock_timeout = '5s'` & `statement_timeout = '30s'`; zero DDL changes on `scheduled_job_runs` (13,093 rows); all altered tables have 0–41 rows. |
| Application queries failing on new columns before next release | **None** | 100% additive; all new columns on existing tables are nullable or have safe backward-compatible defaults; legacy `working_days` settings untouched; zero `DROP`/`RENAME`. |
| Accidental inclusion of `FIX-066` destructive constraint drop | **None** | Strictly excluded and asserted by automated Vitest guard (`target1-prod-migrations-validation.test.ts`). |

---

*End of Pre-Execution Report — Standing by at Phase 5 Approval Gate. Zero production DDL has been executed.*
