-- =============================================================================
-- MasterHRMS Target 1 Production Migration — Batch 2 (P2)
-- Scope: FIX-058 — KRA definitions library, Employee KRA assignments,
--        100% weightage validation guard, and 360-degree peer-nomination
--        manager approval persistence.
-- Target: Production Supabase PostgreSQL (additive & idempotent only)
-- Safety: ZERO DROP / TRUNCATE / DELETE / destructive ALTER operations.
-- =============================================================================

SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- 1. Tenant-scoped KRA Definition library (optionally linked to department & designation)
CREATE TABLE IF NOT EXISTS "kra_definitions" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "category" VARCHAR(80) NOT NULL DEFAULT 'core',
  "department_id" VARCHAR(36),
  "designation_id" VARCHAR(36),
  "default_weightage_pct" NUMERIC(5, 2) NOT NULL DEFAULT 20.00,
  "measurement_criteria" TEXT,
  "target_metric" VARCHAR(150),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" VARCHAR(36),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "uq_kra_definitions_tenant_code" UNIQUE ("tenant_id", "code"),
  CONSTRAINT "chk_kra_definitions_weightage"
    CHECK ("default_weightage_pct" > 0 AND "default_weightage_pct" <= 100)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kra_definitions_tenant_id_fkey') THEN
    ALTER TABLE "kra_definitions"
      ADD CONSTRAINT "kra_definitions_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kra_definitions_department_id_fkey') THEN
    ALTER TABLE "kra_definitions"
      ADD CONSTRAINT "kra_definitions_department_id_fkey"
      FOREIGN KEY ("department_id") REFERENCES "departments"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kra_definitions_designation_id_fkey') THEN
    ALTER TABLE "kra_definitions"
      ADD CONSTRAINT "kra_definitions_designation_id_fkey"
      FOREIGN KEY ("designation_id") REFERENCES "designations"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_kra_definitions_tenant_active"
  ON "kra_definitions" ("tenant_id", "is_active");

CREATE INDEX IF NOT EXISTS "idx_kra_definitions_tenant_dept_desig"
  ON "kra_definitions" ("tenant_id", "department_id", "designation_id");

-- 2. Per-employee per-cycle KRA Assignments with weightage & rating tracking
CREATE TABLE IF NOT EXISTS "employee_kra_assignments" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "cycle_id" VARCHAR(36) NOT NULL,
  "participant_id" VARCHAR(36),
  "employee_id" VARCHAR(36) NOT NULL,
  "kra_definition_id" VARCHAR(36),
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "target_metric" VARCHAR(150),
  "weightage_pct" NUMERIC(5, 2) NOT NULL,
  "self_rating" NUMERIC(4, 2),
  "manager_rating" NUMERIC(4, 2),
  "weighted_score" NUMERIC(6, 2),
  "status" VARCHAR(30) NOT NULL DEFAULT 'draft',
  "weightage_validated_at" TIMESTAMPTZ,
  "assigned_by" VARCHAR(36),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_emp_kra_weightage_range"
    CHECK ("weightage_pct" > 0 AND "weightage_pct" <= 100),
  CONSTRAINT "chk_emp_kra_self_rating"
    CHECK ("self_rating" IS NULL OR ("self_rating" >= 0 AND "self_rating" <= 5)),
  CONSTRAINT "chk_emp_kra_mgr_rating"
    CHECK ("manager_rating" IS NULL OR ("manager_rating" >= 0 AND "manager_rating" <= 5)),
  CONSTRAINT "chk_emp_kra_status"
    CHECK ("status" IN ('draft', 'active', 'locked', 'evaluated', 'cancelled'))
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_kra_assignments_tenant_id_fkey') THEN
    ALTER TABLE "employee_kra_assignments"
      ADD CONSTRAINT "employee_kra_assignments_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_kra_assignments_cycle_id_fkey') THEN
    ALTER TABLE "employee_kra_assignments"
      ADD CONSTRAINT "employee_kra_assignments_cycle_id_fkey"
      FOREIGN KEY ("cycle_id") REFERENCES "appraisal_cycles"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_kra_assignments_participant_id_fkey') THEN
    ALTER TABLE "employee_kra_assignments"
      ADD CONSTRAINT "employee_kra_assignments_participant_id_fkey"
      FOREIGN KEY ("participant_id") REFERENCES "appraisal_participants"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_kra_assignments_employee_id_fkey') THEN
    ALTER TABLE "employee_kra_assignments"
      ADD CONSTRAINT "employee_kra_assignments_employee_id_fkey"
      FOREIGN KEY ("employee_id") REFERENCES "employees"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_kra_assignments_kra_definition_id_fkey') THEN
    ALTER TABLE "employee_kra_assignments"
      ADD CONSTRAINT "employee_kra_assignments_kra_definition_id_fkey"
      FOREIGN KEY ("kra_definition_id") REFERENCES "kra_definitions"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_emp_kra_assignments_tenant_cycle_emp"
  ON "employee_kra_assignments" ("tenant_id", "cycle_id", "employee_id");

