# MasterHRMS — Target 1 Production Migration Rollback & Recovery Plan

**Target Database:** MasterHRMS Production Supabase PostgreSQL (`masterhrms` / `ofzbhbcnizyegroggkxl`, `ap-south-1`, PostgreSQL `17.11`)  
**Scope:** 7 Approved Additive Migrations in 2 Batches (`FIX-025`, `FIX-028`, `FIX-031`, `FIX-039` in Batch 1; `FIX-053`, `FIX-058`, `FIX-062` in Batch 2; optional `FIX-066` explicitly excluded)  
**Status:** Prepared (Pre-Execution — Zero Production DDL Executed Yet)  
**Prepared On:** 2026-12-29

---

## 1. Recovery Strategy Overview

Because all 7 migrations are **100% additive and backward-compatible** (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, idempotent FK/CHECK/INDEX creation, and zero `DROP`/`TRUNCATE`/`DELETE` statements), the live MasterHRMS application remains fully functional if any migration stops midway or fails after an earlier batch succeeds.

### Priority Order of Recovery Actions
1. **Halt Execution Immediately (Stop-the-Line):** If any migration fails during Batch 1 or Batch 2, stop immediately. Because each migration executes inside a single PostgreSQL transaction (with `lock_timeout = '5s'` and `statement_timeout = '30s'`), a failed statement automatically rolls back the entire failing migration atomically with zero partial schema state.
2. **Prefer Forward-Fix Over Destructive Rollback:** For any schema typo, missed index, or constraint refinement discovered after a migration commits, author a new additive forward-fix migration rather than executing destructive `DROP` commands on production.
3. **Emergency Surgical Rollback (Empty-Table Guarded Only):** Only if an explicit incident requires removing newly created objects before production traffic writes to them, execute the guarded revert scripts in Section 3 below in **strict reverse order** (Batch 2: `FIX-062` -> `FIX-058` -> `FIX-053`, then Batch 1: `FIX-039` -> `FIX-031` -> `FIX-028` -> `FIX-025`). Every table drop is pre-checked to abort if any business rows exist.
4. **Full Logical Restore (Last Resort):** Restore from the verified pre-migration logical `pg_dump` backup (mandatory prerequisite before Phase 6 execution because the project is on Supabase Free Tier without self-service PITR).

---

## 2. Mandatory Pre-Execution Backup Gate (Supabase Free Tier Notice)

Read-only verification of the Supabase organization (`lihlcatliqewxkeqwgti`) confirmed:
- **Plan / Tier:** `free` (`tier_free`)
- **Engine WAL Archiving:** `archive_mode = on`, `wal_level = logical`, `pg_stat_archiver.failed_count = 0` (managed internally by Supabase)
- **Self-Service Backup / PITR:** **NOT enabled on Supabase Free Tier.** Automated daily backups and self-service Point-in-Time Recovery (PITR) require upgrading to Supabase Pro (and PITR add-on).

### Mandatory Operator Action Before Approving Phase 6 Execution
Before approving production DDL execution, complete **one** of the following and confirm the recovery artifact timestamp:
1. **Option A (Recommended for Production SaaS):** Upgrade project `ofzbhbcnizyegroggkxl` to Supabase Pro (enabling daily automated backups) or Pro + PITR, and verify the latest recovery checkpoint in Supabase Dashboard -> **Database -> Backups**.
2. **Option B (Logical Pre-Migration Snapshot via `pg_dump`):** Run a verified logical dump from an authorized operator workstation using the direct PostgreSQL connection string stored in your secrets vault (never paste credentials in chat):
   ```bash
   # Export compressed custom-format backup (schema + data) without printing credentials
   pg_dump "$PRODUCTION_DIRECT_DATABASE_URL" \
     --format=custom \
     --no-owner \
     --no-privileges \
     --file="masterhrms_pre_target1_$(date -u +%Y%m%dT%H%M%SZ).dump"

   # Windows PowerShell fallback via Docker (pg_dump not required locally)
   docker run --rm -e PGPASSWORD="$env:PROD_DB_PASSWORD" -v "${PWD}:/backup" postgres:17-alpine \
     pg_dump -h "db.ofzbhbcnizyegroggkxl.supabase.co" -p 5432 -U postgres -d postgres \
     --format=custom --no-owner --no-privileges -f /backup/masterhrms_pre_target1.dump

   # Verify archive integrity (must exit 0 and list public schema tables)
   pg_restore --list "masterhrms_pre_target1_*.dump" | head -n 40
   ```
   Test restore into a disposable local PostgreSQL 17 instance before authorizing Phase 6.

