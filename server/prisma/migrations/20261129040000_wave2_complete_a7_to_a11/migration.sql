-- Wave 2 Complete (A7 Benefits, A8 POSH & Calendar, A9 Workforce Planning, A10 Exit 2.0, A11 CLRA)
-- Purely additive & idempotent PostgreSQL migration.

CREATE TABLE IF NOT EXISTS "benefit_plans" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "name" VARCHAR(180) NOT NULL,
  "plan_type" VARCHAR(40) NOT NULL DEFAULT 'gmc_health',
  "insurer_name" VARCHAR(160),
  "policy_number" VARCHAR(80),
  "base_sum_insured" DECIMAL(12,2) NOT NULL DEFAULT 500000,
  "employer_contribution_annual" DECIMAL(12,2) NOT NULL DEFAULT 12000,
  "employee_top_up_rate_pct" DECIMAL(5,2) NOT NULL DEFAULT 1.25,
  "max_dependents" INTEGER NOT NULL DEFAULT 5,
  "enrollment_open_until" DATE,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_benefit_plans_tenant_status" ON "benefit_plans"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "employee_benefit_enrollments" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "benefit_plan_id" VARCHAR(36) NOT NULL REFERENCES "benefit_plans"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "base_sum_insured" DECIMAL(12,2) NOT NULL,
  "top_up_sum_insured" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "annual_employee_deduction" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "monthly_payroll_deduction" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "employer_nps_pct" DECIMAL(5,2),
  "dependents_json" JSONB,
  "ecard_number" VARCHAR(80),
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_emp_ben_enr_tenant_emp" ON "employee_benefit_enrollments"("tenant_id", "employee_id");
CREATE INDEX IF NOT EXISTS "idx_emp_ben_enr_tenant_plan" ON "employee_benefit_enrollments"("tenant_id", "benefit_plan_id");

CREATE TABLE IF NOT EXISTS "benefit_claims" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "enrollment_id" VARCHAR(36) NOT NULL REFERENCES "employee_benefit_enrollments"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "claim_number" VARCHAR(60) NOT NULL,
  "hospital_name" VARCHAR(180) NOT NULL,
  "admission_date" DATE NOT NULL,
  "claim_amount" DECIMAL(12,2) NOT NULL,
  "approved_amount" DECIMAL(12,2),
  "claim_type" VARCHAR(30) NOT NULL DEFAULT 'cashless',
  "status" VARCHAR(30) NOT NULL DEFAULT 'submitted',
  "remarks" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_benefit_claims_tenant_status" ON "benefit_claims"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "idx_benefit_claims_tenant_emp" ON "benefit_claims"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "esop_grants" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "grant_code" VARCHAR(60) NOT NULL,
  "grant_date" DATE NOT NULL,
  "total_options" INTEGER NOT NULL,
  "exercise_price_inr" DECIMAL(12,2) NOT NULL,
  "fair_market_value_inr" DECIMAL(12,2) NOT NULL,
  "vesting_months" INTEGER NOT NULL DEFAULT 48,
  "cliff_months" INTEGER NOT NULL DEFAULT 12,
  "vesting_frequency" VARCHAR(20) NOT NULL DEFAULT 'monthly',
  "exercised_options" INTEGER NOT NULL DEFAULT 0,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_esop_grants_tenant_emp" ON "esop_grants"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "posh_icc_members" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) REFERENCES "employees"("id") ON DELETE SET NULL,
  "full_name" VARCHAR(160) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(40),
  "icc_role" VARCHAR(40) NOT NULL DEFAULT 'internal_member',
  "organization_name" VARCHAR(180),
  "appointed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "term_ends_at" DATE,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_posh_icc_tenant_active" ON "posh_icc_members"("tenant_id", "is_active");

