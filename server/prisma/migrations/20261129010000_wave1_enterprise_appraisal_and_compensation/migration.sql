-- Wave 1 Enterprise Add-ons A1 (appraisal-cycles) & A2 (compensation-planning)
-- Purely additive, idempotent migration (zero destructive changes)

CREATE TABLE IF NOT EXISTS "appraisal_cycles" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "cycle_type" VARCHAR(40) NOT NULL DEFAULT 'annual',
  "financial_year" VARCHAR(20) NOT NULL DEFAULT '2026-27',
  "description" TEXT,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "status" VARCHAR(40) NOT NULL DEFAULT 'draft',
  "rating_scale_max" INTEGER NOT NULL DEFAULT 5,
  "require_calibration" BOOLEAN NOT NULL DEFAULT TRUE,
  "stage_config_json" JSONB,
  "weightage_json" JSONB,
  "bell_curve_targets_json" JSONB,
  "published_at" TIMESTAMP(3),
  "created_by_id" VARCHAR(36),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_appraisal_cycles_tenant_code" UNIQUE ("tenant_id", "code")
);
CREATE INDEX IF NOT EXISTS "idx_appraisal_cycles_tenant_status" ON "appraisal_cycles"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "appraisal_participants" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "cycle_id" VARCHAR(36) NOT NULL REFERENCES "appraisal_cycles"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "manager_id" VARCHAR(36) REFERENCES "employees"("id") ON DELETE SET NULL,
  "skip_manager_id" VARCHAR(36) REFERENCES "employees"("id") ON DELETE SET NULL,
  "department_id" VARCHAR(36) REFERENCES "departments"("id") ON DELETE SET NULL,
  "stage" VARCHAR(40) NOT NULL DEFAULT 'pending',
  "self_score" DECIMAL(4,2),
  "self_comments" TEXT,
  "self_goals_json" JSONB,
  "self_submitted_at" TIMESTAMP(3),
  "manager_score" DECIMAL(4,2),
  "manager_comments" TEXT,
  "manager_submitted_at" TIMESTAMP(3),
  "skip_manager_score" DECIMAL(4,2),
  "skip_manager_comments" TEXT,
  "skip_approved_at" TIMESTAMP(3),
  "peer_360_score" DECIMAL(4,2),
  "computed_weighted_score" DECIMAL(4,2),
  "calibrated_rating" DECIMAL(4,2),
  "potential_rating" VARCHAR(20),
  "nine_box_cell" VARCHAR(40),
  "calibration_reason" TEXT,
  "published_at" TIMESTAMP(3),
  "acknowledged_at" TIMESTAMP(3),
  "employee_ack_remarks" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_appraisal_participants_cycle_emp" UNIQUE ("cycle_id", "employee_id")
);
CREATE INDEX IF NOT EXISTS "idx_appraisal_participants_tenant_cycle_stage" ON "appraisal_participants"("tenant_id", "cycle_id", "stage");
CREATE INDEX IF NOT EXISTS "idx_appraisal_participants_tenant_emp" ON "appraisal_participants"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "appraisal_peer_feedback" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "participant_id" VARCHAR(36) NOT NULL REFERENCES "appraisal_participants"("id") ON DELETE CASCADE,
  "reviewer_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "relationship" VARCHAR(40) NOT NULL DEFAULT 'peer',
  "is_anonymous" BOOLEAN NOT NULL DEFAULT TRUE,
  "rating" DECIMAL(4,2),
  "strengths" TEXT,
  "improvements" TEXT,
  "competency_ratings_json" JSONB,
  "status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "submitted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_appraisal_peer_feedback_part_rev" UNIQUE ("participant_id", "reviewer_id")
);
CREATE INDEX IF NOT EXISTS "idx_appraisal_peer_feedback_tenant_rev" ON "appraisal_peer_feedback"("tenant_id", "reviewer_id", "status");

CREATE TABLE IF NOT EXISTS "continuous_feedback" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "from_employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "to_employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "type" VARCHAR(30) NOT NULL DEFAULT 'praise',
  "visibility" VARCHAR(30) NOT NULL DEFAULT 'private_both',
  "message" TEXT NOT NULL,
  "tags_json" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_continuous_feedback_tenant_to" ON "continuous_feedback"("tenant_id", "to_employee_id");
CREATE INDEX IF NOT EXISTS "idx_continuous_feedback_tenant_from" ON "continuous_feedback"("tenant_id", "from_employee_id");

