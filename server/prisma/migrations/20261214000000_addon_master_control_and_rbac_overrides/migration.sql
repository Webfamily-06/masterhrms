-- Additive non-destructive migration for:
-- 1. Super Admin non-destructive Add-on override controls on tenant_addons
-- 2. WorkspaceRole permission scopes and templates on workspace_roles
-- 3. User permission_version counter for cache & session invalidation on users
-- 4. Individual User Permission Overrides (ALLOW / DENY + data scope) in user_permission_overrides

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "permission_version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "tenant_addons"
  ADD COLUMN IF NOT EXISTS "super_admin_override" VARCHAR(30) NOT NULL DEFAULT 'inherit',
  ADD COLUMN IF NOT EXISTS "super_admin_override_reason" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "super_admin_updated_by" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "super_admin_updated_at" TIMESTAMP(3);

ALTER TABLE "workspace_roles"
  ADD COLUMN IF NOT EXISTS "permission_scopes" JSONB,
  ADD COLUMN IF NOT EXISTS "template_key" VARCHAR(100);

CREATE TABLE IF NOT EXISTS "user_permission_overrides" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "user_id" VARCHAR(36) NOT NULL,
  "permission_id" VARCHAR(36) NOT NULL,
  "effect" VARCHAR(10) NOT NULL,
  "scope" VARCHAR(30) NOT NULL DEFAULT 'tenant',
  "reason" VARCHAR(255),
  "granted_by" VARCHAR(36),
  "expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "user_permission_overrides_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_permission_overrides_tenant_id_user_id_permission_id_key"
  ON "user_permission_overrides"("tenant_id", "user_id", "permission_id");

CREATE INDEX IF NOT EXISTS "user_permission_overrides_tenant_id_user_id_idx"
  ON "user_permission_overrides"("tenant_id", "user_id");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_permission_overrides_tenant_id_fkey'
  ) THEN
    ALTER TABLE "user_permission_overrides"
      ADD CONSTRAINT "user_permission_overrides_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_permission_overrides_user_id_fkey'
  ) THEN
    ALTER TABLE "user_permission_overrides"
      ADD CONSTRAINT "user_permission_overrides_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_permission_overrides_permission_id_fkey'
  ) THEN
    ALTER TABLE "user_permission_overrides"
      ADD CONSTRAINT "user_permission_overrides_permission_id_fkey"
      FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
