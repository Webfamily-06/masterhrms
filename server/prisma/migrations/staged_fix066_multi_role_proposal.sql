-- ============================================================================
-- STAGED MIGRATION PROPOSAL — FIX-066 (Multi-Role Junction Constraint Upgrade)
-- STATUS: PENDING EXPLICIT PRODUCTION APPROVAL — DO NOT AUTO-EXECUTE
-- ============================================================================
-- Currently `user_role_assignments` enforces UNIQUE (user_id, tenant_id),
-- which restricts native relational storage to 1 WorkspaceRole per user per tenant
-- (additional roles are safely bridged via tenant settings until this runs).
--
-- This non-destructive additive migration widens the unique index to
-- (user_id, role_id, tenant_id) so multiple WorkspaceRoles can coexist natively
-- in `user_role_assignments` with zero row loss.
-- ============================================================================

BEGIN;

-- 1. Create the new composite unique index concurrently/safely first
CREATE UNIQUE INDEX IF NOT EXISTS "user_role_assignments_user_id_role_id_tenant_id_key"
  ON "user_role_assignments" ("user_id", "role_id", "tenant_id");

-- 2. Drop the legacy 1:1 unique constraint only after the composite index exists
ALTER TABLE "user_role_assignments"
  DROP CONSTRAINT IF EXISTS "user_role_assignments_user_id_tenant_id_key";

-- 3. Add lookup index for fast tenant-scoped user permission loading
CREATE INDEX IF NOT EXISTS "user_role_assignments_tenant_id_user_id_idx"
  ON "user_role_assignments" ("tenant_id", "user_id");

COMMIT;