CREATE TABLE IF NOT EXISTS "posh_complaint_cases" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "case_code" VARCHAR(50) NOT NULL UNIQUE,
  "complainant_employee_id" VARCHAR(36) REFERENCES "employees"("id") ON DELETE SET NULL,
  "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
  "respondent_name" VARCHAR(180) NOT NULL,
  "incident_date" DATE NOT NULL,
  "reported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "inquiry_deadline_at" TIMESTAMP(3) NOT NULL,
  "summary" TEXT NOT NULL,
  "conciliation_requested" BOOLEAN NOT NULL DEFAULT false,
  "status" VARCHAR(40) NOT NULL DEFAULT 'received',
  "interim_relief_json" JSONB,
  "findings_summary" TEXT,
  "action_recommended" TEXT,
  "closed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_posh_cases_tenant_status" ON "posh_complaint_cases"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "idx_posh_cases_tenant_deadline" ON "posh_complaint_cases"("tenant_id", "inquiry_deadline_at");

CREATE TABLE IF NOT EXISTS "statutory_calendar_tasks" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "establishment_id" VARCHAR(36) REFERENCES "establishments"("id") ON DELETE SET NULL,
  "compliance_type" VARCHAR(50) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "period_label" VARCHAR(60) NOT NULL,
  "due_date" DATE NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'upcoming',
  "challan_ref" VARCHAR(120),
  "filed_by" VARCHAR(150),
  "filed_at" TIMESTAMP(3),
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_stat_cal_tenant_due" ON "statutory_calendar_tasks"("tenant_id", "due_date");
CREATE INDEX IF NOT EXISTS "idx_stat_cal_tenant_status" ON "statutory_calendar_tasks"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "workforce_positions" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "position_code" VARCHAR(60) NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "department_id" VARCHAR(36) REFERENCES "departments"("id") ON DELETE SET NULL,
  "branch_id" VARCHAR(36) REFERENCES "branches"("id") ON DELETE SET NULL,
  "designation_id" VARCHAR(36) REFERENCES "designations"("id") ON DELETE SET NULL,
  "fiscal_year" VARCHAR(20) NOT NULL DEFAULT '2026-27',
  "sanctioned_headcount" INTEGER NOT NULL DEFAULT 1,
  "filled_headcount" INTEGER NOT NULL DEFAULT 0,
  "budgeted_annual_ctc_per_seat" DECIMAL(12,2) NOT NULL,
  "total_budget_amount" DECIMAL(14,2) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_wf_pos_tenant_code" UNIQUE ("tenant_id", "position_code")
);
CREATE INDEX IF NOT EXISTS "idx_wf_pos_tenant_fy" ON "workforce_positions"("tenant_id", "fiscal_year");

