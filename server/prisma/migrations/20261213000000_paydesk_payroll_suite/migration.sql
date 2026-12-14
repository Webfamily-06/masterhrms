-- Paydesk Payroll Suite Extensions (Phase 0A)
-- 100% additive, backward-compatible, idempotent forward-only migration.
-- Never drops or renames existing columns or tables.

-- 1. Additive columns on existing tables
ALTER TABLE "payroll_runs"
  ADD COLUMN IF NOT EXISTS "run_type" VARCHAR(32) NOT NULL DEFAULT 'regular',
  ADD COLUMN IF NOT EXISTS "pay_calendar_id" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "autopilot_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "cost_center_id" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "notes" TEXT;

ALTER TABLE "payslips"
  ADD COLUMN IF NOT EXISTS "template_id" VARCHAR(36),
  ADD COLUMN IF NOT EXISTS "delivery_channel" VARCHAR(24),
  ADD COLUMN IF NOT EXISTS "delivery_status" VARCHAR(24) DEFAULT 'ready',
  ADD COLUMN IF NOT EXISTS "email_sent_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "opened_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "downloaded_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "download_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "bounce_reason" VARCHAR(255);

ALTER TABLE "salary_components"
  ADD COLUMN IF NOT EXISTS "gl_account_code" VARCHAR(40);

ALTER TABLE "bank_disbursement_items"
  ADD COLUMN IF NOT EXISTS "rail" VARCHAR(24),
  ADD COLUMN IF NOT EXISTS "utr_number" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "initiated_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "settled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "retry_count" INTEGER NOT NULL DEFAULT 0;

-- 2. New purely additive tables
CREATE TABLE IF NOT EXISTS "pay_calendars" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "frequency" VARCHAR(24) NOT NULL DEFAULT 'monthly',
  "pay_day" INTEGER NOT NULL DEFAULT 28,
  "cutoff_day" INTEGER NOT NULL DEFAULT 22,
  "approval_day" INTEGER NOT NULL DEFAULT 25,
  "holiday_shift_rule" VARCHAR(32) NOT NULL DEFAULT 'previous_business_day',
  "country_code" VARCHAR(10) NOT NULL DEFAULT 'IN',
  "currency_code" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "schedule_json" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pay_calendars_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "pay_calendars_tenant_id_idx" ON "pay_calendars"("tenant_id");
CREATE INDEX IF NOT EXISTS "pay_calendars_tenant_id_is_default_idx" ON "pay_calendars"("tenant_id", "is_default");

CREATE TABLE IF NOT EXISTS "payroll_autopilot_configs" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "auto_sync_attendance" BOOLEAN NOT NULL DEFAULT true,
  "auto_apply_tax_tables" BOOLEAN NOT NULL DEFAULT true,
  "auto_verify_banks" BOOLEAN NOT NULL DEFAULT true,
  "auto_price_overtime" BOOLEAN NOT NULL DEFAULT true,
  "auto_attach_reimbursements" BOOLEAN NOT NULL DEFAULT true,
  "auto_prorate_joiners_leavers" BOOLEAN NOT NULL DEFAULT true,
  "auto_draft_journal" BOOLEAN NOT NULL DEFAULT true,
  "variance_pause_threshold_pct" DOUBLE PRECISION NOT NULL DEFAULT 10,
  "schedule_hour" INTEGER NOT NULL DEFAULT 6,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_autopilot_configs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "payroll_autopilot_configs_tenant_id_key" ON "payroll_autopilot_configs"("tenant_id");
CREATE INDEX IF NOT EXISTS "payroll_autopilot_configs_tenant_id_idx" ON "payroll_autopilot_configs"("tenant_id");

CREATE TABLE IF NOT EXISTS "payroll_autopilot_run_logs" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "payroll_run_id" VARCHAR(36),
  "step_key" VARCHAR(60) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "detail" TEXT NOT NULL,
  "status" VARCHAR(24) NOT NULL DEFAULT 'completed',
  "saved_minutes" INTEGER NOT NULL DEFAULT 0,
  "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_autopilot_run_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "payroll_autopilot_run_logs_tenant_id_idx" ON "payroll_autopilot_run_logs"("tenant_id");
