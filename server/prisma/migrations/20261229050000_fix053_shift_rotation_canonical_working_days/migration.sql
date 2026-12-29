-- =============================================================================
-- MasterHRMS Target 1 Production Migration — Batch 2 (P2)
-- Scope: FIX-053 — ShiftRotationPattern & ShiftRotationAssignment persistence,
--        ShiftRoster pattern link, and additive canonical working-days
--        persistence (with alternating Saturday policy).
-- Target: Production Supabase PostgreSQL (additive & idempotent only)
-- Safety: ZERO DROP / TRUNCATE / DELETE; preserves existing legacy working_days
--         rows and AttendancePolicy.working_days untouched.
-- =============================================================================

SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- 1. Automated Shift Rotation Pattern definitions
CREATE TABLE IF NOT EXISTS "shift_rotation_patterns" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "description" TEXT,
  "department_id" VARCHAR(36),
  "branch_id" VARCHAR(36),
  "cadence_type" VARCHAR(30) NOT NULL DEFAULT 'weekly',
  "rotation_interval_days" INTEGER NOT NULL DEFAULT 7,
  "sequence_shift_ids_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "saturday_policy" VARCHAR(30) NOT NULL DEFAULT 'all_working',
  "working_days_canonical" VARCHAR(100) NOT NULL DEFAULT 'Mon,Tue,Wed,Thu,Fri',
  "effective_from" DATE NOT NULL,
  "effective_to" DATE,
  "auto_generate_days_ahead" INTEGER NOT NULL DEFAULT 30,
  "last_generated_until" DATE,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" VARCHAR(36),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "uq_shift_rotation_patterns_tenant_code" UNIQUE ("tenant_id", "code"),
  CONSTRAINT "chk_shift_rotation_cadence"
    CHECK ("cadence_type" IN ('daily', 'weekly', 'biweekly', 'monthly', 'custom_days')),
  CONSTRAINT "chk_shift_rotation_saturday_policy"
    CHECK ("saturday_policy" IN ('all_working', 'all_off', 'second_fourth_off', 'first_third_off')),
  CONSTRAINT "chk_shift_rotation_interval_positive"
    CHECK ("rotation_interval_days" > 0 AND "auto_generate_days_ahead" >= 1)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shift_rotation_patterns_tenant_id_fkey') THEN
    ALTER TABLE "shift_rotation_patterns"
      ADD CONSTRAINT "shift_rotation_patterns_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shift_rotation_patterns_department_id_fkey') THEN
    ALTER TABLE "shift_rotation_patterns"
      ADD CONSTRAINT "shift_rotation_patterns_department_id_fkey"
      FOREIGN KEY ("department_id") REFERENCES "departments"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shift_rotation_patterns_branch_id_fkey') THEN
    ALTER TABLE "shift_rotation_patterns"
      ADD CONSTRAINT "shift_rotation_patterns_branch_id_fkey"
      FOREIGN KEY ("branch_id") REFERENCES "branches"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_shift_rotation_patterns_tenant_active"
  ON "shift_rotation_patterns" ("tenant_id", "is_active");

CREATE INDEX IF NOT EXISTS "idx_shift_rotation_patterns_tenant_dept"
  ON "shift_rotation_patterns" ("tenant_id", "department_id");

-- 2. Employee-to-ShiftRotationPattern enrollments
CREATE TABLE IF NOT EXISTS "shift_rotation_assignments" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "pattern_id" VARCHAR(36) NOT NULL,
  "employee_id" VARCHAR(36) NOT NULL,
  "start_offset_index" INTEGER NOT NULL DEFAULT 0,
  "effective_from" DATE NOT NULL,
  "effective_to" DATE,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "uq_shift_rotation_assign_pattern_emp_start" UNIQUE ("pattern_id", "employee_id", "effective_from"),
  CONSTRAINT "chk_shift_rotation_assign_offset_nonneg" CHECK ("start_offset_index" >= 0)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shift_rotation_assignments_tenant_id_fkey') THEN
    ALTER TABLE "shift_rotation_assignments"
      ADD CONSTRAINT "shift_rotation_assignments_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shift_rotation_assignments_pattern_id_fkey') THEN
    ALTER TABLE "shift_rotation_assignments"
      ADD CONSTRAINT "shift_rotation_assignments_pattern_id_fkey"
      FOREIGN KEY ("pattern_id") REFERENCES "shift_rotation_patterns"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shift_rotation_assignments_employee_id_fkey') THEN
    ALTER TABLE "shift_rotation_assignments"
      ADD CONSTRAINT "shift_rotation_assignments_employee_id_fkey"
      FOREIGN KEY ("employee_id") REFERENCES "employees"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_shift_rotation_assign_tenant_emp_active"
  ON "shift_rotation_assignments" ("tenant_id", "employee_id", "is_active");

