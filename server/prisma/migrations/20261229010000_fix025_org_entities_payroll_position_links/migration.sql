-- =============================================================================
-- MasterHRMS Target 1 Production Migration — Batch 1 (P1)
-- Scope: FIX-025 — Legal Entities, Cost Centers, PayrollRun establishment
--        relationship & Employee workforce position relationship.
-- Target: Production Supabase PostgreSQL (additive & idempotent only)
-- Safety: ZERO DROP / TRUNCATE / DELETE / destructive ALTER operations.
-- =============================================================================

SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- 1. Legal Entities (establishments): enforce tenant-scoped unique code when provided
CREATE UNIQUE INDEX IF NOT EXISTS "uq_establishments_tenant_code"
  ON "establishments" ("tenant_id", "code")
  WHERE "code" IS NOT NULL;

-- 2. Cost Centers (cost_centers): add missing relational FK constraints & department index
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cost_centers_tenant_id_fkey') THEN
    ALTER TABLE "cost_centers"
      ADD CONSTRAINT "cost_centers_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cost_centers_department_id_fkey') THEN
    ALTER TABLE "cost_centers"
      ADD CONSTRAINT "cost_centers_department_id_fkey"
      FOREIGN KEY ("department_id") REFERENCES "departments"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_cost_centers_tenant_department"
  ON "cost_centers" ("tenant_id", "department_id");

-- 3. Workforce Positions (workforce_positions): add optional entity/cost-center links & missing FKs
ALTER TABLE "workforce_positions"
  ADD COLUMN IF NOT EXISTS "establishment_id" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "cost_center_id" VARCHAR(36);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workforce_positions_tenant_id_fkey') THEN
    ALTER TABLE "workforce_positions"
      ADD CONSTRAINT "workforce_positions_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workforce_positions_department_id_fkey') THEN
    ALTER TABLE "workforce_positions"
      ADD CONSTRAINT "workforce_positions_department_id_fkey"
      FOREIGN KEY ("department_id") REFERENCES "departments"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workforce_positions_branch_id_fkey') THEN
    ALTER TABLE "workforce_positions"
      ADD CONSTRAINT "workforce_positions_branch_id_fkey"
      FOREIGN KEY ("branch_id") REFERENCES "branches"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workforce_positions_designation_id_fkey') THEN
    ALTER TABLE "workforce_positions"
      ADD CONSTRAINT "workforce_positions_designation_id_fkey"
      FOREIGN KEY ("designation_id") REFERENCES "designations"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workforce_positions_establishment_id_fkey') THEN
    ALTER TABLE "workforce_positions"
      ADD CONSTRAINT "workforce_positions_establishment_id_fkey"
      FOREIGN KEY ("establishment_id") REFERENCES "establishments"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workforce_positions_cost_center_id_fkey') THEN
    ALTER TABLE "workforce_positions"
      ADD CONSTRAINT "workforce_positions_cost_center_id_fkey"
      FOREIGN KEY ("cost_center_id") REFERENCES "cost_centers"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_wf_pos_tenant_establishment"
  ON "workforce_positions" ("tenant_id", "establishment_id");

CREATE INDEX IF NOT EXISTS "idx_wf_pos_tenant_cost_center"
  ON "workforce_positions" ("tenant_id", "cost_center_id");

-- 4. Payroll Runs (payroll_runs): add nullable establishment_id + FKs + tenant-scoped indexes
ALTER TABLE "payroll_runs"
  ADD COLUMN IF NOT EXISTS "establishment_id" VARCHAR(36);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payroll_runs_establishment_id_fkey') THEN
    ALTER TABLE "payroll_runs"
      ADD CONSTRAINT "payroll_runs_establishment_id_fkey"
      FOREIGN KEY ("establishment_id") REFERENCES "establishments"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payroll_runs_cost_center_id_fkey') THEN
    ALTER TABLE "payroll_runs"
      ADD CONSTRAINT "payroll_runs_cost_center_id_fkey"
      FOREIGN KEY ("cost_center_id") REFERENCES "cost_centers"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_payroll_runs_tenant_establishment"
  ON "payroll_runs" ("tenant_id", "establishment_id");

CREATE INDEX IF NOT EXISTS "idx_payroll_runs_tenant_cost_center"
  ON "payroll_runs" ("tenant_id", "cost_center_id");

-- 5. Employees (employees): add nullable workforce_position_id & primary cost_center_id + FKs + indexes
ALTER TABLE "employees"
  ADD COLUMN IF NOT EXISTS "workforce_position_id" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "cost_center_id" VARCHAR(36);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employees_workforce_position_id_fkey') THEN
    ALTER TABLE "employees"
      ADD CONSTRAINT "employees_workforce_position_id_fkey"
      FOREIGN KEY ("workforce_position_id") REFERENCES "workforce_positions"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employees_cost_center_id_fkey') THEN
    ALTER TABLE "employees"
      ADD CONSTRAINT "employees_cost_center_id_fkey"
      FOREIGN KEY ("cost_center_id") REFERENCES "cost_centers"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_employees_tenant_workforce_position"
  ON "employees" ("tenant_id", "workforce_position_id");

CREATE INDEX IF NOT EXISTS "idx_employees_tenant_establishment"
  ON "employees" ("tenant_id", "establishment_id");

CREATE INDEX IF NOT EXISTS "idx_employees_tenant_cost_center"
  ON "employees" ("tenant_id", "cost_center_id");

RESET statement_timeout;
RESET lock_timeout;