---

## 3. Per-Migration Failure Modes, Forward-Fix & Guarded Emergency Revert

> **CRITICAL SAFETY RULE:** Never run the emergency revert blocks below unless explicitly authorized during an active incident AND verified that zero production rows have been written into the new tables.

### Batch 2 — Reverse Order (7 -> 5)

#### 7. `FIX-062` — `20261229070000_fix062_resignation_multistage_notice_rehire`
- **Objects Added:**
  - `designations`: `chk_designations_notice_period_bounds` (`notice_period_days` already existed)
  - `employees`: nullable `notice_period_days`, `rehire_eligible`, `rehire_eligibility_notes`, `chk_employees_notice_period_bounds`, partial index `idx_employees_tenant_rehire_eligible`
  - `employee_exits`: 15 additive approval & rehire columns, `employee_exits_manager_id_fkey`, 4 `CHECK` constraints, 3 indexes, plus backfill of 1 historical `completed` row's newly added approval status columns to `'approved'`
  - `exit_intelligence_records`: `exit_intelligence_records_employee_exit_id_fkey`, index `idx_exit_intel_tenant_exit`
- **App Compatibility Without Rollback:** 100% backward-compatible. Legacy `offboarding.routes.ts` ignores the new columns safely.
- **Forward-Fix Option:** If a `CHECK` constraint value set needs another workflow state (e.g., `'cancelled'`), issue an additive migration replacing the `CHECK` expression.
- **Emergency Revert (Only Before Traffic Writes New Fields):**
  - Remove new constraints/indexes and newly added columns (`approval_stage`, `manager_*`, `hr_approval_*`, `rehire_*`) on `employee_exits`, `notice_period_days` / `rehire_*` on `employees`, and FK on `exit_intelligence_records`. **DO NOT drop `designations.notice_period_days`** (pre-existing from Wave 4).

#### 6. `FIX-058` — `20261229060000_fix058_kra_definitions_assignments_peer_approval`
- **Objects Added:**
  - New tables: `kra_definitions`, `employee_kra_assignments`
  - Trigger & functions: `trg_employee_kra_assignments_weightage_cap`, `fn_guard_employee_kra_weightage_cap()`, `fn_validate_employee_kra_weightage_sum()`
  - Additive columns on `appraisal_peer_feedback`: `nomination_status`, `nominated_by_id`, `nominated_at`, `manager_approved_by_id`, `manager_approved_at`, `manager_rejection_reason`, check constraint `chk_appraisal_peer_nomination_status`, index `idx_appraisal_peer_fb_tenant_nomination`
- **App Compatibility Without Rollback:** 100% backward-compatible (`appraisal_peer_feedback` currently has 0 rows; existing inserts receive safe defaults `'pending_manager_approval'` and `NOW()`).
- **Forward-Fix Option:** If weightage cap trigger tolerance needs adjustment (e.g. rounding `100.01`), update `CREATE OR REPLACE FUNCTION fn_guard_employee_kra_weightage_cap()` in a forward-fix migration.
- **Emergency Revert (Zero-Row Guard Required):**
  - Assert `SELECT count(*) FROM employee_kra_assignments` = `0` and `SELECT count(*) FROM kra_definitions` = `0` before removing trigger, functions, tables, and the 6 added columns on `appraisal_peer_feedback`.

#### 5. `FIX-053` — `20261229050000_fix053_shift_rotation_canonical_working_days`
- **Objects Added:**
  - New tables: `shift_rotation_patterns`, `shift_rotation_assignments`
  - Additive FK column on `shift_rosters`: `rotation_pattern_id` + index
  - Additive columns on `attendance_policies`: `saturday_policy`, `working_days_canonical_json` (backfilled deterministically from `working_days` without modifying `working_days`)
  - Additive `settings` rows: `key = 'working_days_canonical'` (`updated_by = 'migration:fix053'`) for the 2 tenants with legacy `working_days` settings (legacy rows untouched)
- **App Compatibility Without Rollback:** 100% backward-compatible. Legacy `working_days` settings and `attendance_policies.working_days` strings are untouched.
- **Forward-Fix Option:** Re-run canonical normalization update targeting `key = 'working_days_canonical'` or adjust `saturday_policy` values via application settings UI.
- **Emergency Revert (Zero-Row Guard Required):**
  - Remove ONLY rows in `settings` where `key = 'working_days_canonical' AND updated_by = 'migration:fix053'`.
  - Assert `shift_rotation_assignments` and `shift_rotation_patterns` are empty (`count = 0`) before removing `shift_rosters.rotation_pattern_id`, those two tables, and `attendance_policies.{saturday_policy, working_days_canonical_json}`.