CREATE INDEX IF NOT EXISTS "payroll_autopilot_run_logs_tenant_id_payroll_run_id_executed_at_idx" ON "payroll_autopilot_run_logs"("tenant_id", "payroll_run_id", "executed_at");

CREATE TABLE IF NOT EXISTS "payroll_variable_inputs" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "payroll_run_id" VARCHAR(36),
  "period_month" INTEGER NOT NULL,
  "period_year" INTEGER NOT NULL,
  "employee_id" VARCHAR(36) NOT NULL,
  "employee_code" VARCHAR(50),
  "input_type" VARCHAR(32) NOT NULL,
  "label" VARCHAR(160) NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "status" VARCHAR(24) NOT NULL DEFAULT 'pending',
  "warning_message" VARCHAR(255),
  "source_file" VARCHAR(255),
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_variable_inputs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "payroll_variable_inputs_tenant_id_idx" ON "payroll_variable_inputs"("tenant_id");
CREATE INDEX IF NOT EXISTS "payroll_variable_inputs_tenant_id_period_year_period_month_status_idx" ON "payroll_variable_inputs"("tenant_id", "period_year", "period_month", "status");
CREATE INDEX IF NOT EXISTS "payroll_variable_inputs_tenant_id_employee_id_idx" ON "payroll_variable_inputs"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "shift_allowance_rules" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(140) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "departments_json" JSONB,
  "shift_window" VARCHAR(24) NOT NULL DEFAULT 'night',
  "shift_start" VARCHAR(10) NOT NULL DEFAULT '22:00',
  "shift_end" VARCHAR(10) NOT NULL DEFAULT '06:00',
  "rate_per_shift" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "monthly_cap" DOUBLE PRECISION,
  "min_days_worked" INTEGER NOT NULL DEFAULT 0,
  "exclude_employment_types" JSONB,
  "taxable" BOOLEAN NOT NULL DEFAULT true,
  "include_in_pf" BOOLEAN NOT NULL DEFAULT false,
  "include_in_bonus_base" BOOLEAN NOT NULL DEFAULT false,
  "prorate_by_shifts" BOOLEAN NOT NULL DEFAULT true,
  "history_json" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shift_allowance_rules_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "shift_allowance_rules_tenant_id_idx" ON "shift_allowance_rules"("tenant_id");
CREATE INDEX IF NOT EXISTS "shift_allowance_rules_tenant_id_is_active_idx" ON "shift_allowance_rules"("tenant_id", "is_active");

CREATE TABLE IF NOT EXISTS "company_bank_accounts" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "bank_name" VARCHAR(120) NOT NULL,
  "account_label" VARCHAR(120) NOT NULL,
  "account_number_masked" VARCHAR(40) NOT NULL,
  "account_number_hash" VARCHAR(128),
  "ifsc_or_swift" VARCHAR(32),
  "purpose" VARCHAR(24) NOT NULL DEFAULT 'payroll',
  "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "balance" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "daily_limit" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "cutoff_time" VARCHAR(10) NOT NULL DEFAULT '15:00',
  "is_primary" BOOLEAN NOT NULL DEFAULT false,
  "last_synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" VARCHAR(24) NOT NULL DEFAULT 'connected',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "company_bank_accounts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "company_bank_accounts_tenant_id_idx" ON "company_bank_accounts"("tenant_id");
CREATE INDEX IF NOT EXISTS "company_bank_accounts_tenant_id_purpose_status_idx" ON "company_bank_accounts"("tenant_id", "purpose", "status");

CREATE TABLE IF NOT EXISTS "bank_top_up_transfers" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "from_account_id" VARCHAR(36) NOT NULL,
  "to_account_id" VARCHAR(36) NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "purpose" VARCHAR(200),
  "scheduled_for" TIMESTAMP(3) NOT NULL,
  "requires_dual_approval" BOOLEAN NOT NULL DEFAULT false,
  "approved_by" VARCHAR(150),
  "approved_at" TIMESTAMP(3),
  "status" VARCHAR(24) NOT NULL DEFAULT 'scheduled',
  "reference_number" VARCHAR(80),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bank_top_up_transfers_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "bank_top_up_transfers_tenant_id_idx" ON "bank_top_up_transfers"("tenant_id");
