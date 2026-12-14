# Phase 19 — Database Readiness Audit (`PHASE_19_DATABASE_READINESS.md`)

**Date:** 2026-12-14  
**Inspected Cloud Database:** Supabase project `masterhrms` (`ref: ofzbhbcnizyegroggkxl`, region `ap-south-1`, PostgreSQL `17.11.0.002`)

---

## 1. Staging Isolation Finding (Blocker)
- Supabase `list_projects` and `list_branches` confirmed only **1** Supabase project (`ofzbhbcnizyegroggkxl`) and **1** branch (`main`, `is_default: true`) exist.
- Local `server/.env` (`aws-0-ap-south-1.pooler.supabase.com:6543`) connects to this **same** Supabase project.
- **Conclusion:** Modifying, resetting, or cleaning QA records on `ofzbhbcnizyegroggkxl` as a "staging DB" risks affecting shared/production state. An isolated staging Supabase project or Supabase Branch must be provisioned before remote staging launch.

---

## 2. Schema Parity & Additive Migration Verification (Read-Only Verified)
From Phase 18.2 direct PostgreSQL inspection (`server/prisma/schema.prisma` validated `exit 0` from `server/`):
- **Required Tables & Columns Verified Present & Matching `schema.prisma`:**
  - `user_permission_overrides`: all 11 columns (`id`, `tenant_id`, `user_id`, `permission_id`, `effect`, `scope`, `reason`, `granted_by`, `expires_at`, `created_at`, `updated_at`), PK, unique `(tenant_id, user_id, permission_id)`, index `(tenant_id, user_id)`, and `ON DELETE CASCADE` FKs (`tenants`, `users`, `permissions`).
  - `tenant_addons`: `super_admin_override` (default `'inherit'`), `super_admin_override_reason`, `super_admin_updated_by`, `super_admin_updated_at`.
  - `workspace_roles`: `permission_scopes` (`jsonb`), `template_key` (`varchar`).
  - `users`: `permission_version` (`integer`, default `1`).
- **Additive SQL File Verified:** `server/prisma/migrations/20261214000000_addon_master_control_and_rbac_overrides/migration.sql` uses non-destructive `ADD COLUMN IF NOT EXISTS` and `CREATE TABLE/INDEX IF NOT EXISTS` statements.

---

## 3. Staging Database Provisioning & Cleanup Procedure
1. **Create Snapshot / Backup** of the source database (`ofzbhbcnizyegroggkxl`) before cloning or branching into Staging.
2. **Provision Isolated Staging Database:** Create a separate Supabase Staging project (or Supabase Branching staging instance) with independent `DATABASE_URL` and `DIRECT_URL`.
3. **Apply Schema Safely (No `--accept-data-loss`, No `migrate reset`):**
   - If bootstrapping an empty staging DB: apply existing schema with `prisma db push` / reviewed baseline SQL, or verify additive DDL `20261214000000_addon_master_control_and_rbac_overrides/migration.sql`.
   - Record `_prisma_migrations` via `prisma migrate resolve --applied` only after per-file verification if adopting `prisma migrate deploy` in CI.
4. **QA Fixture Handling:**
   - **Local QA (`server/.env`):** Kept intact (`qa-org-a`, `qa-org-b`, 10 `qa-*` accounts) for local regression testing.
   - **Shared Staging Cloned from Dev Snapshot:** Run `node scripts/cleanup_qa_fixtures.cjs` (dry-run inspect) followed by `node scripts/cleanup_qa_fixtures.cjs --confirm` if sanitized staging without QA test accounts is desired — zero non-QA/customer records (`5` non-QA tenants, `701` non-QA users) are touched.
