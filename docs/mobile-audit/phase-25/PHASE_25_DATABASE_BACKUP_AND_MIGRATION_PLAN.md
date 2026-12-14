# MASTERHRMS Phase 25 — Database Backup & Migration Plan

**Date:** 2026-12-14  
**ORM / Database:** Prisma `5.19.1` (`server/prisma/schema.prisma`) targeting Supabase PostgreSQL (`DATABASE_URL` + `DIRECT_URL`).

---

## 1. Current Database & Migration State

- **`prisma validate` (`cd server; ..\node_modules\.bin\prisma validate`):** Exited `0` — `server/prisma/schema.prisma` (`10,134` lines) is syntactically and relationally valid when `server/.env` supplies `DATABASE_URL` and `DIRECT_URL`.
- **Historical Strategy:** Push-managed schema (`prisma db push` / additive SQL) alongside **22** versioned migration directories in `server/prisma/migrations/` (from `20260926000000_wave3_step3_2_fiscal_controls` up to `20261214000000_addon_master_control_and_rbac_overrides`).
- **QA Fixture Cleanliness:** Dry-run of `node scripts/cleanup_qa_fixtures.cjs` returned `targetTenants: []`, `targetUsers: []`, zero QA records across roles, assignments, overrides, sessions, add-ons, employees, customers, and suppliers.

---

## 2. Pre-Release Mandatory Database Backup Procedure

Do **NOT** run `prisma migrate reset`, `--accept-data-loss`, or unbaselined `prisma migrate deploy` against production. Execute these safe steps before any production deployment:

1. **Snapshot / Backup Verification:**
   - Capture an on-demand Supabase PostgreSQL physical/logical snapshot (`pg_dump --format=custom --no-owner --no-privileges --dbname="$DIRECT_URL" --file="masterhrms-pre-release-$(date +%Y%m%d).dump"`) and verify non-zero archive integrity with `pg_restore --list`.
2. **Non-Destructive Schema Diff Check (Read-Only):**
   - Compare `server/prisma/schema.prisma` against live PostgreSQL read-only (`prisma migrate diff --from-url "$DIRECT_URL" --to-schema-datamodel server/prisma/schema.prisma --script`) and inspect every generated SQL statement manually (`DROP` / `ALTER TYPE` / data-loss statements MUST be rejected unless explicitly migrated).
3. **Migration Baselining Strategy (For Push-Managed Databases):**
   - Verify column parity (`UserPermissionOverride`, `TenantAddon.superAdminOverride`, `WorkspaceRole.permissionScopes`, `User.permissionVersion`, `DeviceSession`, etc.).
   - Only after SQL verification confirms each directory's DDL is already present in production, baseline historical migrations cleanly via `prisma migrate resolve --applied <migration_name>` — then apply strictly reviewed new additive DDL inside a single transaction.
4. **QA Hygiene Guard:**
   - Run `node scripts/cleanup_qa_fixtures.cjs` (dry-run first) on any cloned staging/pre-prod database before certification sign-off.