CREATE INDEX IF NOT EXISTS "bank_top_up_transfers_tenant_id_status_scheduled_for_idx" ON "bank_top_up_transfers"("tenant_id", "status", "scheduled_for");

CREATE TABLE IF NOT EXISTS "payout_routing_rules" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "auto_pick_cheapest" BOOLEAN NOT NULL DEFAULT true,
  "instant_rail_limit" DOUBLE PRECISION NOT NULL DEFAULT 500000,
  "instant_fee" DOUBLE PRECISION NOT NULL DEFAULT 5,
  "same_day_fee" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  "next_day_fee" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "fallback_to_same_day" BOOLEAN NOT NULL DEFAULT true,
  "hold_until_time" VARCHAR(10) NOT NULL DEFAULT '07:00',
  "rules_json" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payout_routing_rules_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "payout_routing_rules_tenant_id_key" ON "payout_routing_rules"("tenant_id");
CREATE INDEX IF NOT EXISTS "payout_routing_rules_tenant_id_idx" ON "payout_routing_rules"("tenant_id");

CREATE TABLE IF NOT EXISTS "bank_disbursement_events" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "batch_id" VARCHAR(36) NOT NULL,
  "item_id" VARCHAR(36),
  "status" VARCHAR(32) NOT NULL,
  "message" VARCHAR(255) NOT NULL,
  "rail" VARCHAR(24),
  "utr_number" VARCHAR(80),
  "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bank_disbursement_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "bank_disbursement_events_tenant_id_idx" ON "bank_disbursement_events"("tenant_id");
CREATE INDEX IF NOT EXISTS "bank_disbursement_events_tenant_id_batch_id_occurred_at_idx" ON "bank_disbursement_events"("tenant_id", "batch_id", "occurred_at");

CREATE TABLE IF NOT EXISTS "payslip_templates" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(120) NOT NULL DEFAULT 'Default Template',
  "logo_url" VARCHAR(500),
  "accent_color" VARCHAR(24) NOT NULL DEFAULT '#0D6EFD',
  "show_ytd_totals" BOOLEAN NOT NULL DEFAULT true,
  "show_overtime_detail" BOOLEAN NOT NULL DEFAULT true,
  "show_leave_balance" BOOLEAN NOT NULL DEFAULT true,
  "show_authorized_signature" BOOLEAN NOT NULL DEFAULT true,
  "signature_name" VARCHAR(120),
  "show_hr_note" BOOLEAN NOT NULL DEFAULT true,
  "hr_note_text" TEXT,
  "show_employer_statutory" BOOLEAN NOT NULL DEFAULT true,
  "show_qr_verify" BOOLEAN NOT NULL DEFAULT true,
  "show_masked_bank" BOOLEAN NOT NULL DEFAULT true,
  "email_subject" VARCHAR(200),
  "email_body" TEXT,
  "updated_by_name" VARCHAR(120),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payslip_templates_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "payslip_templates_tenant_id_key" ON "payslip_templates"("tenant_id");
CREATE INDEX IF NOT EXISTS "payslip_templates_tenant_id_idx" ON "payslip_templates"("tenant_id");

CREATE TABLE IF NOT EXISTS "payslip_delivery_logs" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "payslip_id" VARCHAR(36) NOT NULL,
  "payroll_run_id" VARCHAR(36),
  "employee_id" VARCHAR(36) NOT NULL,
  "channel" VARCHAR(24) NOT NULL DEFAULT 'email',
  "status" VARCHAR(24) NOT NULL DEFAULT 'queued',
  "sent_at" TIMESTAMP(3),
  "opened_at" TIMESTAMP(3),
  "downloaded_at" TIMESTAMP(3),
  "error_message" VARCHAR(255),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payslip_delivery_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "payslip_delivery_logs_tenant_id_idx" ON "payslip_delivery_logs"("tenant_id");