---

### Batch 1 — Reverse Order (4 -> 1)

#### 4. `FIX-039` — `20261229040000_fix039_employee_education_experience`
- **Objects Added:**
  - New tables: `employee_educations`, `employee_experiences` with tenant/employee FKs and date/year/CTC `CHECK` constraints
- **App Compatibility Without Rollback:** 100% isolated additive tables; zero impact on existing `employees` queries.
- **Forward-Fix Option:** Add nullable columns or relax `CHECK` constraints via additive migration.
- **Emergency Revert (Zero-Row Guard Required):**
  - Assert `count(*) = 0` on both `employee_educations` and `employee_experiences` before removing them.

#### 3. `FIX-031` — `20261229030000_fix031_cron_locks_history_scheduled_reports`
- **Objects Added:**
  - New tables: `cron_execution_locks`, `scheduled_reports`, `scheduled_report_runs`
  - Existing `scheduled_job_runs` (13,093 rows) and `report_definitions` (0 rows) are **not structurally altered** (referenced via FK only).
- **App Compatibility Without Rollback:** 100% isolated additive tables; `ManagedScheduler` continues functioning normally even if new tables are unused.
- **Forward-Fix Option:** Adjust lease columns or export format `CHECK` constraint via additive migration.
- **Emergency Revert (Zero-Row Guard Required):**
  - Assert `scheduled_report_runs` and `scheduled_reports` have `0` rows (and no active workers hold locks in `cron_execution_locks`) before removing `scheduled_report_runs` -> `scheduled_reports` -> `cron_execution_locks`.

#### 2. `FIX-028` — `20261229020000_fix028_statutory_bonus_act_persistence`
- **Objects Added:**
  - New tables: `statutory_bonus_policies`, `statutory_bonus_runs`, `statutory_bonus_entries`
- **App Compatibility Without Rollback:** 100% isolated additive tables; zero impact on existing `payroll_runs` or `payslips`.
- **Forward-Fix Option:** Update statutory cap defaults or add state-specific register JSON fields additively.
- **Emergency Revert (Zero-Row Guard Required):**
  - Assert `count(*) = 0` on `statutory_bonus_entries`, `statutory_bonus_runs`, and `statutory_bonus_policies` before removing in FK order (`entries` -> `runs` -> `policies`).

#### 1. `FIX-025` — `20261229010000_fix025_org_entities_payroll_position_links`
- **Objects Added:**
  - Partial unique index `uq_establishments_tenant_code` on `establishments`
  - Missing FKs & indexes on `cost_centers` (`tenant_id`, `department_id`) and `workforce_positions` (`tenant_id`, `department_id`, `branch_id`, `designation_id`, plus new nullable `establishment_id`, `cost_center_id`)
  - Nullable `establishment_id` + FKs (`establishment_id`, `cost_center_id`) + indexes on `payroll_runs`
  - Nullable `workforce_position_id`, `cost_center_id` + FKs + indexes on `employees`
- **App Compatibility Without Rollback:** 100% backward-compatible with all 41 existing `employees` and 3 existing `payroll_runs` (all added columns are nullable with zero data modification).
- **Forward-Fix Option:** Relax index or adjust FK `ON DELETE` rule in a follow-up migration if required.
- **Emergency Revert:**
  - Only drop newly added nullable columns (`employees.{workforce_position_id, cost_center_id}`, `payroll_runs.establishment_id`, `workforce_positions.{establishment_id, cost_center_id}`) after verifying all values are `NULL`. **Never drop `establishments`, `cost_centers`, `workforce_positions`, `employees.establishment_id`, or `payroll_runs.cost_center_id`** (all pre-existing).

---

## 4. Post-Recovery Verification Checklist

After any forward-fix or emergency rollback:
1. Confirm exact row counts match pre-migration baseline on core tables (`tenants = 5`, `employees = 41`, `payroll_runs = 3`, `designations = 14`, `employee_exits = 1`, `shift_definitions = 7`, `attendance_policies = 1`, `scheduled_job_runs >= 13093`).
2. Confirm zero orphaned foreign keys across `employees`, `payroll_runs`, `employee_exits`, and `settings`.
3. Confirm `pg_stat_activity` shows zero `waiting_on_lock` or stuck `idle in transaction` sessions.
4. Confirm read-only authentication & HR smoke queries succeed without Prisma schema mismatch errors.
