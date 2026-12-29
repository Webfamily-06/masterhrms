-- =============================================================================
-- MasterHRMS Target 1 Production Migration — Batch 1 (P1)
-- Scope: FIX-039 — EmployeeEducation and EmployeeExperience normalized tables
--        (Section G Employee Dossier persistence).
-- Target: Production Supabase PostgreSQL (additive & idempotent only)
-- Safety: ZERO DROP / TRUNCATE / DELETE / destructive ALTER operations.
-- =============================================================================

SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- 1. Normalized academic & professional qualifications per employee
CREATE TABLE IF NOT EXISTS "employee_educations" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "employee_id" VARCHAR(36) NOT NULL,
  "qualification" VARCHAR(150) NOT NULL,
  "institution" VARCHAR(200) NOT NULL,
  "university" VARCHAR(200),
  "specialization" VARCHAR(150),
  "start_year" INTEGER,
  "year_of_completion" INTEGER,
  "grade_or_percentage" VARCHAR(40),
  "certificate_url" VARCHAR(500),
  "is_highest" BOOLEAN NOT NULL DEFAULT false,
  "is_verified" BOOLEAN NOT NULL DEFAULT false,
  "verified_by" VARCHAR(36),
  "verified_at" TIMESTAMPTZ,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_employee_educations_years"
    CHECK (
      ("start_year" IS NULL OR ("start_year" >= 1950 AND "start_year" <= 2100))
      AND ("year_of_completion" IS NULL OR ("year_of_completion" >= 1950 AND "year_of_completion" <= 2100))
      AND ("start_year" IS NULL OR "year_of_completion" IS NULL OR "year_of_completion" >= "start_year")
    )
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_educations_tenant_id_fkey') THEN
    ALTER TABLE "employee_educations"
      ADD CONSTRAINT "employee_educations_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_educations_employee_id_fkey') THEN
    ALTER TABLE "employee_educations"
      ADD CONSTRAINT "employee_educations_employee_id_fkey"
      FOREIGN KEY ("employee_id") REFERENCES "employees"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_employee_educations_tenant_emp"
  ON "employee_educations" ("tenant_id", "employee_id");

CREATE INDEX IF NOT EXISTS "idx_employee_educations_tenant_emp_year"
  ON "employee_educations" ("tenant_id", "employee_id", "year_of_completion");

-- 2. Normalized prior employment history per employee
CREATE TABLE IF NOT EXISTS "employee_experiences" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "employee_id" VARCHAR(36) NOT NULL,
  "previous_employer" VARCHAR(200) NOT NULL,
  "previous_designation" VARCHAR(150) NOT NULL,
  "department" VARCHAR(120),
  "location" VARCHAR(150),
  "start_date" DATE NOT NULL,
  "end_date" DATE,
  "is_current" BOOLEAN NOT NULL DEFAULT false,
  "last_drawn_ctc_inr" NUMERIC(14, 2),
  "responsibilities" TEXT,
  "reason_for_leaving" TEXT,
  "experience_letter_url" VARCHAR(500),
  "relieving_letter_url" VARCHAR(500),
  "is_verified" BOOLEAN NOT NULL DEFAULT false,
  "verified_by" VARCHAR(36),
  "verified_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_employee_experiences_dates"
    CHECK ("end_date" IS NULL OR "end_date" >= "start_date"),
  CONSTRAINT "chk_employee_experiences_ctc_nonneg"
    CHECK ("last_drawn_ctc_inr" IS NULL OR "last_drawn_ctc_inr" >= 0)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_experiences_tenant_id_fkey') THEN
    ALTER TABLE "employee_experiences"
      ADD CONSTRAINT "employee_experiences_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_experiences_employee_id_fkey') THEN
    ALTER TABLE "employee_experiences"
      ADD CONSTRAINT "employee_experiences_employee_id_fkey"
      FOREIGN KEY ("employee_id") REFERENCES "employees"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_employee_experiences_tenant_emp"
  ON "employee_experiences" ("tenant_id", "employee_id");

CREATE INDEX IF NOT EXISTS "idx_employee_experiences_tenant_emp_start"
  ON "employee_experiences" ("tenant_id", "employee_id", "start_date");

RESET statement_timeout;
RESET lock_timeout;