CREATE INDEX IF NOT EXISTS "payslip_delivery_logs_tenant_id_payroll_run_id_status_idx" ON "payslip_delivery_logs"("tenant_id", "payroll_run_id", "status");
CREATE INDEX IF NOT EXISTS "payslip_delivery_logs_tenant_id_payslip_id_idx" ON "payslip_delivery_logs"("tenant_id", "payslip_id");

CREATE TABLE IF NOT EXISTS "contractor_profiles" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "service_category" VARCHAR(100) NOT NULL,
  "email" VARCHAR(255),
  "phone" VARCHAR(50),
  "tax_id" VARCHAR(40),
  "bank_name" VARCHAR(120),
  "bank_account_masked" VARCHAR(40),
  "ifsc_or_swift" VARCHAR(32),
  "withholding_section" VARCHAR(24) NOT NULL DEFAULT '194J',
  "withholding_rate_pct" DOUBLE PRECISION NOT NULL DEFAULT 10,
  "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "status" VARCHAR(24) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "contractor_profiles_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "contractor_profiles_tenant_id_idx" ON "contractor_profiles"("tenant_id");
CREATE INDEX IF NOT EXISTS "contractor_profiles_tenant_id_status_idx" ON "contractor_profiles"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "contractor_payment_batches" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "pay_date" TIMESTAMP(3) NOT NULL,
  "deposit_due_date" TIMESTAMP(3),
  "total_gross" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_tax_withheld" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_net" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "status" VARCHAR(24) NOT NULL DEFAULT 'draft',
  "approved_by" VARCHAR(150),
  "approved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "contractor_payment_batches_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "contractor_payment_batches_tenant_id_idx" ON "contractor_payment_batches"("tenant_id");
CREATE INDEX IF NOT EXISTS "contractor_payment_batches_tenant_id_status_pay_date_idx" ON "contractor_payment_batches"("tenant_id", "status", "pay_date");

CREATE TABLE IF NOT EXISTS "contractor_payment_items" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "batch_id" VARCHAR(36) NOT NULL,
  "contractor_id" VARCHAR(36) NOT NULL,
  "contractor_name" VARCHAR(160) NOT NULL,
  "service_label" VARCHAR(160) NOT NULL,
  "gross_amount" DOUBLE PRECISION NOT NULL,
  "tax_rate_pct" DOUBLE PRECISION NOT NULL,
  "tax_withheld" DOUBLE PRECISION NOT NULL,
  "net_amount" DOUBLE PRECISION NOT NULL,
  "invoice_ref" VARCHAR(80),
  "status" VARCHAR(24) NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "contractor_payment_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "contractor_payment_items_tenant_id_idx" ON "contractor_payment_items"("tenant_id");
CREATE INDEX IF NOT EXISTS "contractor_payment_items_batch_id_idx" ON "contractor_payment_items"("batch_id");
DO $$ BEGIN
  ALTER TABLE "contractor_payment_items"
    ADD CONSTRAINT "contractor_payment_items_batch_id_fkey"
    FOREIGN KEY ("batch_id") REFERENCES "contractor_payment_batches"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "fnf_settlements" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "exit_id" VARCHAR(36),
  "employee_id" VARCHAR(36) NOT NULL,
  "employee_name" VARCHAR(160) NOT NULL,
  "last_working_day" TIMESTAMP(3) NOT NULL,
  "resignation_reason" VARCHAR(255),
  "service_months" INTEGER NOT NULL DEFAULT 0,
  "prorated_salary" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "leave_encashment" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "gratuity_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "bonus_or_reimbursement" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "notice_buyout_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "loan_recovery" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "advance_recovery" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "tax_deduction" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_paid" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_deducted" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "net_payable" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "checklist_json" JSONB,
  "documents_json" JSONB,
  "status" VARCHAR(24) NOT NULL DEFAULT 'draft',
  "payout_date" TIMESTAMP(3),
  "approved_by" VARCHAR(150),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fnf_settlements_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "fnf_settlements_tenant_id_idx" ON "fnf_settlements"("tenant_id");
CREATE INDEX IF NOT EXISTS "fnf_settlements_tenant_id_employee_id_idx" ON "fnf_settlements"("tenant_id", "employee_id");
CREATE INDEX IF NOT EXISTS "fnf_settlements_tenant_id_exit_id_idx" ON "fnf_settlements"("tenant_id", "exit_id");

