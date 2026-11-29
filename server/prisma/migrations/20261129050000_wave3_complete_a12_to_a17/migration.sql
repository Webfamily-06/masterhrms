-- Wave 3 Complete (A12 Succession/Skills, A13 EWA, A15 Vernacular, A16 Enterprise Integrations, A17 Plant Ops)
-- Purely additive & idempotent PostgreSQL migration.

CREATE TABLE IF NOT EXISTS "competency_skills" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "name" VARCHAR(150) NOT NULL,
  "category" VARCHAR(40) NOT NULL DEFAULT 'technical',
  "description" TEXT,
  "target_level" INTEGER NOT NULL DEFAULT 4,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_comp_skill_tenant_name" UNIQUE ("tenant_id", "name")
);

CREATE TABLE IF NOT EXISTS "employee_skill_assessments" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "skill_id" VARCHAR(36) NOT NULL REFERENCES "competency_skills"("id") ON DELETE CASCADE,
  "current_level" INTEGER NOT NULL DEFAULT 3,
  "target_level" INTEGER NOT NULL DEFAULT 4,
  "assessed_by" VARCHAR(150),
  "notes" TEXT,
  "assessed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_emp_skill_assess" UNIQUE ("employee_id", "skill_id")
);
CREATE INDEX IF NOT EXISTS "idx_emp_skill_tenant_emp" ON "employee_skill_assessments"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "succession_critical_roles" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "role_title" VARCHAR(180) NOT NULL,
  "department_id" VARCHAR(36) REFERENCES "departments"("id") ON DELETE SET NULL,
  "incumbent_employee_id" VARCHAR(36) REFERENCES "employees"("id") ON DELETE SET NULL,
  "criticality" VARCHAR(40) NOT NULL DEFAULT 'mission_critical',
  "risk_of_loss" VARCHAR(20) NOT NULL DEFAULT 'medium',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_succ_roles_tenant" ON "succession_critical_roles"("tenant_id");

CREATE TABLE IF NOT EXISTS "succession_nominations" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "critical_role_id" VARCHAR(36) NOT NULL REFERENCES "succession_critical_roles"("id") ON DELETE CASCADE,
  "candidate_employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "readiness_horizon" VARCHAR(30) NOT NULL DEFAULT '1_2_years',
  "nine_box_cell" VARCHAR(40),
  "development_plan_notes" TEXT,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_succ_nom_tenant_role" ON "succession_nominations"("tenant_id", "critical_role_id");

CREATE TABLE IF NOT EXISTS "ewa_policy_configs" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL UNIQUE REFERENCES "tenants"("id") ON DELETE CASCADE,
  "max_drawdown_pct_of_earned" DECIMAL(5,2) NOT NULL DEFAULT 50,
  "flat_convenience_fee_inr" DECIMAL(10,2) NOT NULL DEFAULT 49,
  "min_days_worked_required" INTEGER NOT NULL DEFAULT 5,
  "payout_adapter" VARCHAR(60) NOT NULL DEFAULT 'sandbox_ewa_imps_v1',
  "auto_recover_in_payroll" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ewa_drawdown_requests" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "request_code" VARCHAR(60) NOT NULL,
  "period_month" INTEGER NOT NULL,
  "period_year" INTEGER NOT NULL,
  "days_worked_so_far" INTEGER NOT NULL,
  "earned_wage_accrued_inr" DECIMAL(12,2) NOT NULL,
  "max_eligible_inr" DECIMAL(12,2) NOT NULL,
  "requested_amount_inr" DECIMAL(12,2) NOT NULL,
  "convenience_fee_inr" DECIMAL(10,2) NOT NULL,
  "net_disbursed_inr" DECIMAL(12,2) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'requested',
  "payout_utr" VARCHAR(80),
  "disbursed_at" TIMESTAMP(3),
  "recovered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_ewa_req_tenant_period" ON "ewa_drawdown_requests"("tenant_id", "period_year", "period_month");
CREATE INDEX IF NOT EXISTS "idx_ewa_req_tenant_emp" ON "ewa_drawdown_requests"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "vernacular_preferences" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL UNIQUE REFERENCES "employees"("id") ON DELETE CASCADE,
  "preferred_locale" VARCHAR(10) NOT NULL DEFAULT 'en',
  "icon_first_mode" BOOLEAN NOT NULL DEFAULT true,
  "voice_prompts_enabled" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_vern_pref_tenant_locale" ON "vernacular_preferences"("tenant_id", "preferred_locale");

CREATE TABLE IF NOT EXISTS "enterprise_integration_configs" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "integration_key" VARCHAR(60) NOT NULL,
  "display_name" VARCHAR(160) NOT NULL,
  "category" VARCHAR(40) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'sandbox',
  "config_json" JSONB,
  "last_sync_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_ent_integ_tenant_key" UNIQUE ("tenant_id", "integration_key")
);

CREATE TABLE IF NOT EXISTS "integration_export_jobs" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "integration_key" VARCHAR(60) NOT NULL,
  "export_type" VARCHAR(50) NOT NULL,
  "period_label" VARCHAR(40) NOT NULL,
  "record_count" INTEGER NOT NULL DEFAULT 0,
  "total_amount_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "payload_preview" TEXT NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'generated',
  "created_by" VARCHAR(150),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_integ_export_tenant_created" ON "integration_export_jobs"("tenant_id", "created_at");

CREATE TABLE IF NOT EXISTS "plant_visitor_passes" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "branch_id" VARCHAR(36) REFERENCES "branches"("id") ON DELETE SET NULL,
  "pass_number" VARCHAR(60) NOT NULL,
  "visitor_name" VARCHAR(160) NOT NULL,
  "company_name" VARCHAR(180),
  "phone" VARCHAR(40) NOT NULL,
  "host_employee_id" VARCHAR(36) REFERENCES "employees"("id") ON DELETE SET NULL,
  "purpose" VARCHAR(200) NOT NULL,
  "vehicle_number" VARCHAR(40),
  "safety_briefing_done" BOOLEAN NOT NULL DEFAULT true,
  "status" VARCHAR(30) NOT NULL DEFAULT 'checked_in',
  "check_in_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "check_out_at" TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "idx_plant_vis_tenant_status" ON "plant_visitor_passes"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "canteen_meal_logs" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "branch_id" VARCHAR(36) REFERENCES "branches"("id") ON DELETE SET NULL,
  "meal_date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "meal_type" VARCHAR(30) NOT NULL DEFAULT 'lunch',
  "full_price_inr" DECIMAL(8,2) NOT NULL DEFAULT 80,
  "subsidy_inr" DECIMAL(8,2) NOT NULL DEFAULT 50,
  "employee_deduction_inr" DECIMAL(8,2) NOT NULL DEFAULT 30,
  "billing_month" VARCHAR(10) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_canteen_tenant_month" ON "canteen_meal_logs"("tenant_id", "billing_month");
CREATE INDEX IF NOT EXISTS "idx_canteen_tenant_emp" ON "canteen_meal_logs"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "ppe_uniform_issues" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "item_type" VARCHAR(50) NOT NULL,
  "size_label" VARCHAR(30),
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "issued_at" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "renewal_due_at" DATE NOT NULL,
  "condition" VARCHAR(30) NOT NULL DEFAULT 'issued',
  "remarks" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_ppe_tenant_emp" ON "ppe_uniform_issues"("tenant_id", "employee_id");
CREATE INDEX IF NOT EXISTS "idx_ppe_tenant_renewal" ON "ppe_uniform_issues"("tenant_id", "renewal_due_at");
