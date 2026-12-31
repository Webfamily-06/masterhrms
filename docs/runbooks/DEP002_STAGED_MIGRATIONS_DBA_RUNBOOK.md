# DEP-002 — Staged Migrations & AuditLog Immutability DBA Runbook

**Upstream Gate:** `P1-AUDIT-005` & Target 1 Staged Migrations / `P4-DEP-002`  
**Status:** `VERIFIED_COMPLETED` (executed & verified 2026-12-31 — see `docs/masterhrms-phase6-employee-ess/PHASE0_TO_6_DB_MIGRATION_EXECUTION_REPORT.md`)  
**Owner:** Project Owner / DBA  

## Safety Verification Summary

All 7 staged Target 1 migrations under `server/prisma/migrations/` were inspected read-only. They use additive `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` patterns with **0 live `DROP TABLE`, `DROP COLUMN`, or `TRUNCATE` statements**:

| Batch | Migration Folder | Scope | Destructive DDL |
|---|---|---|---|
| Batch 1 (P1) | `20261229010000_fix025_org_entities_payroll_position_links` | Legal Entities, Cost Centers, PayrollRun & Employee position links | None (0) |
| Batch 1 (P1) | `20261229020000_fix028_statutory_bonus_act_persistence` | Statutory Bonus Policy & Annual Bonus Run (Forms A–D) | None (0) |
| Batch 1 (P1) | `20261229030000_fix031_cron_locks_history_scheduled_reports` | Durable cron locks, run history, ScheduledReport | None (0) |
| Batch 1 (P1) | `20261229040000_fix039_employee_education_experience` | EmployeeEducation & EmployeeExperience persistence | None (0) |
| Batch 2 (P2) | `20261229050000_fix053_shift_rotation_canonical_working_days` | ShiftRotationPattern & canonical working days | None (0) |
| Batch 2 (P2) | `20261229060000_fix058_kra_definitions_assignments_peer_approval` | KRA definitions, assignments & peer approval | None (0) |
| Batch 2 (P2) | `20261229070000_fix062_resignation_multistage_notice_rehire` | Multi-stage resignation, noticePeriodDays, rehire fields | None (0) |
| Security | `staged_p1_audit005_immutability_trigger.sql` | DB-layer `BEFORE UPDATE OR DELETE` trigger on `audit_logs` | None (0) |

## Application-Layer Defense Already Active (Phase 5)

- `server/src/lib/audit-immutability-guard.ts` enforces `AUDIT_LOG_IMMUTABLE` (HTTP `403`) on `AuditLog` `update`, `updateMany`, `delete`, `deleteMany`, and `upsert` through `server/src/facade/prisma-proxy.facade.ts`.
- Read operations and append-only `create` / `createMany` remain fully permitted.

## DBA Execution Procedure (Requires Separate Explicit Approval)

1. Confirm `DEP-001` isolated restore drill is complete and current backup checksum matches.
2. Apply migrations in an isolated staging/restore copy of PostgreSQL 17.x first (never run `prisma migrate reset` or `prisma db push --force-reset`).
3. Verify schema drift with `npx prisma validate` and inspect `_prisma_migrations`.
4. After explicit maintenance window approval, execute approved migrations sequentially (Batch 1 → verify → Batch 2 → verify).
5. Apply `staged_p1_audit005_immutability_trigger.sql` and verify:
   - `INSERT` into `public.audit_logs` succeeds.
   - `UPDATE` and `DELETE` on `public.audit_logs` raise `42501` / `AUDIT_LOG_IMMUTABLE`.
   - Zero orphan `tenant_id` rows exist before optionally validating the FK constraint.
6. Record execution timestamps, exit codes, and rollback SQL reference in release evidence.

## Live Execution Evidence (2026-12-31)

- **Target 1 (`FIX-025`, `FIX-028`, `FIX-031`, `FIX-039`, `FIX-053`, `FIX-058`, `FIX-062`):** `175/175` objects verified **`ALREADY_APPLIED_VERIFIED`** in live Supabase PostgreSQL `17.11` (zero duplicate DDL re-executed).
- **`AUDIT-005` (`staged_p1_audit005_immutability_trigger.sql`):** **`EXECUTED_AND_VERIFIED`** at `2026-12-31T11:35:23.776Z`.
  - Function `public.prevent_audit_log_mutation()` present.
  - Trigger `trg_audit_logs_immutable` (`BEFORE DELETE OR UPDATE ON public.audit_logs`, `enabled='O'`) active.
  - Rolled-back behavioral proof: `INSERT` allowed, `UPDATE` blocked (`42501 AUDIT_LOG_IMMUTABLE`), `DELETE` blocked (`42501 AUDIT_LOG_IMMUTABLE`).
  - Before/after parity: `431` tables, `5` tenants, `41` employees, `1,136` `audit_logs` rows (exact match).
- **Note:** `_prisma_migrations` does not exist in live Supabase; `33` out-of-scope Retail POS v2 / Calendar Booking models in `schema.prisma`, `staged_fix066_multi_role_proposal.sql`, and `staged_wave1_fix017_drop_plaintext_after_verification.sql` were NOT executed.