CREATE INDEX IF NOT EXISTS "idx_emp_kra_assignments_tenant_participant"
  ON "employee_kra_assignments" ("tenant_id", "participant_id");

CREATE INDEX IF NOT EXISTS "idx_emp_kra_assignments_tenant_kra_def"
  ON "employee_kra_assignments" ("tenant_id", "kra_definition_id");

-- 3. DB-level weightage cap guard (prevents total > 100% per employee per cycle) + exact-100% verifier function
CREATE OR REPLACE FUNCTION "fn_guard_employee_kra_weightage_cap"()
RETURNS TRIGGER AS $$
DECLARE
  v_other_total NUMERIC(7, 2);
BEGIN
  IF NEW."status" = 'cancelled' THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM("weightage_pct"), 0)
    INTO v_other_total
  FROM "employee_kra_assignments"
  WHERE "tenant_id" = NEW."tenant_id"
    AND "cycle_id" = NEW."cycle_id"
    AND "employee_id" = NEW."employee_id"
    AND "status" <> 'cancelled'
    AND "id" <> NEW."id";

  IF (v_other_total + NEW."weightage_pct") > 100.00 THEN
    RAISE EXCEPTION 'KRA total weightage for employee % in cycle % cannot exceed 100%% (existing: %%, attempted: %%)',
      NEW."employee_id", NEW."cycle_id", v_other_total, NEW."weightage_pct"
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_employee_kra_assignments_weightage_cap') THEN
    CREATE TRIGGER "trg_employee_kra_assignments_weightage_cap"
      BEFORE INSERT OR UPDATE OF "weightage_pct", "status", "cycle_id", "employee_id"
      ON "employee_kra_assignments"
      FOR EACH ROW
      EXECUTE FUNCTION "fn_guard_employee_kra_weightage_cap"();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION "fn_validate_employee_kra_weightage_sum"(
  p_tenant_id VARCHAR(36),
  p_cycle_id VARCHAR(36),
  p_employee_id VARCHAR(36)
)
RETURNS BOOLEAN AS $$
DECLARE
  v_total NUMERIC(7, 2);
BEGIN
  SELECT COALESCE(SUM("weightage_pct"), 0)
    INTO v_total
  FROM "employee_kra_assignments"
  WHERE "tenant_id" = p_tenant_id
    AND "cycle_id" = p_cycle_id
    AND "employee_id" = p_employee_id
    AND "status" <> 'cancelled';

  RETURN ABS(v_total - 100.00) <= 0.01;
END;
$$ LANGUAGE plpgsql STABLE;

-- 4. Manager Peer-Nomination Approval persistence on appraisal_peer_feedback
ALTER TABLE "appraisal_peer_feedback"
  ADD COLUMN IF NOT EXISTS "nomination_status" VARCHAR(35) NOT NULL DEFAULT 'pending_manager_approval',
  ADD COLUMN IF NOT EXISTS "nominated_by_id" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "nominated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS "manager_approved_by_id" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "manager_approved_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "manager_rejection_reason" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_appraisal_peer_nomination_status') THEN
    ALTER TABLE "appraisal_peer_feedback"
      ADD CONSTRAINT "chk_appraisal_peer_nomination_status"
      CHECK ("nomination_status" IN ('pending_manager_approval', 'approved', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_appraisal_peer_fb_tenant_nomination"
  ON "appraisal_peer_feedback" ("tenant_id", "participant_id", "nomination_status");

RESET statement_timeout;
RESET lock_timeout;