CREATE TABLE IF NOT EXISTS "cost_centers" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(140) NOT NULL,
  "department_id" VARCHAR(36),
  "gl_prefix" VARCHAR(24),
  "budget_monthly" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cost_centers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "cost_centers_tenant_id_code_key" ON "cost_centers"("tenant_id", "code");
CREATE INDEX IF NOT EXISTS "cost_centers_tenant_id_idx" ON "cost_centers"("tenant_id");

CREATE TABLE IF NOT EXISTS "employee_cost_allocations" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "employee_id" VARCHAR(36) NOT NULL,
  "cost_center_id" VARCHAR(36) NOT NULL,
  "percentage" DOUBLE PRECISION NOT NULL DEFAULT 100,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_cost_allocations_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "employee_cost_allocations_tenant_id_idx" ON "employee_cost_allocations"("tenant_id");
CREATE INDEX IF NOT EXISTS "employee_cost_allocations_tenant_id_employee_id_idx" ON "employee_cost_allocations"("tenant_id", "employee_id");
CREATE INDEX IF NOT EXISTS "employee_cost_allocations_cost_center_id_idx" ON "employee_cost_allocations"("cost_center_id");
DO $$ BEGIN
  ALTER TABLE "employee_cost_allocations"
    ADD CONSTRAINT "employee_cost_allocations_cost_center_id_fkey"
    FOREIGN KEY ("cost_center_id") REFERENCES "cost_centers"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "payroll_gl_mappings" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "component_key" VARCHAR(60) NOT NULL,
  "component_label" VARCHAR(140) NOT NULL,
  "gl_account_code" VARCHAR(40) NOT NULL,
  "gl_account_name" VARCHAR(140) NOT NULL,
  "entry_type" VARCHAR(16) NOT NULL DEFAULT 'debit',
  "split_by_cost_center" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_gl_mappings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "payroll_gl_mappings_tenant_id_component_key_key" ON "payroll_gl_mappings"("tenant_id", "component_key");
CREATE INDEX IF NOT EXISTS "payroll_gl_mappings_tenant_id_idx" ON "payroll_gl_mappings"("tenant_id");

CREATE TABLE IF NOT EXISTS "payroll_run_comments" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "payroll_run_id" VARCHAR(36) NOT NULL,
  "author_id" VARCHAR(36) NOT NULL,
  "author_name" VARCHAR(140) NOT NULL,
  "author_role" VARCHAR(60),
  "message" TEXT NOT NULL,
  "attachment_name" VARCHAR(255),
  "attachment_url" VARCHAR(500),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_run_comments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "payroll_run_comments_tenant_id_idx" ON "payroll_run_comments"("tenant_id");
CREATE INDEX IF NOT EXISTS "payroll_run_comments_tenant_id_payroll_run_id_created_at_idx" ON "payroll_run_comments"("tenant_id", "payroll_run_id", "created_at");

CREATE TABLE IF NOT EXISTS "payroll_approval_guardrails" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "require_two_approvers_above" DOUBLE PRECISION NOT NULL DEFAULT 1000000,
  "bank_change_hold_hours" INTEGER NOT NULL DEFAULT 24,
  "off_cycle_requires_outside_finance" BOOLEAN NOT NULL DEFAULT true,
  "require_2fa_sign_in" BOOLEAN NOT NULL DEFAULT true,
  "allow_api_keys" BOOLEAN NOT NULL DEFAULT false,
  "allow_google_sso" BOOLEAN NOT NULL DEFAULT true,
  "idle_logout_minutes" INTEGER NOT NULL DEFAULT 30,
  "email_owner_on_new_device" BOOLEAN NOT NULL DEFAULT true,
  "hide_salaries_in_screen_share" BOOLEAN NOT NULL DEFAULT false,
  "rules_json" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_approval_guardrails_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "payroll_approval_guardrails_tenant_id_key" ON "payroll_approval_guardrails"("tenant_id");
CREATE INDEX IF NOT EXISTS "payroll_approval_guardrails_tenant_id_idx" ON "payroll_approval_guardrails"("tenant_id");