CREATE INDEX IF NOT EXISTS "idx_shift_rotation_assign_tenant_pattern"
  ON "shift_rotation_assignments" ("tenant_id", "pattern_id");

-- 3. Link generated ShiftRoster entries back to their ShiftRotationPattern
ALTER TABLE "shift_rosters"
  ADD COLUMN IF NOT EXISTS "rotation_pattern_id" VARCHAR(36);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shift_rosters_rotation_pattern_id_fkey') THEN
    ALTER TABLE "shift_rosters"
      ADD CONSTRAINT "shift_rosters_rotation_pattern_id_fkey"
      FOREIGN KEY ("rotation_pattern_id") REFERENCES "shift_rotation_patterns"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_shift_rosters_tenant_rotation_pattern"
  ON "shift_rosters" ("tenant_id", "rotation_pattern_id");

-- 4. Canonical working-days & alternating Saturday policy on attendance_policies
ALTER TABLE "attendance_policies"
  ADD COLUMN IF NOT EXISTS "saturday_policy" VARCHAR(30) NOT NULL DEFAULT 'all_working',
  ADD COLUMN IF NOT EXISTS "working_days_canonical_json" JSONB;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_attendance_policies_saturday_policy') THEN
    ALTER TABLE "attendance_policies"
      ADD CONSTRAINT "chk_attendance_policies_saturday_policy"
      CHECK ("saturday_policy" IN ('all_working', 'all_off', 'second_fourth_off', 'first_third_off'));
  END IF;
END $$;

-- Safe deterministic backfill of attendance_policies.working_days_canonical_json (preserves working_days untouched)
UPDATE "attendance_policies"
SET "working_days_canonical_json" = jsonb_build_object(
  'schemaVersion', 1,
  'days', to_jsonb(
    ARRAY(
      SELECT TRIM(token)
      FROM unnest(string_to_array(COALESCE("working_days", 'Mon,Tue,Wed,Thu,Fri'), ',')) AS token
      WHERE TRIM(token) <> ''
    )
  ),
  'saturdayPolicy', COALESCE("saturday_policy", 'all_working')
)
WHERE "working_days_canonical_json" IS NULL;

-- 5. Additive canonical working_days_canonical setting per tenant (preserves legacy working_days rows untouched)
INSERT INTO "settings" (
  "id",
  "scope",
  "scope_id",
  "group",
  "key",
  "value_json",
  "value_type",
  "is_secret",
  "version",
  "updated_by",
  "created_at",
  "updated_at"
)
SELECT
  gen_random_uuid()::varchar(36),
  s."scope",
  s."scope_id",
  'tenant_system_settings',
  'working_days_canonical',
  jsonb_build_object(
    'schemaVersion', 1,
    'legacySource', 'tenant_system_settings.working_days',
    'days', (
      SELECT COALESCE(jsonb_agg(day_label ORDER BY day_ord), '["Mon","Tue","Wed","Thu","Fri"]'::jsonb)
      FROM (VALUES
        (0, 'Sun', 'sunday'),
        (1, 'Mon', 'monday'),
        (2, 'Tue', 'tuesday'),
        (3, 'Wed', 'wednesday'),
        (4, 'Thu', 'thursday'),
        (5, 'Fri', 'friday'),
        (6, 'Sat', 'saturday')
      ) AS d(day_ord, day_label, json_key)
      WHERE jsonb_typeof(s."value_json") = 'object'
        AND LOWER(COALESCE(s."value_json"->>d.json_key, '')) IN ('true', 'full', 'half', 'working', '1')
    ),
    'saturdayPolicy', CASE
      WHEN jsonb_typeof(s."value_json") = 'object'
           AND LOWER(COALESCE(s."value_json"->>'saturday', '')) IN ('true', 'full', 'half', 'working', '1')
        THEN 'all_working'
      ELSE 'all_off'
    END
  ),
  'json',
  false,
  1,
  'migration:fix053',
  NOW(),
  NOW()
FROM "settings" s
WHERE s."scope" = 'TENANT'::"SettingScope"
  AND s."group" = 'tenant_system_settings'
  AND s."key" = 'working_days'
  AND s."scope_id" IS NOT NULL
ON CONFLICT ("scope", "scope_id", "key") DO NOTHING;

RESET statement_timeout;
RESET lock_timeout;