CREATE TABLE IF NOT EXISTS "compensation_cycles" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "financial_year" VARCHAR(20) NOT NULL DEFAULT '2026-27',
  "linked_appraisal_cycle_id" VARCHAR(36) REFERENCES "appraisal_cycles"("id") ON DELETE SET NULL,
  "effective_date" DATE NOT NULL,
  "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "total_budget_percent" DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  "total_budget_amount" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "allocated_budget_amount" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "status" VARCHAR(40) NOT NULL DEFAULT 'draft',
  "merit_matrix_json" JSONB,
  "guardrails_json" JSONB,
  "applied_at" TIMESTAMP(3),
  "created_by_id" VARCHAR(36),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_compensation_cycles_tenant_code" UNIQUE ("tenant_id", "code")
);
CREATE INDEX IF NOT EXISTS "idx_compensation_cycles_tenant_status" ON "compensation_cycles"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "department_comp_budgets" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "comp_cycle_id" VARCHAR(36) NOT NULL REFERENCES "compensation_cycles"("id") ON DELETE CASCADE,
  "department_id" VARCHAR(36) REFERENCES "departments"("id") ON DELETE SET NULL,
  "department_name" VARCHAR(150) NOT NULL DEFAULT 'General',
  "manager_owner_id" VARCHAR(36) REFERENCES "employees"("id") ON DELETE SET NULL,
  "headcount_eligible" INTEGER NOT NULL DEFAULT 0,
  "current_payroll_pool" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "budget_percent" DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  "allocated_budget_amount" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "utilized_amount" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "status" VARCHAR(30) NOT NULL DEFAULT 'open',
  "submitted_at" TIMESTAMP(3),
  "approved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_department_comp_budgets_tenant_cycle" ON "department_comp_budgets"("tenant_id", "comp_cycle_id");

CREATE TABLE IF NOT EXISTS "compensation_proposals" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "comp_cycle_id" VARCHAR(36) NOT NULL REFERENCES "compensation_cycles"("id") ON DELETE CASCADE,
  "department_budget_id" VARCHAR(36) REFERENCES "department_comp_budgets"("id") ON DELETE SET NULL,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "appraisal_rating" DECIMAL(4,2),
  "current_annual_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "current_monthly_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "compa_ratio" DECIMAL(5,3) NOT NULL DEFAULT 1.000,
  "recommended_min_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  "recommended_hike_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  "recommended_max_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  "proposed_hike_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  "proposed_annual_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "proposed_monthly_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "lump_sum_bonus" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "promotion_designation_id" VARCHAR(36) REFERENCES "designations"("id") ON DELETE SET NULL,
  "is_guardrail_exception" BOOLEAN NOT NULL DEFAULT FALSE,
  "exception_reason" TEXT,
  "labour_code_50pct_compliant" BOOLEAN NOT NULL DEFAULT TRUE,
  "status" VARCHAR(40) NOT NULL DEFAULT 'draft',
  "hr_approved_by" VARCHAR(150),
  "hr_approved_at" TIMESTAMP(3),
  "finance_approved_by" VARCHAR(150),
  "finance_approved_at" TIMESTAMP(3),
  "effective_date" DATE NOT NULL,
  "applied_assignment_id" VARCHAR(36),
  "revision_letter_id" VARCHAR(36),
  "esign_status" VARCHAR(30) NOT NULL DEFAULT 'not_sent',
  "esign_signed_at" TIMESTAMP(3),
  "remarks" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_compensation_proposals_cycle_emp" UNIQUE ("comp_cycle_id", "employee_id")
);
CREATE INDEX IF NOT EXISTS "idx_compensation_proposals_tenant_cycle_status" ON "compensation_proposals"("tenant_id", "comp_cycle_id", "status");
CREATE INDEX IF NOT EXISTS "idx_compensation_proposals_tenant_emp" ON "compensation_proposals"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "payroll_arrear_entries" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "comp_proposal_id" VARCHAR(36) REFERENCES "compensation_proposals"("id") ON DELETE SET NULL,
  "payroll_run_id" VARCHAR(36) REFERENCES "payroll_runs"("id") ON DELETE SET NULL,
  "source_type" VARCHAR(40) NOT NULL DEFAULT 'salary_revision',
  "effective_from" DATE NOT NULL,
  "effective_to" DATE NOT NULL,
  "months_count" DECIMAL(5,2) NOT NULL DEFAULT 1.00,
  "monthly_diff_amount" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "total_arrear_amount" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "paid_at" TIMESTAMP(3),
  "remarks" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "idx_payroll_arrear_entries_tenant_emp_status" ON "payroll_arrear_entries"("tenant_id", "employee_id", "status");
CREATE INDEX IF NOT EXISTS "idx_payroll_arrear_entries_tenant_status" ON "payroll_arrear_entries"("tenant_id", "status");
