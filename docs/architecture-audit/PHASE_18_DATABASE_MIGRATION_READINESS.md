# Phase 18.2 — Database Migration Readiness Report

**Date:** 2026-12-14  
**Database Engine:** PostgreSQL (`aws-0-ap-south-1.pooler.supabase.com:6543`, configured via `server/.env`)  
**Prisma Version:** `5.22.0`

---

## 1. Schema Validation (`prisma validate`)

- **From `server/` (`npx prisma validate`):** **Exit 0** (`The schema at prisma\schema.prisma is valid`).
- **Caveat Noted:** Running `npx prisma validate --schema server/prisma/schema.prisma` from the repository root fails (`P1012: Environment variable not found: DIRECT_URL`) because the root `.env` does not define `DIRECT_URL`, whereas `server/.env` defines both `DATABASE_URL` and `DIRECT_URL`. Schema CLI commands must execute inside `server/` (or explicitly source `server/.env`).

---

## 2. Live PostgreSQL Schema Parity vs `server/prisma/schema.prisma`

Read-only inspection against `information_schema.columns`, `pg_tables`, `pg_indexes`, and `information_schema.table_constraints` confirmed exact parity across all Phase 5–12 RBAC & Add-on Master Control additions:

| Table | Verified Live Columns / Types / Defaults | Indexes & Constraints Verified |
|---|---|---|
| `user_permission_overrides` | `id` (`varchar` NOT NULL), `tenant_id` (`varchar` NOT NULL), `user_id` (`varchar` NOT NULL), `permission_id` (`varchar` NOT NULL), `effect` (`varchar` NOT NULL), `scope` (`varchar` NOT NULL default `'tenant'`), `reason` (`varchar` NULL), `granted_by` (`varchar` NULL), `expires_at` (`timestamp` NULL), `created_at` (`timestamp` NOT NULL default `CURRENT_TIMESTAMP`), `updated_at` (`timestamp` NOT NULL) | PK `user_permission_overrides_pkey`; Unique `(tenant_id, user_id, permission_id)`; Index `(tenant_id, user_id)`; FKs `tenant_id -> tenants(id)`, `user_id -> users(id)`, `permission_id -> permissions(id)` (`ON DELETE CASCADE`) |
| `tenant_addons` | `super_admin_override` (`varchar` NOT NULL default `'inherit'`), `super_admin_override_reason` (`varchar` NULL), `super_admin_updated_by` (`varchar` NULL), `super_admin_updated_at` (`timestamp` NULL) | PK `tenant_addons_pkey`; Unique `(tenant_id, addon_slug)`; Index `(tenant_id, status)` |
| `workspace_roles` | `permission_scopes` (`jsonb` NULL), `template_key` (`varchar` NULL) | PK `workspace_roles_pkey`; Unique `(tenant_id, name)` |
| `users` | `permission_version` (`integer` NOT NULL default `1`) | PK `users_pkey`; Unique `(email)` |

---

## 3. Migration History & Baseline Strategy

- **Live State:** `_prisma_migrations` table does **not** exist in the `public` schema (`pg_tables` query excluded `_prisma_migrations`; raw query returns `42P01`). The repository contains **22 historical SQL migration folders** under `server/prisma/migrations/` ending with `20261214000000_addon_master_control_and_rbac_overrides/migration.sql`.
- **Why Direct `prisma migrate deploy` Cannot Run Unbaselined:** Running `prisma migrate deploy` without creating `_prisma_migrations` first fails with `P3005` (non-empty push-managed schema).

### Safe Non-Destructive Production Baseline Strategy
For any target staging or production database managed previously via `prisma db push` (or initialized from snapshot):
1. **Back up first** (point-in-time snapshot before touching DDL).
2. **Verify schema columns idempotently** (safe `ADD COLUMN IF NOT EXISTS` / `CREATE TABLE IF NOT EXISTS` as implemented in `server/prisma/migrations/20261214000000_addon_master_control_and_rbac_overrides/migration.sql`).
3. **Initialize Prisma migration baseline (optional if adopting `migrate deploy` in CI):**
   ```powershell
   # Only AFTER confirming schema parity against migration SQL checksums on a non-reset database:
   # cd server
   # For each already-applied migration directory in server/prisma/migrations/:
   # npx prisma migrate resolve --applied <migration_folder_name>
   ```
4. **Prohibited Actions:** Never run `prisma migrate reset` or `--accept-data-loss` on staging/production databases.
