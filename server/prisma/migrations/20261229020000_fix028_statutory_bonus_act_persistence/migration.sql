-- =============================================================================
-- MasterHRMS Target 1 Production Migration — Batch 1 (P1)
-- Scope: FIX-028 — Payment of Bonus Act, 1965 Statutory Bonus Policy,
--        Annual Bonus Run & Employee Register persistence (Forms A, B, C, D).
-- Target: Production Supabase PostgreSQL (additive & idempotent only)
-- Safety: ZERO DROP / TRUNCATE / DELETE / destructive ALTER operations.
-- =============================================================================

SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- 1. Effective-date statutory bonus policy (tenant + optional establishment override)
CREATE TABLE IF NOT EXISTS "statutory_bonus_policies" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "establishment_id" VARCHAR(36),
  "name" VARCHAR(150) NOT NULL,
  "effective_from" DATE NOT NULL,
  "effective_to" DATE,
  "eligibility_ceiling_monthly_inr" NUMERIC(12, 2) NOT NULL DEFAULT 21000.00,
  "calculation_ceiling_monthly_inr" NUMERIC(12, 2) NOT NULL DEFAULT 7000.00,
  "state_code" VARCHAR(10),
  "state_scheduled_min_monthly_wage_inr" NUMERIC(12, 2),
  "min_days_worked" INTEGER NOT NULL DEFAULT 30,
  "standard_working_days" INTEGER NOT NULL DEFAULT 300,
  "min_bonus_pct" NUMERIC(5, 2) NOT NULL DEFAULT 8.33,
  "max_bonus_pct" NUMERIC(5, 2) NOT NULL DEFAULT 20.00,
  "declared_bonus_pct" NUMERIC(5, 2) NOT NULL DEFAULT 8.33,
  "is_company_other_than_banking" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" VARCHAR(36),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_bonus_policy_pct_bounds"
    CHECK ("min_bonus_pct" >= 0 AND "max_bonus_pct" >= "min_bonus_pct" AND "declared_bonus_pct" >= "min_bonus_pct" AND "declared_bonus_pct" <= "max_bonus_pct"),
  CONSTRAINT "chk_bonus_policy_days_positive"
    CHECK ("min_days_worked" >= 0 AND "standard_working_days" > 0)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'statutory_bonus_policies_tenant_id_fkey') THEN
    ALTER TABLE "statutory_bonus_policies"
      ADD CONSTRAINT "statutory_bonus_policies_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'statutory_bonus_policies_establishment_id_fkey') THEN
    ALTER TABLE "statutory_bonus_policies"
      ADD CONSTRAINT "statutory_bonus_policies_establishment_id_fkey"
      FOREIGN KEY ("establishment_id") REFERENCES "establishments"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_statutory_bonus_policies_tenant_active"
  ON "statutory_bonus_policies" ("tenant_id", "is_active");

CREATE INDEX IF NOT EXISTS "idx_statutory_bonus_policies_tenant_est_eff"
  ON "statutory_bonus_policies" ("tenant_id", "establishment_id", "effective_from");