CREATE TABLE IF NOT EXISTS "manpower_requisitions" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "requisition_code" VARCHAR(60) NOT NULL,
  "position_id" VARCHAR(36) REFERENCES "workforce_positions"("id") ON DELETE SET NULL,
  "department_id" VARCHAR(36) REFERENCES "departments"("id") ON DELETE SET NULL,
  "branch_id" VARCHAR(36) REFERENCES "branches"("id") ON DELETE SET NULL,
  "designation_id" VARCHAR(36) REFERENCES "designations"("id") ON DELETE SET NULL,
  "role_title" VARCHAR(180) NOT NULL,
  "requisition_type" VARCHAR(40) NOT NULL DEFAULT 'new_budgeted',
  "openings_count" INTEGER NOT NULL DEFAULT 1,
  "target_annual_ctc" DECIMAL(12,2) NOT NULL,
  "justification" TEXT,
  "requested_by_id" VARCHAR(150),
  "status" VARCHAR(30) NOT NULL DEFAULT 'pending_approval',
  "approved_by" VARCHAR(150),
  "approved_at" TIMESTAMP(3),
  "linked_job_posting_id" VARCHAR(36),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_mp_req_tenant_status" ON "manpower_requisitions"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "exit_intelligence_records" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "employee_exit_id" VARCHAR(36),
  "employee_name" VARCHAR(180) NOT NULL,
  "employee_code" VARCHAR(60) NOT NULL,
  "department_name" VARCHAR(150),
  "last_working_day" DATE NOT NULL,
  "required_notice_days" INTEGER NOT NULL DEFAULT 60,
  "served_notice_days" INTEGER NOT NULL DEFAULT 60,
  "shortfall_days" INTEGER NOT NULL DEFAULT 0,
  "monthly_base_salary" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "buyout_amount_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "buyout_direction" VARCHAR(30) NOT NULL DEFAULT 'none',
  "primary_exit_reason" VARCHAR(50) NOT NULL DEFAULT 'career_growth',
  "overall_experience_rating" INTEGER,
  "manager_rating" INTEGER,
  "would_recommend_company" BOOLEAN,
  "exit_interview_answers_json" JSONB,
  "rehire_eligibility" VARCHAR(30) NOT NULL DEFAULT 'eligible',
  "rehire_notes" TEXT,
  "alumni_opt_in" BOOLEAN NOT NULL DEFAULT true,
  "alumni_email" VARCHAR(255),
  "alumni_phone" VARCHAR(40),
  "boomerang_status" VARCHAR(30) NOT NULL DEFAULT 'alumni',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_exit_intel_tenant_rehire" ON "exit_intelligence_records"("tenant_id", "rehire_eligibility");
CREATE INDEX IF NOT EXISTS "idx_exit_intel_tenant_reason" ON "exit_intelligence_records"("tenant_id", "primary_exit_reason");

CREATE TABLE IF NOT EXISTS "contractor_agencies" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "establishment_id" VARCHAR(36) REFERENCES "establishments"("id") ON DELETE SET NULL,
  "agency_name" VARCHAR(200) NOT NULL,
  "contact_person" VARCHAR(150) NOT NULL,
  "phone" VARCHAR(40) NOT NULL,
  "email" VARCHAR(255),
  "gstin" VARCHAR(30),
  "clra_license_number" VARCHAR(80) NOT NULL,
  "license_valid_until" DATE NOT NULL,
  "max_licensed_workers" INTEGER NOT NULL DEFAULT 50,
  "epf_sub_code" VARCHAR(60),
  "esic_sub_code" VARCHAR(60),
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_clra_agency_tenant_status" ON "contractor_agencies"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "contract_workers" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "contractor_agency_id" VARCHAR(36) NOT NULL REFERENCES "contractor_agencies"("id") ON DELETE CASCADE,
  "establishment_id" VARCHAR(36) REFERENCES "establishments"("id") ON DELETE SET NULL,
  "worker_code" VARCHAR(60) NOT NULL,
  "full_name" VARCHAR(180) NOT NULL,
  "phone" VARCHAR(40),
  "aadhaar_masked" VARCHAR(30),
  "skill_category" VARCHAR(30) NOT NULL DEFAULT 'semi_skilled',
  "work_state_code" VARCHAR(10) NOT NULL DEFAULT 'TN',
  "daily_wage_inr" DECIMAL(10,2) NOT NULL,
  "statutory_min_daily_wage_inr" DECIMAL(10,2) NOT NULL,
  "wage_compliant" BOOLEAN NOT NULL DEFAULT true,
  "gate_pass_number" VARCHAR(60) NOT NULL,
  "gate_pass_valid_until" DATE NOT NULL,
  "days_worked_current_month" INTEGER NOT NULL DEFAULT 0,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_clra_worker_tenant_code" UNIQUE ("tenant_id", "worker_code")
);
CREATE INDEX IF NOT EXISTS "idx_clra_worker_tenant_agency" ON "contract_workers"("tenant_id", "contractor_agency_id");
CREATE INDEX IF NOT EXISTS "idx_clra_worker_tenant_wage" ON "contract_workers"("tenant_id", "wage_compliant");
