-- =============================================================================
-- MasterHRMS Target 1 Production Migration — Batch 2 (P2)
-- Scope: FIX-062 — Resignation multi-stage Manager -> HR approval workflow,
--        Designation.noticePeriodDays safeguard, Employee notice/rehire fields,
--        and ExitIntelligenceRecord relational link.
-- Target: Production Supabase PostgreSQL (additive & idempotent only)
-- Safety: ZERO DROP / TRUNCATE / DELETE / destructive ALTER operations.
-- =============================================================================

SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- 1. Designation notice_period_days idempotent guarantee + non-negative bounds check
ALTER TABLE "designations"
  ADD COLUMN IF NOT EXISTS "notice_period_days" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_designations_notice_period_bounds') THEN
    ALTER TABLE "designations"
      ADD CONSTRAINT "chk_designations_notice_period_bounds"
      CHECK ("notice_period_days" IS NULL OR ("notice_period_days" >= 0 AND "notice_period_days" <= 365));
  END IF;
END $$;

-- 2. Employee optional notice period override & rehire eligibility fields for ATS screening
ALTER TABLE "employees"
  ADD COLUMN IF NOT EXISTS "notice_period_days" INTEGER,
  ADD COLUMN IF NOT EXISTS "rehire_eligible" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "rehire_eligibility_notes" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_employees_notice_period_bounds') THEN
    ALTER TABLE "employees"
      ADD CONSTRAINT "chk_employees_notice_period_bounds"
      CHECK ("notice_period_days" IS NULL OR ("notice_period_days" >= 0 AND "notice_period_days" <= 365));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_employees_tenant_rehire_eligible"
  ON "employees" ("tenant_id", "rehire_eligible")
  WHERE "rehire_eligible" IS NOT NULL;

-- 3. Multi-stage Manager -> HR resignation approval & rehire review fields on employee_exits
ALTER TABLE "employee_exits"
  ADD COLUMN IF NOT EXISTS "approval_stage" VARCHAR(40) NOT NULL DEFAULT 'pending_manager_approval',
  ADD COLUMN IF NOT EXISTS "manager_id" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "manager_approval_status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS "manager_approved_by" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "manager_approved_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "manager_remarks" TEXT,
  ADD COLUMN IF NOT EXISTS "hr_approval_status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS "hr_approved_by" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "hr_approved_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "hr_approval_remarks" TEXT,
  ADD COLUMN IF NOT EXISTS "rehire_eligible" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "rehire_eligibility_status" VARCHAR(30) NOT NULL DEFAULT 'pending_review',
  ADD COLUMN IF NOT EXISTS "rehire_eligibility_notes" TEXT,
  ADD COLUMN IF NOT EXISTS "rehire_reviewed_by" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "rehire_reviewed_at" TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_exits_manager_id_fkey') THEN
    ALTER TABLE "employee_exits"
      ADD CONSTRAINT "employee_exits_manager_id_fkey"
      FOREIGN KEY ("manager_id") REFERENCES "employees"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_employee_exits_approval_stage') THEN
    ALTER TABLE "employee_exits"
      ADD CONSTRAINT "chk_employee_exits_approval_stage"
      CHECK ("approval_stage" IN ('pending_manager_approval', 'pending_hr_approval', 'approved', 'rejected', 'withdrawn'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_employee_exits_mgr_approval_status') THEN
    ALTER TABLE "employee_exits"
      ADD CONSTRAINT "chk_employee_exits_mgr_approval_status"
      CHECK ("manager_approval_status" IN ('pending', 'approved', 'rejected', 'bypassed'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_employee_exits_hr_approval_status') THEN
    ALTER TABLE "employee_exits"
      ADD CONSTRAINT "chk_employee_exits_hr_approval_status"
      CHECK ("hr_approval_status" IN ('pending', 'approved', 'rejected'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_employee_exits_rehire_status') THEN
    ALTER TABLE "employee_exits"
      ADD CONSTRAINT "chk_employee_exits_rehire_status"
      CHECK ("rehire_eligibility_status" IN ('pending_review', 'eligible', 'conditional', 'not_eligible'));
  END IF;
END $$;

-- Safe deterministic backfill: already-completed exits are marked approved across both stages
-- (only touches the newly added approval columns on historical completed records; zero overwrite of existing columns)
UPDATE "employee_exits"
SET
  "approval_stage" = 'approved',
  "manager_approval_status" = 'approved',
  "hr_approval_status" = 'approved'
WHERE "status" IN ('completed', 'relieved')
  AND "approval_stage" = 'pending_manager_approval'
  AND "manager_approval_status" = 'pending'
  AND "hr_approval_status" = 'pending';

CREATE INDEX IF NOT EXISTS "idx_employee_exits_tenant_approval_stage"
  ON "employee_exits" ("tenant_id", "approval_stage");

CREATE INDEX IF NOT EXISTS "idx_employee_exits_tenant_mgr_approval"
  ON "employee_exits" ("tenant_id", "manager_id", "manager_approval_status");

CREATE INDEX IF NOT EXISTS "idx_employee_exits_tenant_rehire"
  ON "employee_exits" ("tenant_id", "rehire_eligible", "rehire_eligibility_status");

-- 4. Link exit_intelligence_records.employee_exit_id cleanly to employee_exits
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'exit_intelligence_records_employee_exit_id_fkey') THEN
    ALTER TABLE "exit_intelligence_records"
      ADD CONSTRAINT "exit_intelligence_records_employee_exit_id_fkey"
      FOREIGN KEY ("employee_exit_id") REFERENCES "employee_exits"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_exit_intel_tenant_exit"
  ON "exit_intelligence_records" ("tenant_id", "employee_exit_id");

RESET statement_timeout;
RESET lock_timeout;