-- 2. Annual Bonus Run (persists Form A Allocable Surplus, Form B Set-On/Set-Off, Form D Return totals)
CREATE TABLE IF NOT EXISTS "statutory_bonus_runs" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "policy_id" VARCHAR(36) NOT NULL,
  "establishment_id" VARCHAR(36),
  "payroll_run_id" VARCHAR(36),
  "accounting_year" VARCHAR(20) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'draft',
  "declared_bonus_pct" NUMERIC(5, 2) NOT NULL DEFAULT 8.33,
  "available_surplus_inr" NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
  "allocable_surplus_inr" NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
  "allocable_surplus_pct" NUMERIC(5, 2) NOT NULL DEFAULT 60.00,
  "prior_set_on_inr" NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
  "prior_set_off_inr" NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
  "carry_forward_set_on_inr" NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
  "carry_forward_set_off_inr" NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
  "total_employees_considered" INTEGER NOT NULL DEFAULT 0,
  "eligible_employee_count" INTEGER NOT NULL DEFAULT 0,
  "ineligible_employee_count" INTEGER NOT NULL DEFAULT 0,
  "total_bonus_payable_inr" NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
  "total_deductions_inr" NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
  "form_a_json" JSONB,
  "form_b_json" JSONB,
  "form_d_json" JSONB,
  "approved_by" VARCHAR(36),
  "approved_at" TIMESTAMPTZ,
  "locked_at" TIMESTAMPTZ,
  "paid_at" TIMESTAMPTZ,
  "notes" TEXT,
  "created_by" VARCHAR(36),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_bonus_run_status"
    CHECK ("status" IN ('draft', 'calculated', 'approved', 'locked', 'paid', 'cancelled'))
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'statutory_bonus_runs_tenant_id_fkey') THEN
    ALTER TABLE "statutory_bonus_runs"
      ADD CONSTRAINT "statutory_bonus_runs_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'statutory_bonus_runs_policy_id_fkey') THEN
    ALTER TABLE "statutory_bonus_runs"
      ADD CONSTRAINT "statutory_bonus_runs_policy_id_fkey"
      FOREIGN KEY ("policy_id") REFERENCES "statutory_bonus_policies"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'statutory_bonus_runs_establishment_id_fkey') THEN
    ALTER TABLE "statutory_bonus_runs"
      ADD CONSTRAINT "statutory_bonus_runs_establishment_id_fkey"
      FOREIGN KEY ("establishment_id") REFERENCES "establishments"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'statutory_bonus_runs_payroll_run_id_fkey') THEN
    ALTER TABLE "statutory_bonus_runs"
      ADD CONSTRAINT "statutory_bonus_runs_payroll_run_id_fkey"
      FOREIGN KEY ("payroll_run_id") REFERENCES "payroll_runs"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_statutory_bonus_runs_tenant_fy_est"
  ON "statutory_bonus_runs" ("tenant_id", "accounting_year", COALESCE("establishment_id", '__default__'));

CREATE INDEX IF NOT EXISTS "idx_statutory_bonus_runs_tenant_status"
  ON "statutory_bonus_runs" ("tenant_id", "status");

CREATE INDEX IF NOT EXISTS "idx_statutory_bonus_runs_tenant_fy"
  ON "statutory_bonus_runs" ("tenant_id", "accounting_year");

-- 3. Form C Per-Employee Statutory Bonus Register
CREATE TABLE IF NOT EXISTS "statutory_bonus_entries" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "bonus_run_id" VARCHAR(36) NOT NULL,
  "employee_id" VARCHAR(36) NOT NULL,
  "eligible" BOOLEAN NOT NULL DEFAULT true,
  "disqualified_under_sec9" BOOLEAN NOT NULL DEFAULT false,
  "ineligibility_reason" TEXT,
  "monthly_wage_inr" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "calculation_base_monthly_inr" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "working_days_in_year" INTEGER NOT NULL DEFAULT 0,
  "standard_working_days" INTEGER NOT NULL DEFAULT 300,
  "annual_calculation_wage_inr" NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  "bonus_pct_applied" NUMERIC(5, 2) NOT NULL DEFAULT 8.33,
  "gross_bonus_payable_inr" NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  "interim_bonus_paid_inr" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "puja_or_customary_paid_inr" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "misconduct_loss_deduction_inr" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "total_deductions_inr" NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  "net_bonus_payable_inr" NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  "payout_status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "paid_at" TIMESTAMPTZ,
  "payment_reference" VARCHAR(120),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "uq_statutory_bonus_entries_run_emp" UNIQUE ("bonus_run_id", "employee_id"),
  CONSTRAINT "chk_bonus_entry_payout_status"
    CHECK ("payout_status" IN ('pending', 'approved', 'paid', 'held', 'waived'))
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'statutory_bonus_entries_tenant_id_fkey') THEN
    ALTER TABLE "statutory_bonus_entries"
      ADD CONSTRAINT "statutory_bonus_entries_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'statutory_bonus_entries_bonus_run_id_fkey') THEN
    ALTER TABLE "statutory_bonus_entries"
      ADD CONSTRAINT "statutory_bonus_entries_bonus_run_id_fkey"
      FOREIGN KEY ("bonus_run_id") REFERENCES "statutory_bonus_runs"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'statutory_bonus_entries_employee_id_fkey') THEN
    ALTER TABLE "statutory_bonus_entries"
      ADD CONSTRAINT "statutory_bonus_entries_employee_id_fkey"
      FOREIGN KEY ("employee_id") REFERENCES "employees"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_statutory_bonus_entries_tenant_run"
  ON "statutory_bonus_entries" ("tenant_id", "bonus_run_id");

CREATE INDEX IF NOT EXISTS "idx_statutory_bonus_entries_tenant_emp"
  ON "statutory_bonus_entries" ("tenant_id", "employee_id");

RESET statement_timeout;
RESET lock_timeout;
